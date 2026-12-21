import { useEffect, useState } from 'react';
import type { InvitePreviewResponse } from '../../shared/types';
import { LoginCard } from '../components/LoginCard';
import { useApp } from '../context/AppContext';
import { api, errorMessage } from '../lib/api';

/** 초대 링크(/join#token=...)로 들어왔을 때의 화면 */
export function JoinPage({ token, onDone }: { token: string; onDone: () => void }) {
  const { user, ready, showToast, refreshMembers } = useApp();
  const [preview, setPreview] = useState<InvitePreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [migrate, setMigrate] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || !ready) return;
    let cancelled = false;
    api<InvitePreviewResponse>('/family/invites/preview', { body: { token } })
      .then((p) => !cancelled && setPreview(p))
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [user, ready, token]);

  async function join() {
    setBusy(true);
    try {
      await api('/family/join', { body: { token, migrateLogs: preview?.canMigrate ? migrate : false } });
      showToast('가족에 참여했어요.');
      void refreshMembers();
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return <LoginCard message="가족 초대를 받으셨어요. Google 계정으로 로그인하면 초대를 확인할 수 있어요." />;
  }

  return (
    <section className="card mx-auto max-w-md p-6">
      <h1 className="font-editorial text-xl">가족 초대</h1>
      {error ? (
        <>
          <p className="mt-3 text-sm text-rose-300">{error}</p>
          <button type="button" className="btn-ghost mt-5 w-full" onClick={onDone}>
            처음 화면으로
          </button>
        </>
      ) : !preview ? (
        <p className="mt-3 text-sm text-muted">초대를 확인하는 중…</p>
      ) : preview.alreadyMember ? (
        <>
          <p className="mt-3 text-sm">이미 {preview.familyName}의 구성원이에요.</p>
          <button type="button" className="btn-primary mt-5 w-full" onClick={onDone}>
            기록 보러 가기
          </button>
        </>
      ) : (
        <>
          <p className="mt-3 leading-relaxed">
            <strong className="text-ink">{preview.ownerName}</strong>님이 <strong className="text-ink">{preview.familyName}</strong>에
            초대했어요. 참여하면 아이 프로필과 독서 기록을 함께 보고 기록할 수 있어요.
          </p>
          {preview.canMigrate && (
            <label className="mt-4 flex cursor-pointer gap-3 rounded-xl border border-line p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-emerald-400"
                checked={migrate}
                onChange={(e) => setMigrate(e.target.checked)}
              />
              <span>
                지금까지 내가 남긴 기록과 아이 프로필도 함께 가져가기
                <span className="mt-0.5 block text-xs text-muted">
                  가져가지 않으면 기존 기록은 삭제돼요. 같은 아이가 두 번 등록될 수 있으니 참여 후 정리해 주세요.
                </span>
              </span>
            </label>
          )}
          <p className="mt-4 text-xs text-muted">
            참여하면 이 가족의 구성원이 내 이름과 이메일 일부를 볼 수 있어요.
          </p>
          <div className="mt-5 flex gap-2">
            <button type="button" className="btn-ghost flex-1" onClick={onDone} disabled={busy}>
              다음에
            </button>
            <button type="button" className="btn-primary flex-1" onClick={() => void join()} disabled={busy}>
              {busy ? '참여하는 중…' : '가족에 참여하기'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
