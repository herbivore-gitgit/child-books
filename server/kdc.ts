import type { Category } from '../shared/constants';

/**
 * 한국십진분류(KDC) 코드 → 12개 주제 카테고리.
 * 국립중앙도서관 서지 API는 대분류 한 자리(SUBJECT)만 주는 경우가 많아
 * 세 자리가 있으면 세부 규칙을, 없으면 대분류 규칙을 씁니다.
 */
const DETAIL_RULES: Array<[from: number, to: number, category: Category]> = [
  [180, 189, '마음·감정'], // 심리학
  [320, 329, '경제·진로'], // 경제학
  [380, 389, '전래·신화'], // 풍속·민속학
  [410, 419, '수학·논리'], // 수학
  [470, 499, '자연·생태'], // 생명과학·식물·동물
  [510, 519, '생활·습관'], // 의학·건강
  [590, 599, '생활·습관'], // 생활과학
];

const MAIN_RULES: Record<string, Category> = {
  '0': '인문', // 총류
  '1': '철학',
  '2': '인문', // 종교
  '3': '역사·사회', // 사회과학
  '4': '과학', // 자연과학
  '5': '과학', // 기술과학
  '6': '예술',
  '7': '인문', // 언어
  '8': '문학',
  '9': '역사·사회',
};

export function categoryFromKdc(code: string | null | undefined): Category | null {
  if (!code) return null;
  const digits = code.replace(/[^0-9]/g, '');
  if (!digits) return null;
  if (digits.length >= 3) {
    const n = Number(digits.slice(0, 3));
    for (const [from, to, category] of DETAIL_RULES) if (n >= from && n <= to) return category;
  }
  return MAIN_RULES[digits[0]] ?? null;
}
