# Five red Masseys · 12 December 2026

> Historical build report · [Current roads, signs and tractor cabs](countryside.md) · [Current play guide](../docs/play-guide.md)

[Start playing](../README.md) · [Current builds](packages.md)

## Drive the five builds

Choose **Track map**, pick the course and sky, then open the vehicle selector. From the CX-30, go left once for the Redline. Keep going left for Superstock, Lowboy, Fjall and Heritage. **Livery** changes the trim on every build. The sheet metal stays red. These are original racing conversions for the game.

| In the film | Massey Ferguson | Course and sky | Setup | Detail to look for |
| --- | --- | --- | --- | --- |
| 0–3 s | 135 Heritage | Brekka, Daylight | Street | Ivory pinstripes, round number plates and deep steel wheels |
| 3–6 s | 135 Fjall | Ástún, Rain | Rally | A rotating amber roof light, white peaks and rain on the guards |
| 6–9 s | 135 Lowboy | Hraun, Sunset | Street | A flame pattern over the arches and eight heat-stained side pipes |
| 9–12 s | 135 Superstock | Samkomuhúsið, Daylight | Street | Split lightning stripes, tall pulling tyres and a red roll cage |
| 12–15 s | 135 Redline | Flugvöllur, Sunset | Turbo | Checker pattern, twin light bars and a wing that rises under braking |

Keep **Rear wing** on. Hold W to accelerate, Shift or Z for boost, and S to brake. Look back at the grid in **Photo mode**. Drag to orbit the vehicle and scroll to zoom. Watch how the highlights on the curved arches follow the mountains. With reduced motion the roof beacon stays still. Try the Fjall with blue trim at Brekka under the aurora.

## What moves

The tyre stamp, mould ribs, tread cuts and hub openings roll with the axle. At speed the rubber and wheel detail blend into streaks. Each wheel still uses three opaque draws. Each tractor has its own pair of rolled guards, with painted numbers that read correctly on both sides. The two guards share one material. The brake lenses brighten quickly, then cool over a fraction of a second. The two exhausts have open rims even with the Turbo clamps fitted.

The gravel tracks used to repeat the same V every 39.68 cm. The new marks follow the 16 staggered pairs of lugs per turn. The pitch is 29.85 cm for Lowboy, 33.77 for Redline, 36.13 for Heritage and Fjall, and 39.66 for Superstock. Retry resets the wheels and the tyre marks together. As a slide develops, pressure and dust build with slip. In five runway slides the largest frame-to-frame jump in print opacity fell from 0.71 to 0.107. The largest measured offset from the rear tyre axis for newly emitted particles fell from 123.1 mm to 8.0 mm.

## Contact on the hill

A rigid axle could leave the inside tyre hanging over the road on a climbing or descending bend. The game now samples the local grade and curvature and estimates the support under four corners of each car. The chassis follows the slope of the shoulder. On sharp bends on Road 624 the suspension can take up another 16 mm of diagonal difference. The same correction applies to recorded ghosts. It affects the rendered vehicle and its contact shadow. The camera, grip, steering and race clock stay independent.

A scripted test driver and two sustained throttle profiles drove a CX-30 and Superstock on Road 624, Brekka and Álfadalur. The check compares the moving tyre surfaces with the rendered road triangles. Across 18 runs, 509,260 measurements ranged from 1.65 to 29.49 mm after the change. The number above 40 mm fell from 28,028 to zero, and 1,400 below the surface fell to zero. Finish times and recorded driving metrics matched. At the 3,861–3,864 m bend, the Superstock's worst gap on the scripted keyboard drive dropped from 83.6 to 28.27 mm. The models still approximate tyre support. A separate set of 117,600 wheel placements in deliberately extreme poses across all 12 builds ranged from 5.64 mm below the surface to 34.69 mm above it.

## Camera and screen checks

The film uses game build `b1907ac` and five separate Club races. Each has two moving camera angles on the same drive. The cameras and the mix were made for the film. The soundtrack combines a new 160 BPM score with the game engines, wind, tyres and rain. Opponent RPM is estimated from the simulated speeds and gear ratios. Camera and sound logs agree on all 900 frames. All 900 decoded pictures are distinct at 1920 × 1080 and 60 FPS. The final stereo AAC measures −13.9 LUFS integrated and −2.0 dB true peak. These are signal checks without a listening test.

The Mac checks entered Garage, changed setups, drove each build, used boost, braked and retried. The sixth run changed the Fjall trim for Aurora. All six passed at High with 72 captures. An early capture showed the Turbo trim covering each exhaust opening. The revised open clamp passed both rear-view checks and a regression test that casts through both exhausts on all five builds.

