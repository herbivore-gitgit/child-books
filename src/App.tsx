import { useEffect, useState } from 'react';
import { ComingSoon } from './components/ComingSoon';
import { Header, MobileNav, type TabId } from './components/Header';
import { LoginCard } from './components/LoginCard';
import { LogFormModal } from './components/LogFormModal';
import { Modal } from './components/Modal';
import { useApp } from './context/AppContext';
import type { LogWithMeta } from './lib/repo';
import { ChildrenPage } from './pages/ChildrenPage';
import { DailyPage } from './pages/DailyPage';
import { JoinPage } from './pages/JoinPage';

const INVITE_KEY = 'pendingInviteToken';

/** /join#token=... 의 토큰을 읽고 주소창에서 지웁니다(로그인 리디렉션 대비 sessionStorage에 잠시 보관). */
function takeInviteToken(): string | null {
  const m = /[#&]token=([^&]+)/.exec(window.location.hash);
  if (m) {
    const token = decodeURIComponent(m[1]);
    try {
      sessionStorage.setItem(INVITE_KEY, token);
    } catch {
      /* 저장소 사용 불가 */
    }
    history.replaceState(null, '', '/');
    return token;
  }
  try {
    return sessionStorage.getItem(INVITE_KEY);
  } catch {
    return null;
  }
}

export function App() {
  const { user, ready, authReady, error, toast, rebootstrap } = useApp();
  const [tab, setTab] = useState<TabId>('daily');
  const [inviteToken, setInviteToken] = useState<string | null>(() => takeInviteToken());
  const [formOpen, setFormOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<LogWithMeta | null>(null);
  const [formDate, setFormDate] = useState<string | undefined>();
  const [loginPrompt, setLoginPrompt] = useState(false);
  const [pendingRecord, setPendingRecord] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  function openForm(log: LogWithMeta | null, date?: string) {
    if (!user) {
      setPendingRecord(true);
      setLoginPrompt(true);
      return;
    }
    setEditingLog(log);
    setFormDate(date);
    setFormOpen(true);
  }

  // 로그인 직후 누르려던 '책 기록하기'를 이어서 엽니다.
  useEffect(() => {
    if (user && ready && pendingRecord) {
      setPendingRecord(false);
      setLoginPrompt(false);
      setEditingLog(null);
      setFormDate(undefined);
      setFormOpen(true);
    }
  }, [user, ready, pendingRecord]);

  useEffect(() => {
    if (user) setLoginPrompt(false);
  }, [user]);

  function finishInvite() {
    try {
      sessionStorage.removeItem(INVITE_KEY);
    } catch {
      /* 무시 */
    }
    setInviteToken(null);
    setTab('daily');
  }

  let page;
  if (!authReady) page = <p className="py-20 text-center text-muted">불러오는 중…</p>;
  else if (inviteToken) page = <JoinPage token={inviteToken} onDone={finishInvite} />;
  else
    switch (tab) {
      case 'daily':
        page = <DailyPage onEdit={openForm} />;
        break;
      case 'children':
        page = <ChildrenPage />;
        break;
      case 'recommend':
        page = (
          <ComingSoon
            phase={2}
            title="맞춤 추천"
            description="연령대와 이달의 독서 균형(한글/영어, 적게 읽은 분야)을 보고 다음에 읽을 책을 추천해요."
          />
        );
        break;
      case 'shelf':
        page = (
          <ComingSoon
            phase={2}
            title="추천 책장"
            description="연령대·카테고리·언어로 골라 보는 추천 도서 목록과, 부모가 직접 추가한 책을 모아 보여 줘요."
          />
        );
        break;
      case 'question':
        page = (
          <ComingSoon
            phase={3}
            title="아이의 질문"
            description="아이가 던진 질문으로 실제로 있는 어린이 책을 찾아 드려요. 찾은 책은 도서관 서지 정보로 한 번 더 확인해요."
          />
        );
        break;
      case 'categories':
        page = (
          <ComingSoon
            phase={2}
            title="카테고리 서재"
            description="12개 분야별 읽은 권수와 시간, 한글/영어 비율을 보여 주고 가장 적게 읽은 분야를 알려 드려요."
          />
        );
        break;
    }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header tab={tab} onTab={setTab} onRecord={() => openForm(null)} />
      {!online && (
        <div role="status" className="bg-amber-400/15 px-4 py-2 text-center text-sm text-amber-200">
          오프라인 상태예요. 기록은 저장되고, 인터넷에 연결되면 동기화돼요.
        </div>
      )}
      {user && error && !ready && (
        <div role="alert" className="flex items-center justify-center gap-3 bg-rose-500/15 px-4 py-2 text-sm text-rose-200">
          {error}
          <button type="button" className="underline" onClick={() => void rebootstrap()}>
            다시 시도
          </button>
        </div>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-36 md:pb-12">{page}</main>
      <MobileNav tab={tab} onTab={setTab} onRecord={() => openForm(null)} />

      <LogFormModal open={formOpen} onClose={() => setFormOpen(false)} log={editingLog} defaultDate={formDate} />
      <Modal open={loginPrompt} title="로그인이 필요해요" onClose={() => setLoginPrompt(false)}>
        <LoginCard message="책을 기록하려면 로그인해 주세요. 로그인하면 바로 기록 화면이 열려요." />
      </Modal>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="card fixed bottom-[calc(8.5rem+env(safe-area-inset-bottom))] left-1/2 z-50 -translate-x-1/2 px-4 py-3 text-sm text-ink shadow-lg shadow-black/40 md:bottom-8"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
