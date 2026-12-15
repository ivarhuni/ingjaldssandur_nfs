# Need For Sandur · Valley tour · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

This earlier release used game commit `61336fa`. Open **Valley tour** from the main menu. [The race update](wet-road.md) covers wet roads, spray, suspension, animated drivers and the hall.

This report uses the current name **Áin** for the valley river. Archived builds may show an earlier label.

## Four ways into the valley

The camera travels through the same 3D scenes used for racing. The tour chooses lighting for each location. Your racing sky, car and tuning stay as you set them. Select a view with the arrows to hold it, press Play to resume or start the linked race. Choose **Save photo** for a clean still. Turn off Motion in Settings for a stationary tour. The [controls guide](../docs/controls.md) covers the D-pad, keyboard and photo views.

| View | Race | Landmarks and sources |
| --- | --- | --- |
| Brekka | Brekka | The [white house and green hipped roof](../docs/brekka-reference.md) open the tour. The lamp pool, shed apron and yard shadows follow the ground. |
| Þorsteinshornið | Háls | The camera crosses the west face below the [mapped northern lip of Þorsteinshorn](../docs/landmarks.md). Its line of sight clears the elevation grid throughout the move. |
| Áin | Villingadalur | Follow the [inland channel](../docs/landmarks.md) down to the bends at sunset. River noise rises as the camera approaches the water. |
| Sæbólsvík | Sæból | The camera descends above the [pale sand, waves and headland](shoreline.md). The surf pans with the view. |

The four midpoint cameras are also available at the end of each corresponding Photo mode list. The original 41 landscape positions remain in their old order. There are 45 in all, plus a car view on each course.

The game uses the existing survey lines and ÍslandsDEM relief. The texture adds weathering and vegetation without moving the mountain silhouette. The modelled eaves, cladding seams, interior lights, door and sill details are interpretations of the [farm photographs](../docs/brekka-reference.md). The individual 1,010 stones and 1,240 windblown sedge clusters at the river are art. The [Brekka road study](brekka-sightlines.md) and [interactive Road 624 study](road-624.html) cover the separate approach from Sandsheiði. This approach became the playable [Road 624 time trial](descent.md).

## Checks

- The Game Studios web runner logged **148 passed**. The extended suite logged **159 passed**, zero failures or skips, including 3,168 simulated races. TypeScript and the production build passed. Logs are in `.studio/valley-{tests,extended,smoke}.log`.
- Chrome completed two laps on Brekka through the public interface. It covered garage changes, red tractor paint locks, controls, photo export, transmission, results and retry. Offline Chrome completed both Pass & play turns in the single-file game and preserved the first time across the second driver's retry.
- Both the production build and portable copy passed `node scripts/check-tour.mjs` with the appropriate launch option. The checks include all four views, 884 × 520 and 900 × 540 controls, both reduced-motion settings, next and previous wraparound, automatic playback, pause, Escape, the original track on return and direct entry into Sæból in the 135 Redline. Exporting a still after pausing exposed an empty WebGL backbuffer. The save path now renders the frame immediately before export. The test decodes the JPEG and checks its pixels.
- Both `node scripts/check-pads.mjs` and `node scripts/check-pads.mjs --portable` passed with simulated DualSense, DualShock 4 and Switch Pro identities using the standard Gamepad API layout. Each test used the D-pad, confirm and back, hid and restored the tour overlay, launched a linked race, accelerated and braked with the triggers, changed camera, paused and resumed. The three identities started Brekka, Háls and Villingadalur respectively.
- The packaged Apple Silicon game ran the garage and airfield checks, played a complete landscape loop and started a Villingadalur race from Áin. It passed 96 km/h, switched to the new river camera in Photo mode and returned to driving. Screenshots and raw timings are in `.studio/mac-tour/`.
- Both desktop archives passed ZIP integrity checks. The Apple Silicon app passed deep, strict ad hoc signature verification. The Windows EXE, Koffi and SDL3 files are x86-64 PE binaries. A launch on this Mac returned `[Errno 8] Exec format error`. Windows runtime remains untested and the executable is unsigned. The packaged SDL library reported `Physical SDL joysticks []` on this host. Mapping tests do not establish physical pairing, calibration or force feedback.
- The local film is 1,920 × 1,080 H.264 at 60 FPS. All 2,160 frames come from the four live 3D landscapes. The stereo soundtrack uses the game's own wind, river, shore and bird synthesis, rendered separately at 48 kHz. Both streams are 36 seconds long and decoded to the end. Audio levels were checked programmatically. The film is a separate preview and is unnecessary for play.

