# Rain over Ingjaldssandur · 12 December 2026

> Historical build report · [Current roads, signs and tractor cabs](countryside.md) · [Current play guide](../docs/play-guide.md)

[Play locally](../README.md) · [Current builds and checks](packages.md) · [Earlier measurements](loading.md)

**Track map → Sky → Rain** puts a shower over all eleven races, including both turns of Pass & play. Move left once from Aurora. In **Time trial 624** go right twice from Sunset. Each mode remembers its own sky. The default CX-30 still starts at Brekka under the aurora. Tyre grip, braking, assists, personal bests and the ghost clock stay the same across skies.

## Follow the light

At **Samkomuhúsið**, take the Rally CX-30 past the red roof of the hall. As you turn toward the opening in the clouds the road picks up a narrow amber reflection. On the wet tarmac, the two brake lights break into separate red streaks. Raindrops make rings on the surface. Water lifts from each tyre, catches the brake lights, then hangs in the air as the next car drives through.

At **Brekka**, launch the 135 Redline past the white house with the green roof. The gravel darkens unevenly, mud mixes into the spray and the lugs leave marks behind the rear wheels. All five tractor bodies remain red. At **Flugvöllur**, pause and select the first airstrip view in Photo mode to look down the old runway toward the shower offshore.

## How it works

- A moving cloud bank and distant curtains of rain share the sky pass. Wind moves the shadows and low mist on the slopes. The opening also colours Áin and the wet sand. The weather is artistic. No surveyed position, slope or road alignment changed.
- Falling drops occupy two overlapping volumes. Their apparent speed responds to the camera. They catch light from the four cars and disappear behind solid objects. Photo mode holds the drop positions while the lens moves. The headlight mist uses depth-tested slices and fades when seen from behind.
- The road shader approximates reflections using the sky direction, material texture and the live lamp positions. There is no second reflected world render. A shared filtered texture anchors the beads to each car. Turning **Camera effects** off reduces the density and length of the streaks. **Performance** halves the drop count again.
- Roof and glass impacts play at different rates. The breeze follows the relative wind. Open tractors hear more wind and less patter. Use **Settings → Effects** to change the level. Pause, mute and leaving the race stop the rain sounds.
- The small Sky previews come from the game renderer at Brekka. Regenerate them with `node scripts/render-skies.mjs`. The map uses a single bundled image and needs no live 3D sky.

## Film

Six shots follow two actual drives with the Rally setup and Club opponents. The chase overtake uses the driving camera. The other shots use camera paths made for the film. The in-game simulation steps twice per video frame. The Mazda reaches first place at Samkomuhúsið. Between 6.25 and 8.75 seconds the film cuts to Brekka. At 9.3 seconds the CX-30 slides through the corner in sixth at 194 km/h.

The film uses the same vehicle poses, rain, road, lighting, paint and tyre effects as the game. Engine and weather synthesis follow the 840 driving and camera samples. The music starts with the green light. Panning, Doppler on the last pass, mix levels and fades are specific to this edit. The master is 1920 × 1080 at 60 fps with stereo AAC audio. All 840 decoded frames were distinct. The finished mix measured −14.1 LUFS integrated and −1.9 dB true peak. Speaker listening remains unverified.

## Race timing on the Mac

The Apple Silicon package at `29c2db9` ran on an M5 Max, using Metal and Auto resolution in an isolated background window. All five runs held 2160 × 1218. The benchmark samples consecutive animation frame timestamps at normal speed. It recorded 32,537 intervals, including 29,556 speed-blur copies, with none over 20 ms. These results apply to this machine and window size. They measure frame delivery, excluding loading, and do not establish GPU headroom on other machines.

