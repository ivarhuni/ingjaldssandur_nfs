# Sandur

[![Watch Sandur, the family racing film](../docs/images/promo/sunset.jpg)](../media/sandur.mp4)

[Play the 1:40.8 film](../media/sandur.mp4) · [Choose a chapter locally](sandur.html) · [Driving guide](../docs/play-guide.md)

Five pairs of headlights light up the runway. From Brekka, follow the pack over Sandsheiði, across Áin and back to the coast. Look for the eleven family plates at **0:43.2**, the five red Masseys at **1:00.0** and the Vorblóms Bikarinn start at **1:21.0**.

![The red Mazda drifting over the pale sand at Fjaran](../docs/images/promo/fjaran.jpg)

## Making the film

This cut runs 100.8 seconds, exactly 30% shorter than the previous 144 seconds. The cameras follow the [peach-beige Lancer build](https://github.com/ivarhuni/nfs_ingjaldssandur/commit/0cd9be58e6b97d0d18ac7dff057058af70af3eff) with Siggi’s plate updated to “Siggi á Sæbóli”. This snapshot predates the latest changes to gameplay. Its High setting rendered 50 shots at 3168 × 1782 on Apple M5 Max with Metal. The 6,048 frames resolve to 1920 × 1080 at 60 fps. Fixed-step capture is independent of real-time performance.

The private family cut uses the supplied recording of *Riders on the Storm (Fredwreck Remix)* by Snoop Dogg featuring The Doors. Its 42 bars at 100 BPM give each moving plate two beats. A Superstock overtakes the Mazda at Hraun between plate groups. The five Masseys have separate diesel pulses, with tyres, relays and shifts mixed against the music. Keep the film private. The recording stays outside the game packages.

## Rebuild on macOS

Install dependencies with `npm ci` in a fresh checkout. The capture needs Chrome, FFmpeg and FFprobe. If you lack the photographed snapshot, run `git fetch origin codex/lancer-peach-beige`. Set `recording` to the path of the original 383.408-second stereo MP3, then run either command from the repository root.

```zsh
# Preview one shot, or omit the shot name for a contact set.
zsh scripts/promo/rebuild.zsh --preview meeting
# Rebuild both films in an isolated directory under .studio.
zsh scripts/promo/rebuild.zsh "$recording"
```

The script prints the capture directory and checks each frame count, chapter time and full decode. Run `node scripts/promo/check-player.mjs` to exercise all twelve keyboard seeks offline at 320 and 1420 pixels. Pass the capture directory as its last argument to check a new cut before replacing either file.

The archived files below retain the original mix. On a fresh rebuild the music dip ends just before the Áin crossing at 21.0 seconds. The hook still lands at 21.6 seconds. The player check allows one frame of duration padding.

The local player tries the full master first and falls back to the smaller Git copy. Both H.264 versions have twelve seekable chapters and 48 kHz stereo AAC.

| File | SHA-256 |
| --- | --- |
| `release/sandur.mp4` · 419 MB | `087b62e268332b9e0ebf7ad481e39f4bff3789fb58ed04e4a4ca27e0613cf11c` |
| `media/sandur.mp4` · 65 MB | `8b2507609515098891475e54354cde9a6e02456124da3411e7258c417b6dc75d` |
