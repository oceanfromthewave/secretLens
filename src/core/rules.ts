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
}

// "password = ..." 줄에서 값이 진짜 비밀이 아닌 경우를 걸러낸다.
// 코드 참조(process.env...), 템플릿(${...}, <...>), 안내용 값(your..., xxx, 여기에...), 타입 이름(string 등)
const NOT_A_REAL_VALUE = [
    '(?!',
    '(?:process\\.|import\\.meta|os\\.environ|env\\.|\\$|<|%|your|x{3,}|\\*{3,}|changeme|example|placeholder|여기에)',
    '|(?:string|number|boolean|any|undefined|null|true|false)\\b',
    ')',
].join('');

const CREDENTIAL_NAME = '(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)';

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
        // 이름 + (: 또는 =) + 값 + 줄 끝. 값에 ( ) ; 가 있으면 코드(함수 호출 등)로 보고 제외한다.
        pattern: new RegExp(
            `${CREDENTIAL_NAME}\\w*['"]?\\s*[:=]\\s*['"]?${NOT_A_REAL_VALUE}[^\\s'"();,]{6,}['"]?\\s*,?\\s*$`,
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
