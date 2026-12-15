# Samkomuhúsið · view from the lane

12 December 2026 · Art and route reference for the hall and Ástún. Use [the farm notes](../docs/farm-reference.md) for the building names. The course stays **Samkomuhúsið**. Keep **VONALAND** on the front.

## What changes as the car passes

1. Coming from the south, the long bank of windows catches the eye. In the [2010 heritage survey, record 0705, p. 43](https://husaskraning.minjastofnun.is/Husakonnun_209.pdf#page=43), the upper right photograph shows **eight** windows on the long wall to the viewer’s left when facing the door. A strip of plain wall separates them from the front corner. The upper left photograph shows **two** much smaller, high windows towards the front of the opposite long wall. The third exterior view shows a **blank rear gable**. No projecting chimney is visible on either roof slope in this set.
2. In [Regína Hrönn Ragnarsdóttir’s photograph](https://gti.images.tshiftcdn.com/338253/x/0/saebol-at-ingjaldssandur-in-the-westfjords-of-iceland-my-grandmother-s-birthplace-28?ixlib=php-3.3.0&w=883), the white mast projects above the front ridge, the tall loft opening has horizontal divisions and each small side window has a horizontal rail. A dark fitting is centred above a narrow white nameplate. The orange door opens out towards the viewer’s right and has a single slim vertical pane. The flag is flying in that view. The survey photos show a bare mast, so flying the flag on race day is a choice.
3. Arriving from the Ástún side reverses the reveal. Two high windows and a long plain wall should come into view before the nameplate. This depends on the east-facing entrance inferred below. There is no field check of present-day window replacements.

## Translating the photographs

The [OpenStreetMap outline](https://www.openstreetmap.org/way/276843134) gives the [game’s 6.5 × 12.6 m envelope](../docs/geography.json) a long-axis bearing of 90.6° modulo 180°. The [mapped access lane](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:samgongur_linur&outputFormat=application/json&srsName=EPSG:4326&bbox=-23.704,66.038,-23.689,66.048,EPSG:4326) reaches the east end. The photographed hillside rises immediately behind the entrance. For comparison, a 10 m step transect of [the game’s ÍslandsDEM sample](../docs/elevation.md) at a 1.5 m eye height over the hall centre gives a western skyline about 29° up at 830 m, versus 16° up at 1.79 km to the east. Both the approach and the terrain favour an east-facing entrance. The photos have no compass labels.

In the [model frame](../src/farm-parcels.ts), positive Z is the entrance, negative X the south wall, positive X the north. Approximate south window centres run from local Z −4.5 to +4.0 m at about 1.2 m spacing. The north pair fall near +1.6 and +3.7 m. These art targets come from scaling positions along each photographed wall by its mapped length, with a perspective correction estimated from near and far window heights. Scaling the head-on photo by 6.5 m across gives a sign around 1.15 × 0.27 m, front windows about 0.8 × 0.7 m and a loft opening near 0.5 × 0.9 m. These are visual proportions, with more uncertainty on the oblique walls.

## Landmarks on the real gravel road

The distances below use [IS 50V Samgöngur lines 79050, 89581 and 84336](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:samgongur_linur&outputFormat=application/json&srsName=EPSG:4326&bbox=-23.704,66.038,-23.689,66.048,EPSG:4326) and the [local projection and credits](../docs/geography.md). Sum consecutive horizontal distances using 45,400 m per longitude degree and 111,500 m per latitude degree. Bearings run clockwise from north. Heights precede any race grading. The map rounds vertices to four decimal places in this response.

| View | Evidence from projected coordinates |
| --- | --- |
| Hall turn · 66.0415, −23.6938 | The hall centre is 288 m away at 267°. The 6.5 m gable subtends only 1.3°. Let its silhouette identify it from 624. |
| Hall lane · 89581 | The westward line climbs roughly 8 m in 277 m. After 204 m the hall is about 85 m away, 10° left of straight ahead. The mapped line ends roughly 18 m northeast of the footprint centre. Avoid inferring the precise end of a car park from that vertex. |
| Northbound · 79050 | From the hall junction to the Ástún junction, 624 bends gradually west over 580 m with about 10 m net descent. |
| Ástún turn · 66.0466, −23.6958 | The [house](https://www.openstreetmap.org/way/276843127) and [outbuilding](https://www.openstreetmap.org/way/276843135) sit about 165 and 167 m away at 246° and 258°. Facing the farm, the house is on the left and the shed on the right. The [southern strip midpoint](../docs/airport.md) is about 39 m southeast of the turn. |
| Ástún lane · 84336 | This shorter spur climbs about 4 m over 140 m. Both spurs are recorded as gravel tracks in the national data. |

These measurements describe the real approach. The racing loops and their wet asphalt are creative choices. Map and elevation data are adapted from Náttúrufræðistofnun and Vegagerðin under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Building outlines are from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL. The linked photos are visual references only.
