# HistoryFlow plan

A website with a Histomap-style flow chart of world history, where each polity's band width is the land it held, beside a world map of borders. Hovering the chart sets the map's year and highlights that polity.

Inspiration: John B. Sparks's *Histomap* (Rand McNally, 1931), whose band width is relative "power" rather than measured land.

## Core idea

One dataset drives both views: each polity's territory at each date gives its band width in the chart and its polygon on the map. The two always agree, and width is measured km², not judgement.

## Data

- **Primary: Cliopatria** (Seshat Global History Databank). One GeoJSON of 1,800+ polities, 3400 BCE to 2024 CE, with dated borders. Mostly leaves out polities under 5,000 km² or lasting under 50 years. Source: github.com/Seshat-Global-History-Databank/cliopatria; paper: Cioni et al., *Scientific Data* 12(1), 2025, doi:10.1038/s41597-025-04516-9. **Licence and attribution terms: unverified; check before publishing.**
- **Fallback: historical-basemaps** (github.com/aourednik/historical-basemaps). Per-year GeoJSON snapshots, but only for some years. Listed as GPL-3.0 by a third party; **unverified**.
- **Offline build** (Python, GeoPandas), committed with the site:
  1. Area per polity on a fixed time grid: every 10 years, or yearly after 1500. Use an equal-area projection for km².
  2. Lineages (Rome → Byzantium → Ottomans) so bands flow into one another as in the Histomap. Partly hand-curated (`data/lineages.json`).
  3. Output `areas.json` (lineage × time → km²) and simplified borders per time step (TopoJSON or vector tiles).

## Chart (our own, D3 + canvas)

- Stream chart, time vertical (Histomap style), band width = km².
- Band order fixed once so neighbours stay near each other (roughly geographic, west to east).
- Labels inside bands where they fit; a log/linear toggle so small polities stay visible beside giants.
- Wheel zoom into an era; the visible range also sets the map's level of detail.

## Hover → map

- Cursor on the chart gives the **year** (its position along the time axis) and the **polity** (the band under it).
- A world map docked beside the chart redraws for that year with the polity highlighted. Click pins it.
- Rendering: MapLibre GL, or canvas with d3-geo, from preloaded simplified borders so hover stays under 16 ms a frame; full-detail tiles load only once pinned.
- Map colours match the chart's, so band and territory read as one thing.

## Stack

Static site: Vite + TypeScript, D3, MapLibre. Hosted on GitHub Pages at `history.worldincharts.com`, no backend.

## Milestones

1. Load Cliopatria, compute area per polity per decade, sanity-check known peaks (Rome ~117 CE, Mongols ~1270).
2. Static chart from `areas.json`, no lineages yet.
3. Map panel synced to the hovered year.
4. Lineage grouping and band ordering (decides how good it looks).
5. Zoom, pinning, labels, mobile layout.
6. Credits, licence notes, caveat ("one reading of contested borders").

## Open questions (defaults in brackets)

- Land only, or a population mode later? [land only for v1]
- Do overlapping claims (vassals, the HRE) count twice? [top-level polity only]
