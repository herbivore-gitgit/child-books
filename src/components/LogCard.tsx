import { CloudOff, Heart, Pencil, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { LANGUAGE_LABEL, SHARED_CHILD_ID } from '../../shared/constants';
import { useApp } from '../context/AppContext';
import { formatDateKey } from '../lib/date';
import { deleteLog, updateLog, type LogWithMeta } from '../lib/repo';

export function LogCard({ log, onEdit }: { log: LogWithMeta; onEdit: (log: LogWithMeta) => void }) {
  const { familyId, children, members, user, showToast } = useApp();
  const [confirming, setConfirming] = useState(false);
  if (!familyId) return null;

  const shared = log.childId === SHARED_CHILD_ID;
  const childName = shared ? null : (children.find((c) => c.id === log.childId)?.name ?? '삭제된 아이');
  const writer =
    log.createdBy === user?.uid ? '내가' : (members.find((m) => m.uid === log.createdBy)?.displayName ?? '가족이');
  const onError = () => showToast('변경하지 못했어요. 다시 시도해 주세요.');

  const meta: Array<{ text: string; className?: string }> = [
    { text: formatDateKey(log.readDate) },
    { text: log.category },
    { text: LANGUAGE_LABEL[log.language], className: log.language === 'en' ? 'text-sky-300' : undefined },
    ...(!shared && log.ageGroup ? [{ text: log.ageGroup }] : []),
    { text: `${log.readingMinutes}분` },
    shared ? { text: '함께 읽음', className: 'text-emerald-300' } : { text: childName ?? '' },
  ];

  return (
    <article className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-editorial truncate text-lg">{log.bookTitle}</h3>
          <p className="truncate text-sm text-muted">{log.author}</p>
        </div>
        <button
          type="button"
          className="btn -mt-1 -mr-2 px-2"
          aria-label={log.isFavorite ? '좋아한 책 해제' : '좋아한 책으로 표시'}
          aria-pressed={log.isFavorite}
          onClick={() => updateLog(familyId, log.id, { isFavorite: !log.isFavorite }, onError)}
        >
          <Heart size={20} className={log.isFavorite ? 'fill-rose-400 text-rose-400' : 'text-muted'} />
        </button>
      </div>

      <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-sm">
        {meta.map((m, i) => (
          <span key={i} className={m.className}>
            {i > 0 && <span className="mr-1.5 text-muted">·</span>}
            {m.text}
          </span>
        ))}
      </p>

      <div className="mt-2 flex items-center gap-1" aria-label={`별점 ${log.rating}점`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} size={14} className={n <= log.rating ? 'fill-amber-400 text-amber-400' : 'text-field-line'} />
        ))}
        <span className="ml-2 text-xs text-muted">{writer} 기록</span>
        {log.pending && (
          <span className="ml-2 inline-flex items-center gap-1 text-xs text-amber-300">
            <CloudOff size={12} /> 동기화 대기
          </span>
        )}
      </div>

      {log.memo && <p className="mt-3 text-sm leading-relaxed whitespace-pre-line">{log.memo}</p>}

      <div className="mt-3 flex justify-end gap-2">
        {confirming ? (
          <>
            <span className="self-center text-sm text-rose-300">이 기록을 삭제할까요?</span>
            <button type="button" className="btn-ghost" onClick={() => setConfirming(false)}>
              취소
            </button>
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                deleteLog(familyId, log.id, onError);
                setConfirming(false);
              }}
            >
              삭제
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn-ghost" onClick={() => onEdit(log)}>
              <Pencil size={14} /> 수정
            </button>
            <button type="button" className="btn-ghost" onClick={() => setConfirming(true)}>
              <Trash2 size={14} /> 삭제
            </button>
          </>
        )}
      </div>
    </article>
  );
}
