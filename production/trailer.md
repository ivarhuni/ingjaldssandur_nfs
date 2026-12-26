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

## Music for every trailer

A trailer carries only hip hop or other fun, uplifting tunes from the owner's own [game playlist](../docs/music.md#playlist-reference), never music composed by agents (owner, 22, 24 and 25 December 2026). The song keeps its own speed and pitch.

## Picture

The film opens at Brekka, passes the hall at Vorblóm and climbs past Þorsteinshornið. After Sæbólsvík, watch the red Massey Ferguson 135 Redline boost on the old runway. It reaches 317.4 km/h at 3:05.6 with the Turbo setup. The CX-30 returns at Sandsheiði and crosses Áin at 3:32.7. The last camera glides back over the beach at Sæból.

All 54 shots use the game engine at gameplay revision `6bac35d`. They include 54 seconds in chase and wide views, 100 seconds from additional cameras tracking active races and 70 seconds of moving landscape views. The game ran at 120 simulation steps per second. Each pair of steps supplied one picture. The renderer drew at 2880 × 1620 on High and reduced each frame to 1920 × 1080 before adding the titles. Capture ran independently of real-time screen recording. The film hides the race HUD.

The [course notes](../docs/tracks.md), [place names](../docs/geography.md), [elevation](../docs/elevation.md) and [roadbook](road-624.md) distinguish the geography from the invented circuit links and widened racing roads. Terrain and roads adapt ÍslandsDEM and IS 50V from Náttúrufræðistofnun and Vegagerðin under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Address information comes from HMS. Building dimensions derive from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Sound

