import { useEffect, useState } from 'react';
import { Modal } from '../components/Modal';
import { useApp, type Child } from '../context/AppContext';
import { errorMessage } from '../lib/api';
import { deleteChild, setActiveChild } from '../lib/repo';

export function DeleteChildModal({ child, onClose }: { child: Child | null; onClose: () => void }) {
  const { user, familyId, profile, showToast } = useApp();
  const [mode, setMode] = useState<'share' | 'delete'>('share');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (child) setMode('share');
  }, [child]);

  async function confirm() {
    if (!child || !familyId || !user) return;
    setBusy(true);
    try {
      await deleteChild(familyId, child.id, mode);
      if (profile?.activeChildId === child.id) setActiveChild(user.uid, null);
      showToast(`${child.name} 프로필을 삭제했어요.`);
      onClose();
    } catch (e) {
      showToast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={!!child}
      onClose={onClose}
      title="아이 프로필 삭제"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>
            취소
          </button>
          <button type="button" className="btn-danger" onClick={() => void confirm()} disabled={busy}>
            {busy ? '삭제하는 중…' : '삭제하기'}
          </button>
        </>
      }
    >
      <p className="text-sm">{child?.name}의 독서 기록은 어떻게 할까요?</p>
      <fieldset className="mt-4 grid gap-2">
        <legend className="sr-only">기록 처리 방식</legend>
        <label className={`card flex cursor-pointer gap-3 p-3 ${mode === 'share' ? 'border-amber-400/70' : ''}`}>
          <input type="radio" name="mode" className="mt-1 accent-amber-400" checked={mode === 'share'} onChange={() => setMode('share')} />
          <span>
            <span className="block text-ink">함께 읽음으로 옮기기 (추천)</span>
            <span className="text-sm text-muted">기록은 남기고, 모든 아이가 함께 읽은 기록으로 바꿔요.</span>
          </span>
        </label>
        <label className={`card flex cursor-pointer gap-3 p-3 ${mode === 'delete' ? 'border-rose-400/70' : ''}`}>
          <input type="radio" name="mode" className="mt-1 accent-rose-400" checked={mode === 'delete'} onChange={() => setMode('delete')} />
          <span>
            <span className="block text-ink">기록도 함께 삭제</span>
            <span className="text-sm text-rose-300">영구 삭제되며 되돌릴 수 없어요. 배우자 화면에서도 사라져요.</span>
          </span>
        </label>
      </fieldset>
    </Modal>
  );
}
