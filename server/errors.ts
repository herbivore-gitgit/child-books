import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** async 라우트 핸들러의 예외를 에러 미들웨어로 넘깁니다. */
export function asyncRoute(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: '입력값을 확인해 주세요.' });
    return;
  }
  if (err instanceof HttpError) {
    for (const [k, v] of Object.entries(err.headers)) res.setHeader(k, v);
    res.status(err.status).json({ error: err.message });
    return;
  }
  // express.json()이 던지는 오류
  const status = (err as { status?: number; type?: string }).status;
  if (status === 413) {
    res.status(413).json({ error: '요청이 너무 커요.' });
    return;
  }
  if (status === 400) {
    res.status(400).json({ error: '요청 형식이 올바르지 않아요.' });
    return;
  }
  // 요청 본문·토큰은 남기지 않습니다.
  console.error(`[error] ${req.method} ${req.path}`, err instanceof Error ? err.message : err);
  res.status(500).json({ error: '서버에서 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
};
