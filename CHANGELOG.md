# 변경 내역

## 0.0.1

- 따옴표로 감싼 비밀번호는 코드 어디에 있든 감지(`const password = "..."`, `{ password: "..." }`, `api_key="..."`)
- 알려진 형식의 API 키, 토큰, 개인키, 하드코딩된 비밀번호, 비밀값 대체값 감지
- `.env*` 파일의 Git 추적·무시 상태 경고
- `secretlens-ignore` 주석과 `secretLens.disabledRules` 설정
