# Ástún and Hraun · 12 December 2026

> Historical build report · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md) · [Farm references](../docs/farm-reference.md) · [Corner assist](corner-assist.md) · [Later terrain work](gullies.md) · [Current builds](packages.md)

## Two houses on the right

**Ástún** gives you the south end of the farmhouse as you leave the grid. Take the Mazda CX-30 there at Sunset. To see the gable, pause, pick **Photo mode** and move left once from the car to **The south gable**. The separate salmon roof farther back belongs to the barn.

The two roof shapes were easy to confuse from above. In [Regína Hrönn Ragnarsdóttir’s photograph from the pass](https://gti.images.tshiftcdn.com/741169/x/0/dsc-0865-001.jpg), the pale triangle is just eleven pixels wide. A camera fit using five other landmarks put the house within three pixels of it. We used a pitched roof here. The precise apex, sash patterns and west entrance remain interpretations. See [the evidence and second view](../docs/farm-reference.md#ástún--opposite-the-runway).

**Hraun** has a low red roof and a short return at its northwest corner. Start the 135 Redline in Rain. Open **Photo mode** and move right once to look past the trees towards Áin. The branches and their shadows move together in the wind. The photo controls stop the clock, so take your time lining up the shot.

Go left twice from the car for **By the lane** or left once for **The cross-wing**. Look for the taller western bay, five high openings, the roof vent and the wheel tracks that curve around the eastern end. The [mapped outlines and two views from the pass](../docs/farm-reference.md#hraun--the-bend-in-áin) guided the buildings. Heights, hidden doors, interior light, trees and precise vehicle tracks are estimates. No reference photograph is used as game art.

## Film and game

The film follows two four-vehicle starts, first at Ástún in Sunset and then at Hraun in Rain. Both use the Rally setup. We recorded the drives at 120 Hz and rendered every second tick, mixing the chase view with cameras placed for the film. The stereo mix uses the simulation for the driver’s engine, gears, tyres and boost, with an original score. Passing rivals use their positions and speeds to approximate engine pitch. The sequence, camera moves and sound mix were made for the film.

The H.264 file decoded to 780 distinct frames at 1920 × 1080 and 60 fps. Both the picture and 48 kHz stereo AAC track run for 13 seconds. The final camera and vehicle records agreed for all 780 frames. Audio measured −16.1 LUFS integrated and −2.2 dB true peak. The checks were numerical, without a speaker listening session.

## Graphics and performance

Game commit `9dfcc8d`. The two houses share Brekka’s surface renderer. Plaster darkens beneath sills, the sheet metal catches the sky and the curtains sit behind the moving reflections. The low-detail shells stay visible beyond the nearby material pass. At Hraun the 18 trees share one batch, their existing locations and the simulation clock. The nearby barn and its west wing share one surface draw.

We compared the same 72 views against `efe8b00` in Auto. Those included the Mazda at 0, 35, 70 and 110 m on each circuit, two Photo views per farm and six control views across Brekka, Samkomuhúsið and Sæból. Each view was repeated for each sky. All 216 new captures across Auto, High and Performance passed WebGL checks. Counts below include both camera and shadow submissions. A smaller triangle count alone does not establish faster rendering.

| Auto views | Mean change in triangles | Mean change in draw calls |
| --- | ---: | ---: |
| Ástún, 24 frames | −1,159 | +0.96 |
| Hraun, 24 frames | −7,914 | +3.08 |
| All 72 paired frames | −5,342 | +1.19 |

## Packaged drives

An Apple M5 Max ran the local Apple Silicon app in the background at 2160 × 1218 on Auto. The test records consecutive display intervals, including the start countdown. Controls came from keyboard input. The Road 624 driver reads the instruments and steers during the descent.

| Drive | Corner assist | Intervals | Mean FPS | 99th percentile | Longest |
| --- | --- | ---: | ---: | ---: | ---: |
| Ástún, CX-30, Daylight, full lap | Off | 8,959 | 120 | 10.3 ms | 10.4 ms |
| Hraun, 135 Redline, Rain, full lap | On | 7,023 | 120 | 10.3 ms | 10.4 ms |
| Brekka, CX-30, Rain, 14 s | Off | 1,679 | 119.9 | 10.3 ms | 16.7 ms |
| Flugvöllur, 135 Redline, Rain, 14 s | Off | 1,680 | 120 | 10.3 ms | 10.4 ms |
| Sæból, Volvo, Rain, 14 s | Off | 1,680 | 120 | 10.3 ms | 10.4 ms |
| Road 624, CX-30, Rain, full descent | Off | 18,988 | 120 | 10.3 ms | 10.5 ms |

Across 40,009 intervals, the combined mean was 120.0 FPS and the 99th percentile was 10.3 ms. Road 624 finished in 2:35.406. A retry took 16–28 ms. Twelve launches across Brekka, Flugvöllur, Háls and Road 624 took 287–334 ms from click to HUD after 1.4 seconds in the menu, with a median of 306.5 ms. These measurements apply to this machine.

## Verification

- TypeScript, the Game Studios web runner, 296 standard tests and 311 extended tests passed. Installed Chrome completed two laps at Brekka and exercised the garage, controller settings, camera, pause and retry.
- The packaged Mac app started both circuits at High, showed the new Photo mode views and resumed driving. We captured 30 screens at 2880 × 1624 over four starts. The web and portable camera tests saved all three new views as JPEGs and resumed each race.
- Offline Chrome passed both versions of Pass & play and Road 624, Corner assist, the valley tour, Rain, Redline, farm photos and simulated DualSense, DualShock 4 and Switch Pro controls. SDL reported no physical controllers. Physical wheels, pedals and pads still need hardware testing.
- Both ZIPs passed integrity checks. Their 28 production files matched the working build, as did the control and farm reference documents. The Mac app passed strict signature verification with its ad hoc signature. The unsigned Windows package contains the x86-64 executable, SDL library and Koffi module. Trying the executable on this Mac returned `[Errno 8] Exec format error`. Windows gameplay remains unverified.

## Reproduce

Use `npm ci` for a fresh checkout. Camera checks run in installed Chrome. The benchmark uses a separate temporary profile. Run the desktop timings one at a time.

```sh
npm run check
npm run studio:test
npm test
SANDUR_RACE_SWEEP=1 npm test
npm run smoke
npm run package:desktop
npm run package:portable
npm run check:mac -- --rain
node scripts/check-farms.mjs
node scripts/check-farms.mjs --portable
node scripts/bench-farms.mjs revised --homes --pictures
node scripts/bench-farms.mjs high --homes --pictures --quality=high
node scripts/bench-farms.mjs performance --homes --pictures --quality=performance
npm run benchmark -- homestead-astun --track=astun --lap
npm run benchmark -- homestead-hraun --track=hraun --lap --rain --assist
npm run benchmark -- homestead-grid --grid
npm run benchmark -- homestead-circuits --rain
npm run benchmark -- homestead-stage --track=road-624 --lap --rain
```

To collect the older poses, pass `--source` with the path to the archived `src` directory at `efe8b00` and choose a separate output label. The [play guide](../README.md) lists the other portable checks.

## Local SHA-256

```text
eaa8f4638bb482b5e29d55230d8f8a64cad065a5bb534b53c526b6988980f227  release/need-for-sandur-darwin-arm64.zip
4c00d9783466cd303d7e23fdb9c1507be317bab25d229e0d4cb788722da84187  release/need-for-sandur-win32-x64.zip
9823d23a600e6c488edc380002467f853bc9c3f2544d8204adba2e38ca0fb77d  release/need-for-sandur.html
```
