import type { RequestHandler, Response } from 'express';
import { adminAuth } from './firebaseAdmin';
import { HttpError, asyncRoute } from './errors';

export interface AuthedUser {
  uid: string;
  name: string;
  email: string | null;
  /** 토큰 발급 시각(초) — 민감 작업의 재인증 확인용 */
  authTime: number;
}

/** Authorization: Bearer <Firebase ID 토큰>을 검증하고 res.locals.user에 담습니다. */
export const requireAuth: RequestHandler = asyncRoute(async (req, res, next) => {
  const header = req.header('authorization') ?? '';
  const match = /^Bearer (.+)$/.exec(header);
  if (!match) throw new HttpError(401, '로그인이 필요해요.');
  try {
    const decoded = await adminAuth.verifyIdToken(match[1]);
    const user: AuthedUser = {
      uid: decoded.uid,
      name: typeof decoded.name === 'string' && decoded.name ? decoded.name : '보호자',
      email: decoded.email ?? null,
      authTime: decoded.auth_time,
    };
    res.locals.user = user;
  } catch {
    throw new HttpError(401, '로그인이 만료되었어요. 다시 로그인해 주세요.');
  }
  next();
});

export function currentUser(res: Response): AuthedUser {
  const user = res.locals.user as AuthedUser | undefined;
  if (!user) throw new HttpError(401, '로그인이 필요해요.');
  return user;
}