| Rain run | Intervals | Average FPS | 99th percentile | Longest | Retry |
| --- | ---: | ---: | ---: | ---: | ---: |
| Brekka · CX-30 · 14 s | 1,681 | 120.0 | 10.3 ms | 10.4 ms | 24 ms |
| Flugvöllur · 135 Redline · 14 s | 1,681 | 120.0 | 10.2 ms | 10.4 ms | 24 ms |
| Sæból · Volvo · 14 s | 1,681 | 120.0 | 10.2 ms | 10.4 ms | 19 ms |
| Samkomuhúsið · CX-30 · one lap | 8,527 | 120.0 | 9.2 ms | 9.5 ms | 20 ms |
| Road 624 · CX-30 · full descent | 18,967 | 120.0 | 9.3 ms | 9.4 ms | 15 ms |

At 28 matched chase positions per quality setting, the camera submits one additional draw for precipitation and one for nearby headlight mist. Changing the key light direction affects the shadow pass. Across Auto and High the total change ranged from two fewer to five additional draws. At Performance the difference was exactly two at all 28 positions. The checks compared Brekka, Samkomuhúsið, Sæból 1 and Flugvöllur under their benchmark skies and Rain.

The scene counter at `f7773b9` snapshots the shadow counts before warming up the next pose. The earlier tool counted warm-up draws in the preceding shadow entry. We repeated all 84 pairs and checked that camera and shadow counts sum to the total. Camera counts, totals and the separate desktop timing measurements were unaffected.

## Reproduction

Run after building the desktop and portable copies. Frame timing uses the packaged game. The browser checks accelerate the display clock to drive through the public controls.

```sh
node scripts/check-rain.mjs --portable
node scripts/check-duel.mjs --portable --rain
node scripts/check-pads.mjs --portable
npm run check:mac -- --rain
npm run benchmark -- rain-circuits --rain
npm run benchmark -- rain-paved --track=vonarland --rain --lap
npm run benchmark -- rain-descent --track=road-624 --rain --lap
node scripts/bench-scenes.mjs --rain --pictures
```

## Release checks

Game code at `8988d33` includes the Rain change at `29c2db9` plus two course text corrections, reference notes and a regression test for Áin. The second commit leaves the race simulation and renderer unchanged. The final Mac package repeated the wet Flugvöllur run at 120.0 FPS and 2160 × 1218, with a 9.7 ms maximum interval over 1,680 frames.

- TypeScript, the Game Studios runner, all 248 standard tests and all 260 extended tests passed. The runner checks the exit code. The separate test logs supply these counts.
- A full two-lap Brekka race, tour, camera checks and two Road 624 attempts passed during integration. Rain was rendered at the grid and in motion on all twelve routes. The new selector was checked on all eleven circuits at 884 × 520. All four Sky choices have their own preview.
- The web build and the offline HTML passed the Rain checks, including switching between 3,584, 1,280, 640 and 1,792 drops as camera and quality settings changed. Returning to Daylight removed the precipitation. Photo mode, retry and an independent saved descent sky worked. Both drivers finished a wet Brekka lap in the offline game. The second driver raced the first driver's ghost, then a rematch started with independent records.
- The desktop app drove the red tractor at Flugvöllur, switched graphics settings, entered Photo mode and returned to the menu. Both ZIPs passed integrity checks. Each archive matched all 28 checked game assets and desktop scripts. The Mac app passed deep ad hoc signature verification. The Windows x64 executable, SDL3 library and Koffi add-on were inspected. Native launch of the unsigned Windows executable on this Mac returned `[Errno 8] Exec format error`.
- Browser controls passed with simulated DualSense, DualShock 4 and Switch Pro identities. The hardware probe returned `Physical SDL joysticks []`. Windows play and testing with physical controllers, a steering wheel and pedals remain unverified.

## Local SHA-256 checksums

```text
cd15d2cbdf098aaa0d5e86841d915babfdc24d053f08f093e59876d4df7761bf  release/need-for-sandur-darwin-arm64.zip
c6ea22fac7e4f06c10743fb820cc1498a6da77771c299dfd3a959fa0529da93a  release/need-for-sandur-win32-x64.zip
d17729e91666186b78d41955d8f6388eb19404704f10786e33ef1f56713286c4  release/need-for-sandur.html
```
