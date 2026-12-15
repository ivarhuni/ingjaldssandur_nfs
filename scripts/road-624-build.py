"""Rebuild Road 624 from the IS 50V survey. Requires pyproj. See production/road-624.md.

Samgöngur, Náttúrufræðistofnun and Vegagerðin. Adapted under CC BY 4.0.
The source query must use projected metres to avoid rounded geographic data.
"""

import hashlib
import json
from math import dist
from pathlib import Path
from urllib.request import urlopen

from pyproj import Transformer

SOURCE = (
    "https://gis.is/geoserver/ows?service=WFS&request=GetFeature&version=1.0.0"
    "&typeName=IS_50V:samgongur_linur&outputFormat=application/json"
    "&srsName=EPSG:3057&bbox=-23.74,66.0,-23.63,66.075,EPSG:4326"
)
OUT = Path(__file__).resolve().parents[1] / "src/data/road-624.json"
ORDER = [89648, 86025, 87658, 90723, 80056, 79050, 93951, 81743, 93055]
# Verify the actual joined point array independently of WFS timestamps.
SHA256 = "602a90d2d73032c543e15d95717c9e3edf4ad0b157ec2f8eb1d74549be525ee7"
GRID = 450
FIRST, LAST = 300, 9400  # keep extra survey on both sides for grading


def survey():
    with urlopen(SOURCE, timeout=30) as response:
        data = json.load(response)
    roads = {f["properties"]["objectid"]: f for f in data["features"]}
    points = []
    for key in ORDER:
        item = roads[key]
        props = item["properties"]
        if props["vegnr"] != "624" or props["slitlag_text_is"] != "Malarvegur":
            raise ValueError(f"Unexpected road description on segment {key}")
        line, = item["geometry"]["coordinates"]
        if points and points[-1] != line[0]:
            raise ValueError(f"Gap at segment {key}")
        points.extend(line[1:] if points else line)
    payload = json.dumps(points, separators=(",", ":")).encode("ascii")
    if hashlib.sha256(payload).hexdigest() != SHA256:
        raise ValueError("The source geometry has changed. Check alignment and bridge station.")
    return points


def trim(points):
    start = 0
    for a, b in zip(points, points[1:]):
        end = start + dist(a, b)
        if start < FIRST <= end:
            t = (FIRST - start) / (end - start)
            yield FIRST, [x + t * (y - x) for x, y in zip(a, b)]
        if FIRST < end < LAST:
            yield end, b
        if end >= LAST:
            t = (LAST - start) / (end - start)
            yield LAST, [x + t * (y - x) for x, y in zip(a, b)]
            return
        start = end
    raise ValueError("The survey stops before the end of the runout")


def main():
    wgs = Transformer.from_crs(3057, 4326, always_xy=True)
    lines = []
    for s, xy in trim(survey()):
        lon, lat = wgs.transform(*xy)
        row = [s - GRID, (lon + 23.6845) * 45400, (66.0346 - lat) * 111500]
        lines.append(json.dumps([round(v, 3) for v in row], separators=(",", ":")))
    blocks = ["  " + ", ".join(lines[i:i+4]) for i in range(0, len(lines), 4)]
    OUT.write_text("[\n" + ",\n".join(blocks) + "\n]\n", encoding="utf-8")
    print(f"{OUT} · {len(lines)} centreline samples")


if __name__ == "__main__":
    main()
