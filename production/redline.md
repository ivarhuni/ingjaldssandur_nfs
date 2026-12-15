# 135 Redline · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

Game commit `8bf4086` · [Play locally](../README.md) · [Current packages and timing results](packages.md)

## Taking the first right at Brekka

Set **135 Redline → Setup → Rally**, leave **Rear wing** on and choose **Aurora**. In the film the driver passes three cars, brakes with the handbrake into the first right and straightens out for another burst of boost. Look for the red upper wing lifting above the cab. The underside reads SANDUR. It folds down again on the straight. The wing animation is cosmetic. Steering, power, brakes and the race clock use the same simulation as the [previous release](descent.md).

The five red Masseys have individual turbo sounds driven by engine speed, gear, load and throttle. The rear tyres still turn at the speed of the vehicle. A softer traveling highlight follows the tread at a capped frequency to avoid the impression of backward rotation. All 12 vehicles now have animated exhaust gas at the actual pipe outlets, a blue flare under power and a short amber tail on release.

## Camera and surface

The [chase rig](../src/chase.ts) responds to acceleration, speed, slip and the change in road grade ahead. It moves closer to the ground at speed and rises to help show the exit of a corner. A damped lens movement softens boost onset. The [shutter](../src/shutter.ts) uses the travel direction and the slope beneath the car to estimate how much the road moves during a short exposure. It draws one additional triangle using a copy of the current frame. It keeps the central subject and skyline clear, with the HUD drawn separately.

**Camera effects → Off** disables that pass and holds the wing steady. **Resolution → Performance** also bypasses the pass. Auto drops the pass when it reduces rendering resolution after sustained slow frames. Photo mode and the finish camera use a clear view.

Two layers of dust rise behind the tyres while solid chips tumble and bounce. The road picks up short patches of brake and boost colour broken up by gravel. Roadside stones, seed heads and windblown grass pass close to the car. These plants, individual stones and their placement are artistic. The [airfield references](../docs/airport.md), [Brekka references](../docs/brekka-reference.md) and [Road 624 survey](road-624.md) still govern the geography.

## Matching two playable builds

The 20-second comparison places the previous build on the left and the current one on the right. Both use the same two scripted drives at normal speed, automatic gears, Rally setup and Club opponents. The [reproduction test](../test/redline.test.ts) uses only steering, throttle, boost and the handbrake. At every one of 1,200 frames, the two drives agreed on the controls and vehicle state. The driver went from fourth to first on both courses with zero recorded impacts. Peak speed at Brekka was 303.76 km/h. The 55-frame slide reached 17.53° of yaw relative to the road.

| Film time | View |
| --- | --- |
| 0–6 s | Flugvöllur, chase. Countdown, launch and three overtakes |
| 6–8.25 s | Flugvöllur, bumper. The headlamps pick out the runway surface |
| 8.25–10.75 s | Brekka, external tracking camera set for the film |
| 10.75–15.75 s | Brekka, chase. The active wing rises during the slide |
| 15.75–20 s | Brekka, wide chase. Boost on the straight |

Both exports decoded with matching 20 s picture and audio tracks. The single view is 1920 × 1080 and the comparison is 2560 × 720. Both are H.264 at 60 fps. The single view contains 1,200 distinct frames. All 63 loaded source modules matched the packaged source tree. The stereo mix follows the final cameras and uses in-game audio including ten shifts, three boost starts and three releases. It measured −14.2 LUFS integrated and −2.0 dB true peak in the 48 kHz master and test AAC encode. The audio checks were numerical. There was no speaker test.

## Play checks

- TypeScript passed. The Game Studios web runner exited successfully. The regular test log recorded 221 passes and the extended race sweep recorded 233 passes. The sky lookup now reuses the tyre spray system’s track sample to stay within the road sampling allocation limit.
- Simulated DualSense, DualShock 4 and Switch Pro pads each navigated the Valley tour, drove a circuit, changed camera, braked and resumed after pausing. Each also changed the sky and drove Road 624. Both the production web and portable builds passed. The first portable check advanced two tour stops during one simulated tap. The test now schedules a press and release in consecutive browser frames so a slow connection cannot turn a tap into a held button. In-game repeat behaviour is unchanged.
- The [Redline browser test](../scripts/check-redline.mjs) exercised the production web build and the disconnected portable game. There was one exposure copy on each of eight measured frames in every driving view, after a resize, after restoring High and after retry. Photo mode, Camera effects off and Performance each made zero copies.
- A complete two-lap Brekka race, both turns of Pass & play, the ghost, rematch, all four Valley tour stops, JPEG export and the race jump passed. Both browser builds drove Road 624 twice, beat the session ghost and reloaded the improved splits.
- The Apple Silicon app launched and drove on the airstrip, including controls, tuning, photo, quality and resume checks. It passed strict ad hoc signature verification. Both archives passed integrity checks. The unsigned Windows x64 executable returned `[Errno 8] Exec format error` on this Mac. The packaged SDL library returned `Physical SDL joysticks []`. Windows runtime and physical pad, wheel and pedal testing remain open.

## Frame pacing

The packaged Apple Silicon game ran in an isolated background window on the M5 Max at Auto. The benchmark timed consecutive animation callbacks at normal speed. It also counted full-size framebuffer copies to verify that the new shutter was active. These measurements apply to this machine and window size.

| Run | Intervals | Exposure copies | Mean FPS | p95 | p99 | Longest | Retry |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Road 624 · CX-30 · full descent | 19,014 | 18,401 | 120.0 | 9.5 ms | 10.3 ms | 10.4 ms | 16 ms |
| Flugvöllur · 135 Redline · full lap | 8,831 | 8,266 | 120.0 | 9.6 ms | 10.2 ms | 10.4 ms | 20 ms |
| Brekka · CX-30 · 14 s | 1,681 | 1,083 | 120.0 | 9.9 ms | 10.3 ms | 10.4 ms | 24 ms |
| Flugvöllur · 135 Redline · 14 s | 1,681 | 1,116 | 120.0 | 9.7 ms | 10.3 ms | 10.4 ms | 24 ms |
| Sæból · Volvo · 14 s | 1,681 | 1,082 | 120.0 | 9.7 ms | 10.2 ms | 10.4 ms | 29 ms |

Resolution held at 2160 × 1218. None of the 32,888 measured intervals exceeded 10.4 ms at the reported precision. The timed Road 624 run finished in 2:35.611. The circuit benchmark holds throttle and boost and the descent benchmark steers from the HUD. The film uses separate steering inputs and supersampled graphics. Reproduce the normal-speed runs with the following commands.

```sh
npm run benchmark -- redline-stage --track=road-624 --lap
npm run benchmark -- redline-runway --track=airport --lap
npm run benchmark -- redline-sample
```

## Local SHA-256 checksums

```text
6d11c0cf0555bb5e646e86e9c497aafeffc58d18289cc903a2a397b7d829900b  release/need-for-sandur-darwin-arm64.zip
51d1419a676f4a1018359a4167ed100cdc88d3ef1b6d91843fb2cbe25e5274e5  release/need-for-sandur-win32-x64.zip
b3f61abfae28df7040fb1051947fd10fe9f990547ddc4b26bc50684176111eca  release/need-for-sandur.html
```
