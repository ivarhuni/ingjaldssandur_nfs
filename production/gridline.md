# Gridline · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Current packages](packages.md)

## Try the launch

Choose **Track map → Brekka → Rain**. Take the dark red Mazda CX-30 with the Street setup. Tap the throttle during **3**, lift, then hold it through **1**. Look for the little kick in the body while the tyres stay planted. The exhaust curls out of both pipes and drifts away in the wind.

At **Flugvöllur** choose **Aurora** and the red **135 Redline** with the **Turbo** setup. Switch to **Wide chase** with C, go straight under the lights and hit Z on the runway. The wing and the mountains stay in view as you cross the line.

Each six-second take used a continuous 120 Hz simulation, a camera made for that take and a stereo mix made for the film. The two launches use the game’s countdown, engine revs, acceleration, steering and boost. The drum track drops into 180 BPM on each green light. The mix estimates rival revs from their simulated motion. Both sound and picture put GO at frames 179 and 539, counting from zero. The 720 camera poses matched the audio log. All 720 decoded pictures were distinct at 1920 × 1080 and 60 FPS. The 48 kHz stereo AAC measured −13.8 LUFS integrated and −1.8 dB true peak. Listening quality has not been checked by ear.

## From the driver’s seat

We checked the launch in the packaged Mac game at High with Corner assist on. Press C to cycle between Chase, Wide chase and Bumper.

- Five overhead lenses light from the centre out. Three lights on each post climb from the bottom up. On Road 624, the bumper starts too close to see the arch. A second signal sits on the right, 14.5 m down the course. Its base clears the driving edge by 1.43 m.
- Reflections on the wet road follow the light positions, ignition and fade. These are calculated highlights and can remain visible behind an obstruction. The separate finish at Sæból has steady lighting. All twelve finish comparisons stayed pixel identical when the start signals were toggled.
- The flags are tethered at the pole. Both sides have readable lettering and the moving folds cast matching shadows. In a separate test covering 960 frames in four skies, the free edge moved 6–10 pixels and the pole edge stayed fixed.
- The exhaust uses the player’s engine speed and simulated idle pulses on the other cars. It fades as the cars pull away. It stops drawing by 9 m/s or two seconds after launch, whichever comes first. **Settings → Camera effects → Off** disables the rev motion and vapour and holds the flags still. The countdown still works.
- The starting equipment is fictional. This update preserves the farm locations, map, course shapes, lap records, vehicle controls and all five red Masseys.

## The view under the arch

The wide tractor camera used to go through the lamp box on all eleven circuits. At Brekka it could fill the screen with one light. The housing now clears the camera by at least **40 cm** across the twelve starts tested. The closest approach was at Sæból 3.

The clearance sweep used the 135 Redline at 14 m/s down the centre, Wide chase and camera effects off. It placed the car at 100 successive positions per track, 6 cm apart. It read the underside of the actual steel mesh and the live camera transform. Clearance fell to −39 cm on the previous Sæból 3 gate. With the new truss the smallest gap was 40.4 cm there and 49.3 cm on Road 624. Those values describe the measured approach. A crash or a different line can move the camera.

We also drove Redline off its actual starting marks with camera effects on, holding the throttle with and without boost on every course. Across those 24 launches the camera stayed at least 53 cm below the underside of the central lamp box as it passed the line.

Another visible jump came from the edge of the moving shadow map. The road now fades the outer 9% on each side, matching the terrain. At Flugvöllur, 45.5 m before the line in Daylight, moving the shadow target by half a metre used to change 47 chase pixels by at least 12 brightness levels. The same step now changes zero at that threshold. All six Performance control frames matched exactly. The change is confined to the road. Small shadow changes on a distant rival remain visible under magnification.

## Countdown visibility and draw cost

The same 48 camera poses, vehicles and race times were compared against `12d7d57` at 1280 × 720. The sample includes three launch positions for each of three cameras on four courses, plus twelve views from the front, beneath the gantry and behind it. Each comparison cycled through all four signal states with the pose fixed. A lens counted as clear if at least half its aperture visibly changed through the HUD.

- **36 of 36 launch views** had a complete readable set, up from 33. The smallest fully visible overhead lens grew from 4.03 to 10.66 pixels high. The Road 624 bumper signal measured 24.43 pixels.
- Of 108 complete sets inside the frame, 107 were fully clear. At Samkomuhúsið, a rival tractor partly covered the lowest left light during the opening camera movement. Both the overhead and right signals stayed readable. No signal shone through the rear of the housing.
- The 36 launch views added two camera draws and no shadow draws. Combined camera and shadow geometry rose by 1,566–2,334 triangles per frame, a median of 0.28%. The exhaust accounts for one draw and 256 triangles while active. Flags stay in their existing batch.

