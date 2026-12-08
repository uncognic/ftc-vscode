import { spawn } from 'child_process';
import * as path from 'path';
import * as vscode from 'vscode';
import { findAndroidSdk } from './sdk';

// runs gradlew in the project and streams the output to the FTC output panel
export function runGradle(root: string, args: string[], javaHome: string, output: vscode.OutputChannel, extraEnv: NodeJS.ProcessEnv = {}): Promise<void> {
    // fresh clones have no local.properties, so tell gradle where the sdk is
    const env: NodeJS.ProcessEnv = { ...process.env, ...extraEnv, JAVA_HOME: javaHome, PATH: path.join(javaHome, 'bin') + path.delimiter + process.env.PATH };
    const sdk = findAndroidSdk(root);
    if (sdk && !env.ANDROID_HOME) {
        env.ANDROID_HOME = sdk;
    }

    const win = process.platform === 'win32';
    const wrapper = path.join(root, win ? 'gradlew.bat' : 'gradlew');
    output.appendLine(`> gradlew ${args.join(' ')}`);

    // .bat files only run through cmd. full path because cmd doesn't always look in the
    // current folder, and the whole line is quoted ourselves so spaces in paths survive
    const quote = (a: string) => (/[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a);
    const command = win ? process.env.ComSpec ?? 'cmd.exe' : wrapper;
    const commandArgs = win ? ['/d', '/s', '/c', `"${[wrapper, ...args].map(quote).join(' ')}"`] : args;

    return new Promise((resolve, reject) => {
        const child = spawn(command, commandArgs, {
            cwd: root,
            env,
            windowsVerbatimArguments: win,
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
