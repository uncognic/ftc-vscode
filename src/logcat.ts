import { ChildProcess, spawn } from 'child_process';
import { findRobot, requireAdb } from './deploy';

const RETRY_MS = 3000;

// keeps an adb logcat stream open to the robot, reconnecting when it drops.
// statuses are only reported once until it connects, so retrying doesn't spam
export class LogcatStream {
    private logcat?: ChildProcess;
    private retryTimer?: NodeJS.Timeout;
    private stopped = false;
    private partial = '';
    private shownStatus = new Set<string>();

    constructor(
        private root: string,
        private logcatArgs: string[],
        private onLine: (line: string) => void,
        private onStatus: (text: string, connected: boolean) => void,
    ) {}

    start() {
        this.stopped = false;
        this.connect();
    }

    stop() {
        this.stopped = true;
        this.kill();
    }

    private status(text: string) {
        if (!this.shownStatus.has(text)) {
            this.shownStatus.add(text);
            this.onStatus(text, false);
        }
    }

    private kill() {
        // detach first, otherwise killing it fires 'close' and starts a second retry
        this.logcat?.removeAllListeners();
        this.logcat?.kill();
        this.logcat = undefined;
        clearTimeout(this.retryTimer);
    }

    private retry(reason: string) {
        this.kill();
        if (this.stopped) {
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
        if (this.stopped) {
            return;
        }

        this.shownStatus.clear();
        this.onStatus(`connected to ${serial}`, true);
        this.logcat = spawn(adb, ['-s', serial, 'logcat', ...this.logcatArgs]);
        this.logcat.stdout?.on('data', (data) => {
            const lines = (this.partial + data.toString()).split(/\r?\n/);
            this.partial = lines.pop() ?? '';
            lines.forEach(this.onLine);
        });
        this.logcat.on('close', () => this.retry('robot disconnected'));
        this.logcat.on('error', (e) => this.retry(e.message));
    }
}
