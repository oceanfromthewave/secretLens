import { describe, expect, it } from 'vitest';
import { RULES } from './rules';
import { findSecrets, MAX_LINE_LENGTH, MAX_TEXT_LENGTH } from './scan';

// 시험용 가짜 키는 조각을 이어 붙여 만든다. 소스에 키 모양의 글자가 그대로 있으면
// 다른 비밀값 스캐너(GitHub 등)가 진짜로 오인해 경고를 낼 수 있다. 모두 임의의 글자이고 실제 키가 아니다.
const j = (...parts: string[]) => parts.join('');
const FAKE = {
  aws: j('AKI', 'A', 'ABCDEFGHIJKLMNOP'),
  github: j('gh', 'p_', 'a'.repeat(36)),
  sk: j('sk', '-', 'abcdefghijklmnopqrstuv'),
  google: j('AI', 'za', 'A'.repeat(35)),
  slack: j('xo', 'xb-', '1234567890-abcdef'),
  stripe: j('sk', '_live_', 'abcdefghijklmnop'),
  privateKey: j('-----BEGIN RSA ', 'PRIVATE KEY-----'),
  jwt: j('ey', 'Jhbgc0123456789', '.', 'ey', 'Jzdwi0123456789', '.', 'abcdefghij12345'),
};

describe('findSecrets: 잡아야 하는 것', () => {
  it.each([
    ['aws-access-key', `const k = "${FAKE.aws}";`, FAKE.aws],
    ['github-token', `token: ${FAKE.github}`, FAKE.github],
    ['secret-key-sk', `OPENAI=${FAKE.sk}`, FAKE.sk],
    ['google-api-key', `key=${FAKE.google}`, FAKE.google],
    ['slack-token', `SLACK ${FAKE.slack}`, FAKE.slack],
    ['stripe-key', `STRIPE=${FAKE.stripe}`, FAKE.stripe],
    ['private-key', FAKE.privateKey, FAKE.privateKey],
    ['jwt', `Cookie: ${FAKE.jwt}`, FAKE.jwt],
    ['korean-rrn', 'id: 900101-1234567', '900101-1234567'],
    ['hardcoded-credential', 'DB_PASSWORD=hunter2hunter2', 'PASSWORD=hunter2hunter2'],
    ['hardcoded-credential', '  "apiKey": "abcd1234efgh",', 'apiKey": "abcd1234efgh"'],
    [
      'hardcoded-fallback',
      "const jwtSecret = process.env.JWT_SECRET || 'my_jwt_secret';",
      "process.env.JWT_SECRET || 'my_jwt_secret'",
    ],
    [
      'hardcoded-fallback',
      'const s = process.env.SECRET ?? "changeme-secret";',
      'process.env.SECRET ?? "changeme-secret"',
    ],
    [
      'hardcoded-fallback',
      'jwt.verify(t, process.env.JWT_SECRET || "fallback")',
      'process.env.JWT_SECRET || "fallback"',
    ],
    [
      'hardcoded-fallback',
      'SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-key")',
      'os.environ.get("SECRET_KEY", "dev-secret-key")',
    ],
    [
      'hardcoded-fallback',
      "token = os.getenv('API_TOKEN', 'abc123')",
      "os.getenv('API_TOKEN', 'abc123')",
    ],
  ])('%s: %s', (ruleId, line, secret) => {
    const findings = findSecrets(line);

    expect(findings.map((f) => f.ruleId)).toContain(ruleId);
    const found = findings.find((f) => f.ruleId === ruleId)!;
    // 위치가 정확해야 밑줄이 맞는 곳에 그어진다.
    expect(line.slice(found.startColumn, found.endColumn)).toBe(secret);
  });
});

