import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { GRAPH_TAG, Sample, parseSample } from './graphparse';
import { LogcatStream } from './logcat';

const FLUSH_MS = 50;

// live graph of the values the robot sends with Graph.send(...)
export class GraphPanel {
    private static current?: GraphPanel;

    private stream: LogcatStream;
    private pending: Sample[] = [];
    private lastStatus = { type: 'status', text: 'Connecting to the robot...', connected: false };
    private flushTimer: NodeJS.Timeout;

    static show(root: string, extensionPath: string) {
        if (GraphPanel.current) {
            GraphPanel.current.panel.reveal();
            return;
        }
        GraphPanel.current = new GraphPanel(root, extensionPath);
    }

    private constructor(root: string, extensionPath: string, private panel = createPanel()) {
        panel.webview.html = loadHtml(extensionPath, panel.webview);

        // -v raw gives just the message, -T 1 starts from now, and the filter keeps only graph lines
        this.stream = new LogcatStream(
            root,
            ['-v', 'raw', '-T', '1', `${GRAPH_TAG}:I`, '*:S'],
            (line) => {
                const sample = parseSample(line);
                if (sample) {
                    this.pending.push(sample);
                }
            },
            (text, connected) => {
                this.lastStatus = { type: 'status', text, connected };
                panel.webview.postMessage(this.lastStatus);
            },
        );
        // the page asks once it has loaded, in case it missed the status while loading
        panel.webview.onDidReceiveMessage((msg) => {
            if (msg?.type === 'ready') {
                panel.webview.postMessage(this.lastStatus);
            }
        });
        this.stream.start();

        // batch samples so the chart redraws ~20 times a second, not once per line
        this.flushTimer = setInterval(() => {
            if (this.pending.length) {
                panel.webview.postMessage({ type: 'samples', samples: this.pending });
                this.pending = [];
            }
        }, FLUSH_MS);

        panel.onDidDispose(() => {
            this.stream.stop();
            clearInterval(this.flushTimer);
            GraphPanel.current = undefined;
        });
    }
}

function createPanel(): vscode.WebviewPanel {
    return vscode.window.createWebviewPanel('ftcGraph', 'FTC Graph', vscode.ViewColumn.Beside, {
        enableScripts: true,
        // keep the data when the tab is hidden behind another one
        retainContextWhenHidden: true,
    });
}

function loadHtml(extensionPath: string, webview: vscode.Webview): string {
    const nonce = crypto.randomBytes(16).toString('base64');
    return fs
        .readFileSync(path.join(extensionPath, 'resources', 'graph.html'), 'utf8')
        .replace(/\{\{nonce\}\}/g, nonce)
        .replace(/\{\{cspSource\}\}/g, webview.cspSource);
}
