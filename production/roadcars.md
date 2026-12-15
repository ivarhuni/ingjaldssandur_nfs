# Seven road cars · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md) · [Current packages](packages.md)

## Take the family cars out

Start at **Brekka** in Daylight. Keep the **CX-30** on Street and hold the accelerator down the gravel. The red roof catches the sky as the white house with the green roof comes up on your right. Switch to **Flugvöllur** at Sunset and fit Turbo for the closing shot in the film.

For the green **240 Estate**, move one car right from the Mazda. Choose **Samkomuhúsið** in Rain. Keep Motion on and watch the rear wiper clear a fan across the tailgate glass. Brake on the way into the first bend. The lowest red lamps glow through the spray and cool gradually on release. Try **Álfadalur** in Daylight for a clear look at the gold wheels.

## Pick a car from the film

| Car | Course and sky | Setup | Look for |
| --- | --- | --- | --- |
| 2025 Mazda CX-30 | Brekka in Daylight and Flugvöllur at Sunset | Street and Turbo | A silver sweep, split spokes and an open arc of red light on each rear corner |
| 1995 Mitsubishi Lancer | Ástún at Sunset | Rally | White six-spokes, a checkerboard boot lid and four inset exhaust tips |
| 2001 Subaru Legacy Wagon | Sæból in Daylight | Street | Gold peaks above bronze blades, with a continuous red band across the tailgate |
| 2003 Subaru Legacy | Hraun under the aurora | Street | A trail of three stars down the flanks and six slashes beside the badge |
| 1989 Volvo 240 Estate | Samkomuhúsið in Rain and Álfadalur in Daylight | Street | Cream roundels, gold mesh rims and four stacked lenses |
| 2018 Mazda CX-3 | Villingadalur in Rain | Street | Ice-blue panels, seven turbine blades and two red rings on each side |
| 1998 Toyota Corolla | Sæból 1 at Sunset | Street | Orange, ivory and gold bands above polished four-spokes |

Each Garage build retains its own paint, accent, wing, underglow and setup. All [five Masseys](tractors.md) keep red bodywork. Race physics, records, controller settings and geography are unchanged.

## What guided the models

