# Windows x64 playtest · 12 December 2026

First Windows run of the Valley build ([#5](https://github.com/ivarhuni/nfs_ingjaldssandur/issues/5), [#6](https://github.com/ivarhuni/nfs_ingjaldssandur/issues/6)). Baseline commit `84295f5` (`codex/valley-game`). Every number below comes from a packaged `need-for-sandur.exe` on this one desktop. Other hardware, physical controllers, installers and a clean standard-user account are **untested** unless stated otherwise.

## Machine

| | |
| --- | --- |
| OS | Windows 11 Pro 10.0.26300, custom power plan |
| CPU / RAM | AMD Ryzen 5 5600X (6C/12T), 16 GB |
| GPU | NVIDIA GeForce RTX 2080 Ti, driver 32.0.16.1088 (WDDM date 22 Jul 2026) |
| WebGL | `ANGLE (NVIDIA … Direct3D11 vs_5_0 ps_5_0, D3D11)`. The Virtual Desktop display adapter is present but not used |
| Display | AOC 24G2W1G8, normally 1440 × 1080 at 240 Hz, 100 % scaling. Timing runs switched it to 1920 × 1080 at 240 Hz. 2560 × 1440 is not offered (no DSR), so **1440p is unmeasured** |
| Toolchain | Node 22.16.0, npm 10.9.2, Electron 41.10.7 |

## Developer checkout

- `npm ci`, `npm run check` and `npm test` pass: 565 tests, plus 4 new motion tests on the high-refresh branch. The SDL native test skips until `--prepare` has run.
- `node scripts/package-desktop.mjs --prepare` **fails from Git Bash**. GNU tar comes first on PATH there, reads `D:\…` as a remote host and cannot read ZIPs. Fixed on the build-pipeline branch by calling `%SystemRoot%\System32\tar.exe`. SDL 3.4.22 then verifies against the pinned hashes. `npm start` fails the same way under Git Bash until then.
- The two-platform packager refuses to run off macOS. A local win32-only `@electron/packager` run (same staging as `build()`) produced a working app with `SDL3.dll` and the Koffi addon in `resources/`. Native Windows packaging and an installer are on the build-pipeline branch.
- `scripts/benchmark.mjs`, `benchmark-events.mjs` and `benchmark-tour.mjs` hide the window (`SANDUR_BACKGROUND_TEST=1`). Windows runs a never-shown window's animation frames at **1 Hz**, so those scripts measured 1 FPS here. On win32 they now keep the window visible.

## How to measure

```sh
node scripts/benchmark-windows.mjs <label> --launches=3 --gpu   # packaged exe, fullscreen, all seven routes
node scripts/benchmark-windows.mjs <label> --warm               # reuse one profile: warm shader cache
node scripts/benchmark-windows.mjs <label> --gpu-raster         # A/B: keep Chromium's GPU raster (SANDUR_GPU_RASTER=1)
node scripts/benchmark-windows.mjs <label> --chromium=--use-angle=gl
```

Routes: Brekka by day (CX-30, retries ×5), rainy Brekka with assist ("rainy Grip"), the Road 624 descent, rainy Drift (Series III), winter Free Roam at sunset, Arena under aurora and the garage. Each route records the time from the click that starts it to its first driving frame, then 2 s of lead-in and 12 s of display intervals, time spent in animation-frame callbacks (CPU) and, with `--gpu`, `nvidia-smi` load. Brekka also records memory before and after five retries. The window must stay focused because the game pauses on blur. Results go to `.studio/<label>.json`.

- Fullscreen runs at the display's current mode, so set the resolution in Windows first. `--size` works only with `--windowed`. Each launch records the measured `pixels` (game window) and `display` (display mode) in device pixels, plus the effective Chromium `raster` status.
- Passing `--enable-gpu-rasterization` through `--chromium` does not undo the default, because Chromium's disable switch wins. Use `--gpu-raster` instead.
- A failed launch or route still writes the report with the completed routes and the error. It also closes the game, stops `nvidia-smi` and removes the scratch profile. The script exits nonzero after any failure or recorded error.

## Baseline · 1920 × 1080 · 240 Hz · Auto · three cold launches

Cold launch to an interactive menu: 1646, 1606 and 1611 ms. Each launch starts with a fresh profile, so the shader cache is cold. This baseline predates the GPU raster default in finding 1.

Two limits of the earlier script apply to this table and to the warm-profile figures:

- **Resolution.** The resolution comes from the display mode, which was set by hand. Those reports stored the default `--size` as `width`/`height` even in fullscreen. Only their `viewport` and `sizes` fields were measured.
- **Click timing.** The clock started before Playwright's first menu click. It therefore includes driver round-trips and menu screens: one click for the races and the garage, two for Road 624, and three for Drift, Free Roam and Arena. The script now starts at the click that loads the route. Rerun before comparing against new figures.

| Route | Click → first frame (ms) | FPS | p50 | p95 | p99 | Max (ms) | >20 ms | >33 ms | JS/frame p50 / p95 (ms) | GPU load |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Brekka, day | 2645 / 2445 / 2485 | 237.8 | 4.2 | 4.3 | 4.3 | **37.5** | 6 | 2 | 1.7 / 2.3 | 38 % |
| Brekka, rain | 2215 / 2034 / 2048 | 235.3 | 4.2 | 4.3 | 8.3 | 29.2 | 2 | 0 | 1.9 / 3.3 | 38 % |
| Road 624 | 1850 / 1850 / 2015 | 239.1 | 4.2 | 4.3 | 4.3 | 12.6 | 0 | 0 | 1.2 / 1.6 | 30 % |
| Drift, rain | 3139 / 3023 / 3022 | 240.0 | 4.2 | 4.3 | 4.3 | 4.3 | 0 | 0 | 1.0 / 1.2 | 23 % |
| Free Roam, winter | **3989 / 3594 / 3545** | 239.9 | 4.2 | 4.2 | 4.3 | 8.2 | 0 | 0 | 1.3 / 1.5 | 25 % |
| Arena | 1901 / 1799 / 1755 | 239.1 | 4.2 | 4.3 | 4.3 | 16.6 | 0 | 0 | 1.6 / 2.2 | 34 % |
| Garage | 1422 / 1409 / 1431 | 239.9 | 4.2 | 4.2 | 4.3 | 8.3 | 0 | 0 | 0.3 / 0.4 | 16 % |

- Retry: 12–18 ms.
- Working set before → after five retries: 882 → 848, 895 → 913 and 905 → 859 MB. Private bytes 1043 → 913 MB. JS heap 73–80 MB. Memory does not grow.
- The game holds the display rate on this machine, so steady-state FPS is not the issue. The GPU stays near its 1350 MHz base clock.

**Warm profile** (same profile, third launch): first frame 1445 (Brekka), 1110 (rain), 1221 (Drift), 1494 (Free Roam), 1529 (Arena) and 362 ms (garage). That makes **1–2 s of every cold load ANGLE's HLSL compilation**. The Apple M5 Max loads in 0.47–0.86 s.

## Findings

1. **HUD raster stall (workaround on by default in `desktop/main.cjs`, one measurement).** Every Brekka race stalled 33–37 ms and 12–21 ms at the same moments, cold or warm. A Chromium trace shows a **58.8 ms GPU-thread task from `RendererRasterWorker`**. That is Skia rasterising the HTML HUD on the same ANGLE/D3D11 thread as WebGL. During it, ANGLE compiled Skia's draw-time vertex and pixel variants one at a time (~15 ms each, `GetVertexExecutableTask` → `D3DCompile`). The program cache does not keep those variants, so warm profiles stalled too. With `--disable-gpu-rasterization`, the HUD is rasterised on CPU worker threads. **Brekka then had no frame over 8.4 ms and 0 over 20 ms**, at 238.9 FPS, and the menu appeared in 1382 ms. WebGL stays on the GPU. **Evidence so far is one cold Brekka run on this desktop (Ryzen 5600X, RTX 2080 Ti).** The switch moves every HUD redraw (speed text, dial) to CPU raster plus a texture upload. That cost has not been measured on the other routes, at 1440 × 1080, on laptops or on low-core CPUs. Drift and Free Roam have the heaviest HUD and loads. To compare, run the same routes with and without `--gpu-raster`. Players can set `SANDUR_GPU_RASTER=1` to restore Chromium's default.
2. **Cold shader compilation dominates loading.** One cold Brekka load issued 228 `D3DCompile` calls totalling 13.2 s of compiler time, spread across worker threads. The slowest are three.js standard-material pixel shaders of 36–53 KB HLSL, with unrolled light loops and PCF shadows inlined per light, at 300–590 ms each. One custom stone/terrain material took **1090 ms**. Free Roam and Drift pay the most. Reducing program variants or compiling them while the player is in the menu would help every Windows player on first launch and after each update. This belongs to the renderer owners (#6).
3. **Draw-time WebGL variant at race start.** A 12.6 ms `D3DCompile` ran on the GPU main thread a few seconds into the race. The race's prime frame (`src/stage.ts`, `lineUp`) is frustum-culled; field modes uncull for theirs. Anything not visible from the grid gets its first draw mid-lap. Noted for the renderer owners.
4. **Above 120 Hz, render-side rates alternated (fixed on the high-refresh branch).** `Motion.view` interpolated position but copied speed and the race clock from the last 120 Hz tick. At 144–240 Hz, skid-mark braking and launch intensity, the chase camera's pitch, the rain streak's measured velocity and the ghost's pose saw zero change on one frame and twice the change on the next. Speed, side speed and the clock are now interpolated with position. The simulation is untouched.
5. **ANGLE backends.** Cold-load and FPS results at 1080p, one launch each:
   - D3D11 (default): 2.4 s at Brekka, 3.6 s in Free Roam, about 238 FPS.
   - GL: 4.1 s and 4.5 s, about 238 FPS, and none of the D3D11 stalls.
   - Vulkan: **92–127 FPS**.
   - D3D11on12: 5.1 s and 4.7 s, with a 54 ms stall.

   Keep D3D11.
6. **GPU selection (unverified).** `force_high_performance_gpu` is now set on Windows. It is **intended** to make hybrid laptops use the discrete GPU. Nobody has checked whether Chromium honours the switch on Windows, and no hybrid laptop has run it. On this single-GPU desktop it has no visible effect. On a hybrid laptop, each launch's `renderer` field names the adapter that ANGLE chose.

## Windows switches and flags

Added for [#31](https://github.com/ivarhuni/nfs_ingjaldssandur/issues/31). Logic lives in `desktop/*.cjs` modules with unit tests under fakes; `desktop/main.cjs` only wires them. **None of this has been exercised in the packaged game or on hardware yet.** The checks below are pending a timing session on this machine. Unless marked otherwise, each behaviour runs only when `process.platform === 'win32'`, so macOS is unchanged.

| Behaviour | Module | How to switch it |
| --- | --- | --- |
| Sticky, Filter and Toggle Keys shortcuts are off while the game has focus | `accessibility-keys.cjs` | Always on. A feature the player turned on is never touched |
| Reload to the menu after a lost renderer, with a short notice on the menu. A lost GPU process is left to the game's own WebGL recovery (#34), which returns to the menu once. Three losses of either kind in two minutes show one message and quit; that message names the graphics driver even when the losses were renderer crashes. WebGL is not domain-blocked after GPU resets (Windows only) | `recovery.cjs` | Always on, **both platforms** |
| One game per profile; a second launch focuses the first | `instance.cjs` | Always on. Each `--user-data-dir` has its own lock |
| First window fits the primary work area (1440 × 900 at most, 900 × 560 at least) | `window-size.cjs` | Always on |
| Display stays awake while native pads move in the focused game, for up to 10 idle minutes | `display-awake.cjs` | Always on |
| Native pads are resent after a reload | `native-input.cjs` | Always on, **both platforms** |
| SDL opens after the first paint (3 s cap) | `native-input.cjs` | Always on. Marks in `globalThis.sandurStartup` |
| Software HUD raster (`disable-gpu-rasterization`) | `switches.cjs` | Default. `SANDUR_GPU_RASTER=1` or `--sandur-gpu-raster` keeps Chromium's GPU raster |
| V8 code cache for `sandur:` | `scheme.cjs` | **Off** by default. `SANDUR_CODE_CACHE=1` or `--sandur-code-cache` |

**Adding a flag to a shortcut.** In the shortcut's Properties, append it to Target after the closing quote, for example `"%LOCALAPPDATA%\Programs\need-for-sandur\need-for-sandur.exe" --sandur-gpu-raster`. For the environment variable, run `set SANDUR_GPU_RASTER=1` in a Command Prompt and start the game from there. The benchmark passes the flags with `--chromium=--sandur-gpu-raster` or `--chromium=--sandur-code-cache`.

**Packaged checks (pending).** Ending a process: `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match '--type=gpu-process' -and $_.ExecutablePath -like "$env:LOCALAPPDATA\Programs\need-for-sandur\*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`. Use `--type=renderer` for the renderer.

- **Shortcuts.** With Sticky Keys off and its shortcut on (the Windows default), five Left Shift taps in a race raise no dialog, and an 8 s Right Shift hold raises no Filter Keys prompt. After Alt+Tab, five taps raise the dialog again (answer No). After quitting, Settings > Accessibility > Keyboard is unchanged. With Sticky Keys on, the game leaves it on. Writes use `fWinIni = 0`, so nothing is saved to the user profile. **Limits:** if the game is killed while focused, the shortcuts stay off until sign-out; while the game has focus, a player cannot turn Sticky Keys on with the shortcut.
- **Recovery.** End the GPU process during a Brekka race: the game shows "Graphics interrupted" ("Myndin datt út"), then exactly one load lands on the menu, and a new race has correct lighting. The main process does not reload for a GPU loss; the game's `webglcontextlost` and `webglcontextrestored` handlers (#34) own that path. End the renderer instead: the main process reloads to the menu once after 0.5 s. End the GPU process three times within two minutes: the message appears once and the game quits. Closing the window or Alt+F4 during a race causes no reload and no message. A LAN room closes cleanly on reload. The message text is Icelandic first, then English, and awaits native review. The benchmark's `--recovery` automates the single GPU loss (see the benchmark tools below); the renderer case and the three-loss message stay manual.
- **Recovery on macOS (16 December 2026).** A packaged Apple Silicon build of `t3/w1-fixes` merged with the SDL focus fix, on a disposable profile. During a Brekka race, `kill -9` of the renderer helper returned the window to the main menu 1.8 s later with the notice "Leikurinn var endurræstur eftir villu." and a new renderer process; no crash report. Not run on macOS: the three-loss message, GPU-process loss and LAN.
- **Single instance.** Start the installed game twice quickly: one window, and the second process exits within a second. Start it again while minimised: the window restores. `node scripts/benchmark-windows.mjs single --launches=2 --routes=garage --seconds=3` still runs. A hung first instance blocks new launches until it is ended in Task Manager.
- **Window size.** At 1366 × 768 at 100 % and 1920 × 1080 at 150 %, the first window's title bar and bottom edge sit inside the work area; the menu works at that size; F11 and Alt+Enter still toggle fullscreen; `--windowed --size=…` benchmark runs still set their size.
- **Display awake.** Set the screen to turn off after 1 minute and race for three minutes with a controller only: the display stays on. From an elevated prompt, `powercfg /requests` lists the game under DISPLAY while playing, and not after Alt+Tab or with no controller. A drifting axis above 0.1 keeps the display on while the game has focus.
- **Pads after a reload.** With a wheel and pedals or a Joy-Con connected, change the language: the device stays listed and responds without being touched. Repeat after a recovery reload.
- **SDL after paint.** Pads work in the menu within a second of the window appearing; `SANDUR_BACKGROUND_TEST=1` runs still start input after the 3 s cap. `sdlEnd − sdlStart` covers only starting the SDL host process, because SDL opens inside that process.
- **GPU raster flag.** `node scripts/benchmark-windows.mjs raster-flag --launches=1 --routes=brekka --chromium=--sandur-gpu-raster` reports `raster` as `enabled`; without the flag it does not. Then run the raster A/B in the review's ruling 4.
- **Code cache flag.** Run `--warm --launches=4 --routes=garage --seconds=3` three times with `--chromium=--sandur-code-cache` and three times without. With the flag, `cache.codeCacheBytes` is above 0 from launch 2, launch to menu on launches 3–4 is lower than without, and there are no console or page errors. Only then turn it on by default, with `SANDUR_CODE_CACHE=0` as the off switch.

**Benchmark tools** (`scripts/benchmark-windows.mjs`, helpers in `benchmark-cache.mjs` and `benchmark-capture.mjs`). Keep these runs apart from timing runs.

- Every launch records `raster`, `canvas2d`, `webgl2`, `driverVersion` and `startup`; after it quits, `cache` holds the GPUCache `entries` and `bytes` and the Code Cache `codeCacheBytes`. Check: `node scripts/benchmark-windows.mjs tools --warm --launches=2 --routes=garage --seconds=3` records `canvas2d`, `cache.entries` grows from launch 1 to launch 2, and there are no errors.
- `--cpu-throttle=<rate>` (at least 1) slows only the renderer main thread, not raster or GPU threads. Combine with `start /affinity 0F` for a raster A/B. Check: `--cpu-throttle=4 --routes=rain --seconds=6` shows a higher `cpuP50`.
- `--cpu-profile` writes `.studio/<label>-<route>-L<n>.cpuprofile` covering 5 s from each race route's start. Open it in the DevTools Performance panel.
- `--presentmon=<path>` runs a PresentMon 2.x that you installed yourself, filtered to the game's executable, and records displayed intervals (`MsBetweenDisplayChange`) p50, p95 and p99, the count over 1.5 refresh intervals and the most common `PresentMode`. It needs an elevated prompt or the Performance Log Users group. The script never downloads PresentMon.
- **Resolution logging** (for the adaptive resolution in #34; the game exposes no stage state, so this is measured from outside). Every route records `buffer.series`: the WebGL drawing-buffer size as `{ t, w, h }`, read after each animation-frame callback and added only when it changes, with `t` in ms from just before the click that starts the route. Brekka's series runs on through its five retries, and `buffer.retries` gives each Retry's size before the key and 0.5 s after the new race's first frame, with `kept`. `buffer.requested` holds the quality saved in the profile, the window's CSS size, `devicePixelRatio`, their product in pixels and `msaaCap` (`gl.MAX_SAMPLES`, the GPU's limit). Each launch records `menuHz`, the menu refresh before any throttling. **Not observable from outside:** the MSAA sample count the game uses, its adaptive ratio and its shutter state. The drawn buffer against the requested pixels is the outside view of the preset's budget times the ratio. Check: `node scripts/benchmark-windows.mjs buffer --routes=brekka --quality=low --seconds=6` prints a `buffer` line with at least one size and `size kept on n/5 retries`.
- **Slowdown** needs no extra mechanism. For a GPU-bound adaptation run, use WARP software raster in a small window: `--chromium=--use-angle=d3d11-warp --windowed --size=960x540 --quality=low`. Add `--cpu-throttle=4` for CPU-bound slowdowns. Repeat with `--quality=medium`; High stays fixed. Untested here so far.
- `--recovery` runs after the routes on the last launch, for the #34 request to check that a lost GPU gives a single usable return to the menu. **(a)** In a Brekka race it calls `WEBGL_lose_context.loseContext()`, waits for the recovery screen (`body[data-screen="recovery"]`), calls `restoreContext()` and expects exactly one main-frame load and then `home`. **(b)** Windows only: in another Brekka race it ends this game's GPU process and expects the recovery screen, then exactly one load to `home` within 15 s, then a new race that draws frames on a live context. The script finds the process with `Get-CimInstance Win32_Process` as the `--type=gpu-process` child of the same executable whose parent chain leads to the game's main PID. That PID comes from `app.evaluate(() => process.pid)`, because Playwright starts Electron through `cmd.exe`. `Stop-Process` runs only after a re-check of PID, parent and start time; no other process is touched. Screens are seen through a `MutationObserver`, so a recovery screen that lasts one frame still counts. The report's `launches[].recovery` holds each case's load count, `recoveryMs`, `homeMs`, timeline of screens and loads, `menuHz` after the return, the GPU PIDs before and after, and the next race's frames and buffer series. One verdict line is printed, and a failed verdict fails the run. Console errors during the deliberate losses are kept in `recovery.errors` and do not fail it. Check: `node scripts/benchmark-windows.mjs recovery --routes=garage --seconds=3 --recovery` prints `Recovery PASS`. Until this change the main process also reloaded after a GPU loss; (b) is meant to catch that as a second load (inferred from the code, not yet run).

## Pending on this machine

- Repeat the three-launch run on this build at 1080p and at the native 1440 × 1080: all routes, cold and warm, each with and without `--gpu-raster`. Drift and Free Roam come first. This A/B decides whether the raster default stays.
- Run `npm start` from PowerShell and the installer flow: install, launch, upgrade, uninstall with saves kept, a path with spaces and Icelandic characters. The build-pipeline branch automates the package and installer.
- Icelandic first launch, the language switch, finishing a race, pause and menu, rainy Drift, winter Free Roam, Arena and Road 624 by hand. Then audio and save persistence.
- For #34: Low and Medium on Brekka at the native display and under the WARP slowdown above, then with `--cpu-throttle=4`, reading `buffer.series`, `buffer.retries` and `menuHz`; `--recovery` on the last launch of a separate run.

## Not testable here

Clean standard-user account without Node or admin, SmartScreen on a downloaded copy, physical controllers (none connected), 2560 × 1440, hybrid laptops, low-core or laptop CPUs (CPU HUD raster cost), AMD and Intel GPUs.
