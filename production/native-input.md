# Native input · 16 December 2026

SDL reads wheels, pedals and controllers in a supervised child process, `desktop/pad-host.cjs`. The game's main process never loads SDL. On Windows it loads Koffi only for the accessibility-shortcut guard (`desktop/accessibility-keys.cjs`), whose `SystemParametersInfoW` calls broadcast nothing and run no callback. `test/desktop-input.test.ts` checks that `main.cjs`, `native-input.cjs` and `preload.cjs` never require SDL's binding, the host or Koffi; it does not follow other modules. The rest of this note gives the reasons and the checks.

## The launch crash it prevents

On macOS 27.0 (26A428) with Electron 41.10.7 and SDL 3.4.22, the dev launch and the packaged app stopped with `EXC_BREAKPOINT` (SIGTRAP) on the main thread about 2 s after launch. No controller was connected. The cause was this chain, read from the crash reports and the SDL 3.4.22 source:

1. `openJoysticks` called `SDL_Init(SDL_INIT_GAMEPAD)` on Electron's main thread through Koffi.
2. `SDL_InitJoysticks` started the HIDAPI driver, whose `HIDAPI_JoystickInit` enumerates HID devices (`src/joystick/hidapi/SDL_hidapijoystick.c:571-593`).
3. The macOS hidapi backend's `hid_enumerate` calls `process_pending_events`. That runs `CFRunLoopRunInMode(kCFRunLoopDefaultMode, 0.001, FALSE)` until the loop times out (`src/hidapi/mac/hid.c:503-506, 766`). It runs again whenever the HID device count changes.
4. On the Electron main thread, this ran AppKit's window-server work. The window had just become visible, so `-[NSWindow _setOcclusionStateIsVisible:]` posted its notification. Electron's observer emitted a JavaScript event at once.
5. Koffi runs each native call on its own stack: `ForwardCallGG` sets `sp` to a block it allocated with `mmap` (`koffi/src/koffi/src/abi_arm64_asm.S`, `ffi.cc` `AllocateMemory`). Only callbacks registered with Koffi switch back to the thread stack. This JavaScript ran with `sp` = 0x10b5d9870 while the thread stack started at 0x16f650000, and V8 stopped the process.

The seven SDL frames in every report are `SDL_InitSubSystem` (twice), `SDL_InitJoysticks`, `HIDAPI_JoystickInit`, `HIDAPI_UpdateDeviceList`, `hid_enumerate` and `process_pending_events`. They were identified by disassembling the shipped `libSDL3.dylib` (UUID 22B36415-3784-347E-8A84-34C7F32EA01F): the innermost frame calls `CFRunLoopRunInMode` with a 0.001 s timeout and loops until `kCFRunLoopRunFinished` or `kCFRunLoopRunTimedOut`. The three unnamed frames above the trap are V8-generated code, not Koffi. Renaming `libSDL3.dylib` avoided the crash because SDL then never started. To reproduce on the old design, run `electron .` with SDL prepared. It stopped within 4 s.

## Design

- `desktop/native-input.cjs` forks `pad-host.cjs` with the game's own executable and `ELECTRON_RUN_AS_NODE=1`. No window, AppKit observer or Chromium task runs JavaScript from that process's run loop. A native fault in SDL or a driver ends only the host.
- The host polls only while the game window has focus: every 8 ms with a device present, otherwise every 250 ms. It sends a snapshot when one changes and a heartbeat each second. On macOS it drains the main dispatch queue before each poll, because SDL's GameController backend delivers controllers there.
- The game clears native input whenever the host is not delivering. It then plays on with the keyboard and browser gamepads. If the host exits, crashes or is silent for 5 s, the game kills it and restarts it after 0.5, 2 and 8 s. A new host has 30 s for its first message, because opening SDL can be slow on a cold Windows machine. It stays off for the session after a fourth failure in a row. A host that ran for a minute resets the count.
- The watchdog ticks once a second. A tick more than 3 s late means the game itself was stopped, by sleep, a debugger or a clock change, so the host gets a fresh 5 s instead of a kill. The same tick lets go of the Windows display-sleep block ten minutes after the last pad movement, even when a resting pad sends no new snapshot.
- SDL that cannot open is not retried. The host reports it and exits with code 78, so a message lost on exit still stops the retries.
- If Node mode were ever switched off in the executable, the host would start a second game. `main.cjs` sees `SANDUR_PAD_HOST` and exits it at once.
- The host does not inherit `NODE_OPTIONS` or the game's Node flags.
- Windows uses the same path with `SDL3.dll` from `resources/native`. Packaging is unchanged because `desktop/` and Koffi were already copied. `npm run check:windows-installer` requires the host to load `SDL3.dll` and Koffi from the game folder and the game process not to load `SDL3.dll`. Windows play remains unverified on hardware.

