import type { AgeGroup } from './constants';

/** 출생연도 입력 허용 범위: (현재 연도 − 12) ~ 현재 연도 */
export function birthYearRange(now: Date = new Date()): { min: number; max: number } {
  const year = now.getFullYear();
  return { min: year - 12, max: year };
}

/** 연 나이(현재 연도 − 출생연도)로 연령대를 계산합니다. 13세 이상은 10-12세로 묶습니다. */
export function ageGroupFromBirthYear(birthYear: number, now: Date = new Date()): AgeGroup {
  const age = now.getFullYear() - birthYear;
  if (age <= 3) return '0-3세';
  if (age <= 5) return '4-5세';
  if (age <= 7) return '6-7세';
  if (age <= 9) return '8-9세';
  return '10-12세';
}

export function effectiveAgeGroup(
  child: { birthYear: number; ageGroupOverride: AgeGroup | null },
  now: Date = new Date(),
): AgeGroup {
  return child.ageGroupOverride ?? ageGroupFromBirthYear(child.birthYear, now);
}
