# Faster starts and Valley tour cuts · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

[Rain](rain.md) · Game commit `d05083f` · [Play locally](../README.md) · [Redline release notes](redline.md)

The game now uses short bursts of spare menu time to prepare the selected course and both maps. You can press **Quick race** immediately. The loading screen finishes the remaining work on that same course. The tour builds the next elevation grid while the current camera moves. The cars, handling, clock and course layouts are unchanged.

## Race starts

These tests ran in the packaged Apple Silicon app on an M5 Max, in a background window at Auto, 2160 × 1218. We compared the [135 Redline build](redline.md) at `4914ba6` with the new package. For each of three runs per course, we reloaded the app page, waited for fonts, spent 1.4 seconds in the menu and measured from the start click until the game entered the race screen. Results are medians. The countdown comes after this measurement.

| Course | Car | Earlier | Current |
| --- | --- | ---: | ---: |
| Brekka | Mazda CX-30 | 438 ms | 281 ms |
| Flugvöllur | 135 Redline | 463 ms | 294 ms |
| Háls | Volvo 240 Estate | 513 ms | 274 ms |
| Road 624 | Mazda CX-30 | 469 ms | 299 ms |

Starts immediately after opening the app can take longer. Hardware and driver shader caches also matter. In one development run the first switch to Áin took 666 ms and the linked race took 1,008 ms. Repeating that test in another process gave 183 ms and 214 ms. The package results below include each first visit.

## Valley tour

The manual test uses 16 presses of the left and right arrows over four alternating loops. The clock starts at keydown. Once the next view has rendered and the fade is clear, the test inserts a WebGL fence and checks its completion on subsequent animation frames. This includes GPU work and callback scheduling. It does not measure a physical display or controller.

| Manual navigation | Earlier | Current |
| --- | ---: | ---: |
| Median across all four views | 257.6 ms | 49.6 ms |
| Slowest view change | 340.9 ms | 174.2 ms |
| Largest gap between callbacks | 315.3 ms | 158.4 ms |
| Linked race at Sæból, one launch | 281.5 ms | 207.7 ms |

After reloading, we also let the tour run on its own for one loop. The fade hides most of the loading pause. The table shows the longest frame interval around each cut, including the frames just before and after the title changes.

| Incoming view | Earlier | Current |
| --- | ---: | ---: |
| Þorsteinshornið | 342.0 ms | 66.7 ms |
| Áin | 268.2 ms | 108.4 ms |
| Sæbólsvík | 258.5 ms | 73.4 ms |
| Brekka | 266.1 ms | 67.9 ms |

With the fade completely clear, both builds recorded 3,964 frames with a 99th percentile interval of 10.3 ms and maximum of 10.4 ms. The four packaged midpoint screenshots matched the earlier JPEG files byte for byte. [Tour cameras and location references](valley-tour.md) cover all four views.

The faster cuts cost memory. After the fourth manual loop the app reported a renderer working set of 436 MiB, up from 345 MiB. The GPU process reported 160 MiB, up from 148 MiB. One 3D scene is active at a time. The tour keeps four CPU terrain grids and the first set of materials for each stop so they can share compiled shaders. It disposes textures, shadow maps and geometry at each cut. Closing the tour releases the extra grids and materials. In a separate Chrome test, two cycles of twelve cuts each returned to zero scene geometries, one environment texture and one program on exit.

## Rendering checks

The biggest CPU costs were rebuilding the elevation grid, looking for distant water when placing roadside objects, recomputing terrain normals and recompiling common shaders. Local lookups now check only the segments that can change a placement decision. The exact distance query remains available for sound and scenery. The height sampler reads the same triangle indices used to render the road shoulders, farmyards and mountain edges.