The original instrumental *Northbound / Fracture* runs for 112 bars at 120 BPM. A three-note phrase passes between felt hammers, bowed strings and driven guitars. It opens up at the shore and returns over the final title. The cue sheet is `scripts/trailer/fjord-score/cues.csv` in the history (see [Rebuild](#rebuild)).

The engine, shift, tyre, bridge and weather sounds follow the game simulation. Rival revs use speed and gear estimates. A separate mix follows each camera and carries the sound across cuts. The bridge joints briefly take over from the beat during the final crossing.

## Checks

- Both H.264 movies decoded end to end. The full edition contains 13,440 frames and the smaller one contains 6,720. The frames have evenly spaced timestamps and a keyframe at every chapter. Tests found no consecutive identical or blank 160 × 90 samples outside the opening and closing fades.
- Camera and vehicle checks covered 13,440 poses, including 9,240 frames of driving and 23,400 opponent positions. The 117 loaded game modules matched their source hashes. The closest camera clearance from terrain and water was 0.829 m.
- The 48 kHz stereo AAC track measured −14.3 LUFS and −2.0 dBTP. All 61 timing checks matched the lossless master at zero sample lag, including every cut. The checks were numerical. A human listening pass remains open.
- The local player passed offline Chrome checks from 320 to 1440 pixels wide. The tests jumped to all thirteen chapters by keyboard and pointer.

## Heim fyrir jól · v1.4.0

The story trailer starts *Nothing But You* at 177.48 s and plays it to 280.98 s at its own speed and pitch, with a 0.05 s fade in. On 19 December 2026 the start was measured to see whether it cuts a word. It does not. The last sung syllable before it peaks at 177.17 s, and no voice pitch is left by 177.27 s. The start lies on the downbeat that opens the next section, where the next held note enters at about 178.2 s. It stays where it is. These are measurements, and nobody has listened for this question yet.

No mission in the game starts a song partway. The player always starts a song from its first sample or resumes it where it stopped.

## Trailers recut to the playlist · v1.5.2

Every trailer on the website now runs on a song from the [game playlist](../docs/music.md#playlist-reference), and each tile credits it. On 22 December 2026 seven films were cut again from their finished pictures. Six had carried composed scores. The seventh, Á fullri ferð, had *Black Betty* slowed to 96.8 per cent to fit a 120 BPM edit.

The cuts sit on the beats of the song, tracked in the recording. Passages join a whole number of beats apart, on a bar line where the song allows it, and never inside a sung word. Each film ends on its song's own ending. Engines, tyres, water, impacts and voices come from the earlier masters. The music drops by up to 8.5 dB while somebody speaks, and by up to 11 dB in Leiðarljós. The four other films already used their songs at the recorded speed.

These are recuts of finished pictures, so their lengths follow those pictures. The rule of 90 to 120 seconds applies to new trailers.

| Film | Song | Seconds used from the song | Length | Where picture and song meet |
| --- | --- | --- | --- | --- |
| Dýfan | Freeland · Mind Killer | 18.9–108.4, 200.4–202.9 | 92.0 s | The drop at 42.9 is the front tyre meeting the ford. The last sung line closes under the title |
| Leiðarljós | Fluke · Switch/Twitch | 167.0–183.7, 196.2–217.1, 233.8–250.5, 557.2–570.4 | 67.5 s | The trail chimes from the game stay in the mix. The song rings out over the last picture |
| Hjólför | Killing Joke · The Death & Resurrection Show | 23.2–64.9, 387.7–412.2 | 66.3 s | The band enters as the bazooka fires |
| Heim í hlað | Septembre · I Am Weightless | 0.1–14.7, 18.5–57.5, 118.2–146.7 | 82.3 s | The final refrain carries the ride home |
| Ljósin í dalnum | Cirrus · Back on a Mission | 0.3–16.3, 73.4–82.3, 89.4–116.8, 27.7–34.6, 9.4–11.7, 18.6–27.7, 192.3–214.8 | 93.4 s | The breakdown is the blackout and the drop starts the pursuit. The instrumental moment at 81.7–82.0 fills the step from 82.3 to 89.4 |
| Grjót og glóð | Killradio · Scavenger | 0.2–51.0, 132.4–157.2 | 75.7 s | The film and the song open on the same beat |
| Á fullri ferð | Spiderbait · Black Betty | 4.3–87.0, 201.3–205.2 | 86.7 s | The guitar break is the loop and the last chord rings out under the title. One sung line, 34.5–36.4, is replaced by the refrain at 40.3 |

The masters read −14.0 to −14.3 LUFS with true peaks of −1.6 dBTP or lower. A machine transcription found no strong language in the passages used. *I Am Weightless* and *Back on a Mission* have some elsewhere, so those passages stay out. The levels, frame counts and cut points were measured. Nobody has listened to the seven films yet.

## New trailers · December 2026

On 24 December 2026 the owner asked for the trailers to be made again, only on hip-hop or upbeat songs. Each new film is filmed from the game of the day on High at 1920 × 1080 and 30 frames a second, without the HUD, and not one picture comes from an older film. It runs on its song at the recorded speed and pitch, with one gain for the whole song. Every cut falls on a beat tracked in the recording, and passages join on bar lines with a 12 ms crossfade. Under the song lies the game's own engine, road, water and weather sound, about 9 dB lower. Nobody speaks. The only words on the pictures are the film's name and the game's.

| Film | Song | Seconds used from the song | Length | Where picture and song meet |
| --- | --- | --- | --- | --- |
| Dalurinn | Snoop Dogg feat. The Doors · Riders on the Storm | 1.26–10.71, 245.95–295.35, 333.00–361.15 | 87.0 s | Rain in the song is rain in the picture, first and last. The sun is out on the first drum, and the drum falls away as the headlamps go out |
| Allt í botn! | Christopher Lawrence · Rush Hour | 282.68–339.21, 424.03–441.93 | 74.4 s | The lights turn green on the last beat before the build. The full beat enters with the double helix at Ástún, and the song steps down as the car crosses the line |
| Heim í hlað | Paul van Dyk · Nothing but You | 192.49–264.56, 368.05–388.40 | 92.4 s | The beat returns as the tractor comes over the crest. The bass leaves as it stops in the yard |
| Hjólför | Cirrus · Back on a Mission | 0.26–34.55, 189.98–212.81 | 57.1 s | The wheels leave the gravel as the groove enters. The bass drops out as the car stops at the river and comes back with the bow wave |
| Ljósin í dalnum | Fluke · Switch/Twitch | 166.94–200.38, 217.08–250.46, 556.82–571.57 | 81.6 s | The headlamps come on with a bar of the breakdown, the full beat enters with the green lights at Samkomuhúsið, and the lamps go out on the last chord |

## Rebuild

The film is retired and neither the repository nor the website carries it, so its sources left the tree on 24 December 2026. Commit `fc2f8ee2` is the last one that has them: `git archive fc2f8ee2 scripts/trailer | tar -x` brings back `scripts/trailer`. They recreate the edit from the historical game revision. `rebuild.zsh` stops when `package-lock.json` differs from the one of that revision, as it does today, so run it in a checkout of that time.

Run `zsh scripts/trailer/rebuild.zsh` from a full Git checkout on macOS with the locked npm dependencies installed. The original capture used Node 25, an installed Chrome with WebGL 2 and WebCodecs H.264 support, Xcode with C++20, Python 3.11 or newer, FFmpeg with libx264 and ffprobe. The script extracts the filmed game from local Git, links the existing dependencies and writes to a fresh directory beneath `.studio`. Its final line gives the new release folder. Existing releases stay untouched. Browser and codec versions can affect the encoded bytes.

Use `zsh scripts/trailer/rebuild.zsh --plan-only` for a lighter run. It recreates the edit list, camera poses and stereo score. The full rebuild runs `scripts/trailer/audit.py` on both local movies.
