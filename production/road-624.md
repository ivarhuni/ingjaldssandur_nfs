# Sandsheiði to Sæból · Road 624 time trial

**Playable solo time trial · 8.75 km of mapped gravel · about 504 m of descent.** Start just beyond the high point on the Sæluhús section. Follow two sets of switchbacks, pass the Brekka lane, cross Áin and head north with the airstrip on the right. Stop the timer on the straight before the Sæból junction. Open **Time trial 624** from the main menu. The timing lines, runoff and any race equipment are design choices.

[Compare the lower hairpin with the aerial and driving footage](saddle.md#matching-the-bend).

[Explore the alignment and elevation](road-624.html) by dragging the slider or jumping to a landmark. The [5 m roadbook](road-624.csv) and [GeoJSON](road-624.geojson) include the underlying samples and linework. These samples describe the raw survey before the game smooths bends and grades.

## Survey and course limits

The Icelandic Road and Coastal Administration [lists 624-04 from Sæluhús to Hraun and 624-05 from Hraun to Sæból 2 lóð 1](https://vegasja.vegagerdin.is/arcgis/rest/services/data/slitlag/MapServer/0/query?where=NRVEGUR%3D%27624%27&outFields=NRKAFLI,KAFLIHEITIUPPHAF,KAFLIHEITIENDIR,ENDA_STOD&returnGeometry=false&f=pjson). Its section lengths are 6,720 and 3,060 m. The [IS 50V transport vectors](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:samgongur_linur&outputFormat=application/json&srsName=EPSG:3057&bbox=-23.74,66.0,-23.63,66.075,EPSG:4326) classify all nine connected features as *Malarvegur*, gravel. Their centreline lengths in ISN93 / Lambert 1993 are 6,695 and 3,061 m. These distances differ slightly from official stationing.

Use the projected vectors for driving geometry. The same service rounds geographical coordinates to four decimals, enough to introduce a visible step on a straight. The IS 50V release dated 25 August 2026 records GPS source data dated 2010 and nominal horizontal accuracy of 5 m. Preserve the [existing simplified atlas line](../src/tracks.ts) for map display. Its 109 points follow the same route, with a discrete Hausdorff distance of 5.7 m from the projected line and a total length about 68 m longer.

| Timing line | Latitude | Longitude | Ground height | Heading | Distance from section 04 start |
| --- | ---: | ---: | ---: | ---: | ---: |
| Start | 65.994322 | −23.644979 | 518 m | 331° | 450 m |
| Finish | 66.054270 | −23.699121 | 14 m | 354° | 9,200 m |

All distances below measure horizontal travel along the projected centreline from the start. The calculated high point lies 23 m behind the grid. The finish leaves 202 m of straight before the junction with the shore lane and 556 m of surveyed road before the end. Keep the camera and car rolling after the timer stops.

## Driver’s sequence

The [road vectors](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:samgongur_linur&outputFormat=application/json&srsName=EPSG:3057&bbox=-23.74,66.0,-23.63,66.075,EPSG:4326) supply the bends and lane junctions. Heights use the [game’s 10 m ÍslandsDEM crop](../docs/elevation.md). Positions are for placing scenery and timing splits. Terrain samples include banks and channels, so individual grades are estimates.

| Stage km | Ground | What the player should see |
| ---: | ---: | --- |
| 0.000 | 518 m | Northwest opening, with a shallow crest behind. |
| 0.350–0.850 | 71 m fall | Sustained descent averaging 14.3% over 500 m. The steepest 100 m averages about 16.5% downhill near km 0.581. |
| 1.416–1.649 | 362–351 m | First pair of switchbacks. The right takes the car from northwest through north to east, then a left brings it back northwest. |
| 2.901 | 233 m | Left through north into a long traverse across the slope. |
| 3.601–3.941 | 176–153 m | Second right and very tight left. At km 3.867 the sampled headings 27 m before and after are 069° and 273°. Keep both legs of the hairpin distinct. |
| 4.448 | 113 m | Pass the [Háls site](../docs/geography.md) about 289 m to the left. Avoid placing a standing farmhouse here. |
| 4.730 | 106 m | Approximate end of recorded snow poles. The race keeps a few short markers at bends and near Áin. |
| 5.907 | 40 m | Brekka access lane on the right. Continue west. |
| 6.102 | 29 m | Bridge 788 over Áin, crossing west at a bearing of 274°. |
| 6.233–6.245 | 36 m | Hraun access to the left, then a sharp right towards the sea. |
| 7.025 | 29 m | Álfadalur lane on the left. |
| 7.301 | 29 m | Left turnoff for [Samkomuhúsið](../docs/geography.md). Preserve VONALAND on the gable. |
| 7.883 | 19 m | Ástún lane on the left. The [airstrip](../docs/airport.md) runs alongside on the right. Stay on 624. |
| 8.750 | 14 m | Finish before the road swings west into Sæból. |

The upper part has a net fall of roughly 363 m in the first 3.9 km. The river crossing has an uphill exit. Keep the small rises in the lower valley. The net mean grade of −5.76% hides the contrast between these sections.

## Bridge, markers and barriers

The [official position of bridge 788](https://vegasja.vegagerdin.is/arcgis/rest/services/data/bryr/MapServer/0/query?where=FASTNUMERBRUAR%3D788&outFields=*&outSR=4326&f=pjson) is at 66.032466° N, 23.684131° W, within 0.3 m of the mapped road. The [2016 bridge register, p. 31](https://www.vegagerdin.is/media/2023/06/bruaskra_a_-tjodvegum.pdf#page=31) records an 8 m bridge built in 1956 with a 3.4 m carriageway. Use the bridge point to anchor the crossing. The [IS 50V river centreline, feature 5563](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:vatnafar_linur&outputFormat=application/json&srsName=EPSG:3057&bbox=-23.74,66.0,-23.63,66.075,EPSG:4326) intersects the road about 25 m earlier, within its stated 50 m accuracy. Fit the stream locally to the deck. A solo stage gives the crossing its real proportions and avoids a forced four-car squeeze.

[The 2021 drive at 10:14](https://www.youtube.com/watch?v=67fkGC_NGBQ&t=614s) shows a low, continuous wall on either side of the deck and four slim yellow uprights. On the solo stage these replace the previous open metal railings and striped boards. The concrete finish, cap height, reflective bands and wear are interpretations. The wider racing circuits keep their own event barriers.

The Vegagerðin records dated 15 September 2015 use the field `RAUNSTIKUN` for the marker type. The [snow pole record](https://vegasja.vegagerdin.is/arcgis/rest/services/data/vegrid_ristarhlid/MapServer/55/query?where=NRVEGUR%3D%27624%27&outFields=*&returnGeometry=false&f=pjson) ends at station 5,200 on section 04. The layer called *Aðrar stikur* (“other markers”) actually records [*Engar stikur* (“no markers”)](https://vegasja.vegagerdin.is/arcgis/rest/services/data/vegrid_ristarhlid/MapServer/57/query?where=NRVEGUR%3D%27624%27&outFields=*&returnGeometry=false&f=pjson) for the rest of 04 and all of 05. This corrects an earlier reading of the layer name. It gives a dated inventory, with no assurance of the arrangement today.

The boundary falls near stage km 4.730. The game removes the regular line of posts on the lower straights. Fourteen short pairs remain as race cues, eight at sharper bends and six guiding the approach to Áin. [The driving film](../docs/field-notes.md) informs the yellow upper poles and square bend signs. Their number, spacing and reflectors are game choices.

The Route 624 results from the [inner](https://vegasja.vegagerdin.is/arcgis/rest/services/data/vegrid_ristarhlid/MapServer/3/query?where=NRVEGUR%3D%27624%27&outFields=NRVEGUR,NRKAFLI&returnGeometry=false&f=pjson) and [outer](https://vegasja.vegagerdin.is/arcgis/rest/services/data/vegrid_ristarhlid/MapServer/5/query?where=NRVEGUR%3D%27624%27&outFields=NRVEGUR,NRKAFLI&returnGeometry=false&f=pjson) guardrail layers list section 01 only. Neither establishes the absence of local rails or bridge parapets. Avoid continuous racing guardrails by default. Mark any protective race furniture as temporary.

## Driving geometry

- The [open route](../src/road-624.ts) includes a 100 m approach and a 160 m exit. The descent uses horizontal survey metres for distance and projects the car speed onto the horizontal plane. The finish replay rolls through the gate without changing the recorded time.
- The physical path measures 8,743 m in plan and 8,767 m along the surface. Its fall is 504 m, and the grades range from −16.9% to +8.5%. Two tight turns near 3,866 and 6,236 m are eased. The tightest radius is about 10.2 m. The [geometry tests](../test/road-624.test.ts) compare the graded road with survey stations every 25 cm. The maximum horizontal difference was 4.50 m.
- The 7.2 m race surface tapers to the bridge at Áin over 50 m on either side. The 31.3 m deck height, grading, marker placement and rail details are artistic approximations. The bridge length and width follow the register above. The crossing takes its position from the bridge point.
- [Rebuild the route](../scripts/road-624-build.py) with Python and pyproj. The generator checks the survey geometry against the saved coordinate digest before exporting.
- To reproduce the route, concatenate IS 50V features **89648, 86025, 87658, 90723, 80056, 79050, 93951, 81743, 93055** in that order, removing each shared endpoint once. All eight joins agree exactly. The 502-point line is simple. Trim at 450 and 9,200 projected metres for the 439-point stage.

Checked 12 December 2026. Geometry and elevation adapted from [Náttúrufræðistofnun’s open data](https://www.natt.is/en/resources/open-data), IS 50V Samgöngur and Vatnafar, with Vegagerðin road data, and ÍslandsDEM v1.0 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The linked Vegagerðin registers provide the independent station, marker and bridge checks.
