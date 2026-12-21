import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';

// Cloud Run에서는 서비스 계정 기본 자격증명(ADC)을 사용합니다.
// 로컬에서는 `gcloud auth application-default login` 또는 에뮬레이터
// (FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST)를 사용하세요.
// 서비스 계정 키 파일은 만들지 않습니다.
const app =
  getApps()[0] ??
  initializeApp({
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID,
  });

export const adminAuth = getAuth(app);
export const db = getFirestore(app);
export { FieldValue, Timestamp };
