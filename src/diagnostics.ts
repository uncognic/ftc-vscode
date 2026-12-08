import * as fs from 'fs';
import * as vscode from 'vscode';
import { Problem, parseProblems } from './problems';

// compiler errors from the last build/deploy, shown as squiggles and in the problems panel
export class BuildProblems implements vscode.Disposable {
    private collection = vscode.languages.createDiagnosticCollection('ftc');
    private editListener = vscode.workspace.onDidChangeTextDocument((e) => {
        // the error is probably being fixed, don't leave a stale squiggle until the next build
        if (e.contentChanges.length > 0) {
            this.collection.delete(e.document.uri);
        }
    });

    clear() {
        this.collection.clear();
    }

    // returns how many errors there were
    report(output: string): number {
        const byFile = new Map<string, vscode.Diagnostic[]>();
        for (const problem of parseProblems(output)) {
            const list = byFile.get(problem.file) ?? [];
            list.push(toDiagnostic(problem));
            byFile.set(problem.file, list);
        }
        for (const [file, diagnostics] of byFile) {
            this.collection.set(vscode.Uri.file(file), diagnostics);
        }
        return [...byFile.values()].flat().filter((d) => d.severity === vscode.DiagnosticSeverity.Error).length;
    }

    dispose() {
        this.collection.dispose();
        this.editListener.dispose();
    }
}

function toDiagnostic(problem: Problem): vscode.Diagnostic {
    const line = Math.max(problem.line - 1, 0);
    const range = new vscode.Range(line, problem.column, line, problem.column + tokenLength(problem));
    const severity = problem.severity === 'error' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning;
    const diagnostic = new vscode.Diagnostic(range, problem.message, severity);
    diagnostic.source = 'gradle';
    return diagnostic;
}

// underline the whole word/string the compiler pointed at, not just one character
function tokenLength(problem: Problem): number {
    try {
        const text = fs.readFileSync(problem.file, 'utf8').split(/\r?\n/)[problem.line - 1] ?? '';
        const rest = text.slice(problem.column);
        const token = /^("(?:[^"\\]|\\.)*"|[\w$]+|\S)/.exec(rest);
        return token ? token[0].length : 1;
    } catch {
        return 1;
    }
}
