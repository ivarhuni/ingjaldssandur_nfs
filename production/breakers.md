# Breakers · Sæbólsvík

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Current packages](packages.md)

## Drive the coast

Choose **Track map → Sæból → Daylight**. Take the red CX-30 with the Street setup and switch on **Corner assist**. Hold W from the start. Around 44 seconds into the lap, the road drops away and you can see across Önundarfjörður. Follow the orange chevrons into the long right turn. Look left as you accelerate past the white sand.

These are frames from one uninterrupted run in the packaged Mac game. For a different line of sight, try **Sæból 1** in the red **135 Redline** at Sunset and press C for Wide chase.

Pause at Sæból, open **Photo mode** and go left twice from the car for **Sauðanes**. Go left once more to see where Áin meets the sea. H hides the controls. To see the waves in motion without driving, use the **Sæbólsvík** stop on the main menu’s **Valley tour**.

## Reading the shoreline

The earlier view from the bend was open water all the way across. [Ólafur Kr. Ólafsson’s seaward photograph](https://www.flickr.com/photos/olafur/6006674538/in/album-72157627344305752) shows the low tip of the cape leading into a near-level cliff. In [the view across Áin](https://www.flickr.com/photos/olafur/6006134111/in/album-72157627344305752) the near headland cuts across the farther one. The [terrain and bearings](../docs/far-coast.md) come from [ÍslandsDEM v1.0](https://gatt.natt.is/geonetwork/srv/api/records/e6712430-a63c-4ae5-9158-c89d16da6361?language=eng). The silhouette moves with the car.

The cape begins just east of north. Across 258 bearings from the beach preset, the median difference in apparent skyline height between the game mesh and the 10 m source was **0.023°**. The largest was **0.238°**. The mesh ends at 13.6 km. High cameras can reveal that limit. The bands of rock, vegetation, snow and haze are artistic choices.

[Anna Soffía Óskarsdóttir’s western view](https://www.flickr.com/photos/anna_soffia/9534424787/) shows gaps between the breaking crests. [Laura Alice Watt’s close view](https://www.flickr.com/photos/lawatt/53063436637/) shows the sheen left on the sand behind the foam. In [Ervin Drives Around’s footage at 11:31](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=691s), the water looks steel grey under cloud. The game uses these observations alongside the [mapped shore habitats](../docs/landmarks.md#the-beach-at-sæból). Wave height, timing, colour and the final course of Áin across the sand are interpretations. No reference photography or footage is bundled.

## The film

Four takes cover the water by Sauðanes, the daylight chase at 1,800–1,918 m, the rising sunset camera at 1,960–2,132 m and a final pass along the wet sand under the aurora. The drive uses the game’s 120 Hz simulation and Corner assist. The opening, sunset and closing cameras were made for the film.

The soundtrack follows the car’s throttle, revs, gears and speed. The extra stereo surf follows the shoreline, the game’s wave equations and the changing camera angle. The spray and the original instrumental *Borrowed Light* were synthesized for this cut. All 900 picture poses matched the sound log. The render used 96 checked source modules. All 900 decoded frames were distinct at 1920 × 1080 and 60 FPS. The 48 kHz stereo AAC measured −14.0 LUFS integrated and −2.1 dB true peak. No listening check was performed.

## Performance

The packaged Mac app ran on an Apple M5 Max at 2160 × 1218 on Auto in the background. Each long run covers a full lap or the entire descent. The intervals measure the time between display callbacks during play. They exclude menus, loading and retries. Results can differ on other devices.

| Drive | Intervals | Mean FPS | p99 | Longest | Over 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sæból, 240 Estate, Daylight, assisted | 6,834 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Sæból, 240 Estate, Rain, assisted | 6,833 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Sæból 1, red 135 Redline, Sunset, assisted | 6,492 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| All five red 135 builds, 14 seconds each | 8,402 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| CX-30, 135 Redline and 240 Estate in Rain, 14 seconds each | 5,041 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Hraun, red 135 Redline, Rain, assisted | 7,023 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Flugvöllur, red 135 Redline, Sunset | 8,828 | 120.00 | 10.3 ms | 10.5 ms | 0 |
| Road 624, full CX-30 descent in Rain | 19,004 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| All 14 drives | 68,457 | 120.00 | 10.3 ms | 10.5 ms | 0 |

The Mazda finished Road 624 in 2:35.541. Time from selecting Race to the HUD ranged from 397 to 675 ms with a median of 438 ms. Retry took 19–27 ms in the eight short runs.

The last fifth of the Sæból lap includes the turn down to the water. In both Daylight and Rain that section recorded 1,323 intervals at 120 FPS with a 10.3 ms p99 and a 10.4 ms maximum. The same part of the Sæból 1 lap recorded 1,525 intervals with the same timing figures.

A separate test waited 1.4 seconds in the menu before each of twelve launches. The median time to the HUD was 370.5 ms, from 335 to 562 ms. Across 16 manual changes of the Valley tour, median time to the visible frame was 57.7 ms. The Sæbólsvík stop took 61.9 ms at the median. The slowest manual cut was the first visit to Áin at 356.8 ms. Repeating all 16 changes in another process gave a 57.7 ms median and 179.7 ms maximum. One automatic tour had a 10.3 ms p99 outside fades and a 109.2 ms maximum including scene changes.

### Rendering costs

- We sampled 35 positions on each circuit and 111 along Road 624 in the daylight chase camera. At 960 × 540, toggling the far mesh changed more than 4,000 pixels by over 16 levels in at least one view on each of eight routes. Those routes are Sæból, Sæból 1, Sæból 3, Ástún, Samkomuhúsið, Álfadalur, Flugvöllur and Road 624. The other four circuits skip the mesh. The sample covers the road camera and leaves other possible views unmeasured.
- One draw submits the 11,486-triangle far shore. The water uses the sky already captured for the car paint, a local ridge lookup and a 181-sample skyline. The coastal tour takes its own sky sample on entry. The reflections approximate the mountains, omit nearby obstacles and can soften the eastern edge. The sky capture stays fixed as the waves move.
- Against `55a5b77`, the 24 matched driving frames at Sæból averaged three extra draw calls and 17,504 extra submitted triangles per frame, including shadows. That is a 2.60% increase in triangles. Across all 56 views the increase was 3.01%. These counts cover everything in the update, including the wires.
- The four paused waterline checks and one paused tour check stayed pixel-identical. In Daylight after half a second, 76,073 of 103,385 common nearshore pixels changed by more than eight levels in at least one colour channel.

### Keeping the motion continuous

**Overhead wires.** At 1,850 m on the Sæból circuit we sampled 83 columns over 20 successive camera positions. Without multisampling, the number of columns missing a visible strand fell from 230 out of 1,660 to zero. With 4× multisampling, the average relative change in integrated wire darkness between frames fell from 6.99% to 0.37%.

**Stones and seaweed.** Small pieces settle into the sand before their section leaves the scene. In isolated tests at the visibility boundary, abruptly hiding the old detail changed 101–185 pixels by more than three levels. The replacement changed zero in those checks. The larger rocks remain visible.

**Headlamps.** A car used to select a single approaching pair of lamps. At Hraun in Rain, a change of source made the light disappear from the Mazda’s paint. All three pairs can now illuminate the car at once. In a fixed chase view across the handoff, the old total light contribution fell from 104,569 to 14 weighted image levels. The new contribution moved from 104,574 to 104,755. This change adds no render pass.

## Repeating the checks

The Game Studios runner, TypeScript, 361 standard tests and 376 extended tests passed. The browser smoke run and offline HTML checks covered racing, both assist settings, independent records, a ghost rematch, Rain, the farms, Valley tour, Road 624 and simulated DualSense, DualShock 4 and Switch Pro controls. The offline comparison page passed keyboard and pointer checks at four widths from 320 to 1,440 px.

Four additional Mac drives on High covered the CX-30, 240 Estate, red 135 Redline and red 135 Superstock. The 109 screenshots include all four skies, the new Photo preset reached in both directions, the grid, boost, braking and retries. The checks found no page or WebGL errors.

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
node scripts/check-tour.mjs --portable
node scripts/benchmark-tour.mjs breakers 4 --auto
npm run benchmark -- launches --grid
npm run benchmark -- coast --track=saebol --lap --assist
npm run benchmark -- storm --track=saebol --lap --assist --rain
npm run benchmark -- sun --track=saebol-1 --lap --assist
npm run benchmark -- fleet --tractors
npm run benchmark -- rain --rain
npm run benchmark -- hraun --track=hraun --lap --rain --assist
npm run benchmark -- runway --track=airport --lap
npm run benchmark -- stage --track=road-624 --lap --rain
```

For the eight comparisons, save the earlier source separately and compare with the current working source. The benchmark inserts the same Sauðanes camera into the earlier build in memory. It checks the car positions, clock and camera pose, then records the sea and nearshore coverage separately. The output goes to `.studio/breakers-probe`.

```sh
mkdir -p .studio/breakers/base
git archive 55a5b77 src | tar -x -C .studio/breakers/base
node scripts/bench-shore.mjs original --source=.studio/breakers/base/src --masks
node scripts/bench-shore.mjs ship --compare=original --masks
```

## Local packages

These measurements and hashes describe `73e1335`. The game downloads now point to the [current packages](packages.md).

The Apple Silicon app passed a strict ad hoc signature check and ran on this Mac. Both archives passed integrity checks. All 28 app files and the four checked references, including the new terrain notes, matched the working build in each ZIP.

The Windows x64 executable, SDL3 and Koffi bridge were verified as PE32+ x86-64 binaries. The Windows build is unsigned. This Mac returned `[Errno 8] Exec format error` when asked to run it. The physical scan returned `Physical SDL joysticks []`. Windows gameplay and physical controller, wheel, pedal and clutch operation remain unverified.

| Local file | SHA-256 |
| --- | --- |
| Apple Silicon | `dd787118e9889d81bb31bfe005c17f1ac19e5f8f974a6ecd367eece2e141bfe8` |
| Windows x64 | `1add8a20f07538d38d06215262c9716293c08b79704345802a6ccb1bc498168d` |
| Portable HTML | `feb5cd350569fc1fc5cb271e30120c3c13db23362806921ac8749594aa7210c6` |
