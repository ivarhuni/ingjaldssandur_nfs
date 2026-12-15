"""Build the offline view across Önundarfjörður. See docs/far-coast.md.

ÍslandsDEM v1.0, Náttúrufræðistofnun, adapted under CC BY 4.0.
Requires numpy and rasterio. No game-time network access is needed.
"""

import base64
import hashlib
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject, transform_bounds
from rasterio.windows import from_bounds

SOURCE = "https://ftp.natt.is/gisdata/raster/IslandsDEMv1.0_10x10m_isn2016_zmasl.tif"
OUT = Path(__file__).resolve().parents[1] / "src/data/far-coast.json"
WEST, SOUTH, EAST, NORTH = -23.70, 66.035, -23.32, 66.205
WIDTH, HEIGHT = 273, 297
UNIT = 4  # metres above sea level per byte step


def sample():
    dx, dy = (EAST - WEST) / (WIDTH - 1), (NORTH - SOUTH) / (HEIGHT - 1)
    # The stated bounds are sample centres. Include their full footprints.
    bounds = WEST - dx / 2, SOUTH - dy / 2, EAST + dx / 2, NORTH + dy / 2
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="2"):
        with rasterio.open(SOURCE) as ds:
            if ds.crs.to_epsg() != 8088 or ds.res != (10, 10):
                raise ValueError("Unexpected ÍslandsDEM projection or resolution")
            left, bottom, right, top = transform_bounds("EPSG:4326", ds.crs, *bounds)
            window = from_bounds(
                left - 20, bottom - 20, right + 20, top + 20, transform=ds.transform
            ).round_offsets().round_lengths()
            values = ds.read(1, window=window, masked=True).filled(0).clip(min=0)
            transform, crs = ds.window_transform(window), ds.crs

    heights = np.empty((HEIGHT, WIDTH), dtype=np.float32)
    reproject(
        source=values, src_transform=transform, src_crs=crs,
        destination=heights, dst_transform=from_origin(bounds[0], bounds[3], dx, dy),
        dst_crs="EPSG:4326", resampling=Resampling.average,
    )
    if not np.isfinite(heights).all() or not 700 < heights.max() < 800:
        raise ValueError("Unexpected relief across Önundarfjörður")
    grid = np.rint(heights / UNIT).astype(np.uint8)

    # The only land in this southwest corner is on the local side of the
    # fjord. The two cut lines fall in open water between the land masses.
    west = np.linspace(WEST, EAST, WIDTH) < -23.55
    south = np.linspace(NORTH, SOUTH, HEIGHT) < 66.062
    grid[np.ix_(south, west)] = 0
    if grid[south][:, np.count_nonzero(west)].any() or grid[~south][-1, west].any():
        raise ValueError("The mask intersects land. Recheck the mapped shoreline.")
    if not 45000 < np.count_nonzero(grid) < 47000:
        raise ValueError("Unexpected far-coast coverage")
    return grid


if __name__ == "__main__":
    grid = sample()
    raw = grid.tobytes()
    payload = {
        "credit": "Adapted from ÍslandsDEM v1.0 by Náttúrufræðistofnun, CC BY 4.0",
        "source": SOURCE, "license": "https://creativecommons.org/licenses/by/4.0/",
        "west": WEST, "south": SOUTH, "east": EAST, "north": NORTH,
        "width": WIDTH, "height": HEIGHT, "metresPerUnit": UNIT,
        "sha256": hashlib.sha256(raw).hexdigest(),
        "data": base64.b64encode(raw).decode("ascii"),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{OUT} · {np.count_nonzero(grid):,} land samples · {int(grid.max()) * UNIT} m maximum")
    print(payload["sha256"])
