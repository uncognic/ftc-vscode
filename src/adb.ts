import { execFile } from 'child_process';

export const ROBOT_PACKAGE = 'com.qualcomm.ftcrobotcontroller';
const ROBOT_ACTIVITY = 'org.firstinspires.ftc.robotcontroller.internal.PermissionValidatorWrapper';

export function runAdb(adb: string, args: string[], timeout = 15000): Promise<string> {
    return new Promise((resolve, reject) => {
        execFile(adb, args, { timeout }, (err, stdout, stderr) => {
            if (err) {
                reject(new Error(stderr.trim() || err.message));
            } else {
                resolve(stdout);
            }
        });
    });
}

// serials of devices that are connected and authorized
export async function connectedDevices(adb: string): Promise<string[]> {
    const out = await runAdb(adb, ['devices']);
    return out
        .split(/\r?\n/)
        .slice(1)
        .map((l) => l.trim().split(/\s+/))
        .filter((parts) => parts[1] === 'device')
        .map((parts) => parts[0]);
}

// adb connect prints failures on stdout and still exits 0, and takes ~20s to give up
// when the robot isn't there, so stop after 8s. success text is always english
export async function connectWifi(adb: string, address: string): Promise<boolean> {
    try {
        const out = await runAdb(adb, ['connect', address], 8000);
        return /connected to/.test(out) && !/cannot|failed|unable/i.test(out);
    } catch {
        return false;
    }
}

export async function restartRobotApp(adb: string, serial: string): Promise<void> {
    await runAdb(adb, ['-s', serial, 'shell', 'am', 'force-stop', ROBOT_PACKAGE]);
    await runAdb(adb, ['-s', serial, 'shell', 'am', 'start', '-n', `${ROBOT_PACKAGE}/${ROBOT_ACTIVITY}`]);
}
