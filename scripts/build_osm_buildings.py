"""Build the Busan OSM building model from a Geofabrik PBF and the dashboard's GIS assets.

Requires osmium, pyproj and shapely. Pass station-data.js and building-data.js
from the same release. The gzip payload is served as osm-buildings.bin.
"""
import argparse
import array
import base64
from collections import Counter
import gzip
import json
from pathlib import Path
import re

import osmium
from pyproj import Transformer
from shapely import Point, Polygon, STRtree, make_valid

HEIGHT = re.compile(r"^([0-9]+(?:[.,][0-9]+)?)\s*(m|ft|feet)?$", re.I)
LOW_RISE_LEVELS = {
    "house": 2, "detached": 2, "semidetached_house": 2, "terrace": 2,
    "hut": 1, "shed": 1, "garage": 1, "garages": 1, "carport": 1,
}
EXCLUDED_TYPES = {
    "", "no", "construction", "proposed", "ruins", "demolished", "collapsed", "roof",
}
# The Bay Hotel height tag conflicts with the accommodation registry.
DISPUTED_WAYS = {992351417}
TOWER_LABELS = {
    **dict.fromkeys(range(1388256719, 1388256722), "해운대역 푸르지오더원"),
    **dict.fromkeys(range(1388256722, 1388256726), "해운대 경동리인뷰2차"),
}
PROJECT = Transformer.from_crs(4326, 5186, always_xy=True).transform


def load_reference(station_file, building_file, bounds):
    west, south, east, north = bounds
    x0, y0 = PROJECT(west, south)
    x1, y1 = PROJECT(east, north)
    data = json.loads(json.loads(station_file.read_text().split(" = ", 1)[1].strip().rstrip(";")))
    encoded = re.search(r' = "([^"]+)"', building_file.read_text()).group(1)
    buffer = gzip.decompress(base64.b64decode(encoded))
    offset = 0
    arrays = {}
    for key, kind in (("coordinates", "i"), ("rotation", "f"), ("station_ground", "f"),
                      ("points", "i"), ("polygons", "I"), ("roofs", "h")):
        values = array.array(kind)
        offset = (offset + 3) // 4 * 4
        end = offset + data["vworld"]["arrays"][key] * values.itemsize
        values.frombytes(buffer[offset:end])
        arrays[key], offset = values, end

    points, polygons, roofs = (arrays[key] for key in ("points", "polygons", "roofs"))
    footprints, heights = [], []
    for i, (start, end) in enumerate(zip(polygons, polygons[1:])):
        _, height, method = roofs[3*i:3*i+3]
        if not method or height <= 0 or end - start < 3:
            continue
        x, y = points[2*start]/10, points[2*start+1]/10
        if not (x0-1500 <= x <= x1+1500 and y0-1500 <= y <= y1+1500):
            continue
        footprint = make_valid(Polygon([(points[2*j]/10, points[2*j+1]/10) for j in range(start, end)]))
        if footprint.area > 0:
            footprints.append(footprint)
            heights.append((round(height/10, 1), method))
    return STRtree(footprints), footprints, heights


def registered_height(text):
    match = HEIGHT.fullmatch(text.strip())
    if not match:
        return None
    value = float(match[1].replace(",", "."))
    if (match[2] or "").lower() in ("ft", "feet"):
        value *= .3048
    return value if 1 <= value <= 500 else None


class Buildings(osmium.SimpleHandler):
    def __init__(self, bounds, reference):
        super().__init__()
        self.bounds = bounds
        self.tree, self.reference, self.heights = reference
        self.rows = []
        self.known_polygons = []

    def match_height(self, polygon):
        best = None
        for item in self.tree.query(polygon, predicate="intersects"):
            other = self.reference[item]
            intersection = polygon.intersection(other).area
            if intersection < .65 * max(polygon.area, other.area):
                continue
            score = intersection / (polygon.area + other.area - intersection)
            if best is None or score > best[0]:
                best = (score, *self.heights[item])
        return best

    def area(self, area):
        kind = area.tags.get("building", "")
        if kind in EXCLUDED_TYPES:
            return
        osm_id = area.orig_id()
        disputed = area.from_way() and osm_id in DISPUTED_WAYS
        name = TOWER_LABELS.get(osm_id) if area.from_way() else None
        west, south, east, north = self.bounds
        for outer in area.outer_rings():
            first = outer[0].location
            if not (west <= first.lon <= east and south <= first.lat <= north):
                continue
            coordinates = [(node.lon, node.lat) for node in outer][:-1]
            if len(coordinates) < 3:
                continue
            longitude, latitude = zip(*coordinates)
            polygon = make_valid(Polygon(list(zip(*PROJECT(longitude, latitude)))))
            if polygon.area < 6:
                continue
            registered = None if disputed else registered_height(area.tags.get("height", ""))
            level_tag = area.tags.get("building:levels", "")
            levels = float(level_tag) if not disputed and re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", level_tag) else 0
            converted = levels * 3.2 if 0 < levels <= 120 else None
            matched = self.match_height(polygon) if not registered and not converted else None
            if registered:
                height, method = registered, 1
            elif converted:
                height, method = converted, 2
            elif matched:
                height, method = matched[1], 3 if matched[2] == 1 else 5
            elif kind in LOW_RISE_LEVELS and not disputed:
                height, method = LOW_RISE_LEVELS[kind] * 3.2, 4
            else:
                height, method = 0, 0
            ring = [value for x, y in coordinates
                    for value in (round(x*1e6)-129_000_000, round(y*1e6)-35_000_000)]
            if len(set(zip(ring[::2], ring[1::2]))) < 3:
                continue
            row = [round(height*10), method, ring]
            self.rows.append(row + [name] if name else row)
            if method:
                self.known_polygons.append(polygon)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("pbf", "stations", "vworld", "output"):
        parser.add_argument(arg, type=Path)
    parser.add_argument("--date", required=True)
    args = parser.parse_args()

    payload = json.loads(json.loads(args.stations.read_text().split(" = ", 1)[1].strip().rstrip(";")))
    lon = [s[3] for s in payload["stops"]]
    lat = [s[2] for s in payload["stops"]]
    bounds = min(lon)-.008, min(lat)-.008, max(lon)+.008, max(lat)+.008
    buildings = Buildings(bounds, load_reference(args.stations, args.vworld, bounds))
    buildings.apply_file(str(args.pbf), locations=True, idx="flex_mem")
    rows = buildings.rows
    if not rows or not buildings.known_polygons:
        raise ValueError("No usable buildings were found in the source extract")
    rows.sort(key=lambda row: (row[2][0]//5000, row[2][1]//5000, row[2][0], row[2][1]))
    height_tree = STRtree(buildings.known_polygons)
    coverage = [s[0] for s in payload["stops"]
                if len(height_tree.query(Point(PROJECT(s[3], s[2])), predicate="dwithin", distance=400))]
    counts = dict(sorted(Counter(row[1] for row in rows).items()))
    model = {"date": args.date, "counts": counts, "coverage": coverage, "buildings": rows}
    encoded = json.dumps(model, ensure_ascii=False, separators=(",", ":")).encode()
    args.output.write_bytes(gzip.compress(encoded, compresslevel=6, mtime=0))
    print(json.dumps({"buildings": len(rows), "counts": counts, "covered_stops": len(coverage)}))


if __name__ == "__main__":
    main()
