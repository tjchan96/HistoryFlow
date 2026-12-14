import "./style.css";
import { HoverSelection, StreamChart } from "./chart";
import { WorldBordersMap } from "./map";
import { AreasDataset, BordersDataset, ScaleMode, WeightMode, displayName, formatArea, formatYear } from "./types";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Missing #app container");

app.innerHTML = `
  <header class="topbar">
    <div class="container topbar-inner">
      <a class="brand" href="https://worldincharts.com" title="Back to World in Charts hub">
        <span class="brand-mark" aria-hidden="true"></span>
        <span>World in Charts</span>
      </a>
      <nav class="nav" aria-label="Sites">
        <a class="active" href="./" aria-current="page" title="HistoryFlow (current site)">History</a>
        <a href="https://stats.worldincharts.com" title="Switch to StatsQA">Stats</a>
      </nav>
    </div>
  </header>

  <main class="container workspace">
    <section class="header-bar">
      <div>
        <p class="eyebrow">history.worldincharts.com · Cliopatria (CC BY 4.0)</p>
        <h1>HistoryFlow</h1>
      </div>
      <div class="controls" role="toolbar" aria-label="Chart controls">
        <input id="polity-search" list="polity-list" type="search" placeholder="Jump to polity (e.g. Roman Empire)..." title="Search and pin any polity by name" />
        <datalist id="polity-list"></datalist>
        <div class="seg" role="group" aria-label="Chart layout mode">
          <button id="mode-histomap" class="active" type="button" title="Normalize each year to 100% width (Histomap style)">Histomap</button>
          <button id="mode-absolute" type="button" title="Scale total width by global mapped land area">Absolute km²</button>
        </div>
        <div class="seg" role="group" aria-label="Area weight">
          <button id="weight-linear" class="active" type="button" title="Band width strictly proportional to km²">Linear</button>
          <button id="weight-sqrt" type="button" title="Square-root scale so smaller polities remain visible beside empires">Sqrt</button>
        </div>
      </div>
    </section>

    <section class="era-bar" aria-label="Era zoom presets">
      <button class="era-btn active" data-range="-3400,2024" type="button" title="Show full 3400 BCE to 2024 CE timeline">All Time</button>
      <button class="era-btn" data-range="-1000,500" type="button" title="Zoom to Classical Antiquity (1000 BCE–500 CE)">Classical</button>
      <button class="era-btn" data-range="500,1500" type="button" title="Zoom to Medieval & Mongol Era (500–1500 CE)">Medieval</button>
      <button class="era-btn" data-range="1500,2024" type="button" title="Zoom to Early Modern & Modern Era (1500–2024 CE)">Modern</button>
      <button id="unpin-btn" class="era-btn unpin" type="button" hidden title="Clear pinned year and polity (Esc)">Unpin</button>
      <span class="hint">Hover chart to scrub year · Wheel to zoom · Drag to pan · Click to pin</span>
    </section>

    <section class="split">
      <div class="chart-card">
        <canvas id="stream-canvas" aria-label="World history land area flow chart"></canvas>
      </div>

      <aside class="map-column">
        <div class="map-card">
          <div class="map-head">
            <h2 id="map-year">120 CE</h2>
            <span id="pin-badge" class="badge" hidden>Pinned</span>
          </div>
          <canvas id="map-canvas" aria-label="World historical borders map"></canvas>
        </div>

        <div class="info-card" id="info-card">
          <div class="info-head">
            <span id="info-swatch" class="swatch"></span>
            <h3 id="info-name">Loading Cliopatria...</h3>
          </div>
          <p id="info-stats" class="info-stats"></p>
          <div class="top-list-wrap">
            <p class="top-label">Largest polities in <span id="top-year">120 CE</span></p>
            <ol id="top-list" class="top-list"></ol>
          </div>
        </div>
      </aside>
    </section>
  </main>

  <footer class="footer">
    <div class="container footer-inner">
      <span>Data: <a href="https://github.com/Seshat-Global-History-Databank/cliopatria" target="_blank" rel="noopener" title="Cliopatria repository on GitHub">Cliopatria</a> (Seshat Global History Databank; Cioni et al., <em>Scientific Data</em> 2025, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener" title="CC BY 4.0 License">CC BY 4.0</a>). Simplified polygons for interactive rendering.</span>
      <span>Caveat: one reading of contested historical borders; top-level polities only.</span>
    </div>
  </footer>
`;

