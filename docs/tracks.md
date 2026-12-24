# Family racing circuits

**Brekka** starts beside the white farmhouse. Look right for the green roof, take the first right and follow the valley back to the 624 bridge over Áin. For the shortest race, try **Ástún**. For the tightest finish, head to **Sæból 3** and brake before the last left.

[![Eleven north-up maps with the starts, bends, elevation profiles and stunt positions of the family circuits. The table below gives each driving line and its measurements.](images/circuit-atlas.webp)](images/circuit-atlas.webp)

The [eleven layouts](../src/family-circuits.ts) cover **33.94 km** for one lap each, or **101.82 km** for all eleven three-lap races. Each panel shows a single lap, a 200 m scale and the height range above sea level. The cyan arrow marks the start and driving direction. White traces the course, with orange sections where the bend radius drops below 55 m. Read the profile and symbols below it from left to right, starting at the timing line. The distances and elevations follow the base road. The ramps and vertical loops rise above it without adding metres to the lap counter.

At each fork the cyan arm points to the boost strip as you approach. A gold ramp marks a jump, blue waves mark a shallow splash and a white ring marks a vertical loop. Each symbol sits halfway through its section of the lap.

The racing lines, widths, surfaces, bank crossings and temporary festival equipment are creative interpretations. Grey lines show [mapped roads and the old airstrip](#map-evidence). Blue marks water, pale gold marks the strand and squares mark building and ruin sites. These courses give no indication of public access to farm lanes.

## Choose a race

- **Hraðkeppni / Quick race** gives you three laps against eleven rivals. The first row of cogs is 85 m beyond the line. Look for a boost strip between or beside the next cogs.
- **Vorblóms Bikarinn** gives the same twelve drivers three laps at each of three different circuits. Brekka, Sæból and Flugvöllur make up the default [28.60 km Cup](../src/cup.ts). Pick any three courses or resume between rounds.
- **Skiptast á / Pass & play** gives two drivers one timed lap each with the same vehicle and assists. The second driver chases the first driver's ghost. The surface strips remain and random items are off.
- **Hringkeppni / Circuit** on a [local network](../src/network-circuit-sim.ts) runs one lap with 2–12 drivers. Each driver uses their own computer. [Road 624](#road-624-time-trial) stays a separate downhill time trial.

### Drive off track

The heath is open in every circuit race, with no switch, and records count as usual. Try Ástún first. After 2.43 km, steer left across the grass. You can sweep more than 40 m past the usual edge, then tuck back in further on.

Distances start at the timing line on each lap. The examples below give at least 8 m of extra room on the indicated side. The last two columns give the widest stretch of mown field anywhere on the lap, measured from the usual driving limit and rounded to the nearest metre.

| Circuit | Stretch to try | Side | Twin pickup | Extra room left | Extra room right |
| --- | ---: | --- | --- | ---: | ---: |
| Brekka | 1,740–1,990 m | Left | 1,798 m, left | 29 m | 32 m |
| Ástún | 2,430–2,760 m | Left | 2,651 m, left | 42 m | 31 m |
| Sæból | 140–440 m | Left | 371 m, left | 32 m | 32 m |
| Hraun | 120–380 m | Right | 366 m, right | 21 m | 24 m |
| Samkomuhúsið | 2,500–2,760 m | Left | 2,655 m, left | 33 m | 33 m |
| Sæból 1 | 1,770–2,050 m | Left | 2,897 m, left | 31 m | 31 m |
| Álfadalur | 2,290–2,640 m | Left | 2,375 m, left | 28 m | 28 m |
| Sæból 3 | 1,770–2,080 m | Left | 2,327 m, left | 21 m | 21 m |
| Villingadalur | 2,640–3,060 m | Left | 2,950 m, left | 26 m | 24 m |
| Háls | 1,740–2,200 m | Right | 2,071 m, right | 23 m | 23 m |
| Flugvöllur | 1,890–2,120 m | Left | 975 m, left | 32 m | 32 m |

### Choose a lane

Every lap has [two forks](../src/race-stunts.ts). Steer before the divider. The cyan arrows lead to a boost, and the question mark leads to a pair of cogs. Even a Magnet cannot reach across the divider. Both lanes rejoin the same road. In Pass & play the boost remains and the other lane is clear.

On **Brekka**, take the ramp at 417 m. Keep right for the first fork’s boost at 656 m or go left for a prize. The loop begins at 996 m. Drive through the shallow water at 1,372 m and cross Áin on the 624 bridge at 1,657 m. After the second ramp, the boost is on the left at 2,655 m. Look for the green roof on the way back to the line.

Every course has two ramps and one or two shallow water sections. The ramps launch the car automatically. Drive through a vertical loop at **Flugvöllur** (416 m), **Brekka** (996 m), **Álfadalur** (1,264 m) or **Hraun** (1,542 m). Keep steering for the exit as the camera moves to the side. The water sections are temporary festival features, separate from the crossings of Áin.

At the striped posts, take the ford at a slight angle. Listen for the first tyre to hit the water, then watch for two trails of foam behind the car. To see the droplets clear the far bank, pause a solo race as the front wheels reach the gravel and choose **Photo mode**. Both drivers can make a splash in split screen, even if one is a lap ahead.

### Flight badges

In races with items, look for five badges above one ramp on each lap. Any line across the ramp collects the middle three. To catch the first and last as well, take off at least two metres from the centre towards the inside of the bend. Line up before the jump. Steering in midair won’t change the count.

Each badge sounds a higher chime. Collect all five for a celebration. Badges have no effect on speed, score or race items.

| Circuit | Ramp starts at | Launch side | Badge |
| --- | ---: | --- | --- |
| Brekka | 417 m | Left | Green roof |
| Ástún | 1,600 m | Left | Bunting |
| Sæból | 1,854 m | Right | Shell |
| Hraun | 735 m | Left | Lava rock |
| Samkomuhúsið | 1,288 m | Right | Flower |
| Sæból 1 | 1,290 m | Left | Milk churn |
| Álfadalur | 1,048 m | Right | Lantern |
| Sæból 3 | 1,568 m | Left | Roadside posts |
| Villingadalur | 750 m | Left | Turf house |
| Háls | 435 m | Left | Kite |
| Flugvöllur | 2,850 m | Right | Paper plane |

### Circuit difficulty

The course picker rates the tightest sustained turn in each lap. The [geometry test](../test/family-circuits.test.ts) measures the change of heading over 20 m and calculates the radius of a circular arc with that turn. This lets a driver judge how much to slow down for the most demanding corner. The table below also reports the smallest radius at a single point.

- **Easy / Létt** — Brekka, Ástún and Sæból have 18 m of road and keep every sustained turn at a radius of 60 m or more.
- **Medium / Miðlungs** — Hraun, Samkomuhúsið, Sæból 1 and Flugvöllur have a tightest sustained radius from 45 m up to 60 m. The uphill left at Hraun measures 48.7 m. The right on the return to the runway measures 48.0 m.
- **Hard / Erfið** — Álfadalur, Sæból 3, Villingadalur and Háls all turn inside a 45 m radius. Sæból 3 is the sharpest at 35.5 m.

The opponent level is a separate choice. In a [Pro Cup](../src/race.ts), the second drift specialist uses the circuit rating to decide when to brake and how much room to leave before boosting.

## Driving lines and survey overlap

| Circuit | Lap, m | Width, m | Min. radius, m | Tight bends | Survey overlap | Where to aim |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Brekka | 3,140 | 18 | 65.9 | 13.9% | 23.1% | Cross Áin and link the right and left before heading back north. |
| Ástún | 2,851 | 18 | 64.7 | 14.3% | 7.0% | Swing wide around Samkomuhúsið, then turn right off 624 into the east meadow. |
| Sæból | 3,141 | 18 | 63.9 | 7.0% | 9.3% | Start by the church, turn inland and follow the pale sand of Sæbólsvík home. |
| Hraun | 3,094 | 17 | 46.5 | 9.8% | 21.3% | Brake for the uphill left at 527 m, just beyond the first splash. |
| Samkomuhúsið | 2,855 | 17 | 55.5 | 12.6% | 3.9% | Round Ástún and double back east of the strip. Leave room for the late left and right. |
| Sæból 1 | 3,097 | 17 | 57.2 | 13.4% | 7.2% | Take the climbing left at 1,161 m and straighten up for the first ramp. |
| Álfadalur | 3,148 | 17 | 36.9 | 18.3% | 4.6% | Accelerate past the old cellar. Brake for the sharp right at 2,605 m and the final left at 3,044 m. |
| Sæból 3 | 3,088 | 16.5 | 33.9 | 10.7% | 2.5% | Follow 624 towards the airstrip. The tightest left comes just 95 m before the line. |
| Villingadalur | 3,150 | 16.5 | 41.9 | 14.8% | 6.5% | Start by the ruins, cross Áin and set up for the left at 2,886 m on the way home. |
| Háls | 3,122 | 16.5 | 40.6 | 14.8% | 0.0% | Brake for the right at 631 m. Link the right at 2,516 m to the left at 2,619 m through the splash. |
| Flugvöllur | 3,252 | 18 | 44.9 | 6.2% | 21.7% | Take the loop on the runway. After the last jump, brake for the right at 3,044 m. |

**Tight bends** gives the percentage of the lap with a radius under 100 m. Álfadalur asks for the most sustained turning. Sæból 3 saves its sharpest corner for the finish. **Survey overlap** counts the centreline within 15 m of a surveyed road and aligned within about 20° in either direction, plus the runway on Flugvöllur. The [in-game atlas](../src/atlas.ts) draws matched sections in solid orange and fictional links in dashes. The Háls course stays entirely off the mapped roads. All farm circuits and 624 remain gravel in every season. Only Flugvöllur has fictional paving.

## Earlier layouts and records

The original courses, extended valley routes (77.15 km) and first family circuits (25.08 km) have separate [record archives](../src/profile.ts). The longer family circuits start a fresh set of times and placings. Earlier victories still count for the location trophy. Assisted and unassisted results stay separate. **Eldri braut / Old layout** identifies an earlier time until the driver records a result on the new course. The [course builder](../src/tracks.ts) keeps the extended routes available to the valley tour and other activities. Starting a race from the tour selects the family circuit at the same landmark.

Resume a [saved Cup](../src/cup.ts) to keep completed rounds and points. The next round uses the current course. Win a Club Cup with a lead of at least 10% in two rounds to try Pro. Each margin is measured against the course you drove in that round.

## Geometry and driving checks

The builder fits a closed cubic spline in plan, then samples the [elevation grid](elevation.md) at roughly 8 m intervals. A two-way grade limit and smoothing soften the crests. The road rises gently at stream crossings. The final 3D spline uses half-metre distance bins and analytic curvature.

- The [family circuit tests](../test/family-circuits.test.ts) check that every grid stays within 2 m of its starting tangent from 35 m behind the line to 90 m ahead. The grade stays below 9% and the centreline within 8 m of the sampled relief. The tests check that separate stretches of road stay more than a road width plus 12 m apart and at least 8 m of clearance from all 25 [building and ruin footprints](../src/farm-parcels.ts).
- The Brekka line starts at (+103, +20) facing west. The house is closest at about 118 m. [OSM way 279195942](https://www.openstreetmap.org/way/279195942) curves south of the barn before turning into the yard. [OSM bridge way 172856041](https://www.openstreetmap.org/way/172856041) centres on (19.5, 241.5). The national line for Áin alone suggests a crossing about 25 m farther east. The race passes within 1 m of the corrected centre at 1,657 m.
- A scan of the [game terrain](../src/terrain-height.ts) at one-metre intervals, with 13 samples across the road at each interval, found at least 2.10 m of clearance above water at mapped channels along the base road. This measurement excludes the temporary splash sections.
- In [twelve-car Rookie simulations](../production/racing.md#three-lap-times), median Quick race times by circuit ranged from **3:51 to 4:23** with Corner assist and the accelerator held. A script that steered, braked and used nitro and items without assistance took **2:26 to 2:44**. Both used a stock CX-30. Times start at green.

Run `node_modules/.bin/tsx --test test/family-circuits.test.ts test/tracks.test.ts` to check both sets of routes. Run `node_modules/.bin/tsx scripts/map-circuits.ts` to [regenerate the atlas](../scripts/map-circuits.ts) and print the table measurements. The generator samples at intervals of at most half a metre. It uses the project's local fonts and the same headless browser as the [Chrome checks](play-guide.md#build-and-test).

## Airstrip and community hall

- [IS 50V Samgöngur polygon 7](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:samgongur_flakar&outputFormat=application/json&srsName=EPSG:4326&bbox=-23.74,66.0,-23.63,66.075,EPSG:4326) gives the runway footprint with a stated 20 m horizontal accuracy. The game uses threshold midpoints (66.0464, −23.6951) and (66.0526, −23.69835), yielding an axis of 706.87 m with a 347.95° true bearing and an approximate 24 m width in the local frame. [Shared geometry](../src/airstrip.ts) supplies the actual axis to track, terrain, road, scenery and map code.
- The timing line sits 55 m north of the southern threshold. The [driving limits](../src/race.ts) widen from the normal 18 m course and shoulders to the 24 m strip. They stay at full width for about 577 m, then narrow over the last 75 m. The simulated centreline follows the runway axis to within 1 mm laterally beneath the festival loop. The return follows a series of bends between the strip and Áin. Every other circuit clears both thresholds and the shoulders.
- The game uses **Samkomuhúsið** for the hall built by Vorblóm and keeps `vonarland` as its save ID. The [farm reference](farm-reference.md) records the different spellings on the map and the building. The race turns around Ástún near the southern end of the strip.

## Road 624 time trial

This one-way gravel stage follows [IS 50V Samgöngur](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:samgongur_linur&outputFormat=application/json&srsName=EPSG:3057&bbox=-23.74,66.0,-23.63,66.075,EPSG:4326). It starts 450 projected metres into the Sæluhús section and ends before the Sæból turn. The 8.75 km racing distance uses survey stations. The 3D road drops about 504 m. The stage uses the Brekka coordinate frame and does not close back onto the pass. The fastest times are stored separately from circuit wins.

The bridge over Áin follows [Vegagerðin point 788](https://vegasja.vegagerdin.is/arcgis/rest/services/data/bryr/MapServer/0/query?where=FASTNUMERBRUAR%3D788&outFields=*&outSR=4326&f=pjson) and the [2016 bridge register, p. 31](https://www.vegagerdin.is/media/2023/06/bruaskra_a_-tjodvegum.pdf#page=31). The crossing at km 6.102 is 8 m long with a 3.4 m carriageway. The [2021 driving footage](field-notes.md) shows the low sides of the bridge and four yellow markers. The 7.2 m racing width elsewhere, approach tapers, eased hairpins, deck elevation, temporary race signs, snowline and water flow are game design choices.

## Map evidence

Local coordinates use metres east and south of each map pin. X = (lon − site.lon) × 45,400 and Z = (site.lat − lat) × 111,500. Elevations are metres above sea level. The table below gives simplified reference roads in survey order. The [geography notes](geography.md) document site pins, source precision and licences. The church-side pin is Sæból. The western house uses Sæból 1 from the national register and HMS, despite a different number on OpenStreetMap.

- [IS 50V road vectors](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:samgongur_linur&outputFormat=application/json&srsName=EPSG:4326&bbox=-23.74,66.0,-23.63,66.075,EPSG:4326) identify 624 as gravel. The farm circuits and the time trial use gravel in every season.
- [IS 50V waters](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:vatnafar_linur&outputFormat=application/json&srsName=EPSG:4326&bbox=-23.74,66.0,-23.63,66.075,EPSG:4326) include feature 5563 at the actual road bridge. [Coastline](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:strandlina_linur&outputFormat=application/json&srsName=EPSG:4326&bbox=-23.74,66.0,-23.63,66.075,EPSG:4326) lies 167 m north of the Sæból pin.
- [OSM building outlines](https://api.openstreetmap.org/api/0.6/map.json?bbox=-23.72,66.015,-23.655,66.066) are used to check building clearance. The [Brekka meadow photograph](https://www.visir.is/g/20252670879d) shows the house west of the outbuildings and bay in the distance.

| Site | Local road references in metres (x, z) |
| --- | --- |
| Brekka | Spur from 624 (209, 256) → (232, 56) → (191, −33) → (14, −11). Survey lines for the road and Áin intersect near (43, 239), corrected to the bridge in game. Main house (−7, −18), outbuilding (30, −31). |
| Ástún | Spur (154, −56) → (27, −22). 624 from (245, 513) via (154, −56) to (59, −468). |
| Sæból | Shore spur (232, 123) → (113, −45) → (−73, −123) → (−390, −335). Inland 624 (232, 123) → (123, 100) → (−36, 78). Church at (58, −17). |
| Hraun | Spur (−163, −491) → (−91, −279) → (0, −100) → (14, 0). Áin passes east of the farm. |
| Álfadalur | Spur (254, −22) → (154, −11) → (18, 0). 624 runs north to the turn for Samkomuhúsið (259, −301). |
| Samkomuhúsið | Spur (291, 0) → (14, 0). Hall (3, 14). |
| Villingadalur | East bank, no mapped spur. 624 on west bank at (−595, 56), (−599, 335). |
| Háls | East bank. 624 from (359, 323) via (281, −100) to (372, −279). |
| Sæból 1 | Spur (141, 45) → (41, 22) → (−5, 11). |
| Sæból 3 | 624 (272, 234) → (236, −33) → (127, −56) → (27, −67) → (−32, −78). |
