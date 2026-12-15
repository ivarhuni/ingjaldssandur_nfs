# Gables · The three farms at Sæból

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md#start-playing) · [Maps, flight and photographs](../docs/saebol.md) · [Current packages](packages.md)

## Take a lap

Select **Sæból → Daylight** and drive the red CX-30. Just past the start, the cross and chimney of Sæbólskirkja rise above the fence on the right. On the way back from the beach, look up the bank to the barn. The last 100 metres show its pale doors, patched end wall and two dark openings. Across the line the rusty low roof comes into view.

Pause and open **Photo mode**. From the car, press right once. Look through the wire corner towards the white house. Its small glazed room faces the sea, under a pale strip of roof. The other end of the house faces the church. Beyond the red tractor, the house at Sæból 1 stands beside four small gables. Press right once more to see the church, then twice more to look down on the lanes connecting the farms.

| Sæból 1 at sunset | Sæból 3 in rain |
| --- | --- |
| The central dormer faces the yard. The barn behind it has four ridges running back to a fifth cross ridge. | The red hip roof, inset windows and timber deck distinguish the southern house. Look past it to the church on the shore. |

The [reference notes](../docs/saebol.md) identify the photographs and maps behind each wall and separate the measured outlines from the approximations. The game combines several years of evidence. It includes a generic red working tractor, estimated door and window details and unlettered stones. The private tracks are visual landmarks. Course geometry, collision, handling, vehicle tuning and the red paint locks on all five racing Masseys are unchanged.

## Performance

The packaged Mac app ran on an Apple M5 Max at 2160 × 1218 on Auto in the background. Each long run covers a full lap or the entire descent. The intervals measure the time between display callbacks during play. They exclude menus, loading and retries. Results can differ on other devices.

| Drive | Intervals | Mean FPS | p99 | Longest | Over 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sæból, 240 Estate, Daylight, assisted | 6,834 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Sæból, 240 Estate, Rain, assisted | 6,834 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Sæból 1, red 135 Redline, Sunset, assisted | 6,492 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| All five red 135 builds, 14 seconds each | 8,402 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| CX-30, 135 Redline and 240 Estate in Rain, 14 seconds each | 5,041 | 120.00 | 10.2 ms | 10.4 ms | 0 |
| Hraun, red 135 Redline, Rain, assisted | 7,023 | 120.00 | 10.2 ms | 10.4 ms | 0 |
| Flugvöllur, red 135 Redline, Sunset | 8,829 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| Road 624, full CX-30 descent in Rain | 18,981 | 120.00 | 10.3 ms | 10.4 ms | 0 |
| All 14 drives | 68,436 | 120.00 | 10.3 ms | 10.4 ms | 0 |

The Mazda finished Road 624 in 2:35.336. Time from selecting Race to the HUD ranged from 359 to 466 ms with a median of 431 ms. Retry took 20–29 ms in the eight short runs.

### Loading and the Valley tour

Twelve launches across Brekka, Flugvöllur, Háls and Road 624 took 347–400 ms from the Race click to the HUD. The median was 369 ms, close to the previous 370.5 ms. The longest menu interval was 10.4 ms.

The first manual change to a new landscape can still pause. These measurements run from the arrow press until the GPU finishes the first frame at the new stop. Each row starts a fresh app profile and covers four loops, alternating directions.

| Build | First Þorsteinshornið | First Áin | First Sæbólsvík | Back to Brekka | Later median | Later peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Breakers | 174.6 ms | 356.8 ms | 170.6 ms | 55.9 ms | 57.5 ms | 66.3 ms |
| Breakers, repeat | 173.8 ms | 179.7 ms | 178.8 ms | 55.8 ms | 57.5 ms | 66.1 ms |
| Gables | 133.3 ms | 155.6 ms | 289.1 ms | 57.6 ms | 56.2 ms | 57.9 ms |
| Gables, repeat | 131.9 ms | 157.2 ms | 172.2 ms | 49.4 ms | 52.9 ms | 59.9 ms |

The first beach visit varied between runs. In two automatic loops the longest intervals during a fade were 133.4 and 133.3 ms. Across 7,928 intervals with the picture fully visible, the longest was 10.4 ms. These cuts occur in the Valley tour, outside live driving.

