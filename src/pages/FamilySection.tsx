import { Copy, Link2, Share2, UserMinus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { INVITE_TTL_HOURS, MAX_FAMILY_MEMBERS } from '../../shared/constants';
import type { CreateInviteResponse, InviteSummary } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, errorMessage } from '../lib/api';

function formatExpiry(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}까지`;
}

export function FamilySection() {
  const { user, family, members, refreshMembers, showToast } = useApp();
  const [invites, setInvites] = useState<InviteSummary[]>([]);
  const [newInvite, setNewInvite] = useState<CreateInviteResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmUid, setConfirmUid] = useState<string | null>(null);

  const isOwner = !!user && family?.ownerId === user.uid;

  const loadInvites = useCallback(async () => {
    if (!isOwner) return;
    try {
      const res = await api<{ invites: InviteSummary[] }>('/family/invites');
      setInvites(res.invites);
    } catch {
      /* 무시: 목록은 보조 정보 */
    }
  }, [isOwner]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  if (!family || !user) return null;

  async function createInvite() {
    setBusy(true);
    try {
      const res = await api<CreateInviteResponse>('/family/invites', { method: 'POST' });
      setNewInvite(res);
      void loadInvites();
    } catch (e) {
      showToast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      showToast('초대 링크를 복사했어요.');
    } catch {
      showToast('복사하지 못했어요. 링크를 길게 눌러 복사해 주세요.');
    }
  }

  async function share(url: string) {
    try {
      await navigator.share({ title: '아이의 책방 가족 초대', text: '아이 독서 기록을 함께 봐요.', url });
    } catch {
      /* 사용자가 공유를 취소 */
    }
  }

  async function cancelInvite(id: string) {
    try {
      await api(`/family/invites/${id}`, { method: 'DELETE' });
      setInvites((cur) => cur.filter((i) => i.id !== id));
    } catch (e) {
      showToast(errorMessage(e));
    }
  }

  async function removeMember(uid: string) {
    setBusy(true);
    try {
      await api(`/family/members/${encodeURIComponent(uid)}`, { method: 'DELETE' });
      showToast(uid === user!.uid ? '가족에서 나왔어요.' : '구성원을 내보냈어요.');
      setConfirmUid(null);
      void refreshMembers();
    } catch (e) {
      showToast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const full = family.memberIds.length >= MAX_FAMILY_MEMBERS;

  return (
    <section aria-labelledby="family-title" className="card p-5">
      <h2 id="family-title" className="font-editorial text-xl">
        {family.name}
      </h2>
      <p className="mt-1 text-sm text-muted">가족 구성원은 아이 프로필과 모든 기록을 함께 보고 수정할 수 있어요.</p>

      <ul className="mt-4 divide-y divide-line">
        {members.map((m) => {
          const me = m.uid === user.uid;
          const canRemove = (isOwner && !me) || (me && family.memberIds.length > 1);
          return (
            <li key={m.uid} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="text-ink">
                  {m.displayName}
                  {me && <span className="ml-1 text-sm text-muted">(나)</span>}
                </p>
                <p className="text-xs text-muted">
                  {m.maskedEmail} · {m.role === 'owner' ? '관리자' : '구성원'}
                </p>
              </div>
              {canRemove &&
                (confirmUid === m.uid ? (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-rose-300">{me ? '가족에서 나갈까요?' : '내보낼까요?'}</span>
                    <button type="button" className="btn-ghost" onClick={() => setConfirmUid(null)} disabled={busy}>
                      취소
                    </button>
                    <button type="button" className="btn-danger" onClick={() => void removeMember(m.uid)} disabled={busy}>
                      {me ? '나가기' : '내보내기'}
                    </button>
                  </div>
                ) : (
                  <button type="button" className="btn-ghost" onClick={() => setConfirmUid(m.uid)}>
                    <UserMinus size={14} /> {me ? '가족 나가기' : '내보내기'}
                  </button>
                ))}
            </li>
          );
        })}
      </ul>
      {confirmUid === user.uid && (
        <p className="text-xs text-muted">나가면 이 가족의 기록을 더 볼 수 없고, 내가 쓴 기록은 가족에 남아요.</p>
      )}

      {isOwner && (
        <div className="mt-5 border-t border-line pt-5">
          <h3 className="text-base">배우자 초대하기</h3>
          <p className="mt-1 text-sm text-muted">
            링크는 {INVITE_TTL_HOURS}시간 동안 한 번만 쓸 수 있어요. 받는 사람만 볼 수 있는 곳으로 보내 주세요.
          </p>
          {full ? (
            <p className="mt-3 text-sm text-amber-300">가족은 최대 {MAX_FAMILY_MEMBERS}명까지 함께할 수 있어요.</p>
          ) : (
            <button type="button" className="btn-primary mt-3" onClick={() => void createInvite()} disabled={busy}>
              <Link2 size={16} /> 초대 링크 만들기
            </button>
          )}

          {newInvite && (
            <div className="mt-4 rounded-xl border border-emerald-300/40 bg-emerald-300/5 p-3">
              <p className="text-xs break-all text-ink">{newInvite.inviteUrl}</p>
              <p className="mt-1 text-xs text-muted">{formatExpiry(newInvite.expiresAt)}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn-ghost" onClick={() => void copy(newInvite.inviteUrl)}>
                  <Copy size={14} /> 링크 복사
                </button>
                {'share' in navigator && (
                  <button type="button" className="btn-ghost" onClick={() => void share(newInvite.inviteUrl)}>
                    <Share2 size={14} /> 공유
                  </button>
                )}
              </div>
            </div>
          )}

          {invites.length > 0 && (
            <div className="mt-4">
              <h4 className="text-sm text-ink">사용되지 않은 초대</h4>
              <ul className="mt-2 grid gap-2">
                {invites.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-muted">{formatExpiry(i.expiresAt)}</span>
                    <button type="button" className="btn-ghost" onClick={() => void cancelInvite(i.id)}>
                      초대 취소
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
