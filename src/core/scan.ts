import { RULES } from './rules';
import type { SecretFinding } from './types';

/** 텍스트를 줄별로 검사해서 비밀값으로 보이는 곳을 모두 돌려준다. 찾은 값 자체는 돌려주지 않는다. */
export function findSecrets(text: string): SecretFinding[] {
  const findings: SecretFinding[] = [];

  text.split(/\r?\n/).forEach((lineText, line) => {
    const lineFindings: SecretFinding[] = [];

    for (const rule of RULES) {
      for (const match of lineText.matchAll(rule.pattern)) {
        lineFindings.push({
          ruleId: rule.id,
          message: rule.message,
          severity: rule.severity,
          line,
          startColumn: match.index,
          endColumn: match.index + match[0].length,
        });
      }
    }

    findings.push(...dropOverlaps(lineFindings));
  });

  return findings;
}

function overlaps(a: SecretFinding, b: SecretFinding): boolean {
  return a.startColumn < b.endColumn && b.startColumn < a.endColumn;
}

/**
 * 같은 줄에서 서로 겹치는 결과는 하나만 남긴다. (예: sk- 키는 sk 규칙과 "KEY=값" 규칙이 함께 잡는다)
 * error가 warning보다 우선하고, 같은 심각도에서는 범위가 짧은(더 구체적인) 쪽이 남는다.
 * 남은 결과는 줄 안의 위치 순서로 돌려준다.
 */
function dropOverlaps(lineFindings: SecretFinding[]): SecretFinding[] {
  const byPriority = [...lineFindings].sort(
    (a, b) =>
      Number(a.severity === 'warning') - Number(b.severity === 'warning') ||
      a.endColumn - a.startColumn - (b.endColumn - b.startColumn),
  );

  const kept: SecretFinding[] = [];
  for (const finding of byPriority) {
    if (!kept.some((other) => overlaps(other, finding))) kept.push(finding);
  }

  return kept.sort((a, b) => a.startColumn - b.startColumn);
}