## Rendering cost

The comparison with `9bcfc0a` used 31 matched 1600 × 900 frames, including three low views across the Superstock at 3,861.5 m on Road 624. Grid, clock, speed, lens and camera poses matched. All 31 views also rendered at High and Performance. On Auto the scene averaged 2.06 extra camera draws and 5,329 additional camera triangles. Including shadows, submitted triangles rose 1.61%. The player added one camera draw per build, plus two for the rotating beacon on Fjall.

The Apple M5 Max ran the packaged game in the background at 2160 × 1218 with Auto quality. The table measures intervals between display callbacks during play. Launch timings are separate. On this machine the previous [Ástún build](gullies.md) averaged 120 FPS over the same seven longer and wet-weather drives. The five extra starts use the standard Garage setup for each tractor.

| Drive | Intervals | Mean FPS | p99 | Longest | Over 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Five 14-second Massey starts | 8,404 | 120 | 10.3 ms | 10.4 ms | 0 |
| Ástún, daylight CX-30 lap | 8,959 | 120 | 10.3 ms | 10.4 ms | 0 |
| Hraun, assisted Redline lap in Rain | 7,022 | 120 | 10.3 ms | 10.4 ms | 0 |
| Flugvöllur, Redline lap at Sunset | 8,830 | 120 | 10.3 ms | 10.4 ms | 0 |
| Three 14-second starts in Rain | 5,040 | 120 | 10.3 ms | 10.4 ms | 0 |
| Road 624, full descent in Rain | 18,996 | 120 | 10.3 ms | 10.5 ms | 0 |
| All twelve drives | 57,251 | 120 | 10.3 ms | 10.5 ms | 0 |

The wet descent finished in 2:35.459. In the five short Massey runs, retry took 17–28 ms. A separate series of 12 menu launches took 303–348 ms from selection to HUD, with a median of 331 ms. Other machines, displays and quality settings can differ.

TypeScript, the Game Studios runner, 311 standard tests and the 326-test extended run passed. Chrome completed a race, the assisted controls, wet weather and the farm and Redline checks. The offline HTML also passed the tour, both types of Pass & play, regular and assisted Road 624 runs including ghost retries, and simulated DualSense, DualShock 4 and Switch Pro input.

The default offline test initially failed after the rematch. It assumed that the first match had already created a settings profile. The corrected test checks that an untouched first match leaves storage empty. After a settings change it checks both complete record tables against their state before the match. Game saves are unchanged.

### Repeat the checks

Run from the project directory. Use separate output names to retain prior captures. The performance runs use the local desktop build.

```sh
npm run check
npm run studio:test
npm test
SANDUR_RACE_SWEEP=1 npm test
npm run smoke
npm run package:desktop
npm run check:portable
node scripts/check-duel.mjs --portable --rain
node scripts/check-duel.mjs --portable --rain --assist
npm run check:mac -- --rain
npm run benchmark -- fleet --tractors
npm run benchmark -- runway --track=airport --lap
npm run benchmark -- farm --track=hraun --lap --rain --assist
npm run benchmark -- pass --track=road-624 --lap --rain
```

For the two source versions, extract the old source into an empty scratch directory and use the installed dependencies at the project root.

```sh
mkdir -p .studio
base=$(mktemp -d .studio/tractor-base-XXXXXX)
git archive 9bcfc0a src | tar -x -C "$base"
node scripts/bench-tractors.mjs old --source="$base/src"
node scripts/bench-tractors.mjs current --compare=old
node scripts/bench-tractors.mjs high --quality=high
node scripts/bench-tractors.mjs performance --quality=performance
```

## Local packages

The figures and hashes below describe the build at `b1907ac`. The game downloads now open the [latest packages](packages.md).

The Apple Silicon app passed a strict signature check and ran on the M5 Max. Its signature is ad hoc. The Windows x64 build is unsigned. Both ZIPs passed integrity tests. Each archive contains the same 28 game and desktop files as the working build and matching control and geography references. The Windows executable, SDL library and native bridge were identified as x64 binaries. The Windows launch on macOS returned `[Errno 8] Exec format error`. Windows play and physical controller testing remain open. SDL reported no connected devices.

| Local artifact | SHA-256 |
| --- | --- |
| Apple Silicon | `4dd33c306531e43c3eb501a0aac875f34f07d9ff742bbf6419b72ca7f794198f` |
| Windows x64 | `4677502d92da1d680f69866e57e274691eef943e50c4c34e4de25aa07c232a96` |
| Portable HTML | `4b1f3d8f41de6c009160b7ac045210704a8599a5bd46b043e4f0b2af7079fcc9` |
