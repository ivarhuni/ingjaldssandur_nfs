# Need For Speed: Ingjaldssandur design guide

A parent should be able to hand over the controller after a lap, and a local driver should recognize the next bend before reading the map. Keep those two tests in view from the first sketch through the packaged build.

## The valley

Start with [geography](docs/geography.md), [tracks](docs/tracks.md) and the evidence behind each site. Keep a record of which features were measured, estimated from imagery or invented for play. Fit the road to the relief, then check the silhouettes of the houses from driver's height. Never imply private farm lanes are public routes. Temporary festival gates and tournament results are fiction.

Preserve the relationship between Brekka, Áin, the old airstrip and the pale beach. The historic strip was gravel. In the game, only Flugvöllur gets a paved circuit. On every other road including 624, keep wheel tracks, loose shoulders and unpainted mineral surfaces readable through rain, low light and distance. Match stone impacts and dust to tyres without changing handling. Compose sunset toward the open water with orange and red against the cooler slopes. Keep snow tied to surface inclination and height. In rain, read reflections from the same sky as the car and track. Keep lamps legible without clipping the red bodywork.

## Visual language

Use the supplied local Barlow family for controls and Barlow Condensed for speed, timings and racing signage. Reserve italic display type for brief labels and numbers. Let route 624, the valley skyline, the atlas and the garage's numbered bays carry local identity. The game uses ink navy, white, vermilion and glacial cyan. Reserve the darker vermilion fill `#ce3515` for focus. Pair it with a white leading mark. Keep the original wordmark and its road 624 shield distinct from other games. Use text as well as colour to distinguish gain and loss, assisted results and pending actions. Target at least 12 px for small copy at the minimum desktop size. Aim for 4.5 to 1 text contrast over the moving world.

### Menu motion and home

Menu motion uses five tokens from `src/flow.ts`, each kept to one job. OUT (`cubic-bezier(.16,1,.3,1)`) for anything arriving; IN (`cubic-bezier(.5,0,.75,0)`) for anything leaving; POP (`cubic-bezier(.3,1.45,.55,1)`) for a picture landing on a heading, a value word or a number; SPRING (damping 0.62 at 1.35 Hz, a 29-stop `linear()` curve exposed as `--spring`) for the focus slab only; BRAKE (`cubic-bezier(.1,.62,.2,1)`) for the car only. The overshoot in POP and SPRING is deliberate for a four-year-old, and confining each to one job keeps the rest of the menu still. Animate transform and opacity only. A screen's contents are real and focused from the first frame: motion decorates and never gates input.

Home is two hero cards over five rows, left of the painted car, never over its bodywork. Bikarinn (ink, vermilion edge) and Saga (teal, glacial edge) each carry a picture, a name on one line, their progress as pictures (a trophy per circuit won, a sticker per chapter) and a small live window: racers crossing a chequered flag, the red Massey passing sheep and Brekka's white house with its green hipped roof. Only the focused card's window runs at full speed. Progress also lives in each card's accessible name. The five rows (Hraðkeppni, Frjáls akstur, Hlaða, Fleiri leikleiðir, Stillingar) are one size, each with its picture and a chevron. Everything else is one press in, under Fleiri leikleiðir, pictured the same way.

Give the player the centre of the screen. Put standings and timing high, map and speed low. Protect instruments over bright scenery. Show the button the driver actually bound alongside the item or drift prompt. Use the same shapes for a cog, a hay bale and a spare tyre on the road and in the display.

## Drivers and garage

