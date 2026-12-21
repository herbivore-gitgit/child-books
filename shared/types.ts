import type { AgeGroup, Category, Interest, Language } from './constants';

/** Firestore Timestamp(클라이언트/서버 SDK 공통 형태) */
export interface TimestampLike {
  toMillis(): number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  familyId: string;
  activeChildId: string | null;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface Family {
  ownerId: string;
  memberIds: string[];
  name: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface ChildProfile {
  createdBy: string;
  name: string;
  birthYear: number;
  ageGroupOverride: AgeGroup | null;
  interests: Interest[];
  dailyGoalMinutes: number;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface ReadingLog {
  createdBy: string;
  /** 'default'면 모든 아이 함께 읽은 공동 기록 */
  childId: string;
  bookId: string;
  bookTitle: string;
  author: string;
  language: Language;
  category: Category;
  /** 공동 기록이고 아이 프로필이 있으면 null */
  ageGroup: AgeGroup | null;
  readDate: string;
  readingMinutes: number;
  rating: number;
  memo: string;
  isFavorite: boolean;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export type WithId<T> = T & { id: string };

// ── API 응답 ──

export interface FamilyMember {
  uid: string;
  displayName: string;
  maskedEmail: string;
  role: 'owner' | 'member';
}

export interface FamilyInfoResponse {
  family: { id: string; name: string; ownerId: string };
  members: FamilyMember[];
}

export interface InviteSummary {
  id: string;
  expiresAt: string;
}

export interface CreateInviteResponse {
  inviteUrl: string;
  expiresAt: string;
}

export interface InvitePreviewResponse {
  familyName: string;
  ownerName: string;
  alreadyMember: boolean;
  /** 현재 혼자 쓰는 가족에 기록이나 아이 프로필이 있어서 가져갈 수 있는지 */
  canMigrate: boolean;
}

export interface LookupBookResult {
  id: string;
  title: string;
  author: string;
  publisher: string;
  isbn: string | null;
  language: Language;
  category: Category;
  ageGroup: AgeGroup;
  estimatedMinutes: number;
  summary: string;
  source: 'nlk' | 'openlibrary';
}

export interface LookupBookResponse {
  books: LookupBookResult[];
  remaining: number;
}
