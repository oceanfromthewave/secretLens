import { IGNORE_MARKER, IGNORE_NEXT_LINE_MARKER } from './ignore';
import { RULES } from './rules';
import type { SecretFinding } from './types';

/** 한 줄이 이보다 길면 건너뛴다. (압축한 코드 한 줄에서 정규식이 오래 걸리는 것을 막는다) */
export const MAX_LINE_LENGTH = 5000;
/** 문서가 이보다 길면 검사하지 않는다. (큰 로그, 데이터 파일을 글자 하나 칠 때마다 다시 읽지 않도록) */
export const MAX_TEXT_LENGTH = 2_000_000;

export interface ScanOptions {
  /** 끌 규칙의 id 목록 */
  disabledRules?: readonly string[];
  /** 소스 코드 파일이면 true. 설정 파일 전용 패턴(따옴표 없는 값)을 쓰지 않는다. */
  isCode?: boolean;
}

/** 텍스트를 줄별로 검사해서 비밀값으로 보이는 곳을 모두 돌려준다. 찾은 값 자체는 돌려주지 않는다. */
export function findSecrets(
  text: string,
  { disabledRules = [], isCode = false }: ScanOptions = {},
): SecretFinding[] {
  if (text.length > MAX_TEXT_LENGTH) return [];

  const findings: SecretFinding[] = [];
  const patterns = RULES.filter((rule) => !disabledRules.includes(rule.id)).flatMap((rule) =>
    [rule.pattern, ...(isCode || !rule.configPattern ? [] : [rule.configPattern])].map(
      (pattern) => ({ rule, pattern }),
    ),
  );

  let skipNextLine = false;
  text.split(/\r?\n/).forEach((lineText, line) => {
    const skipThisLine = skipNextLine;
    const lower = lineText.toLowerCase();
    skipNextLine = lower.includes(IGNORE_NEXT_LINE_MARKER);
    if (skipThisLine || lower.includes(IGNORE_MARKER) || lineText.length > MAX_LINE_LENGTH) return;

    const lineFindings: SecretFinding[] = [];

    for (const { rule, pattern } of patterns) {
      for (const match of lineText.matchAll(pattern)) {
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