async function boot(): Promise<void> {
  const areasResp = await fetch("./data/areas.json");
  if (!areasResp.ok) throw new Error(`Failed to load areas.json (${areasResp.status})`);
  const areas: AreasDataset = await areasResp.json();

  // Populate search datalist with named polities sorted by peak area
  const datalist = document.querySelector<HTMLDataListElement>("#polity-list")!;
  const named = areas.polities.filter((p) => !p.other).sort((a, b) => b.peakKm2 - a.peakKm2);
  const nameToId = new Map<string, number>();
  for (const p of named) {
    const clean = displayName(p.name);
    if (!nameToId.has(clean.toLowerCase())) {
      nameToId.set(clean.toLowerCase(), p.id);
      const opt = document.createElement("option");
      opt.value = clean;
      datalist.appendChild(opt);
    }
  }

  const streamCanvas = document.querySelector<HTMLCanvasElement>("#stream-canvas")!;
  const mapCanvas = document.querySelector<HTMLCanvasElement>("#map-canvas")!;
  const mapYearEl = document.querySelector<HTMLElement>("#map-year")!;
  const pinBadgeEl = document.querySelector<HTMLElement>("#pin-badge")!;
  const unpinBtn = document.querySelector<HTMLButtonElement>("#unpin-btn")!;
  const infoSwatchEl = document.querySelector<HTMLElement>("#info-swatch")!;
  const infoNameEl = document.querySelector<HTMLElement>("#info-name")!;
  const infoStatsEl = document.querySelector<HTMLElement>("#info-stats")!;
  const topYearEl = document.querySelector<HTMLElement>("#top-year")!;
  const topListEl = document.querySelector<HTMLOListElement>("#top-list")!;

  const worldMap = new WorldBordersMap(mapCanvas, areas);
  let chart: StreamChart;

  function syncSidebar(sel: HoverSelection, pinned: boolean): void {
    mapYearEl.textContent = formatYear(sel.year);
    topYearEl.textContent = formatYear(sel.year);
    pinBadgeEl.hidden = !pinned;
    unpinBtn.hidden = !pinned;

    const entries = chart.getRowEntries(sel.yearIndex);
    const totalKm2 = entries.reduce((acc, e) => acc + e.km2, 0);
    const activePid = sel.polityId ?? (entries[0]?.polity.id ?? null);
    worldMap.update(sel.year, activePid);

    if (activePid !== null) {
      const p = areas.polities[activePid];
      const match = entries.find((e) => e.polity.id === activePid);
      const km2 = match ? match.km2 : 0;
      const pct = totalKm2 > 0 ? ((km2 / totalKm2) * 100).toFixed(1) : "0.0";
      infoSwatchEl.style.background = p.color;
      infoNameEl.textContent = displayName(p.name);
      infoStatsEl.innerHTML = `
        <strong>${formatArea(km2)}</strong> (${pct}% of mapped polities in ${formatYear(sel.year)})<br/>
        Span: ${formatYear(p.minYear)} – ${formatYear(p.maxYear)} · Peak: ${formatArea(p.peakKm2)} (${formatYear(p.peakYear)})
        ${p.wiki ? ` · <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(p.wiki)}" target="_blank" rel="noopener" title="Open Wikipedia article">Wikipedia</a>` : ""}
      `;
    } else {
      infoSwatchEl.style.background = "#8a9199";
      infoNameEl.textContent = `World in ${formatYear(sel.year)}`;
      infoStatsEl.textContent = `${entries.length} mapped polities totaling ${formatArea(totalKm2)}.`;
    }

    topListEl.innerHTML = entries
      .slice(0, 6)
      .map(
        (e) => `
        <li>
          <button type="button" class="top-item${e.polity.id === activePid ? " active" : ""}" data-pid="${e.polity.id}" title="Pin ${displayName(e.polity.name)}">
            <span class="dot" style="background:${e.polity.color}"></span>
            <span class="top-name">${displayName(e.polity.name)}</span>
            <span class="top-val">${formatArea(e.km2)}</span>
          </button>
        </li>`,
      )
      .join("");

    topListEl.querySelectorAll<HTMLButtonElement>(".top-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.dataset.pid);
        if (!Number.isNaN(pid)) {
          chart.focusPolity(pid, true);
        }
      });
    });
  }

  chart = new StreamChart(
    streamCanvas,
    areas,
    (sel) => syncSidebar(sel, false),
    (pinned) => {
      if (pinned) {
        syncSidebar(pinned, true);
      } else {
        syncSidebar(chart.getActiveSelection(), false);
      }
    },
  );

  // Initial focus: 120 CE (Roman Empire peak)
  const initialYi = chart.findYearIndex(120);
  const rome = areas.polities.find((p) => displayName(p.name) === "Roman Empire");
  syncSidebar({ yearIndex: initialYi, year: areas.years[initialYi], polityId: rome?.id ?? null }, false);

  // Load borders asynchronously so chart is interactive immediately
  fetch("./data/borders.json")
    .then((r) => {
      if (!r.ok) throw new Error(`Failed to load borders.json (${r.status})`);
      return r.json() as Promise<BordersDataset>;
    })
    .then((borders) => {
      worldMap.setBorders(borders);
    })
    .catch((err) => {
      console.error(err);
    });

  // Wire controls
  const setSeg = (activeId: string, otherId: string, cb: () => void) => {
    document.getElementById(activeId)?.addEventListener("click", () => {
      document.getElementById(activeId)?.classList.add("active");
      document.getElementById(otherId)?.classList.remove("active");
      cb();
    });
  };
  setSeg("mode-histomap", "mode-absolute", () => chart.setScaleMode("histomap" as ScaleMode));
  setSeg("mode-absolute", "mode-histomap", () => chart.setScaleMode("absolute" as ScaleMode));
  setSeg("weight-linear", "weight-sqrt", () => chart.setWeightMode("linear" as WeightMode));
  setSeg("weight-sqrt", "weight-linear", () => chart.setWeightMode("sqrt" as WeightMode));

  const eraBtns = Array.from(document.querySelectorAll<HTMLButtonElement>(".era-btn[data-range]"));
  eraBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      eraBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const [y0, y1] = (btn.dataset.range || "-3400,2024").split(",").map(Number);
      chart.setYearRange(y0, y1);
    });
  });

  unpinBtn.addEventListener("click", () => chart.unpin());
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") chart.unpin();
  });

  const searchInput = document.querySelector<HTMLInputElement>("#polity-search")!;
  searchInput.addEventListener("change", () => {
    const q = searchInput.value.trim().toLowerCase();
    const pid = nameToId.get(q);
    if (pid !== undefined) {
      chart.focusPolity(pid, true);
    }
  });
}

boot().catch((err) => {
  console.error(err);
});
