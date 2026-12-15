# Lamplight · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Current packages](packages.md)

## Try it from the driver’s seat

**Samkomuhúsið in Rain** · Take the green **1989 Volvo 240 Estate** out on Street. Pause and choose **Photo mode**. Look down the road in front of the car for two long gold streaks. Resume and brake going into the first bend. The lowest pair of red lamps lights up the water behind the tyres.

**Flugvöllur in Rain** · Take the dark red **Mazda CX-30**, use Turbo for the film setup or Rally for the screenshots, and keep Motion on. At speed, hold boost for half a second, then lift. The blue jets turn amber. Watch the road and spray between the exhaust tips. With Motion off the blue flame fades without the amber pulse.

**Brekka under the aurora** · Try the **135 Superstock** on gravel. A car catching you from behind lights up the dust you left in its path. Move to **Sæból** in Rain to see the 135 Redline braking in a pack. All five Massey Ferguson builds keep their red paint.

## What changed

- The previous spotlight turned toward a point on the course. It could cast a third white reflection between the headlamps. Two dipped beams now start at the actual lenses, follow the car through a slide and rise and fall with the suspension. The rain streaks and thin mist use the same directions. The driver still has light in bumper view.
- When the Volvo pulls up behind the Mazda, look for the warm patch sliding across the number 30. The closest well-aligned pair of headlights can reflect in the paint and windows. Each car samples one pair at a time. Light from a third car can pass through an intervening car because these lights have no individual shadow maps. Solo events skip the extra paint calculation.
- The lamps, wet road, loose gravel and airborne spray use the same brake and exhaust timing. The brake switch still changes instantly. A cold restart clears the residual light. There are no changes to handling, controller mappings, records or [the geography](../docs/geography.md).

## The light that remains

At 50 milliseconds after the driver released boost, the original road had already gone dark beneath a still-visible flame.

The table gives the average extra brightness on a fixed patch of road. Values are displayed luma on a 0–255 scale. Each figure compares the complete picture to the same frame with just the extra brake and exhaust light disabled on the road. The sky, tail lamps, flame and spray stay in both images. The earlier build measured **zero** on all four surfaces at both release times.

| Car and setting | Brake held | 50 ms after brake | Boost held | 50 ms after boost | 133 ms after boost |
| --- | ---: | ---: | ---: | ---: | ---: |
| CX-30 · Flugvöllur, Rain | 8.77 | 2.89 | 16.05 | 17.75 | 8.13 |
| 135 Superstock · Flugvöllur, Aurora | 3.02 | 1.04 | 2.76 | 3.31 | 1.12 |
| Volvo 240 · Samkomuhúsið, Rain | 14.32 | 7.41 | 19.99 | 23.48 | 10.79 |
| CX-30 · Samkomuhúsið, Aurora | 8.59 | 2.65 | 7.28 | 9.80 | 3.58 |

The orange flash briefly registers brighter than blue. By 400 ms all four returned to zero. The camera, sky, surface and vehicle position stayed fixed while the lamp and suspension animations advanced at 60 Hz with the wheels turning at 34 m/s. The Brekka comparison stages a separate pass at three distances. These controlled exposures make small changes visible. The pictures with a race HUD come from live drives in the Mac app.

## Installed game

The Apple M5 Max ran the packaged game in the background at 2160 × 1218 on Auto. These are intervals between display callbacks during play. Menu and loading times are separate. Results can differ on other hardware.

| Drive | Intervals | Mean FPS | p99 | Longest | Over 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Seven 14-second road car starts | 11,763 | 120.00 | 10.2 ms | 10.4 ms | 0 |
| Samkomuhúsið, CX-30 lap under the aurora | 8,528 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Hraun, assisted Redline lap in Rain | 7,023 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Flugvöllur, Redline lap at sunset | 8,829 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Sæból, Volvo 240 lap in Rain | 10,221 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Road 624, full descent in Rain | 18,942 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| All 12 drives | 65,306 | 120.00 | 10.3 ms | 10.4 ms | 0 |

The wet descent finished in 2:35.032. In the seven short starts, the time from selecting Race to seeing the HUD ranged from 361 to 558 ms. Retry took 20–30 ms.

