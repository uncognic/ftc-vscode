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

## Requirements

- An FTC SDK project (has `TeamCode` and `FtcRobotController` folders)
- [Extension Pack for Java](https://marketplace.visualstudio.com/items?itemName=vscjava.vscode-java-pack)
- A JDK 17 or newer. Android Studio's bundled one is found automatically, or set
  `ftc.javaHome`.

Run the setup again after adding a library to `build.dependencies.gradle`.
