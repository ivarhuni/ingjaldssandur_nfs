# Sæból and Áin · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

This earlier build used gameplay commit `9409f79`. See the [release checks for the preceding build](release-checks.md) for the earlier design reviews, controller results and benchmark. The two new Photo mode stops bring the valley total to 41, plus each player's vehicle camera.

## Art and terrain

During the first aerial pass, two straight banks projected above the sea and ran around the end of the river. The tidal channel now cuts down into the strand, with the river surface passing below the wave trough offshore. The originally angular joins are rounded by up to three metres. The first eight mapped points still lie inside the channel in all three Sæból circuits. The change uses the [existing IS 50V geometry and habitat references](../docs/landmarks.md#the-beach-at-sæból).

The river carries streaks of foam downstream. In the bay, an advancing swell leaves a thin reflective film behind it. Both shaders share the same noise texture and pause-aware clock. On shore the warm pale sand has short wind ripples, interrupted high-water marks and a scattering of brown wrack and shingle. The ripple scale, swell and individual objects are artistic choices. No photos are used as game textures.

The shoreline check used three 1600 × 900 captures of the WebGL stage at the beach, waterline and estuary. A separate motion check compared ten 0.1-second steps at the waterline facing into the moon. Matching the key-light reflection on either side of the wet edge reduced sharp back-and-forth changes from 359 pixels to 3 in 4,515,840 comparisons. The check counted changes above 210 summed RGB levels in both directions. Paused frames matched. The developer captures and motion logs are under `.studio/coast-shipping/` and `.studio/coastwater/`.

## Performance and checks

The packaged Apple Silicon game ran in the background at Auto quality with an isolated profile, an Apple M5 Max, ANGLE Metal and a 2160 × 1218 drawing buffer. In three 24-second starts using W and Shift, none of 8,641 animation-frame intervals exceeded 20 ms. These are browser animation timestamps. Physical presentation latency, other machines, Windows runtime and the user's wheel and pads remain unverified.

| Track and car | Light | Click to HUD | Average FPS | 99th percentile | Longest frame | Retry |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Brekka · CX-30 | Aurora | 558 ms | 120.0 | 10.1 ms | 10.4 ms | 16 ms |
| Flugvöllur · 135 Redline | Sunset | 398 ms | 120.0 | 10.2 ms | 10.4 ms | 22 ms |
| Sæból · 240 Estate | Daylight | 534 ms | 120.0 | 10.2 ms | 10.4 ms | 15 ms |

A second run in the 240 Estate measured a complete Sæból lap, including the late bend closest to the beach. Over 85.17 seconds from the start sample to the lap counter rolling over, the game averaged **120.0 FPS**. The 99th percentile was 10.2 ms and the longest frame was 10.4 ms. The last 20% of the course contributed 2,271 intervals with a 10.3 ms maximum. The full lap stayed at 2160 × 1218. There were no page errors.

Repeat with `SECONDS_PER_TRACK=24 npm run benchmark -- shoreline` and `npm run benchmark -- shoreline-lap --lap --track=saebol`. The frame intervals and split offsets are in `.studio/shoreline.json` and `.studio/shoreline-lap.json`. The lap runner also accepts `--track=brekka` or `--track=airport`. Omitting the track runs all three.

- TypeScript and Vite passed. The Game Studios runner logged 126 passes. The extended suite logged 137 passes including 3,168 simulated races, with no skips.
- A separate placement check covered 97,794 detail vertices on the three coastal circuits. None were in water or a farmyard. Minimum road-edge clearance was 18.77 m. The final geometry log is in `.studio/strand-geometry.log`. The shore detail uses under 816 kB of additional geometry per coastal scene, with no geometry generated per frame. The eight inland circuits skip it.
- Chrome completed two laps of Brekka, took a photo and retried. The offline HTML completed both Pass & play turns with handoff, ghost and rematch.
- The packaged Mac app passed the normal Flugvöllur run. An additional sunset drive at Sæból reached all six landscape presets from the pause menu, returned to the race and accelerated. Screenshots are in `.studio/mac-coast/`.
- Both ZIPs passed integrity checks. The Mac app passed strict deep code-signature verification with its ad hoc signature. The Windows executable, SDL3 and Koffi were checked as x86-64 PE binaries. The Windows package remains unsigned.

## Local SHA-256 hashes

```
9a8d31d5e528a3ea412750f4ff2372b4508ebc654f106c95a63ee32354809ade  release/need-for-sandur-darwin-arm64.zip
d0fe9b626326ee90d49d447d86efe342e2cbf164ddf26f776a9754b50ff7f26a  release/need-for-sandur-win32-x64.zip
81ce9468c1710336168c7699d3fba108e306cf5ec9ef8157014bcff7ad49291e  release/need-for-sandur.html
```
