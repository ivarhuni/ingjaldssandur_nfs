# Síðasti hringurinn

[Watch the 72-second film](../media/sidasti-hringurinn.mp4) · [Ten chapters](../scripts/pursuit/chapters.json) · [Sandur, the valley tour](sandur.md)

Brekka and Sæból open the film. Jói Afi brings the Soul Red Mazda CX-30. Guðni drives the red Massey Ferguson 135. Kristján Guðmunds leans the Surtur 900 into the rain at the airstrip. They meet on gravel at Brekka as the sun sets.

| Time | Look for |
| --- | --- |
| 0:00 | The green roof, garden fence and old fjárhús |
| 0:07 | The three drivers and their vehicles |
| 0:21.6 | The starting grid at Brekka |
| 0:26.4 | Green light |
| 0:33.6 | Jói releases his first drift boost |
| 0:49.2 | Hay bales in the chase |
| 1:00 | The cut to the final sprint |
| 1:04.2 | The Mazda crosses the line |
| 1:04.8 | Back to Brekka, then the sea |

## How the race was filmed

The film uses the game's original models, terrain, effects and vehicle physics. Scripted controls reproduce the chase. The cameras follow the same 120 Hz simulation from lights out, then jump ahead for the finish. The first two competitors cross in a continuous view. The closing camera moves around a held frame of Jói in third place. The [replay check](../scripts/pursuit/check.ts) verifies 15 race events and the order of all three arrivals.

The recorded build on 13 December predates the revised Pro opponent, the latest markings and the final game sound pass. The [rebuild script](../scripts/pursuit/rebuild.zsh) selects the archived source and applies the four changes used for those takes inside its own temporary folder. Later gameplay edits cannot change the filmed result.

The music edit uses the supplied *Riders on the Storm* (Fredwreck Remix) by Snoop Dogg featuring The Doors. The sound mix follows vehicle speed and camera position. Keep the film private. The private Git video includes the edited soundtrack. The standalone recording stays in the family’s local library. The game packages contain neither the film nor the recording.

## Reproduce the take on macOS

Use the full repository history, installed project dependencies, Chrome, FFmpeg and ffprobe. Set `RECORDING` to the path of the supplied stereo master for the final command. The first two commands can run without music.

```zsh
zsh scripts/pursuit/rebuild.zsh --check
zsh scripts/pursuit/rebuild.zsh --preview brekka formation dash light
zsh scripts/pursuit/rebuild.zsh "$RECORDING"
```

Each run prints its scratch directory. The full render writes `sidasti-hringurinn.mp4` (master) and `sidasti-hringurinn-phone.mp4` (compact) under its `.studio/pursuit/` folder. Both are 1080p60. After checking the compact film, copy it manually to `media/sidasti-hringurinn.mp4` to replace the Git copy and update the hash below. Expect minor pixel and compression differences across renderers. The replay and camera checks use event timing.

The archived film retains its original mix. Fresh rebuilds keep all four engines running across the cut from the grid to the signal at 24 seconds. The camera changes at simulation tick 72.

## Playback checks

The full master and Git copy both decoded through 4,320 frames and ten chapter markers. Both measured −15.4 LUFS. The Git copy is 44,493,422 bytes, SHA-256 `7e924b5046cd35844f0c23316371e91f6a199316db4b62a2e52cd796a0905962`. Offline Chrome played both through chapter seeks at 390 × 804 and 1420 × 920. The earlier 720p30 phone attachment was a separate export. The rebuild script produces only the two 1080p60 files above. Actual phone playback remains unverified.

## What changed after the phone cut

The Git edition keeps the same length, drivers, music and finishing order. The lens sits closer to the finish and follows Guðni past the line. The motorcycle and tractor now share a continuous 300 ms sound transition. A pitch reset at 61.2 seconds caused a jump of roughly two semitones. After the correction the largest step on either engine over the same interval was 0.012 semitones or less.

Four visible drift releases have matching pops. The boost at 29.317 seconds follows Kristján’s motorcycle. Jói’s visible contact at 48.808 seconds stays in the mix. A second contact that happened out of frame at 53.3 seconds is silent.
