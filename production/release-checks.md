# Local release checks · 12 December 2026

For the current packages, see [the latest builds and performance measurements](packages.md). The following results refer to the build at c14ca32. No files or accounts were published. Original runtime assets are bundled, so a network connection is unnecessary after installation.

## Design review

The two extra-high Codex 6.3 reviews covered art direction and the race experience. The high-effort Codex review covered input, menu navigation and window sizes. Findings led to a revised poster crop, revised garage composition and camera, clearer tractor visibility, speed-aware turns, gravel spray, retry focus, controller-aware labels and menu assignments. Fable 5.2 at high effort reviewed the art brief and recommended the measured skyline and the map legend. Opus 5.5 at high effort reviewed the race, controls and packaging. The team resolved the clutch shortcut, automatic downshift delay and rebinding conflicts. The Koffi licence is copied separately and both packages completed.

## What passed

- The TypeScript check and Vite build passed. The Game Studios web runner passed the standard suite of 119 checks. With `SANDUR_RACE_SWEEP=1`, all 130 checks passed, with no skips. The full sweep includes 3,168 simulated races. Each of the 132 car and circuit pairs can win on Rookie and Pro with at least one setup. None of the 2,376 runs without steering won.
- The ghost sweep checked all 132 combinations, including sampled position and timing gaps. Replays use the original 120 Hz simulation times. The display interpolator has tests at 60, 90, 120, 144, 165 and 240 Hz.
- Chrome drove two Brekka laps through the public UI, including a held input on launch, a pause, a camera change, changing transmission, taking a JPEG, the finish and retry. The single-file game completed both drivers' laps offline. It displayed a 1.588 s winning margin, retained the first time on the second driver's restart and returned to an ordinary three-rival race after the rematch. These automated driving tests accelerated the display clock and are separate from the performance measurements.
- The Apple Silicon app loaded the offline protocol, garage and controller bridge. It drove the 135 Redline on Flugvöllur, entered photo mode, changed graphics settings, resumed and returned to the menu. The app passed strict, deep ad hoc code-signature verification.
- Both archives passed integrity checks. The Windows GUI executable, SDL3 library and native Koffi add-on were checked as x86-64 PE files. A native launch attempt on this Apple Silicon host reported `[Errno 8] Exec format error`. There is no Windows runtime in the tested path. Windows play remains unverified.
- Input mapping tests exercised keyboard and simulated pads. The actual SDL bridge handled a virtual wheel, separate pedals, buttons, hats, hotplug and disconnect. A scan of the packaged library returned `Physical SDL joysticks []`. The user's controllers and wheel rig still need hands-on testing. Force feedback and a gated H-pattern shifter are outside this build. Sequential gears and clutch input are implemented.

## Rendering changes

The animated scene now warms boost and tyre effects before launch. Retries reuse the course, lighting and car models. The HUD reuses timer nodes and avoids rewriting stationary markers. A 5,000-update isolated comparison reduced HUD DOM mutations from 52,983 to 44,494. The render output matched across 11,286 sampled displays.

Roadside steel, stone and vegetation instances are grouped spatially so the chase camera and the moving shadow map skip distant areas independently. Across 2,112 sampled camera positions and skies the grass and rock workload fell 58% by submitted vertex count, with matching transforms and colours. This is a measurement of that part of the scene, separate from whole-game frame rate.

## Local build hashes

```
4de2d253196166811fd66bf1d594c5362933f6e47d01759f03961245249673e7  release/need-for-sandur-darwin-arm64.zip
0d3eecdefd964d0df941e1310c3f032cb5c26872162f06212e9557872bddd9b6  release/need-for-sandur-win32-x64.zip
feb5cfe18dbf711fcbb92f924e0ff03740186aad8bbf3d6e634114b3a8e9e97b  release/need-for-sandur.html
```

## Packaged Mac benchmark

The 24-second run of each course used the final Apple Silicon app with Auto quality, a 2160 × 1218 WebGL drawing buffer, ANGLE Metal on the M5 Max and a clean temporary profile. The benchmark holds W and Shift through the launch and early bends. Use `SECONDS_PER_TRACK=24 npm run benchmark -- release-sample` to repeat. It runs in a hidden window with throttling disabled. `--visible` and `--full` are available for foreground runs.

