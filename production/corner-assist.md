# Corner assist · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md) · [Controls](../docs/controls.md) · [Pastures](pastures.md) · [Current builds and checks](packages.md)

Choose **Pass & play → Brekka → Corner assist → On**. With the red Mazda CX-30 in Automatic, hold the accelerator and steer in short taps. At the first right turn after the farmhouse, the **ASSIST** lamp turns amber as the car brakes. Steer into the bend to carry more speed through it. Each player drives one lap. The second player chases the first player's ghost.

The 12-second comparison shows two separate first laps in sync. Both have full accelerator input, no steering and no boost. On the left the Mazda reaches the verge at 7.817 seconds on the race clock. On the right the Mazda has already slowed to 101 km/h and has room to accelerate. By the last frame the assisted car is 55 metres ahead. The side-by-side view and road position bars were made for this film. The game itself uses one screen and shared controls with a handoff between turns.

## Where to find it

The switch starts **Off**. Change it on either circuit map, on **Time trial 624** or in **Settings** before you race. On the circuit map, move up twice from the orange start button to reach it. The selection survives a restart. The setting stays fixed for a race, both turns of a match and retries.

Each setting has its own circuit trophies, placings and times. Road 624 bests, checkpoint comparisons and session ghosts also follow the switch and the selected vehicle. Switching back restores the original set immediately. Pass & play leaves both sets of records alone.

## Driving

The game reads each course’s bends, tyre grip and braking distance. It trims the accelerator and blends in braking before a tight turn. Steering help grows as the predicted line gets close to the outside edge. The guide aims towards the centre ahead of the [narrow bridge over Áin](road-624.md) and eases off once the rear wheels clear the deck.

You control the accelerator, stronger braking, manual shifts and clutch. Holding the handbrake releases both kinds of assistance for a slide. The game recognises small corrections from a stick or wheel and leaves room between steering taps. A constant pull on the steering gradually loses that extra pace. The opponents use their original driving logic throughout.

## Measured handling

The following runs used the 2025 CX-30, Street setup, Automatic and three Rookie rivals. Each used full accelerator without steering or boost. The final column measures the percentage of the entire race spent within one metre of the applicable lateral limit, including the tapered runway. All four runs finished fourth.

| Circuit | Assist | First lap | Time near the edge |
|---|---|---:|---:|
| Brekka | Off | 1:37.326 | 85.49% |
| Brekka | On | 1:03.709 | 0% |
| Flugvöllur | Off | 1:24.260 | 66.13% |
| Flugvöllur | On | 1:07.328 | 0% |

- With assistance off, all recorded driving measurements in 1,980 races matched the earlier game at `c08e382`. The comparison covers 12 vehicles, 11 circuits, three kits and five input patterns at 120 Hz.
- With assistance on, all 1,980 races finished. None of the 792 straight-ahead runs won, including the ones with continuous boost. Further runs holding the steering fixed at 20%, 50% or full lock in either direction finished all 4,752 races without a win.
- A digital driver that checked the road every 400 ms and responded one observation late won all 396 Rookie races in both modes. With help, that driver's average root mean square distance from the centre fell from 3.14 to 1.61 m. A quicker driver that planned braking won 389 of 396 with assistance and all 396 without it. Experienced drivers may be faster with the setting off.
- The first calibration favoured large steering inputs. A test driver that corrected the stick every 250 ms, with a 10% dead zone and a 250 ms delay, won none of 132 Street races. After tuning the response to small corrections, the same driver won 128. All 132 runs stayed clear of the verge.
- On Road 624, all twelve Street vehicles cleared the narrow deck with just the accelerator. The CX-30 completed the stage in 3:30.89 with assistance, compared with 6:09.61 without. This is a solo time trial.

These are scripted comparisons. The presets make the runs repeatable. They do not establish how a child will drive, and the guide cannot prevent every collision.

## Play checks

Game commit `68ed014` includes the initial implementation at `b7b5331` and the analogue calibration. TypeScript and the Game Studios web runner passed. All 282 standard tests and 297 extended tests passed. The web smoke test completed two laps, saved the result and retried.

The offline game ran an assisted match at Brekka in Rain. With boost, Player 1 set 1:01.973. Player 2 chased the ghost without boost in 1:03.545. The 1.572-second result, handoff, rematch, shared settings and unchanged circuit record tables all passed. An assisted Road 624 run with sustained throttle and boost set 3:24.596. Steering on the retry brought it down to 2:57.494. The UI showed all three split improvements. Changing the switch hid that ghost and restored the other record category. Unassisted play, the tour, farms, rain, five red Masseys, cameras and photo saving passed their respective checks.

