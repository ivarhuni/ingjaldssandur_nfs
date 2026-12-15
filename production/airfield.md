# Flugvöllur · 12 December 2026

> Historical build report · [Current roads, signs and tractor cabs](countryside.md) · [Current play guide](../docs/play-guide.md)

This earlier release used commit `1b11d2f`. The preceding [coastal build](shoreline.md) covers the mouth of Áin and Sæból beach. See the [airport field notes](../docs/airport.md) for maps, aerial views and the distinction between mapped and invented features.

## Driving north

The opening straight is still 24 m wide. Damp wheel paths run through warmer gravel. Grass creeps further across the northern part of the strip. Along the shoulders a shallow wedge of stones and grass replaces a visible dark step. On the left, the road and Ástún lane now use the same geometry as the survey lines on the atlas. The road crosses the stream south of the strip on a short earthen shoulder. The shoulder profile, drainage bands, mowing pattern, fences, bales and yard details are artistic interpretations.

The orange and white windsock is temporary race equipment. Its sleeve curves under gusts, twists and folds towards the narrow end and stays attached at the mouth. The shadow uses the same deformation and time source. In an isolated Chrome test the paused image repeated exactly. The fabric moved in all 80 subsequent 1/30-second intervals. The shadow material was released when the visible cloth was disposed.

## Rendering checks

- The placement check covered 47,820 verge vertices and 2,070 downward rays over all 46 beacon bases. Minimum lateral offset was 12.19 m. Even at maximum modeled sway, the grass tips stayed clear of the strip. All supports remained above the new edge surface.
- The strip detail uses about 953 kB of vertex and index data. Its median construction cost on warm terrain was 3.74 ms. Across 1,356 simulated chase views the shoulder and plants added a median of one draw call and a maximum of three. The field and lane mask is a shared 512 × 1536 two-channel array, with a separate disposable GPU texture for each active world.
- In 33 matched WebGL captures spanning three lights, the combined airfield changes added one or two draw calls and between 16,744 and 22,484 submitted triangles per scene. Close-ups of the shoulder and windsock, both runway approaches and views from Ástún, Sæból and Samkomuhúsið were checked. Scratch captures and logs are under `.studio/field-before/`, `.studio/field-shipping/`, `.studio/field-final-other/`, `.studio/mac-airfield/`, `.studio/field-*.log` and `.studio/sock/`.

## Tests and packages

TypeScript and Vite passed. The Game Studios web runner logged 130 passes. The extended suite logged 141 passes with no skips, including 3,168 simulated races. Chrome completed Brekka and retried. The portable HTML completed a two-driver match offline, including the handoff, ghost and rematch.

The packaged Mac app exercised course and garage selection, input, photo mode, resolution settings and resume. A separate race with the red 135 Redline passed 211 km/h, visited all four airfield photo presets and returned to driving. Both ZIP integrity checks and the Mac ad hoc signature check passed. The Windows executable, SDL3 and Koffi were checked as x86-64 PE binaries. Windows remains unsigned and untested at runtime. Physical controllers were not tested in this iteration.

## Packaged performance

The Apple Silicon app ran in a hidden window on an M5 Max with ANGLE Metal, a fresh profile and Auto quality. These are animation-frame timestamps. They do not measure display latency or performance on another computer.

The 135 Redline completed a full lap of Flugvöllur at sunset. From launch to the lap counter changing, the sample covered 73.58 seconds and 8,830 frame intervals. The average was **120.0 FPS**. The 99th percentile was 10.3 ms. The longest frame was 10.4 ms. No downscaling or page errors occurred. The first tenth, which includes the first pass by the windsock, had the same maximum. Retry took 21 ms.

Repeat with `npm run benchmark -- airfield-lap --track=airport --lap`. The raw intervals and distance markers are in `.studio/airfield-lap.json`. The three 24-second checks below used `SECONDS_PER_TRACK=24 npm run benchmark -- airfield-sample`, logged in `.studio/airfield-sample.json`.

| Course and vehicle | Sky | Click to HUD | Average FPS | 99th percentile | Longest frame | Retry |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Brekka · CX-30 | Aurora | 526 ms | 120.0 | 10.3 ms | 10.4 ms | 22 ms |
| Flugvöllur · 135 Redline | Sunset | 403 ms | 120.0 | 10.3 ms | 10.4 ms | 24 ms |
| Sæból · 240 Estate | Day | 471 ms | 120.0 | 10.3 ms | 10.4 ms | 25 ms |

The three shorter runs stayed at 2160 × 1218. None of their 8,643 frame intervals exceeded 20 ms.

## Local SHA-256 hashes

```
970d7f4d7e6afaadef5dcbc0be7df5a4fe0adfb26c6016ff8ba840e47b400743  release/need-for-sandur-darwin-arm64.zip
4f8b6d8212f346733045858a1714ae3332bfc56c2b2c23448707c83e3c2b174d  release/need-for-sandur-win32-x64.zip
18fb8bf0eab89282832b4f929aac3a17b355ce4174941d67cb3c2f66113baba7  release/need-for-sandur.html
```
