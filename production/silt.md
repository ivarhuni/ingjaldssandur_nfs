# A second lap at Brekka

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Builds and checksums](packages.md)

Choose **Brekka → Sunset** and take the red CX-30 out for two laps. As you pass the white house a second time, pause and open **Photo mode**. Turn the camera towards the rear wheel. Look for the dusty edge on the arch, the diagonal streak along the door and the clean strip around the plate. Restart and the car is clean again.

## What sticks

Each car picks up dust according to its own distance on Brekka, Ástún, Hraun, Sæból, Flugvöllur and Road 624. The first 20 metres stay clean. The effect reaches half strength at 1.36 km and builds more slowly after that. A lap boundary keeps the dirt, a restart clears it and a replay uses the recorded distance. This is an artistic effect based on the game's existing gravel classification. Wheel slip, contact and shortcuts do not change the amount.

The lower panels pick up grit from the road texture. It breaks up reflections on vinyl and paint without covering the lamps, glass or number plates. The tread carries a lighter layer in the dry and a darker layer in rain. All five Masseys keep their red bodywork. The raised ends of the guards catch grit and the rolling lugs show through.

The film uses five moving game cameras. Each shot starts on the previous build, then a vertical line reveals the new finish. All 960 frame pairs matched for simulation and camera state, draw calls and triangles. The silent 1080p60 comparison plays for 16 seconds.

## Starting a race

Road cars now share rigid geometry with their ghost. Each ghost has its own moving parts, pose and translucent finish. The wiper has its own movable geometry. The tractors retain their separate construction for the driver, beacon and wing.

With the landscape and renderer stubbed out in Node, median CX-30 setup dropped from 63.44 to 49.40 ms on Road 624 across 24 fresh pairs and from 54.11 to 40.34 ms for Pass & play at Brekka across 14 pairs. Warm retry medians stayed within 0.002 ms. Across 14 scenes the player and ghost needed 422 unique geometries instead of 828, each released once. Ghost geometry and motion matched over 72 vehicle, kit and lighting combinations and 13,824 poses.

The game also starts linking landscape shaders while building the cars, then links the player's materials while building rivals. Opaque shadows skip two redundant colour map variants. In six interleaved trials per build, the first frame of the Sæból race from the tour was ready earlier with both changes in every group.

| M5 Max, Auto, median | Links | Program log reads | Submit | GPU ready |
| --- | ---: | ---: | ---: | ---: |
| Previous build | 73 | 71 | 261.7 ms | 282.2 ms |
| Dust and ghost changes | 76 | 74 | 270.1 ms | 291.1 ms |
| With launch changes | 74 | 72 | 245.3 ms | 266.2 ms |

These trials loaded separate bundles in the same Mac game shell with fresh profiles. Graphics driver caches may persist. The first intermediate run took 924.5 ms, including 672.3 ms in program log reads. The table includes that sample. Two attempts to profile every cut at 130 µs crashed on the previous build. Profiling only the launch at 350 µs and normal play both worked. A separate sequence of 77 tour and race checks matched all 46 reference pictures exactly. Cumulative links fell from 676 to 665 and idle resource counts matched on return.

## Packaged game

The Apple M5 Max ran eight Auto drives at 2160 × 1218. They included a rainy lap of Brekka, all five red Masseys, a lap of Flugvöllur and the full rainy Road 624 descent. Across 43,686 frame intervals the mean was 120.0 FPS, the 99th percentile was 10.3 ms and the longest was 10.5 ms. Retries took 16–28 ms. Seven separate High drives yielded 391 screenshots, including the car at speed and after restarting.

Two sets of 12 launches took a median 360 and 362 ms from selection to the race display. The rainy Road 624 run took 759 ms to show the controls and finished in 2:35.473. Four fresh-profile launch repeats took 426–432 ms. Across three profiles the first linked race after the tour was ready in 257.7–257.8 ms. The automatic tour peaked at 10.4 ms in clear view and 116.6 ms during a fade. These results describe this Mac.

TypeScript, the Game Studios runner, 431 standard tests, 446 with the race sweep, smoke, 132 paired assisted races, ghost retries, two-player handoffs with and without assist, farm views, Redline, the tour and three simulated controller layouts passed. Both desktop archives contained matching game files and controls. The signed Mac app and the standalone HTML ran. See [platform and hardware limits](packages.md) for the outstanding Windows and physical controller checks.

The staged captures cover all 12 vehicles. All 132 poses and draw and triangle counts matched the previous game on Auto and on Performance. The sealed road pictures matched byte for byte. Some grid and night pictures varied slightly. On Auto, 971 of 69,120,000 pixels in the 48 control views changed, by at most four levels per channel. Repeating the new game also showed small differences in 30 of 132 JPEGs, up to six levels per channel. The offline gallery passed keyboard and pointer checks at four widths from 320 to 1440 pixels.

## Repeating the checks

From a checkout with dependencies installed, capture the previous source and compare against it in Chrome.

```sh
mkdir -p .studio/silt-reference
git archive ca0496c src | tar -x -C .studio/silt-reference
node scripts/bench-silt.mjs reference --source=.studio/silt-reference/src
node scripts/bench-silt.mjs wear --compare=reference
node scripts/bench-silt.mjs reference-low --source=.studio/silt-reference/src --quality=performance
node scripts/bench-silt.mjs wear-low --compare=reference-low --quality=performance
```

The pictures and submission counts are in `.studio/silt-probe/`. For a shorter run use matching options such as `--track=brekka --car=cx30 --lens=rear` with new labels on both commands. For the packaged Mac measurements, [build the desktop game](../README.md#build-and-test) and run the commands separately from screen capture.

```sh
node scripts/benchmark-tour.mjs wear-tour 4 --auto
node scripts/benchmark-tour.mjs wear-links 2 --programs --reverse
npm run benchmark -- wear-grid --grid
npm run benchmark -- wear-brekka --track=brekka --lap --rain --assist
npm run benchmark -- wear-fleet --tractors
npm run benchmark -- wear-runway --track=airport --lap --assist
npm run benchmark -- wear-descent --track=road-624 --lap --rain
```
