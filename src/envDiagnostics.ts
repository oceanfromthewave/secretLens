import * as vscode from 'vscode';
import { isEnvFileName } from './core/envfile';
import { getEnvFileGitStatus, type EnvFileGitStatus } from './git';

const MESSAGES = {
  tracked: {
    severity: vscode.DiagnosticSeverity.Error,
    code: 'env-file-tracked',
    message:
      '이 환경변수 파일은 이미 Git에 올라가 있습니다. 안에 든 키는 노출된 것으로 보고 새로 발급받으세요. ' +
      "그리고 'git rm --cached'로 추적을 끊고 .gitignore에 추가하세요.",
  },
  unignored: {
    severity: vscode.DiagnosticSeverity.Warning,
    code: 'env-file-unignored',
    message:
      '.gitignore에 없어서 커밋하면 이 환경변수 파일이 저장소에 올라갑니다. .gitignore에 추가하세요.',
  },
} as const;

/**
 * 환경변수 파일이 Git에 올라가 있거나 올라갈 상태이면 파일 첫 줄에 경고를 표시한다.
 * 파일 내용이 아니라 파일의 Git 상태를 보는 검사다.
 * 확인한 Git 상태를 돌려준다. 환경변수 파일이 아니거나 확인하지 못했으면 null.
 */
export async function updateEnvFileDiagnostics(
  document: vscode.TextDocument,
  collection: vscode.DiagnosticCollection,
): Promise<EnvFileGitStatus | null> {
  // 신뢰하지 않는 폴더에서는 git을 실행하지 않는다. (저장소 설정이 git 실행 중 코드를 돌릴 수 있다)
  if (
    document.uri.scheme !== 'file' ||
    !isEnvFileName(document.fileName) ||
    !vscode.workspace.isTrusted
  ) {
    collection.delete(document.uri);
    return null;
  }

  const status = await getEnvFileGitStatus(document.fileName);

  // git이 답하는 동안 문서를 닫았다면 결과를 남기지 않는다.
  if (document.isClosed) return null;

  if (status !== 'tracked' && status !== 'unignored') {
    collection.delete(document.uri);
    return status;
  }

  const { severity, code, message } = MESSAGES[status];
  const diagnostic = new vscode.Diagnostic(document.lineAt(0).range, message, severity);
  diagnostic.source = 'SecretLens';
  diagnostic.code = code;
  collection.set(document.uri, [diagnostic]);
  return status;
}
