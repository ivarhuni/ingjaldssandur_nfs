# Flint · Light on loose stone

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Builds and checksums](packages.md)

Choose **Time trial 624 → Daylight**. After the tight left with 4.9 km to go, look below the dark slab on the left. Two stones at the exit used to look like smooth patches of paint. The broad faces now catch the light while the broken edges fall into shade.

## From the road to the bank

[The filmed drive and aerial view](saddle.md#matching-the-bend) informed the slope. The stones are procedural scenery. Their positions, shapes and colours are artistic choices.

The [stone material](../src/loose-stones.ts) uses the light direction for each course and sky. Each face has its own normal, corrected when a long, flat stone stretches more in one direction. The chip pattern uses one filtered sample of the existing terrain tile on the broadest plane. Darkening near the base adds depth without a new shadow pass. In very close views the smallest stones still lack individual shadows on the grass.

All 42,447 stones across the twelve routes kept their positions, dimensions and detail distances. Each has corners above and below the ground mesh. The same comparison matched 282,659 grass instances and 81,519 roadside anchors. [Focused tests](../test/loose-stones.test.ts) cover broken faces, the four skies and all 3,800 stones on the descent.

The [camera script](../scripts/bench-flint.mjs) captured 44 chase views, 76 closer angles and 16 Photo mode views. Camera, car state, draw calls and triangles matched the previous game in all 136 comparisons under Auto and again under Performance. All 136 Auto images repeated byte for byte. The gallery worked offline at widths from 320 to 1,440 pixels.

## First visit to Áin

The game now starts linking programs for the sky, ground, water and road while the CPU builds the rest of the scene. Road shadows and light counts must be ready first so those programs match the finished scene. The driver still reports compiler errors. Returning to a tour stop skips the extra preparation.

Two frozen builds ran in Electron on the same M5 Max. After one initial pair, six pairs alternated which build ran first. The first four switches together took **498 ms before and 435 ms after** at the median. All six pairs improved. Each interval starts at the key event and ends on a frame callback after the new view is visible and its GPU fence has signalled. These are transition times, separate from the frame rate while driving.

| Manual switch | Earlier median | New median | Time in program log reads, earlier → new |
| --- | ---: | ---: | ---: |
| Þorsteinshornið | 124 ms | 124 ms | 0 → 0 ms |
| Áin | 147 ms | 115 ms | 40 → 9 ms |
| Sæbólsvík | 164 ms | 147 ms | 42 → 22 ms |
| Brekka | 62 ms | 58 ms | 0 → 0 ms |

Going directly from Brekka to Sæbólsvík took 197 ms before and 167 ms after across two more pairs. The first switch to Þorsteinshornið used one extra program. By the fourth switch, the live count fell from 60 to 53. Compiler log reads can include time waiting on the graphics driver.

Cloud generation now reuses interpolated rows within each tile. In 30 fresh Node processes, the median CPU time to make the four skies fell from 10.37 to 5.05 ms. The two formats matched across 145 seeds, or 47,513,600 bytes. A separate browser run with only the loading changes matched all 46 images exactly. Both the isolated and complete builds passed 77 checkpoints including manual skips, reverse, pause, reduced motion, settings, four linked races and exits. The idle program and geometry counts matched the prior build.

## Packaged game

Eight separate Auto drives on Apple M5 Max at 2160 × 1218 averaged **120.0 fps** over 43,652 frame intervals. The 99th percentile was 10.3 ms and the longest interval was 10.5 ms. No interval exceeded 20 ms. These are browser frame callback timings on this Mac. The runs covered a rainy assisted lap at Brekka, all five red tractor starts, an assisted lap at Flugvöllur and an unassisted rainy descent. The Mazda finished Road 624 in 2:35.206. Retries took 17–29 ms. Seven more drives on High yielded 286 screenshots at 2880 × 1624, captured separately from timing.

In three fresh profiles the first manual switch to Áin took 114–116 ms and Sæbólsvík took 139–147 ms. During automatic playback the longest visible interval was 10.4 ms, with 109.6 ms during a fade. The previous build reached 141.7 ms in a fade. Two sets of twelve grid launches reached the HUD in a median of 382 and 388 ms, compared with 405 and 392 ms previously. Launches can vary with driver caches.

The packaged program trace confirmed that visits to Áin and Sæbólsvík issued six and eleven links, down from twelve and thirteen. Going directly to Sæbólsvík issued twelve, down from eighteen. Returning through all four stops issued no links. The linked Sæból race still issued 73, with about 42 ms in log reads.

TypeScript, the Game Studios web runner, 421 standard tests, 436 extended tests and a race smoke test passed. All 132 assisted analogue race results matched `534fc26`. The single-file game passed offline checks for Pass & play, rematches, independent records, wet races with and without assist, photo locations, Redline, the tour, both descent modes and ghost retries. Simulated DualSense, DualShock 4 and Switch Pro inputs passed. See [package checks and hardware limits](packages.md).

## Repeating the checks

Run from the repository root with dependencies installed. The comparison uses the source from immediately before Flint. Commit `4060216` includes the game, cameras and program counters for this comparison. The tour benchmark uses the locally packaged desktop game. The optional program counter measures the time spent inside existing WebGL log reads, so run the ordinary timing pass separately.

```sh
mkdir -p .studio/flint-reference
git archive 534fc26 src | tar -x -C .studio/flint-reference
node scripts/bench-flint.mjs earlier --source=.studio/flint-reference/src
node scripts/bench-flint.mjs current --compare=earlier
node scripts/bench-flint.mjs low-earlier --source=.studio/flint-reference/src --quality=performance
node scripts/bench-flint.mjs low-current --compare=low-earlier --quality=performance
node scripts/benchmark-tour.mjs valley 4 --auto
node scripts/benchmark-tour.mjs forward 2 --programs
node scripts/benchmark-tour.mjs reverse 2 --programs --reverse
npm run benchmark -- starts --grid
npm run benchmark -- descent --track=road-624 --lap --rain
```
