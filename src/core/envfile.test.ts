import { describe, expect, it } from 'vitest';
import { isEnvFileName } from './envfile';

describe('isEnvFileName: 환경변수 파일이다', () => {
  it.each([
    '.env',
    '.env.production',
    '.env.local',
    '.env.development.local',
    'prod.env',
    'planetscale.env',
    '.ENV',
    'C:\\app\\server\\.env.production',
    '/app/server/.env',
  ])('%s', (name) => {
    expect(isEnvFileName(name)).toBe(true);
  });
});

describe('isEnvFileName: 환경변수 파일이 아니거나 올려도 되는 예시 파일이다', () => {
  it.each([
    '.env.example',
    '.env.sample',
    '.env.template',
    '.env.dist',
    '.env.local.example',
    '.env.EXAMPLE',
    'src/.env.example',
    '.envrc',
    'env.ts',
    'environment.ts',
    'dotenv.d.ts',
    'README.md',
    '.gitignore',
    '',
  ])('%s', (name) => {
    expect(isEnvFileName(name)).toBe(false);
  });
});
