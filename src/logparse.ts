// logcat -v threadtime lines look like:
// 12-08 17:30:01.123  1234  1250 E RobotCore: message
const LINE = /^(\d\d-\d\d \d\d:\d\d:\d\d\.\d+)\s+(\d+)\s+(\d+)\s+([VDIWEF])\s+(.*?)\s*: (.*)$/;

// "Start proc 1234:com.qualcomm.ftcrobotcontroller/..." from ActivityManager when the app starts
const START_PROC = /Start proc (\d+):([\w.]+)/;

// a stack frame or anything mentioning File.java:42
export const JAVA_LOCATION = /([\w$]+\.java):(\d+)/g;

export interface LogLine {
    time: string;
    pid: number;
    level: string;
    tag: string;
    message: string;
}

export function parseLine(line: string): LogLine | undefined {
    const m = LINE.exec(line);
    if (!m) {
        return undefined;
    }
    return { time: m[1], pid: Number(m[2]), level: m[4], tag: m[5], message: m[6] };
}

// pid of the app if this line says it just started
export function startedPid(line: LogLine, packageName: string): number | undefined {
    const m = START_PROC.exec(line.message);
    return m && m[2] === packageName ? Number(m[1]) : undefined;
}

const RESET = '\x1b[0m';
const COLORS: Record<string, string> = {
    E: '\x1b[31m', // red
    F: '\x1b[1;31m', // bold red
    W: '\x1b[33m', // yellow
    D: '\x1b[90m', // gray
    V: '\x1b[90m',
};

// "17:30:01 E RobotCore: message" in color, drops the date and thread id to keep it short
export function formatLine(line: LogLine): string {
    const time = line.time.split(' ')[1].slice(0, 8);
    const color = COLORS[line.level] ?? '';
    // stack frames from team code stand out so you see your own line first
    const message = line.message.includes('org.firstinspires.ftc.teamcode') ? `\x1b[1m${line.message}\x1b[22m` : line.message;
    return `${color}${time} ${line.level} ${line.tag}: ${message}${RESET}`;
}
