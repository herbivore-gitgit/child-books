import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SHARED_CHILD_ID } from '../../shared/constants';
import { LogCard } from '../components/LogCard';
import { LoginCard } from '../components/LoginCard';
import { useApp } from '../context/AppContext';
import { errorMessage } from '../lib/api';
import { addMonths, calendarCells, formatDateKey, formatMonth, monthRange, monthStart, toDateKey, todayKey } from '../lib/date';
import { watchMonthLogs, type LogWithMeta } from '../lib/repo';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function DailyPage({ onEdit }: { onEdit: (log: LogWithMeta | null, date?: string) => void }) {
  const { user, ready, familyId, children, activeChild } = useApp();
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [selected, setSelected] = useState<string | null>(null);
  const [viewAll, setViewAll] = useState(false);
  const [logs, setLogs] = useState<LogWithMeta[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!familyId) return;
    setLoadError(null);
    return watchMonthLogs(familyId, monthRange(month), setLogs, (e) => setLoadError(errorMessage(e)));
  }, [familyId, month]);

  const childView = !viewAll && !!activeChild;
  const visible = useMemo(
    () => (childView ? logs.filter((l) => l.childId === activeChild!.id || l.childId === SHARED_CHILD_ID) : logs),
    [logs, childView, activeChild],
  );

  const byDate = useMemo(() => {
    const map = new Map<string, { ko: number; en: number; minutes: number }>();
    for (const l of visible) {
      const e = map.get(l.readDate) ?? { ko: 0, en: 0, minutes: 0 };
      e[l.language] += 1;
      e.minutes += l.readingMinutes;
      map.set(l.readDate, e);
    }
    return map;
  }, [visible]);

  const stats = useMemo(() => {
    let ko = 0;
    let en = 0;
    let minutes = 0;
    for (const l of visible) {
      if (l.language === 'en') en += 1;
      else ko += 1;
      minutes += l.readingMinutes;
    }
    const goal = childView ? activeChild!.dailyGoalMinutes : null;
    const goalDays = goal ? [...byDate.values()].filter((d) => d.minutes >= goal).length : null;
    return { ko, en, minutes, days: byDate.size, goal, goalDays };
  }, [visible, byDate, childView, activeChild]);

  const list = useMemo(() => {
    const items = selected ? visible.filter((l) => l.readDate === selected) : visible;
    return [...items].sort(
      (a, b) => b.readDate.localeCompare(a.readDate) || (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
    );
  }, [visible, selected]);

  if (!user) return <LoginCard message="일일 기록은 로그인 후 볼 수 있어요. 배우자와 같은 기록을 함께 볼 수 있어요." />;
  if (!ready) return <p className="py-20 text-center text-muted">가족 기록을 불러오는 중…</p>;

  const today = todayKey();

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="calendar-title" className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <button type="button" className="btn px-2" aria-label="이전 달" onClick={() => setMonth((m) => addMonths(m, -1))}>
              <ChevronLeft size={20} />
            </button>
            <h1 id="calendar-title" className="font-editorial min-w-28 text-center text-xl">
              {formatMonth(month)}
            </h1>
            <button type="button" className="btn px-2" aria-label="다음 달" onClick={() => setMonth((m) => addMonths(m, 1))}>
              <ChevronRight size={20} />
            </button>
          </div>
          {children.length > 0 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-emerald-400"
                checked={viewAll}
                onChange={(e) => setViewAll(e.target.checked)}
              />
              모든 아이 함께 보기
            </label>
          )}
        </div>

        <p className="mt-1 text-sm text-muted">
          {childView ? `${activeChild!.name}의 기록과 함께 읽은 기록` : '가족 전체 기록'}
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="이달 한글/영어" value={`${stats.ko}권/${stats.en}권`} />
          <Stat label="독서 일수" value={`${stats.days}일`} />
          <Stat label="총 독서 시간" value={`${stats.minutes}분`} />
          {stats.goal !== null ? (
            <Stat label={`목표 달성(${stats.goal}분)`} value={`${stats.goalDays}일`} />
          ) : (
            <Stat label="하루 평균" value={`${stats.days ? Math.round(stats.minutes / stats.days) : 0}분`} />
          )}
        </dl>

        <table className="mt-4 w-full table-fixed border-separate border-spacing-1">
          <thead>
            <tr>
              {WEEKDAYS.map((w, i) => (
                <th
                  key={w}
                  scope="col"
                  className={`pb-1 text-xs font-normal ${i === 0 ? 'text-rose-300/80' : i === 6 ? 'text-sky-300/80' : 'text-muted'}`}
                >
                  {w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chunk(calendarCells(month), 7).map((week, wi) => (
              <tr key={wi}>
                {week.map((d, di) => {
                  if (!d) return <td key={di} />;
                  const key = toDateKey(d);
                  const info = byDate.get(key);
                  const isSel = selected === key;
                  const metGoal = stats.goal !== null && info && info.minutes >= stats.goal;
                  return (
                    <td key={di} className="p-0">
                      <button
                        type="button"
                        onClick={() => setSelected(isSel ? null : key)}
                        aria-pressed={isSel}
                        aria-label={`${formatDateKey(key)}${info ? `, 한글 ${info.ko}권 영어 ${info.en}권` : ''}`}
                        className={`flex h-16 w-full flex-col items-center justify-start rounded-lg border pt-1.5 text-sm transition-colors ${
                          isSel
                            ? 'border-amber-400 bg-amber-400/10'
                            : info
                              ? 'border-line bg-night/60 hover:border-field-line'
                              : 'border-transparent hover:border-line'
                        }`}
                      >
                        <span
                          className={`font-mono tabular-nums ${key === today ? 'rounded-full bg-amber-400 px-1.5 text-night' : 'text-ink'}`}
                        >
                          {d.getDate()}
                        </span>
                        {info && (
                          <span className="mt-1 font-mono text-[10px] leading-none text-body tabular-nums sm:text-xs">
                            {info.ko}권/<span className="text-sky-300">{info.en}권</span>
                          </span>
                        )}
                        {metGoal && <Star size={10} className="mt-0.5 fill-amber-300 text-amber-300" aria-label="목표 달성" />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {loadError && <p className="mt-3 text-sm text-rose-300">{loadError}</p>}
      </section>

      <section aria-labelledby="list-title">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="list-title" className="font-editorial text-xl">
            {selected ? `${formatDateKey(selected)} 기록` : '이달의 기록'}
          </h2>
          <div className="flex gap-2">
            {selected && (
              <button type="button" className="btn-ghost" onClick={() => setSelected(null)}>
                전체 보기
              </button>
            )}
            <button type="button" className="btn-primary" onClick={() => onEdit(null, selected ?? undefined)}>
              기록 추가
            </button>
          </div>
        </div>
        {list.length === 0 ? (
          <div className="card p-8 text-center text-sm">
            {selected ? '이 날의 기록이 없어요.' : '이번 달에는 아직 기록이 없어요. 오늘 읽은 책부터 남겨 볼까요?'}
          </div>
        ) : (
          <ul className="grid gap-3">
            {list.map((l) => (
              <li key={l.id}>
                <LogCard log={l} onEdit={(log) => onEdit(log)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-night/50 p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 font-mono text-lg text-ink tabular-nums">{value}</dd>
    </div>
  );
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
