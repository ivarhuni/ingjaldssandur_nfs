"""Regenerate the offline Ingjaldssandur surface from ÍslandsDEM. See docs/elevation.md."""

import base64
import hashlib
import json
from pathlib import Path
import struct

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject, transform_bounds
from rasterio.windows import from_bounds

SOURCE = "https://ftp.natt.is/gisdata/raster/IslandsDEMv1.0_10x10m_isn2016_zmasl.tif"
OUT = Path(__file__).resolve().parents[1] / "src/data/elevation.json"
WEST, SOUTH, EAST, NORTH = -23.83, 65.97, -23.55, 66.11
WIDTH, HEIGHT = 1281, 1561


def sample():
    # Read just the overlapping TIFF tiles, plus a 2-pixel interpolation margin.
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="2"):
        with rasterio.open(SOURCE) as ds:
            if ds.crs.to_epsg() != 8088 or ds.res != (10, 10):
                raise ValueError("Unexpected ÍslandsDEM projection or resolution")
            left, bottom, right, top = transform_bounds(
                "EPSG:4326", ds.crs, WEST, SOUTH, EAST, NORTH
            )
            window = from_bounds(
                left - 20, bottom - 20, right + 20, top + 20, transform=ds.transform
            ).round_offsets().round_lengths()
            source = ds.read(1, window=window, masked=True).filled(0).clip(min=0)
            transform, crs = ds.window_transform(window), ds.crs

    dx, dy = (EAST - WEST) / (WIDTH - 1), (NORTH - SOUTH) / (HEIGHT - 1)
    # Put the centres of the four corner pixels exactly on the stated bounds.
    heights = np.empty((HEIGHT, WIDTH), dtype=np.float32)
    reproject(
        source=source, src_transform=transform, src_crs=crs,
        destination=heights, dst_transform=from_origin(WEST - dx / 2, NORTH + dy / 2, dx, dy),
        dst_crs="EPSG:4326", resampling=Resampling.bilinear,
    )
    if not np.isfinite(heights).all() or not (700 < heights.max() < 800):
        raise ValueError("Unexpected relief in Ingjaldssandur")
    return np.rint(heights * 10).astype("<u2")


def encode(grid):
    # Row-major decimetres. Most adjacent samples differ by less than 12.7 m.
    data = bytearray()
    previous = zeros = 0
    for sample in grid.flat:
        height = int(sample)
        if not height and zeros < 65535:
            zeros += 1
            continue
        if zeros:
            data.extend(struct.pack("<BH", 254, zeros))
            previous = zeros = 0
        delta = height - previous
        if -127 <= delta <= 126:
            data.append(delta + 127)
        else:
            data.extend(struct.pack("<BH", 255, height))
        previous = height
    if zeros:
        data.extend(struct.pack("<BH", 254, zeros))
    return base64.b64encode(data).decode("ascii")


if __name__ == "__main__":
    grid = sample()
    payload = {
        "credit": "Adapted from ÍslandsDEM v1.0 by Náttúrufræðistofnun, CC BY 4.0",
        "source": SOURCE, "license": "https://creativecommons.org/licenses/by/4.0/",
        "west": WEST, "south": SOUTH, "east": EAST, "north": NORTH,
        "width": WIDTH, "height": HEIGHT,
        "sha256": hashlib.sha256(grid.tobytes()).hexdigest(),
        "data": encode(grid),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{OUT} · {grid.size:,} samples · {grid.max() / 10:.1f} m maximum · {payload['sha256']}")
