# SecretLens

코드와 설정 파일에 들어간 API 키, 비밀번호, 토큰을 커밋하기 전에 알려 주는 VS Code 확장입니다.

AI로 코드를 만들고 바로 배포할 때 흔히 생기는 실수를 겨냥합니다.

- `.env.production` 같은 환경변수 파일을 그대로 커밋
- `process.env.SECRET || "my_secret"`처럼 비밀값을 코드에 적어 둔 대체값
- `.gitignore`가 `.env`만 막고 `.env.*`는 막지 못하는 상태

모든 검사는 내 컴퓨터 안에서만 이루어지고, 파일 내용을 외부로 보내지 않습니다.

> 개발 중입니다. 아직 마켓플레이스에 올라가지 않았습니다.

## 개발

```bash
pnpm install
pnpm watch      # 저장할 때마다 dist를 다시 만든다
# VS Code에서 F5 → 확장 개발용 창이 열린다
pnpm typecheck  # 타입 검사
pnpm test       # 단위 테스트
pnpm test:integration  # 진짜 VS Code(최소 지원 버전 1.100)를 내려받아 띄워서 하는 통합 시험
```

## 라이선스

MIT
