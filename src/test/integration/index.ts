// 진짜 VS Code 안에서 실행되는 통합 시험. scripts/integration.mjs가 VS Code를 띄워 이 파일의 run()을 부른다.
import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';

const fixture = process.env.SECRETLENS_FIXTURE ?? '';

function git(...args: string[]): void {
  execFileSync('git', args, { cwd: fixture, stdio: 'ignore' });
}

function codes(uri: vscode.Uri): string[] {
  return vscode.languages.getDiagnostics(uri).map((d) => String(d.code));
}

/** 조건이 맞을 때까지 기다린다. 확장이 비동기로 표시하므로 바로 읽으면 아직 없을 수 있다. */
async function waitFor(what: string, check: () => boolean, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error(`시간 초과: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** 문서 끝에 한 줄을 붙이고 저장한다. (저장 이벤트로 Git 상태를 다시 확인하게 한다) */
async function editAndSave(doc: vscode.TextDocument): Promise<void> {
  const edit = new vscode.WorkspaceEdit();
  edit.insert(doc.uri, new vscode.Position(doc.lineCount, 0), 'B=2\n');
  await vscode.workspace.applyEdit(edit);
  assert.ok(await doc.save(), '저장에 실패했다');
}

/** 문서 전체에 대해 VS Code가 보여 줄 빠른 수정 목록을 가져온다. */
async function quickFixes(doc: vscode.TextDocument): Promise<vscode.CodeAction[]> {
  const range = new vscode.Range(0, 0, doc.lineCount, 0);
  const actions = await vscode.commands.executeCommand<vscode.CodeAction[]>(
    'vscode.executeCodeActionProvider',
    doc.uri,
    range,
    vscode.CodeActionKind.QuickFix.value,
  );
  return actions ?? [];
}

const steps: [string, () => Promise<void>][] = [
  [
    '확장이 켜진다',
    async () => {
      const extension = vscode.extensions.getExtension('secretlens.secret-lens');
      assert.ok(extension, '확장을 찾지 못했다');
      await extension.activate();
      assert.equal(extension.isActive, true);
    },
  ],
  [
    '.gitignore에 없는 .env.production을 열면 warning이 뜬다',
    async () => {
      const doc = await vscode.workspace.openTextDocument(path.join(fixture, '.env.production'));
      await waitFor('env-file-unignored', () => codes(doc.uri).includes('env-file-unignored'));

      const diagnostic = vscode.languages
        .getDiagnostics(doc.uri)
        .find((d) => d.code === 'env-file-unignored')!;
      assert.equal(diagnostic.severity, vscode.DiagnosticSeverity.Warning);
      assert.equal(diagnostic.source, 'SecretLens');
      assert.equal(diagnostic.range.start.line, 0);
    },
  ],
  [
    'git add 하고 저장하면 error로 바뀐다',
    async () => {
      const doc = await vscode.workspace.openTextDocument(path.join(fixture, '.env.production'));
      git('add', '.env.production');
      await editAndSave(doc);

      await waitFor('env-file-tracked', () => codes(doc.uri).includes('env-file-tracked'));
      const diagnostic = vscode.languages
        .getDiagnostics(doc.uri)
        .find((d) => d.code === 'env-file-tracked')!;
      assert.equal(diagnostic.severity, vscode.DiagnosticSeverity.Error);
      assert.ok(!codes(doc.uri).includes('env-file-unignored'), '이전 경고가 남아 있다');
    },
  ],
  [
    '추적을 끊고 .gitignore에 추가한 뒤 저장하면 경고가 사라진다',
    async () => {
      const doc = await vscode.workspace.openTextDocument(path.join(fixture, '.env.production'));
      // 3단계에서 스테이징한 뒤 내용을 고쳤기 때문에, 안전 장치를 넘기려면 -f가 필요하다.
      git('rm', '--cached', '-f', '.env.production');
      writeFileSync(path.join(fixture, '.gitignore'), '.env.*\n');
      await editAndSave(doc);

      await waitFor(
        '환경변수 파일 경고 제거',
        () => !codes(doc.uri).some((code) => code.startsWith('env-file-')),
      );
    },
  ],
  [
    '.env.example은 경고하지 않는다',
    async () => {
      const doc = await vscode.workspace.openTextDocument(path.join(fixture, '.env.example'));
      await new Promise((resolve) => setTimeout(resolve, 1500)); // 경고가 뜰 시간을 준다
      assert.deepEqual(
        codes(doc.uri).filter((code) => code.startsWith('env-file-')),
        [],
      );
    },
  ],
  [
    '저장하지 않은 새 파일의 키에는 error가 뜨고, 지우면 사라진다',
    async () => {
      // 소스에 키 모양이 그대로 남지 않게 조각을 이어 붙인다. 실제 키가 아니다.
      const fakeKey = ['AKI', 'A', 'ABCDEFGHIJKLMNOP'].join('');
      const doc = await vscode.workspace.openTextDocument({ content: `key = "${fakeKey}"\n` });
      await waitFor('aws-access-key', () => codes(doc.uri).includes('aws-access-key'));

      const diagnostic = vscode.languages
        .getDiagnostics(doc.uri)
        .find((d) => d.code === 'aws-access-key')!;
      assert.equal(diagnostic.severity, vscode.DiagnosticSeverity.Error);
      assert.ok(!diagnostic.message.includes(fakeKey), '경고 메시지에 키가 들어 있다');

      const edit = new vscode.WorkspaceEdit();
      edit.replace(doc.uri, new vscode.Range(0, 0, 0, doc.lineAt(0).text.length), 'key = ""');
      await vscode.workspace.applyEdit(edit);
      await waitFor('키 경고 제거', () => !codes(doc.uri).includes('aws-access-key'));
    },
  ],
  [
    '.gitignore로 막힌 .env는 내용 경고를 하지 않고, 막지 않으면 다시 한다',
    async () => {
      const envPath = path.join(fixture, '.env');
      writeFileSync(envPath, 'DB_PASSWORD=hunter2hunter2\n');
      const doc = await vscode.workspace.openTextDocument(envPath);
      // .gitignore에 .env.* 만 있어서 .env는 막혀 있지 않다. 내용 경고가 떠야 한다.
      await waitFor('hardcoded-credential', () => codes(doc.uri).includes('hardcoded-credential'));

      writeFileSync(path.join(fixture, '.gitignore'), '.env.*\n.env\n');
      await editAndSave(doc);
      await waitFor('내용 경고 제거', () => !codes(doc.uri).includes('hardcoded-credential'));

      writeFileSync(path.join(fixture, '.gitignore'), '.env.*\n');
      await editAndSave(doc);
      await waitFor('내용 경고 복귀', () => codes(doc.uri).includes('hardcoded-credential'));
    },
  ],
  [
    'secretlens-ignore 주석이 있는 줄은 경고하지 않는다',
    async () => {
      const fakeKey = ['AKI', 'A', 'ABCDEFGHIJKLMNOP'].join('');
      const doc = await vscode.workspace.openTextDocument({
        content: `a = "${fakeKey}" // secretlens-ignore\nb = "${fakeKey}"\n`,
      });
      await waitFor('둘째 줄 경고', () => codes(doc.uri).includes('aws-access-key'));

      const lines = vscode.languages.getDiagnostics(doc.uri).map((d) => d.range.start.line);
      assert.deepEqual(lines, [1]);
    },
  ],
  [
    'disabledRules 설정으로 규칙을 끄면 경고가 사라지고, 되돌리면 돌아온다',
    async () => {
      const fakeKey = ['AKI', 'A', 'ABCDEFGHIJKLMNOP'].join('');
      const doc = await vscode.workspace.openTextDocument({ content: `key = "${fakeKey}"\n` });
      await waitFor('aws-access-key', () => codes(doc.uri).includes('aws-access-key'));

      const config = vscode.workspace.getConfiguration('secretLens');
      await config.update('disabledRules', ['aws-access-key'], vscode.ConfigurationTarget.Global);
      await waitFor('규칙 꺼짐', () => !codes(doc.uri).includes('aws-access-key'));

      await config.update('disabledRules', [], vscode.ConfigurationTarget.Global);
      await waitFor('규칙 복귀', () => codes(doc.uri).includes('aws-access-key'));
    },
  ],
  [
    '빠른 수정: 이 줄 무시를 고르면 위에 주석이 들어가고 경고가 사라진다',
    async () => {
      const file = path.join(fixture, 'app.py');
      writeFileSync(file, 'password = "hunter2hunter2"\n');
      const doc = await vscode.workspace.openTextDocument(file);
      await waitFor('hardcoded-credential', () => codes(doc.uri).includes('hardcoded-credential'));

      const action = (await quickFixes(doc)).find((a) => a.title.includes('이 줄 무시'));
      assert.ok(action?.edit, '이 줄 무시 동작이 없다');
      assert.ok(await vscode.workspace.applyEdit(action.edit));

      assert.equal(doc.lineAt(0).text, '# secretlens-ignore-next-line');
      assert.equal(doc.lineAt(1).text, 'password = "hunter2hunter2"');
      await waitFor('경고 제거', () => !codes(doc.uri).includes('hardcoded-credential'));
    },
  ],
  [
    '빠른 수정: 이 규칙 끄기를 고르면 설정에 적히고 경고가 사라진다',
    async () => {
      const fakeKey = ['AKI', 'A', 'ABCDEFGHIJKLMNOP'].join('');
      const doc = await vscode.workspace.openTextDocument({ content: `key = "${fakeKey}"\n` });
      await waitFor('aws-access-key', () => codes(doc.uri).includes('aws-access-key'));

      const action = (await quickFixes(doc)).find((a) =>
        a.title.includes("'aws-access-key' 규칙 끄기"),
      );
      assert.ok(action?.command, '규칙 끄기 동작이 없다');
      await vscode.commands.executeCommand(
        action.command.command,
        ...(action.command.arguments ?? []),
      );
      await waitFor('규칙 꺼짐', () => !codes(doc.uri).includes('aws-access-key'));

      const config = vscode.workspace.getConfiguration('secretLens');
      assert.deepEqual(config.get('disabledRules'), ['aws-access-key']);
      await config.update('disabledRules', undefined, vscode.ConfigurationTarget.Workspace);
      await waitFor('규칙 복귀', () => codes(doc.uri).includes('aws-access-key'));
    },
  ],
  [
    '터미널에서 git add 하고 .gitignore를 고치면 저장하지 않아도 경고가 바뀐다',
    async () => {
      const file = path.join(fixture, 'staging.env');
      writeFileSync(file, 'A=1\n');
      const doc = await vscode.workspace.openTextDocument(file);
      await waitFor('env-file-unignored', () => codes(doc.uri).includes('env-file-unignored'));

      git('add', 'staging.env'); // 저장도 편집도 하지 않는다.
      await waitFor('env-file-tracked', () => codes(doc.uri).includes('env-file-tracked'));

      git('rm', '--cached', '-f', 'staging.env');
      writeFileSync(path.join(fixture, '.gitignore'), '.env.*\nstaging.env\n');
      await waitFor(
        '환경변수 파일 경고 제거',
        () => !codes(doc.uri).some((code) => code.startsWith('env-file-')),
      );
    },
  ],
  [
    'excludeFiles에 맞는 파일(node_modules 등)은 내용 검사를 하지 않는다',
    async () => {
      const fakeKey = ['AKI', 'A', 'ABCDEFGHIJKLMNOP'].join('');
      mkdirSync(path.join(fixture, 'node_modules', 'pkg'), { recursive: true });
      const vendored = path.join(fixture, 'node_modules', 'pkg', 'index.js');
      const own = path.join(fixture, 'own.js');
      writeFileSync(vendored, `const k = "${fakeKey}";\n`);
      writeFileSync(own, `const k = "${fakeKey}";\n`);

      const vendoredDoc = await vscode.workspace.openTextDocument(vendored);
      const ownDoc = await vscode.workspace.openTextDocument(own);
      await waitFor('own.js 경고', () => codes(ownDoc.uri).includes('aws-access-key'));
      assert.deepEqual(codes(vendoredDoc.uri), [], 'node_modules 파일에 경고가 떴다');

      // 설정으로 own.js도 제외하면 사라지고, 되돌리면 돌아온다.
      const config = vscode.workspace.getConfiguration('secretLens');
      const defaults = config.get<string[]>('excludeFiles', []);
      await config.update(
        'excludeFiles',
        [...defaults, '**/own.js'],
        vscode.ConfigurationTarget.Workspace,
      );
      await waitFor('own.js 제외', () => !codes(ownDoc.uri).includes('aws-access-key'));
      await config.update('excludeFiles', undefined, vscode.ConfigurationTarget.Workspace);
      await waitFor('own.js 복귀', () => codes(ownDoc.uri).includes('aws-access-key'));
    },
  ],
];

export async function run(): Promise<void> {
  assert.ok(fixture, 'SECRETLENS_FIXTURE 환경변수가 없다');
  for (const [name, step] of steps) {
    await step();
    console.log(`  통과: ${name}`);
  }
}
