import type { RequestHandler } from 'express';
import { HttpError } from './errors';
import { FieldValue, db } from './firebaseAdmin';

/** 한국 시간 기준 오늘 날짜(YYYY-MM-DD) */
export function kstDayKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
}

function secondsUntilKstMidnight(now: Date = new Date()): number {
  const kstNow = new Date(now.getTime() + 9 * 3600_000);
  const next = Date.UTC(kstNow.getUTCFullYear(), kstNow.getUTCMonth(), kstNow.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - kstNow.getTime()) / 1000));
}

export type QuotaKind = 'lookupCount' | 'recommendCount';

/**
 * uid별 하루 호출 한도를 소모합니다. 한도를 넘으면 429를 던집니다.
 * 기록은 /usage/{uid}/days/{YYYY-MM-DD}에 남고, 클라이언트는 읽기만 할 수 있습니다.
 */
export async function consumeDailyQuota(uid: string, kind: QuotaKind, limit: number): Promise<number> {
  const ref = db.doc(`usage/${uid}/days/${kstDayKey()}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = (snap.get(kind) as number | undefined) ?? 0;
    if (used >= limit) {
      throw new HttpError(429, '오늘 사용할 수 있는 횟수를 모두 썼어요. 내일 다시 시도해 주세요.', {
        'Retry-After': String(secondsUntilKstMidnight()),
      });
    }
    tx.set(ref, { [kind]: FieldValue.increment(1) }, { merge: true });
    return limit - used - 1;
  });
}

/**
 * IP당 짧은 구간 호출 제한(메모리 기반).
 * 인스턴스마다 따로 세므로 대략적인 버스트 방지용입니다. 정확한 한도는 consumeDailyQuota가 담당합니다.
 */
export function ipBurstLimit(maxPerWindow: number, windowMs = 60_000): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [key, v] of hits) if (v.resetAt <= now) hits.delete(key);
  }, windowMs).unref();

  return (req, _res, next) => {
    const key = req.ip ?? 'unknown';
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > maxPerWindow) {
      next(
        new HttpError(429, '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.', {
          'Retry-After': String(Math.ceil((entry.resetAt - now) / 1000)),
        }),
      );
      return;
    }
    next();
  };
}
