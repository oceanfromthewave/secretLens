import * as vscode from 'vscode';
import { updateDiagnostics } from "./diagnostics";
import { updateEnvFileDiagnostics } from './envDiagnostics';

// VS Code가 확장을 켤 때 한 번 호출한다
export function activate(context: vscode.ExtensionContext): void
{
    const diagnostics = vscode.languages.createDiagnosticCollection('secretLens');
    // 파일의 Git 상태 경고는 내용 경고와 따로 둔다. (git 확인은 느려서 늦게 끝난 결과가 내용 경고를 덮어쓰지 않게)
    const envDiagnostics = vscode.languages.createDiagnosticCollection('secretLens-git');

    // 열려 있는 모든 환경변수 파일의 Git 상태를 다시 확인한다.
    const refreshEnvFiles = () =>
        vscode.workspace.textDocuments.forEach((document) => void updateEnvFileDiagnostics(document, envDiagnostics));

    // 확장이 켜지기 전에 이미 열려 있던 문서부터 검사한다.
    vscode.workspace.textDocuments.forEach((document) => updateDiagnostics(document, diagnostics));
    refreshEnvFiles();

    context.subscriptions.push(
        diagnostics,
        envDiagnostics,
        vscode.workspace.onDidOpenTextDocument((document) => updateDiagnostics(document, diagnostics)),
        vscode.workspace.onDidChangeTextDocument((event) => updateDiagnostics(event.document, diagnostics)),
        vscode.workspace.onDidCloseTextDocument((document) =>
        {
            diagnostics.delete(document.uri);
            envDiagnostics.delete(document.uri);
        }),
        vscode.workspace.onDidOpenTextDocument((document) => void updateEnvFileDiagnostics(document, envDiagnostics)),
        // 저장할 때마다 다시 확인한다. .gitignore를 고치거나 git rm 한 뒤에도 경고가 바로 갱신된다.
        vscode.workspace.onDidSaveTextDocument(() => refreshEnvFiles()),
        // 폴더를 신뢰하기 전에는 git을 실행하지 않았으므로, 신뢰하는 순간 다시 확인한다.
        vscode.workspace.onDidGrantWorkspaceTrust(() => refreshEnvFiles()),
    );

    // package.json의 contributes.commands에 적은 이름과 글자 하나까지 같아야 한다.
    const hello = vscode.commands.registerCommand('secretLens.hello', () =>
    {
        void vscode.window.showInformationMessage('SecretLens가 켜졌습니다.');
    });

    // 확장이 꺼질 때 VS Code가 담긴 것들을 자동으로 정리해준다.
    context.subscriptions.push(hello);
}