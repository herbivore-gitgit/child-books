// 클라이언트·서버·보안 규칙이 함께 쓰는 분류 기준 (PRD 3장)
// firestore.rules의 목록과 반드시 같은 값을 유지하세요.

export const AGE_GROUPS = ['0-3세', '4-5세', '6-7세', '8-9세', '10-12세'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

export const AGE_GROUP_INFO: Record<AgeGroup, { stage: string; focus: string }> = {
  '0-3세': { stage: '영아기', focus: '감각 자극, 리듬감, 애착과 첫 호기심' },
  '4-5세': { stage: '유아기', focus: '상상력 확장, 감정 이름 붙이기, 질문의 시작' },
  '6-7세': { stage: '취학 전후', focus: '인과관계 이해, 서사 몰입, 스스로 묻고 생각하기' },
  '8-9세': { stage: '초등 저학년', focus: '지식 탐구, 타인의 시선 이해, 개념의 연결' },
  '10-12세': { stage: '초등 고학년', focus: '비판적 사고, 철학적 성찰, 인문·과학 심화' },
};

export const LANGUAGES = ['ko', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const LANGUAGE_LABEL: Record<Language, string> = { ko: '한글', en: '영어' };

export const CATEGORIES = [
  '인문',
  '과학',
  '철학',
  '문학',
  '역사·사회',
  '예술',
  '자연·생태',
  '마음·감정',
  '수학·논리',
  '생활·습관',
  '경제·진로',
  '전래·신화',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const INTEREST_OPTIONS = [
  '생각·질문',
  '우주·원리',
  '동물·생태',
  '사람·역사',
  '이야기·모험',
  '미술·음악',
  '마음·관계',
  '수학·퍼즐',
] as const;
export type Interest = (typeof INTEREST_OPTIONS)[number];

/** 공동 기록(모든 아이 함께 읽음)의 childId */
export const SHARED_CHILD_ID = 'default';
export const CUSTOM_BOOK_ID = 'custom';

export const MAX_INTERESTS = 5;
export const MAX_FAMILY_MEMBERS = 4;
export const MAX_ACTIVE_INVITES = 3;
export const INVITE_TTL_HOURS = 72;

export const LIMITS = {
  childName: 40,
  displayName: 80,
  familyName: 40,
  bookTitle: 120,
  author: 80,
  memo: 500,
  readingMinutes: { min: 1, max: 600 },
  dailyGoalMinutes: { min: 5, max: 180 },
  rating: { min: 1, max: 5 },
} as const;

/** 연령대별 기본 예상 독서 시간(분) */
export const DEFAULT_MINUTES_BY_AGE: Record<AgeGroup, number> = {
  '0-3세': 5,
  '4-5세': 10,
  '6-7세': 15,
  '8-9세': 25,
  '10-12세': 40,
};

export function isAgeGroup(v: unknown): v is AgeGroup {
  return typeof v === 'string' && (AGE_GROUPS as readonly string[]).includes(v);
}
export function isCategory(v: unknown): v is Category {
  return typeof v === 'string' && (CATEGORIES as readonly string[]).includes(v);
}
export function isLanguage(v: unknown): v is Language {
  return typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v);
}
