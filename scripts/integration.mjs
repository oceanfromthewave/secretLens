// 진짜 VS Code로 확장을 띄워서 통합 시험을 실행한다.
//   pnpm test:integration            개발 중인 코드로 실행
//   pnpm test:vsix                   만든 .vsix를 진짜로 설치해서 같은 시험을 실행 (먼저 pnpm package)
// 방식: dev = 개발 폴더를 그대로 로드, vsix = 만든 .vsix를 설치한 확장.
// 신뢰하지 않는 폴더(Restricted Mode)는 시험할 수 없다. 확장 시험을 돌리는 동안 VS Code가 작업 영역 신뢰 기능을 꺼서 isTrusted가 항상 true이기 때문이다. (envDiagnostics 단위 시험이 대신 확인한다)
// VS Code는 공식 서버에서 내려받아 .vscode-test 폴더에 보관한다. (처음 한 번만 내려받는다)
// 기본은 이 확장이 지원하는 최소 버전(package.json의 engines.vscode)이다.
// 다른 버전은 VSCODE_VERSION, 이미 설치된 실행 파일은 VSCODE_EXECUTABLE_PATH로 지정한다.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  downloadAndUnzipVSCode,
  resolveCliArgsFromVSCodeExecutablePath,
  runTests,
} from '@vscode/test-electron';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const version = process.env.VSCODE_VERSION ?? '1.100.0';
const modes = process.argv.slice(2);
if (modes.length === 0) modes.push('dev');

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

const executable = process.env.VSCODE_EXECUTABLE_PATH ?? (await downloadAndUnzipVSCode(version));

async function runMode(mode) {
  console.log(`\n== ${mode} ==`);
  // 시험용 Git 저장소. 평소 설정과 섞이지 않도록 사용자 데이터와 확장 폴더도 임시로 만든다.
  const fixture = mkdtempSync(join(tmpdir(), 'secretlens-it-fixture-'));
  const userDataDir = mkdtempSync(join(tmpdir(), 'secretlens-it-user-'));
  const extensionsDir = mkdtempSync(join(tmpdir(), 'secretlens-it-ext-'));
  const stubDir = mkdtempSync(join(tmpdir(), 'secretlens-it-stub-'));

  try {
    execFileSync('git', ['init'], { cwd: fixture, stdio: 'ignore' });
    writeFileSync(join(fixture, '.env.production'), 'A=1\n');
    writeFileSync(join(fixture, '.env.example'), 'A=\n');

    const launchArgs = [fixture, '--user-data-dir', userDataDir, '--extensions-dir', extensionsDir];
    let extensionDevelopmentPath = root;

    if (mode === 'dev') {
      launchArgs.push('--disable-extensions', '--disable-workspace-trust');
    } else if (mode === 'vsix') {
      const { version: extVersion, name } = JSON.parse(
        readFileSync(join(root, 'package.json'), 'utf8'),
      );
      const vsix = join(root, `${name}-${extVersion}.vsix`);
      if (!existsSync(vsix)) throw new Error(`${vsix}가 없다. 먼저 pnpm package를 실행한다.`);
      const [cli, ...cliArgs] = resolveCliArgsFromVSCodeExecutablePath(executable);
      const install = spawnSync(
        cli,
        [
          ...cliArgs,
          '--extensions-dir',
          extensionsDir,
          '--user-data-dir',
          userDataDir,
          '--install-extension',
          vsix,
        ],
        { encoding: 'utf8', shell: process.platform === 'win32' },
      );
      if (install.status !== 0)
        throw new Error(`확장 설치 실패: ${install.stdout}${install.stderr}`);
      // runTests는 개발 중인 확장 경로가 꼭 필요해서, 아무 일도 하지 않는 빈 확장을 대신 넘긴다.
      // 시험 대상은 위에서 설치한 .vsix이고, 이 폴더의 코드는 쓰이지 않는다.
      mkdirSync(stubDir, { recursive: true });
      writeFileSync(
        join(stubDir, 'package.json'),
        JSON.stringify({
          name: 'stub',
          publisher: 'stub',
          version: '0.0.0',
          engines: { vscode: '^1.100.0' },
        }),
      );
      extensionDevelopmentPath = stubDir;
      launchArgs.push('--disable-workspace-trust');
    } else {
      throw new Error(`알 수 없는 방식: ${mode}`);
    }

    await runTests({
      vscodeExecutablePath: executable,
      extensionDevelopmentPath,
      extensionTestsPath: join(root, 'dist/test/index.js'),
      extensionTestsEnv: { SECRETLENS_FIXTURE: fixture, SECRETLENS_MODE: mode },
      launchArgs,
    });
    return true;
  } catch (error) {
    console.error(`통합 시험 실패(${mode}):`, error instanceof Error ? error.message : error);
    return false;
  } finally {
    for (const dir of [fixture, userDataDir, extensionsDir, stubDir]) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

for (const mode of modes) {
  if (!(await runMode(mode))) process.exitCode = 1;
}
