# Scree · Gravel on Road 624

> Historical build report · [Current roads, signs and tractor cabs](countryside.md) · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Current packages](packages.md)

## From the pass to Áin

Choose **Time trial 624 → Daylight → Start descent**. The inside of the right turn at 1.38 km is a good place to see the stones breaking through the snow. Farther down, look for grass working its way into the wheel tracks beside the wire fence. The same stones appear in the shoulder and the field. Near 6.1 km, the banks drop away and the two sets of tracks converge at the narrow bridge over Áin.

The [upper road at 09:06](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=546s) and [the bend six seconds later](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=552s) in the July 2021 drive guided the warmer colour of the compacted road and the scatter between the tracks. [The valley at 10:10](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=610s) shows the grass beside the gravel. [The crossing at 10:14](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=614s) shows how the roadway meets the parapets. See the [field notes](../docs/field-notes.md) and [bridge register](road-624.md#bridge-markers-and-barriers).

The chip shapes, wear, snow cover and slope profiles are artistic choices. The race circuits also use the new gravel at Brekka, Ástún, Sæból, Hraun and Flugvöllur. The marked [airstrip](../docs/airport.md) keeps its worn grassy end. The six paved circuits retain their asphalt.

## What changed under the tyres

- A 512 × 512 texture carries 10,500 broken fragments. The road and terrain share the 1 MiB of source pixels. Each owns its own filtered texture so a tour change can release either one. Shadows under chips, light on broken faces and fine grit are part of the existing road draw.
- The exposed shoulder now picks up the same colour and stone positions as the adjoining ground. The buried skirt no longer darkens the whole edge.
- The largest stones have low ridges and buried feet. The 35,305 loose stones retain their positions along the course. The closest tested vertex lies 46.5 cm outside the driving line. Of the 86,910 smaller pieces checked at full size, 908 sit completely below the surface. All had at least one point in contact or below ground.
- The original mesh exposed up to 34 cm of vertical face near Áin. Twelve vertices now form the four small banks. Projecting the stones down the slope removes the vertical stretch. Tests check each lower edge against the ground and the concrete. The 8 m span, 3.4 m carriageway, trajectory, wheel contact and handling are unchanged.

## Checking the road in motion

The comparison clip plays three short drives at normal speed, then repeats at half speed. It is silent. For the measurements, each drive ran twice at a fixed 60 Hz with the same steering, camera and rivals. Across 288 frame pairs every measured driver and camera state matched. The moving tests added no draw calls.

The test follows fixed gravel points across three consecutive frames and compares their middle brightness with the average of the two neighbours. These are mean absolute differences on a 0–255 scale. Smaller values indicate less variation. The analysis used uncompressed brightness values for 2,868,540 road samples and 1,335,792 shoulder samples.

| Drive | Road before | Road after | Shoulder before | Shoulder after |
| --- | ---: | ---: | ---: | ---: |
| CX-30 at Áin, sunset | 1.230 | 1.172 | 1.889 | 1.818 |
| 135 Superstock at Brekka, day | 1.523 | 1.414 | 1.201 | 0.990 |
| 135 Heritage on Road 624, rain | 2.061 | 2.066 | 1.566 | 1.489 |

The test masks the cars. Dust, rain, shadows and reflections still affect the readings. The average was close in rain and lower in both dry runs. Occasional shoulder highlights became stronger. The 99th percentile rose from 17.6 to 18.8 at the bridge and from 14.6 to 15.5 in the wet run.

The still checks used 116 paired views at each of Auto and Performance. These include 72 chase views, 40 close views and four Photo views. Every pose and race state matched. Draw counts held steady. Across the chase views, total triangles increased 0.35% on Auto and 0.22% on Performance. A second Auto run reproduced 114 of the 116 JPEGs exactly. The two Ástún frames differed at 149 pixels in total, by up to four levels per channel. Two more Ástún runs matched each other in all twelve views. A small variation also occurred in an earlier build.

## Live performance

Six High drives in the Mac app produced 222 screenshots at 2880 × 1624. They covered the garage, race starts, photo views, steering assist, braking, boost, retries and the run past Áin. A separate set of runs measured frame timing with recording off.

On Apple M5 Max, Auto rendered at 2160 × 1218. Eight drives covered a lap of Brekka in rain, all five red Massey starts, a lap of Flugvöllur and the full 8.75 km descent in rain. Across **43,679 frame intervals**, the average was **120.00 FPS**. The 99th percentile was 10.3 ms, the peak 10.5 ms and none exceeded 20 ms. Restarts took 17–25 ms.

Course changes still have pauses. On the first manual tour, switching to Áin took 491 ms and Sæbólsvík took 348 ms. In two more fresh profiles the same switches took 160–167 ms and 181–183 ms. The automatic tour peaked at 140 ms during a fade and 10.4 ms while the view was fully visible. In the first twelve grid launches, the median time to the HUD was 404.5 ms and the maximum was 622 ms. A repeated set measured 391.5 and 433 ms. The separate rainy stage launch took 757 ms. These figures include loading. They do not identify which part of the first launch caused the extra time.

A separate simulated analogue steering check finished all 132 combinations of 12 cars and 11 circuits with assist. Every recorded result, including laps and contact measurements, matched the previous build.

The inside bank at the lower hairpin had an abrupt face between the two road levels in this build. [Saddle](saddle.md) corrected the hillside.

## Repeating the checks

Extract the earlier source beside the current build, then run the checks from the project root. The motion runs store raw brightness planes, frame records and JPEGs under `.studio/road-motion-probe/`. Allow about 1 GB for the two drives through the test set.

```sh
mkdir -p .studio/scree-reference
git archive 70bc73e src | tar -x -C .studio/scree-reference
node scripts/bench-scree.mjs original --source=.studio/scree-reference/src
node scripts/bench-scree.mjs current --compare=original
node scripts/bench-scree.mjs low-before --quality=performance --source=.studio/scree-reference/src
node scripts/bench-scree.mjs low-after --quality=performance --compare=low-before
node scripts/bench-road-motion.mjs before --source=.studio/scree-reference/src
node scripts/bench-road-motion.mjs after --compare=before
node scripts/compare-road-motion.mjs before after
```

The live measurements use the desktop package. Run them one at a time with no recording in progress.

```sh
node scripts/benchmark-tour.mjs gravel 4 --auto
npm run benchmark -- gravel-grid --grid
npm run benchmark -- gravel-brekka --track=brekka --lap --rain --assist
npm run benchmark -- gravel-fleet --tractors
npm run benchmark -- gravel-airport --track=airport --lap --assist
npm run benchmark -- gravel-stage --track=road-624 --lap --rain
```

## Local packages

These hashes describe gameplay commit `0f0cc21`. The downloads now open the [current packages](packages.md). TypeScript, the Game Studios web runner, 413 standard tests and 428 extended tests passed. The offline HTML passed two-driver matches and rematches, including rain with and without assist. Tour, farm, camera, Redline and time trial checks also passed, including a steered ghost retry. The simulated DualSense, DualShock 4 and Switch Pro identities passed. SDL reported `Physical SDL joysticks []`, so physical pads and the wheel rig remain untested.

Both ZIPs passed integrity checks and matched 28 runtime files and nine reference documents. The Apple Silicon app passed strict ad hoc signature verification. The unsigned Windows package contains x64 binaries for the game, SDL3 and Koffi. Starting the Windows executable on this Mac returned `[Errno 8] Exec format error`. Windows gameplay still needs a Windows run.

| File | SHA-256 |
| --- | --- |
| Apple Silicon | `bcad6f79faa9c71210446375b8068a3ffef1a91f206f2f21941020dabe7b89ea` |
| Windows x64 | `db9a684e74edf913633390f019a7c02eec7230ae57a3912115f87665b9fc4704` |
| Portable HTML | `a97d07da58b47f7414e7517c107783f5a6798c85ef8342808df136a4d7a779f0` |
