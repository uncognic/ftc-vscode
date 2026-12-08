import * as vscode from 'vscode';
import { build, deploy } from './deploy';
import { BuildProblems } from './diagnostics';
import { GraphPanel } from './graph';
import { Log } from './log';
import { JavaLocationLinks, showRobotLog } from './robotlog';
import { isFtcProject, isSetUp, setupProject } from './setup';

let output: vscode.OutputChannel;
let problems: BuildProblems;
let busy = false;

export function activate(context: vscode.ExtensionContext) {
    output = vscode.window.createOutputChannel('FTC');
    problems = new BuildProblems();

    context.subscriptions.push(
        output,
        problems,
        vscode.commands.registerCommand('ftc.setupProject', () => runSetup(context)),
        vscode.commands.registerCommand('ftc.build', () => runTask('Building', 'Build succeeded.', build)),
        vscode.commands.registerCommand('ftc.deploy', () => runTask('Deploying to robot', 'Deployed. Robot Controller restarted.', deploy)),
        vscode.commands.registerCommand('ftc.showLog', () => {
            const root = ftcRoot();
            if (root) {
                showRobotLog(root);
            } else {
                vscode.window.showErrorMessage('No FTC project open (needs TeamCode and FtcRobotController folders).');
            }
        }),
        vscode.commands.registerCommand('ftc.showGraph', () => {
            const root = ftcRoot();
            if (root) {
                GraphPanel.show(root, context.extensionPath);
            } else {
                vscode.window.showErrorMessage('No FTC project open (needs TeamCode and FtcRobotController folders).');
            }
        }),
        // vscode gives back the same link objects we made, so the cast is safe
        vscode.window.registerTerminalLinkProvider(new JavaLocationLinks() as vscode.TerminalLinkProvider),
    );

    const root = ftcRoot();
    if (!root) {
        return;
    }
    // turns on the shift+f5 deploy shortcut
    vscode.commands.executeCommand('setContext', 'ftc.isFtcProject', true);

    // like the wpilib buttons in frc
    context.subscriptions.push(
        statusButton('$(tools) Build', 'Build the robot code', 'ftc.build', 2),
        statusButton('$(rocket) Deploy', 'Build and deploy to the robot', 'ftc.deploy', 1),
        statusButton('$(output) Log', 'Show the robot log', 'ftc.showLog', 0),
        statusButton('$(graph-line) Graph', 'Show the live graph of values sent with Graph.send', 'ftc.showGraph', -1),
    );

    // first time opening an ftc project, offer to fix it
    if (!isSetUp(root)) {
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

function statusButton(text: string, tooltip: string, command: string, priority: number): vscode.StatusBarItem {
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, priority);
    item.text = text;
    item.tooltip = tooltip;
    item.command = command;
    item.show();
    return item;
}

function ftcRoot(): string | undefined {
    return vscode.workspace.workspaceFolders?.map((f) => f.uri.fsPath).find(isFtcProject);
}

// one gradle job at a time, with a progress popup and the output panel
async function runTask(title: string, done: string, task: (root: string, output: Log) => Promise<void>) {
    const root = ftcRoot();
    if (!root) {
        vscode.window.showErrorMessage('No FTC project open (needs TeamCode and FtcRobotController folders).');
        return;
    }
    if (busy) {
        vscode.window.showWarningMessage('FTC: already building, wait for it to finish.');
        return;
    }

    busy = true;
    await vscode.workspace.saveAll(false);
    output.clear();
    output.show(true);
    problems.clear();

    // keep a copy of gradle's output to find compiler errors in
    let text = '';
    const log: Log = {
        append: (s) => {
            text += s;
            output.append(s);
        },
        appendLine: (s) => {
            text += s + '\n';
            output.appendLine(s);
        },
    };

    try {
        await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `FTC: ${title}...` }, () => task(root, log));
        problems.report(text);
        output.appendLine(done);
        vscode.window.showInformationMessage(`FTC: ${done}`);
    } catch (e) {
        const errors = problems.report(text);
        output.appendLine(`FAILED: ${(e as Error).message}`);
        if (errors > 0) {
            // compile errors are easier to read in the problems panel than in gradle's output
            const s = errors === 1 ? '' : 's';
            vscode.window.showErrorMessage(`FTC: build failed with ${errors} error${s}.`, 'Show Problems').then((c) => c && vscode.commands.executeCommand('workbench.actions.view.problems'));
        } else {
            vscode.window.showErrorMessage(`FTC: ${(e as Error).message}`, 'Show Output').then((c) => c && output.show());
        }
    } finally {
        busy = false;
    }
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
