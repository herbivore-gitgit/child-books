# 아이의 책방

아이의 연령과 관심사에 맞는 책을 찾고, 매일 읽은 책을 한글/영어로 나눠 기록하는 가족용 독서 기록장입니다.
부부가 같은 기록을 함께 보고 쓸 수 있습니다.

> **현재 상태: 1단계(기록 핵심과 가족 공유)**
> 이 코드는 의존성 설치 없이 작성되어 아직 빌드·테스트를 돌려 보지 않았습니다.
> 처음 받으면 아래 순서대로 `npm install` → `npm run typecheck` → `npm run test:rules` → `npm run build`를 실행해 확인해 주세요.

## 단계별 범위

| 단계 | 범위 | 상태 |
| --- | --- | --- |
| 1 | Google 로그인, 가족 생성·초대·참여·나가기, 아이 프로필, 책 기록하기(도서 검색 포함), 일일 기록 달력, 보안 규칙, 서버 인증·호출 한도 | 이 저장소 |
| 2 | 맞춤 추천 요약, 카테고리 서재, 추천 책장(`curatedBooks` + 직접 추가), 데이터 내보내기·계정 삭제 | 예정 |
| 3 | 아이의 질문(AI 추천 + 실존 검증), PWA 설치, App Check, 개인정보처리방침·동의 화면 | 예정 |

나머지 탭은 "n단계에서 열려요" 화면으로 자리만 잡혀 있습니다.

## 구조

```
server.ts              Express 진입점 (개발: Vite 미들웨어 / 운영: dist 정적 서빙)
server/
  auth.ts              Firebase ID 토큰 검증 미들웨어
  rateLimit.ts         uid별 하루 호출 한도(Firestore) + IP 버스트 제한
  family.ts            가족 준비·초대·참여·내보내기 API (Admin SDK)
  lookupBook.ts        국립중앙도서관 → Open Library 검색, KDC 분류, Gemini 보강
  kdc.ts               KDC → 12개 카테고리 매핑
shared/                클라이언트·서버 공통 상수·타입·연령 계산
src/
  context/AppContext   로그인·가족·아이 프로필 상태
  lib/repo.ts          Firestore 읽기·쓰기 (오프라인 캐시)
  pages/               일일 기록, 아이 프로필, 가족 공유, 초대 참여
  components/          헤더·하단 탭바, 책 기록 모달, 기록 카드, 접근성 모달
firestore.rules        가족 구성원 기반 보안 규칙
tests/                 보안 규칙 테스트 (에뮬레이터)
```

데이터는 `/families/{familyId}` 아래에 저장되고, 그 가족의 `memberIds`에 있는 사람만 읽고 쓸 수 있습니다.
가족 구성원 변경과 초대는 서버만 할 수 있습니다.

## 처음 설정하기

### 1. 설치

```bash
npm install
cp .env.example .env
```

### 2. Firebase 프로젝트

1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트를 만듭니다.
2. **Authentication → 로그인 방법**에서 Google을 켭니다.
3. **Firestore Database**를 만듭니다(지역: `asia-northeast3` 서울 권장).
4. **프로젝트 설정 → 내 앱**에서 웹 앱을 추가하고, 표시되는 값을 `.env`의 `VITE_FIREBASE_*`에 넣습니다.
   `FIREBASE_PROJECT_ID`에도 같은 프로젝트 ID를 넣습니다.
5. 보안 규칙과 인덱스를 배포합니다.

```bash
npx firebase login
npx firebase use --add        # 프로젝트 선택
npm run deploy:rules
```

### 3. 서버 자격증명(로컬)

서버는 Admin SDK로 가족 문서를 만듭니다. 로컬에서는 아래 중 하나를 쓰세요. 서비스 계정 키 파일은 만들지 않습니다.

- `gcloud auth application-default login` 후 실행
- 또는 에뮬레이터 사용: `npm run emulators`를 켜고, `.env`에 다음을 추가

```
VITE_USE_EMULATORS=true
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
```

### 4. 외부 API 키 (선택)

- `NLK_API_KEY`: [국립중앙도서관 ISBN 서지정보 Open API](https://www.nl.go.kr/seoji/)에서 발급. 없으면 Open Library만 검색합니다.
- `GEMINI_API_KEY`: 검색 결과의 카테고리·연령·예상 시간·한 줄 소개를 보강합니다. 없으면 규칙 기반 기본값을 씁니다.

> 국립중앙도서관 응답 필드(`TITLE`, `AUTHOR`, `PUBLISHER`, `EA_ISBN`, `SUBJECT`)는 공식 문서 기준으로 작성했습니다.
> 키를 발급받으면 실제 응답과 한 번 대조해 주세요.

### 5. 실행

```bash
npm run dev          # http://localhost:3000
```

## 확인 명령

```bash
npm run typecheck    # 클라이언트 + 서버 타입 검사
npm run test:rules   # 보안 규칙 테스트 (Java 필요, 에뮬레이터 자동 실행)
npm run build        # 프론트엔드 빌드
```

## API

모든 `/api/*`는 `Authorization: Bearer <Firebase ID 토큰>`이 필요합니다. 본문은 10KB까지 받습니다.

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| POST | `/api/me/bootstrap` | 첫 로그인 시 사용자·가족 문서 준비 |
| GET | `/api/family` | 가족 정보와 구성원(이메일 일부 마스킹) |
| GET | `/api/family/invites` | 사용 전 초대 목록(관리자) |
| POST | `/api/family/invites` | 초대 링크 생성(관리자, 72시간·1회용, 최대 3개) |
| DELETE | `/api/family/invites/:id` | 초대 취소(관리자) |
| POST | `/api/family/invites/preview` | 초대 확인 `{ token }` |
| POST | `/api/family/join` | 가족 참여 `{ token, migrateLogs }` |
| DELETE | `/api/family/members/:uid` | 구성원 내보내기(관리자) / 본인 나가기 |
| POST | `/api/lookup-book` | 도서 검색 `{ title, author?, defaultAgeGroup? }` (하루 100회) |

PRD와 다른 점: 초대 토큰은 URL 경로나 쿼리가 아니라 fragment(`/join#token=…`)에 넣고, 확인 API도 `POST` 본문으로 받습니다.
토큰이 서버 접근 로그와 Referer 헤더에 남지 않게 하기 위해서입니다. 서버에는 토큰의 SHA-256 해시만 저장합니다.

## 배포 (Cloud Run 예시)

```bash
gcloud run deploy kids-bookshelf --source . --region asia-northeast3 \
  --set-env-vars APP_URL=https://<도메인>,FIREBASE_PROJECT_ID=<프로젝트> \
  --set-secrets NLK_API_KEY=nlk-api-key:latest,GEMINI_API_KEY=gemini-api-key:latest
```

`VITE_FIREBASE_*`는 빌드 시점에 번들에 들어가는 공개 값입니다. 배포 전에 `.env.production` 파일을 만들어 이 값들**만** 넣어 두세요(비밀값은 넣지 마세요). `.env`는 컨테이너에 들어가지 않습니다.
배포 후 Firebase 콘솔 **Authentication → 설정 → 승인된 도메인**에 서비스 도메인을 추가합니다.
