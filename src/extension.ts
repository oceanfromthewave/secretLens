import * as vscode from 'vscode';
import { updateDiagnostics } from "./diagnostics";
import { updateEnvFileDiagnostics } from './envDiagnostics';
import { DISABLE_RULE_COMMAND, disableRule, quickFixProvider } from './quickFix';

// VS Code가 확장을 켤 때 한 번 호출한다
export function activate(context: vscode.ExtensionContext): void
{
    const diagnostics = vscode.languages.createDiagnosticCollection('secretLens');
    // 파일의 Git 상태 경고는 내용 경고와 따로 둔다. (git 확인은 느려서 늦게 끝난 결과가 내용 경고를 덮어쓰지 않게)
    const envDiagnostics = vscode.languages.createDiagnosticCollection('secretLens-git');

    // .gitignore로 막힌 환경변수 파일은 비밀값이 들어 있는 게 정상이라 내용 경고를 하지 않는다.
    const ignoredEnvFiles = new Set<string>();

    const scan = (document: vscode.TextDocument) =>
        updateDiagnostics(document, diagnostics, ignoredEnvFiles.has(document.uri.toString()));

    // 환경변수 파일의 Git 상태를 확인하고, 막힘 여부가 바뀌었으면 내용 검사를 다시 한다.
    const checkEnvFile = async (document: vscode.TextDocument) =>
    {
        const status = await updateEnvFileDiagnostics(document, envDiagnostics);
        const key = document.uri.toString();
        const wasIgnored = ignoredEnvFiles.has(key);
        const isIgnored = status === 'ignored' && !document.isClosed;
        if (isIgnored) ignoredEnvFiles.add(key);
        else ignoredEnvFiles.delete(key);
        if (isIgnored !== wasIgnored && !document.isClosed) scan(document);
    };

    // 열려 있는 모든 환경변수 파일의 Git 상태를 다시 확인한다.
    const refreshEnvFiles = () => vscode.workspace.textDocuments.forEach((document) => void checkEnvFile(document));

    // 확장이 켜지기 전에 이미 열려 있던 문서부터 검사한다.
    vscode.workspace.textDocuments.forEach(scan);
    refreshEnvFiles();

    context.subscriptions.push(
        diagnostics,
        envDiagnostics,
        vscode.workspace.onDidOpenTextDocument(scan),
        vscode.workspace.onDidChangeTextDocument((event) => scan(event.document)),
        vscode.workspace.onDidCloseTextDocument((document) =>
        {
            diagnostics.delete(document.uri);
            envDiagnostics.delete(document.uri);
            ignoredEnvFiles.delete(document.uri.toString());
        }),
        vscode.workspace.onDidOpenTextDocument((document) => void checkEnvFile(document)),
        // 꺼 둘 규칙을 설정에서 바꾸면 열려 있는 문서를 다시 검사한다.
        vscode.workspace.onDidChangeConfiguration((event) =>
        {
            if (event.affectsConfiguration('secretLens')) vscode.workspace.textDocuments.forEach(scan);
        }),
        // 경고 위의 전구 메뉴: 이 줄 무시, 이 규칙 끄기
        vscode.languages.registerCodeActionsProvider(
            [{ scheme: 'file' }, { scheme: 'untitled' }],
            quickFixProvider,
            { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] },
        ),
        vscode.commands.registerCommand(DISABLE_RULE_COMMAND, disableRule),
        // 저장할 때마다 다시 확인한다. .gitignore를 고치거나 git rm 한 뒤에도 경고가 바로 갱신된다.
        vscode.workspace.onDidSaveTextDocument(() => refreshEnvFiles()),
        // 폴더를 신뢰하기 전에는 git을 실행하지 않았으므로, 신뢰하는 순간 다시 확인한다.
        vscode.workspace.onDidGrantWorkspaceTrust(() => refreshEnvFiles()),
    );
}
