# Racing in Ingjaldssandur

[Play guide](../docs/play-guide.md) · [Circuits and survey overlap](../docs/tracks.md) · [Packages](packages.md) · [Á fullri ferð · 1 min 27 s](../media/a-fullri-ferd.mp4)

[![Jói Afi and Aron Máni in the driver picker](../docs/images/next/portraits.png)](../docs/play-guide.md#driver-and-number-plate)

## The family grid

A new profile starts with Aron Máni in the CX-30. Each of the [15 drivers](../docs/play-guide.md#choose-a-build) can use any of the 16 vehicles in Hlaða. Choosing a portrait also selects its vehicle, except for a resumed cup and the second driver in Pass & play. Both keep the same equipment. The first driver's selection lives on this device. Player two's choice lasts for the session. Neither seat needs a user account.

An unmodified plate follows the portrait. A personal inscription follows the driver across vehicle changes. Returning to the current driver's own name restores automatic naming. The game shuffles the remaining family plates on launch without giving a rival the player's inscription. The two drivers in Pass & play can use different plates on the same vehicle.

The [driver illustrations](../src/driver-art.ts) are original interpretations. Vísir’s [interview introduction](https://www.visir.is/g/2014557235d/ein-eftir-i-afskekktum-dal-a-vestfjordum) and [second programme](https://www.visir.is/k/clp25778?jwsource=cl) connect Bettý with the sheep farm at Sæból. A [local feature in Bæjarins besta, page 8](https://bb.is/wp-content/uploads/2017/03/39-5.pdf#page=8) discusses her silverwork and knitting. Those details inspired the illustrated scarf and silver sheep clasp. The outfit, face and expression are artistic choices. No broadcast audio or frames are bundled.

## How races reward steering

The eleven circuits in the [track atlas](../docs/images/circuit-atlas.webp) cover **33.94 km** for one lap at each venue or **101.82 km** for all 33 laps. The [default Cup](../src/cup.ts) covers **28.60 km** from Brekka through Sæból to Flugvöllur. Only Flugvöllur uses fictional paving. Road 624 keeps its surveyed length and its own time trial.

[Course version 4](../src/profile.ts) starts a new leaderboard at each location. The original, extended and first family layouts keep their own times and placings. A win on any layout counts towards the location trophy in the same assist category. Saved Cups retain the layout of each completed round so earlier Club margins use the right distance.

Each [lap](../docs/tracks.md#choose-a-lane) has two divided forks, two jumps and one or two shallow splash sections. Brekka, Hraun, Álfadalur and Flugvöllur also have a vertical loop. A driver can choose a boost or a prize before each divider. Corner assist follows that choice. Steering, contact, recovery and Magnet pickups respect the divider until the lanes merge. Pass & play keeps the strip and drops the prizes.

The [festival installations](../src/race-stunts.ts) are fictional. The [ramps](../src/race-jumps.ts) and [loops](../src/race-loops.ts) use distance along the underlying road so a ghost or a network car takes off and lands at the same points. Lift or brake in flight or in a loop and the game gradually carries the car through. The loop camera moves to the side and keeps the horizon level.

A tap moves the car onto a new line. Hold a slide into a bend and countersteer to open the arc. A clean release spends the stored charge. On an S-bend, steering into the opposite bend for 120 ms switches the slide without losing charge. A strip or active Turbo item defers the remaining drift thrust until the road boost ends. There are three levels. Brushing the verge gives up some charge while driving further into tall grass drains it. A pad can rescue a poor exit. The sharp bends at Hraun, Álfadalur, Háls and Sæból 3 need a deliberate lift or brake.

Circuit item rows use shapes as well as colours. A player can aim for help on the left, a mixed draw in the middle or an attack on the right. The race still makes a random draw. A driver in the lead and a driver at the back have different odds. A driver holds up to three items, and one press spends the front one. Rookie rivals hold one, Club rivals two and Pro rivals three. The assisted Rookie display uses a ring and automatic item use for children who cannot read a prompt at speed. The [controls guide](../docs/controls.md) covers shoulder buttons, small controllers, wheels and reassignment.

### Circuit prizes

All eleven circuits use the [nine shared prizes](../src/item-core.ts). Brekka, Sæból and Flugvöllur each add one. Each driver can take a prize from the same row. The host draws when the driver collects the cog, skipping the previous kind when possible. A second reel from a twin cog starts 0.35 s later. Matching prizes join when the reel stamps. A full rack usually leaves the cog in place. An assisted driver still waiting for a target can trade at that row.

| Prize | Single | Tvenna / Double | Þrenna / Triple |
| --- | --- | --- | --- |
| Basúka / Bazooka | Three presses, one rocket each | Two abreast per press | Three abreast per press |
| Eltiflaug / Homing rocket | One target | Two targets | Three targets |
| Boltabyssa / Gatling | 12 balls | 20 balls | 28 balls |
| Tundurdufl / Mine | One mine | Two in line | Three in line |
| Hvellur / Shockwave | One pulse | Radius ×1.35 | Two enlarged pulses, 0.5 s apart |
| Vörn / Guard | One stop in 7 s | Two in 10 s | Three in 12 s |
| Túrbó / Turbo | 2.2 s, or 6.5 s far behind | 3.3 s, stronger thrust | 4.4 s, stronger thrust |
| Rakettureið / Rocket ride | 4 s | 5.5 s | 7 s |
| Áramótaraketta / New Year rocket | Leader | First two | First three |
| Heyrúllubomba / Hay-bale bomb at Brekka | One bale | Larger blast, passes one projectile | Two side by side |
| Alda / Wave at Sæból | 6 m crest | 9 m | 12 m, 3.5 s |
| Þotuhreyfill / Afterburner at Flugvöllur | 12 m wash | 18 m | 24 m, 4 s |

**Fusion frequency.** A held pair’s third copy is eligible on 5% of seeded draws. The ordinary table weights stay the same. In a controlled sample on all eleven circuits, a pack driver chose every red or twin cog available, saved pairs and spent a single to make space. Before the gate, 82 of the first 88 runs produced a triple. With it, 22 of those 88 did, and 14 of 88 with the next eight seeds did. That is 36 of 176 runs, or 20.5%. All 176 produced a pair. This measures a deliberate collection strategy, separate from the assisted-driver sample. Run [the item balance tests](../test/item-balance.test.ts) to reproduce the combined draw count and the one-lap ghost check.

A volley of side-by-side rockets uses one collision test, with half-width capped at 4 m. A fused prize takes one pocket and one press. Guard reflects a rocket in its first 0.30 s, extended to 0.45 s for a triple. Rivals never reflect an assisted driver’s rocket. A boost, guard and another effect can run together.

**Hiti / Heat** adds 20% per flame to an attack’s reach. The maximum is 60%. A loaded slide gives one flame. Releasing a charged slide gives its tier when the press falls from 80 ms before release through 250 ms after, 350 ms after for a LAN guest or 400 ms after with assistance. The game judges the initial press even if the reel is still rolling or the button stays down. A jump grants one flame and aim assistance in place of a slide. A catch and a draft can each add one. Heat never increases the cost of a hit.

**Kjölsog / Draft** needs a car 6–24 m ahead and within 1.6 m of the same line, at a following speed of at least 20 m/s. The gauge fills in 1.5 s, or 1.1 s with assistance, and empties twice as fast. A full gauge gives 0.9 s of thrust and a flame for the next attack within 4 s. The minimum cycle is 4.5 s. Club and Pro rivals earn only the flame, after 2 s.

**Krókur / Hitch** deploys after 0.2 s holding Use item with either rocket, a mine or a hay-bale bomb. Releasing sends it behind. A rear projectile or four pelts spend it. A tailgater can trigger a bounce. **Grip / Catch** needs a free pocket. Tap on the green ring in the last 350 ms before a targeted rocket or bale arrives, 450 ms for a guest or 600 ms with assistance. A success grants 0.5 s of immunity and one hot charge. Fusing reloads the magazine and keeps the extra flame on its first shot. An early tap fires the front prize and blocks catching for 0.5 s. Assisted drivers never fumble, and assisted Rookie cannot deploy the hitch accidentally.

A hit may wobble, bounce, spin or flip the car. A spin locks the controls for 0.55 s and a flip for 0.9 s. A tractor’s lock is 70% as long. With Corner assist the driver keeps steering and pays 55% of the speed cost. Club and Pro rivals keep the hitch away from an assisted pursuer and lower a fused attack to level one when aiming at an assisted driver. A longer Gatling stream can still find others, but cannot charge that driver for more than twelve pelts. The hit reactions, car-specific poses and lock times are defined in [the item rules](../src/item-core.ts) and [the pose driver](../src/reaction-pose.ts).

### Three-lap times

Each lap gained 747–863 m over the first family layouts. A paired simulation compared Quick race and individual Cup rounds across all eleven circuits. The stock CX-30 ran on Rookie in automatic with twelve cars, at 120 Hz and with grid and item seeds 624–631. Times run from green to the end of lap three. The Cup test saved and restored between rounds. Brekka appeared on two of the four routes.

| Driving script | Quick race | Cup round | Median added time by course and mode |
| --- | ---: | ---: | ---: |
| Corner assist, accelerator held | 3:51–4:23 | 3:51–4:24 | 52.71–70.19 s |
| Unassisted, steering, braking, nitro and items at 10 Hz | 2:26–2:44 | 2:22–2:44 | 33.43–42.22 s |

The race times show the range of course medians. The last column compares runs with matching seeds, grids, modes and courses. All 44 median increases fell in the 30–90 second target. Of 368 individual comparisons, 12 fast runs gained less than 30 seconds, with the smallest gain at 13.28 seconds. The fast script won all 184 races and the throttle-only script won none. These measurements describe automated inputs. Human finish times will vary.

## Racing with different skill levels

The skill comparisons below come from earlier builds with 14 vehicles. See [Three-lap times](#three-lap-times) for the longer circuits.

With **Byrjandi / Rookie** and **Beygjuaðstoð / Corner assist**, one rival sets a steady pace. A second rival stays close for passing practice, then drives independently for the last 440 m. In 33 simulated starts per steering style, the car that only accelerated never won. Occasional random taps earned 19 wins. Reacting to incoming bales after 350 ms earned 24. None of those runs got stuck against a fence. The test measures the game’s response to inputs. It cannot predict what a child will enjoy.

The two largest prompts in assisted Rookie show what matters next. A shield and a button show how to block. An arrow suggests a sidestep only when there is room. A curved arrow asks you to keep turning. A straight arrow signals a charged exit. On manual controls a rival’s shield and a draining hourglass distinguish a guard from brief immunity. The indicators also expose localized text to assistive technology. Before automatic deflections we tested 257 sidestep cues. Following the arrow after 350 ms cut hits from 159 to 77. It led to three new contacts with other cars while avoiding five. A driver can always choose a different line.

Every seat's draw takes 1.5 seconds: a reel of twelve icons slows over the prizes that seat's table and cog lane can award, settles on a neighbour and clicks onto the prize drawn at pickup. The first tap during the draw queues the item and slams the reel to the result: at most 0.25 seconds then remain once 0.15 seconds have passed, and no draw ends under 0.4 seconds. The stamp, its sound and its rumble share one `reveal` event. A new press is needed after each pickup. Bots wait the whole draw plus their own reaction delay. The Training Ground keeps a 0.55-second settle for its fixed prizes. If a guard is drawn under threat it can block immediately. A guard that would expire during an active warning can cover that approach once. After a hit, bots wait 12 seconds before targeting that assisted Rookie with another bale. A bale already in flight can still land. Over 132 full races the number of bale hits within 12 seconds of damage fell from 21 to one. Total contacts stayed similar.

A Club rival lights a flame on 15% of its attacks in a bend and a Pro rival on 35%. A drift pilot uses its own tyre and spark state. Club and Pro rivals can wait for a jump within 60 m, on 25% and 60% of chances respectively. Pro rivals try a catch on 25% of eligible incoming shots. A rival never aims a hot shot at an assisted driver or catches their shot. The child’s one-button assist can fire an attack during a slide or off a ramp after the prize has been on show for 0.8 s.

In solo Rookie races with Corner assist, an incoming threat must have held its own dashboard warning continuously for 120 simulation ticks (one second) to cause damage. Switching the selected threat resets that timer. A guard or existing immunity takes priority. A late warning triggers a deflection with a green sprout, **Þú slappst! / Rescued!** and a rising chime. The cue stays below the portrait for up to 0.72 seconds. A fresh warning clears it. A save gives no immunity or bonus.

**Three-pocket Rookie sample.** Run `SANDUR_ITEM_SAMPLE=1 npx tsx --test test/item-balance.test.ts` with a stock CX-30 on all eleven circuits, seeds 624–631, Corner assist and full throttle at 120 Hz. Each of the 88 drives has a paired run that skips damaging hits on the driver. Median finish-time cost was 0.000 s, 90th percentile 0.583 s and maximum 2.444 s (Sæból 1, seed 628). The targets are 0.10, 0.90 and 2.50 s. There were 57 hits, 50 drives without a hit, at least 1.008 s of warning and no lost steering ticks. One ordinary mine caused a soft flip on Villingadalur, seed 625. Traffic can diverge after a skipped hit, so the difference includes the rest of the race.

Across 660 scripted starts, increasing the warning minimum from 600 ms to one second cut damaging contacts from 423 to 245. The final sample counted 363 deflections and no unannounced hits. At 60 Hz, the 11 damaging tyre hits had at least 61 warning samples, the 55 oil hits and 179 bale hits at least 60. The sampler can first observe a warning one physics tick after it starts. Display stalls can reduce visible warning time.

| Assisted Rookie input in 33 full races | Wins at 600 ms | Wins at one second |
| --- | ---: | ---: |
| Throttle alone | 0 | 0 |
| Irregular taps | 19 | 20 |
| React after 350 ms | 24 | 25 |
| React after 500 ms | 22 | 22 |

Rookie Cup winners can try Club. Club champions who finish at least 10% ahead in two rounds can try Pro. **New cup** returns to the saved difficulty. A retry keeps the same starting side. One Pro rival uses the player’s steering, drift and boost physics. A second joins the Pro Cup roster and commits more nitro on the last lap at Háls. Neither adjusts its speed to match the player.

| Unassisted Pro input | Ordinary race wins | Three-lap Cup wins |
| --- | ---: | ---: |
| 3 decisions per second, 60 m preview | 20 / 66 | 15 / 66 |
| 4 decisions per second, 140 m preview | 44 / 66 | 29 / 66 |
| 4 decisions per second with steering errors | 80 / 132 | 51 / 132 |
| Same script with drift | 132 / 132 | 128 / 132 |
| 10 decisions per second, steering alone | 111 / 132 | 89 / 132 |
| Same script with trained drift | 131 / 132 | 130 / 132 |

The Cup tests used its actual rival rosters and completed all three laps. Ordinary races use the course’s usual lap count. All 462 combinations of 14 vehicles, three builds and eleven circuits have won a Cup race in scripted trials. The trained script reads the road precisely and won by a median 22.48 seconds. That margin was particularly large at Háls.

### Racing the drift champion

After a Pro Cup win, **Prófa · Atvinnumaður+ / Try Pro+** offers another Cup with the same roster and courses. The front driver plans a line every 190 ms, takes longer slides and spends nitro on open exits. Against a Turbo road vehicle, the champion starts with a quarter of the extra top speed and engine power. Masseys keep their whole Turbo advantage. Grip and fuel stay the same. The champion never adjusts to the player’s pace. This rival only appears by choice. A loss still offers a rematch. Normal Cup progression and unlocks are independent of this challenge.

| Pro+ Street driver script | Round wins | Median gap to first rival |
| --- | ---: | ---: |
| Trained 10 Hz drift | 77 / 132 | +0.72 s |
| Delayed 4 Hz drift with steering errors | 21 / 132 | −4.97 s |
| 10 Hz steering without drift | 0 / 132 | −17.96 s |
| Delayed 4 Hz steering without drift | 0 / 132 | −21.64 s |

The trained script finished within two seconds of the champion in 54 rounds, up from two on ordinary Pro. Its win count varied from two to twelve per circuit over twelve attempts each. All 264 ordinary control runs retained their finishing times. Across 1,386 Pro+ garage trials the script won at least once for each of the 154 vehicle and track pairs. Turbo won 344 of 462, down from 385 before partial class matching. Street won 224 and Rally 192. Applying that same adjustment to tractors left four Massey and track combinations without a win in the test, so the tractor class stayed unchanged.

We also ran the default Pro+ Cup from Brekka through Sæból to Flugvöllur in the CX-30. Each nine-lap trial saved and resumed between rounds. The table gives Cup victories in 12 attempts, with different seeds for each round.

| Input | Street | Turbo before class matching | Turbo now |
| --- | ---: | ---: | ---: |
| Trained digital drift at 10 Hz | 3 | 12 | 11 |
| Analog drift at 4 Hz, delayed by 250 ms | 0 | 8 | 6 |

Turbo remains the strongest kit. The delayed driver won no Brekka rounds in either current setup. These results measure scripted inputs. Human difficulty and physical controls remain open.

To check the spread across vehicles we also ran 504 full Pro+ Cups with the trained script. Each route uses 14 vehicles and three rotations of the same three seeds per kit. Each vehicle won a Cup on every tested route with at least one kit. This sample covers more vehicles and fewer seeds than the 12-seed CX-30 study.

| Three-course route | Street wins out of 42 | Rally | Turbo |
| --- | ---: | ---: | ---: |
| Brekka, Sæból, Flugvöllur | 14 | 8 | 42 |
| Ástún, Hraun, Samkomuhúsið | 28 | 28 | 23 |
| Sæból 1, Álfadalur, Sæból 3 | 16 | 14 | 38 |
| Sæból 3, Villingadalur, Háls | 30 | 24 | 39 |

The champion now looks 6–52 m ahead depending on closing speed. Across the same 132 trained runs, rear impacts fell from 82 in 30 races to three in three races. Peak closing speed fell from 26.07 to 7.59 m/s. The delayed driver saw seven rear impacts. Side scrapes in the trained runs fell from 210 to 134, though the largest single speed loss rose from 0.60 to 0.82 m/s. Nine checks against parked cars and cars moving at 5 or 12 m/s completed without contact.

A last-place driver separated from every rival by 100 m can earn a longer surge from Turbo, Magnet or a clean hit on a driver ahead. This requires at least three active drivers and respects the vehicle speed limit. In a controlled comparison starting 150 m back, 636 of 792 runs regained at least one place within 40 seconds after the change, up from 469. Only eight reached first. Blue and red bias the draw. Choosing a lane helps, but the best choice varies with position and the next turn.

## Hearing the race

The [engine](../src/engine-core-worklet.js) is a model of the machine: each cylinder fires into its own pipe, and the pipes, silencer, air box and block ring as their sizes say. The sizes for every vehicle are in [engine-specs.ts](../src/engine-specs.ts). Load, gear changes, nitro, a lift, a hit and the bumper camera each change the sound. The [nearest five cars](../src/engine-pack.ts) have engines of their own and pass with a Doppler shift, and the rest of the field is one loop. The grid wakes from the back. Hosts without an audio thread play loops baked from the same model. `npm run sound-lab -- engines` renders and measures them all. Nobody has judged them by ear yet. Starting a boost sounds once when power first reaches the vehicle, even if corner assist cuts it several times. The score opens at the start, adds drums on the final lap and leaves the songs at their original speed and pitch. See [Hearing the valley](sound.md) for the mix, both split-screen seats, the LAN and arena paths, and the blind listening page.

A held nitro request can wait for corner assist to release the brakes. After 190 ms a quiet click and **BÍÐUR / WAIT** acknowledge it. A supported controller can give one light pulse. The valve opens only when power arrives. The diesel knock and pressure release, mechanical shift, grass brush, drift charge and the tyre sound on the runway have separate tuning. A final calibration brought the CX-30 wait click above the rest of the mix by 1.1–2.2 dB in four assisted test events.

The earlier release tested the foreground cues in desktop Electron and offline Chrome with and without the sound in the same scene. The main matrix uses three vehicles, dry and wet conditions, two engine paths and three seeds. Each runtime checks 576 item cues, 288 drift cues, 504 countdown, hop, landing and lap cues and 72 nitro starts. These require a peak of at least 5 dB above background in one band and four audible time and frequency windows. Another 336 checks per runtime measure shifts, engine power dips and diesel pressure with separate thresholds. All 3,552 core checks passed. A separate wet-runway check passed 396 measurements across the 14 vehicles available at the time. After the final wait-click adjustment we repeated the 144 nitro checks and both assisted Mazda drives. The fallback engine still has less pronounced shifts.

The new assist chime passed 432 comparisons across Chrome and Electron. Its smallest measured contrast was 5.49 dB and every sample cleared at least five time and frequency windows. We measured the rendered mix. Perceived clarity on speakers remains open.

### Reproducing the ford crossing

Use the stock CX-30 in Quick race at Brekka. Hold the pedal with steering assistance on. The shallow crossing begins at 1,372 m, after the loop. Take a second pass at an angle with stereo sound. The leading tyre should start the splash on its side, a skim should sound lighter than the deep channel and the rear wheels should leave a short wash. Pause midstream, enter Photo mode, resume, then restart. Listen for a single entry splash per visit. Repeat in split screen and let the drivers separate.

The [spray](../src/race-fords.ts) and [sound](../src/stunt-sound.ts) use the same [bank profile](../src/race-ford-depth.ts) and rotated wheel offsets. The shader estimates a droplet’s launch point from the current speed and lateral motion. It corrects for the road grade behind the car. Abrupt changes of direction can move that estimate. The game keeps a fixed pool of spray geometry and uses no water forces in the steering or lap simulation.

Run `node --import tsx --test test/race-fords.test.ts test/split-views.test.ts test/stunt-sound.test.ts` for bank alignment, flight and exit coverage, separate camera views and the order of the stereo cues. The automated cases check timing and state. Use the drive above to judge the sound against the engine and the view through the spray.

## Playing together

The host runs up to 12 seats in Circuit or eight in Karmageddon. All computers need matching builds with [LAN protocol 8](../desktop/lan-rules.json). Each family member can change Corner assist in the lobby. That setting also controls pickup width, gentler hits, guard use and automatic item timing per driver. The host times all three pockets, catches, hitches and release windows. Guests see their own queued press, heat preview, waiting reels and active effects. The game sends at most 32 shots and 32 recent events per frame. The guest waits for the host at the results screen.

The host receives the rear aim with the item press. [Network playback](../src/network-powers.ts) checks held prizes and events against the selected course and keeps a thrown parcel at its landing point after it touches down. The [circuit tests](../test/network-circuit.test.ts) cover these cases.

Two earlier eight-seat loopback tests used real local TCP with 42 ms of simulated delay each way and scripted inventories. With eight magnets, all four manual players queued their press and all four assisted players used their own timer. In a second test with four pairs of drivers, all eight views agreed on each of the four incoming bales and blocks. These tests ran on one Mac. They do not establish cross-computer performance.

## Design reviews

The family’s target is 9.5 out of 10 from each reviewer. The table keeps the individual scores for the reviewed versions. The first three rows met the target. The other areas remain in review.

| Feature | Codex | Fable | Opus |
| --- | ---: | ---: | ---: |
| Driver selection, portraits, plates | 9.6 / 9.6 / 9.7 | 9.5 / 9.5 / 9.5 | 9.5 / 9.5 / 9.5 |
| Motorcycle and rider | 9.8 / 9.8 | 9.5 / 9.5 | 9.6 / 9.5 |
| Extended circuits, Cup, local network | 9.6 each | 9.5 each | 9.5 each |
| Driving, drift and assist | 8.8 | 6.6 | 7.2 |
| Item strategy and controls | 8.7 | 7.4 | 7.5 |
| Pickup art, lanes and feedback | 9.5 | 7.6 | 8.2 |
| In-race display | 9.3 | 8.0 | 8.2 |
| Engines and effects | 9.5 / 9.5 | 7.0 / 6.5 | 7.0 / 7.5 |
| First Pro+ rematch | 9.7 | 6.0 | 6.0 |
| Pro+ with partial Turbo matching and drift tip | 9.6 | 6.0 | 6.0 |
| Assisted Rookie, 600 ms | 9.7 | 6.0 | 7.0 |
| Assisted Rookie, one second and portrait cue | 9.8 | 7.0 | 8.0 |

The first Pro+ review flagged course and kit balance and unclear drift instructions. The revised prompt explains how to hold and release the handbrake in both languages. The results checks use staged standings. The Cup tests above use simulated driving. Feedback on the first Rookie build led to the one-second threshold and a separate save cue below the portrait. We tested six screen sizes, including a busy view with both a held item and a turn prompt.

Fable and Opus still flagged the advantage of Turbo and the high share of assisted saves. The save cue now clears on a new warning. Its short duration needs playtesting with a child. The reviewers had the default Cup data and the garage sweep. We separately rechecked all 528 Street rounds and ran another 504 full Cups across the fleet. The review scores predate those additional checks.

Astra played through an assisted Hraun race and a manual Ástún race with scripted controls at normal speed in Chrome. It verified finish, save and reload. Those runs exposed overlapping results buttons and a jumping oil warning. The buttons now fit in Icelandic and English and a reduced-motion finish repaints once after resizing.

The Codex audio reviewer listened to rendered mixes. Fable and Opus could inspect source and measurements only. Ratings describe the revisions those reviewers saw. Later fixes to the pause menu, oil warning, repeat targeting, bumper badge and CX-30 wait sound have targeted tests. They have no new unanimous score. Physical controls, speakers, a child’s play session and native Windows remain unverified here.

## What to test together

1. Open **Skiptast á / Pass & play** and choose Brekka. Pick different names on the same vehicle. The ghost, vehicle, weather and steering help should carry across the handoff. Random items stay out of this timing contest.
2. Run **Vorblóms Bikarinn** with the suggested three circuits. Drive three laps, finish the round and return to the menu. Resume should preview the saved route, points and difficulty. An unfinished lap starts over.
3. Compare a 135 Heritage and the Surtur 900 at idle, under acceleration and on a lift. Repeat in rain with music. Listen for charge stages, a warning before a hit and confirmation when your item reaches a rival.
4. In a private room, let the slower driver finish after the winner. Check each driver's position on both machines. Hosting is a deliberate action in the desktop multiplayer screen.

## Repeating the checks

Run `npm run build` and `npm run package:portable` first. Browser tests use throwaway storage. Automated times come from the game clock, which can run faster than real time in integration tests. Frame measurements use the normal display clock on packaged builds.

| Check | What it exercises |
| --- | --- |
| `node --import tsx --test test/family-circuits.test.ts test/race-forks.test.ts test/race-jumps.test.ts test/race-loops.test.ts test/race-fords.test.ts` | Longer laps, both branches, ramp and loop transitions, splashes and assisted pace |
| `node --import tsx --test test/circuit-items.test.ts test/input.test.ts test/lan-input.test.ts test/network-circuit.test.ts` | Circuit-specific draws, queued rear aim, controller bindings and hosted item playback |
| `node scripts/check-drivers.mjs --portable` | Decoded artwork, the custom grille plate, cancellation, garage, HUD and a fresh session |
| `node scripts/check-cup.mjs --portable` | Three rounds, retries, saved progress, reload and rematch |
| `node scripts/check-duel.mjs --assist --rain` | Two plates on one vehicle, cancellation at handoff, a ghost chase and rematch |
| `node scripts/check-pads.mjs` and `node scripts/check-joycons.mjs` | Virtual controllers, including individual Joy-Cons and the paired grip |
| `node scripts/check-racing-audio.mjs --sweep` with and without `--portable` | Scripted Web Audio races in offline Chrome and Electron. Run again with each of `--drift`, `--transients`, `--nitro`, `--assists` and `--shifts` separately. |
| `node scripts/check-circuit-play.mjs` | Icelandic and English at 720 × 390, assisted cues, early item press, nitro, pause, restart and home |
| `node scripts/check-results.mjs` | Controller handoff, short Icelandic and English windows, reduced-motion redraw on resize |
| `node scripts/check-cup-levels.mjs` | Synthetic results in both languages, champion rematch, saved level, focus, retry and launch |
| `node scripts/check-room.mjs` | Simulated eight-driver room, invitation, standings, safe default and deliberate exit |
| `SANDUR_RACE_SWEEP=1 npm test` | Vehicle, kit, track, opponent and assist combinations |
