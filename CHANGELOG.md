# 변경 내역

## 0.0.2

- 마켓플레이스 설명에 설치 링크 추가

## 0.0.1

- 설정 `secretLens.excludeFiles`로 파일 제외
- 빠른 수정(이 줄 무시, 이 규칙 끄기)과 `secretlens-ignore-next-line`
- GitLab, npm, Hugging Face, SendGrid, 텔레그램 키와 주소 속 비밀번호, `token` 값 감지
- 터미널에서 git을 쓰거나 `.gitignore`를 고치면 저장하지 않아도 경고 갱신
- 따옴표로 감싼 비밀번호는 코드 어디에 있든 감지(`const password = "..."`, `{ password: "..." }`, `api_key="..."`)
- 알려진 형식의 API 키, 토큰, 개인키, 하드코딩된 비밀번호, 비밀값 대체값 감지
- `.env*` 파일의 Git 추적·무시 상태 경고
- `secretlens-ignore` 주석과 `secretLens.disabledRules` 설정
