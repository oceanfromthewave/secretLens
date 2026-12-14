import * as vscode from 'vscode';
import { updateDiagnostics } from "./diagnostics";

// VS Code가 확장을 켤 때 한 번 호출한다
export function activate(context: vscode.ExtensionContext): void
{
    const diagnostics = vscode.languages.createDiagnosticCollection('secretLens');

    // 확장이 켜지기 전에 이미 열려 있던 문서부터 검사한다.
    vscode.workspace.textDocuments.forEach((document) => updateDiagnostics(document, diagnostics));

    context.subscriptions.push(
        diagnostics,
        vscode.workspace.onDidOpenTextDocument((document) => updateDiagnostics(document, diagnostics)),
        vscode.workspace.onDidChangeTextDocument((event) => updateDiagnostics(event.document, diagnostics)),
        vscode.workspace.onDidCloseTextDocument((document) => diagnostics.delete(document.uri)),
    );

    // package.json의 contributes.commands에 적은 이름과 글자 하나까지 같아야 한다.
    const hello = vscode.commands.registerCommand('secretLens.hello', () =>
    {
        void vscode.window.showInformationMessage('SecretLens가 켜졌습니다.');
    });

    // 확장이 꺼질 때 VS Code가 담긴 것들을 자동으로 정리해준다.
    context.subscriptions.push(hello);
}