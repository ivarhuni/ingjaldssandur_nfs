# Sauðanes across Önundarfjörður

From the Sæból beach the sea stays open to the north. Turn right towards the northeast and the low nose of **Sauðanes** rises into a long, nearly level cliff. Farther east, **Hrafnaskálarnúpur** on the near shore cuts across the distant ridge. The [IS 50V place-name polygons](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:ornefni_flakar&outputFormat=application/json&srsName=EPSG:4326&featureID=ornefni_flakar.142354,ornefni_flakar.113170,ornefni_flakar.142780,ornefni_flakar.96769) identify Sauðanes, Önundarfjörður, Sæbólsvík and Hrafnaskálarnúpur.

Ólafur Kr. Ólafsson’s 2011 photographs show [the cliff across the water](https://www.flickr.com/photos/olafur/6006674538/in/album-72157627344305752) and [the far ridge behind the near headland at the mouth of Áin](https://www.flickr.com/photos/olafur/6006134111/in/album-72157627344305752). These were visual references. The game derives its silhouette from measured terrain. No photographs are bundled.

## A view from the beach

Choose Sæból and the **Sauðanes** photo preset. Its eye is about 2.4 m above sea level at 66.05907° N, 23.70490° W, looking 027° clockwise from north. This is a chosen [game viewpoint](../src/viewpoints.ts). The photographer’s exact position and lens are unknown.

The table shows the highest apparent point of the distant land on each bearing. Distances and angles were calculated from the [10 m ÍslandsDEM source](https://ftp.natt.is/gisdata/raster/IslandsDEMv1.0_10x10m_isn2016_zmasl.tif) in the game’s local frame. Distance is to the visible skyline, so the water’s edge can be closer. Angles ignore Earth curvature, refraction and haze.

| Bearing | Range | Apparent height above level | Visual cue |
| ---: | ---: | ---: | --- |
| 000–015° | — | — | Open water within the sampled view |
| 017° | 6.4 km | 0.4° | Low end of the cape |
| 020° | 6.6 km | 2.4° | Steep rise |
| 024° | 6.3 km | 4.4° | Top begins to level out |
| 040° | 5.7 km | 5.0° | Broad cliff face |
| 055° | 6.3 km | 4.9° | Ridge continues up the fjord |
| 070° | 8.0 km | 4.4° | Higher ground farther away |
| 080° | 9.1 km | 4.0° | Near headland begins to take over |

The apparent width changes as the car moves. In the game’s [near terrain](../src/terrain-height.ts), a quarter-degree sweep gives a clear view of the far skyline from approximately 017° to 081° at this preset. The **Western shore** camera at Sæból 1 sees roughly 021–085°. A probe 518 m east of the first camera, near Áin, sees roughly 012–076°. Those are terrain-only estimates. Cars, buildings, atmosphere and camera framing also affect the view.

## Offline terrain

The [builder](../scripts/far-coast-build.py) reads the same [ÍslandsDEM v1.0](https://gatt.natt.is/geonetwork/srv/api/records/e6712430-a63c-4ae5-9158-c89d16da6361?language=eng) as the [local elevation model](elevation.md). Both are adaptations of Náttúrufræðistofnun data, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original high-resolution crop stays unchanged.

- The [separate grid](../src/data/far-coast.json) spans 23.70–23.32° W and 66.035–66.205° N. The 273 columns run west to east. The 297 rows run north to south. Outer sample centres lie on the bounds. Spacing in the game frame is 63.43 × 64.04 m.
- The build reads just the relevant tiles in ISN2016, EPSG 8088. It replaces missing and negative heights with sea level, then averages contributing cells onto WGS84, EPSG 4326. Heights are rounded to the nearest 4 m. The JSON contains ordinary base64, one unsigned byte per sample. Multiply by `metresPerUnit` to recover metres above sea level.
- A cut through open water removes the near-side land south of 66.062° and west of 23.55° W. Zero represents sea or excluded land. The remaining 45,949 nonzero samples reach 748 m. The closest nonzero grid centre is 244 m outside the local terrain rectangles checked across all eleven circuits. This leaves room for a full grid cell along the edge.
- The payload occupies about 38 kB with gzip. Its SHA-256 field covers the decoded 81,081 bytes. The averaging smooths narrow gullies and softens the highest cliff edges. Rock bands, vegetation, seasonal snow and fog are artistic shading.

## Cross-checks

The [far-coast mesh](../src/far-coast.ts) uses every second row and column except around the steep nose of Sauðanes. It retains every column from 24 to 44 and every row from 152 to 164, counted from zero. After the 13.6 km cutoff and the open-water test, the mesh has 11,486 triangles. Of these, 1,258 preserve detail around the cape.

From the Sauðanes preset, a ray sampled every 10 m from 3 km to 18.49 km gave a reference skyline at each of 258 quarter-degree bearings from 016.75° through 081°. Intersecting each vertical sight plane with the actual mesh edges gave a median absolute skyline difference of 0.023° and a maximum of 0.238° at 021.25°. With a uniform two-sample stride the maximum was 0.599°. These figures compare two representations of the same DEM before fog and foreground occlusion.

The cutoff can shorten distant ridges beyond this sector. At 100° the source reaches 3.0° above level, while the mesh reaches 2.0°. From the beach preset, the foreground rises to 12.9° on that bearing and hides both. Higher viewpoints can reveal more of the cutoff.

The [IS 50V spot heights](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:haedarpunktar&outputFormat=application/json&srsName=EPSG:4326&bbox=-23.70,66.035,-23.32,66.205,EPSG:4326) in this rectangle come from 1948–49 sources with 50 m horizontal uncertainty. Across 14 points the median absolute difference from the interpolated far grid was 12 m and the largest was about 30 m. This checks the shape at broad scale. The source and the checked grid have different resolutions and dates.

## Rebuild

Python 3.14 with the same dependencies as the local DEM reproduced the stored height bytes. The game reads the packaged data offline.

```sh
python3 -m venv /tmp/far-coast-venv
/tmp/far-coast-venv/bin/python3 -m pip install rasterio==1.5.2 numpy==2.5.5
/tmp/far-coast-venv/bin/python3 scripts/far-coast-build.py
```

Sources accessed 12 December 2026. The [Natural Science Institute’s open-data terms](https://www.natt.is/en/resources/open-data) also cover the IS 50V geographic checks.
