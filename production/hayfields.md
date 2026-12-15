# Hayfields · From Sæból to Háls

> Historical build report · [Current play guide](../docs/play-guide.md)

[Start playing](../README.md#start-playing) · [Flight, photographs and maps](../docs/hayfields.md) · [Current builds](packages.md)

## Three places to look

Choose **Track map → Sæból → Sunset**. Pause, open **Photo mode** and go four steps right to **The three farms**. Follow the long rows past the church. The last passes turn along the edge. Across the lane, the direction changes.

On **Brekka**, take the red Mazda into the first right turn. The taller grass leans in the wind and the pale tips catch the light. Short, folded leaves give way to broken gravel at the shoulder. Watch for the rough green banks on the climb.

At **Hraun**, go right twice in Photo mode to **Both banks**. Look along the bend in Áin for the last few cut strips. At **Ástún** and **Flugvöllur**, the same two steps show the other end of the valley.

We checked six views from the packaged Mac game and two low camera angles showing the stems against the road.

## The field map

[![Hayfield directions, the old airstrip and the 11 course locations along Áin and Road 624](../docs/images/hayfields/plots.svg)](../docs/images/hayfields/plots.svg)

Read from the coast on the left towards Háls. The dots locate the sites that give each circuit its name. The lines show mapped roads and tracks. Many parts of the [racing routes](../docs/tracks.md) are fictional.

The 46 coloured patches are estimates. The [field notes](../docs/hayfields.md) show what the 2022 flight, aerial imagery and a 2021 plan support. The mowing directions, exact edges and mix of seasons are interpretations. The faint marks near Brekka trace former ditches. Their present condition is uncertain.

The [map generator](../scripts/map-hayfields.ts) draws the same polygons used by the renderer, with [25 m contours from ÍslandsDEM](../docs/elevation.md), [IS 50V water and shorelines](../docs/landmarks.md), the [landing strip](../docs/airport.md) and [mapped sites and roads](../docs/geography.md). Adapted from Náttúrufræðistofnun data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The map hatching shows direction. Individual row widths vary in the game.

## Performance

The packaged Mac app ran on an Apple M5 Max at 2160 × 1218 on Auto in the background. Each long run covers a full lap or the entire descent. The intervals measure the time between display callbacks during play. They exclude menus, loading and retries. Results can differ on other devices.

| Drive | Intervals | Mean FPS | p99 | Longest | Over 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sæból, 240 Estate, Daylight, assisted | 6,833 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Sæból, 240 Estate, Rain, assisted | 6,833 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Sæból 1, red 135 Redline, Sunset, assisted | 6,492 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| All five red 135 builds, 14 seconds each | 8,404 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| CX-30, 135 Redline and 240 Estate in Rain, 14 seconds each | 5,040 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Hraun, red 135 Redline, Rain, assisted | 7,023 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Flugvöllur, red 135 Redline, Sunset | 8,830 | 120.00 | 10.3 ms | 10.5 ms | 0 |
| Road 624, full CX-30 descent in Rain | 18,977 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| All 14 drives | 68,432 | 120.00 | 10.3 ms | 10.5 ms | 0 |

The Mazda finished Road 624 in 2:35.307. Time from selecting Race to the HUD ranged from 373 to 475 ms with a median of 431 ms. Retry took 20–30 ms in the eight short runs.

### Entering the valley

In a separate set of twelve launches across Brekka, Flugvöllur, Háls and Road 624, the time from Race to HUD ranged from 350 to 405 ms. The median was 366.5 ms. The longest menu interval was 10.4 ms.

The Valley tour still pauses briefly when changing stops. The table shows the time from pressing the arrow key to completing the first frame. Each row uses a fresh game profile and four loops with alternating directions.

| Build | First Þorsteinshornið | First Áin | First Sæbólsvík | Back to Brekka | Later median | Later peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Gables | 133.3 ms | 155.6 ms | 289.1 ms | 57.6 ms | 56.2 ms | 57.9 ms |
| Hayfields, first pass | 181.2 ms | 339.8 ms | 197.2 ms | 74.7 ms | 82.9 ms | 99.2 ms |
| Hayfields, final | 147.8 ms | 155.6 ms | 179.6 ms | 47.7 ms | 57.25 ms | 66.2 ms |

In the final automatic loop, the longest interval during a fade was 133.4 ms. With the picture fully visible, the peak was 10.4 ms across 3,964 intervals. These transitions happen outside racing.

During early testing, changing locations repeatedly took longer than expected. The new banks wrote matrices and colours into growing JavaScript arrays while the rest of the verge used typed arrays. Giving the banks two reusable typed buffers also sped up subsequent verge construction. Each patch keeps only its own populated section.

Nine interleaved measurements per version in Chrome with graphics disabled timed terrain activation, verge, shore and banks together. Median CPU time at Sæból dropped from 86.5 to 70.4 ms, at Háls from 142.1 to 111.3 ms and on Road 624 from 159.2 to 127.1 ms. These figures exclude rendering and the rest of the load. The comparison across 12 routes and four skies matched all 4,351,456 bytes of matrices and colours for 57,256 bank clumps. Each patch kept its position and the distance at which it fades out.

### What the grass costs

The game prepares a 512 × 2,048 field texture in short slices in the menu and finishes any remaining rows on launch. Each pixel covers two metres on each axis of the sheared grid. It carries the distance from the edge, row direction, colour and strength of the cut. The 4 MiB base texture stays the same across tracks. The runway approach uses one fewer texture channel, saving 768 KiB before mipmaps. Fine marks on the turf and the roadside seed heads add 128 KiB each over the previous build.

The long rows stay fixed while highlights travel with the wind. Fine detail fades as more ground fits inside a screen pixel. The grass on the shoulders uses the existing positions of the stones and stems. The cut banks and the gardens add more clumps only where they can be seen up close. A separate shadow pass follows the stems as they bend. Fine tips can still shimmer at some angles.

The comparison against `a92252e` used the same 108 views on both Auto and Performance. Camera positions, race states and weather matched in each pair. Counts include both the camera and shadows where enabled. After the loading fix all 216 JPEG files matched the first Hayfields pass byte for byte, with the same draw and triangle counts.

| 1280 × 720 | Extra draws, median and range | Extra triangles, median | Change in total triangles |
| --- | ---: | ---: | ---: |
| Auto · 40 driving frames | 1 (0–3) | 1,257 | +0.217% |
| Auto · 28 Photo views | 0 (0–0) | 1,248 | +0.100% |
| Auto · 40 low views | 0 (0–0) | 0 | +0.074% |
| Performance · 40 driving frames | 1 (0–3) | 1,257 | +0.287% |

The low views also check wind. The paused pairs matched exactly in all four skies on both settings. Advancing only the world clock by one tick, then to half a second, changed the lower half of every scene. That region includes other scenery. Separate garden checks isolated the motion of the tufts beside the houses.

## Repeating the checks

TypeScript, the Game Studios web runner, 396 ordinary tests and 411 tests with the extended race sweep passed. The smoke race finished at Brekka. The packaged Mac checks covered the garage, controls, course selection, live driving, camera, Photo mode, graphics settings, pause and return. Seven additional High runs captured 206 frames across all four skies, including braking, retry and the red paint locks. No page or WebGL errors were reported.

The portable game passed two-driver handoffs and rematches, ghosts, separate records, standard and assisted Road 624, Rain, Redline, farm views, the Valley tour and simulated DualSense, DualShock 4 and Switch Pro inputs. The offline comparison passed image, keyboard, pointer and layout checks at widths of 320, 390, 890 and 1,440 pixels.

```sh
npm run check
npm run studio:test
npm test
SANDUR_RACE_SWEEP=1 npm test
npm run smoke
npm run package:desktop
npm run check:mac -- --rain
npm run check:portable
node scripts/check-pads.mjs --portable
node scripts/check-farms.mjs --portable
node scripts/check-assist.mjs --portable
node scripts/check-duel.mjs --portable --assist --rain
node scripts/check-descent.mjs --portable --assist
node scripts/check-tour.mjs --portable
node scripts/benchmark-tour.mjs tour 4 --auto
npm run benchmark -- grid --grid
npm run benchmark -- coast --track=saebol --lap --assist
npm run benchmark -- storm --track=saebol --lap --rain --assist
npm run benchmark -- sun --track=saebol-1 --lap --assist
npm run benchmark -- fleet --tractors
npm run benchmark -- rain --rain
npm run benchmark -- hraun --track=hraun --lap --rain --assist
npm run benchmark -- runway --track=airport --lap
npm run benchmark -- stage --track=road-624 --lap --rain
```

To repeat the comparison from gameplay commit `be70986`, run these from the repository root. The captures and camera data go in `.studio/hayfields-probe`. For a quick check add `--sky=day --track=brekka` to both sides of a comparison.

```sh
mkdir -p .studio/hayfields/reference
git archive a92252e src | tar -x -C .studio/hayfields/reference
node scripts/bench-hayfields.mjs earlier --source=.studio/hayfields/reference/src
node scripts/bench-hayfields.mjs later --compare=earlier
node scripts/bench-hayfields.mjs earlier-fast --source=.studio/hayfields/reference/src --quality=performance
node scripts/bench-hayfields.mjs later-fast --compare=earlier-fast --quality=performance
node_modules/.bin/tsx scripts/map-hayfields.ts
```

## Local packages

These measurements and hashes describe `be70986`. The download links open the [current packages](packages.md).

Both ZIPs passed integrity checks. All 28 game files and seven checked references, including the field notes, matched the working build in each package. The Apple Silicon app ran and passed strict ad hoc signature verification.

The unsigned Windows executable, SDL3 and Koffi bridge were identified as PE32+ x86-64. The Windows launch attempt on this Mac returned `[Errno 8] Exec format error`. The device scan returned `Physical SDL joysticks []`. Windows gameplay and physical gamepads, wheel and pedals remain unverified.

| Local file | SHA-256 |
| --- | --- |
| Apple Silicon | `7312a2d37b32a94c749540d94ecb0921baa3f3c3a6fde59add63493582612df6` |
| Windows x64 | `0100bdcb24a3972d3e333f7968780edae7d458dc70e24b7f965525b3c7e1758c` |
| Portable HTML | `0b6be3981cc73e6936fc9593ff6f9d2b87d88ff86afeffe37d6ed366cdf0a64e` |
