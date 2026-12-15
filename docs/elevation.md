# Elevation of Ingjaldssandur

The game uses a 12.7 × 15.6 km crop of **ÍslandsDEM v1.0** by Náttúrufræðistofnun (Natural Science Institute of Iceland), adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [official catalogue](https://gatt.natt.is/geonetwork/srv/api/records/e6712430-a63c-4ae5-9158-c89d16da6361?language=eng) describes its ArcticDEM stereo imagery, Copernicus GLO-30 corrections, water mask and conversion to heights above sea level. The source was the institute’s [10 m elevation GeoTIFF](https://ftp.natt.is/gisdata/raster/IslandsDEMv1.0_10x10m_isn2016_zmasl.tif), accessed 12 December 2026. The [national map viewer](https://dem.gis.is/) shows the surrounding terrain.

## What the game samples

The [offline grid](../src/data/elevation.json) covers 65.97–66.11° N and 23.83–23.55° W, with at least 5 km of margin around the [seven farm pins](geography.md). The western ridge, valley floor and eastern ridge at 66.035° N measure about 523, 30 and 554 m at longitudes 23.74°, 23.69° and 23.65° W respectively. The crop reaches 725 m. Surface features smaller than a pixel may disappear or blend with their surroundings.

The build crops the source in ISN2016 (EPSG 8088), sets missing and negative values to sea level, then uses bilinear resampling onto a WGS84 grid (EPSG 4326) of 1,281 columns and 1,561 rows. Samples run west to east, starting in the north. The first and last sample centres lie on the bounds. Spacing is about 9.9 m east to west and 10.0 m north to south. The stored values are rounded to decimetres. This precision describes the encoding, without implying survey accuracy.

[The sampler](../src/elevation.ts) decodes adjacent height differences, absolute heights for large steps and zero runs for open water into one unsigned 16-bit array. `elevation(lat, lon)` takes decimal degrees with negative west longitudes and bilinearly interpolates metres above sea level. Queries beyond the crop clamp to its edges. The game can then grade the road surface and model streams and beaches separately.

## Cross-checks

| Farm pin | Surface height, m |
|---|---:|
| Háls | 47.5 |
| Hraun | 43.9 |
| Brekka | 42.4 |
| Álfadalur | 37.4 |
| Villingadalur | 30.9 |
| Ástún | 25.3 |
| Sæból | 17.6 |

The 1949 [IS 50V spot heights](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:haedarpunktar&outputFormat=application/json&srsName=EPSG:4326&bbox=-23.78,65.99,-23.605,66.075,EPSG:4326) 5125 and 5128 give 605 and 626 m. Sampling their coordinates gives 595 and 606 m. The source records 50 m horizontal uncertainty. Across 32,250 vertices from [IS 50V contours](https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0&typeName=IS_50V:haedarlinur&outputFormat=application/json&srsName=EPSG:4326&bbox=-23.78,65.99,-23.605,66.075,EPSG:4326) inside that query rectangle, the median absolute height difference was 13.1 m. Steep slopes amplify horizontal differences. These comparisons check the general relief, with all game surface heights taken from the single continuous DEM. Both checks used [Náttúrufræðistofnun open data](https://www.natt.is/en/resources/open-data) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Rebuild and verify

The checked-in grid works offline without Python. To rebuild from the repository root, use Python 3.14 with the versions below. The [builder](../scripts/elevation-build.py) uses HTTP range requests for the overlapping GeoTIFF tiles.

```sh
python3 -m venv /tmp/elevation-venv
/tmp/elevation-venv/bin/python3 -m pip install rasterio==1.5.2 numpy==2.5.5
/tmp/elevation-venv/bin/python3 scripts/elevation-build.py
```

After installing the project’s Node dependencies, run `./node_modules/.bin/tsx scripts/elevation-check.ts` offline. The [check](../scripts/elevation-check.ts) visits every grid node through the public sampler and compares its decoded SHA-256 with the builder's checksum. It also tests interpolated farm and ridge heights, the fjord and clamped boundaries. The original 1,999,641 little-endian unsigned 16-bit decimetre values hash to `c1a2d1d3a25f335eca242235fb28d0514d0eafa8185da88622c7ecd1965fc598`.
