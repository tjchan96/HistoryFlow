export interface Polity {
  id: number;
  name: string;
  lon: number;
  lat: number;
  minYear: number;
  maxYear: number;
  peakKm2: number;
  peakYear: number;
  wiki: string;
  other: boolean;
  color: string;
  series: [number, number][]; // [yearIndex, km2]
}

export interface AreasDataset {
  source: string;
  license: string;
  years: number[];
  polities: Polity[];
}

// [polityId, fromYear, toYear, km2, rings]
// each ring is a flat array of integer tenths-of-degree [lon*10, lat*10, ...]
export type BorderFeature = [number, number, number, number, number[][]];

export interface BordersDataset {
  features: BorderFeature[];
}

export type ScaleMode = "histomap" | "absolute";
export type WeightMode = "linear" | "sqrt";

export function formatYear(y: number): string {
  if (y < 0) return `${Math.abs(y)} BCE`;
  if (y === 0) return "1 CE";
  return `${y} CE`;
}

export function displayName(raw: string): string {
  if (raw.startsWith("(") && raw.endsWith(")")) {
    return raw.slice(1, -1);
  }
  return raw;
}

export function formatArea(km2: number): string {
  if (km2 >= 1_000_000) return `${(km2 / 1_000_000).toFixed(2)}M km²`;
  if (km2 >= 10_000) return `${Math.round(km2 / 1_000).toLocaleString()}k km²`;
  return `${Math.round(km2).toLocaleString()} km²`;
}
