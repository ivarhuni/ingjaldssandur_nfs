# Need For Speed: Ingjaldssandur on desktop

Use the [installation guide](install.md) for the Mac disk image, Windows installer or standalone Chrome file. If you have the source code, [build and run the game](#build-and-verify).

## ZIP archives

If you received a ZIP instead, extract the whole folder before launching the game. Keep the Windows executable next to its resources and DLLs.

| Platform | Archive under `release/` | Launch inside the extracted folder |
| --- | --- | --- |
| Apple Silicon Mac | `need-for-sandur-darwin-arm64.zip` | `need-for-sandur.app` |
| Windows x64 | `need-for-sandur-win32-x64.zip` | `need-for-sandur.exe` |

The game opens in Icelandic on first launch. Choose **English** beside the sound button on the title screen. Choose **Íslenska** there to switch back. The game reloads and remembers your choice in the current profile.

Press **F11** or **Alt + Enter** to switch between windowed and fullscreen play. On a Mac, Alt is the Option key.

The desktop apps and the standalone `need-for-sandur.html` both work offline and keep separate saves. The standalone file opens in a browser and uses the keyboard and devices the browser exposes. The desktop apps add local network rooms and native SDL input for Joy-Cons, wheels and pedals. For two people sharing one computer, either edition offers **Pass & play** (**Skiptast á**).

These are local builds. The Mac bundle has an ad hoc signature and no Apple notarization. The Windows executable is unsigned. A downloaded copy may trigger operating system warnings.

## Race together on the same network

Use the same desktop game version on each computer. Connect two to eight computers to the same trusted Wi-Fi or Ethernet network. One driver hosts and races on that computer. No separate server, account or internet connection is needed.

1. Everyone opens **More modes → Multiplayer** (**Fleiri leikir → Fjölspilun**). Choose a car and optionally enter a driver name.
2. The host selects the active Wi-Fi or Ethernet address if several appear, then chooses **Host game** (**Stofna leik**). Share the complete address and six-digit code displayed in the room. For example, `192.168.1.6:51230 / 607381` includes the port after the address. The address `127.0.0.1` works only on the host computer.
3. Guests select **Join a game** (**Taka þátt í leik**), paste or type the full invitation and press Enter. Check that the drivers appear in the list. Anyone returning to the same room in the same session can enter just the six digits after the prefilled address and port.
4. The host chooses **Karmageddon** for a 90-second battle at Flugvöllur with bots filling the field to six, or **Circuit** (**Hringkeppni**) for one lap on a chosen track. Each driver can change cars in the room. Circuit uses factory builds and each driver can switch corner assist on or off. The host starts when everyone is listed.
5. Opening the pause menu leaves the race running. After the results, the host chooses **Back to room** (**Aftur í herbergið**) to regroup, change events or let another driver join. Closing the host's room ends the session for everyone.

If a guest cannot join, check the current invitation, the host's selected address and local network access for the app. Some guest Wi-Fi networks isolate devices from one another. A round already in progress accepts new drivers once the host returns to the room.

## Controllers and Joy-Cons

Connect the controller to the computer, focus the game and press a button. Open **Settings → Controls & calibration → Controller** (**Stillingar → Stýringar og kvörðun → Fjarstýring**) to check the live response. See [Driving controls](controls.md) for DualSense, DualShock 4 and Switch Pro bindings.

**Joy-Con · Auto** combines a left and right Joy-Con for one driver. With a single Joy-Con, hold it sideways with SL and SR along the top. Steer with the stick, accelerate with SR and brake with SL. If the system exposes both halves and their rail buttons, use the Joy-Con selector to choose **Left** or **Right** for sideways play. Return to **Auto** to use both together.

## Wheels and pedals

Open **Settings → Controls & calibration → Wheel & pedals** (**Stillingar → Stýringar og kvörðun → Stýri og pedalar**). Start with the wheel centered and the pedals released. Choose **Steering**, turn fully right, then fully left and return to center. Assign each pedal separately by pressing fully and releasing. Check **Live input** before racing. A wheel and a separate USB pedal set can supply different controls.

The desktop build reads [SDL3 joystick axes](https://wiki.libsdl.org/SDL3/SDL_GetJoystickAxis) alongside Chromium's Gamepad API. This covers devices that lack a standard gamepad mapping. The driver still needs to expose the device to the operating system. If it is missing, check the driver's controller panel, reconnect it and focus the game window. It also drives controller vibration where SDL reports a motor. It does not drive wheel force feedback.

## Build and verify

Use Node 22.12 or newer and npm. Run `npm ci` and then `npm start` from the project directory on Mac or Windows. Initial setup needs internet access. If the optional SDL download fails, development play still works with the keyboard and browser gamepads. Desktop packaging requires SDL and checks both the [3.4.22 archive](https://github.com/libsdl-org/SDL/releases/tag/release-3.4.22) and the extracted library against pinned SHA-256 digests. The cache lives in `node_modules/.cache/sandur/`.

### Make installers

On macOS, install the packaging tools with `brew install makensis sevenzip uv`. On Windows, install NSIS 3 and 7-Zip. After `npm ci`, run both commands in order. The second command uses the app folders produced by the first.

```sh
npm run package:desktop
npm run package:installers
```

| Build computer | Files generated in `release/` |
| --- | --- |
| Mac | Both ZIPs, `need-for-sandur-mac.dmg` and `need-for-sandur-setup.exe` |
| Windows | Windows x64 ZIP and `need-for-sandur-setup.exe` |

For Windows-only output on a Mac, run `npm run package:windows` then `npm run package:installers -- --windows`. For the standalone Chrome file, run `npm run package:portable` independently.

The [desktop script](../scripts/package-desktop.mjs) tests the ZIPs. The [installer script](../scripts/package-installers.mjs) verifies the mounted Mac bundle, signature and Applications link. On Apple Silicon it also launches the mounted game with a disposable profile. For Windows, it extracts the installer, compares every game file and checks the x64 executable and privilege manifests. Installation, updates, removal and gameplay still need a Windows machine. Both scripts print SHA-256 digests.

### Commands, outputs and release checks

Each command below writes to `release/` and prints SHA-256 digests. Packaging assembles a clean app directory for each target, copies only the matching native modules and tests each ZIP.

| Job | Command | Output |
| --- | --- | --- |
| Mac app and Windows ZIP, on macOS | `npm run package:desktop` | `need-for-sandur-darwin-arm64.zip`, `need-for-sandur-win32-x64.zip` |
| Windows ZIP, on Windows or macOS | `npm run package:windows` | `need-for-sandur-win32-x64.zip` |
| Installers, after packaging | `npm run package:installers` | `need-for-sandur-setup.exe`, and `need-for-sandur-mac.dmg` on macOS |
| Offline HTML | `npm run package:portable` | `need-for-sandur.html` |
| Check and stage an upload | `npm run release:check` | `v<version>/` with versioned file names and `SHA256SUMS` |

The Windows setup installs for the current user in `%LOCALAPPDATA%\Programs\need-for-sandur` without administrator rights and adds a Start menu shortcut. Updates and removal keep saves in `%APPDATA%\Need For Sandur`. `release:check` needs a clean checkout. It reads the build record inside each file, the `app.asar` in a ZIP, setup or disk image and the meta tag in the HTML, and refuses any file not built from that exact commit without uncommitted changes. It stages independent copies, so rebuilding a file in `release/` later cannot change a staged file or its checksum. Reading a setup needs 7-Zip, and reading a disk image needs macOS.

### Test the Windows installer

On a clean Windows machine or account, `npm run check:windows-installer` builds the current version and a newer test version that drops one file. It installs, adds a player's file to the game folder, updates, uninstalls and reinstalls over that file with the same saved profile, opening the game each time and checking that the game's SDL host loads SDL3 and Koffi from the game folder and that the game process itself does not load SDL3. It then runs the ZIP from a folder with spaces and Icelandic letters.

The check installs into the current account, so run it on a disposable runner or account. It stops without changes if the account already has the game, its folder, shortcut, Apps entry, a saved profile or a running copy, and checks again right before the first install. Before the reinstall it accepts only the player's file and the hidden `InstallLocation` record that the uninstall leaves. Cleanup runs only an uninstaller that this run installed, never deletes folders recursively, keeps the player's file and lists anything it left. A failed install or uninstall reports the exit code and the locked files with the processes holding them.

### Versions

`package.json` holds the version. Each build records it in `dist/build.json` and a `<meta name="sandur-build">` tag, for example `0.1.0+448003b`. The record also has the commit, build time and whether the checkout had uncommitted changes, marked `.dirty`. The About panel shows the version and commit. The Windows file properties show the version. To release, run `npm run release:version -- patch` (or `minor`, `major`) on a clean checkout. It commits `Release v0.1.1` and tags `v0.1.1`. Push both with `git push origin HEAD --follow-tags`.

### Local CI

This Mac is the only CI. GitHub Actions is switched off in the private and public repositories, and the tree keeps no `.github/` folder. `npm run ci` runs [the local CI script](../scripts/local-ci.zsh): the type check, the tests, the Game Studios test run and the race sweep, then the page checks in Playwright's `chrome-headless-shell` (smoke, every mission and race opened on all three qualities, every picture quality, cups, offline HTML, languages, drivers, story, arena, duel, warm-up, load focus, the menu flow and the settings flow). `npm run ci -- cpu` or `-- browser` runs one half, `--only languages,duel` named steps, and `--install` runs `npm ci` first. Each step logs to `.studio/ci/<short sha>/`. Every step runs even after a failure, and the command exits with 1 when any step failed. Run one browser pass at a time per machine, because several checks time frames. Packaging, installers and `npm run release:check` run on this Mac as above. The Windows installer check needs a disposable Windows machine or account.

### Focused checks

```sh
node scripts/package-desktop.mjs --prepare
npx tsx --test test/desktop.test.ts test/desktop-packaging.test.ts test/joycon.test.ts test/lan.test.ts test/network-circuit.test.ts
```

The tests check the local asset boundary, Joy-Con layouts, a virtual SDL wheel and separate pedals, an eight-driver loopback room and circuit results. Without a prepared SDL library the native test reports a skip. Virtual devices and loopback tests leave physical hardware and cross-computer network compatibility to verify on the target setup.

## Runtime boundary

Electron serves regular files indexed under `dist/` through the private `sandur://game` origin. A content security policy limits resources, the session blocks external web requests, and the main window rejects navigation and popups. The page runs in a sandbox with context isolation and no Node integration.

The preload exposes cached input snapshots through `window.sandur.getJoysticks()`, avoiding synchronous IPC on the render thread. Raw joystick snapshots contain a device name, a session index starting at 100, axes from −1 to 1 and button values of 0 or 1. Each directional hat adds four buttons in up, right, down, left order. SDL runs in a separate process, `desktop/pad-host.cjs`, started from the game executable in Node mode. The main process never loads SDL. On Windows it loads Koffi only for the accessibility-shortcut guard. The host polls only while the game window has focus: every 8 ms with a device present, otherwise every 250 ms. It sends a snapshot whenever one changes. The bridge clears input on focus loss and closes native handles on disconnection or exit. If the host crashes, exits or stops answering for 5 s, the game clears native input at once and keeps the keyboard and browser gamepads. A new host has 30 s to start, and a pause of the whole game, such as sleep, does not count as silence. The host restarts after 0.5, 2 and 8 s, and stays off for the session after a fourth failure in a row. A host that ran for a minute resets that count. The game asks for vibration through `window.sandur.rumble(index, effect)`. The main process accepts requests only from the game document while its window has focus. It limits strengths to 0–1 and durations to 5 s. Losing focus stops the motors at once. Keyboard and browser gamepads also remain available if SDL cannot start. [The native input record](../production/native-input.md) explains why SDL stays out of the main process.

The separate `window.sandurLan` bridge lets the game list local addresses, send room commands and receive events. Hosting opens a temporary TCP listener on one selected private IPv4 address and an operating-system-assigned port. Guests send their own controls. The host runs the simulation and distributes the results. The six-digit code controls admission. Traffic is unencrypted, so use a trusted network. Closing the room or quitting the host app stops the listener.
