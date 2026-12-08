import * as vscode from 'vscode';
import { adbPath, findAndroidSdk } from './sdk';
import { connectWifi, connectedDevices, restartRobotApp } from './adb';
import { runGradle } from './gradle';
import { findJavaHome } from './java';

function requireJava(): string {
    const javaHome = findJavaHome();
    if (!javaHome) {
        throw new Error('No JDK 17+ found. Install Android Studio or set "ftc.javaHome".');
    }
    return javaHome;
}

export function requireAdb(root: string): string {
    const sdk = findAndroidSdk(root);
    if (!sdk) {
        throw new Error('No Android SDK found. Install Android Studio, or set ANDROID_HOME.');
    }
    return adbPath(sdk);
}

export async function build(root: string, output: vscode.OutputChannel): Promise<void> {
    await runGradle(root, [':TeamCode:assembleDebug', '--console=plain'], requireJava(), output);
}

// usb first, then the robot's wifi. returns the serial to install on
export async function findRobot(adb: string, output: { appendLine(s: string): void }): Promise<string> {
    let devices = await connectedDevices(adb);
    if (devices.length === 0) {
        const address = vscode.workspace.getConfiguration('ftc').get<string>('robotAddress') || '192.168.43.1:5555';
        output.appendLine(`no usb device, trying wifi at ${address}`);
        if (await connectWifi(adb, address)) {
            devices = await connectedDevices(adb);
        }
    }
    if (devices.length === 0) {
        throw new Error("No robot found. Plug in USB, or connect this computer to the robot's Wi-Fi.");
    }
    if (devices.length === 1) {
        return devices[0];
    }
    const picked = await vscode.window.showQuickPick(devices, { placeHolder: 'Several devices connected, deploy to which one?' });
    if (!picked) {
        throw new Error('Deploy cancelled.');
    }
    return picked;
}

export async function deploy(root: string, output: vscode.OutputChannel): Promise<void> {
    const javaHome = requireJava();
    const adb = requireAdb(root);

    const serial = await findRobot(adb, output);
    output.appendLine(`deploying to ${serial}`);

    // ANDROID_SERIAL makes gradle install only on that device
    await runGradle(root, [':TeamCode:installDebug', '--console=plain'], javaHome, output, { ANDROID_SERIAL: serial });

    output.appendLine('restarting robot controller app');
    await restartRobotApp(adb, serial);
}