## Latency

A harness ran the real host with SDL 3.4.22 in Electron 41.10.7's Node mode on the M5 Max. It moved a virtual SDL joystick axis 330 times at irregular intervals and read `window.sandur.getJoysticks()` in a sandboxed renderer through the production preload. From the axis change to the renderer, the median was 4.6 ms, the 95th percentile 9.1 ms and the maximum 9.3 ms. Nearly all of that is the 8 ms poll interval, which is unchanged. The added hop from the host to the main process had a median of 0.14 ms and a maximum of 0.25 ms. The harness and its raw data are kept outside Git.

Windows latency has not been measured. A windowless process there may run on the default 15.6 ms timer, which would turn the 8 ms poll into about 64 Hz. Measure it on Windows before treating the two platforms as equal.

## PlayStation controllers

- SDL opens Bluetooth PlayStation controllers with `SDL_JOYSTICK_ENHANCED_REPORTS` set to `auto`. SDL's default, `1`, switches a DualSense to its enhanced report as soon as it opens. Chromium 146 reads a DualSense only through its HID descriptor, so its copy is expected to stop updating after the switch (inference from both PS5 reviews). Only a power cycle switches the report back (`SDL_hints.h`, `SDL_hidapi_ps5.c`). With `auto`, the switch waits until the game first rumbles the controller. A DualShock 4 behaves the same way (`SDL_hidapi_ps4.c`).
- The hint is global. With `auto`, SDL would leave a Bluetooth Switch Pro Controller on its simple report, where each stick's range starts at half travel and widens as the stick moves (`SDL_hidapi_switch.c`, `GetDefaultInputMode`, `ApplySimpleStickCalibration`). Rumble does not change that. The host therefore enables and at once disables the gyroscope of each Switch Pro Controller it opens. That is SDL's sign that the game uses the full report (`HIDAPI_DriverSwitch_SetJoystickSensorsEnabled`), and the controller stays on it without motion data. PlayStation pads stay on `auto`. A virtual SDL pad confirmed that the calls reach the driver; the report change is read from SDL's source.
- When SDL and Chromium each see one PlayStation controller, the game keeps SDL's values and the browser pad remains attached as a vibration fallback. When SDL then drops away, a browser copy whose `Gamepad.timestamp` has not advanced since SDL drove it reads as at rest, so it cannot hold the throttle or a menu button. A lone Switch Pro Controller keeps Chromium's calibrated values, as before.
- The host reports `rumble: true` for pads whose SDL properties include `SDL.joystick.cap.rumble`. The game sends its vibration cues to those through `SDL_RumbleGamepad` or `SDL_RumbleJoystick`. Trigger motors use `SDL_RumbleGamepadTriggers` where SDL reports them. Other controllers use the browser's `vibrationActuator`. Joy-Cons in the SDL path stay quiet. When no connected controller can vibrate, Controls shows **Titringur: Ekki í boði**.
- When the window loses focus, the host stops every motor at once, because SDL ends a timed pulse only while polling. A request that only stops motors passes both focus checks.
- None of this has been tried on a physical DualSense, DualShock 4 or Switch Pro Controller. A virtual SDL pad with a motor callback confirmed the capability flag, the scaled motor values and the stop on focus loss.

## Checks

- `npx tsx --test test/desktop-input.test.ts test/pad-host.test.ts test/joystick-events.test.ts test/native-pads.test.ts test/kart-feedback.test.ts test/input.test.ts` covers forwarding, focus, reload, backoff, abandonment, the watchdog with its start-up allowance and late ticks, the display-sleep release, close, rumble requests and the stop on focus loss, the Switch Pro report request, the frozen browser copy and the real host over IPC. With SDL prepared it also drives a virtual pad's motor and sensor callbacks.
- `npm run check:native-input` launches the packaged Mac app through LaunchServices on a scratch profile. It hides, shows and refocuses it for 60 s, kills the host once and then quits. It requires a restarted host, a clean exit of both processes and no new crash report from either process. Reports from other copies of the game running on the same Mac are listed and ignored. On the M5 Max it passed: 36 steps, the host was restarted after the kill, and no report appeared. Before this change the dev launch crashed within 4 s.
