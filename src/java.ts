import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

// gradle 9 needs java 17+, android studio always ships a new enough one so try it first
function androidStudioJdks(): string[] {
    const home = os.homedir();
    switch (process.platform) {
        case 'win32':
            return [
                path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Android', 'Android Studio', 'jbr'),
                path.join(process.env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local'), 'Programs', 'Android Studio', 'jbr'),
            ];
        case 'darwin':
            return [
                '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
                path.join(home, 'Applications', 'Android Studio.app', 'Contents', 'jbr', 'Contents', 'Home'),
            ];
        default:
            return [
                '/opt/android-studio/jbr',
                path.join(home, 'android-studio', 'jbr'),
                '/snap/android-studio/current/jbr',
            ];
    }
}

function hasJava(jdk: string): boolean {
    const exe = process.platform === 'win32' ? 'java.exe' : 'java';
    return fs.existsSync(path.join(jdk, 'bin', exe));
}

// setting first, then android studio, then JAVA_HOME
export function findJavaHome(): string | undefined {
    const setting = vscode.workspace.getConfiguration('ftc').get<string>('javaHome');
    const candidates = [setting, ...androidStudioJdks(), process.env.JAVA_HOME];
    return candidates.find((jdk): jdk is string => !!jdk && hasJava(jdk));
}
