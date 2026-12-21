import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { currentUser, requireAuth } from './server/auth';
import { HttpError, asyncRoute, errorHandler } from './server/errors';
import { familyRouter } from './server/family';
import { lookupBook, lookupInputSchema } from './server/lookupBook';
import { consumeDailyQuota, ipBurstLimit } from './server/rateLimit';
import type { LookupBookResponse } from './shared/types';

// .env 파일이 있으면 읽습니다(Node 22 내장). 배포 환경에서는 환경변수를 직접 주입하세요.
try {
  process.loadEnvFile?.();
} catch {
  /* .env 없음 */
}

const isProd = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 3000);
const appUrl = process.env.APP_URL ?? `http://localhost:${port}`;
const lookupLimit = Number(process.env.LOOKUP_DAILY_LIMIT ?? 100);
const rootDir = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.disable('x-powered-by');
// Cloud Run 등 프록시 뒤에서 실제 클라이언트 IP를 쓰기 위함
app.set('trust proxy', 1);

app.use(
  helmet({
    // 개발 서버(Vite HMR)는 인라인 스크립트를 쓰므로 운영에서만 CSP를 켭니다.
    contentSecurityPolicy: isProd
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", 'https://apis.google.com', 'https://www.gstatic.com'],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com'],
            imgSrc: ["'self'", 'data:', 'https://*.googleusercontent.com'],
            connectSrc: [
              "'self'",
              'https://*.googleapis.com',
              'https://*.firebaseio.com',
              'https://*.firebaseapp.com',
              'https://www.google.com',
            ],
            frameSrc: ["'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com'],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
          },
        }
      : false,
    // Google 로그인 팝업이 창을 닫을 수 있도록 허용
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  }),
);

// ── API ──
const api = express.Router();
api.use(express.json({ limit: '10kb' }));
api.use(ipBurstLimit(20));
// 브라우저는 같은 출처에서만 호출합니다. 다른 출처의 요청은 CORS 헤더가 없으므로 차단됩니다.

api.get('/health', (_req, res) => {
  res.json({ ok: true });
});

api.post(
  '/lookup-book',
  requireAuth,
  asyncRoute(async (req, res) => {
    const user = currentUser(res);
    const input = lookupInputSchema.parse(req.body);
    const remaining = await consumeDailyQuota(user.uid, 'lookupCount', lookupLimit);
    const books = await lookupBook(input);
    const body: LookupBookResponse = { books, remaining };
    res.json(body);
  }),
);

api.use(familyRouter(appUrl));

api.use((_req, _res, next) => next(new HttpError(404, '요청한 기능을 찾을 수 없어요.')));
api.use(errorHandler);
app.use('/api', api);

// ── 프론트엔드 ──
if (isProd) {
  const dist = path.join(rootDir, 'dist');
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}

app.use(errorHandler);

app.listen(port, () => {
  console.log(`아이의 책방 서버: http://localhost:${port} (${isProd ? 'production' : 'development'})`);
});
