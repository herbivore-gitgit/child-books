import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import type { DocumentData, DocumentReference, Transaction } from 'firebase-admin/firestore';
import { z } from 'zod';
import { INVITE_TTL_HOURS, LIMITS, MAX_ACTIVE_INVITES, MAX_FAMILY_MEMBERS } from '../shared/constants';
import type {
  CreateInviteResponse,
  FamilyInfoResponse,
  FamilyMember,
  InvitePreviewResponse,
  InviteSummary,
} from '../shared/types';
import { currentUser, requireAuth, type AuthedUser } from './auth';
import { HttpError, asyncRoute } from './errors';
import { FieldValue, Timestamp, adminAuth, db } from './firebaseAdmin';
import { ipBurstLimit } from './rateLimit';

// 초대 토큰 형식: "<familyId>.<32바이트 난수 base64url>"
// 서버에는 난수의 SHA-256 해시만 저장합니다(문서 ID = 해시).
const TOKEN_RE = /^([A-Za-z0-9]{1,64})\.([A-Za-z0-9_-]{43})$/;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const userRef = (uid: string) => db.doc(`users/${uid}`);
const familyRef = (familyId: string) => db.doc(`families/${familyId}`);

interface FamilyData {
  ownerId: string;
  memberIds: string[];
  name: string;
}

function familyNameFor(user: AuthedUser): string {
  return `${user.name}의 가족`.slice(0, LIMITS.familyName);
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '';
  const [local, domain] = email.split('@');
  if (!domain) return '';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

/** 트랜잭션 안에서 새 가족을 만들고 사용자 문서를 그 가족으로 연결합니다. */
function createFamilyInTx(tx: Transaction, user: AuthedUser, existingUser: boolean): string {
  const fRef = db.collection('families').doc();
  const now = FieldValue.serverTimestamp();
  tx.set(fRef, {
    ownerId: user.uid,
    memberIds: [user.uid],
    name: familyNameFor(user),
    createdAt: now,
    updatedAt: now,
  });
  if (existingUser) {
    tx.update(userRef(user.uid), { familyId: fRef.id, activeChildId: null, updatedAt: now });
  } else {
    tx.set(userRef(user.uid), {
      uid: user.uid,
      displayName: user.name.slice(0, LIMITS.displayName),
      familyId: fRef.id,
      activeChildId: null,
      createdAt: now,
      updatedAt: now,
    });
  }
  return fRef.id;
}

async function requireFamilyOf(uid: string): Promise<{ familyId: string; family: FamilyData }> {
  const u = await userRef(uid).get();
  const familyId = u.get('familyId') as string | undefined;
  if (!familyId) throw new HttpError(409, '가족 정보가 아직 준비되지 않았어요. 새로고침해 주세요.');
  const f = await familyRef(familyId).get();
  const family = f.data() as FamilyData | undefined;
  if (!family || !family.memberIds.includes(uid)) {
    throw new HttpError(403, '가족 구성원이 아니에요.');
  }
  return { familyId, family };
}

async function hasFamilyData(familyId: string): Promise<boolean> {
  const [children, logs, books] = await Promise.all([
    familyRef(familyId).collection('children').limit(1).get(),
    familyRef(familyId).collection('readingLogs').limit(1).get(),
    familyRef(familyId).collection('customBooks').limit(1).get(),
  ]);
  return !children.empty || !logs.empty || !books.empty;
}

/** 혼자 쓰던 가족의 데이터를 새 가족으로 복사합니다. 문서 ID를 유지해 childId 참조가 깨지지 않게 합니다. */
async function copyFamilyData(fromId: string, toId: string): Promise<void> {
  for (const sub of ['children', 'readingLogs', 'customBooks'] as const) {
    const snap = await familyRef(fromId).collection(sub).get();
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = db.batch();
      for (const d of snap.docs.slice(i, i + 400)) {
        batch.set(familyRef(toId).collection(sub).doc(d.id), d.data());
      }
      await batch.commit();
    }
  }
}

