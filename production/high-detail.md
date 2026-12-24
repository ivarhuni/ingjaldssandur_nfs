# Driving on High

[![Brekka, 108 km/h](../docs/images/high-detail/brekka.jpg)](../docs/play-guide.md)

| Hraun at 104 km/h | Háls at 106 km/h |
| --- | --- |
| ![The chase camera keeps the Mazda visible](../docs/images/high-detail/hraun.jpg) | ![Layered basalt and light across the valley](../docs/images/high-detail/hals.jpg) |

The [reference clip](https://www.reddit.com/r/OpenAI/comments/1yk2oka/made_with_gpt_63_astra_threejs_webgpu/) guided the lighting. At 8.7 seconds a shallow bank gives way to dark ripples and a long sun reflection. Farther ridges are much paler. The game uses the local [elevation model](../docs/elevation.md), Icelandic field textures and an original shoreline treatment. The reference footage stays outside the game.

## Cab glass and lettering

[![Rally in daylight, Super at night and Max at sunset. Compare the full model, previous distant model and current distant model.](../docs/images/high-detail/tractor-glass.png)](../docs/images/high-detail/tractor-glass.png)

Look at the crossed bars above Mundi’s plate and the seat behind the Super’s clear rear window. The Rally and Max keep the angle of each flat pane as they pull away. The Super keeps the four clear windows on its moving cab. The two retro cabs stay open. The lettering on the nameplates and badges now keeps its brightness on all five tractors.

The three columns use the same camera. Across 60 views of the five tractors in four light conditions, the mean absolute difference in the vehicle crop relative to the full model fell from 7.30 to 6.43 per RGB channel on a 0–255 scale. The rear lamps and some steel edging still differ.

A moving camera crossed the detail boundaries in daylight and under the aurora. A pass at 12 m used a crowded field and a second pass at 20 m kept the Super among the nearest rivals. Of 384 frames, 148 matched the old output exactly. Each of the remaining 236 frames was closer to the full model, with a 14.1% drop in total absolute error across the 480 × 336 crops.

Each visible distant Super adds one draw and eight triangles. Across 33 matched race views that amounted to four more draws on a base of 4,954 and 32 extra triangles. Speeds and distances were unchanged. [Packaged timings](packages.md#frame-times)

## Summer at Brekka

[![Summer grass climbs between broken basalt shelves. A red Massey leads the Mazda past Brekka and the old fjárhús.](../docs/images/high-detail/brekka-summer.jpg)](../docs/images/high-detail/brekka-summer.jpg)

The grass reaches farther into gullies in the [elevation model](../docs/elevation.md). Exposed rock is cooler grey and shaded more continuously across the crest. Grass colour, individual ledges and the summer cloud density are artistic choices based on the family photographs. More distant slopes keep their aerial perspective. In winter, the banks and tributaries share the same cloud thickness.

Seventeen High views against the warmer prototype matched on speed, distance, geometry, draws, textures and program counts. A daylight test tracked terrain points over twelve frames near the grid and another twelve at the bend. Compared with the earlier rock treatment using lighter mist, the mean change in fine brightness detail rose from 0.348 to 0.364 at 42 metres and fell from 0.621 to 0.619 at 177 metres, on a 0–255 scale. The highest ledges still have a stronger grey band than the view from Hraun.

[![Full, previous distant and revised distant tractors in three views](../docs/images/high-detail/tractor-paint.png)](../docs/images/high-detail/tractor-paint.png)

The tractor roofs and curved mudguards reflect the same ridge and sky as the close models. Preserving the pressed seams and exhaust caps costs 120–848 triangles per distant tractor. Across 60 matched views the mean absolute RGB difference from the close model fell from 15.95 to 9.71 on the roof crops and from 9.63 to 7.30 across the vehicles. The rear glass, chipped Heritage paint and lamp centres still differ.

In 33 driving views covering the eleven courses and road 624, draw counts, speed and distance held steady. Submitted triangles increased by 9,312 on a total of 19,694,259, about 0.05%. [Check the packaged frame times](packages.md#frame-times) or [watch the pass at Sæból](../media/heim.mp4).

## Massey wheels and summer hills

[![Guðni and Mundi at race speed. Full model on the left, previous distant model in the middle, revised one on the right.](../docs/images/high-detail/massey-rivals.png)](../docs/images/high-detail/massey-rivals.png)

Follow a red Massey out of the first bend. The wheels now retain their dark dishes, bolt holes, lettering and strips of light on the rim. The front and rear tyres rotate at their own rates. The roof and steel bars stay visible around the driver. The distant model uses one opaque draw, so the glazing and the brightest reflections still change slightly at the transition.

At 13 metres, all 60 matched views across five tractors, three angles and four skies came closer to the full model. The mean luminance-weighted absolute colour difference in the 480 × 336 crops fell from 9.687 to 7.465 on a 0–255 scale. These comparisons hold the camera still. A separate moving camera crossed the actual detail boundary in both directions for each tractor.

[![The field passes the old sheep sheds at Brekka, with summer grass growing between the exposed ledges.](../docs/images/high-detail/summer-fell.jpg)](../docs/images/high-detail/summer-fell.jpg)

At Brekka, look above the old fjárhús as the road climbs. Grass runs into the gullies and the basalt shows through on the steeper faces. The [height model](../docs/elevation.md) is unchanged. The colours and locations of the exposed stone are interpretations of the family photographs. Some of the dark bands still repeat too regularly.

Seventeen terrain comparisons matched the previous mesh, draw, texture and program counts. In a daylight crop 177 metres along the course, contrast at scales of 1.5–6 pixels rose from 2.90 to 4.18. Across twelve frames, the mean change in fine detail at matched terrain positions fell from 0.635 to 0.620 on a 0–255 brightness scale.

Across 33 live views, the two changes together added 153,952 triangles to a total of 19,540,307, an increase of 0.79%. Draw counts, speed and distance were unchanged. [Packaged frame times](packages.md#frame-times)

## Braking in the pack

[![Mazda CX-30 and Land Rover brake lamps and the CX-3 headlights in three matched views](../docs/images/high-detail/ride.png)](../docs/images/high-detail/ride.png)

**Left** shows the full car. **Centre** shows the earlier distance model. **Right** shows the revised model. Look at the rings on the red Mazda and the pool of light around the Land Rover’s stop lamps. The CX-3 keeps its two round projectors as the camera pulls back.

On High, a distant road car now leans and pitches with its suspension. The wheel centres and calipers stay on their axles. A single draw handles the visible lamp glows across the field. Each driver controls their own brake lights. The CX-30 also keeps both exhaust cutouts clear of the body paint.

- Across eight cars, five driving states and four skies, all 160 views came closer to the full model. In 424 × 308 crops the mean luminance-weighted absolute RGB difference on a 0–255 scale fell from 3.93 to 2.55. For the 32 braking views it fell from 7.21 to 2.03.
- A second camera test moved into and out of the simplified models at 28 m/s wheel speed. Subtracting the same view with the full car held in place separated the change in the model from camera motion. Across eight actual switches, the mean difference between consecutive residual images fell from 5.34 to 4.50 on a 0–255 scale. A small jump remains.
- In 33 High driving views covering the circuits and Road 624, draws fell from 5,045 to 4,954. A view with only distant lamps can cost one more draw. The change added 392 triangles across the 33 views. Driving speeds and distances matched. [Frame times](packages.md#frame-times)

## Cars pulling away

[![A close model followed by two versions of the same distant car at thirteen metres](../docs/images/high-detail/rivals.png)](../docs/images/high-detail/rivals.png)

Each row uses one camera. On the left is the full car for reference. The middle shows the earlier distance model. The right shows the panel and wheel upgrade before the suspension pass. Look for the spokes of the green Volvo, the rear glass on the Mazda and the spare wheel on the Land Rover.

The eight road cars now keep their original panel edges, lens contours and window reflections when the pack spreads out. The wheels use the same rotation, blur and pause state as the close car. The small gold caliper stays fixed as the spokes sweep past. A distant car uses a single opaque draw for the whole body and wheels. The two detail settings for models and shaders must both be High.

- At 13 metres, 64 pairs cover eight cars from two angles in daylight, sunset, rain and aurora. In a 348 × 304 centre crop of the 2112 × 1188 render, the mean luminance-weighted absolute colour difference from the full model fell from 10.63 to 3.44 on a 0–255 scale. Each view improved. All 112 close controls matched, as did 48 distant controls for the five Masseys and the bike.
- Four moving-camera runs crossed the switch in both directions, with wheel speed set to 28 m/s. All eight frame differences decreased. Camera motion contributes to those differences. This earlier version still baked the glow into the body.
- Across 33 High chase views at 2376 × 1336, every course and Road 624 kept the same draw counts and driving results. The GPU received 89,557 additional triangles over the previous 19,450,358. See [packaged performance](packages.md#frame-times).
- Distant winter gravel now softens fine banks as they shrink below a pixel. Two stretches at Hraun showed about 3% less fine-detail variation when tracking the same patch of ground. Both close crops matched the prior build. The distant banks lose a little contrast.

## Mist and tyre tracks

[Watch gravel skip and snow break up](../media/gravel-and-snow.mp4) in three roadside views. The nine-second silent clip shows one physics step per frame at 24 FPS, one fifth of game speed.

[![Sunset from Brekka, looking out toward the sea](../docs/images/high-detail/low-cloud.jpg)](../docs/images/high-detail/low-cloud.jpg)

| Winter at Háls | The outside tyre at Brekka |
| --- | --- |
| ![Snowbanks breaking up around the exposed gravel](../docs/images/high-detail/ruts.jpg) | ![Heavier stones skip out from the dust](../docs/images/high-detail/tyres.jpg) |

High draws two soft layers of mist across the hills in daylight and at sunset. The wind, ridge shadows and cloud bank drive both layers. The same light reaches the water on the hillside, keeping thin streams from cutting dark lines across the mist. Their height and density are artistic choices.

The outer tyre casts a wider fan as the vehicle slides. Packed ruts throw fewer large stones than loose gravel. Snow clumps break up within 85 ms of hitting the ground. The ruts have uneven lips of powder alongside the darker, exposed gravel. These are visual details. Grip and steering are unchanged.

## Light and weather

[Watch Átta augnablik · 32 s](../media/atta-augnablik.mp4)

| A break in the rain at Brekka | Lanterns by Samkomuhúsið |
| --- | --- |
| ![Shafts of light over the wet bends](../docs/images/high-detail/squall.jpg) | ![The little hall in lights above the meadow](../docs/images/high-detail/festival.jpg) |

On High, three layers of slanting rain shift against one another as the camera moves. The valley, sky and water share the storm pattern. Look away from the bright opening to catch part of the rainbow. This is an artistic projection. The festival balloons, miniature hall, pinwheels and star trails are racing decorations.

The Mazda’s tinted windows show the driver’s helmet and the seats. On gravel the dust fans out along each tyre’s path. Snow leaves a narrower trail. Gaps in the boost markings let the ground show through in both seasons.

[![Summer grid passing Brekka on the gravel](../docs/images/training/brekka.jpg)](../docs/images/training/brekka.jpg)

| Sæból in the rain | A winter race at Hraun |
| --- | --- |
| ![Red reflections in wet gravel](../docs/images/training/saebol.jpg) | ![Powder rising behind the tyres](../docs/images/training/hraun.jpg) |

| Sunset at Brekka | Headlights on Háls |
| --- | --- |
| ![Gold on the gravel near the first boost](../docs/images/high-detail/gravel.jpg) | ![Dipped beams lighting the snow ahead](../docs/images/high-detail/headlights.jpg) |

In daylight and at sunset the same cloud bank shades the road, paint and hills. A projection centred on each starting grid approximates the sky across the valley. At night the headlights follow the car through a slide. The snow picks up a tint from the aurora. The terrain, light and water effects interpret the existing survey. Grip, roads and collision geometry are unchanged.

| Old fjárhús at Brekka | The farmhouse after dark |
| --- | --- |
| ![Wooden gates, white gables and worn basalt](../docs/images/high-detail/gates.jpg) | ![Lit rooms and recessed windows](../docs/images/high-detail/home.jpg) |

The [family photographs](../docs/brekka-reference.md) guide the forms and colours. The timber grain, curtains, gravel and tractor marks are artistic details. The yard uses the same stone texture as the field edges. At Sæból the wave slope and the breaking crest share a filtered tile. Áin has separate foam around crossings.

Fine gravel and tread patterns fade with distance. The glow uses brightness and the speed blur uses evenly spaced samples to reduce sparkle in motion. In a fixed daytime Brekka road crop the mean brightness step between neighbouring pixels dropped from 5.45 to 3.11 in the isolated gravel comparison. A still image cannot measure temporal shimmer.

With a fixed camera and only the wheel turning at 114.63 km/h, the largest brightness change at the lip fell from 62 to 14 levels out of 255 in 31 frames sampled at 120 Hz. A fitted wing now reflects in the rear window. Its shape uses an approximation of the blade and supports.

At 42 metres in the Brekka daytime chase, High drew 755,091 triangles in 223 submissions. The previous sample drew 753,740 in 224 at the same speed and position. The rainy gravel approximates the sky and horizon. Nearby objects can be absent from its reflection. Very close blades still show flat edges. View the [packaged frame times](packages.md#frame-times) separately.

## Render costs

The latest 28 matched chase views on High retained the same vehicle speeds, distances, 4,254 combined draw calls and 16,271,047 triangles as the previous build. The material now samples the light in the mist. Equal submission counts alone cannot establish its GPU cost.

Across twelve successive frames at Hraun, 79,996 reprojected road samples measured a change in fine detail from 1.272 to 1.299 brightness levels on a 0–255 scale. The 95th percentile rose from 3.082 to 3.170. Very fine winter detail can still shimmer in motion.

The earlier 28 matched chase views covered all eleven circuits. Each pair used the same route, 120 Hz simulation, seed, speed and distance. Total submissions fell from 4,284 to 4,254. Submitted triangles rose from 16,209,459 to 16,271,047 (+0.38%). See [packaged frame times](packages.md#frame-times) for the cost in motion.

High now uses the resolved colour for its speed effect. Six 2880 × 1644 comparisons kept every pixel in the central focus area unchanged. The contact shade skips empty samples. Seven Metal comparisons, including an odd-sized buffer, matched pixel for pixel. An isolated median saving of 0.0375 ms was too small to distinguish in full-scene timing.

- The world is drawn into a half-float picture (`src/hdr.ts`, `src/multisample.ts`) and finished by the passes in `src/picture.ts`: contact shade with a short sun shadow, speed blur, six glow levels, light shafts past ridges and clouds, then exposure, a filmic curve (`src/tone-curve.ts`) and the colour grade (`src/grade.ts`). Contact shade and speed blur run at half width and half height on High. Medium and Low keep the picture, the glow and the curve.
- Lit opaque materials write 1 minus their share of fill light into alpha. Contact shade darkens only sky and bounce light, the short sun shadow only direct light. Lamps and signs write 1 and take neither. Transparent dust and spray share the shading of the surface behind them. If depth resolution is unavailable the renderer retries the same MSAA count without contact shade.
- High asks for 4× MSAA. In an uncapped race at 3024 × 1964 on an M5 Max the median frame took 7.3 ms at 4× and 9.2 ms at 8×, against 6.5 ms for the 8-bit pipeline of 1.5.2. Matched stills at 4× and 8× showed the same edges.
- High terrain builds a relief map from the local elevation crop. Individual grass stems, flowers and their contact shading fade in along nearby verges. Winter keeps the straw.
- Water uses the nearest bridge deck, local height profile and sky for reflections. Moving vehicles and small fixtures are outside this approximation.
- The sky and water replacements each use the existing geometry. The finishing passes run before the browser draws text.
- When adding a make, check both badges from the road, validate the far model in the pack and aim the chase camera through a passing tractor. Rivals that would fill the lens are hidden only while drawing that view.

Keep the requested and actual anti-aliasing sample counts fixed for comparisons. Without a working picture target, the game draws directly to the screen and skips the finishing passes. Compare identical tracks, times of day, weather, camera distance and speed. Warm the scene before timing. The fixed-step film frames do not measure frame rate.