The Mazda retains its dark metallic red. [Mazda Iceland](https://mazda.is/bill/cx-30) lists Soul Red Crystal. The [manufacturer’s description of the finish](https://newsroom.mazda.com/en/publicity/release/2016/201611/161116a.html) informed the contrast between saturated shadows and bright clearcoat. The exact trim of the owner's car is unknown.

The [2025 Mazda Arctic Experience](https://de.mazda-press.com/messen-und-events/2025/mazda-arctic-experience/) provided the [rear view](https://de.mazda-press.com/api/assets/download/ee120e5d-868b-48e4-a530-25dd09abe7d4_HighQuality), [lamp detail](https://de.mazda-press.com/api/assets/download/a6ce2ebc-97a5-4780-99d4-b42351eb9d28_HighQuality) and [grille detail](https://de.mazda-press.com/api/assets/download/6780ee75-0e8c-4e02-bbfc-4795c09a6a82_HighQuality). The lamps sit outside the hatch seams under a dark brow. The grille vanes catch the sky. A narrow brake light runs along the roof spoiler, independent of the optional wing.

On the Volvo, the [1989 brochure](https://www.240.se/litteratur/classic89.pdf#page=2) and [rear photograph of a 1989 GL](https://media.se.klaravik.com/public/productimages/7d/8c/510596/extrabilder7564966_large.jpg?v=1770955497) guided the roof hinges, tailgate lock, pull handle and wiper pivot below the glass. The [manual, page 63](https://www.240.se/litteratur/tp2958_2.pdf#page=65) places the fog, reverse, indicator and tail/brake compartments in that order from top to bottom. The [centre stop light](https://www.240.se/litteratur/tp2958_2.pdf#page=68) is low in the window. The wiper is shorter than the photographed one to keep it on the modeled glass.

The green is an interpretation of the family car. The racing graphics, wings, aero parts, extra low brake strips, exhaust conversions, wheel designs, plates and light timing are original choices. All the vehicle geometry and lens patterns are generated in the game. The reference images stay outside the game.

## Motion and light

The CX-30, Volvo, CX-3 and Legacy Wagon each have a fitted arm and rubber blade. Both the mesh and the clearing of rain beads follow the same motor angle. The wet film gradually returns between strokes. This is a visual effect with no fluid displacement. Pause freezes the motor and Retry parks it. Reduced motion keeps the blade still.

Each family of alloy wheels has its own spoke shape and a speed-dependent highlight. In an isolated fixed-camera study, the mean absolute frame-to-frame luma change over a hub crop at 8 m/s went from 29.17 to 8.61 across seven cars. At 45 m/s the mean went from 1.87 to 1.60. The Lancer and Corolla showed more variation at that speed. These readings include compression noise and intended motion. The study used 31 consecutive frame pairs at 60 Hz per condition. Existing tyre meshes and the complete Massey wheels matched the previous geometry.

The previous brake lights jumped between two colours. The new response uses elapsed time. The Volvo warms and cools more slowly than the Mazda. An early chase measurement used a 3 × 3 pixel patch that could land on a neighbouring rib as the body pitched. The final comparison averages two 9 × 9 patches projected from the outer stop-lamp meshes on every frame. Both builds used the same method.

These are rendered luma readings on a 0–255 scale at Flugvöllur at Sunset in the close camera. The five samples span 325 ms. The Volvo sample follows the stop lens from its old location to the correct lower compartment.

| Build | Before braking | After 17 ms | After 200 ms | 17 ms off | 125 ms off |
| --- | ---: | ---: | ---: | ---: | ---: |
| CX-30, earlier | 62.4 | 99.3 | 100.0 | 61.8 | 62.0 |
| CX-30, current | 49.6 | 142.6 | 147.9 | 133.2 | 61.0 |
| Volvo, earlier | 36.5 | 90.4 | 93.7 | 37.5 | 36.2 |
| Volvo, current | 88.7 | 143.4 | 169.8 | 158.0 | 104.3 |

The game rendered 118 views at each of Auto, High and Performance. In both chase and close views, the two cars brightened under braking and faded on release at Sunset, in Rain and under the aurora. The Auto camera positions matched the earlier build in all 118 cases. The 30 Superstock control views retained their original player draw counts, triangles and stop-lamp readings.

Across the 88 Auto road-car views, including rivals and shadows, the median increase in triangle count was 2.33% and the maximum was 2.78%. A first version redundantly rendered mapped light faces and wipers into the shadow map. Removing those passes saved 13–15 draws per road-car view and kept the original shadow draw counts. Each visible wiper adds one camera draw. The car bodies batch the other details by finish.

## Installed game

The Apple M5 Max ran the packaged game in the background at 2160 × 1218 with Auto quality. The table measures intervals between display callbacks during play. Launch timings are separate. On this machine the [Massey build](tractors.md) averaged 120 FPS across the four longer runs at Ástún, Hraun, Flugvöllur and Road 624 and three starts in Rain. The new sample adds one lap at Sæból and a 14-second drive in each road car.

| Drive | Intervals | Mean FPS | p99 | Longest | Over 20 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Seven 14-second road car starts | 11,763 | 120 | 10.3 ms | 10.5 ms | 0 |
| Ástún, daylight CX-30 lap | 8,957 | 120 | 10.3 ms | 10.4 ms | 0 |
| Hraun, assisted Redline lap in Rain | 7,023 | 120 | 10.3 ms | 10.4 ms | 0 |
| Flugvöllur, Redline lap at Sunset | 8,828 | 120 | 10.3 ms | 10.4 ms | 0 |
| Sæból, daylight 240 Estate lap | 10,222 | 120 | 10.3 ms | 10.4 ms | 0 |
| Three 14-second starts in Rain | 5,043 | 120.01 | 10.3 ms | 10.4 ms | 0 |
| Road 624, full descent in Rain | 18,967 | 120 | 10.3 ms | 10.5 ms | 0 |
| All 15 drives | 70,803 | 120 | 10.3 ms | 10.5 ms | 0 |

The wet descent finished in 2:35.225. In the seven short road car runs, retry took 18–26 ms. A separate series of 12 menu launches took 329–368 ms from selection to HUD, with a median of 347.5 ms. Other machines, displays and quality settings can differ.

The macOS app also ran ten separate drives in High at 2880 × 1624. These covered all seven cars, the three setups, all four skies, the garage, Photo mode, acceleration through 119 km/h, boost, braking and Retry. The CX-3 also changed paint and wing before Restore build. The ten drives produced 121 screenshots. These checks used a temporary profile.

The film uses the game’s High renderer at 2880 × 1620, a scripted 120 Hz race, twelve camera moves and a 1920 × 1080 output. The film cameras and the mix are specific to the reel. The original track *Last light at the runway* runs at 144 BPM. The engine sounds follow race telemetry. Opponent RPM is estimated. All 1,200 frames matched the planned poses, with no recorded impacts or blocked sight lines to the subject. Decoding the local film yielded 1,200 distinct frames in 20 seconds. The stereo AAC measured −13.7 LUFS and −2.2 dBTP. The sound check was numerical.

## Repeating the checks

Gameplay is at `bbd9258` and the extended camera and desktop harnesses are at `81c3070`. Run the [standard build and test commands](../README.md#build-and-test) first. TypeScript, the Game Studios runner, 323 standard tests and 338 extended tests passed. The smoke run finished Brekka and retried. The single-file game completed standard and assisted Pass & play, including handoff, ghost, retry and rematch, and both versions of the Road 624 trial. Farm views, rain, the tour, Redline and the simulated DualSense, DualShock 4 and Switch Pro controls also passed offline.

```sh
mkdir -p .studio
base=$(mktemp -d .studio/roadcars-base-XXXXXX)
git archive 4cf72ed src | tar -x -C "$base"
node scripts/bench-tractors.mjs reference --roadcars --source="$base/src"
node scripts/bench-tractors.mjs ship --roadcars --compare=reference
node scripts/bench-tractors.mjs ship-high --roadcars --quality=high
node scripts/bench-tractors.mjs ship-performance --roadcars --quality=performance
npm run benchmark -- roadcars-fleet --roadcars
npm run benchmark -- roadcars-astun --track=astun --lap
npm run benchmark -- roadcars-hraun --track=hraun --lap --rain --assist
npm run benchmark -- roadcars-runway --track=airport --lap
npm run benchmark -- roadcars-wagon --track=saebol --lap
npm run benchmark -- roadcars-grid --grid
npm run benchmark -- roadcars-circuits --rain
npm run benchmark -- roadcars-stage --track=road-624 --lap --rain
```

## Local packages

The figures and hashes here describe `bbd9258`. The download links open the [current packages](packages.md).

The Apple Silicon app passed strict ad hoc signature verification. The unsigned Windows package contains an x64 executable, SDL3 library and Koffi bridge. Both ZIPs passed integrity checks. The 28 desktop and game files in each matched the working build, along with control and geography references. Launching the Windows executable on this Mac returned `[Errno 8] Exec format error`. The physical SDL scan returned `Physical SDL joysticks []`. Windows gameplay and hands-on tests with the controller and pedal hardware remain unverified.

| Local file | SHA-256 |
| --- | --- |
| Apple Silicon | `09686dc5126cabb23c9e15ce66b7d36fa2eb4d35ceafaf7d02514fcbb19cb0b9` |
| Windows x64 | `b42dcce9c4ceee884b7904f62a745ba7d1f74fc23a9f250f2a59205149469749` |
| Portable HTML | `067e10e0902de03c9d3c70280794fd1511978f8f8cc514f8685835d65592143c` |
