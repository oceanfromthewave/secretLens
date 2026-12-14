/** 이 글자가 있는 줄은 검사하지 않는다. (주석으로 적으면 된다: // secretlens-ignore) */
export const IGNORE_MARKER = 'secretlens-ignore';
/** 이 글자가 있는 줄과 바로 다음 줄은 검사하지 않는다. */
export const IGNORE_NEXT_LINE_MARKER = 'secretlens-ignore-next-line';

// 줄 주석 기호를 아는 언어(VS Code languageId). 모르는 언어(json, markdown 등)에는 주석을 넣지 않는다.
const SLASH_LANGUAGES = new Set([
  'javascript',
  'javascriptreact',
  'typescript',
  'typescriptreact',
  'java',
  'kotlin',
  'go',
  'rust',
  'csharp',
  'c',
  'cpp',
  'swift',
  'scala',
  'dart',
  'php',
  'jsonc',
]);
const HASH_LANGUAGES = new Set([
  'python',
  'ruby',
  'shellscript',
  'yaml',
  'dotenv',
  'properties',
  'toml',
  'dockerfile',
  'perl',
  'r',
  'makefile',
  'powershell',
]);

/**
 * "다음 줄은 검사하지 않는다"는 주석 한 줄을 만든다. 주석 기호를 모르는 언어면 undefined.
 * 값 뒤에 붙이면 .env처럼 주석을 값으로 읽는 도구가 있어서, 항상 대상 줄 위에 새 줄로 넣는다.
 */
export function ignoreNextLineComment(
  languageId: string,
  indent: string,
  eol: string,
): string | undefined {
  const prefix = SLASH_LANGUAGES.has(languageId)
    ? '//'
    : HASH_LANGUAGES.has(languageId)
      ? '#'
      : undefined;
  return prefix && `${indent}${prefix} ${IGNORE_NEXT_LINE_MARKER}${eol}`;
}
