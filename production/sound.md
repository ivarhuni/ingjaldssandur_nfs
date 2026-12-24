# Hearing the valley

The first sound to judge is the engine with the throttle pinned. Lift, and the block keeps turning while the intake dies away. A car overtaking on the right should climb in pitch, cross the listener and fall away. Follow it into a covered passage and the wind drops. Sound comes back from the walls. A horn in the open is answered by the cliffs that really stand there, one clear return between 1.3 and 2.8 seconds later, darker and from their side.

## Following a sound

[Soundtrack](../src/audio.ts) owns the lifetime of a drive. The loading card prepares samples and primes the circuit seats, LAN view or arena roster with the sound gates closed. Pause, photo and exit close the gates. The [studio](../src/sound-studio.ts) owns the effects and music sliders, speech, warning and impact dips, and the [master](../src/master-worklet.js). The master delays both channels by 1.5 ms, measures the samples and the three quarter-sample positions between them, then applies one gain to the stereo pair. Its release has 80 ms and 400 ms stages. When a worklet cannot run, the [compressor and clipper](../src/mix-bus.ts) stay in service.

- [Engine dimensions and firing](../src/engine-specs.ts) drive the cylinder model on the player’s car. Five [nearby rivals](../src/engine-pack.ts) have individual engines. The distant field shares one sound. On older hosts, loops baked from the same engines take over. [Ground](../src/ground-sound.ts) reads the surface beneath each side of the vehicle, including bridge boards, the steel plates of the rings, washboard before the bends, water, snow, winter wheel tracks, and out on the heath tall grass, mud and ice. Air stays on when the wheels leave the ground, the revs climb and the motors and the song step back until the landing (`breathe` in Road, `lull` in the mix director). Behind the wheel, [glass and steel](../src/cabin.ts) stand between the driver and the road.
- [Road](../src/road-sound.ts) keeps the engine and tyres separate from the short cues. [RaceFoley](../src/racing-foley.ts) hears a race event once, including on LAN. [ItemSounds](../src/item-sounds.ts) selects the layers for a launch, tracks a flying shot by identity, and changes the interval between warnings. Heat raises the bright layers and gives the low layers more weight. The delay on the [impact event](../src/impact-events.ts) leaves time to hear the mechanism before the blast. A blast further off also arrives as late as sound is slow.
- Short sounds are drawn once from code as stereo strips and then played as samples. [strip-bank.ts](../src/strip-bank.ts) holds the machinery. [Item strips](../src/item-sound-bank.ts), [the machine’s own strips](../src/drive-bank.ts) for boost, gears and landings, and [the toys of the heath](../src/toy-strips.ts) are its families. [ToySound](../src/toy-sound.ts) reads the hits of [the rough run](../src/rough-run.ts) by their serial number, so none is missed and none is played twice. A new toy needs a strip and a line in `clips`; test/toy-sound.test.ts fails until it has both.
- What the road says is one more family, [valley-strips.ts](../src/valley-strips.ts). [Passing](../src/passing.ts) sends off a breath of air for each post, rail, arch and farmhouse of [stands.ts](../src/stands.ts), so early that it is loudest when the thing is alongside, and one for a car that misses by a hand. [RivalHorns](../src/rival-horns.ts) gives every driver a horn with a rhythm of his own, blown when he greets, draws level or holds a grudge. [FlockBell](../src/flock-bell.ts) rings 130 m before the sheep that cross. The bar at the gate counts, the horn on it says go, a lap has a bar and the last lap a bell. On the grid the neighbours’ engines follow [the same revs](../src/show/pack-revs.ts) that shake their exhausts.
- The show after the race is [festive.ts](../src/festive.ts): a shell is seen first and heard late, by its distance, and the mountains answer. Rain follows `stage.shower`, and [Ambience](../src/ambience.ts) lets thunder walk four to nine seconds after `stage.flash`. When a car hangs in the air the valley opens by up to 10 dB under the thinner engine.
- A shared [voice pool](../src/voice-pool.ts) admits 24 one-shot sounds across item strips, impacts, small contact sounds and animal calls. A layered impact takes one slot. Priority decides first, then the quieter sound gives way. Up to six item loops follow moving shots and active equipment. Dialogue has a dedicated path. The [mix director](../src/mix-director.ts) lets warnings, pickups and close blasts through the background.
- [WorldSound](../src/world-sound.ts) chooses the ambience from the camera, checks terrain between rivals and the listener, and follows the course pieces that are actually in play. The dry impacts have one room send. In a race without a room the impact kit can supply its own valley tail. [Cliffs](../src/cliffs.ts) looks over the terrain in 24 directions, two at a time, and gives the three taps of the mountain echo in [space.ts](../src/space.ts) their delays and sides. Impacts are pressed round on their own bus, so a blast no longer pulls the engine and the song down through the master limiter. The song’s tunnel return stays under the music slider. The [music director](../src/music-director.ts) filters the song and adds original percussion while the media player keeps its speed and pitch. The player’s library stays on their machine.
- In split screen the seats are panned 35 percent left and right, with 3 dB off each engine and ground. Two identical cars have a 2 percent tuning difference. Seat two’s warning sounds a fourth lower. Both seats share one crowd and one item cursor. The nearer seat places passing cars. The first camera places the shared landscape. The leading seat supplies the final lap for the song.
- A network seat uses the received engine speed with 90 ms smoothing. [Karmageddon](../src/arena-audio.ts) reports world positions and speeds to the same pack used on the road. The arena keeps its own limits on breakage and booms. None of the audio changes a race tick or adds a network field.

