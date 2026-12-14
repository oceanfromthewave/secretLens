import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getEnvFileGitStatus } from './git';

// 가짜가 아닌 실제 git으로 임시 저장소를 만들어 시험한다. 파일 내용에는 비밀값을 넣지 않는다.
let dir: string;

function git(...args: string[]): void {
  execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
}

function write(name: string, content = 'A=1\n'): string {
  const filePath = join(dir, name);
  writeFileSync(filePath, content);
  return filePath;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'secretlens-git-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('getEnvFileGitStatus', () => {
  it('git add 한 파일은 tracked다 (커밋 전이어도)', async () => {
    git('init');
    const file = write('.env.production');
    git('add', '.env.production');

    expect(await getEnvFileGitStatus(file)).toBe('tracked');
  });

  it('올라가지 않았고 .gitignore에도 없으면 unignored다', async () => {
    git('init');
    expect(await getEnvFileGitStatus(write('.env.production'))).toBe('unignored');
  });

  it('.gitignore로 막혀 있으면 ignored다', async () => {
    git('init');
    write('.gitignore', '.env\n');

    expect(await getEnvFileGitStatus(write('.env'))).toBe('ignored');
  });

  it('.gitignore가 .env만 막으면 .env.production은 unignored다 (실제로 일어났던 사고)', async () => {
    git('init');
    write('.gitignore', '.env\n');

    expect(await getEnvFileGitStatus(write('.env'))).toBe('ignored');
    expect(await getEnvFileGitStatus(write('.env.production'))).toBe('unignored');
  });

  it('.env.* 규칙이 있으면 .env.production도 ignored다', async () => {
    git('init');
    write('.gitignore', '.env\n.env.*\n');

    expect(await getEnvFileGitStatus(write('.env.production'))).toBe('ignored');
  });

  it('무시 규칙에 걸려도 강제로 올린 파일은 tracked다', async () => {
    git('init');
    write('.gitignore', '.env\n');
    const file = write('.env');
    git('add', '-f', '.env');

    expect(await getEnvFileGitStatus(file)).toBe('tracked');
  });

  it('하위 폴더의 파일도 확인한다', async () => {
    git('init');
    write('.gitignore', '.env.*\n');
    const sub = join(dir, 'server');
    mkdirSync(sub);
    const file = join(sub, '.env.production');
    writeFileSync(file, 'A=1\n');

    expect(await getEnvFileGitStatus(file)).toBe('ignored');
  });

  it('Git 저장소가 아니면 unknown이다', async () => {
    expect(await getEnvFileGitStatus(write('.env'))).toBe('unknown');
  });

  it('git을 실행할 수 없으면 unknown이다', async () => {
    git('init');
    expect(await getEnvFileGitStatus(write('.env'), 'git-does-not-exist')).toBe('unknown');
  });

  it('-로 시작하는 파일 이름을 옵션으로 해석하지 않는다', async () => {
    git('init');
    const file = write('--force.env');

    expect(await getEnvFileGitStatus(file)).toBe('unignored');
  });

  it('저장소 설정의 fsmonitor 프로그램을 실행하지 않는다', async () => {
    git('init');
    const file = write('.env.production');
    git('add', '.env.production');
    const marker = join(dir, 'hook-ran').replaceAll('\\', '/');
    const hook = write('hook.sh', `#!/bin/sh\ntouch "${marker}"\n`);
    git('config', 'core.fsmonitor', hook.replaceAll('\\', '/'));
    rmSync(marker, { force: true });

    expect(await getEnvFileGitStatus(file)).toBe('tracked');
    expect(existsSync(marker)).toBe(false);
  });
});
