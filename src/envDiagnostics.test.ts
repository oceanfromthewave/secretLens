import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// vscode 모듈은 VS Code 안에서만 있으므로, 필요한 부분만 흉내 낸 가짜로 바꿔서 시험한다.
const state = vi.hoisted(() => ({ isTrusted: true }));
vi.mock('vscode', () => ({
  DiagnosticSeverity: { Error: 0, Warning: 1 },
  Diagnostic: class {
    source?: string;
    code?: string;
    constructor(
      public range: unknown,
      public message: string,
      public severity: number,
    ) {}
  },
  workspace: {
    get isTrusted() {
      return state.isTrusted;
    },
  },
}));

import { updateEnvFileDiagnostics } from './envDiagnostics';

interface Entry {
  code: string;
  severity: number;
  message: string;
}

/** DiagnosticCollection 흉내: uri 문자열 → 경고 목록 */
function fakeCollection() {
  const map = new Map<string, Entry[]>();
  return {
    map,
    set: (uri: { key: string }, list: Entry[]) => void map.set(uri.key, list),
    delete: (uri: { key: string }) => void map.delete(uri.key),
  };
}

function fakeDocument(filePath: string, overrides: { isClosed?: boolean; scheme?: string } = {}) {
  return {
    uri: { key: filePath, scheme: overrides.scheme ?? 'file' },
    fileName: filePath,
    isClosed: overrides.isClosed ?? false,
    lineAt: () => ({ range: 'first-line' }),
  };
}

let dir: string;

function git(...args: string[]): void {
  execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
}

function write(name: string): string {
  const filePath = join(dir, name);
  writeFileSync(filePath, 'A=1\n');
  return filePath;
}

async function run(
  doc: ReturnType<typeof fakeDocument>,
  collection: ReturnType<typeof fakeCollection>,
) {
  // 가짜 문서/컬렉션은 필요한 부분만 가져서 타입을 맞춰 준다.
  await updateEnvFileDiagnostics(doc as never, collection as never);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'secretlens-env-'));
  state.isTrusted = true;
  git('init');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('updateEnvFileDiagnostics', () => {
  it('Git에 올라간 환경변수 파일에는 error 경고를 표시한다', async () => {
    const file = write('.env.production');
    git('add', '.env.production');
    const collection = fakeCollection();

    await run(fakeDocument(file), collection);

    const [entry] = collection.map.get(file)!;
    expect(entry.code).toBe('env-file-tracked');
    expect(entry.severity).toBe(0);
    expect(entry.message).toContain('이미 Git에 올라가 있습니다');
  });

  it('.gitignore에 없는 환경변수 파일에는 warning 경고를 표시한다', async () => {
    const file = write('.env.production');
    const collection = fakeCollection();

    await run(fakeDocument(file), collection);

    const [entry] = collection.map.get(file)!;
    expect(entry.code).toBe('env-file-unignored');
    expect(entry.severity).toBe(1);
  });

  it('.gitignore로 막힌 환경변수 파일에는 경고하지 않는다', async () => {
    writeFileSync(join(dir, '.gitignore'), '.env.*\n');
    const file = write('.env.production');
    const collection = fakeCollection();

    await run(fakeDocument(file), collection);

    expect(collection.map.has(file)).toBe(false);
  });

  it('확인한 Git 상태를 돌려준다', async () => {
    writeFileSync(join(dir, '.gitignore'), '.env.*\n');
    const ignored = write('.env.production');
    const doc = fakeDocument(ignored);

    expect(await updateEnvFileDiagnostics(doc as never, fakeCollection() as never)).toBe('ignored');
    expect(
      await updateEnvFileDiagnostics(
        fakeDocument(write('README.md')) as never,
        fakeCollection() as never,
      ),
    ).toBeNull();
    expect(
      await updateEnvFileDiagnostics(
        fakeDocument(ignored, { isClosed: true }) as never,
        fakeCollection() as never,
      ),
    ).toBeNull();
  });

  it('환경변수 파일이 아니면 git을 확인하지 않고 경고도 없다', async () => {
    const file = write('README.md');
    const collection = fakeCollection();

    await run(fakeDocument(file), collection);

    expect(collection.map.has(file)).toBe(false);
  });

  it('올려도 되는 .env.example은 경고하지 않는다', async () => {
    const file = write('.env.example');
    const collection = fakeCollection();

    await run(fakeDocument(file), collection);

    expect(collection.map.has(file)).toBe(false);
  });

  it('신뢰하지 않는 폴더에서는 git을 실행하지 않는다', async () => {
    const file = write('.env.production');
    state.isTrusted = false;
    const collection = fakeCollection();

    await run(fakeDocument(file), collection);

    expect(collection.map.has(file)).toBe(false);
  });

  it('파일이 아닌 문서(출력 창 등)는 건너뛴다', async () => {
    const file = write('.env.production');
    const collection = fakeCollection();

    await run(fakeDocument(file, { scheme: 'output' }), collection);

    expect(collection.map.has(file)).toBe(false);
  });

  it('git이 답하는 동안 문서가 닫혔으면 결과를 남기지 않는다', async () => {
    const file = write('.env.production');
    const collection = fakeCollection();

    await run(fakeDocument(file, { isClosed: true }), collection);

    expect(collection.map.has(file)).toBe(false);
  });

  it('이전 경고는 상태가 바뀌면 사라진다', async () => {
    const file = write('.env.production');
    const collection = fakeCollection();
    await run(fakeDocument(file), collection);
    expect(collection.map.has(file)).toBe(true);

    writeFileSync(join(dir, '.gitignore'), '.env.*\n');
    await run(fakeDocument(file), collection);

    expect(collection.map.has(file)).toBe(false);
  });
});