Keep all [15 driver portraits](docs/play-guide.md#driver-and-number-plate) distinct at controller distance. Start a new profile with Aron Máni in the Soul Red Crystal CX-30 (`#ac0922`). Preview the starting vehicle when a portrait has focus. Selecting it changes the build, except when a resumed cup or a shared race fixes the vehicle. Confirm a plate before the first drive of each session. Keep the driver's own lettering through vehicle, paint and language changes. Shuffle rival plates at launch.

Compare the [portraits](docs/images/next/portraits.png) with the [story close-ups](docs/images/next/duo.png), the tractor cab and the last page of the logbook. Jói Afi is 62, clean-shaven, with a wave of brown hair and smile lines. Keep the little gap in his smile. Aron Máni is a big four-year-old, 117 cm tall, with straight brows over blue eyes and a firm chin. His golden blond hair is combed in the same wave as his grandfather's, with one loose lock on the forehead. He smiles with his mouth closed, a little higher on his left. When he grins he shows one normal row of small teeth, and the hairline seam between the front two shows only close up. He wears a zip jacket with a knitted yoke, work trousers and wellies. In [Our Lap](production/story.md), either can drive and both answer with glances and gestures. Leave the words to the family playing together.

Bettý's knitted scarf and silver sheep clasp draw on [her account of farming at Sæból and making silverwork in winter](https://bb.is/wp-content/uploads/2017/03/39-5.pdf#page=8). The portrait, clasp and starting vehicle are creative interpretations.

Show changes on the rotating vehicle in **Hlaða**. The [16 vehicles](docs/play-guide.md#choose-a-build) include eight family cars, five red Massey Fergusons, the Eldur Surtur 900 motorcycle and two original Sandur designs. Keep Lundi’s puffin wings legible and Toggi’s recovery boom clear of the camera. Keep body colour and trim separate. Every Massey has steel uprights, cross rails and a cab roof even when the glass is missing. Weather Heritage and Lowboy around exposed edges. Check lean, rider clearance and tyre contact on the motorcycle.

## Play

Make the first successful turn easy. Test with keyboard, gamepad and wheel labels. Keep the next action evident when players swap devices. A held driving button must never dismiss a result. Keep split times, personal bests and match scores distinct. Allow a driver to restart an activity without losing unrelated records.

Give twelve drivers room to choose a line on the [eleven circuits](docs/tracks.md). Allow [about four minutes](production/racing.md#three-lap-times) for three Rookie laps with Corner assist and the accelerator held. Archive earlier layouts separately. **Vorblóms Bikarinn** rewards consistency over three circuits of three laps each.

Show both choices at a [fork](docs/tracks.md#choose-a-lane) before the divider. Cyan arrows lead to speed, a question mark to a prize. Respect the driver’s choice through steering assistance, contact, recovery and Magnet pickups. Each lap has two forks, two automatic jumps and one or two splashes. Keep the horizon level in the four vertical loops. These festival features are fictional. Use distance along the base road for ghosts and network play.

Give each driver three pockets for [race items](docs/play-guide.md#circuit-racing). Show the front one large, the others as pictures, and never a number. Let style, not luck, make a shot bigger: a slide adds a flame, and the flame looks the same under the window, on the shot and over the driver it is coming at. Let race position influence the draw and show only eligible prizes. Capture the aim on the first press, including a queued rear throw. Give the target a warning and a chance to dodge or block. Keep the line past mud clear and tall grass visible. Let a driver charge a slide across an S-bend and release it for a boost. Pass & play gives two drivers one timed lap each in the same vehicle and conditions. Keep the strips and drop the random prizes. Road 624 stays a downhill time trial with splits and a ghost.

[Free Roam](docs/play-guide.md#free-roam) starts at Brekka. Place the first star and treasure straight ahead. Let drivers return a borrowed quad or six-wheeler anywhere at low speed. Keep the seven treasures separate from story progress. Make it easy to return to 624. Valley tour and Photo mode let a family stop at familiar viewpoints.

[Karmageddon](production/karmageddon.md) rewards well-timed contact and playful farm powers on a temporary 148 m airfield deck. Keep the power, recharge time and mapped buttons visible even with reduced motion. Networking stays off until someone chooses to host or join. A private [LAN room](desktop/lan-rules.json) seats up to twelve drivers on a circuit or eight in the arena, including the host.

For Drift, [GT7’s drift trials](https://www.gran-turismo.com/us/gt7/manual/worldcircuit/06) informed the use of marked sections. [Criterion’s handling notes](https://steamcommunity.com/games/1846380/announcements/detail/6398004206851967459) informed the focus on connecting slides. Our own two layouts use ten gates, automatic slide assistance, generous steering and a score target. A child can hold the throttle and concentrate on alternating sides.

## Assets and engineering

Use original procedural meshes, shaders and sound with licensed local assets. Keep generation sources, license and attribution close to derived data. Reference photographs guide proportion and colour. Do not redistribute them without the appropriate rights. Keep assets available offline and share geometry, materials and texture allocations where ownership is clear.

Give each engine a distinct idle, firing rhythm and response to load. Check the 135 Heritage, CX-30 and Surtur 900 on the same bend. Keep the three drift chimes, item warnings and tyre sounds audible with rivals close by. Music and effects have independent volume controls.

Blender is an authoring tool. Keep the editable CX-30 and Turbine 5 sources in [art/blender](art/blender), including the Python generators. Work with the native Blender command line and its Python API for parametric panels. Export the small mesh tables the game loads synchronously. Compare the same camera before and after at rest and at speed. Check seams with the wing both on and off, front steering, moving wheels and all body kits. Players need no modeling software.

The scene uses metres and positive Y up. Validate camera aim and ground contact on slopes, preserve wheel radius and mirror orientation, and reset transient effects on retry. Prime expensive shader programs before driving. Dispose GPU resources when leaving a mode. Keep simulation results stable under variable frame times. Target 120 Hz on the development Mac. Measure each of the three [graphics presets](docs/play-guide.md#graphics) separately. Keep the high-resolution path independent of the physics tick. Clamp filters and requested samples to device limits. Preserve the working-era [Brekka](docs/brekka-reference.md) geometry and the orange [Guðnabúð](production/sandsheidi.md) in every tier.

## Design loop

1. Describe what the driver needs to see or do. Capture the current state, including a short viewport.
2. Sketch alternatives within the existing game. Check geographic claims and input paths. Use the user-requested gameplay and visual critiques for new modes.
3. Build the smallest playable version. Drive it with the actual camera, include a difficult lighting case and check the failure path.
4. Compare matched frames and motion, fix the highest-impact issues, and repeat with a fresh profile. Record the result, costs and remaining assumptions in production notes. Keep evidence of the playable build distinct from trailers and concepts.
