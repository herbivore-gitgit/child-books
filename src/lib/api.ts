import { auth } from './firebase';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** 로그인 토큰을 붙여 서버 API를 호출합니다. */
export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new ApiError(401, '로그인이 필요해요.');
  const token = await user.getIdToken();

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? (options.body ? 'POST' : 'GET'),
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    if ((e as Error)?.name === 'TimeoutError') {
      throw new ApiError(0, '서버가 응답하지 않아요. 잠시 후 다시 시도해 주세요.');
    }
    throw new ApiError(0, '인터넷 연결을 확인해 주세요.');
  }

  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? '요청을 처리하지 못했어요.');
  return data as T;
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  const code = (err as { code?: string })?.code;
  if (code === 'permission-denied') return '권한이 없어요. 새로고침 후 다시 시도해 주세요.';
  if (code === 'unavailable') return '인터넷 연결을 확인해 주세요.';
  return '문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
}
