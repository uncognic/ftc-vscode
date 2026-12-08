import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// sdk.dir in local.properties is escaped like C\:\\Users\\..., undo that
function sdkFromLocalProperties(root: string): string | undefined {
    const file = path.join(root, 'local.properties');
    if (!fs.existsSync(file)) {
        return undefined;
    }
    const line = fs.readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.trim().startsWith('sdk.dir'));
    return line?.split('=').slice(1).join('=').trim().replace(/\\(.)/g, '$1');
}

function defaultSdkLocations(): string[] {
    const home = os.homedir();
    switch (process.platform) {
        case 'win32':
            return [path.join(process.env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local'), 'Android', 'Sdk')];
        case 'darwin':
            return [path.join(home, 'Library', 'Android', 'sdk')];
        default:
            return [path.join(home, 'Android', 'Sdk')];
    }
}

// local.properties first since that's what gradle uses, then env vars, then where android studio puts it
export function findAndroidSdk(root: string): string | undefined {
    const candidates = [sdkFromLocalProperties(root), process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, ...defaultSdkLocations()];
    return candidates.find((sdk): sdk is string => !!sdk && fs.existsSync(path.join(sdk, 'platform-tools')));
}

export function adbPath(sdk: string): string {
    return path.join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
}
