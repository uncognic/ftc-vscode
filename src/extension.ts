import * as vscode from 'vscode';
import { isFtcProject, isSetUp, setupProject } from './setup';

let output: vscode.OutputChannel;

export function activate(context: vscode.ExtensionContext) {
    output = vscode.window.createOutputChannel('FTC');

    context.subscriptions.push(
        output,
        vscode.commands.registerCommand('ftc.setupProject', () => runSetup(context)),
    );

    // first time opening an ftc project, offer to fix it
    const root = ftcRoot();
    if (root && !isSetUp(root)) {
        vscode.window
            .showInformationMessage('This is an FTC project. Set it up so VS Code understands the Java code?', 'Set Up', 'Not Now')
            .then((choice) => {
                if (choice === 'Set Up') {
                    runSetup(context);
                }
            });
    }
}

export function deactivate() {}

function ftcRoot(): string | undefined {
    return vscode.workspace.workspaceFolders?.map((f) => f.uri.fsPath).find(isFtcProject);
}

async function runSetup(context: vscode.ExtensionContext) {
    const root = ftcRoot();
    if (!root) {
        vscode.window.showErrorMessage('No FTC project open (needs TeamCode and FtcRobotController folders).');
        return;
    }

    output.show(true);
    try {
        await vscode.window.withProgress(
            { location: vscode.ProgressLocation.Notification, title: 'FTC: setting up project (first time downloads libraries)' },
            () => setupProject(root, context.extensionPath, output),
        );
    } catch (e) {
        vscode.window.showErrorMessage(`FTC setup failed: ${(e as Error).message}. See the FTC output panel.`);
        return;
    }

    // the java extension caches the old broken project, so it has to start fresh
    const choice = await vscode.window.showInformationMessage(
        'FTC project set up. The Java extension needs to restart with a clean workspace to pick it up.',
        'Restart Java',
    );
    if (choice === 'Restart Java') {
        await vscode.commands.executeCommand('java.clean.workspace', true);
    }
}
