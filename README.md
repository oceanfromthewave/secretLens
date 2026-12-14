# SecretLens

코드와 설정 파일에 들어간 API 키, 비밀번호, 토큰을 커밋하기 전에 알려 주는 VS Code 확장입니다.

AI로 코드를 만들고 바로 배포할 때 흔히 생기는 실수를 겨냥합니다.

- `.env.production` 같은 환경변수 파일을 그대로 커밋
- `process.env.SECRET || "my_secret"`처럼 비밀값을 코드에 적어 둔 대체값
- `.gitignore`가 `.env`만 막고 `.env.*`는 막지 못하는 상태

모든 검사는 내 컴퓨터 안에서만 이루어지고, 파일 내용을 외부로 보내지 않습니다. 감지한 값은 경고 메시지나 로그에도 남기지 않습니다.

## 설치

- [Visual Studio Marketplace에서 설치](https://marketplace.visualstudio.com/items?itemName=secretlens.secret-lens)
- 또는 VS Code 확장 탭에서 `SecretLens`를 검색하거나, 명령 팔레트(`Ctrl+P`)에 아래를 입력합니다.

```
ext install secretlens.secret-lens
```

## 무엇을 찾나

| 종류                             | 예                                                                                                     | 표시 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ | ---- |
| 알려진 형식의 키                 | AWS, GitHub, GitLab, npm, Hugging Face, SendGrid, Slack, Stripe, Google, 텔레그램 봇, `sk-` 키, 개인키 | 오류 |
| 토큰·인증 정보                   | JWT, `Bearer` 토큰, `password = "값"`, 길고 복잡한 `token = "값"`                                      | 경고 |
| 주소 속 비밀번호                 | `postgres://사용자:비밀번호@호스트`                                                                    | 경고 |
| 주민등록번호 모양                | `900101-1234567`                                                                                       | 경고 |
| 비밀값 대체값                    | `process.env.X \|\| "값"`, `os.environ.get("X", "값")`                                                 | 경고 |
| Git에 올라간 `.env*` 파일        | 이미 추적 중                                                                                           | 오류 |
| `.gitignore`에 없는 `.env*` 파일 | 커밋하면 올라감                                                                                        | 경고 |

`.env.example`, `.env.sample` 같은 견본 파일은 경고하지 않습니다. `.gitignore`로 막힌 `.env` 파일은 비밀값이 들어 있는 게 정상이므로 내용 경고도 하지 않습니다.

## 경고 줄이기

- **빠른 수정:** 밑줄 위에서 전구(`Ctrl+.`)를 눌러 "이 줄 무시"나 "이 규칙 끄기"를 고릅니다.
- **한 줄만 건너뛰기:** 그 줄에 `secretlens-ignore`를, 다음 줄을 건너뛰려면 그 위에 `secretlens-ignore-next-line`을 주석으로 적습니다. (`// secretlens-ignore-next-line`, `# secretlens-ignore-next-line`)
- **파일 제외:** 설정 `secretLens.excludeFiles`에 glob을 적습니다. 기본으로 `node_modules`, `*.min.js`, 잠금 파일은 빠져 있습니다. 테스트 파일도 빼려면 `**/*.test.*`를 추가하세요.
- **규칙 끄기:** 설정 `secretLens.disabledRules`에 규칙 ID를 적습니다. 밑줄에 마우스를 올리면 보이는 코드가 규칙 ID입니다. 예: `["jwt", "hardcoded-fallback"]`

## 알아 둘 점

- 신뢰하지 않는 폴더(Restricted Mode)에서는 파일 내용 검사만 하고, `.env` 파일의 Git 상태 확인은 하지 않습니다.
- `.env` 파일의 Git 상태는 파일을 열 때, 저장할 때, 그리고 `.gitignore`나 Git 인덱스가 바뀔 때(터미널에서 `git add`, `git rm` 등) 다시 확인합니다.
- 소스 코드(JS/TS, Python, Java 등)에서는 따옴표로 감싼 값만 비밀번호로 봅니다. `password = parsed.password`처럼 변수를 가리키는 코드를 오탐하지 않기 위해서입니다. 따옴표 없는 값(`DB_PASSWORD=값`)은 `.env`, yaml, properties 같은 설정 파일에서만 잡습니다.
- 한 줄이 5,000자를 넘거나 문서가 2MB를 넘으면 검사하지 않습니다. 압축한 코드나 큰 데이터 파일에서 편집기가 느려지는 것을 막기 위해서입니다.
- 패턴으로 찾기 때문에 오탐과 미탐이 있을 수 있습니다. 비밀값이 없다는 보증이 아니라 실수를 줄이는 보조 도구입니다.

## 개발

```bash
pnpm install
pnpm watch             # 저장할 때마다 dist를 다시 만든다
# VS Code에서 F5 → 확장 개발용 창이 열린다
pnpm typecheck         # 타입 검사
pnpm test              # 단위 테스트
pnpm test:integration  # 진짜 VS Code(최소 지원 버전 1.100)를 내려받아 띄워서 하는 통합 시험
pnpm test:vsix         # 만든 .vsix를 진짜로 설치해서 같은 통합 시험
pnpm package           # 설치 파일(.vsix) 만들기
```

## 라이선스

MIT
