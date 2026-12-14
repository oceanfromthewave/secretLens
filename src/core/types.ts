/** 경고의 심각도. VS Code의 빨간 밑줄(error)과 노란 밑줄(warning)에 대응한다. */
export type Severity = 'error' | 'warning';

/** 텍스트에서 찾은 비밀값 하나. 위치는 VS Code의 Range와 같이 0부터 센다. */
export interface SecretFinding
{
    /** 규칙 이름. 예: 'aws-access-key'. 무시 주석과 설정에서 이 이름으로 규칙을 가리킨다. */
    ruleId: string;
    /** 사용자에게 보여 줄 설명. 찾은 값 자체는 절대 넣지 않는다. */
    message: string;
    severity: Severity;
    /** 줄 번호 (0부터) */
    line: number;
    /** 줄 안에서 시작 위치 (0부터, 포함) */
    startColumn: number;
    /** 줄 안에서 끝 위치 (0부터, 미포함) */
    endColumn: number;
}
