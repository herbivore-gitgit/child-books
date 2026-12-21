import { Heart, Search, Star } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  AGE_GROUPS,
  CATEGORIES,
  CUSTOM_BOOK_ID,
  LANGUAGE_LABEL,
  LANGUAGES,
  LIMITS,
  SHARED_CHILD_ID,
  type AgeGroup,
  type Category,
  type Language,
} from '../../shared/constants';
import type { LookupBookResponse, LookupBookResult } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, errorMessage } from '../lib/api';
import { todayKey } from '../lib/date';
import { createLog, updateLog, type LogInput, type LogWithMeta } from '../lib/repo';
import { Modal } from './Modal';

interface FormState {
  childId: string;
  bookId: string;
  bookTitle: string;
  author: string;
  language: Language;
  category: Category | '';
  ageGroup: AgeGroup;
  readDate: string;
  readingMinutes: string;
  rating: number;
  memo: string;
  isFavorite: boolean;
}

function initialState(log: LogWithMeta | null, defaultAge: AgeGroup, defaultDate?: string): FormState {
  if (log) {
    return {
      childId: log.childId,
      bookId: log.bookId,
      bookTitle: log.bookTitle,
      author: log.author,
      language: log.language,
      category: log.category,
      ageGroup: log.ageGroup ?? defaultAge,
      readDate: log.readDate,
      readingMinutes: String(log.readingMinutes),
      rating: log.rating,
      memo: log.memo,
      isFavorite: log.isFavorite,
    };
  }
  return {
    childId: SHARED_CHILD_ID,
    bookId: CUSTOM_BOOK_ID,
    bookTitle: '',
    author: '',
    language: 'ko',
    category: '',
    ageGroup: defaultAge,
    readDate: defaultDate ?? todayKey(),
    readingMinutes: '15',
    rating: 5,
    memo: '',
    isFavorite: false,
  };
}