describe('findSecrets: 잡으면 안 되는 것(오탐)', () => {
  it.each([
    'const a = 1;',
    'password: string,',
    'const password = getPassword();',
    'secret: process.env.SECRET,',
    'DB_PASSWORD=여기에_실제_비밀번호',
    'password = request.body.password;',
    'apiKey = <YOUR_KEY>',
    'const task-runner = 1',
    'passwordInput.value = ""',
    'api_key=${API_KEY}',
    'secret: true,',
    'const secretsManager = new SecretsManager();',
    'Authorization: `Bearer ${token}`',
    // 대체값이 있어도 비밀값 이름이 아니거나, 대체값이 비어 있거나, 값이 아니라 코드면 잡지 않는다.
    'const secret = process.env.JWT_SECRET;',
    'const port = process.env.PORT || 3000;',
    "const env = process.env.NODE_ENV || 'development';",
    "const url = process.env.KEYCLOAK_URL || 'http://localhost:8080';",
    "const k = process.env.API_KEY || '';",
    'x = os.environ.get("DEBUG", "false")',
    'const a = process.env.JWT_SECRET || process.env.OTHER_SECRET;',
    'const a = process.env.JWT_SECRET ?? getSecret();',
    'if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET 필요");',
  ])('%s', (line) => {
    expect(findSecrets(line)).toEqual([]);
  });

  it('빈 텍스트는 아무것도 찾지 않는다', () => {
    expect(findSecrets('')).toEqual([]);
  });
});

describe('findSecrets: 위치와 줄 처리', () => {
  it('줄 번호는 0부터 센다', () => {
    const findings = findSecrets(['a', 'b', `k = ${FAKE.aws}`].join('\n'));
    expect(findings).toHaveLength(1);
    expect(findings[0].line).toBe(2);
  });

  it('Windows 줄바꿈(CRLF)도 같은 결과를 낸다', () => {
    const lines = ['x = 1', 'DB_PASSWORD=hunter2hunter2', `k = ${FAKE.aws}`];
    const unix = findSecrets(lines.join('\n'));
    const windows = findSecrets(lines.join('\r\n'));

    expect(unix).toHaveLength(2);
    expect(windows).toEqual(unix);
  });

  it('한 줄에 값이 둘이면 둘 다 찾는다', () => {
    const line = `A=${FAKE.aws} B=${FAKE.aws}`;
    const findings = findSecrets(line);

    expect(findings.map((f) => f.startColumn)).toEqual([2, line.lastIndexOf(FAKE.aws)]);
  });

  it('같은 입력은 항상 같은 결과를 낸다 (정규식 상태가 남지 않는다)', () => {
    const text = `k = ${FAKE.aws}\nm = ${FAKE.aws}`;
    expect(findSecrets(text)).toEqual(findSecrets(text));
  });
});

describe('findSecrets: 겹치는 결과', () => {
  it('같은 값을 구체적인 규칙과 일반 규칙이 함께 잡으면 구체적인 것 하나만 남긴다', () => {
    const findings = findSecrets(`OPENAI_API_KEY=${FAKE.sk}`);

    expect(findings.map((f) => f.ruleId)).toEqual(['secret-key-sk']);
  });

  it('겹치지 않는 결과는 시작 위치 순서로 모두 남긴다', () => {
    const findings = findSecrets(`${FAKE.stripe} ${FAKE.aws}`);

    expect(findings.map((f) => f.ruleId)).toEqual(['stripe-key', 'aws-access-key']);
  });
});

describe('findSecrets: 따옴표로 감싼 값', () => {
  it.each([
    'const password = "hunter2hunter2";',
    "const apiKey = 'abcd1234efgh5678';",
    'String password = "hunter2hunter2";',
    'const config = { password: "hunter2hunter2", user: "a" };',
    'client = Client(api_key="abcd1234efgh5678")',
    'password: str = "hunter2hunter2"',
    'password := "hunter2hunter2"',
    "'password' => 'hunter2hunter2',",
    'SECRET_KEY = "django-insecure-abcdefghijklmnop"',
  ])('코드에서도 잡는다: %s', (line) => {
    const findings = findSecrets(line, { isCode: true });

    expect(findings.map((f) => f.ruleId)).toEqual(['hardcoded-credential']);
  });

  it.each([
    'ACCESS_TOKEN_KEY = "access_token"',
    'const API_KEY_HEADER = "x-api-key"',
    'resetPasswordUrl = "/reset-password/confirm"',
    'passwordType = "password"',
    'password = "abc..."',
    'client_secret: "{{ vault.secret }}"',
    'password: "••••••••"',
    'placeholder="Enter your password"',
    'if (password === "hunter2hunter2") {',
  ])('잡지 않는다: %s', (line) => {
    expect(findSecrets(line, { isCode: true })).toEqual([]);
    expect(findSecrets(line)).toEqual([]);
  });
});

