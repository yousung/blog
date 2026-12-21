# blog-publish 운영 가이드

## 워크플로우 개요
- 파일: `.github/workflows/deploy.yml`
- 트리거:
  - `master` push: 검증 + 빌드 + GitHub Pages 배포
  - `workflow_dispatch`: 수동 실행
- 새 글 발행: 검증을 마친 변경을 일반 `master` push로 반영하면 자동 배포된다. 배포 태그는 필요 없다.
- 배포 확인: Actions에서 `Deploy Astro to GitHub Pages` 실행과 `deploy` job 완료를 확인하고, 홈과 새 글 URL 응답을 확인한다.

## 실패 로그 확인 포인트
1. `validate` job
- 메시지 예시: `Frontmatter schema violation`
- 조치: 해당 파일의 누락 필드/형식 수정

2. `build` job
- 메시지 예시: `Built site with ...` 미출력/스크립트 에러
- 조치: `scripts/build-site.mjs` 로그 확인 및 수정

3. `deploy` job
- 메시지 예시: Pages 권한/환경 관련 실패
- 조치: 저장소 Settings > Pages 가 GitHub Actions 소스로 설정됐는지 확인

## 로컬 사전 검증
```bash
node scripts/validate-frontmatter.mjs src/content/posts
node scripts/build-site.mjs
```
