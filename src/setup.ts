import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { runGradle } from './gradle';
import { findJavaHome } from './java';

// the java extension can't read android gradle projects, so turn its gradle import off
// and point it at the TeamCode/.classpath we generate instead
const JAVA_SETTINGS: Record<string, unknown> = {
    'java.import.gradle.enabled': false,
    'java.gradle.buildServer.enabled': 'off',
    'java.configuration.updateBuildConfiguration': 'disabled',
    'java.import.exclusions': ['**/node_modules/**', '**/.metadata/**', '**/FtcRobotController/**'],
};

const GITIGNORE_LINES = ['TeamCode/.classpath', 'TeamCode/.project', '.settings/', 'FtcRobotController/.settings/', 'TeamCode/.settings/'];

export function isFtcProject(root: string): boolean {
    return fs.existsSync(path.join(root, 'TeamCode', 'build.gradle')) && fs.existsSync(path.join(root, 'FtcRobotController'));
}

export function isSetUp(root: string): boolean {
    const classpath = path.join(root, 'TeamCode', '.classpath');
    return fs.existsSync(classpath) && fs.readFileSync(classpath, 'utf8').includes('src/main/java');
}

export async function setupProject(root: string, extensionPath: string, output: vscode.OutputChannel): Promise<void> {
    const javaHome = findJavaHome();
    if (!javaHome) {
        throw new Error('No JDK 17+ found. Install Android Studio or set "ftc.javaHome".');
    }
    output.appendLine(`using java from ${javaHome}`);

    // the java settings are window scoped, so they go in workspace settings (.vscode/settings.json)
    for (const [key, value] of Object.entries(JAVA_SETTINGS)) {
        await vscode.workspace.getConfiguration().update(key, value, vscode.ConfigurationTarget.Workspace);
    }

    removeBuildshipLeftovers(root, output);

    const script = path.join(extensionPath, 'resources', 'classpath.gradle');
    await runGradle(root, ['-I', script, 'vscodeClasspath', '--console=plain'], javaHome, output);

    updateGitignore(root, output);
}

// files the java extension's gradle importer leaves behind, they keep it trying gradle
function removeBuildshipLeftovers(root: string, output: vscode.OutputChannel) {
    for (const dir of [root, path.join(root, 'FtcRobotController'), path.join(root, 'TeamCode')]) {
        const prefs = path.join(dir, '.settings', 'org.eclipse.buildship.core.prefs');
        if (fs.existsSync(prefs)) {
            fs.rmSync(prefs);
            output.appendLine(`removed ${path.relative(root, prefs)}`);
            const settingsDir = path.dirname(prefs);
            if (fs.readdirSync(settingsDir).length === 0) {
                fs.rmdirSync(settingsDir);
            }
        }
        // only delete .project/.classpath if gradle made them, ours get rewritten anyway
        for (const name of ['.project', '.classpath']) {
            const file = path.join(dir, name);
            if (dir !== path.join(root, 'TeamCode') && fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('buildship')) {
                fs.rmSync(file);
                output.appendLine(`removed ${path.relative(root, file)}`);
            }
        }
    }
}

function updateGitignore(root: string, output: vscode.OutputChannel) {
    const file = path.join(root, '.gitignore');
    if (!fs.existsSync(file)) {
        return;
    }
    const text = fs.readFileSync(file, 'utf8');
    const existing = new Set(text.split(/\r?\n/).map((l) => l.trim()));
    const missing = GITIGNORE_LINES.filter((l) => !existing.has(l));
    if (missing.length === 0) {
        return;
    }
    const prefix = text.endsWith('\n') ? '' : '\n';
    fs.appendFileSync(file, `${prefix}\n# made by ftc-vscode (paths are per computer)\n${missing.join('\n')}\n`);
    output.appendLine(`added ${missing.length} lines to .gitignore`);
}