## Frame timing

These are animation-frame intervals in a hidden Apple Silicon game window, using the M5 Max, ANGLE Metal, Auto quality and a fresh profile. All six race samples held **2160 × 1218**. Each averaged **120.0 FPS**. Across **28,300 intervals** the longest was 10.5 ms. The results describe this display clock and machine. They cannot measure input-to-screen latency or predict another computer.

| Circuit | Car and sky | Sample | Intervals | Click to HUD | 99th percentile | Longest | Retry |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Samkomuhúsið | CX-30 · Aurora | First lap, 71.07 s | 8,529 | 374 ms | 10.3 ms | 10.4 ms | 20 ms |
| Villingadalur | 135 Heritage · Sunset | First lap, 92.75 s | 11,130 | 412 ms | 10.3 ms | 10.5 ms | 25 ms |
| Brekka | CX-30 · Aurora | 18 s | 2,160 | 402 ms | 10.3 ms | 10.4 ms | 19 ms |
| Flugvöllur | 135 Redline · Sunset | 18 s | 2,160 | 439 ms | 10.3 ms | 10.4 ms | 24 ms |
| Sæból | 240 Estate · Day | 18 s | 2,160 | 404 ms | 10.3 ms | 10.4 ms | 26 ms |
| Sæból 1 | 135 Redline · Sunset | 18 s | 2,161 | 384 ms | 10.3 ms | 10.4 ms | 20 ms |

For comparison the previous airfield package averaged 120 FPS over 8,526 intervals on Samkomuhúsið. The new wet effects maintained that cadence. The two first-lap recordings each have nine distance splits. Raw reports are in `.studio/valley-{wet,bank,sample,redline}.json`. To repeat the same runs without replacing those files, use new names.

```sh
npm run benchmark -- repeat-wet --track=vonarland --lap
npm run benchmark -- repeat-bank --track=villingadalur --lap
SECONDS_PER_TRACK=18 npm run benchmark -- repeat-sample
SECONDS_PER_TRACK=18 npm run benchmark -- repeat-redline --track=saebol-1
```

The tour loads one landscape at a time under the fade. Two of the first measured intervals at scene changes were 492 ms and 392 ms. There were no subsequent samples over 10.4 ms in any of the four glides. A repeat may show different loading times. This is separate from the race measurements above.

The [submission profiler](../scripts/bench-scenes.mjs) checked 28 fixed camera positions on Auto and 28 on Performance. The median on Samkomuhúsið was 164 camera draws and 98 shadow draws. Performance removed the shadow pass. A/B checks on the four landforms and five other lighting or race views found no added draws from the terrain shader. Close to Brekka the yard uses two draws. Near Áin the bank uses three. Both have distance cutoffs.

## Local SHA-256 hashes

```
4bf9df09bef67f9092b3b3fc86972f612b28f8d7eadc764edc47dc78f891babc  release/need-for-sandur-darwin-arm64.zip
f522d9f318d62226b970801ef240a63ecece8aa19d8461887d062da521fa76e0  release/need-for-sandur-win32-x64.zip
5a8c99e467e8e0d4a46c68776b9a2eac7b4be00c8c19382feb93fbac0e1f7976  release/need-for-sandur.html
```
