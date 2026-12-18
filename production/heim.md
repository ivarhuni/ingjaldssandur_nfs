# Hringurinn okkar · Heim

[Watch the family trailer](../media/heim.mp4) · [Play the game](packages.md) · [34 seconds of racing, flying and coastal light](../media/joi-afi.mp4)

Aron Máni and Jói Afi start among the sheep at Brekka. Watch for the flying bale, the tyre trade at Sæból and a last pass at Hraun. Back home, the flock is waiting.

## Exports · 16 December 2026

Both copies run for **91⅚ seconds** (1 minute, 31 seconds and 50 frames). Each contains 31 shots, 14 chapters, 5,510 H.264 frames at 1920 × 1080 and 60 fps, and 4,408,000 stereo sample frames at 48 kHz in AAC.

| Destination | Export file | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| [Private repository](../media/heim.mp4) | `heim-git.mp4` | 91,551,282 | `b4f8906c636511085b662144cb215d6d72f6d0dc96a641e15eedee4b5dbd54c2` |
| Local master at `release/heim.mp4` | `heim.mp4` | 390,948,508 | `421184f2217c3574d53fa1f423dc17bf6ad6990318f1edc38909858d623aa0b6` |

The remaster uses the High preset with motion enabled. The capture ran on Apple M5 Max Metal with a 3168 × 1782 render buffer. Both exports decoded in full. Chromium headless shell on macOS sought to all 14 chapters offline in each copy. Windows and physical phone playback remain untested.

## Where the cuts fall

Times below are seconds from the start of the film, rounded to the nearest hundredth. The [edit list](../scripts/heim-film/cuts.json) gives the frame boundaries and the [camera list](../scripts/heim-film/lenses.ts) gives each starting simulation tick. A seed reproduces the starting grid and item draws. The cameras follow the game and the driver uses ordinary controls. Portraits, item labels and the closing wordmark are film graphics.

| Film time | Source and action |
| ---: | --- |
| 0.00–16.55 | Brekka, Aron Máni in the 135 Redline, Jói Afi in the CX-30 and a look inside Hlaða. *Hvar er markið?* appears over Kolla at 11.83. The shot cuts as the last strip of plastic reaches the end of the bale, one simulation step before the wrapper reloads. |
| 16.55–23.02 | A 12-driver Club grid at Brekka, seed 135. The crane drops across four rows of three. The roadside camera picks up the same race 11 metres beyond the starting line. |
| 23.02–34.78 | A second Brekka race, seed 31, from tick 2,334. Jói Afi picks up a bale at 27.70 and launches it at 28.93. The camera follows it into a red 135 tractor at 30.03. The Mazda crosses the boost strip at 34.47. These four views follow one continuous sequence. |
| 34.78–39.48 | Back to the seed 135 race at tick 4,609. The Mazda charges all three drift levels and releases the boost at 38.31. |
| 39.48–47.72 | Three wet airport runs. Seed 15 follows a bouncing tyre into a rival at 42.12. Seed 40 shows the Mazda sliding on oil at 43.60. In seed 32 the shield comes up at 46.64 and blocks a bale at 46.83. |
| 47.72–50.67 | A solo run down gravel road 624 crosses Áin. |
| 50.67–56.55 | Sæból at sunset, assisted Rookie, seed 445. Aron Máni activates the magnet at 51.27 and pulls a tyre from 23.6 metres away at 52.43. In the same run the camera jumps from tick 2,301 to 2,526. The tyre stays held until the trade for turbo at 55.12, tick 2,707. |
| 56.55–60.67 | **A separate Sæból take**, seed 294. The Redline already holds a turbo. The camera turns alongside the tractor as it overtakes. The item label follows the turbo while the magnet is still active. Aron Máni takes first at 57.28, uses the turbo at 57.57, collects oil at 59.05 and releases a third-level drift boost at 59.40. |
| 60.67–63.60 | A winter snowmobile run reaches its second consecutive goal at 62.08. |
| 63.60–68.32 | Two continuous motorcycle views in Álfadalur under the aurora, seed 24. The camera rises over the wing of the Lancer. The rider passes, collects a bale at 66.85 and gains two more places. |
| 68.32–81.83 | Five continuous views of the same Pro race at Hraun, seed 20. A low tracking camera follows the left flank of the Mazda, then a higher angle separates the two cars. A bale hits the Mazda at 76.60. Jói Afi passes a rival at 79.50, moving from fifth to fourth, then crosses the stripe at 80.68. |
| 81.83–91.83 | After the feeding minigame, the winter flock greets the tractor. *Þar sem allir bíða!* closes the hay sequence. Feed reaches the sheep at 83.68. At 85.37 the camera returns to Brekka at sunset. |

