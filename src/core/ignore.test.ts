import { describe, expect, it } from 'vitest';
import { ignoreNextLineComment } from './ignore';
import { findSecrets } from './scan';

describe('ignoreNextLineComment', () => {
  it.each([
    ['typescript', '  ', '\n', '  // secretlens-ignore-next-line\n'],
    ['java', '', '\r\n', '// secretlens-ignore-next-line\r\n'],
    ['python', '    ', '\n', '    # secretlens-ignore-next-line\n'],
    ['dotenv', '', '\n', '# secretlens-ignore-next-line\n'],
    ['yaml', '  ', '\n', '  # secretlens-ignore-next-line\n'],
  ])('%s', (languageId, indent, eol, expected) => {
    expect(ignoreNextLineComment(languageId, indent, eol)).toBe(expected);
  });

  it.each(['json', 'markdown', 'plaintext', 'html', 'unknown-lang'])(
    '주석 기호를 모르는 언어(%s)에는 만들지 않는다',
    (languageId) => {
      expect(ignoreNextLineComment(languageId, '', '\n')).toBeUndefined();
    },
  );

  it('만든 주석을 넣으면 다음 줄의 경고가 사라진다', () => {
    const comment = ignoreNextLineComment('python', '', '\n')!;
    const line = 'password = "hunter2hunter2"';

    expect(findSecrets(line, { isCode: true })).toHaveLength(1);
    expect(findSecrets(comment + line, { isCode: true })).toEqual([]);
  });
});
