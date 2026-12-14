#!/usr/bin/env python3
"""Offline data builder for HistoryFlow.

Reads Cliopatria (`data_raw/cliopatria.geojson.zip`, CC BY 4.0, Seshat Global History Databank),
computes top-level polity land areas (km^2) on a decade time grid (-3400 to 2024),
sanity-checks known historical peaks (Rome ~117 CE, Mongols ~1270 CE), and writes:
  - public/data/areas.json   (time grid, west-to-east ordered polities, sparse area series)
  - public/data/borders.json (simplified polygons keyed by polity index + [fromYear, toYear])
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import urllib.request
import zipfile
import shutil
from collections import defaultdict
from pathlib import Path

from pyproj import Geod
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
RAW_ZIP = ROOT / "data_raw" / "cliopatria.geojson.zip"
OUT_DIR = ROOT / "public" / "data"
CLIOPATRIA_URL = "https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/main/cliopatria.geojson.zip"

GEOD = Geod(ellps="WGS84")

# Curated warm cartographic palette (distinct, readable on light & dark paper)
PALETTE = [
    "#b85a2b", "#1e5b8a", "#3d7a5a", "#8f4a7a", "#c4882b",
    "#2f7d8c", "#9c3b3b", "#5c6f3b", "#4f5d95", "#a8643a",
    "#2e6b62", "#7a5195", "#b56576", "#355070", "#6d597a",
    "#c27d38", "#3b7a8c", "#7f4f24", "#4a6fa5", "#8c564b",
]


def ensure_raw() -> None:
    if RAW_ZIP.exists():
        return
    RAW_ZIP.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(CLIOPATRIA_URL, headers={"User-Agent": "HistoryFlow-Builder"})
    with urllib.request.urlopen(req, timeout=90) as resp, open(RAW_ZIP, "wb") as out:
        shutil.copyfileobj(resp, out)


def geodesic_km2(geom) -> float:
    area, _ = GEOD.geometry_area_perimeter(geom)
    return abs(area) / 1_000_000.0


def pick_color(name: str, idx: int) -> str:
    h = int(hashlib.sha256(name.encode("utf-8")).hexdigest()[:8], 16)
    return PALETTE[(h + idx) % len(PALETTE)]


def region_bucket(lon: float, lat: float) -> str:
    if lon < -30:
        return "Other (Americas)"
    if lon < 35 and lat >= 34:
        return "Other (Europe)"
    if lon < 52 and lat < 34:
        return "Other (Africa & Near East)"
    if lon < 95 and lat < 36:
        return "Other (South Asia)"
    if lon >= 95 and lat < 55:
        return "Other (East Asia & Pacific)"
    return "Other (Eurasian Steppe & North)"


def simplify_rings(geom, tol: float = 0.55, min_area_deg2: float = 0.18) -> list[list[int]]:
    """Return simplified exterior rings as flat integer tenths-of-degree [lon*10, lat*10, ...]."""
    simp = geom.simplify(tol, preserve_topology=True)
    if simp.is_empty:
        return []
    polys = []
    if simp.geom_type == "Polygon":
        polys = [simp]
    elif simp.geom_type == "MultiPolygon":
        polys = list(simp.geoms)
    elif simp.geom_type == "GeometryCollection":
        polys = [g for g in simp.geoms if g.geom_type == "Polygon"]

    rings: list[list[int]] = []
    # Keep at most the 8 largest polygons per feature to stay fast & compact
    polys.sort(key=lambda g: g.area, reverse=True)
    for poly in polys[:8]:
        if poly.area < min_area_deg2 and len(rings) > 0:
            continue
        coords = list(poly.exterior.coords)
        if len(coords) < 4:
            continue
        flat: list[int] = []
        prev_x = None
        prev_y = None
        for x, y in coords[:-1]:
            ix = int(round(max(-180.0, min(180.0, x)) * 10))
            iy = int(round(max(-85.0, min(85.0, y)) * 10))
            if ix == prev_x and iy == prev_y:
                continue
            flat.append(ix)
            flat.append(iy)
            prev_x, prev_y = ix, iy
        if len(flat) >= 6:
            rings.append(flat)
    return rings


def main() -> None:
    ensure_raw()
    with zipfile.ZipFile(RAW_ZIP) as zf:
        gj_name = [n for n in zf.namelist() if n.endswith(".geojson") and not n.startswith("__MACOSX")][0]
        with zf.open(gj_name) as f:
            raw = json.load(f)

    years = list(range(-3400, 2021, 10)) + [2024]
    year_to_idx = {y: i for i, y in enumerate(years)}

    # First pass: filter top-level POLITY features and collect stats
    features = []
    polity_stats: dict[str, dict] = {}
    geod_checked = 0

    for feat in raw["features"]:
        props = feat.get("properties") or {}
        if props.get("Type") != "POLITY":
            continue
        # Top-level polity only (skip sub-components belonging to a larger supra-polity)
        if (props.get("MemberOf") or "").strip():
            continue
        geom_raw = feat.get("geometry")
        if not geom_raw:
            continue
        name = (props.get("Name") or "").strip()
        if not name:
            continue
        try:
            y0 = int(props["FromYear"])
            y1 = int(props["ToYear"])
        except Exception:
            continue

        geom = shape(geom_raw)
        if geom.is_empty:
            continue

        area = float(props.get("Area") or 0.0)
        if area <= 0:
            area = geodesic_km2(geom)
        elif geod_checked < 3:
            g_area = geodesic_km2(geom)
            geod_checked += 1
            print(f"Geod check [{name} {y0}..{y1}]: prop={area:,.0f} km2 vs geod={g_area:,.0f} km2")

        pt = geom.representative_point()
        lon, lat = float(pt.x), float(pt.y)
        wiki = (props.get("Wikipedia") or "").strip()

        features.append((name, y0, y1, area, lon, lat, wiki, geom))

        st = polity_stats.get(name)
        span = max(1, y1 - y0 + 1)
        if st is None:
            polity_stats[name] = {
                "name": name,
                "score": area * span,
                "peak_km2": area,
                "peak_year": (y0 + y1) // 2,
                "min_year": y0,
                "max_year": y1,
                "lon_sum": lon * area,
                "lat_sum": lat * area,
                "w_sum": area,
                "wiki": wiki,
            }
        else:
            st["score"] += area * span
            if area > st["peak_km2"]:
                st["peak_km2"] = area
                st["peak_year"] = (y0 + y1) // 2
            st["min_year"] = min(st["min_year"], y0)
            st["max_year"] = max(st["max_year"], y1)
            st["lon_sum"] += lon * area
            st["lat_sum"] += lat * area
            st["w_sum"] += area
            if not st["wiki"] and wiki:
                st["wiki"] = wiki

    # Select top 180 major polities by integrated area-years (plus peak >= 250,000 km2)
    ranked = sorted(polity_stats.values(), key=lambda s: s["score"], reverse=True)
    major_names = {s["name"] for s in ranked[:180]}
    for s in ranked:
        if s["peak_km2"] >= 450_000:
            major_names.add(s["name"])

    # Build final ordered band list (west to east by weighted longitude)
    bands_map: dict[str, dict] = {}
    for name in major_names:
        st = polity_stats[name]
        w = max(st["w_sum"], 1.0)
        bands_map[name] = {
            "name": name,
            "lon": round(st["lon_sum"] / w, 1),
            "lat": round(st["lat_sum"] / w, 1),
            "minYear": st["min_year"],
            "maxYear": st["max_year"],
            "peakKm2": int(round(st["peak_km2"])),
            "peakYear": st["peak_year"],
            "wiki": st["wiki"],
            "other": False,
        }

    # Accumulate areas on the time grid and build simplified borders
    band_year_area: dict[str, dict[int, float]] = defaultdict(lambda: defaultdict(float))
    raw_borders: list[tuple[str, int, int, int, list[list[int]]]] = []

    for name, y0, y1, area, lon, lat, _wiki, geom in features:
        band = name if name in major_names else region_bucket(lon, lat)
        if band not in bands_map:
            bands_map[band] = {
                "name": band,
                "lon": round(lon, 1),
                "lat": round(lat, 1),
                "minYear": y0,
                "maxYear": y1,
                "peakKm2": int(round(area)),
                "peakYear": (y0 + y1) // 2,
                "wiki": "",
                "other": True,
            }
        else:
            b = bands_map[band]
            b["minYear"] = min(b["minYear"], y0)
            b["maxYear"] = max(b["maxYear"], y1)

        # Sample onto time grid
        for yi, y in enumerate(years):
            if y0 <= y <= y1:
                band_year_area[band][yi] += area

        # Simplify borders for map rendering (keep all major polities + larger minor ones)
        if name in major_names or area >= 40_000:
            rings = simplify_rings(geom)
            if rings:
                raw_borders.append((band, y0, y1, int(round(area)), rings))

    # Update peakKm2/peakYear on bands from actual sampled grid
    for band, ymap in band_year_area.items():
        if ymap:
            best_yi, best_a = max(ymap.items(), key=lambda kv: kv[1])
            bands_map[band]["peakKm2"] = int(round(best_a))
            bands_map[band]["peakYear"] = years[best_yi]

    # Order bands west-to-east by longitude
    ordered_bands = sorted(bands_map.values(), key=lambda b: (b["lon"], b["minYear"], b["name"]))
    band_to_id = {}
    polities_out = []
    for idx, b in enumerate(ordered_bands):
        band_to_id[b["name"]] = idx
        b["id"] = idx
        b["color"] = "#8a9199" if b["other"] else pick_color(b["name"], idx)
        # Sparse series: [[yearIdx, km2Int], ...]
        ymap = band_year_area.get(b["name"], {})
        series = [[yi, int(round(val))] for yi, val in sorted(ymap.items()) if val >= 1000]
        b["series"] = series
        polities_out.append(b)

    # Sanity-check Rome ~117 CE (120 CE grid) and Mongols ~1270 CE
    print(f"Total top-level features: {len(features)} -> {len(polities_out)} bands ({len(major_names)} named)")
    for check_year, label in [(120, "120 CE (Rome peak)"), (1270, "1270 CE (Mongol peak)"), (1920, "1920 CE (modern empires)")]:
        yi = year_to_idx[check_year]
        top = sorted(
            [(b["name"], band_year_area[b["name"]].get(yi, 0.0)) for b in ordered_bands],
            key=lambda kv: kv[1],
            reverse=True,
        )[:5]
        print(f"Top 5 at {label}: " + ", ".join(f"{n} ({a/1e6:.2f}M km2)" for n, a in top if a > 0))

    # Build compact borders output: [bandId, fromYear, toYear, km2, rings]
    borders_out = []
    for band, y0, y1, area_int, rings in raw_borders:
        borders_out.append([band_to_id[band], y0, y1, area_int, rings])

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    areas_path = OUT_DIR / "areas.json"
    borders_path = OUT_DIR / "borders.json"

    with open(areas_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "source": "Cliopatria (Seshat Global History Databank)",
                "license": "CC BY 4.0",
                "years": years,
                "polities": polities_out,
            },
            f,
            separators=(",", ":"),
        )

    with open(borders_path, "w", encoding="utf-8") as f:
        json.dump({"features": borders_out}, f, separators=(",", ":"))

    print(f"Wrote {areas_path.name}: {areas_path.stat().st_size / 1024:.1f} KB")
    print(f"Wrote {borders_path.name}: {borders_path.stat().st_size / (1024*1024):.2f} MB ({len(borders_out)} border features)")


if __name__ == "__main__":
    main()
