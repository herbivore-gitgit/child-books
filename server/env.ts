// 다른 모듈보다 먼저 import되어 .env를 읽습니다(ESM은 import를 먼저 실행하므로 별도 모듈로 분리).
// 배포 환경에서는 .env 없이 환경변수를 직접 주입합니다.
try {
  process.loadEnvFile();
} catch {
  /* .env 없음 */
}
