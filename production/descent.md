# Need For Sandur · Road 624

> Historical build report · [Current play guide](../docs/play-guide.md)

12 December 2026 · Earlier release at game commit `2b5520b`. Choose **Time trial 624 → Start descent**. See the [play guide](../docs/play-guide.md#pick-a-race) for controls and the [current packages](packages.md) for downloads.

## The road to Sæból

Leave Sandsheiði at sunset. Brake for the upper switchbacks and look through the second pair to the first split at 3.941 km. Pass the Brekka lane, line up for the single lane across Áin at 6.102 km and take the right turn beyond the bridge. The final run towards Sæból goes past the old airstrip. The clock stops at 8.75 km while the car rolls through the finish.

The [study and survey sources](road-624.md) document the 504 m descent, the [interactive elevation profile](road-624.html) and the [bridge register](https://www.vegagerdin.is/media/2023/06/bruaskra_a_-tjodvegum.pdf#page=31). The racing line follows nine connected IS 50V road features draped over [ÍslandsDEM](../docs/elevation.md). Two tight turns were eased. The largest measured horizontal change was 4.50 m. The bridge uses the registered 8 m length and 3.4 m carriageway. Its height, the approach tapers, the wider road, signs, snow cover, streambed and dressing are artistic choices.

The same car physics apply to all three target times. Each car keeps its best time and two intermediate splits after quitting. **Chase ghost** replays that car’s fastest run in the current session. The recording stays in memory. Six new Photo mode views look down on the pass, both pairs of switchbacks, the bridge, the airstrip and the finish. The eleven circuit results and sky selection remain independent of this mode.

## From the driver's seat

The clouds and sun reflect in the paint and glass. The visible band of sky changes along the road as nearby ridges rise and fall. A sky capture and a table of horizon heights from the elevation grid supply those reflections. Spindrift crosses the open pass. The chase camera rises and looks into bends. Brake discs on all seven road cars heat under load and cool in the moving air. The five Massey Ferguson builds retain their red bodywork.

Opus 5.5 reviewed six views at high effort. Its main concerns were smooth snow and the hard edge at the banks of Áin. The revised pass has wind ripples, cool shadow and glints. Wet stone, broken foam, gravel, boulders and sparse grass sit along the channel around the crossing. The opening countdown also clears the gantry.

## Film

The 44.5-second edit cuts between 18 views of a recorded stock CX-30 run. The driver inputs produced a time of 2:35.781 in the 120 Hz simulation. The camera angles and slow motion at Áin and the finish were set for the film. The game drew the scene at 2880 × 1620 for a 1920 × 1080, 60 fps H.264 export. All 2,670 decoded frames had distinct reduced image hashes. Camera poses and cut times matched the edit list. The 48 kHz stereo mix uses the game's score, 15 shifts, 12 boost starts and four axle contacts on the bridge. Audio levels and timing were checked numerically. There was no speaker test.

The 36-second Valley tour also uses the updated name **Áin**. The [earlier report](valley-tour.md) gives the location references.

## Checks

- TypeScript and packaging passed. The Game Studios web runner log contains 197 passing tests. The extended run passed 209 with no skips. Road 624 adds 144 simulations across 12 vehicles, three kits and four control strategies. Every combination could beat Rookie with gentle steering and Pro with deliberate braking and boost. None beat Rookie without steering.
- Production Chrome and offline Chrome each drove the stage twice with the display clock accelerated. The first attempt finished in 6:16.445. A second attempt using the keyboard controls and reading the HUD beat the ghost in 2:38.140. Both retained the better splits after a reload and left the previous circuit record intact. Menu bounds passed at 884 × 520, 900 × 540 and 1440 × 900.
- Chrome completed a two-lap Brekka race. In the portable game, both turns of Pass & play finished, the handoff and rematch worked, and all four Valley tour stops, photo export and the jump to Sæból passed. The Mac package launched and completed controls, tuning, driving, photo mode, resolution and navigation checks.
- Simulated standard gamepad inputs for DualSense, DualShock 4 and Switch Pro entered the time trial, changed the sky, drove, paused and returned to the correct menu in both production and offline Chrome. They also launched races through the tour and tested camera changes, braking and pause.
- Both ZIP archives passed integrity checks. The Mac application passed strict signature verification with an ad hoc signature. Windows x64 is unsigned. The executable is PE32+ x86-64. Launching it here returned `[Errno 8] Exec format error`. Windows play remains unverified. The packaged SDL library reported `Physical SDL joysticks []`. Physical controllers, the wheel and pedals remain untested. The [desktop guide](../docs/desktop.md) covers calibration and input support.

## Frame pacing

The stage terrain has 390,492 triangles, down from 793,956 for the same route with the circuit terrain generator. A sweep of 875 camera positions reduced the median visible terrain from 416,612 to 277,756 triangles and from 27 to 17 draws. These counts describe terrain only.

The packaged Apple Silicon build ran on an M5 Max at Auto and 2160 × 1218 in an isolated background window. The driver used normal keyboard events, read the speed and minimap, and left the frame clock at real time. All nine intermediate distance samples were present. The stock CX-30 finished in 2:35.363 with the HUD visible. The stage loaded in 972 ms from click to HUD. The retry replaced the HUD in 28 ms.

| Run | Frame intervals | Mean FPS | p95 | p99 | Longest | Retry |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Road 624 · CX-30 · sunset · entire descent | 18,980 | 120.0 | 9.3 ms | 10.3 ms | 16.7 ms | 28 ms |
| Brekka · CX-30 · aurora · 14 s | 1,680 | 120.0 | 8.7 ms | 9.3 ms | 9.4 ms | 24 ms |
| Flugvöllur · 135 Redline · sunset · 14 s | 1,680 | 120.0 | 9.1 ms | 9.3 ms | 9.4 ms | 23 ms |
| Sæból · Volvo · daylight · 14 s | 1,681 | 120.0 | 8.9 ms | 9.3 ms | 9.4 ms | 20 ms |

The measurements come from consecutive animation callbacks. They describe this Mac and window size. Reproduce the long run with `npm run benchmark -- trial --track=road-624 --lap`. The film, benchmark and accelerated Chrome checks are separate drives.

## Local SHA-256 checksums

```text
68dfd92e9de499fec8038b38e67ee3d2d8984a8c8255463a1e6919f5fc544bec  release/need-for-sandur-darwin-arm64.zip
b408e4603796f88f8c9afc743493ae90d7af38ef9302dfda92f07920b8c22a19  release/need-for-sandur-win32-x64.zip
a9c70769551cd067b20f45ae436a8227ca45e725a38a068fc031d79d33f05f7b  release/need-for-sandur.html
```