Race physics runs at 120 Hz. The bale launch, flight and overhead boost-strip shots use one tick per video frame for half speed. All other race views use two. The [shot checks](../scripts/heim-film/check.ts) stop a rebuild when updated physics move a required event outside its shot.

## Music and sound

This private edit starts at the first sample of the supplied *Riders on the Storm (Fredwreck Remix)* by Snoop Dogg featuring The Doors. Keep the film private and the standalone recording outside both the repository and game packages.

The music runs uninterrupted at its original tempo. The edit follows the 102 BPM beat. The mix leaves 4.7 dB of headroom before limiting and fades over the last 1.5 seconds. Engine audio follows recorded revs, throttle and boost. Farm vehicles use a speed-based estimate. Item effects follow the actual event frames in each take.

The stereo mix measured -14.3 LUFS integrated and -3 dB true peak before AAC encoding. Across the first 90 seconds, the lowest one-second stereo correlations with the supplied music were 0.9007 for the compact copy and 0.9041 for the master.

## Rebuild privately on macOS

Run `npm ci` in a fresh checkout. Install FFmpeg, FFprobe and an H.264-capable Playwright Chromium headless shell. Run these commands from the project root with `recording` set to the local stereo MP3 path.

```zsh
zsh scripts/heim-film/rebuild.zsh --check
zsh scripts/heim-film/rebuild.zsh --preview magnet trade combo stripe
zsh scripts/heim-film/rebuild.zsh "$recording"
```

Capture and playback verification always run headless. Set `SANDUR_SHELL_PATH` to a custom executable path or leave it unset for Playwright’s default. The project flag `SANDUR_HEADLESS_SHELL=1` works with either choice. For older film commands, an absolute path in `SANDUR_HEADLESS_SHELL` still works when `SANDUR_SHELL_PATH` is unset.

The rebuild writes both exports to `.studio/heim/film/` for inspection. Hardware encoding may produce different hashes even with identical timing. The private Git copies are one-time family viewing exports. Keep repeat encodes in `release/` to avoid adding another large file to every clone.

The shot check ties the 12-driver caption and chapter to the live grid size. It checks camera continuity, the bale and tyre impacts, item trades, drift charges and the pass into fourth. The [edit cues](../scripts/heim-film/cue-ticks.json) place the finish and its sound on the same rendered frame at physics tick 26,365.


## Winter on the road to Hraun

[Watch 12 seconds at Hraun](../media/hraun.mp4). The lens starts low at the CX-30’s rear wheel, then joins the chase camera as the valley comes into view. The [reference film](https://www.youtube.com/watch?v=ezoixH2YtUQ&t=763s) and its [shot plan](https://github.com/cth9191/cpp-motion-guide/blob/main/WHITEOUT.md) suggested using wind to reveal depth. The game renders its own powder, vehicle and landscape in Three.js. Light catches the high banks, loose grains move with the wind and the taller plumes fade as they approach the driver.

The run uses the High preset, sunset, winter, one car and the same control sequence as `makeDriver` for Hraun. It starts at physics tick 5,450. The engine follows the simulated RPM, throttle and boost. The 720p60 export contains 720 frames, with stereo engine, wind and gravel sound. Fixed-step capture is separate from the [live benchmarks](packages.md#frame-times).