describe('findSecrets: 이름표 같은 값 구분', () => {
  it.each([
    'password = "mysecretkey"',
    'const secret = "mysecretvalue"',
    'secret = "secretvalue"',
    'api_key = "mykeyvalue123"',
  ])('구분자 없는 값은 비밀번호로 본다: %s', (line) => {
    expect(findSecrets(line, { isCode: true }).map((f) => f.ruleId)).toEqual([
      'hardcoded-credential',
    ]);
  });

  it.each(['TOKEN_KEY = "auth_token"', 'KEY_NAME = "x-api-key"', 'secretName = "my-secret-name"'])(
    '_ 나 - 로 이어진 이름표는 잡지 않는다: %s',
    (line) => {
      expect(findSecrets(line, { isCode: true })).toEqual([]);
    },
  );
});

describe('findSecrets: 코드와 설정 파일의 차이', () => {
  const unquoted = ['DB_PASSWORD=hunter2hunter2', 'password: hunter2hunter2'];

  it.each(unquoted)('설정 파일에서는 따옴표 없는 값도 잡는다: %s', (line) => {
    expect(findSecrets(line).map((f) => f.ruleId)).toEqual(['hardcoded-credential']);
  });

  it.each([...unquoted, 'self.password = password', 'password = parsed.password'])(
    '코드에서는 따옴표 없는 값을 잡지 않는다: %s',
    (line) => {
      expect(findSecrets(line, { isCode: true })).toEqual([]);
    },
  );

  it('이름과 같은 말(password = password)은 설정 파일에서도 잡지 않는다', () => {
    expect(findSecrets('self.password = password')).toEqual([]);
  });
});

