import type { Severity } from './types';

/** 한 줄에서 비밀값을 찾는 규칙 하나. */
export interface Rule
{
    /** 규칙 이름. SecretFinding.ruleId로 그대로 나간다. 한 번 정하면 바꾸지 않는다. */
    id: string;
    /** 사용자에게 보여 줄 설명. 찾은 값은 넣지 않는다. */
    message: string;
    severity: Severity;
    /** 한 줄에 적용하는 정규식. 여러 번 찾을 수 있도록 반드시 g 플래그를 붙인다. */
    pattern: RegExp;
    /**
     * 설정 파일(.env, yaml 등)에서만 추가로 적용하는 정규식. 같은 규칙으로 취급한다.
     * 코드에서는 따옴표 없는 값(self.password = password)이 변수 참조라서 오탐이 많아 쓰지 않는다.
     */
    configPattern?: RegExp;
}

// "password = ..." 줄에서 값이 진짜 비밀이 아닌 경우를 걸러낸다.
// 코드 참조(process.env...), 템플릿(${...}, {{...}}, <...>), 경로·주소(/..., https://...), 안내용 값(your..., xxx, ..., ••••, 여기에...),
// 타입 이름(string 등), 이름표 같은 값(password = password, TOKEN_KEY = "auth_token", 글자와 _ - 로만 이뤄지고 _ 나 - 가 있는 것)
const NOT_A_REAL_VALUE = [
    '(?!',
    '(?:process\\.|import\\.meta|os\\.environ|env\\.|\\$|<|%|\\{|/|https?:|your|x{3,}|\\*{3,}|•|changeme|example|placeholder|여기에)',
    '|(?:string|number|boolean|any|undefined|null|true|false)\\b',
    '|(?:password|passwd|secret|token|key)(?=[\'"`\\s,)]|$)',
    '|(?=[a-z]*[_-])[a-z_-]*(?:password|passwd|secret|token|key)[a-z_-]*(?=[\'"`\\s,)]|$)',
    '|[^\\s\'"`]*\\.\\.\\.',
    ')',
].join('');

const CREDENTIAL_NAME = '(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)';

// 이름 뒤에서 값 앞까지: 따옴표, 타입 표기(password: str), 대입 기호(=, :, :=, =>)
const ASSIGN = '[\'"]?\\s*(?::\\s*\\w+\\s*)?(?::=|=>|[:=])\\s*';

// 환경변수 이름에 SECRET, KEY, TOKEN, PASSWORD 같은 단어가 들어 있는 경우. (KEYCLOAK처럼 글자가 이어지는 이름은 제외)
const ENV_SECRET_NAME = '\\w*(?<![A-Za-z])(?:SECRET|KEY|TOKEN|PASSWORD|PASSWD)(?![A-Za-z])\\w*';

