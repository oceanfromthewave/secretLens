// 진짜 VS Code로 확장을 띄워서 통합 시험을 실행한다.
//   pnpm test:integration
// VS Code는 공식 서버에서 내려받아 .vscode-test 폴더에 보관한다. (처음 한 번만 내려받는다)
// 기본은 이 확장이 지원하는 최소 버전(package.json의 engines.vscode)이다.
// 다른 버전은 VSCODE_VERSION, 이미 설치된 실행 파일은 VSCODE_EXECUTABLE_PATH로 지정한다.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runTests } from '@vscode/test-electron';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const version = process.env.VSCODE_VERSION ?? '1.100.0';

// 시험 코드는 VS Code 안에서 돌아서 번들해 둔다. vscode 모듈은 VS Code가 넣어 주므로 제외한다.
await build({
  entryPoints: [join(root, 'src/test/integration/index.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['vscode'],
  outfile: join(root, 'dist/test/index.js'),
  logLevel: 'warning',
});

// 시험용 Git 저장소. 평소 설정과 섞이지 않도록 사용자 데이터와 확장 폴더도 임시로 만든다.
const fixture = mkdtempSync(join(tmpdir(), 'secretlens-it-fixture-'));
const userDataDir = mkdtempSync(join(tmpdir(), 'secretlens-it-user-'));
const extensionsDir = mkdtempSync(join(tmpdir(), 'secretlens-it-ext-'));

try {
  execFileSync('git', ['init'], { cwd: fixture, stdio: 'ignore' });
  writeFileSync(join(fixture, '.env.production'), 'A=1\n');
  writeFileSync(join(fixture, '.env.example'), 'A=\n');

  await runTests({
    ...(process.env.VSCODE_EXECUTABLE_PATH
      ? { vscodeExecutablePath: process.env.VSCODE_EXECUTABLE_PATH }
      : { version }),
    extensionDevelopmentPath: root,
    extensionTestsPath: join(root, 'dist/test/index.js'),
    extensionTestsEnv: { SECRETLENS_FIXTURE: fixture },
    launchArgs: [
      fixture,
      '--user-data-dir',
      userDataDir,
      '--extensions-dir',
      extensionsDir,
      '--disable-extensions',
      '--disable-workspace-trust',
    ],
  });
} catch (error) {
  console.error('통합 시험 실패:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  for (const dir of [fixture, userDataDir, extensionsDir]) {
    rmSync(dir, { recursive: true, force: true });
  }
}
