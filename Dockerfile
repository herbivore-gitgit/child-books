# Cloud Run 배포용: 정적 파일 + API를 한 컨테이너에서 서빙
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci || npm install
COPY . .
# VITE_FIREBASE_* 값은 빌드 시점에 번들에 들어갑니다(공개되어도 되는 값).
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_APP_ID
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN (npm ci --omit=dev || npm install --omit=dev) && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server.ts ./
COPY server ./server
COPY shared ./shared
USER node
EXPOSE 8080
ENV PORT=8080
CMD ["npx", "tsx", "server.ts"]