export const RULES: readonly Rule[] = [
    {
        id: 'private-key',
        message: '개인 키(PEM)가 들어 있습니다.',
        severity: 'error',
        pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
    },
    {
        id: 'aws-access-key',
        message: 'AWS 액세스 키로 보입니다.',
        severity: 'error',
        pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    },
    {
        id: 'github-token',
        message: 'GitHub 토큰으로 보입니다.',
        severity: 'error',
        pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g,
    },
    {
        id: 'github-fine-grained-token',
        message: 'GitHub 세분화된 토큰으로 보입니다.',
        severity: 'error',
        pattern: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/g,
    },
    {
        id: 'secret-key-sk',
        message: 'sk- 로 시작하는 API 키로 보입니다.',
        severity: 'error',
        pattern: /\bsk-[A-Za-z0-9_-]{20,}/g,
    },
    {
        id: 'slack-token',
        message: 'Slack 토큰으로 보입니다.',
        severity: 'error',
        pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}/g,
    },
    {
        id: 'stripe-key',
        message: 'Stripe 키로 보입니다.',
        severity: 'error',
        pattern: /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
    },
    {
        id: 'google-api-key',
        message: 'Google API 키로 보입니다.',
        severity: 'error',
        pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    },
    {
        id: 'gitlab-token',
        message: 'GitLab 토큰으로 보입니다.',
        severity: 'error',
        pattern: /\bglpat-[A-Za-z0-9_-]{20,}/g,
    },
    {
        id: 'npm-token',
        message: 'npm 토큰으로 보입니다.',
        severity: 'error',
        pattern: /\bnpm_[A-Za-z0-9]{36}\b/g,
    },
    {
        id: 'huggingface-token',
        message: 'Hugging Face 토큰으로 보입니다.',
        severity: 'error',
        pattern: /\bhf_[A-Za-z0-9]{34,}\b/g,
    },
    {
        id: 'sendgrid-key',
        message: 'SendGrid API 키로 보입니다.',
        severity: 'error',
        pattern: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/g,
    },
    {
        id: 'telegram-bot-token',
        message: '텔레그램 봇 토큰으로 보입니다.',
        severity: 'error',
        pattern: /\b\d{8,10}:AA[A-Za-z0-9_-]{33}\b/g,
    },
    {
        id: 'url-credentials',
        message: '주소(URL)에 비밀번호가 들어 있습니다.',
        severity: 'warning',
        // scheme://사용자:비밀번호@호스트. 자리표시(${...}, <...>)와 흔한 예시 비밀번호(password, root 등)는 제외한다.
        pattern: new RegExp(
            `\\b[a-z][a-z0-9+.-]*://[^\\s:/@'"\`<>\${}]*:` +
                `(?!(?:pass(?:word)?|pwd|secret|root|admin|postgres|test|user|changeme|example|x{3,}|\\*+)@)` +
                `[^\\s@/'"\`<>\${}]{3,}@`,
            'gi',
        ),
    },
    {
        id: 'jwt',
        message: 'JWT 토큰으로 보입니다.',
        severity: 'warning',
        pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
    },
    {
        id: 'bearer-token',
        message: 'Authorization 헤더 값으로 보입니다.',
        severity: 'warning',
        pattern: /\bBearer\s+[A-Za-z0-9._~+/-]{20,}=*/g,
    },
    {
        id: 'korean-rrn',
        message: '주민등록번호로 보입니다.',
        severity: 'warning',
        pattern: /\b\d{6}-[1-4]\d{6}\b/g,
    },
    {
        id: 'hardcoded-credential',
        message: '비밀번호나 키가 코드에 직접 적혀 있는 것 같습니다.',
        severity: 'warning',
        // 이름 + (: 또는 =) + 따옴표로 감싼 값. 줄 어디에 있든 따옴표 안의 글자는 값이 맞다.
        pattern: new RegExp(
            `${CREDENTIAL_NAME}\\w*${ASSIGN}(['"\`])${NOT_A_REAL_VALUE}[^'"\`\\s]{6,}\\1`,
            'gi',
        ),
        // 설정 파일: 이름 + (: 또는 =) + 따옴표 없는 값 + 줄 끝. 값에 ( ) ; 가 있으면 코드로 보고 제외한다.
        configPattern: new RegExp(
            `${CREDENTIAL_NAME}\\w*['"]?\\s*[:=]\\s*['"]?${NOT_A_REAL_VALUE}[^\\s'"();,]{6,}['"]?\\s*,?\\s*$`,
            'gi',
        ),
    },
    {
        id: 'hardcoded-token',
        message: '토큰이 코드에 직접 적혀 있는 것 같습니다.',
        severity: 'warning',
        // token 변수에 따옴표로 감싼 긴 값(글자와 숫자가 섞인 16자 이상)을 넣은 경우. 이름표 같은 글자뿐인 값은 제외한다.
        pattern: new RegExp(
            `\\w*token\\w*${ASSIGN}(['"\`])(?=[^'"\`\\s]*\\d)(?=[^'"\`\\s]*[a-z])${NOT_A_REAL_VALUE}[^'"\`\\s]{16,}\\1`,
            'gi',
        ),
    },
    {
        id: 'hardcoded-fallback',
        message:
            '환경변수가 없을 때 쓰는 기본값으로 비밀값이 코드에 적혀 있습니다. 배포할 때 변수를 빠뜨리면 이 값이 그대로 쓰입니다.',
        severity: 'warning',
        // JavaScript: process.env.NAME || '값'   Python: os.environ.get('NAME', '값')
        pattern: new RegExp(
            `process\\.env\\.${ENV_SECRET_NAME}\\s*(?:\\|\\||\\?\\?)\\s*(['"\`])[^'"\`]{3,}\\1` +
            `|os\\.(?:environ\\.get|getenv)\\(\\s*['"]${ENV_SECRET_NAME}['"]\\s*,\\s*['"][^'"]{3,}['"]\\s*\\)`,
            'g',
        ),
    },
];