| Track | Light | Vehicle | Click to HUD | Average FPS | 99th percentile | Longest frame | Retry |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Brekka | Aurora | CX-30 | 729 ms | 120.0 | 10.3 ms | 10.4 ms | 28 ms |
| Flugvöllur | Sunset | 135 Redline | 756 ms | 120.0 | 10.3 ms | 10.4 ms | 28 ms |
| Sæból | Daylight | 240 Estate | 698 ms | 120.0 | 10.3 ms | 10.4 ms | 27 ms |

There were 8,642 requestAnimationFrame intervals with zero over 20 ms and no reported page errors. This measures engine frame cadence. It does not measure physical presentation, input latency, thermal behaviour over prolonged play, or performance on another machine. An earlier foreground fullscreen Brekka pass averaged 119.9 over 14 seconds. One early launch took roughly 21 seconds measured from the test runner. That delay did not recur in the final samples. Its cause is unconfirmed.

## Windows build pipeline · 12 December 2026

The packaging commands, version stamps and [local CI](../docs/desktop.md#local-ci) are described in [the desktop guide](../docs/desktop.md#build-and-verify). Every release is built on the maintainer's Mac, and `npm run release:check` stages the versioned names and `SHA256SUMS`. GitHub CI was removed on 17 December 2026 on the owner's ruling. The 12 December notes below describe the GitHub runners that existed then.

On Windows 11 Pro 10.0.26300 with Node 22.16.0, on top of `codex/sandur-installers` at 448003b:

- `npm ci` and `npm run check` passed. `npm test` passed 581 of 583 tests and skipped the NSIS compile because NSIS is not installed. `test/lan-input.test.ts`, which came from `main` in bc8d4e0, failed to load on Node 22.16: its `registerHooks` load hook received a null source.
- `npm run package:windows` took 37 s including the SDL download. It produced 96 files, 356 MB unpacked, and a 143 MB ZIP that bsdtar and .NET both read. The references left out the screenshots. The executable carries version 0.1.0 and the icon. `npm run package:installers` stopped at `spawnSync makensis ENOENT`.
- With LF checkouts from `.gitattributes`, `npm run studio:test` passed from Git Bash at 84295f5.
- Not run on this machine: the installer, launching the game, updates, uninstall, reinstall and the ZIP from a folder with Icelandic letters. `windows-installer.yml` covers them on a clean runner. A standard user without administrator rights, SmartScreen on a downloaded copy and `npm start` from PowerShell remain untested.

### First CI installer run · 12 December 2026

Run 49036462208 at 5de3b1c built 0.1.0 and the 0.1.1 test build, installed 0.1.0 silently and reached the title menu. The log labels were correct. The last lines before `== Install 0.1.0` came from building the 0.1.1 test setup, which the check had not used yet. Two steps failed.

- **Native input timed out. Cause proven from the code.** The check listed the modules of `app.process().pid`. On Windows, Playwright 1.66 starts Electron with `shell: true`, so that PID belongs to `cmd.exe`, which never loads SDL3 or Koffi. The check now reads the main process PID and `process.resourcesPath` through `app.evaluate` and compares canonical paths. The game itself was not shown to be at fault. On a timeout the check prints the loaded `sdl`/`koffi` modules, the window's loading state, whether `startInput()` attached its focus listeners, `document.readyState`, unfinished resources and the game processes.
- **The cleanup uninstall timed out. Cause not yet known.** `uninstall.exe` hands over to a copy in `%TEMP%` and exits with 0, so the check could only wait for the file to disappear. It was still there after 120 s, yet the folder could be deleted afterwards, so nothing held it by then. Candidates are a file held briefly after the game closed, which would make `windows.nsi` stop with exit code 2, or an uninstaller that never started. The check now runs that copy itself with `_?=` to read the exit code. Before each uninstall it waits until no game process remains and every game file can be opened for writing. On failure it names locked files and their holders through the Restart Manager. The next CI run should settle it.

With `main` merged at ba6ecbb and these fixes, on Windows 11 Pro 10.0.26300 with Node 22.16.0, `npm run check` passed. `npm test` passed 804 of 807 and skipped the NSIS compile and the native SDL test. The installer check and the game were not run on this machine. `test/lan-input.test.ts` still fails to load on Node 22.16 with `ERR_INVALID_RETURN_PROPERTY_VALUE`, as on `main`.