| Wide chase at GO | Overhead pixels before | Overhead pixels now | Extra camera triangles | Extra shadow triangles |
| --- | ---: | ---: | ---: | ---: |
| Brekka, Daylight | 198 | 426 | 1,218 | 988 |
| Road 624, Sunset | 776 | 1,699 | 1,106 | 1,032 |
| Samkomuhúsið, Rain | 200 | 429 | 1,282 | 1,052 |
| Flugvöllur, Aurora | 195 | 430 | 898 | 668 |

## Packaged performance

The Apple M5 Max ran the packaged game in the background at 2160 × 1218 on Auto. These are intervals between display callbacks during play. Menu and loading times are separate. Results can differ on other hardware.

| Drive | Intervals | Mean FPS | p99 | Longest | Over 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| All five red Masseys, 14 seconds each | 8,403 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| CX-30, 135 Redline and 240 Estate in Rain, 14 seconds each | 5,042 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Hraun, assisted Redline lap in Rain | 7,023 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Flugvöllur, Redline lap at sunset | 8,829 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Road 624, full CX-30 descent in Rain | 19,002 | 120.00 | 10.3 ms | 10.5 ms | 0 |
| All 11 drives | 48,299 | 120.00 | 10.3 ms | 10.5 ms | 0 |

The wet descent finished in 2:35.521. In a separate twelve-start test at Brekka, Flugvöllur, Háls and Road 624, the median time from selecting Race to seeing the HUD was 354.5 ms. The range was 333–509 ms with 1.4 seconds in the menu. Retry took 19–29 ms in the eight short drives.

## Verification

Gameplay `afcbb5b` and camera harness `42f226c`. TypeScript, the Game Studios runner, 347 regular tests and the 362-test extended suite passed. The web smoke run completed Brekka. The packaged Mac game passed its controls, garage, course, camera, pause and photo checks. Eight more drives at High produced 152 screenshots across all skies and cameras, including all four countdown states, acceleration, boost, braking and retry.

Offline Chrome completed Pass & play including the ghost and rematch, assisted and unassisted races, both Road 624 ghost retries, tour, farm views, Rain, Redline and simulated DualSense, DualShock 4 and Switch Pro checks. Physical input and Windows limits are below.

To compare the release with the prior game, run these from the project root with dependencies and Chrome installed. The camera checks save JPEGs and JSON under `.studio/gridline-probe/`.

```sh
mkdir -p .studio/gridline/base
git archive 12d7d57 src | tar -xf - -C .studio/gridline/base
node scripts/bench-grid.mjs baseline --source=.studio/gridline/base/src
node scripts/bench-grid.mjs final --compare=baseline
node scripts/bench-grid.mjs gate-before --clearance --source=.studio/gridline/base/src
node scripts/bench-grid.mjs gate-after --clearance
npm run benchmark -- gridline-grid --grid
npm run benchmark -- gridline-fleet --tractors
npm run benchmark -- gridline-rain --rain
npm run benchmark -- gridline-hraun --track=hraun --lap --rain --assist
npm run benchmark -- gridline-runway --track=airport --lap
npm run benchmark -- gridline-stage --track=road-624 --lap --rain
```

## Local packages

These measurements and SHA-256 values describe `afcbb5b`. The download links now point to the [current packages](packages.md).

The Apple Silicon app ran with a verified ad hoc signature. The Windows x64 archive contains the unsigned game, SDL3 and the Koffi bridge. Both ZIPs passed integrity checks. The 28 desktop and game files and three reference documents matched the working build in both archives.

This Mac returned `[Errno 8] Exec format error` on the Windows executable. The native scan returned `Physical SDL joysticks []`. Windows gameplay and physical steering, wheel, pedals, clutch and gamepad input still need hardware checks.

| Local file | SHA-256 |
| --- | --- |
| Apple Silicon | `48484d6b43830c1740e6cbd3c6876890cb1282aa2a74a3a5c556c9b24c7ba993` |
| Windows x64 | `7138e6ec7b20b0e9763cff05bac2ece4af1d21dd43e843d2cbfaa2f6d50190a4` |
| Portable HTML | `f031087aba862122816cbb268fe9e2b5dd37c6345cebfe851983a432b0271622` |
