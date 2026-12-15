# Saddle · The lower hairpin

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Current packages](packages.md)

Choose **Time trial 624 → Daylight → Start descent**. At about 4.9 km to go the lower road comes into view on your left. Brake for the tight left, then follow the line of dark earth back along the foot of the bank. You can see the yellow markers on the road you just left.

## Matching the bend

The [IS 50V alignment](road-624.md#survey-and-course-limits) and [five-metre roadbook](road-624.csv) put the turn near 66.01660° N, 23.66708° W. The [aerial view](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=-2635088,9881040,-2634248,9881600&bboxSR=3857&size=1200,800&imageSR=3857&format=jpg&f=image) shows the two legs narrowing to a point. A grey-brown wedge follows the higher leg and widens towards the tip.

In the 2021 drive, the [downhill approach](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=555s) reveals the lower road before the [turn](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=559s). At the [exit](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=561s) there is a shallow cut beside the road and grass above it. [Climbing back](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=793s) gives a second look at the loose stones under the higher road. The sequence of turns and the two views support this match. The exact limits of the soil, stones and grass are artistic estimates.

## From two road levels to one hillside

The old ground followed whichever road was closest. In the middle of the bank, that choice could switch from the lower road at about 154 m elevation to the upper road at 162 m in one step. The new terrain blends the influence of both legs, leaving each road and shoulder in place. The surface shader uses a single filtered sample of the same stone pattern across the shoulder and the bank.

At 3,916 m along the stage, the following heights are in metres above sea level. Offsets run left from the centre of the lower road. The [ÍslandsDEM grid](../docs/elevation.md) samples the landscape at about 10 m spacing. Its interpolated values give a check on the larger slope. They cannot resolve a two-metre cut.

| Surface | 17 m left | 19 m left | Rise |
| --- | ---: | ---: | ---: |
| Previous game | 155.01 | 161.08 | 6.07 |
| Current game | 157.74 | 159.13 | 1.40 |
| Interpolated ÍslandsDEM | 157.38 | 157.91 | 0.53 |

The rise uses unrounded heights. Inside the bend, 247 of the 206,698 stage terrain vertices changed height. The maximum absolute slope over two metres in a 250 m sweep fell from 3.08 to 0.96 m per metre. Ground heights across the road and out to 7.6 m on either side matched the previous build at every sampled point. [Regression tests](../test/hairpin-grade.test.ts) cover both approaches and the transition between mesh resolutions.

The original 267 basalt cluster stations stayed fixed. Four stones shifted sideways by at most 3.45 cm as they settled onto the new bank. All sampled stones touched the surface or were buried. Every marker, chevron, gravel fan and close tuft retained its placement. The scenery beyond the turn matched the earlier build.

## Motion and rendering

The comparison film shows the CX-30 in daylight, a red Superstock in rain, the green Volvo at sunset and a red Redline under the aurora. Each side runs at 60 simulation steps per second. The 1,080 pairs matched in car state, camera, draw calls and triangle counts. The silent film decoded at 2560 × 720 and 60 fps.

We selected eight views from 80 driving frames and 64 closer inspections under four skies. All 144 poses matched the earlier captures. Draw calls and triangle counts matched in both Auto and Performance. All 24 control images away from the bank matched byte for byte in each setting. A repeated Auto run matched all 144 images.

## Terrain loading

The game now skips road and water segments that cannot win a nearest-point query anywhere in a given square. Shared terrain edges reuse the integer coordinates already stored in the mesh. With the corrected hillside held fixed, both implementations produced identical terrain buffers across all 12 routes (117,613,960 bytes), matched 162,972 additional terrain queries and gave the same geometry and placements for 1,633 scene objects.

| Course | Previous index | New index | Change |
| --- | ---: | ---: | ---: |
| Brekka | 60.99 ms | 51.92 ms | −14.9% |
| Þorsteinshornið | 83.62 ms | 71.77 ms | −14.2% |
| Áin | 70.77 ms | 60.33 ms | −14.8% |
| Sæbólsvík | 61.14 ms | 52.95 ms | −13.4% |
| Road 624 | 94.08 ms | 77.79 ms | −17.3% |

These are median times to construct terrain in Node with the TypeScript loader on the development Mac. All 60 paired runs were faster. The measurement excludes sky, vehicle, shader and GPU work.

## Packaged driving

Seven drives in the Apple Silicon app at High produced 266 captures at 2880 × 1624. The garage, photo controls, assists, boost, braking and retry worked in the packaged game.

Timing runs used Auto at 2160 × 1218 on the M5 Max, with recording off. Across 43,665 measured frame intervals the game averaged **120.0 fps**. The 99th percentile was 10.3 ms and the longest interval was 10.5 ms. Retry took 17–27 ms. These measurements apply to this Mac.

| Drive | Intervals | Longest interval |
| --- | ---: | ---: |
| Rainy Brekka lap with assist | 7,879 | 10.5 ms |
| Five red tractor starts | 8,400 | 10.4 ms |
| Flugvöllur lap with assist | 8,408 | 10.4 ms |
| Full rainy Road 624 descent | 18,978 | 10.4 ms |

First visits still take longer. During the first fast manual tour, the switches to Áin and Sæbólsvík took 324 and 354 ms. Two more launches in fresh profiles measured 134–158 and 172–181 ms. Later changes had medians of 58–59 ms. The automatic tour peaked at 10.5 ms while fully visible and 142 ms during a fade.

In twelve grid launches, the median time to the HUD was 405 ms and the maximum was 555 ms. A second set measured 392 and 429 ms. The separate rainy stage launch took 660 ms. The terrain measurements isolate one part of the work. The first-launch delay remains under investigation.

## Repeating the checks

Use `ba434bc` for the earlier views and `320d9ee` for the same bank before the indexing change. Run from the project root.

```sh
mkdir -p .studio/saddle-reference .studio/saddle-index
git archive ba434bc src | tar -x -C .studio/saddle-reference
git archive 320d9ee src | tar -x -C .studio/saddle-index
node scripts/bench-saddle.mjs before --source=.studio/saddle-reference/src
node scripts/bench-saddle.mjs after --compare=before
node scripts/bench-saddle.mjs low-before --quality=performance --source=.studio/saddle-reference/src
node scripts/bench-saddle.mjs low-after --quality=performance --compare=low-before
node_modules/.bin/tsx scripts/bench-terrain.mjs .studio/saddle-index/src 12
```

For the live timings, run the desktop checks one at a time with recording off.

```sh
node scripts/benchmark-tour.mjs hillside 4 --auto
npm run benchmark -- hillside-grid --grid
npm run benchmark -- hillside-brekka --track=brekka --lap --rain --assist
npm run benchmark -- hillside-fleet --tractors
npm run benchmark -- hillside-airport --track=airport --lap --assist
npm run benchmark -- hillside-stage --track=road-624 --lap --rain
```

## Local packages

These hashes describe gameplay commit `8f140d2`. The game downloads now open the [current packages](packages.md).

The game includes the lower hairpin in `320d9ee`, the terrain index in `3978c07` and the shared stone sample in `8f140d2`. TypeScript, the Game Studios web runner, 416 standard tests and 431 extended tests passed. All 132 simulated analogue assist results matched the previous build. Offline Chrome passed two-driver matches, handoff and rematch, rain with and without assist, farm views, Redline, the tour and the stage with ghost retries. Simulated DualSense, DualShock 4 and Switch Pro checks passed. SDL reported `Physical SDL joysticks []`. No physical wheel or gamepad was tested.

Both ZIPs passed integrity checks. The packages matched all 28 runtime files and nine reference documents. The Apple Silicon app passed strict ad hoc signature verification. The unsigned Windows game, SDL3 and Koffi binaries were x64. This Mac returned `[Errno 8] Exec format error` when starting the Windows executable. Windows gameplay remains untested.

| File | SHA-256 |
| --- | --- |
| Apple Silicon | `0a1d4427ac573d2ffa0910fd962d7d21ebfbd3e043876bb4cbdc20e87c31f9a9` |
| Windows x64 | `0fe969b5f6e497e56df25e44be75efee49d040359feda2d285591445a9d1c3a0` |
| Portable HTML | `2865392b278c5192b0f76520953c56ff40599f5a403f7d35654cb84d9363e8b2` |
