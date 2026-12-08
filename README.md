# FTC Tools for VS Code

Write FIRST Tech Challenge robot code in VS Code instead of Android Studio.

The Java extension for VS Code can't read Android Gradle projects, so in a normal
FTC SDK project it only does syntax highlighting: no errors, no imports, no
autocomplete. This extension fixes that.

## Features

- **FTC: Set Up Project for VS Code**: generates a classpath with the FTC SDK and
  all your libraries (Pedro Pathing, Road Runner, etc.), so imports, errors,
  autocomplete and go-to-definition work. Offered automatically when you open an
  FTC project.
- **FTC: Build Robot Code** (`Build` in the status bar): builds TeamCode.
- **FTC: Deploy Robot Code** (`Deploy` in the status bar, or `Shift+F5`): builds,
  installs on the robot and restarts the Robot Controller app. Uses USB if a
  device is plugged in, otherwise connects over the robot's Wi-Fi
  (`ftc.robotAddress`, default `192.168.43.1:5555`). Asks which device if
  several are connected.
- **Build errors in the Problems panel**: when Build or Deploy fails to
  compile, each error is underlined in your file and listed in the Problems
  panel, so you don't have to dig through Gradle's output. Squiggles clear as
  soon as you edit the file.
- **FTC: Show Robot Log** (`Log` in the status bar): streams the Robot Controller
  app's log into a terminal, like RioLog in FRC. Only the app's own lines are
  shown, errors in red and warnings in yellow. Stack trace lines like
  `ShooterTest.java:42` are clickable and open your file at that line. Keeps
  following the app after a deploy restarts it, and reconnects if the robot
  drops. `Ctrl+C` stops it.

The Android SDK is found from `local.properties`, `ANDROID_HOME` or Android
Studio's default location, so fresh clones without `local.properties` work too.

## Requirements

- An FTC SDK project (has `TeamCode` and `FtcRobotController` folders)
- [Extension Pack for Java](https://marketplace.visualstudio.com/items?itemName=vscjava.vscode-java-pack)
- A JDK 17 or newer. Android Studio's bundled one is found automatically, or set
  `ftc.javaHome`.

Run the setup again after adding a library to `build.dependencies.gradle`.

## Installing

Download `ftc-vscode-<version>.vsix`, then in VS Code: Extensions view, `...`
menu, **Install from VSIX...**. Or from a terminal:

```
code --install-extension ftc-vscode-0.1.0.vsix
```

## Building the extension

```
npm install
npm run package
```

This makes `ftc-vscode-<version>.vsix`. To try changes without installing, open
this folder in VS Code and press `Ctrl+F5`.