The Chrome tests used scripted keyboard input, simulated DualSense, DualShock 4 and Switch Pro pads and an accelerated display clock with original 120 Hz physics. The live Mac performance tests below used real time. No physical wheel, pedals or controller appeared in the SDL scan.

Both platform archives passed ZIP integrity checks. The archives contained the same 28 production files and matching controller and farm reference documents. The ad hoc signed Apple Silicon app passed signature verification and launched. The unsigned Windows x64 executable, SDL library and Koffi module were identified as x86-64 PE files. Running that executable on this Mac returned `[Errno 8] Exec format error`. Windows gameplay remains unverified.

## Packaged Mac performance

The Apple M5 Max ran the local Apple Silicon app on Auto at 2160 × 1218 in every sample. The clock recorded consecutive display intervals from the running game, including the starting countdown. A keyboard driver followed the on-screen instruments on Road 624. Its finish time in Rain was 2:52.099.

| Drive | Assist | Intervals | FPS | 99th percentile | Longest |
|---|---|---:|---:|---:|---:|
| Brekka, CX-30, Rain | On | 1,680 | 120 | 10.2 ms | 10.4 ms |
| Flugvöllur, 135 Redline, Rain | On | 1,681 | 120 | 10.2 ms | 10.4 ms |
| Sæból, Volvo, Rain | On | 1,680 | 120 | 10.1 ms | 10.3 ms |
| Brekka, CX-30, Aurora, full lap | On | 7,879 | 120 | 10.3 ms | 10.4 ms |
| Road 624, CX-30, Rain, full descent | On | 20,992 | 120 | 10.3 ms | 10.4 ms |
| Flugvöllur, 135 Redline, Rain | Off | 1,681 | 120 | 10.3 ms | 10.4 ms |

The four shorter drives lasted 14 seconds each. All 35,593 intervals were below 11 ms. A repeatable launch sequence with 1.4 seconds in the menu gave median click-to-HUD times of 299 ms at Brekka, 307 ms at Flugvöllur, 286 ms at Háls and 324 ms on Road 624. Individual launches varied. The first wet Brekka sample took 712 ms to reach the HUD. A separate repeat took 366 ms and held 120 FPS over another 1,680 intervals. Retries took 17 to 27 ms across the six drives. Other hardware can perform differently.

## The film

Both chase views use the game's Stage renderer and its 120 Hz Race simulation. The video begins at 2.500 seconds on the game clock. Each half was rendered at 1920 × 2160 and reduced to 960 × 1080 for the final comparison. The 1080p60 file decoded into 720 distinct consecutive frames with 12 seconds of stereo sound. The left and right channels follow the respective engines and gear changes. Added tyre friction follows the shoulder contact on the left.

All 17,280 sampled values used for audio timing matched the rendered drives. Measured loudness after AAC encoding was −16.8 LUFS with a true peak of −3.7 dB. Verification covered timing and signal levels without a speaker listening session.

## Repeat the checks

Run in the project root after installing the dependencies. The first two commands below compare the same five scripted drivers with and without help. Add `--kit=turbo` or `--kit=rally` to both commands to repeat with the other setups. The `--source` option can point to the src directory of an archived revision.

```sh
node_modules/.bin/tsx scripts/bench-assist.ts regular --car=all
node_modules/.bin/tsx scripts/bench-assist.ts assisted --car=all --assist --compare=regular
node_modules/.bin/tsx scripts/bench-assist.ts stick --car=all --assist --stick
npm run check
npm run studio:test
SANDUR_RACE_SWEEP=1 npm test
npm run smoke
node scripts/check-assist.mjs
npm run package:portable
node scripts/check-assist.mjs --portable
node scripts/check-duel.mjs --portable --rain --assist
node scripts/check-descent.mjs --portable --assist
npm run package:desktop
npm run check:mac -- --rain
npm run benchmark -- assist-circuits --rain --assist
npm run benchmark -- assist-brekka --track=brekka --lap --assist
npm run benchmark -- assist-stage --track=road-624 --lap --assist --rain
npm run benchmark -- assist-grid --grid --assist
npm run benchmark -- assist-normal --track=airport --rain
```

## Local SHA-256 hashes

```
171ea0ff70afc1d49552bd6216f740d7c503e2fea4d8c85e972c852b9713b782  release/need-for-sandur-darwin-arm64.zip
5b40625905132d74b6f23ab4be0255f856c974c37ab58bb24cf742f3591155f8  release/need-for-sandur-win32-x64.zip
bebe16aaa3dfa29e35a2a8b1a59563c6571e0202640ad173c53cd2fe9ff2aa70  release/need-for-sandur.html
```
