import { spawn } from 'child_process';
import * as path from 'path';
import * as vscode from 'vscode';

// runs gradlew in the project and streams the output to the FTC output panel
export function runGradle(root: string, args: string[], javaHome: string, output: vscode.OutputChannel): Promise<void> {
    const wrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
    output.appendLine(`> ${wrapper} ${args.join(' ')}`);

    // .bat files need the shell on windows, so quote anything with spaces
    const win = process.platform === 'win32';
    const shellArgs = win ? args.map((a) => (a.includes(' ') ? `"${a}"` : a)) : args;

    return new Promise((resolve, reject) => {
        const child = spawn(wrapper, shellArgs, {
            cwd: root,
            shell: win,
            env: { ...process.env, JAVA_HOME: javaHome, PATH: path.join(javaHome, 'bin') + path.delimiter + process.env.PATH },
        });
        child.stdout.on('data', (data) => output.append(data.toString()));
        child.stderr.on('data', (data) => output.append(data.toString()));
        child.on('error', reject);
        child.on('close', (code) => {
            if (code === 0) {
                resolve();
            } else {
                reject(new Error(`gradle exited with code ${code}`));
            }
        });
    });
}
