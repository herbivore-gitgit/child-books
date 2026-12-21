// Firestore 읽기·쓰기 모음.
// 쓰기는 await하지 않아도 로컬 캐시에 즉시 반영됩니다(오프라인이면 연결 후 자동 전송).
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { SHARED_CHILD_ID } from '../../shared/constants';
import type { ChildProfile, ReadingLog, WithId } from '../../shared/types';
import { db } from './firebase';

export type LogInput = Omit<ReadingLog, 'createdBy' | 'createdAt' | 'updatedAt'>;
export type ChildInput = Omit<ChildProfile, 'createdBy' | 'createdAt' | 'updatedAt'>;
export type LogWithMeta = WithId<ReadingLog> & { pending: boolean };

const logsCol = (familyId: string) => collection(db, 'families', familyId, 'readingLogs');
const childrenCol = (familyId: string) => collection(db, 'families', familyId, 'children');

/** 쓰기 실패(규칙 거부 등)를 알리는 공통 처리 */
function report(p: Promise<unknown>, onError?: (e: unknown) => void) {
  p.catch((e) => {
    console.error(e);
    onError?.(e);
  });
}

// ── 독서 기록 ──

export function watchMonthLogs(
  familyId: string,
  range: { start: string; end: string },
  cb: (logs: LogWithMeta[]) => void,
  onError: (e: unknown) => void,
): Unsubscribe {
  const q = query(
    logsCol(familyId),
    where('readDate', '>=', range.start),
    where('readDate', '<=', range.end),
    orderBy('readDate', 'desc'),
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      cb(
        snap.docs.map((d) => ({
          ...(d.data({ serverTimestamps: 'estimate' }) as ReadingLog),
          id: d.id,
          pending: d.metadata.hasPendingWrites,
        })),
      );
    },
    onError,
  );
}

export function createLog(familyId: string, uid: string, input: LogInput, onError?: (e: unknown) => void) {
  const ref = doc(logsCol(familyId));
  report(
    setDoc(ref, { ...input, createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }),
    onError,
  );
  return ref.id;
}

export function updateLog(familyId: string, id: string, patch: Partial<LogInput>, onError?: (e: unknown) => void) {
  report(updateDoc(doc(logsCol(familyId), id), { ...patch, updatedAt: serverTimestamp() }), onError);
}

export function deleteLog(familyId: string, id: string, onError?: (e: unknown) => void) {
  report(deleteDoc(doc(logsCol(familyId), id)), onError);
}

// ── 아이 프로필 ──

export function watchChildren(
  familyId: string,
  cb: (children: Array<WithId<ChildProfile>>) => void,
  onError: (e: unknown) => void,
): Unsubscribe {
  return onSnapshot(
    query(childrenCol(familyId), orderBy('birthYear', 'asc')),
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data({ serverTimestamps: 'estimate' }) as ChildProfile), id: d.id }))),
    onError,
  );
}

export function createChild(familyId: string, uid: string, input: ChildInput, onError?: (e: unknown) => void) {
  const ref = doc(childrenCol(familyId));
  report(
    setDoc(ref, { ...input, createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }),
    onError,
  );
  return ref.id;
}

export function updateChild(familyId: string, id: string, input: ChildInput, onError?: (e: unknown) => void) {
  report(updateDoc(doc(childrenCol(familyId), id), { ...input, updatedAt: serverTimestamp() }), onError);
}

/**
 * 아이 프로필 삭제.
 * - 'share': 그 아이의 기록을 '함께 읽음'으로 옮깁니다(childId='default', ageGroup=null).
 * - 'delete': 기록도 영구 삭제합니다.
 */
export async function deleteChild(familyId: string, childId: string, mode: 'share' | 'delete'): Promise<void> {
  const snap = await getDocs(query(logsCol(familyId), where('childId', '==', childId)));
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db);
    for (const d of docs.slice(i, i + 400)) {
      if (mode === 'delete') batch.delete(d.ref);
      else batch.update(d.ref, { childId: SHARED_CHILD_ID, ageGroup: null, updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }
  await deleteDoc(doc(childrenCol(familyId), childId));
}

// ── 사용자 ──

export function setActiveChild(uid: string, childId: string | null) {
  report(updateDoc(doc(db, 'users', uid), { activeChildId: childId, updatedAt: serverTimestamp() }));
}
