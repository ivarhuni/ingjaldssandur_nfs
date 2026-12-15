# Galvanized · The crossing over Áin

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Current packages](packages.md)

## Find the crossing

Choose **Time trial 624 → Sunset → Start descent**. About 6.1 km from the pass the verge narrows and four yellow markers pick out the corners of the bridge. Centre the Mazda before the road drops away. To see the crossing from the bank at any point, pause, enter **Photo mode** and move right four times.

The [bridge register and map](road-624.md#bridge-markers-and-barriers) locate bridge 788 and give its 8 m length and 3.4 m carriageway. The [2021 drive at 10:14](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=614s) shows low continuous parapets and four yellow posts. The game follows that outline. The casting marks, concrete colour, cap profiles and reflector bands are estimates.

Look for a single yellow arrow on black high on the pass. [The drive at 09:42](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=582s) shows the shape. An earlier reading of the [2015 inventory](road-624.md#bridge-markers-and-barriers) mistook a layer name for the marker type. The actual field says *Engar stikur* on the lower road. The regular line of poles now ends near 4.73 km. Of the 276 posts along the stage, 248 are tall upper poles and 28 are short racing cues at bends and either side of the crossing. Their positions and spacing are design choices. The present arrangement on the road is unverified.

## Racing at Brekka and Sæból

The wider fictional circuits keep their orange arrows and open railings. Race at **Brekka → Sunset** and follow the light along the upper fold into the first right turn. The steel changes from gold to deep grey as it catches the sky and mountains. In Rain the lights of the other cars travel across the rail. At Sæból 1, the angled reflectors show orange on approach and pale backs as the car passes.

Each beam has thirteen connected faces. The return edges catch light from both directions. The open posts extend below the lowest ground under each foot. A pair of generated 1024 × 128 textures supplies the zinc grain, bolt heads and the seams between sheets. They take 1 MiB together before mipmaps. Metal shares the car paint’s sky and ridge reflections. The headlights, brake lights and reflectors use the existing light data. There is no second scenery render.

The new folded yellow poles use one instanced draw and 18 triangles per post. The number and shape of the posts changed independently of the course and car physics. No route, tuning or paint choices changed. The five builds of the Massey Ferguson 135 stay red.

## The film

The film follows three actual drives in the CX-30 on the Street setup. The chase view occupies 420 frames. A tracking camera, a low pass along the rail and a rising view from the bank cover the other 480. The camera changes at Brekka and over Áin keep the same continuous drives. At frame 761 the Mazda is nearest the centre of the bridge at 167.79 km/h. All 900 poses matched between capture and the audio timeline. The game ran the simulation at 120 Hz and rendered on High at 2880 × 1620 with the HUD off. The finished film is 15 seconds of 1080p60 H.264 and stereo AAC.

The original instrumental *Cold Roll* fades away for the last three seconds. The sound follows the Mazda’s engine, tyres and four axle crossings at the two ends of the deck. Rival revs use speed estimates. The stereo track measured −14.1 LUFS and −2.1 dBTP. Seven decoded windows, including the edits, matched the timing of the master. The audio checks were numerical. A listening pass is still open.

## Matched pictures

The original comparison viewer was tested on all eight pairs with the keyboard and pointer at 1440, 890, 390 and 320 pixels wide.

The new rendering in `6bac35d` was compared with `a8865dc` in 136 poses on each quality setting. A 60 Hz simulation drove the same CX-30 at Club with Corner assist in four skies on Brekka, Ástún, Sæból 1 and Road 624. The 1280 × 720 frames include 52 driving views, four Photo views and 80 dedicated close views. Every camera and race state matched. Counts include the camera, shadow draws and the race shutter where active.

| Driving views | Draw call change, min / median / max | Triangle change, min / median / max | Change in total triangles |
| --- | ---: | ---: | ---: |
| Auto | 0 / +3 / +8 | −8,552 / −802 / +7,136 | −0.066% |
| Performance | 0 / +2 / +4 | −9,584 / −1,992 / +2,398 | −0.578% |

A second Auto run gave identical camera, state, draw and triangle counts. Of the 136 JPEGs, 135 matched byte for byte. One Ástún rain frame differed by at most three channel levels in a 32 × 48 pixel area. Separately, switching off only the lights on the rails changed all eight Sæból 1 test images at identical submission counts. In the Rain chase view, 5,950 pixels changed by more than eight luminance levels.

## Play checks

TypeScript and the Game Studios web runner passed. The ordinary suite passed 406 tests. The expanded drive sweep passed 421. The Mac app ran six High drives across five courses, taking 222 screenshots at 2880 × 1624. The checks covered the garage, views, countdown, boost, lifting, braking, an assisted descent past Áin and restarting. A separate test verified settings, play, Photo mode and return.

The standalone HTML ran offline in Chrome. The tests exercised Pass & play, a second driver chasing the first, rematches, records, assisted and unassisted descent, ghosts, farm cameras, rain and the Valley tour. Simulated DualSense, DualShock 4 and Switch Pro inputs passed. The Mac SDL device list was empty. Physical pads and the wheel, pedals and clutch still need a hardware run.

The first web rain check occasionally missed the single frame rendered after a Photo change. The check now arms its draw counter before the click and requires exactly one draw for each still. It passed three consecutive pairs of web and offline runs.

## Driving performance

This first set covers the filmed version. [The current build](#terrain-loading) also includes the terrain speedup.

The packaged Mac app ran on an Apple M5 Max at 2160 × 1218 on Auto in the background. Each long run covers a full lap or the entire descent. The intervals measure the time between display callbacks during play. They exclude menus, loading and retries. Results can differ on other devices.

| Drive | Intervals | Mean FPS | p99 | Longest | Over 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Brekka, CX-30, Aurora, assisted | 7,880 | 120.00 | 9.3 ms | 9.4 ms | 0 |
| Brekka, CX-30, Rain, assisted | 7,879 | 120.00 | 9.3 ms | 9.4 ms | 0 |
| Sæból, 240 Estate, Daylight, assisted | 6,834 | 120.00 | 9.3 ms | 9.4 ms | 0 |
| Sæból, 240 Estate, Rain, assisted | 6,833 | 120.00 | 9.3 ms | 9.4 ms | 0 |
| Sæból 1, red 135 Redline, Sunset, assisted | 6,491 | 120.00 | 9.3 ms | 9.4 ms | 0 |
| All five red 135 builds, 14 seconds each | 8,401 | 120.00 | 9.3 ms | 9.4 ms | 0 |
| CX-30, 135 Redline and 240 Estate in Rain, 14 seconds each | 5,042 | 120.00 | 9.3 ms | 9.4 ms | 0 |
| Hraun, red 135 Redline, Rain, assisted | 7,023 | 120.00 | 9.3 ms | 9.4 ms | 0 |
| Flugvöllur, red 135 Redline, Sunset | 8,829 | 120.00 | 9.3 ms | 9.4 ms | 0 |
| Road 624, full CX-30 descent in Rain | 18,991 | 120.00 | 9.3 ms | 9.5 ms | 0 |
| All 16 drives | 84,203 | 120.00 | 9.3 ms | 9.5 ms | 0 |

The Mazda finished Road 624 in 2:35.428. Time from selecting Race to the HUD ranged from 398 to 518 ms with a median of 449.5 ms. Retry took 19–28 ms in the eight short runs.

## Starting and switching views

In a separate set of twelve launches across Brekka, Flugvöllur, Háls and Road 624, the time from Race to HUD ranged from 365 to 424 ms. The median was 383 ms. The longest menu interval was 9.4 ms.

The Valley tour still pauses briefly when changing stops. The table shows the time from pressing the arrow key to completing the first frame. Each row uses a fresh game profile and four loops with alternating directions.

| Build | First Þorsteinshornið | First Áin | First Sæbólsvík | Back to Brekka | Later median | Later peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hayfields | 147.8 ms | 155.6 ms | 179.6 ms | 47.7 ms | 57.25 ms | 66.2 ms |
| Galvanized | 148.1 ms | 161.3 ms | 180.8 ms | 64.9 ms | 58.3 ms | 66.3 ms |

In the final automatic loop, the longest interval during a fade was 133.2 ms. With the picture fully visible, the peak was 9.4 ms across 3,964 intervals. These transitions happen outside racing.

## Repeating the checks

Run these commands from the project root with dependencies and Chrome installed. Use a fresh comparison directory for the archived source. Outputs go to `.studio/galvanized-probe/`.

```sh
mkdir -p .studio/galvanized/reference
git archive a8865dc src | tar -x -C .studio/galvanized/reference
node scripts/bench-rails.mjs earlier --source=.studio/galvanized/reference/src
node scripts/bench-rails.mjs later --compare=earlier
node scripts/bench-rails.mjs earlier-fast --source=.studio/galvanized/reference/src --quality=performance
node scripts/bench-rails.mjs later-fast --compare=earlier-fast --quality=performance
npm run check
npm run studio:test
SANDUR_RACE_SWEEP=1 npm test
npm run smoke
npm run package:desktop
npm run check:mac -- --rain
npm run check:portable
node scripts/check-rain.mjs
node scripts/check-rain.mjs --portable
node scripts/benchmark-tour.mjs bridge 4 --auto
npm run benchmark -- bridge-grid --grid
npm run benchmark -- bridge-brekka --track=brekka --lap --assist
npm run benchmark -- bridge-wet --track=brekka --lap --assist --rain
npm run benchmark -- bridge-descent --track=road-624 --lap --rain
```

## Terrain loading

After the [3:44 trailer](trailer.md) was captured, commit `f9cd86b` reduced the work to build each landscape. Samples beyond the reach of the shoreline, airstrip, farm foundations or water skip their detailed calculations. The cutoffs leave the paths of the cars and the shape of Áin unchanged.

| View | Earlier terrain build | New terrain build |
| --- | ---: | ---: |
| Brekka | 69.20 ms | 61.98 ms |
| Þorsteinshornið | 95.05 ms | 85.25 ms |
| Áin | 79.51 ms | 72.06 ms |
| Sæbólsvík | 69.12 ms | 63.30 ms |
| Road 624 | 103.15 ms | 93.16 ms |

These are medians of twelve paired CPU runs per view, alternating order after warm-up. The complete terrain buffers matched across all twelve routes, covering 117,613,960 bytes and 162,972 additional sample positions. The 136 Auto camera checks matched pose, draw count and triangle count. Every frame matched one of the two earlier captures byte for byte.

In the packaged game, the slowest first manual change of view dropped from 180.8 to 164.3 ms. The later median changed from 58.3 to 61.3 ms. The automatic tour still paused for up to 133.4 ms during fades. The longest fully visible interval was 10.4 ms. Twelve launches took 369–433 ms to reach the HUD, with a median of 381.5 ms.

TypeScript, the Game Studios runner, 406 standard and 421 extended tests, Mac play checks and offline Chrome play passed again. Seven new packaged drives covered a full assisted Brekka lap in Rain, all five red tractor starts and the entire Road 624 descent in Rain. On Apple M5 Max at 2160 × 1218 with Auto, 35,264 intervals averaged 120.00 FPS. The 99th percentile was 10.3 ms, the longest interval was 10.5 ms and 0 exceeded 20 ms.

To repeat the CPU comparison, extract the previous source into an empty folder, then run the terrain checks.

```sh
mkdir -p .studio/terrain-reference
git archive 6bac35d src | tar -x -C .studio/terrain-reference
node_modules/.bin/tsx scripts/bench-terrain.mjs .studio/terrain-reference/src 12
```

## Local packages

These hashes describe `f9cd86b`. The downloads now open the [current packages](packages.md). Both ZIPs passed integrity checks. The packaged archives matched the local game’s 28 runtime files and nine reference documents. The ad hoc signature of the Apple Silicon app passed strict verification. The unsigned Windows package contains x64 binaries for the app, SDL3 and Koffi. Launching its executable on this Mac returned `[Errno 8] Exec format error`. Windows gameplay remains untested.

| File | SHA-256 |
| --- | --- |
| Apple Silicon | `443515da9b3c889c26c89f2e30712bdadf5ba1322278367602e71e50298b0799` |
| Windows x64 | `c85b9a14f8de31db5359998ade98a87d933b0db0309601cb4cfb37ba97964919` |
| Portable HTML | `7bf3bc703fa6f5dd571412c94472d11d44f259453d157c900d9d8f0864ac6c49` |