export function LogFormModal({
  open,
  onClose,
  log,
  defaultDate,
}: {
  open: boolean;
  onClose: () => void;
  /** 수정할 기록(없으면 새 기록) */
  log: LogWithMeta | null;
  defaultDate?: string;
}) {
  const { user, familyId, children, activeChild, showToast } = useApp();
  const defaultAge: AgeGroup = activeChild?.ageGroup ?? '6-7세';
  const [form, setForm] = useState<FormState>(() => initialState(log, defaultAge, defaultDate));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [results, setResults] = useState<LookupBookResult[] | null>(null);

  useEffect(() => {
    if (open) {
      setForm(initialState(log, defaultAge, defaultDate));
      setErrors({});
      setResults(null);
      setLookupError(null);
    }
    // 열릴 때만 초기화합니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, log?.id]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const hasChildren = children.length > 0;
  const isShared = form.childId === SHARED_CHILD_ID;
  // 아이 프로필이 없을 때만 연령대를 직접 고릅니다(PRD 4.5).
  const showAgeField = !hasChildren;

  async function lookup() {
    if (!form.bookTitle.trim()) {
      setErrors((e) => ({ ...e, bookTitle: '책 제목을 먼저 입력해 주세요.' }));
      return;
    }
    setLookupBusy(true);
    setLookupError(null);
    try {
      const res = await api<LookupBookResponse>('/lookup-book', {
        body: {
          title: form.bookTitle.trim(),
          author: form.author.trim() || undefined,
          defaultAgeGroup: isShared ? defaultAge : children.find((c) => c.id === form.childId)?.ageGroup,
        },
      });
      setResults(res.books);
      if (res.books.length === 0) setLookupError('찾은 책이 없어요. 직접 입력해 주세요.');
    } catch (e) {
      setLookupError(errorMessage(e));
    } finally {
      setLookupBusy(false);
    }
  }

  function applyResult(b: LookupBookResult) {
    setForm((f) => ({
      ...f,
      bookId: b.id.slice(0, 128),
      bookTitle: b.title,
      author: b.author,
      language: b.language,
      category: b.category,
      ageGroup: showAgeField ? b.ageGroup : f.ageGroup,
      readingMinutes: String(b.estimatedMinutes),
    }));
    setResults(null);
    setErrors({});
  }

  function validate(): LogInput | null {
    const e: Record<string, string> = {};
    const title = form.bookTitle.trim();
    const author = form.author.trim();
    const minutes = Number(form.readingMinutes);
    if (!title) e.bookTitle = '책 제목을 입력해 주세요.';
    if (!author) e.author = '지은이를 입력해 주세요. 모르면 "미상"이라고 적어 주세요.';
    if (!form.category) e.category = '카테고리를 골라 주세요.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.readDate)) e.readDate = '날짜를 골라 주세요.';
    if (!Number.isInteger(minutes) || minutes < LIMITS.readingMinutes.min || minutes > LIMITS.readingMinutes.max) {
      e.readingMinutes = `${LIMITS.readingMinutes.min}~${LIMITS.readingMinutes.max}분 사이로 입력해 주세요.`;
    }
    setErrors(e);
    if (Object.keys(e).length > 0) return null;

    let ageGroup: AgeGroup | null;
    if (!hasChildren) ageGroup = form.ageGroup;
    else if (isShared) ageGroup = null;
    else if (log && log.childId === form.childId && log.ageGroup) ageGroup = log.ageGroup; // 기록 당시 연령대 유지
    else ageGroup = children.find((c) => c.id === form.childId)?.ageGroup ?? defaultAge;

    return {
      childId: form.childId,
      bookId: form.bookId,
      bookTitle: title.slice(0, LIMITS.bookTitle),
      author: author.slice(0, LIMITS.author),
      language: form.language,
      category: form.category as Category,
      ageGroup,
      readDate: form.readDate,
      readingMinutes: minutes,
      rating: form.rating,
      memo: form.memo.slice(0, LIMITS.memo),
      isFavorite: form.isFavorite,
    };
  }

  function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!user || !familyId) return;
    const input = validate();
    if (!input) return;
    const onError = () => showToast('기록을 저장하지 못했어요. 다시 시도해 주세요.');
    if (log) updateLog(familyId, log.id, input, onError);
    else createLog(familyId, user.uid, input, onError);
    showToast(navigator.onLine ? '기록했어요.' : '기록했어요. 인터넷에 연결되면 동기화돼요.');
    onClose();
  }

  const err = (k: string) =>
    errors[k] ? (
      <p className="mt-1 text-xs text-rose-300" role="alert">
        {errors[k]}
      </p>
    ) : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={log ? '기록 수정하기' : '책 기록하기'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            취소
          </button>
          <button type="submit" form="log-form" className="btn-primary">
            저장하기
          </button>
        </>
      }
    >
      <form id="log-form" onSubmit={submit} className="grid gap-5" noValidate>
        {hasChildren && (
          <fieldset>
            <legend className="label">누구와 읽었나요?</legend>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={isShared ? 'chip-on border-emerald-300/70 bg-emerald-300/10 text-emerald-300' : 'chip-off'}
                aria-pressed={isShared}
                onClick={() => set('childId', SHARED_CHILD_ID)}
              >
                함께 기록 (모든 아이)
              </button>
              {children.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={form.childId === c.id ? 'chip-on' : 'chip-off'}
                  aria-pressed={form.childId === c.id}
                  onClick={() => set('childId', c.id)}
                >
                  {c.name} · {c.ageGroup}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className={`grid gap-3 ${showAgeField ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          <div>
            <label className="label" htmlFor="readDate">
              읽은 날
            </label>
            <input
              id="readDate"
              type="date"
              className="field font-mono"
              value={form.readDate}
              max={todayKey()}
              onChange={(e) => set('readDate', e.target.value)}
            />
            {err('readDate')}
          </div>
          {showAgeField && (
            <div>
              <label className="label" htmlFor="ageGroup">
                연령대
              </label>
              <select
                id="ageGroup"
                className="field"
                value={form.ageGroup}
                onChange={(e) => set('ageGroup', e.target.value as AgeGroup)}
              >
                {AGE_GROUPS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="label" htmlFor="readingMinutes">
              읽은 시간(분)
            </label>
            <input
              id="readingMinutes"
              type="number"
              inputMode="numeric"
              min={LIMITS.readingMinutes.min}
              max={LIMITS.readingMinutes.max}
              className="field font-mono tabular-nums"
              value={form.readingMinutes}
              onChange={(e) => set('readingMinutes', e.target.value)}
            />
            {err('readingMinutes')}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="bookTitle">
              책 제목
            </label>
            <input
              id="bookTitle"
              className="field"
              maxLength={LIMITS.bookTitle}
              value={form.bookTitle}
              onChange={(e) => {
                set('bookTitle', e.target.value);
                set('bookId', CUSTOM_BOOK_ID);
              }}
              placeholder="예: 구름빵"
            />
            {err('bookTitle')}
          </div>
          <div>
            <label className="label" htmlFor="author">
              지은이 <span className="text-muted">(검색할 땐 선택)</span>
            </label>
            <input
              id="author"
              className="field"
              maxLength={LIMITS.author}
              value={form.author}
              onChange={(e) => set('author', e.target.value)}
              placeholder="예: 백희나"
            />
            {err('author')}
          </div>
        </div>

        <div>
          <button type="button" className="btn-ghost" onClick={() => void lookup()} disabled={lookupBusy}>
            <Search size={16} /> {lookupBusy ? '찾는 중…' : '책 정보 찾기'}
          </button>
          {lookupError && <p className="mt-2 text-sm text-amber-300">{lookupError}</p>}
          {results && results.length > 0 && (
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line" aria-label="검색 결과">
              {results.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-ink">{b.title}</p>
                    <p className="truncate text-xs text-muted">
                      {[b.author, b.publisher, b.category, LANGUAGE_LABEL[b.language]].filter(Boolean).join(' · ')}
                    </p>
                    {b.summary && <p className="mt-1 line-clamp-2 text-xs">{b.summary}</p>}
                  </div>
                  <button type="button" className="btn-ghost" onClick={() => applyResult(b)}>
                    정보 채우기
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <fieldset>
          <legend className="label">언어</legend>
          <div className="flex gap-2">
            {LANGUAGES.map((l) => (
              <button
                key={l}
                type="button"
                className={form.language === l ? 'chip-on' : 'chip-off'}
                aria-pressed={form.language === l}
                onClick={() => set('language', l)}
              >
                {LANGUAGE_LABEL[l]}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="label">카테고리</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className={form.category === c ? 'chip-on' : 'chip-off'}
                aria-pressed={form.category === c}
                onClick={() => set('category', c)}
              >
                {c}
              </button>
            ))}
          </div>
          {err('category')}
        </fieldset>

        <div className="flex flex-wrap items-center gap-6">
          <fieldset>
            <legend className="label">별점</legend>
            <div className="flex">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className="btn px-1.5"
                  aria-label={`${n}점`}
                  aria-pressed={form.rating === n}
                  onClick={() => set('rating', n)}
                >
                  <Star
                    size={22}
                    className={n <= form.rating ? 'fill-amber-400 text-amber-400' : 'text-field-line'}
                  />
                </button>
              ))}
            </div>
          </fieldset>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-rose-400"
              checked={form.isFavorite}
              onChange={(e) => set('isFavorite', e.target.checked)}
            />
            <Heart size={16} className="text-rose-300" /> 좋아한 책
          </label>
        </div>

        <div>
          <label className="label" htmlFor="memo">
            아이의 반응 / 메모 <span className="font-mono text-xs text-muted">{form.memo.length}/{LIMITS.memo}</span>
          </label>
          <textarea
            id="memo"
            rows={3}
            className="field resize-y"
            maxLength={LIMITS.memo}
            value={form.memo}
            onChange={(e) => set('memo', e.target.value)}
            placeholder="예: 빵을 먹고 하늘을 나는 장면에서 깔깔 웃었어요."
          />
        </div>
      </form>
    </Modal>
  );
}