function readInvite(token: string): { familyId: string; inviteRef: DocumentReference } {
  const m = TOKEN_RE.exec(token);
  if (!m) throw new HttpError(404, '초대 링크가 올바르지 않거나 만료되었어요.');
  const [, familyId, secret] = m;
  return { familyId, inviteRef: familyRef(familyId).collection('invites').doc(sha256(secret)) };
}

function inviteIsUsable(data: DocumentData | undefined): boolean {
  if (!data) return false;
  if (data.usedBy) return false;
  const expiresAt = data.expiresAt as Timestamp | undefined;
  return !!expiresAt && expiresAt.toMillis() > Date.now();
}

const NOT_FOUND = () => new HttpError(404, '초대 링크가 올바르지 않거나 만료되었어요.');

export function familyRouter(appUrl: string): Router {
  const r = Router();
  r.use(requireAuth);

  // ── 첫 로그인: 사용자·가족 문서 준비 ──
  r.post(
    '/me/bootstrap',
    asyncRoute(async (_req, res) => {
      const user = currentUser(res);
      const familyId = await db.runTransaction(async (tx) => {
        const u = await tx.get(userRef(user.uid));
        const existingFamilyId = u.get('familyId') as string | undefined;
        if (existingFamilyId) {
          const f = await tx.get(familyRef(existingFamilyId));
          const members = (f.get('memberIds') as string[] | undefined) ?? [];
          if (f.exists && members.includes(user.uid)) return existingFamilyId;
        }
        return createFamilyInTx(tx, user, u.exists);
      });
      res.json({ familyId });
    }),
  );

  // ── 가족 정보와 구성원 ──
  r.get(
    '/family',
    asyncRoute(async (_req, res) => {
      const user = currentUser(res);
      const { familyId, family } = await requireFamilyOf(user.uid);
      const [authUsers, userDocs] = await Promise.all([
        adminAuth.getUsers(family.memberIds.map((uid) => ({ uid }))),
        db.getAll(...family.memberIds.map(userRef)),
      ]);
      const byUid = new Map(authUsers.users.map((u) => [u.uid, u]));
      const members: FamilyMember[] = family.memberIds.map((uid, i) => ({
        uid,
        displayName:
          (userDocs[i].get('displayName') as string | undefined) || byUid.get(uid)?.displayName || '보호자',
        maskedEmail: maskEmail(byUid.get(uid)?.email),
        role: uid === family.ownerId ? 'owner' : 'member',
      }));
      const body: FamilyInfoResponse = {
        family: { id: familyId, name: family.name, ownerId: family.ownerId },
        members,
      };
      res.json(body);
    }),
  );

  // ── 초대 목록 / 생성 / 취소 (관리자) ──
  r.get(
    '/family/invites',
    asyncRoute(async (_req, res) => {
      const user = currentUser(res);
      const { familyId, family } = await requireFamilyOf(user.uid);
      if (family.ownerId !== user.uid) throw new HttpError(403, '관리자만 볼 수 있어요.');
      const snap = await familyRef(familyId).collection('invites').where('usedBy', '==', null).get();
      const invites: InviteSummary[] = snap.docs
        .filter((d) => inviteIsUsable(d.data()))
        .map((d) => ({ id: d.id, expiresAt: (d.get('expiresAt') as Timestamp).toDate().toISOString() }));
      res.json({ invites });
    }),
  );

  r.post(
    '/family/invites',
    asyncRoute(async (_req, res) => {
      const user = currentUser(res);
      const { familyId, family } = await requireFamilyOf(user.uid);
      if (family.ownerId !== user.uid) throw new HttpError(403, '관리자만 초대할 수 있어요.');
      if (family.memberIds.length >= MAX_FAMILY_MEMBERS) {
        throw new HttpError(409, `가족은 최대 ${MAX_FAMILY_MEMBERS}명까지 함께할 수 있어요.`);
      }
      const active = await familyRef(familyId).collection('invites').where('usedBy', '==', null).get();
      if (active.docs.filter((d) => inviteIsUsable(d.data())).length >= MAX_ACTIVE_INVITES) {
        throw new HttpError(409, `유효한 초대는 최대 ${MAX_ACTIVE_INVITES}개까지 만들 수 있어요. 기존 초대를 취소해 주세요.`);
      }
      const secret = randomBytes(32).toString('base64url');
      const expiresAt = Timestamp.fromMillis(Date.now() + INVITE_TTL_HOURS * 3600_000);
      await familyRef(familyId).collection('invites').doc(sha256(secret)).set({
        tokenHash: sha256(secret),
        createdBy: user.uid,
        createdAt: FieldValue.serverTimestamp(),
        expiresAt,
        usedBy: null,
      });
      // 토큰은 URL fragment(#)에 넣어 서버 로그와 Referer에 남지 않게 합니다.
      const body: CreateInviteResponse = {
        inviteUrl: `${appUrl.replace(/\/$/, '')}/join#token=${familyId}.${secret}`,
        expiresAt: expiresAt.toDate().toISOString(),
      };
      res.status(201).json(body);
    }),
  );

  r.delete(
    '/family/invites/:inviteId',
    asyncRoute(async (req, res) => {
      const user = currentUser(res);
      const inviteId = z.string().regex(/^[a-f0-9]{64}$/).parse(req.params.inviteId);
      const { familyId, family } = await requireFamilyOf(user.uid);
      if (family.ownerId !== user.uid) throw new HttpError(403, '관리자만 취소할 수 있어요.');
      await familyRef(familyId).collection('invites').doc(inviteId).delete();
      res.status(204).end();
    }),
  );

  // ── 초대 확인 / 참여 (토큰 대입 방지를 위해 IP 제한) ──
  const tokenBody = z.object({ token: z.string().max(200) });
  const joinLimiter = ipBurstLimit(10);

  r.post(
    '/family/invites/preview',
    joinLimiter,
    asyncRoute(async (req, res) => {
      const user = currentUser(res);
      const { token } = tokenBody.parse(req.body);
      const { familyId, inviteRef } = readInvite(token);
      const [invite, fam, me] = await Promise.all([inviteRef.get(), familyRef(familyId).get(), userRef(user.uid).get()]);
      if (!inviteIsUsable(invite.data()) || !fam.exists) throw NOT_FOUND();
      const family = fam.data() as FamilyData;
      const owner = await adminAuth.getUser(family.ownerId).catch(() => null);
      const ownerDoc = await userRef(family.ownerId).get();

      let canMigrate = false;
      const myFamilyId = me.get('familyId') as string | undefined;
      if (myFamilyId && myFamilyId !== familyId) {
        const mine = await familyRef(myFamilyId).get();
        const myMembers = (mine.get('memberIds') as string[] | undefined) ?? [];
        canMigrate = myMembers.length === 1 && myMembers[0] === user.uid && (await hasFamilyData(myFamilyId));
      }

      const body: InvitePreviewResponse = {
        familyName: family.name,
        ownerName: (ownerDoc.get('displayName') as string | undefined) || owner?.displayName || '보호자',
        alreadyMember: family.memberIds.includes(user.uid),
        canMigrate,
      };
      res.json(body);
    }),
  );

  r.post(
    '/family/join',
    joinLimiter,
    asyncRoute(async (req, res) => {
      const user = currentUser(res);
      const { token, migrateLogs } = tokenBody.extend({ migrateLogs: z.boolean().default(false) }).parse(req.body);
      const { familyId: targetId, inviteRef } = readInvite(token);

      const outcome = await db.runTransaction(async (tx) => {
        const [invite, target, me] = await Promise.all([
          tx.get(inviteRef),
          tx.get(familyRef(targetId)),
          tx.get(userRef(user.uid)),
        ]);
        if (!inviteIsUsable(invite.data()) || !target.exists) throw NOT_FOUND();
        const targetFamily = target.data() as FamilyData;
        if (targetFamily.memberIds.includes(user.uid)) {
          throw new HttpError(409, '이미 이 가족의 구성원이에요.');
        }
        if (targetFamily.memberIds.length >= MAX_FAMILY_MEMBERS) {
          throw new HttpError(409, `가족은 최대 ${MAX_FAMILY_MEMBERS}명까지 함께할 수 있어요.`);
        }

        // 기존 가족 정리
        const oldId = me.get('familyId') as string | undefined;
        let oldSolo = false;
        if (oldId) {
          const old = await tx.get(familyRef(oldId));
          const oldData = old.data() as FamilyData | undefined;
          if (oldData) {
            const remaining = oldData.memberIds.filter((m) => m !== user.uid);
            if (remaining.length === 0) {
              oldSolo = true; // 데이터 복사 후 아래에서 삭제
            } else {
              tx.update(familyRef(oldId), {
                memberIds: remaining,
                ownerId: oldData.ownerId === user.uid ? remaining[0] : oldData.ownerId,
                updatedAt: FieldValue.serverTimestamp(),
              });
            }
          }
        }

        const now = FieldValue.serverTimestamp();
        tx.update(familyRef(targetId), { memberIds: FieldValue.arrayUnion(user.uid), updatedAt: now });
        tx.update(inviteRef, { usedBy: user.uid, usedAt: now });
        if (me.exists) {
          tx.update(userRef(user.uid), { familyId: targetId, activeChildId: null, updatedAt: now });
        } else {
          tx.set(userRef(user.uid), {
            uid: user.uid,
            displayName: user.name.slice(0, LIMITS.displayName),
            familyId: targetId,
            activeChildId: null,
            createdAt: now,
            updatedAt: now,
          });
        }
        return { oldId, oldSolo };
      });

      // 혼자 쓰던 가족: 원하면 데이터를 옮기고, 이전 가족은 삭제합니다.
      if (outcome.oldId && outcome.oldSolo) {
        if (migrateLogs) await copyFamilyData(outcome.oldId, targetId);
        await db.recursiveDelete(familyRef(outcome.oldId));
      }
      res.json({ familyId: targetId });
    }),
  );

  // ── 구성원 내보내기 / 가족 나가기 ──
  r.delete(
    '/family/members/:uid',
    asyncRoute(async (req, res) => {
      const user = currentUser(res);
      const targetUid = z.string().min(1).max(128).parse(req.params.uid);
      const { familyId, family } = await requireFamilyOf(user.uid);
      const self = targetUid === user.uid;
      if (!self && family.ownerId !== user.uid) throw new HttpError(403, '관리자만 구성원을 내보낼 수 있어요.');
      if (!family.memberIds.includes(targetUid)) throw new HttpError(404, '가족 구성원이 아니에요.');
      if (family.memberIds.length === 1) throw new HttpError(400, '혼자 남은 가족에서는 나갈 수 없어요.');

      const targetAuth = await adminAuth.getUser(targetUid).catch(() => null);
      const targetUser: AuthedUser = {
        uid: targetUid,
        name: targetAuth?.displayName || '보호자',
        email: targetAuth?.email ?? null,
        authTime: 0,
      };

      await db.runTransaction(async (tx) => {
        const [fam, target] = await Promise.all([tx.get(familyRef(familyId)), tx.get(userRef(targetUid))]);
        const data = fam.data() as FamilyData | undefined;
        if (!data || !data.memberIds.includes(targetUid)) throw new HttpError(409, '가족 구성이 바뀌었어요. 새로고침해 주세요.');
        const remaining = data.memberIds.filter((m) => m !== targetUid);
        tx.update(familyRef(familyId), {
          memberIds: remaining,
          ownerId: data.ownerId === targetUid ? remaining[0] : data.ownerId,
          updatedAt: FieldValue.serverTimestamp(),
        });
        // 나간 사람에게는 빈 새 가족을 만들어 줍니다. 그가 쓴 기록은 이 가족에 남습니다.
        createFamilyInTx(tx, targetUser, target.exists);
      });
      res.status(204).end();
    }),
  );

  return r;
}
