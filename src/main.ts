import "./style.css";

interface Milestone {
  step: number;
  label: string;
  done: boolean;
}

const milestones: Milestone[] = [
  { step: 1, label: "Load Cliopatria, compute area per polity per decade, sanity-check peaks (Rome ~117 CE, Mongols ~1270)", done: false },
  { step: 2, label: "Render static vertical stream chart from areas.json (D3 + canvas)", done: false },
  { step: 3, label: "Dock world borders map synced to hovered year and polity (click to pin)", done: false },
  { step: 4, label: "Add lineage grouping (data/lineages.json) and west-to-east band ordering", done: false },
  { step: 5, label: "Add wheel zoom, log/linear toggle, in-band labels, and mobile layout", done: false },
  { step: 6, label: "Add credits, verified licence terms, and contested-borders caveat", done: false },
];

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) {
  throw new Error("Missing #app container");
}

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

  <main class="container">
    <section class="hero">
      <p class="eyebrow">history.worldincharts.com · Setup placeholder</p>
      <h1>HistoryFlow</h1>
      <p class="lede">
        A Histomap-style flow chart of world history (3400 BCE–2024 CE) where every polity's band width is measured land area in km², paired with a synchronized world borders map.
      </p>
    </section>

    <section class="preview-grid" aria-label="Planned layout">
      <div class="pane">
        <div class="pane-head">
          <h2>Stream Chart</h2>
          <span class="badge">D3 + Canvas</span>
        </div>
        <p class="pane-note">Vertical time axis · Band width = km² (equal-area projection) · Linear / log toggle · Wheel zoom.</p>
        <div class="mock-stream" aria-hidden="true">
          <div class="band band-a"><span>3400 BCE</span></div>
          <div class="band band-b"><span>117 CE · Rome</span></div>
          <div class="band band-c"><span>1270 CE · Mongols</span></div>
          <div class="band band-d"><span>2024 CE</span></div>
        </div>
      </div>

      <div class="pane">
        <div class="pane-head">
          <h2>World Borders Map</h2>
          <span class="badge">Synced to hover</span>
        </div>
        <p class="pane-note">Hovering any band sets the year and highlights that polity's borders in matching colour; click pins it.</p>
        <div class="mock-map" aria-hidden="true">
          <span>Borders dataset: Cliopatria (Seshat Global History Databank)</span>
        </div>
      </div>
    </section>

    <section class="milestones" aria-label="Build milestones">
      <h2>Build milestones</h2>
      <ol>
        ${milestones.map((m) => `<li><span class="step-num">${m.step}</span><span>${m.label}</span></li>`).join("")}
      </ol>
    </section>
  </main>

  <footer class="footer">
    <div class="container footer-inner">
      <span>HistoryFlow · history.worldincharts.com</span>
      <span>Static build · GitHub Pages</span>
    </div>
  </footer>
`;
