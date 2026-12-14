import { AreasDataset, BordersDataset } from "./types";

export class WorldBordersMap {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private areas: AreasDataset;
  private borders: BordersDataset | null = null;
  private currentYear = 120;
  private highlightPolityId: number | null = null;

  constructor(canvas: HTMLCanvasElement, areas: AreasDataset) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D context unavailable");
    this.ctx = ctx;
    this.areas = areas;
    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  public setBorders(borders: BordersDataset): void {
    this.borders = borders;
    this.render();
  }

  public update(year: number, highlightPolityId: number | null): void {
    this.currentYear = year;
    this.highlightPolityId = highlightPolityId;
    this.render();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(280, Math.round(rect.width));
    const h = Math.max(180, Math.round(rect.height));
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  }

  private project(lonTenths: number, latTenths: number, w: number, h: number): [number, number] {
    const lon = lonTenths * 0.1;
    const lat = latTenths * 0.1;
    const x = ((lon + 180) / 360) * w;
    // Clamp latitude to [-60, 82] so Antarctica doesn't waste vertical space
    const y = ((82 - lat) / 142) * h;
    return [x, y];
  }

  public render(): void {
    const ctx = this.ctx;
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w <= 0 || h <= 0) return;

    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    ctx.fillStyle = dark ? "#141a22" : "#eaf0f5";
    ctx.fillRect(0, 0, w, h);

    // Subtle lat/lon graticule
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.06)" : "rgba(30,91,138,0.10)";
    ctx.lineWidth = 1;
    for (let lon = -150; lon <= 150; lon += 30) {
      const [x] = this.project(lon * 10, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const [, y] = this.project(0, lat * 10, w, h);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (!this.borders) {
      ctx.fillStyle = dark ? "#a3aab5" : "#5a626e";
      ctx.font = "13px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Loading historical borders...", w * 0.5, h * 0.5);
      return;
    }

    const yr = this.currentYear;
    const hi = this.highlightPolityId;
    const highlighted: number[][][] = [];

    for (const [pid, y0, y1, , rings] of this.borders.features) {
      if (yr < y0 || yr > y1) continue;
      const polity = this.areas.polities[pid];
      if (!polity) continue;

      if (hi !== null && pid === hi) {
        highlighted.push(rings);
        continue;
      }

      ctx.fillStyle = polity.color;
      ctx.globalAlpha = hi !== null ? 0.34 : 0.82;
      ctx.strokeStyle = dark ? "rgba(18,20,23,0.45)" : "rgba(255,255,255,0.5)";
      ctx.lineWidth = 0.6;
      this.drawRings(rings, w, h);
    }

    // Draw highlighted polity on top with crisp border
    if (highlighted.length > 0 && hi !== null) {
      const polity = this.areas.polities[hi];
      ctx.globalAlpha = 1;
      ctx.fillStyle = polity ? polity.color : "#b85a2b";
      ctx.strokeStyle = dark ? "#ffffff" : "#17191c";
      ctx.lineWidth = 1.8;
      for (const rings of highlighted) {
        this.drawRings(rings, w, h);
      }
    }

    ctx.globalAlpha = 1;
  }

  private drawRings(rings: number[][], w: number, h: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    for (const ring of rings) {
      if (ring.length < 6) continue;
      const [x0, y0] = this.project(ring[0], ring[1], w, h);
      ctx.moveTo(x0, y0);
      for (let i = 2; i < ring.length; i += 2) {
        const [x, y] = this.project(ring[i], ring[i + 1], w, h);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
  }
}