The terrain builder now shares vertices across tile boundaries and uses the nearby segment index when the requested radius fits inside it. Exact long-distance queries still have the full search. In seven interleaved runs with graphics disabled, the median time for terrain activation, verge and foreshore construction at Sæbólsvík fell from 87.3 to 60.2 ms. At Brekka it fell from 99.9 to 76.4 ms. These timings isolate CPU work and exclude the rest of the launch.

Against the previous terrain code, 34,743 route samples and 138,972 terrain probes agreed across the 11 circuits and Road 624. The terrain and relief buffer comparison matched 117,613,960 bytes. This check isolated the terrain optimisation. The later art pass intentionally removes 63 grass roots from the new lanes on Sæból 1.

A separate rapid change from Daylight to Sunset on the same Sæból tour stage exposed a stale texture sampler in a shared shadow pass. Opaque textured casters now keep a separate depth material. The same two visits and 14 views ran without a missing-image warning or WebGL error after the change.

### Cost of the scenery

We matched the camera and race state between builds. All 84 paired captures matched. We gave the earlier build the same Photo positions as this build so the framing stayed fixed. The race samples include the grid, acceleration past the church, the finish, the other Sæból circuits and the final approach on Road 624. The four skies share the same reference locations.

| Matched frames at 1280 × 720 | Median extra draws | Median extra triangles | Total triangle change |
| --- | ---: | ---: | ---: |
| 64 race frames, camera alone | 3 | 8,670 | +1.57% |
| 64 race frames, shadow alone | 1 | −4,456 | −1.75% |
| 64 race frames, combined | 4 | 4,916 | +0.85% |
| 20 Photo frames, combined | 4 | 11,248 | +1.47% |

The combined totals count submissions across all frames. Individual poses differ. The Daylight grid added seven draws and 7,962 triangles. The 2,230 m chase view added four draws and 7,673 triangles. These are geometry counts. The driving measurements above cover actual frame times.

## Repeating the checks

TypeScript, the Game Studios web runner, 385 ordinary tests and 400 tests with the extended race sweep passed. The smoke race finished at Brekka. The Mac app passed its controls, workshop, course selection, live driving, Photo, quality, pause and return checks. Four more packaged High runs captured 106 images across all four skies in the CX-30, red 135 Redline, green 240 Estate and red 135 Superstock. They included both directions through Photo mode, grid, launch, driving, braking and retry with no page or WebGL errors.

The portable game passed the two-driver handoff, ghost rematch, independent records, normal and assisted Road 624, Rain, Redline, farm photos, Valley tour and simulated DualSense, DualShock 4 and Switch Pro inputs. The offline slider passed pointer, keyboard, image and layout checks at widths of 320, 390, 890 and 1,440 pixels.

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
node scripts/check-descent.mjs --portable --assist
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

To repeat the scenery comparison from gameplay commit `dba9107`, give the previous source the same viewpoints. The script saves frames and submission counts under `.studio/gables-probe`. Use `--sky=day --track=saebol` for a shorter run.

```sh
mkdir -p .studio/gables/reference
git archive bc9c4a3 src | tar -x -C .studio/gables/reference
cp src/viewpoints.ts .studio/gables/reference/src/
node scripts/bench-gables.mjs reference --source=.studio/gables/reference/src
node scripts/bench-gables.mjs comparison --compare=reference
```

## Local packages

These measurements and hashes describe `dba9107`. The download links open the [current packages](packages.md).

Both archives passed integrity checks. All 28 game files and five checked references, including the Sæból notes, matched the working build byte for byte. The Apple Silicon app ran and passed strict ad hoc signature verification.

The unsigned Windows executable, SDL3 and Koffi bridge were identified as PE32+ x86-64. This Mac returned `[Errno 8] Exec format error` on the Windows launch attempt. The physical device scan returned `Physical SDL joysticks []`. Windows gameplay and physical controllers, steering, brake, accelerator and clutch remain unverified.

| Local file | SHA-256 |
| --- | --- |
| Apple Silicon | `33f4fa892d1dda7f35ea5d728564a573508585fc2722a9d7e24f938cd9be1341` |
| Windows x64 | `7f9fd38ac82fc11edb737bf494b78b29280b62b0e622450605c388830c24adf2` |
| Portable HTML | `745e25b75acbb08d44c3173369f903740962f2de1bf8e42897d4f30109844922` |
