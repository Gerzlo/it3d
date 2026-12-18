import metaData from '../data/meta.json';
import gpusData from '../data/gpus.json';
import cpusData from '../data/cpus.json';
import gamesData from '../data/games.json';
import buildsData from '../data/builds.json';
import priceHistoryData from '../data/price-history.json';

export interface Gpu {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  brand: 'NVIDIA' | 'AMD';
  arch: string;
  year: number;
  tier: 'high' | 'upper' | 'mid' | 'entry' | 'legacy';
  vram: number;
  vramType: string;
  busWidth: number;
  pcie: string;
  pcieLanes: number;
  tdp: number;
  recommendedPsu: number;
  connector: string;
  lengthMm: number;
  upscaler: string;
  rtTier: string;
  av1Encode: boolean;
  blenderScore: number | null;
  fps: { fhd: number; qhd: number; uhd: number };
  benchmarkNote: string;
  dns: {
    inStock: boolean;
    price: number | null;
    prevPrice: number | null;
    prevDate: string | null;
    model: string;
    url: string | null;
    searchQuery: string | null;
  };
  verdict: string;
  pros: string[];
  cons: string[];
  dzenArticle: string | null;
}

export interface Cpu {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  brand: 'AMD' | 'Intel';
  socket: string;
  ramType: string;
  cores: number;
  threads: number;
  l3Mb: number;
  pcieVersion: string;
  tdp: number;
  igpu: boolean;
  gamingIndex: number;
  multiIndex: number;
  maxRecommendedGpuFhd: number;
  benchmarkNote: string;
  dns: {
    inStock: boolean;
    price: number | null;
    prevPrice: number | null;
    prevDate: string | null;
    model: string;
    url: string | null;
    searchQuery: string | null;
  };
  verdict: string;
  dzenArticle: string | null;
}

export interface Game {
  id: string;
  name: string;
  genre: string;
  engine: string;
  vramHeavy: boolean;
  cpuHeavy: boolean;
  source: string;
  settingsNote: string;
  warning: string;
  results: { gpuId: string; fhd: number; qhd: number; uhd: number }[];
}

export interface Build {
  id: string;
  title: string;
  subtitle: string;
  targetResolution: string;
  platform: string;
  gpuId: string;
  cpuId: string;
  parts: { role: string; name: string; price: number }[];
  note: string;
  dzenArticle?: string | null;
}

export const meta = metaData;
export const gpus = gpusData as Gpu[];
export const cpus = cpusData as Cpu[];
export const games = gamesData as Game[];
export const builds = buildsData as Build[];
export const priceHistory = priceHistoryData;

export function formatRub(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return Math.round(val).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0') + '\u00A0₽';
}

export function formatFps(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace('.', ',');
}

export function pricePerFps(gpu: Gpu, res: 'fhd' | 'qhd' | 'uhd' = 'fhd'): number | null {
  if (!gpu.dns.price || !gpu.fps[res]) return null;
  return Math.round(gpu.dns.price / gpu.fps[res]);
}

export function getPriceDelta(price: number | null, prevPrice: number | null) {
  if (!price || !prevPrice) return null;
  const diff = price - prevPrice;
  const pct = (diff / prevPrice) * 100;
  return { diff, pct };
}

export const popularGpuPairs: [string, string][] = [
  ['rtx-5060-8gb', 'rx-9060-xt-16gb'],
  ['rtx-5070-12gb', 'rx-9070-xt-16gb'],
  ['rtx-5070-ti-16gb', 'rx-9070-xt-16gb'],
  ['rtx-5070-ti-16gb', 'rtx-5080-16gb'],
  ['rtx-5070-12gb', 'rx-9060-xt-16gb'],
  ['rtx-5060-8gb', 'rx-9060-xt-8gb'],
  ['rtx-5050-8gb', 'rtx-5060-8gb'],
  ['rtx-3060-12gb', 'rtx-5050-8gb'],
  ['rtx-5060-ti-16gb', 'rx-9060-xt-16gb'],
  ['rtx-5060-ti-8gb', 'rtx-5060-ti-16gb'],
  ['gtx-1660-super-6gb', 'rtx-5060-8gb'],
  ['gtx-1650-4gb', 'rtx-3050-6gb'],
  ['rtx-4060-8gb', 'rtx-5060-8gb'],
  ['rtx-3060-12gb', 'rtx-5060-8gb'],
];

export const popularCpuPairs: [string, string][] = [
  ['ryzen-5-5600', 'ryzen-5-7500f'],
  ['ryzen-7-5700x', 'ryzen-7-9800x3d'],
  ['ryzen-7-7800x3d', 'ryzen-7-9800x3d'],
  ['ryzen-5-5500', 'ryzen-5-5600'],
  ['ryzen-5-5600', 'core-i5-12400f'],
  ['core-i5-12400f', 'core-i5-14400f'],
  ['ryzen-5-7500f', 'ryzen-7-7700'],
  ['ryzen-7-5700x', 'ryzen-7-5800x3d'],
  ['ryzen-7-9700x', 'core-i5-14600kf'],
  ['ryzen-5-3600', 'ryzen-7-5700x'],
];
