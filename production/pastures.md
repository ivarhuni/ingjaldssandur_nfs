# Pastures · 12 December 2026

> Historical build report · [Current roads, signs and tractor cabs](countryside.md) · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md) · [Rain](rain.md) · [Current builds and checks](packages.md)

On the opening straight at Brekka, watch the windows on the right as you approach the first bend. In Rain, warm panes and cold reflections alternate as the car moves. The new cladding, concrete steps and folded metal roof follow the [two reference views of Brekka](../docs/brekka-reference.md). The dimensions of the joints, the weathering and the light inside are artistic choices.

## Three stops

**Brekka.** In Daylight, pause and choose **Photo mode**. Step left twice from the car to **The flock**. Sheep graze, raise their heads and twitch their ears on independent cycles. Their feet stay planted. Photo mode freezes the animals, the shadows and the wind while you orbit. There are now 46 landscape views on the circuits and six on Road 624, plus the vehicle view.

**Álfadalur.** Turn right once from the vehicle in Photo mode to see the store at Bolaflöt. The [municipal record of 25 August 2025, page 1](https://fundargatt.isafjordur.is/meetingsearch/displaydocument.aspx?itemid=NWujGLYskuMgmxEikfq1A&meetingid=g39LcfcedkGadQCQZJW8Qg1&filename=LitluHraun_Merkjalysing_2025.pdf&cc=Document#page=1) establishes that the potato store survived. The [overhead view](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=-2638536,9887233,-2637896,9887713&bboxSR=3857&size=640,480&imageSR=3857&format=jpg&f=image) suggests a pale clearing and two faint wheel tracks from the east. No confirmed close photograph settled the exact position or construction. We kept the existing game location. The bank, stone courses, plank door, vent and individual tufts are an interpretation. The [reference notes](../docs/farm-reference.md) separate the store from the former farmhouse.

**Samkomuhúsið.** Look above the VONALAND sign on the gable. The existing flag is pinned along the pole, with a travelling fold and heavier drape in Rain. The proportions follow [article 1 of Act 34/1944](https://www.stjornarradid.is/library/?itemid=8150c9bd-ce32-11e9-9449-005056bc530c#page=1) and the original cloth colours use the [RGB values published by Alþingi](https://www.althingi.is/lagasafn/pdf/157a/2016032.pdf#page=1). The lighting changes their appearance. Placement of the flag, animals, fences, gates and wrapped bales is scenery design.

## The film

The opening shot follows the flock as three computer opponents pass behind the fence. The CX-30 accelerates at Álfadalur, then the camera circles the store and pulls away from the hall. The closing roadside shot and the chase view share one continuous run with a red 135 Redline at Brekka.

Six shots use the actual game renderer and the 120 Hz simulation. The first five camera paths were made for the film. The last is the driving camera. Frames were rendered offline at 2880 × 1620 and encoded at 1920 × 1080, 60 fps. The finished file contains 900 distinct decoded frames and 15.000 seconds of stereo AAC. The engine sounds for the CX-30 and Redline follow their driving inputs. The distant opponents use repitched engine layers. The original score, wind and passing effects were mixed separately for the film. Final measurements were −16.8 LUFS integrated and −2.1 dB true peak. Sound checks used timing and level measurements without a speaker listening session.

## Rendering cost

The grass, flag and grazing animation use the terrain clock on the GPU. The flag and flock share their motion with the shadow pass. Each farm sector batches all its sheep into a single draw and all its wrapped bales into another. The close model of the cellar and the clearing are exclusive to Álfadalur. Other nearby circuits get the lower-detail bank. No course, handling, car colour or save format changed.

We compared 76 identical camera poses and light settings at `7a94da2` and `dd66155` using [the farm capture script](../scripts/bench-farms.mjs). Counts include both the camera and shadow passes. The mean percentage change in total triangles across the 76 frames was +0.25%. The largest increase, +4.29%, came in the close daylight photo of the store. Every sampled Road 624 sector kept its previous visibility level.

| Site | Frames | Mean change in draws | Mean change in triangles |
| --- | ---: | ---: | ---: |
| Álfadalur | 16 | +6.8 | +13,743 |
| Brekka | 24 | +7.3 | −5,105 |
| Samkomuhúsið | 8 | +7.0 | +2,240 |
| Road 624 | 28 | +2.6 | +243 |

The same 76 frames also rendered on High and Performance. All 228 captures had valid WebGL calls and matching poses. Performance disabled shadow submissions throughout. These counts measure scene complexity. Frame timing below uses the packaged app.

## Packaged performance

The Apple Silicon build ran in a background window on an M5 Max, with Metal and Auto resolution. It stayed at 2160 × 1218. The benchmark records the intervals between animation callbacks, including the countdown. The circuit tests hold throttle and boost. The Road 624 tests use steering and braking. These runs measure display pacing, independently of the film export.

| Route and sky | Interval count | Mean FPS | 99th percentile | Longest interval | Retry |
| --- | ---: | ---: | ---: | ---: | ---: |
| Brekka · Rain · 14 s | 1,681 | 120.0 | 10.2 ms | 10.4 ms | 19 ms |
| Flugvöllur · Rain · 14 s | 1,681 | 120.0 | 10.2 ms | 10.4 ms | 24 ms |
| Sæból · Rain · 14 s | 1,681 | 120.0 | 10.3 ms | 10.4 ms | 19 ms |
| Álfadalur · Sunset · one lap | 8,534 | 120.0 | 10.3 ms | 31.7 ms | 25 ms |
| Álfadalur · repeat | 8,537 | 120.0 | 10.3 ms | 10.4 ms | 19 ms |
| Road 624 · Rain · full descent | 18,998 | 120.0 | 10.3 ms | 50.0 ms | 16 ms |
| Road 624 · repeat | 18,974 | 120.0 | 10.3 ms | 10.4 ms | 16 ms |

Two of 60,086 intervals exceeded 20 ms. One occurred 10.57 seconds into the first Álfadalur sample, the other 93.97 seconds into the first Road 624 sample. Neither recurred when we ran both courses again in isolation. The cause remains unknown. Road 624 finished in 2:35.531 and 2:35.281. A separate series of 12 race starts across Brekka, Flugvöllur, Háls and Road 624 took 291–328 ms from pressing Race to the dashboard appearing, after 1.4 seconds on the menu.

## What passed

- The TypeScript check and the Game Studios runner passed. The runner returns an exit code. The direct suites counted 269 standard tests and 281 with the race sweep, all passing without skips. Tests include all red tractor colours, the terrain seam through the store, the field track, the shadow clock and the new flock camera.
- Chrome completed a two-lap race at Brekka through the game UI. The web build and the disconnected portable game saved real photos at all three sites and returned to driving. The two captures of the paused flock in each of Daylight and Rain matched byte for byte. The offline copy also passed two-player handoff, rematch, controller simulation, Valley tour, Redline, Rain, Road 624 and ghost retry.
- The Mac app passed its ad hoc signature check, launch, workshop, controls, track selection, driving, Photo mode, graphics changes and resume. Both ZIPs passed integrity checks. Their 28 application files matched the production build byte for byte. Both copies include the updated farm reference and controls guide.
- The unsigned Windows x64 build, SDL3 and Koffi binaries were identified as PE32+ x86-64. Running the executable here returned `[Errno 8] Exec format error`. Windows gameplay remains unverified. Physical SDL enumeration returned `[]`. The DualSense, DualShock 4 and Switch Pro checks used simulated devices. Physical wheel and pedal feel remain untested.

## Repeat the checks

Run these commands from the repository root after installing dependencies. The desktop test uses a temporary profile. The photo check downloads into `.studio/farm-photos/` and the farm comparison writes to `.studio/pasture-bench/`.

```sh
npm run check
npm run studio:test
npm test
SANDUR_RACE_SWEEP=1 npm test
npm run smoke
npm run package:desktop
npm run check:mac -- --rain
npm run package:portable
node scripts/check-farms.mjs
node scripts/check-farms.mjs --portable
node scripts/check-pads.mjs --portable
node scripts/check-duel.mjs --portable --rain
node scripts/check-tour.mjs --portable
node scripts/check-redline.mjs --portable
node scripts/check-descent.mjs --portable
node scripts/check-rain.mjs --portable
node scripts/bench-farms.mjs study --pictures
node scripts/bench-farms.mjs study-low --pictures --quality=performance
node scripts/bench-farms.mjs study-high --pictures --quality=high
npm run benchmark -- circuits --rain
npm run benchmark -- store --track=alfadalur --lap
npm run benchmark -- descent --track=road-624 --rain --lap
npm run benchmark -- launches --grid
```

## Local SHA-256 hashes

```
10be7d5239177667895c0b8a5becebf9c6b34a7a9c03b093154a5bf5b99426f3  release/need-for-sandur-darwin-arm64.zip
f976de84a1305bd932d76e2554d3768aafb01c8817bfec03c9d0e2eed2d9597e  release/need-for-sandur-win32-x64.zip
663db247d71bb334507c43d05897d3956b1ffc48dbef48b60c9bdfe4b73c924c  release/need-for-sandur.html
```
