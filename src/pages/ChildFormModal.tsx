import { useEffect, useState, type FormEvent } from 'react';
import { ageGroupFromBirthYear, birthYearRange } from '../../shared/age';
import { AGE_GROUPS, INTEREST_OPTIONS, LIMITS, MAX_INTERESTS, type AgeGroup, type Interest } from '../../shared/constants';
import { Modal } from '../components/Modal';
import { useApp, type Child } from '../context/AppContext';
import { createChild, setActiveChild, updateChild } from '../lib/repo';

export function ChildFormModal({ open, onClose, child }: { open: boolean; onClose: () => void; child: Child | null }) {
  const { user, familyId, children, showToast } = useApp();
  const range = birthYearRange();
  const [name, setName] = useState('');
  const [birthYear, setBirthYear] = useState(range.max - 5);
  const [override, setOverride] = useState<AgeGroup | ''>('');
  const [goal, setGoal] = useState('20');
  const [interests, setInterests] = useState<Interest[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setName(child?.name ?? '');
    setBirthYear(child?.birthYear ?? range.max - 5);
    setOverride(child?.ageGroupOverride ?? '');
    setGoal(String(child?.dailyGoalMinutes ?? 20));
    setInterests(child?.interests ?? []);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, child?.id]);

  const years: number[] = [];
  for (let y = range.max; y >= range.min; y--) years.push(y);
  // 범위를 벗어난 기존 값도 보이게
  if (child && !years.includes(child.birthYear)) years.push(child.birthYear);

  function toggleInterest(i: Interest) {
    setInterests((cur) => {
      if (cur.includes(i)) return cur.filter((x) => x !== i);
      if (cur.length >= MAX_INTERESTS) return cur;
      return [...cur, i];
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!user || !familyId) return;
    const errs: Record<string, string> = {};
    const trimmed = name.trim();
    const goalNum = Number(goal);
    if (!trimmed) errs.name = '이름이나 애칭을 입력해 주세요.';
    if (birthYear < range.min || birthYear > range.max) errs.birthYear = `${range.min}~${range.max}년 사이로 골라 주세요.`;
    if (!Number.isInteger(goalNum) || goalNum < LIMITS.dailyGoalMinutes.min || goalNum > LIMITS.dailyGoalMinutes.max) {
      errs.goal = `${LIMITS.dailyGoalMinutes.min}~${LIMITS.dailyGoalMinutes.max}분 사이로 입력해 주세요.`;
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const input = {
      name: trimmed.slice(0, LIMITS.childName),
      birthYear,
      ageGroupOverride: override || null,
      interests,
      dailyGoalMinutes: goalNum,
    };
    const onError = () => showToast('아이 프로필을 저장하지 못했어요.');
    if (child) {
      updateChild(familyId, child.id, input, onError);
    } else {
      const id = createChild(familyId, user.uid, input, onError);
      if (children.length === 0) setActiveChild(user.uid, id);
    }
    showToast('아이 프로필을 저장했어요.');
    onClose();
  }

  const auto = ageGroupFromBirthYear(birthYear);
  const err = (k: string) => (errors[k] ? <p className="mt-1 text-xs text-rose-300" role="alert">{errors[k]}</p> : null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={child ? '아이 프로필 수정' : '아이 프로필 추가'}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            취소
          </button>
          <button type="submit" form="child-form" className="btn-primary">
            저장하기
          </button>
        </>
      }
    >
      <form id="child-form" onSubmit={submit} className="grid gap-4" noValidate>
        <div>
          <label className="label" htmlFor="child-name">
            이름 또는 애칭
          </label>
          <input
            id="child-name"
            className="field"
            maxLength={LIMITS.childName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 별이"
          />
          <p className="mt-1 text-xs text-muted">개인정보 보호를 위해 애칭 사용을 권장해요.</p>
          {err('name')}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="child-year">
              출생연도
            </label>
            <select
              id="child-year"
              className="field font-mono"
              value={birthYear}
              onChange={(e) => setBirthYear(Number(e.target.value))}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </select>
            {err('birthYear')}
          </div>
          <div>
            <label className="label" htmlFor="child-age">
              연령대
            </label>
            <select
              id="child-age"
              className="field"
              value={override}
              onChange={(e) => setOverride(e.target.value as AgeGroup | '')}
            >
              <option value="">자동 ({auto})</option>
              {AGE_GROUPS.map((a) => (
                <option key={a} value={a}>
                  {a}로 지정
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="child-goal">
            하루 목표 독서 시간(분)
          </label>
          <input
            id="child-goal"
            type="number"
            inputMode="numeric"
            min={LIMITS.dailyGoalMinutes.min}
            max={LIMITS.dailyGoalMinutes.max}
            className="field font-mono tabular-nums sm:w-40"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
          {err('goal')}
        </div>
        <fieldset>
          <legend className="label">
            관심사 <span className="font-mono text-xs text-muted">{interests.length}/{MAX_INTERESTS}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {INTEREST_OPTIONS.map((i) => {
              const on = interests.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  className={on ? 'chip-on' : 'chip-off'}
                  aria-pressed={on}
                  disabled={!on && interests.length >= MAX_INTERESTS}
                  onClick={() => toggleInterest(i)}
                >
                  {i}
                </button>
              );
            })}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
