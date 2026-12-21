import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { effectiveAgeGroup } from '../../shared/age';
import type { AgeGroup } from '../../shared/constants';
import type { ChildProfile, Family, FamilyMember, FamilyInfoResponse, UserProfile, WithId } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { auth, db, googleProvider } from '../lib/firebase';
import { watchChildren } from '../lib/repo';

export type Child = WithId<ChildProfile> & { ageGroup: AgeGroup };

interface AppState {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  familyId: string | null;
  family: Family | null;
  members: FamilyMember[];
  children: Child[];
  activeChild: Child | null;
  /** 가족 준비(첫 로그인 시 서버 생성)가 끝났는지 */
  ready: boolean;
  error: string | null;
  toast: string | null;
  showToast: (msg: string) => void;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshMembers: () => Promise<void>;
  rebootstrap: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children: node }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [rawChildren, setRawChildren] = useState<Array<WithId<ChildProfile>>>([]);
  const [bootstrapped, setBootstrapped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  }, []);

  // 로그인 상태
  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u);
        setAuthReady(true);
        if (!u) {
          setProfile(null);
          setFamily(null);
          setMembers([]);
          setRawChildren([]);
          setBootstrapped(false);
        }
      }),
    [],
  );

  const rebootstrap = useCallback(async () => {
    try {
      await api<{ familyId: string }>('/me/bootstrap', { method: 'POST' });
      setBootstrapped(true);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  // 첫 로그인: 서버가 사용자·가족 문서를 준비
  useEffect(() => {
    if (user) void rebootstrap();
  }, [user, rebootstrap]);

  // 내 사용자 문서
  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => setProfile(snap.exists() ? (snap.data() as UserProfile) : null),
      (e) => setError(errorMessage(e)),
    );
  }, [user]);

  const familyId = profile?.familyId ?? null;

  // 가족 문서
  useEffect(() => {
    if (!familyId) return;
    return onSnapshot(
      doc(db, 'families', familyId),
      (snap) => setFamily(snap.exists() ? (snap.data() as Family) : null),
      // 가족에서 내보내지면 권한 오류가 납니다. 서버가 새 가족을 연결하면 profile이 바뀌어 다시 구독합니다.
      () => setFamily(null),
    );
  }, [familyId]);

  // 아이 프로필
  useEffect(() => {
    if (!familyId) return;
    return watchChildren(familyId, setRawChildren, () => setRawChildren([]));
  }, [familyId]);

  const refreshMembers = useCallback(async () => {
    try {
      const res = await api<FamilyInfoResponse>('/family');
      setMembers(res.members);
    } catch {
      /* 다음 갱신 때 다시 시도 */
    }
  }, []);

  const memberKey = family?.memberIds.join(',') ?? '';
  useEffect(() => {
    if (familyId && memberKey) void refreshMembers();
  }, [familyId, memberKey, refreshMembers]);

  const children = useMemo<Child[]>(
    () => rawChildren.map((c) => ({ ...c, ageGroup: effectiveAgeGroup(c) })),
    [rawChildren],
  );
  const activeChild = useMemo(
    () => children.find((c) => c.id === profile?.activeChildId) ?? children[0] ?? null,
    [children, profile?.activeChildId],
  );

  const signIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      showToast('로그인하지 못했어요. 다시 시도해 주세요.');
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const value: AppState = {
    authReady,
    user,
    profile,
    familyId,
    family,
    members,
    children,
    activeChild,
    ready: !!user && bootstrapped && !!familyId,
    error,
    toast,
    showToast,
    signIn,
    signOutUser,
    refreshMembers,
    rebootstrap,
  };
  return <Ctx.Provider value={value}>{node}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}
