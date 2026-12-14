import * as vscode from 'vscode';
import { findSecrets } from './core/scan';
import type { SecretFinding, Severity } from './core/types';

const SEVERITY: Record<Severity, vscode.DiagnosticSeverity> = {
    error: vscode.DiagnosticSeverity.Error,
    warning: vscode.DiagnosticSeverity.Warning,
};

/** 코어의 감지 결과를 VS Code가 그릴 수 있는 Diagnostic으로 바꾼다. */
export function toDiagnostic(finding: SecretFinding): vscode.Diagnostic
{
    const range = new vscode.Range(
        finding.line,
        finding.startColumn,
        finding.line,
        finding.endColumn,
    );
    const diagnostic = new vscode.Diagnostic(range, finding.message, SEVERITY[finding.severity]);
    diagnostic.source = 'SecretLens';
    diagnostic.code = finding.ruleId;
    return diagnostic;
}

// 소스 코드 언어. 이 언어에서는 따옴표 없는 값(password = password)을 비밀값으로 보지 않는다.
const CODE_LANGUAGES = new Set([
    'javascript', 'javascriptreact', 'typescript', 'typescriptreact', 'python', 'java', 'kotlin',
    'go', 'rust', 'csharp', 'php', 'ruby', 'swift', 'c', 'cpp', 'scala', 'dart', 'lua', 'perl', 'r',
    'vue', 'svelte',
]);

/** 디스크의 파일과 아직 저장하지 않은 새 파일만 검사한다. 출력 창, git 비교 화면 등은 제외한다. */
function isScannable(document: vscode.TextDocument): boolean
{
    return document.uri.scheme === 'file' || document.uri.scheme === 'untitled';
}

/** 설정 secretLens.excludeFiles의 glob 중 하나라도 이 문서와 맞으면 true. */
function isExcluded(document: vscode.TextDocument, globs: string[]): boolean
{
    return globs.some((pattern) => vscode.languages.match({ pattern }, document) > 0);
}

/**
 * 문서를 검사해서 결과를 반영한다. 이전 표시는 항상 새 결과로 바뀌므로, 비밀값이 사라지면 밑줄도 사라진다.
 * skip이 true이면 검사하지 않고 표시를 지운다. (.gitignore로 막힌 .env 파일처럼 비밀값이 있어야 정상인 문서)
 */
export function updateDiagnostics(
    document: vscode.TextDocument,
    collection: vscode.DiagnosticCollection,
    skip = false,
): void
{
    const config = vscode.workspace.getConfiguration('secretLens');
    if (skip || !isScannable(document) || isExcluded(document, config.get<string[]>('excludeFiles', [])))
    {
        collection.delete(document.uri);
        return;
    }
    const disabledRules = config.get<string[]>('disabledRules', []);
    collection.set(document.uri, findSecrets(document.getText(), { disabledRules, isCode: CODE_LANGUAGES.has(document.languageId) }).map(toDiagnostic));
}