Seven additional drives on High produced 98 captures, including the Volvo braking at Samkomuhúsið. The tests exercised garage, photo, boost, lift, brakes, retry and return to the menu across all four skies. The timing runs above were separate.

To see the cost below the display limit, a second test rendered four moving cars at 2160 × 1218 on High in Chrome without a frame cap. The Volvo at Samkomuhúsið in Rain went from **1.38 to 1.45 ms** per render. The Superstock at Brekka under the aurora went from **1.26 to 1.30 ms**. Each figure is the median of 21 timed blocks of 42 frames across three runs per build, with a framebuffer read at the end of each block. The test isolates rendering and excludes game input, race simulation, HUD and display pacing. Small differences can reflect run-to-run variation.

## Film

*Lamplight* follows the 240 Estate at Samkomuhúsið, the 135 Superstock at Brekka and the CX-30 at Flugvöllur. The 120 Hz simulation drove the same game renderer on High at 2880 × 1620. The six custom cameras and the original 180 BPM score *Ignition colours* are specific to the film.

All 720 poses matched the sound edit. The engine mix follows the simulation, with estimated revs for the other cars. The three release sounds peak within one frame of the amber flash. The local 1080p60 file decoded to 720 distinct frames, with stereo AAC at 48 kHz, −13.7 LUFS and −2.0 dBTP. Sound checks were numerical. No audible playback was used.

## Repeating the checks

The game code is at `fc8678d` and the [capture script](../scripts/bench-lights.mjs) is at `f4524c0`. From this checkout with dependencies and Chrome installed, use a fresh scratch directory to compare with `ad530ca`.

```sh
mkdir -p .studio/lamplight/base
git archive ad530ca src | tar -xf - -C .studio/lamplight/base
node scripts/bench-lights.mjs earlier --source=.studio/lamplight/base/src
node scripts/bench-lights.mjs current --compare=earlier
```

Each run writes images and `submissions.json` under `.studio/lamplight-probe/`. Use distinct labels and the same `--quality=high` or `--quality=performance` for both halves of another comparison. Across 70 views per quality, Auto, High and Performance matched their earlier camera poses, road polygons, draw counts, shadow submissions and triangle counts. The extra lighting costs shader work even when the amount of geometry stays fixed.

```sh
npm run check
npm run studio:test
npm test
SANDUR_RACE_SWEEP=1 npm test
npm run smoke
npm run package:desktop
npm run check:mac -- --rain
npm run check:portable
npm run benchmark -- fleet --roadcars
npm run benchmark -- hall --track=vonarland --lap
npm run benchmark -- hraun --track=hraun --lap --rain --assist
npm run benchmark -- runway --track=airport --lap
npm run benchmark -- wagon --track=saebol --lap --rain
npm run benchmark -- stage --track=road-624 --lap --rain
```

## Local packages

These results and hashes describe `fc8678d`. The download links now open the [current game builds](packages.md).

The TypeScript check, Game Studios web runner, 334 standard tests and 349 extended tests passed. The web smoke test finished a three-lap race at Brekka. The single-file game completed the default two-driver match and two more in Rain, with and without Corner assist. The Road 624 ghost retries, farm tour and simulated gamepad checks passed offline.

The Apple Silicon app ran and passed strict ad hoc signature verification. The unsigned Windows package contains the x64 executable, SDL3 library and Koffi bridge. Both ZIPs passed integrity checks. All 28 game and desktop files and the three reference documents matched the local build in both archives.

This Mac returned `[Errno 8] Exec format error` when asked to launch the Windows executable. SDL reported `Physical SDL joysticks []`. Windows gameplay and hands-on checks with a pad, wheel, pedals or clutch remain unverified.

| Local file | SHA-256 |
| --- | --- |
| Apple Silicon | `164e46be14b290b3161d6ba4bd27139bed549bfa474c3535fc36a651c6c76d1e` |
| Windows x64 | `bd46081fc6d60c5104b85657cd900d61c1117cfc583810b4c3807fc681668ec9` |
| Portable HTML | `6a2d1aa3663c98f68c422bc9d148709bd351f42061efd6ed52706b10c202fd71` |
