# Above Ástún · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

[Current builds](packages.md) · [Play locally](../README.md) · [Maps and photographs](../docs/landmarks.md#the-slope-above-ástún) · [The two farmhouses](homesteads.md)

## Follow the cut

Select **Ástún** in Daylight. Look above the two red roofs as the grid clears. Brief glints of water run down a dark groove in the western wall. Switch to Sunset, pause and select **Photo mode**. From the car, go left once for **The south gable**.

In the previous build, a bright strip ran down the steep ground like a waterfall. A test with the water mesh hidden traced it to the sky reflection. The same surface that worked for the level reaches of Áin reflected almost full sky when viewed from below. Turning off the foam alone barely changed the result.

The new build keeps the mapped course. It draws a narrower channel through the grass, cuts back the raised banks and lets rock break through the flow above the fields. The [historical map, aerial views and pass photograph](../docs/landmarks.md#the-slope-above-ástún) guided those choices. They cannot tell us the wet width or seasonal flow. The game still simplifies the drainage network.

## Across the valley

At **Háls**, follow the dark shelves below the snow on Þorsteinshorn. A new relief texture splits larger blocks into smaller fractures. The game generates its 256 × 256 pixels once and uses filtered copies at distance. Rock faces catch light from the selected sky. Gusts travel beyond the roadside grass in the same direction as the bending tufts. The grass, moving water and cloud shadows share the game clock.

## What changed on screen

We compared four pairs of 1280 × 720 frames from commits `0f92f09` and `8bd5f39` with matched camera poses and animation time. The separate Mac captures used High at 2880 × 1624, reduced to 1920 pixels wide.

The water test renders each pose three times, first normally, then without the water mesh, then normally again. The repeat must match within five levels per colour channel. Within each fixed region, the mask counts pixels where a channel changes by more than five levels. The width estimates correct each row for the angle of the cut. Bright pixels gain more than 50 levels of luma on a scale of 0–255 when the water is visible.

| Lens and sky | Median apparent width, px | Bright pixels before | Bright pixels after |
| --- | ---: | ---: | ---: |
| Chase, Daylight | 6.21 → 1.79 | 1,366 | 2 |
| Chase, Sunset | 6.21 → 1.78 | 1,404 | 0 |
| Chase, Rain | 6.21 → 1.71 | 1,389 | 0 |
| Chase, Aurora | 6.21 → 1.60 | 1,387 | 1 |
| South gable, Sunset, 1920 × 1082 | 20.00 → 5.94 | 8,735 | 102 |

- In the game, 525 cross-sections along the 249.68 m straight north of the house put the median width of the water mesh exposed by the terrain at 2.93 m, down from 6.54 m. The median bank crest above the elevation model fell from 1.22 m to 0.09 m. A 2 m grid resolves the shallow channel. The road fill stays dry. The Ástún route and five lateral height samples per metre matched the previous build.
- Fixed cameras at the gable, the grid and two positions on the slope checked 90 steps each at 1/60 s. All four changed with elapsed time and returned to identical pixels in the measured areas on restoring the clock.
- The landscape test covers 68 chase frames and 36 Photo frames on eight circuits and Road 624. All 104 camera poses matched. At Auto the new frames averaged 3,386 additional submitted triangles, including shadows. No frame added a draw call. High and Performance passed the same 104 views each. Frame times come from separate packaged drives below.

## Packaged drives

The Apple Silicon build ran in the background on an Apple M5 Max at 2160 × 1218 with quality set to Auto. The benchmark records display intervals including the countdown. These results describe this Mac.

| Drive | Corner assist | Intervals | Mean FPS | 99th percentile | Longest |
| --- | --- | ---: | ---: | ---: | ---: |
| Ástún, CX-30, Daylight, full lap | Off | 8,958 | 120 | 10.3 ms | 10.5 ms |
| Hraun, 135 Redline, Rain, full lap | On | 7,023 | 120 | 10.3 ms | 10.5 ms |
| Flugvöllur, 135 Redline, Sunset, full lap | Off | 8,830 | 120 | 10.3 ms | 10.4 ms |
| Brekka, CX-30, Rain, 14 s | Off | 1,680 | 120 | 10.3 ms | 10.4 ms |
| Flugvöllur, 135 Redline, Rain, 14 s | Off | 1,681 | 120 | 10.2 ms | 10.4 ms |
| Sæból, Volvo, Rain, 14 s | Off | 1,681 | 120 | 10.2 ms | 10.4 ms |
| Road 624, CX-30, Rain, full descent | Off | 18,964 | 120 | 10.3 ms | 10.4 ms |

The combined mean across 48,817 intervals was **120.0 FPS**. The 99th percentile was 10.3 ms. The longest interval was 10.5 ms. Road 624 finished in 2:35.206. Restarting a race took 17–28 ms. In 12 separate launches across four courses, the driving HUD appeared 300–501 ms after starting the event.

## Verification

- TypeScript, the Game Studios web runner, 299 standard tests and 314 extended tests passed. Chrome completed a race at Brekka, checked controls, tuning and paint locks, paused and retried.
- The packaged Mac app launched and passed the workshop, driving and camera checks. Five additional starts at High covered Ástún in three skies, Brekka in Rain and Háls in Daylight. Each run paused, checked two Photo views and resumed driving through 119 km/h. All 35 screen captures completed without a WebGL error.
- Offline Chrome passed both versions of Pass & play and Road 624, Corner assist, the valley tour, Rain, 135 Redline, the farm cameras and simulated DualSense, DualShock 4 and Switch Pro mappings. SDL found no physical devices. The wheel and pedals still need a connected rig.
- Both ZIP files passed integrity checks. The 28 production files in each app matched the working build byte for byte. Controls, landmarks and farm references matched in both archives. The ad hoc signed Mac app passed strict signature verification. The unsigned Windows executable, SDL and native bridge were identified as x64. Launching that executable here returned `[Errno 8] Exec format error`. Windows play remains unverified.

## Reproduce

Install dependencies with `npm ci` for a new checkout. Both comparison scripts use locally installed Chrome. The desktop measurements run separately, one at a time.

```sh
npm run check
npm run studio:test
npm test
SANDUR_RACE_SWEEP=1 npm test
npm run smoke
npm run package:desktop
npm run package:portable
npm run check:mac -- --rain
mkdir -p .studio/gullies-probe/base
git archive 0f92f09 src | tar -x -C .studio/gullies-probe/base
node scripts/bench-gullies.mjs baseline --source=.studio/gullies-probe/base/src
node scripts/bench-gullies.mjs revised --compare=baseline
node scripts/bench-farms.mjs baseline --landscape --pictures --source=.studio/gullies-probe/base/src
node scripts/bench-farms.mjs revised --landscape --pictures
node scripts/bench-farms.mjs high --landscape --pictures --quality=high
node scripts/bench-farms.mjs performance --landscape --pictures --quality=performance
npm run benchmark -- gullies-astun --track=astun --lap
npm run benchmark -- gullies-hraun --track=hraun --lap --rain --assist
npm run benchmark -- gullies-runway --track=airport --lap
npm run benchmark -- gullies-grid --grid
npm run benchmark -- gullies-circuits --rain
npm run benchmark -- gullies-stage --track=road-624 --lap --rain
```

For a different sky, use the same `--sky=rain`, `--sky=sunset`, `--sky=aurora` or `--sky=day` on both water tests with a new pair of labels. Each run writes the two images, their mask, camera pose, measurements and sampled ray intersections to `.studio/gullies-probe`. Landscape images and draw counts go to `.studio/landscape-bench`.

## Local packages

These historical SHA-256 values identify the files for `8bd5f39`. The download links below now open the [current packages](packages.md).

| Package | SHA-256 |
| --- | --- |
| Apple Silicon | `e5100c143ec62b1abbc74a826d0d3c7769853dffc8cf4a76fb3b770ac237f566` |
| Windows x64 | `3326148d4cb8e3f5a0f1e77c377c8a1be8431062bb5c4aee3e8fe84b29c8fb5a` |
| Portable HTML | `045df2e76d4527d063acdb5733a711f8fb89eeb13758095c74664eddd59c050f` |
