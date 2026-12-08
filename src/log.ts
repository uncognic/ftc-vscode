// anything gradle output can be written to: the FTC output panel, or that plus a copy for parsing
export interface Log {
    append(text: string): void;
    appendLine(text: string): void;
}
