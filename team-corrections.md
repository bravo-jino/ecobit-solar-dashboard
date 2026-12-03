# 팀 공용 보정 배포

Cloudflare Pages의 운영 프로젝트에서 다음 설정을 사용합니다.

1. D1 데이터베이스를 만들고 `migrations/0001_corrections.sql`을 적용합니다.
2. Pages 프로젝트의 운영 환경에 해당 D1을 `CORRECTIONS_DB` 이름으로 연결합니다.
3. Cloudflare Access로 대시보드와 동일 도메인의 `/api/corrections`를 보호합니다. 기존 Access 애플리케이션의 발급자 URL을 `ACCESS_ISSUER`, 애플리케이션 Audience를 `ACCESS_AUD` 변수로 지정합니다. `CORRECTION_EDITORS`에는 편집 권한을 줄 직원 이메일을 쉼표로 구분해 등록합니다.
4. 같은 커밋을 Pages에 배포합니다. 빌드에서 `package.json`의 의존성을 설치하고 `functions/`가 API로 배포되는지 확인합니다. 기존 GitHub Pages 주소에서는 브라우저 저장 기능을 계속 사용할 수 있습니다.
5. 서로 다른 브라우저로 검증합니다. 편집 권한이 있는 계정에서 보정한 후, 다른 계정으로 접속해 동일 좌표와 수정 이력을 확인합니다.

기존 보정은 GitHub Pages에서 **내 보정 내보내기**로 내려받고 팀 주소의 **기존 보정 가져오기**로 가져옵니다. 이전 이력은 파일에 보관됩니다. 팀 DB에는 가져온 좌표와 가져온 계정 및 시각이 기록됩니다. 팀에서 이미 편집한 정류장은 건너뜁니다.

건물 보정은 선택한 외곽선을 동서·남북으로 평행 이동하고 높이를 조정합니다. 현재 건물 데이터 버전과 연결됩니다. 건물 데이터 파일을 갱신하면 기존 외곽선 식별자와 대조해 매핑을 검증한 뒤 버전을 변경합니다.

## Workers Builds로 배포하는 경우

Cloudflare 배포 명령이 `npx wrangler deploy`인 프로젝트는 저장소의 `wrangler.toml`과 `worker.js`를 사용합니다. 프로젝트 이름은 `ecobit-solar-dashboard`입니다. Wrangler가 정적 파일을 준비한 뒤 Worker와 함께 배포합니다.

첫 배포 후 Workers 프로젝트의 런타임 설정에서 `CORRECTIONS_DB`와 위 Access 변수를 연결합니다. Workers Builds의 빌드 변수 대신 Worker 런타임 변수에 설정합니다. 팀 주소에서 `/api/corrections` 호출이 인증된 계정으로 JSON을 반환하는지 확인합니다.