- On all 12 courses the new positions, material channels, terrain indices and section partitions matched the old generator. All 3.6 million sampled elevations agreed exactly, including negative coordinates and cell boundaries.
- The two shaded map layers matched across 11,336,064 raw RGBA bytes. In software-rendered Chrome at a CSS size of 819 × 727 and device scale 1, the median first draw after preparation took 24.4 ms for Road 624 and 6.0 ms for the circuit map. Earlier draws took 57.75 ms and 35.2 ms respectively. Each sample group had eight runs.
- We compared seven chase positions on each of the 12 courses at 1280 × 720. All 84 camera and shadow draw counts and triangle totals matched. The shutter draws a second scene, so the counting script now adds both passes. Previously its empty shadow pass erased the main scene's count.
- The initial comparison caught a height error under the [Álfadalur cellar](../src/farm-props.ts). Two corners fell a fraction north of the grid origin. Adding the grid offset before rounding moved the probes into the adjacent cell. [The new test](../test/terrain-draft.test.ts) covers both sides of these seams. After the correction, scenery buffers agreed on all 12 routes and the full 84-image run matched the earlier JPEGs byte for byte. An intermediate capture showed small differences on Háls, with at most four levels per channel in the decoded images. Those did not recur on repeat capture.

## Packaged driving

The normal-speed benchmark used a fresh profile and counted the intervals between consecutive animation callbacks. The three circuit samples ran for 14 seconds each. The longer run drove all of Road 624 by keyboard from the HUD and finished in 2:35.339. The speed effect was active during all four tests.

| Run | Intervals | Mean FPS | p99 | Longest | Retry |
| --- | ---: | ---: | ---: | ---: | ---: |
| Brekka · aurora · CX-30 | 1,681 | 120.0 | 10.3 ms | 10.4 ms | 26 ms |
| Flugvöllur · sunset · 135 Redline | 1,680 | 120.0 | 10.3 ms | 10.4 ms | 24 ms |
| Sæból · day · Volvo | 1,680 | 120.0 | 10.3 ms | 10.4 ms | 25 ms |
| Road 624 · sunset · CX-30 | 18,981 | 120.0 | 10.2 ms | 10.4 ms | 16 ms |

## Verification and playback

The Game Studios web runner, TypeScript and all 232 standard tests passed. The extended sweep passed 244 tests. Both ZIP archives passed their integrity checks. The 25 checked assets in each desktop archive matched the built web and desktop code. Strict ad hoc signature verification passed for the Mac app. The executable in the unsigned Windows archive is x64. Running it here returned `[Errno 8] Exec format error` on macOS. The packaged SDL library reported `Physical SDL joysticks []`. The Windows runtime, steering wheel, pedals and physical gamepads still need checks on their target hardware.

The browser tests covered the four tour views, photo export, the linked Sæból race, the speed effect with each quality setting, and simulated DualSense, DualShock 4 and Switch Pro gamepads. Both the web build and the offline file survived quick track changes followed by a start at Álfadalur, a photo of the cellar, a return to the race and acceleration past 85 km/h. The two exported photos matched. The full Brekka race, two-driver ghost rematch and saved Road 624 splits also passed during integration, before the last terrain edge correction.

Run these checks from the repository root after building the desktop packages. The launch test and tour test write measurement files under `.studio/`. All tests use isolated data directories.

```sh
npm run benchmark -- launches --grid
node scripts/benchmark-tour.mjs valley 4 --auto
npm run benchmark -- circuits
npm run benchmark -- descent --track=road-624 --lap
node scripts/bench-scenes.mjs --pictures
```

## Local SHA-256 checksums

```text
9ede6af0f8930a36e207e167b682b33b0294319221e7ca4476995099fa34f79e  release/need-for-sandur-darwin-arm64.zip
a14447a17389e212f64868a7b366dcbd3dbc2c6310e1a5c86e07543be950058f  release/need-for-sandur-win32-x64.zip
a6b5226b6201f4f5110881962bded30471dc995d179e5ac2fb39c6a08cf7f85c  release/need-for-sandur.html
```
