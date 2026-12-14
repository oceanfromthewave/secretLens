import { execFile } from 'node:child_process';
import * as path from 'node:path';

/**
 * 환경변수 파일이 Git에서 어떤 상태인지.
 * - tracked: 이미 저장소에 올라가 있다 (스테이징만 했어도 포함)
 * - unignored: 아직 올라가진 않았지만 .gitignore에 없어서 커밋하면 올라간다
 * - ignored: .gitignore로 막혀 있다 (안전)
 * - unknown: Git 저장소가 아니거나 git을 실행할 수 없어서 알 수 없다
 */
export type EnvFileGitStatus = 'tracked' | 'unignored' | 'ignored' | 'unknown';

const GIT_TIMEOUT_MS = 5000;

/** git을 실행하고 종료 코드를 돌려준다. git이 없거나 시간이 넘으면 null. */
function runGit(gitCommand: string, args: string[], cwd: string): Promise<number | null> {
  return new Promise((resolve) => {
    // execFile은 셸을 거치지 않고 인자를 그대로 넘긴다. 파일 이름에 특수문자가 있어도 명령으로 해석되지 않는다.
    // -c core.fsmonitor=false: 저장소 설정에 적힌 fsmonitor 프로그램을 git이 실행하지 못하게 한다. (받은 저장소의 설정이 내 컴퓨터에서 돌아가는 것을 막는다)
    const gitArgs = ['-c', 'core.fsmonitor=false', ...args];
    execFile(gitCommand, gitArgs, { cwd, timeout: GIT_TIMEOUT_MS, windowsHide: true }, (error) => {
      if (!error) resolve(0);
      else if (typeof error.code === 'number') resolve(error.code);
      else resolve(null);
    });
  });
}

/** 파일 하나의 Git 상태를 확인한다. 파일 내용은 읽지 않고 어디에도 보내지 않는다. */
export async function getEnvFileGitStatus(
  filePath: string,
  gitCommand = 'git',
): Promise<EnvFileGitStatus> {
  const cwd = path.dirname(filePath);
  const fileName = path.basename(filePath);

  // "--"는 이후를 옵션이 아닌 파일 이름으로만 읽게 한다. (-로 시작하는 파일 이름 방어)
  const tracked = await runGit(gitCommand, ['ls-files', '--error-unmatch', '--', fileName], cwd);
  if (tracked === 0) return 'tracked';
  if (tracked !== 1) return 'unknown'; // 128: 저장소가 아님, null: git 실행 불가

  const ignored = await runGit(gitCommand, ['check-ignore', '-q', '--', fileName], cwd);
  if (ignored === 0) return 'ignored';
  if (ignored === 1) return 'unignored';
  return 'unknown';
}
