/** 올려도 되는 예시 파일의 끝 이름. 예: .env.example */
const SAFE_SUFFIXES = new Set(['example', 'sample', 'template', 'dist']);

/**
 * 환경변수 파일(.env, .env.production, prod.env 등)이면 true.
 * 올려도 되는 예시 파일(.env.example 등)은 false. 경로가 와도 파일 이름만 본다.
 */
export function isEnvFileName(filePath: string): boolean {
  const name = (filePath.split(/[\\/]/).pop() ?? '').toLowerCase();

  const looksLikeEnv = name === '.env' || name.startsWith('.env.') || name.endsWith('.env');
  if (!looksLikeEnv) return false;

  const lastPart = name.slice(name.lastIndexOf('.') + 1);
  return !SAFE_SUFFIXES.has(lastPart);
}
