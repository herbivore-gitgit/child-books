/**
 * Firestore 보안 규칙 테스트
 * 실행: npm run test:rules  (Firestore 에뮬레이터가 필요합니다)
 */
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const FAMILY = 'fam1';
const thisYear = new Date().getFullYear();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-kids-bookshelf',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const now = Timestamp.now();
    await setDoc(doc(db, 'families', FAMILY), {
      ownerId: 'mom',
      memberIds: ['mom', 'dad'],
      name: '우리 가족',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'users', 'mom'), {
      uid: 'mom',
      displayName: '엄마',
      familyId: FAMILY,
      activeChildId: null,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, `families/${FAMILY}/children/kid1`), {
      createdBy: 'mom',
      name: '하늘',
      birthYear: thisYear - 6,
      ageGroupOverride: null,
      interests: ['우주·원리'],
      dailyGoalMinutes: 20,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, `families/${FAMILY}/readingLogs/log1`), {
      ...baseLog('mom'),
      createdAt: now,
      updatedAt: now,
    });
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();

function baseLog(uid: string) {
  return {
    createdBy: uid,
    childId: 'default',
    bookId: 'custom',
    bookTitle: '구름빵',
    author: '백희나',
    language: 'ko',
    category: '문학',
    ageGroup: null,
    readDate: '2026-12-20',
    readingMinutes: 15,
    rating: 5,
    memo: '',
    isFavorite: false,
  };
}
const newLog = (uid: string, extra: Record<string, unknown> = {}) => ({
  ...baseLog(uid),
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra,
});

describe('가족 문서', () => {
  it('구성원은 읽을 수 있다', async () => {
    await assertSucceeds(getDoc(doc(as('dad'), 'families', FAMILY)));
  });
  it('비구성원은 읽을 수 없다', async () => {
    await assertFails(getDoc(doc(as('stranger'), 'families', FAMILY)));
  });
  it('구성원도 memberIds를 바꿀 수 없다', async () => {
    await assertFails(updateDoc(doc(as('mom'), 'families', FAMILY), { memberIds: ['mom', 'dad', 'x'] }));
  });
  it('비구성원이 스스로 memberIds에 들어갈 수 없다', async () => {
    await assertFails(updateDoc(doc(as('stranger'), 'families', FAMILY), { memberIds: ['mom', 'dad', 'stranger'] }));
  });
  it('초대 문서는 아무도 읽을 수 없다', async () => {
    await assertFails(getDoc(doc(as('mom'), `families/${FAMILY}/invites/abc`)));
  });
});

describe('독서 기록', () => {
  it('구성원은 공동 기록을 만들 수 있다', async () => {
    await assertSucceeds(addDoc(collection(as('dad'), `families/${FAMILY}/readingLogs`), newLog('dad')));
  });
  it('비구성원은 기록을 읽거나 만들 수 없다', async () => {
    await assertFails(getDoc(doc(as('stranger'), `families/${FAMILY}/readingLogs/log1`)));
    await assertFails(addDoc(collection(as('stranger'), `families/${FAMILY}/readingLogs`), newLog('stranger')));
  });
  it('작성자를 다른 사람으로 속일 수 없다', async () => {
    await assertFails(addDoc(collection(as('dad'), `families/${FAMILY}/readingLogs`), newLog('mom')));
  });
  it('허용되지 않은 필드는 거부된다', async () => {
    await assertFails(
      addDoc(collection(as('dad'), `families/${FAMILY}/readingLogs`), newLog('dad', { hacked: true })),
    );
  });
  it('카테고리·언어 enum 밖의 값은 거부된다', async () => {
    const c = collection(as('dad'), `families/${FAMILY}/readingLogs`);
    await assertFails(addDoc(c, newLog('dad', { category: '영어' })));
    await assertFails(addDoc(c, newLog('dad', { language: 'jp' })));
  });
  it('개별 기록은 존재하는 아이와 연령대가 필요하다', async () => {
    const c = collection(as('dad'), `families/${FAMILY}/readingLogs`);
    await assertSucceeds(addDoc(c, newLog('dad', { childId: 'kid1', ageGroup: '6-7세' })));
    await assertFails(addDoc(c, newLog('dad', { childId: 'kid1', ageGroup: null })));
    await assertFails(addDoc(c, newLog('dad', { childId: 'ghost', ageGroup: '6-7세' })));
  });
  it('클라이언트 시각으로 createdAt을 넣을 수 없다', async () => {
    await assertFails(
      addDoc(collection(as('dad'), `families/${FAMILY}/readingLogs`), newLog('dad', { createdAt: Timestamp.now() })),
    );
  });
  it('배우자가 쓴 기록도 수정할 수 있지만 작성자는 못 바꾼다', async () => {
    const ref = doc(as('dad'), `families/${FAMILY}/readingLogs/log1`);
    await assertSucceeds(updateDoc(ref, { isFavorite: true, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { createdBy: 'dad', updatedAt: serverTimestamp() }));
  });
  it('구성원은 기록을 삭제할 수 있다', async () => {
    await assertSucceeds(deleteDoc(doc(as('dad'), `families/${FAMILY}/readingLogs/log1`)));
  });
});

describe('아이 프로필', () => {
  const child = (uid: string, extra: Record<string, unknown> = {}) => ({
    createdBy: uid,
    name: '바다',
    birthYear: thisYear - 3,
    ageGroupOverride: null,
    interests: ['동물·생태'],
    dailyGoalMinutes: 15,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...extra,
  });
  it('유효한 프로필을 만들 수 있다', async () => {
    await assertSucceeds(setDoc(doc(as('mom'), `families/${FAMILY}/children/kid2`), child('mom')));
  });
  it('출생연도 범위와 관심사 목록을 검증한다', async () => {
    const ref = doc(as('mom'), `families/${FAMILY}/children/kid3`);
    await assertFails(setDoc(ref, child('mom', { birthYear: thisYear - 20 })));
    await assertFails(setDoc(ref, child('mom', { interests: ['아무거나'] })));
    await assertFails(
      setDoc(ref, child('mom', { interests: ['생각·질문', '우주·원리', '동물·생태', '사람·역사', '이야기·모험', '미술·음악'] })),
    );
  });
});

describe('사용자 문서', () => {
  it('본인은 활성 아이를 바꿀 수 있다', async () => {
    await assertSucceeds(updateDoc(doc(as('mom'), 'users/mom'), { activeChildId: 'kid1', updatedAt: serverTimestamp() }));
  });
  it('본인도 familyId는 바꿀 수 없다', async () => {
    await assertFails(updateDoc(doc(as('mom'), 'users/mom'), { familyId: 'other', updatedAt: serverTimestamp() }));
  });
  it('다른 사람의 사용자 문서는 읽을 수 없다', async () => {
    await assertFails(getDoc(doc(as('dad'), 'users/mom')));
  });
  it('클라이언트는 사용자 문서를 직접 만들 수 없다', async () => {
    await assertFails(
      setDoc(doc(as('newbie'), 'users/newbie'), {
        uid: 'newbie',
        displayName: '새 사용자',
        familyId: FAMILY,
        activeChildId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });
});

describe('사용량', () => {
  it('본인 사용량은 읽을 수 있지만 쓸 수 없다', async () => {
    await assertSucceeds(getDoc(doc(as('mom'), 'usage/mom/days/2026-12-20')));
    await assertFails(setDoc(doc(as('mom'), 'usage/mom/days/2026-12-20'), { lookupCount: 0 }));
  });
});
