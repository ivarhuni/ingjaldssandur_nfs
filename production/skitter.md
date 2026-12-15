# Gravel at tyre height

> Historical build report · [Current roads, signs and tractor cabs](countryside.md) · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Current builds](packages.md)

Choose **Flugvöllur → Daylight → 135 Superstock**. Run down the strip, tap the handbrake as you turn and pause. Open **Photo mode**. Bring the camera down behind one of the rear tyres and look along the chevrons pressed into the gravel.

The bigger pieces leave the tyre low, skip and slow down. Fine grit can rise higher. Each chip tumbles around two axes, catching the current sky on its broken faces. A soft shadow under the stone widens and fades as it climbs. Rain keeps the water spray. The [grit on the paint and tyres](silt.md) still builds with distance.

## Checking the motion

The previous stones could stretch into bright diamonds as they passed the camera. The new ones have an uneven ridge, smaller silhouettes, a shorter streak at speed and grain that turns with the stone. The light on the faces stays closer to the surrounding road.

The silent 15-second comparison uses 900 pairs of 1280 × 720 frames from the game, captured at 120 Hz and played side by side at 60 fps. Steering, car positions, cameras, draw counts and shadow submissions matched. I rendered each frame again with airborne stones hidden. A pixel counted as a bright glint if adding the stones raised its luma by at least 40 levels to at least 215 out of 255. In the previous game, 563 of 900 frames crossed that threshold. In the new game, none did. These are the six shots in the film. Bright reflections elsewhere are still possible.

I checked 32,609 emitted stones against the triangles of the actual road and shoulders. The test uses the CX-30 and 135 Redline at two speeds on Brekka, Flugvöllur and four sections of Road 624. The launch positions in the horizontal plane, launch times and horizontal velocities matched.

| Measurement | Earlier | Current |
| --- | ---: | ---: |
| First impact before the stone fades out | 35.51% | 77.81% |
| Second landing before it fades out | 22.26% | 66.53% |
| Within 2 mm of the surface in a 60 Hz sample after the apex, before the final tenth of its life | 14.30% | 57.55% |
| First impact height error on the driving surface, 95th percentile | 5.7 mm | 2.7 mm |
| First impact height error on the shoulder, 95th percentile | 238 mm | 2.8 mm |

Each hop uses its own slope. The calculation follows the wider strip at Flugvöllur and checks the road again where the bend or the slope changes quickly. This remains an approximation. The worst first impact on the shoulder was 4.25 cm off. The geometric check excludes stones outside the mesh when measuring height and does not model occlusion, camera stretch or the opacity of the dust.

## Packaged game

On the M5 Max at 2160 × 1218 Auto, eight drives covered 43,691 frame intervals at 120.0 FPS, p99 9.3 ms, maximum 9.5 ms and none over 20 ms. Retry took 6–13 ms. The rainy descent opened in 433 ms and finished in 2:35.500. The automatic tour peaked at 9.4 ms fully visible and 109.2 ms in a fade. Two sets of 12 launches yielded median waits of 359.5 and 364 ms.

In 96 matched views each at Auto and Performance, the stone and its shadow shared the existing draw. The new shapes added up to 3,648 triangles per frame. All 24 rain and sealed-road controls per setting matched byte for byte. Of 96 repeated Auto captures, 93 matched exactly. The others differed in 194 pixels altogether, by at most two colour levels. The offline gallery passed pointer and keyboard checks from 320 to 1440 pixels wide.

Retry now reuses the four effect buffers and the road heights. In 24 paired Node processes, median CPU time for the spray portion of a first Road 624 retry fell from 3.28 to 0.20 ms. On Brekka it fell from 3.57 to 0.16 ms in 12 pairs. These tests exclude the GPU and the rest of the restart. In a separate four-car CPU test at the airport, the added motion cost about 1.3 microseconds per update. After 384 resets and 12 scene exits, each of 108 tracked GPU resources received one disposal call. None of 192 tracked objects survived forced garbage collection.

TypeScript, the Game Studios runner, 437 standard tests, all 452 with the extended sweep, smoke and 132 matched assisted races passed. Both archives included matching runtime files and controls. The Apple Silicon app and offline Chrome build ran, including ghost retries, two-driver handoffs in rain and simulated pads. The [build notes](packages.md) cover Windows execution and physical controls.

## Repeating the checks

From the repository root with dependencies installed, capture matching camera views and measure the two sets of landings.

```sh
mkdir -p .studio/skitter-reference
git archive cfd05f1 src | tar -x -C .studio/skitter-reference
node scripts/bench-skitter.mjs reference --source=.studio/skitter-reference/src
node scripts/bench-skitter.mjs gravel --compare=reference
node --import tsx scripts/bench-gravel-contact.mjs --source=.studio/skitter-reference/src
node --import tsx scripts/bench-gravel-contact.mjs
```

The pictures and draw counts are in `.studio/skitter-probe/`. Use new labels with `--quality=performance` on both camera commands for the lower setting. For the packaged game, [build the desktop app](../README.md#build-and-test) and run the following separately from screen capture.

```sh
npm run benchmark -- gravel-fleet --tractors
npm run benchmark -- gravel-runway --track=airport --lap --assist
npm run benchmark -- gravel-brekka --track=brekka --lap --rain --assist
npm run benchmark -- gravel-stage --track=road-624 --lap --rain
npm run benchmark -- gravel-grid --grid
node scripts/benchmark-tour.mjs gravel-tour 4 --auto
```
