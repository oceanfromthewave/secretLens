import * as vscode from 'vscode';

// VS Code가 확장을 켤 때 한 번 호출한다
export function activate(context: vscode.ExtensionContext): void
{
    // package.json의 contributes.commands에 적은 이름과 글자 하나까지 같아야 한다.
    const hello = vscode.commands.registerCommand('secretLens.hello', () =>
    {
        void vscode.window.showInformationMessage('SecretLens가 켜졌습니다.');
    });

    // 확장이 꺼질 때 VS Code가 담긴 것들을 자동으로 정리해준다.
    context.subscriptions.push(hello);
}