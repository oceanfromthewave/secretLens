import * as vscode from 'vscode';
import { ignoreNextLineComment } from './core/ignore';

export const DISABLE_RULE_COMMAND = 'secretLens.disableRule';

/** 규칙 하나를 끈다. 폴더가 열려 있으면 그 폴더 설정에, 아니면 사용자 설정에 적는다. */
export async function disableRule(ruleId: string): Promise<void> {
  const config = vscode.workspace.getConfiguration('secretLens');
  const current = config.get<string[]>('disabledRules', []);
  if (current.includes(ruleId)) return;

  const target = vscode.workspace.workspaceFolders
    ? vscode.ConfigurationTarget.Workspace
    : vscode.ConfigurationTarget.Global;
  await config.update('disabledRules', [...current, ruleId], target);
}

/** 경고 위에서 전구(빠른 수정)로 "이 줄 무시", "이 규칙 끄기"를 고를 수 있게 한다. */
export const quickFixProvider: vscode.CodeActionProvider = {
  provideCodeActions(document, _range, context) {
    const actions: vscode.CodeAction[] = [];
    const seenLines = new Set<number>();
    const seenRules = new Set<string>();

    for (const diagnostic of context.diagnostics) {
      const ruleId = diagnostic.code;
      // 환경변수 파일 자체의 Git 경고는 줄을 무시해서 해결할 문제가 아니다.
      if (diagnostic.source !== 'SecretLens' || typeof ruleId !== 'string') continue;
      if (ruleId.startsWith('env-file-')) continue;

      const line = diagnostic.range.start.line;
      const text = document.lineAt(line);
      const indent = text.text.slice(0, text.firstNonWhitespaceCharacterIndex);
      const eol = document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n';
      const comment = ignoreNextLineComment(document.languageId, indent, eol);

      if (comment && !seenLines.has(line)) {
        seenLines.add(line);
        const action = new vscode.CodeAction(
          'SecretLens: 이 줄 무시',
          vscode.CodeActionKind.QuickFix,
        );
        action.edit = new vscode.WorkspaceEdit();
        action.edit.insert(document.uri, new vscode.Position(line, 0), comment);
        action.diagnostics = [diagnostic];
        actions.push(action);
      }

      if (!seenRules.has(ruleId)) {
        seenRules.add(ruleId);
        const action = new vscode.CodeAction(
          `SecretLens: '${ruleId}' 규칙 끄기`,
          vscode.CodeActionKind.QuickFix,
        );
        action.command = {
          title: action.title,
          command: DISABLE_RULE_COMMAND,
          arguments: [ruleId],
        };
        action.diagnostics = [diagnostic];
        actions.push(action);
      }
    }
    return actions;
  },
};
