# Need For Sandur · Ingjaldssandur

This production record describes the retired trailer at `6bac35d`. It predates the revised farm roads, tractor cabs and family plates. See the [current game](packages.md).

The 3 minute 44 second film visits all eleven circuits and the Road 624 time trial. Every garage build takes the lead. The lines beside the chapter titles trace the courses from their actual driving geometry. Both editions included chapter markers for each farm or car.

| Start | Course | Featured vehicle | Sky |
| --- | --- | --- | --- |
| 0:00 | Brekka | 2025 Mazda CX-30 | Sunset |
| 0:24 | Ástún | 1989 Volvo 240 Estate | Daylight |
| 0:40 | Samkomuhúsið | 1995 Mitsubishi Lancer | Aurora |
| 0:56 | Hraun | Red 135 Fjall | Rain |
| 1:12 | Villingadalur | 2003 Subaru Legacy | Sunset |
| 1:26 | Háls | 2001 Subaru Legacy Wagon | Daylight |
| 1:40 | Álfadalur | Red 135 Lowboy | Aurora |
| 1:56 | Sæból 3 | 2018 Mazda CX-3 | Sunset |
| 2:10 | Sæból 1 | Red 135 Heritage | Rain |
| 2:24 | Sæból | 1998 Toyota Corolla | Daylight |
| 2:42 | Flugvöllur | Red 135 Superstock | Sunset |
| 2:56 | Flugvöllur | Red 135 Redline | Aurora |
| 3:12 | Road 624 | 2025 Mazda CX-30 | Sunset |

## Picture

The film opens at Brekka, passes the hall at Vorblóm and climbs past Þorsteinshornið. After Sæbólsvík, watch the red Massey Ferguson 135 Redline boost on the old runway. It reaches 317.4 km/h at 3:05.6 with the Turbo setup. The CX-30 returns at Sandsheiði and crosses Áin at 3:32.7. The last camera glides back over the beach at Sæból.

All 54 shots use the game engine at gameplay revision `6bac35d`. They include 54 seconds in chase and wide views, 100 seconds from additional cameras tracking active races and 70 seconds of moving landscape views. The game ran at 120 simulation steps per second. Each pair of steps supplied one picture. The renderer drew at 2880 × 1620 on High and reduced each frame to 1920 × 1080 before adding the titles. Capture ran independently of real-time screen recording. The film hides the race HUD.

The [course notes](../docs/tracks.md), [place names](../docs/geography.md), [elevation](../docs/elevation.md) and [roadbook](road-624.md) distinguish the geography from the invented circuit links and widened racing roads. Terrain and roads adapt ÍslandsDEM and IS 50V from Náttúrufræðistofnun and Vegagerðin under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Address information comes from HMS. Building dimensions derive from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Sound

The original instrumental *Northbound / Fracture* runs for 112 bars at 120 BPM. A three-note phrase passes between felt hammers, bowed strings and driven guitars. It opens up at the shore and returns over the final title. Read the [cue sheet](../scripts/trailer/fjord-score/cues.csv).

The engine, shift, tyre, bridge and weather sounds follow the game simulation. Rival revs use speed and gear estimates. A separate mix follows each camera and carries the sound across cuts. The bridge joints briefly take over from the beat during the final crossing.

## Checks

- Both H.264 movies decoded end to end. The full edition contains 13,440 frames and the smaller one contains 6,720. The frames have evenly spaced timestamps and a keyframe at every chapter. Tests found no consecutive identical or blank 160 × 90 samples outside the opening and closing fades.
- Camera and vehicle checks covered 13,440 poses, including 9,240 frames of driving and 23,400 opponent positions. The 117 loaded game modules matched their source hashes. The closest camera clearance from terrain and water was 0.829 m.
- The 48 kHz stereo AAC track measured −14.3 LUFS and −2.0 dBTP. All 61 timing checks matched the lossless master at zero sample lag, including every cut. The checks were numerical. A human listening pass remains open.
- The local player passed offline Chrome checks from 320 to 1440 pixels wide. The tests jumped to all thirteen chapters by keyboard and pointer.

## Heim fyrir jól · v1.4.0

The story trailer starts *Nothing But You* at 177.48 s and plays it to 280.98 s at its own speed and pitch, with a 0.05 s fade in. On 19 December 2026 the start was measured to see whether it cuts a word. It does not. The last sung syllable before it peaks at 177.17 s, and no voice pitch is left by 177.27 s. The start lies on the downbeat that opens the next section, where the next held note enters at about 178.2 s. It stays where it is. These are measurements, and nobody has listened for this question yet.

No mission in the game starts a song partway. The player always starts a song from its first sample or resumes it where it stopped.

## Rebuild

The original [film sources](../scripts/trailer) can recreate the edit from the historical game revision.

Run `zsh scripts/trailer/rebuild.zsh` from a full Git checkout on macOS with the locked npm dependencies installed. The original capture used Node 25, an installed Chrome with WebGL 2 and WebCodecs H.264 support, Xcode with C++20, Python 3.11 or newer, FFmpeg with libx264 and ffprobe. The script extracts the filmed game from local Git, links the existing dependencies and writes to a fresh directory beneath `.studio`. Its final line gives the new release folder. Existing releases stay untouched. Browser and codec versions can affect the encoded bytes.

Use `zsh scripts/trailer/rebuild.zsh --plan-only` for a lighter run. It recreates the edit list, camera poses and stereo score. The full rebuild runs [the audit](../scripts/trailer/audit.py) on both local movies.