describe('findSecrets: 너무 긴 줄과 문서', () => {
  it('아주 긴 한 줄은 건너뛰고 오래 걸리지 않는다', () => {
    const start = Date.now();

    expect(findSecrets('password'.repeat(125_000))).toEqual([]);
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it('긴 줄 다음 줄은 정상으로 검사한다', () => {
    const findings = findSecrets(`${'a'.repeat(MAX_LINE_LENGTH + 1)}\nk = "${FAKE.aws}"`);

    expect(findings.map((f) => f.line)).toEqual([1]);
  });

  it('문서가 너무 크면 검사하지 않는다', () => {
    expect(findSecrets(`k = "${FAKE.aws}"\n${'x\n'.repeat(MAX_TEXT_LENGTH)}`)).toEqual([]);
  });
});

describe('findSecrets: 더 많은 키 형식', () => {
  const j2 = (...parts: string[]) => parts.join('');
  const more: [string, string, string][] = [
    [
      'gitlab-token',
      'token: ' + j2('gl', 'pat-', 'a1B2c3D4e5F6g7H8i9J0'),
      j2('gl', 'pat-', 'a1B2c3D4e5F6g7H8i9J0'),
    ],
    ['npm-token', 'NPM=' + j2('np', 'm_', 'a'.repeat(36)), j2('np', 'm_', 'a'.repeat(36))],
    ['huggingface-token', 'HF=' + j2('h', 'f_', 'A'.repeat(34)), j2('h', 'f_', 'A'.repeat(34))],
    [
      'sendgrid-key',
      'k=' + j2('S', 'G.', 'a'.repeat(22), '.', 'b'.repeat(43)),
      j2('S', 'G.', 'a'.repeat(22), '.', 'b'.repeat(43)),
    ],
    [
      'telegram-bot-token',
      'bot ' + j2('123456789', ':', 'AA', 'c'.repeat(33)),
      j2('123456789', ':', 'AA', 'c'.repeat(33)),
    ],
    [
      'url-credentials',
      'DATABASE_URL=postgres://app:s3cretPw@db.example.com/app',
      'postgres://app:s3cretPw@',
    ],
    ['url-credentials', 'redis://:longpassword9@cache:6379', 'redis://:longpassword9@'],
    ['hardcoded-token', 'const token = "abcd1234efgh5678ijkl";', 'token = "abcd1234efgh5678ijkl"'],
    ['hardcoded-token', "csrfToken: 'a1b2c3d4e5f6a7b8c9d0'", "csrfToken: 'a1b2c3d4e5f6a7b8c9d0'"],
  ];

  it.each(more)('%s: %s', (ruleId, line, secret) => {
    const found = findSecrets(line, { isCode: true }).find((f) => f.ruleId === ruleId);

    expect(found, ruleId).toBeDefined();
    expect(line.slice(found!.startColumn, found!.endColumn)).toBe(secret);
  });

  it.each([
    'https://user:password@example.com/path',
    'postgres://postgres:postgres@localhost/db',
    'mongodb://${USER}:${PASS}@host/db',
    'jdbc:postgresql://localhost:5432/mydb',
    'http://localhost:3000/api',
    'git@github.com:owner/repo.git',
    'const token = "";',
    'const token = "Bearer";',
    'const tokenKey = "access_token";',
    'const token = req.headers.authorization;',
    'const tokenUrl = "https://example.com/oauth/token1234567890";',
    'const token = "abcdefghijklmnopqrstu";',
    'const t = process.env.TOKEN1234567890123;',
  ])('잡지 않는다: %s', (line) => {
    expect(findSecrets(line, { isCode: true })).toEqual([]);
  });
});

describe('findSecrets: 무시와 끄기', () => {
  it('secretlens-ignore 주석이 있는 줄은 검사하지 않는다', () => {
    expect(findSecrets(`k = "${FAKE.aws}"; // secretlens-ignore`)).toEqual([]);
    expect(findSecrets(`k = "${FAKE.aws}"; # SecretLens-Ignore`)).toEqual([]);
  });

  it('무시 주석은 그 줄에만 적용된다', () => {
    const findings = findSecrets(`a = "${FAKE.aws}" // secretlens-ignore\nb = "${FAKE.aws}"`);

    expect(findings.map((f) => f.line)).toEqual([1]);
  });

  it('secretlens-ignore-next-line 주석은 다음 줄 하나만 건너뛴다', () => {
    const text = [`// secretlens-ignore-next-line`, `a = "${FAKE.aws}"`, `b = "${FAKE.aws}"`].join(
      '\n',
    );

    expect(findSecrets(text).map((f) => f.line)).toEqual([2]);
  });

  it('disabledRules에 적은 규칙만 건너뛴다', () => {
    const text = `a = "${FAKE.aws}"\nCookie: ${FAKE.jwt}`;

    const findings = findSecrets(text, { disabledRules: ['jwt'] });

    expect(findings.map((f) => f.ruleId)).toEqual(['aws-access-key']);
  });

  it('모르는 규칙 id를 적어도 오류 없이 모두 검사한다', () => {
    expect(findSecrets(`a = "${FAKE.aws}"`, { disabledRules: ['nope'] })).toHaveLength(1);
  });
});

describe('findSecrets: 값을 새기지 않는다', () => {
  it('결과 어디에도 찾은 값이 들어 있지 않다', () => {
    const json = JSON.stringify(findSecrets(`k = ${FAKE.aws}\nDB_PASSWORD=hunter2hunter2`));

    expect(json).not.toContain(FAKE.aws);
    expect(json).not.toContain('hunter2');
  });
});

describe('RULES: 규칙 목록 점검', () => {
  it('모든 규칙은 g 플래그가 있다 (matchAll에 필요)', () => {
    for (const rule of RULES) {
      expect(rule.pattern.flags, rule.id).toContain('g');
    }
  });

  it('규칙 ID는 중복되지 않는다', () => {
    const ids = RULES.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
