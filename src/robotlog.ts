import { ChildProcess, spawn } from 'child_process';
import * as vscode from 'vscode';
import { ROBOT_PACKAGE, runAdb } from './adb';
import { findRobot, requireAdb } from './deploy';
import { GRAPH_TAG } from './graphparse';
import { JAVA_LOCATION, formatLine, parseLine, startedPid } from './logparse';

export const LOG_TERMINAL_NAME = 'FTC Robot Log';
const RETRY_MS = 3000;
const PID_POLL_MS = 2000;

// streams the robot controller app's logcat into a terminal, like riolog in frc
export class RobotLog implements vscode.Pseudoterminal {
    private writeEmitter = new vscode.EventEmitter<string>();
    onDidWrite = this.writeEmitter.event;

    private logcat?: ChildProcess;
    private pids = new Set<number>();
    private pidTimer?: NodeJS.Timeout;
    private retryTimer?: NodeJS.Timeout;
    private closed = false;
    private partial = '';
    private shownStatus = new Set<string>();

    constructor(private root: string) {}

    open() {
        this.connect();
    }

    close() {
        this.closed = true;
        this.stop();
    }

    // ctrl+c in the terminal stops it, like a normal terminal
    handleInput(data: string) {
        if (data === '\x03') {
            this.close();
            this.print('\x1b[90m[stopped, close and reopen the log to start again]\x1b[0m');
        }
    }

    private print(text: string) {
        this.writeEmitter.fire(text.replace(/\r?\n/g, '\r\n') + '\r\n');
    }

    // gray [status] line, each one once until we connect, so retrying every 3s doesn't flood the log
    private status(text: string) {
        if (!this.shownStatus.has(text)) {
            this.shownStatus.add(text);
            this.print(`\x1b[90m[${text}]\x1b[0m`);
        }
    }

    private stop() {
        // detach first, otherwise killing it fires 'close' and starts a second retry
        this.logcat?.removeAllListeners();
        this.logcat?.kill();
        this.logcat = undefined;
        clearInterval(this.pidTimer);
        clearTimeout(this.retryTimer);
    }

    private retry(reason: string) {
        this.stop();
        if (this.closed) {
            return;
        }
        this.status(`${reason}, retrying every ${RETRY_MS / 1000}s`);
        this.retryTimer = setTimeout(() => this.connect(), RETRY_MS);
    }

    private async connect() {
        let adb: string;
        let serial: string;
        try {
            adb = requireAdb(this.root);
            serial = await findRobot(adb, { appendLine: (s) => this.status(s) });
        } catch (e) {
            this.retry((e as Error).message.replace(/\.$/, ''));
            return;
        }
        if (this.closed) {
            return;
        }

        await this.refreshPids(adb, serial);
        this.pidTimer = setInterval(() => this.refreshPids(adb, serial), PID_POLL_MS);

        // so a later disconnect prints again
        this.shownStatus.clear();
        this.print(`\x1b[32m[connected to ${serial}, showing the Robot Controller app's log]\x1b[0m`);
        // -T 500 shows the last 500 lines first, so a crash that just happened is still there
        this.logcat = spawn(adb, ['-s', serial, 'logcat', '-v', 'threadtime', '-T', '500']);
        this.logcat.stdout?.on('data', (data) => this.onData(data.toString()));
        this.logcat.on('close', () => this.retry('robot disconnected'));
        this.logcat.on('error', (e) => this.retry(e.message));
    }

    // the app gets a new pid every time deploy restarts it
    private async refreshPids(adb: string, serial: string) {
        try {
            const out = await runAdb(adb, ['-s', serial, 'shell', 'pidof', ROBOT_PACKAGE]);
            for (const pid of out.trim().split(/\s+/).filter(Boolean)) {
                this.pids.add(Number(pid));
            }
        } catch {
            // pidof fails when the app isn't running, keep the old pids so its crash still shows
        }
    }

    private onData(chunk: string) {
        const lines = (this.partial + chunk).split(/\r?\n/);
        this.partial = lines.pop() ?? '';
        for (const raw of lines) {
            const line = parseLine(raw);
            if (!line) {
                continue;
            }
            const started = startedPid(line, ROBOT_PACKAGE);
            if (started) {
                this.pids.add(started);
                this.print('\x1b[36m[Robot Controller app started]\x1b[0m');
            }
            // graph lines come 50 times a second and have their own panel, they'd bury everything else
            if (this.pids.has(line.pid) && line.tag !== GRAPH_TAG) {
                this.print(formatLine(line));
            }
        }
    }
}

interface JavaLink extends vscode.TerminalLink {
    file: string;
    line: number;
}

// makes "DriveOp.java:42" in the log open TeamCode's DriveOp.java at line 42
export class JavaLocationLinks implements vscode.TerminalLinkProvider<JavaLink> {
    provideTerminalLinks(context: vscode.TerminalLinkContext): JavaLink[] {
        if (context.terminal.name !== LOG_TERMINAL_NAME) {
            return [];
        }
        return [...context.line.matchAll(JAVA_LOCATION)].map((m) => ({
            startIndex: m.index ?? 0,
            length: m[0].length,
            tooltip: 'Open in editor',
            file: m[1],
            line: Number(m[2]),
        }));
    }

    async handleTerminalLink(link: JavaLink) {
        // only team code is on disk, sdk classes are inside the libraries
        const matches = await vscode.workspace.findFiles(`**/TeamCode/**/${link.file}`, '**/build/**', 5);
        if (matches.length === 0) {
            vscode.window.showInformationMessage(`${link.file} isn't in TeamCode (it's part of the SDK or a library).`);
            return;
        }
        const doc = await vscode.workspace.openTextDocument(matches[0]);
        const pos = new vscode.Position(Math.max(link.line - 1, 0), 0);
        await vscode.window.showTextDocument(doc, { selection: new vscode.Range(pos, pos) });
    }
}

export function showRobotLog(root: string) {
    const existing = vscode.window.terminals.find((t) => t.name === LOG_TERMINAL_NAME);
    if (existing) {
        existing.show();
        return;
    }
    vscode.window.createTerminal({ name: LOG_TERMINAL_NAME, pty: new RobotLog(root), iconPath: new vscode.ThemeIcon('output') }).show();
}