## Reproducing the checks

Use the repository’s Node setup and ffmpeg. All browser commands here run with Playwright’s headless shell. Leave `SANDUR_BROWSER` unset. The shell is muted. These checks provide measurements and recordings for a family listening session.

| Run | Checks |
| --- | --- |
| `npm run ci -- --only sound-lab` | Engine drive cycles, contacts, impacts, rooms, animals and scene cues. Look at the WAVs, spectrograms and JSON in `.studio/sound-lab/`. |
| `npm run ci -- --only racing-audio,loudness,music` | Cues over a moving field, including all twelve launches and alerts over a sounding boom. The song check also measures imports and the slider at maximum. |
| `node scripts/check-racing-audio.mjs --portable --sweep` | Three random seeds, wet and dry, the CX-30, motorbike and Massey, worklet and fallback. Repeat separately with `--room=tunnel`, `--drift`, `--transients`, `--nitro`, `--assists` and `--shifts`. |
| `npm run sound-lab -- scenes --only music-,film-,weapon-` | Reactive music, scenes and item sequences through the game’s mixer. |
| `npm run sound-lab -- scenes --only moment-` | Blasts, crashes, jumps, the start, the show, a passing storm and runs along the golden shoes of the heath inside a whole race. |
| `npm run sound-lab -- scenes --only mix-` | The same drive on every course, in every vehicle and in every weather, and two seats of a split screen: how far apart they are in loudness. |
| `npm run sound-lab -- cpu --base 8a896a8` | Render cost and calls to the audio graph against the start of the work. Run separately from other performance checks. |

The fresh faders are .7 master, .4 music and .85 effects. The earlier .8, .65 and .85 mix remains a stress case. The targets are −21.4 LUFS for songs on a fresh profile, at least 6 LU of lift for a large boom, 4.5 for a full crash and 4 for a landing, and no more than −1 dB true peak. The before and after recordings use the same controls. The listening page alone matches the two loudness levels in each pair.

## Blind listening

Run both commands from the repository root.

```sh
npm run sound-lab -- scenes --base 8a896a8 --only listen-,pass-30
npx tsx scripts/sound-lab/listen.ts .studio/sound-lab/scenes .studio/sound-lab/listen.html
```

Open the resulting HTML file locally. The page includes all sixteen recordings and both fonts. The tunnel pair uses a sound lab setup. The current courses have no tunnel. To include a ninth pair, save two stereo recordings of the same high-speed run as `listen-pace-today.wav` and `listen-pace-next.wav` alongside the other recordings before generating the page. A and B are shuffled independently for each pair when the file is made. Choose a heart, reveal the answer, then move to the next pair. A and B on the keyboard start and stop a take. Left and right change pairs. Selections last until the page closes. The earlier game had no ghost. For that comparison its story bell plays the new melody.

## Sources

The engines, tyres, spaces, instruments, effects and [scene score](../src/scene-score.ts) are original work made by this repository. Their samples are generated locally. No external recordings were added. The existing songs and recorded family lines retain their original provenance. See [music](../docs/music.md) and [story audio](story-audio.md).

| Committed data | Generator | Origin |
| --- | --- | --- |
| [Beat times](../src/soundtrack-beats.ts) | [beats.ts](../scripts/sound-lab/beats.ts), commit `35afc6f`, 19 December 2026 | Original analysis made by this repository, deterministic with no random seed. Four of the seven race tracks have a sufficiently regular beat. The rest use a free drum fill. |
