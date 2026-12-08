// turns compiler errors in gradle's output into problems vscode can underline

export interface Problem {
    file: string;
    line: number; // 1-based like the compiler prints
    column: number; // 0-based, from the ^ marker
    severity: 'error' | 'warning';
    message: string;
}

// C:\...\ShooterTest.java:16: error: cannot find symbol
const JAVAC = /^(.+\.java):(\d+): (error|warning): (.*)$/;
// e: file:///C:/.../Thing.kt:12:5 Unresolved reference 'foo'
const KOTLIN = /^([ew]): file:\/\/\/?(.+?\.kts?):(\d+):(\d+) (.*)$/;

export function parseProblems(output: string): Problem[] {
    // gradle repeats the compiler output, indented, under "What went wrong", so stop there
    const all = output.split(/\r?\n/);
    const summary = all.findIndex((l) => l.startsWith('* What went wrong'));
    const lines = summary === -1 ? all : all.slice(0, summary);
    const problems: Problem[] = [];

    for (let i = 0; i < lines.length; i++) {
        const kotlin = KOTLIN.exec(lines[i]);
        if (kotlin) {
            problems.push({
                file: decodeURIComponent(kotlin[2]),
                line: Number(kotlin[3]),
                column: Number(kotlin[4]) - 1,
                severity: kotlin[1] === 'e' ? 'error' : 'warning',
                message: kotlin[5],
            });
            continue;
        }

        const javac = JAVAC.exec(lines[i]);
        if (!javac) {
            continue;
        }
        const problem: Problem = {
            file: javac[1],
            line: Number(javac[2]),
            column: 0,
            severity: javac[3] as 'error' | 'warning',
            message: javac[4],
        };

        // next is the source line, then the ^ under the problem, then indented details
        let j = i + 1;
        if (j + 1 < lines.length && /^\s*\^\s*$/.test(lines[j + 1])) {
            problem.column = lines[j + 1].indexOf('^');
            j += 2;
        }
        // details look like "  symbol:   class Foo" or "  location: class Bar"
        while (j < lines.length && /^\s{2,}[\w ]+:\s/.test(lines[j]) && !JAVAC.test(lines[j])) {
            problem.message += '\n' + lines[j].trim();
            j++;
        }
        problems.push(problem);
        i = j - 1;
    }
    return problems;
}
