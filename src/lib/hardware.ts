import metaData from '../data/meta.json';
import gpusData from '../data/gpus.json';
import cpusData from '../data/cpus.json';
import launchData from '../data/launch.json';
import {
  resolutions, resKeys, cpuTests, geekbench, gpuArchive, gpuTests,
  normalize, formatFps, formatInt, popularGpuPairs, popularCpuPairs, staticPairSlug,
  type Resolution, type Scores, type Kind,
} from './utils';

export {
  resolutions, resKeys, cpuTests, geekbench, gpuArchive, gpuTests,
  normalize, formatFps, formatInt, popularGpuPairs, popularCpuPairs, staticPairSlug,
  type Resolution, type Scores, type Kind,
};

export interface Gpu {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  brand: 'NVIDIA' | 'AMD';
  arch: string;
  year: number;
  vram: number;
  vramType: string;
  busWidth: number;
  pcie: string;
  pcieLanes: number;
  tdp: number | null;
  recommendedPsu: number | null;
  connector: string | null;
  lengthMm: number | null;
  cores: number;
  chip: string;
  source: string;
  bandwidthGBs: number;
  boostMHz: number | null;
  suite: 2026 | 2024 | null;
  previous: (Scores & { medium: number | null }) | null;
  av1Encode: boolean;
  blenderScore: number | null;
  fps: Scores;
  dzenArticle?: string | null;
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
  baseGHz: number;
  boostGHz: number;
  gbSingle: number | null;
  gbMulti: number | null;
  game2026: number | null;
  multi2026: number | null;
  maxRecommendedGpuFhd?: number;
  dzenArticle?: string | null;
}

export const meta = metaData;
export const gpus = gpusData as Gpu[];
export const cpus = cpusData as Cpu[];
export type Model = Gpu | Cpu;

export function launch(item: Model) {
  const { usd, year, source } = launchData.prices[item.id as keyof typeof launchData.prices];
  const url = launchData.sources[source as keyof typeof launchData.sources];
  if (!url || !year) throw new Error('Проверьте цену и источник для ' + item.name);
  return { usd, year, url, label: usd == null ? '—' : '$' + usd };
}

export function modelYear(item: Model): number {
  return 'year' in item ? item.year : launch(item).year;
}

export function catalog(type: Kind): Model[] {
  return type === 'gpu'
    ? [...gpus].sort((a, b) => (b.suite ?? 0) - (a.suite ?? 0) || (b.fps.fhd ?? 0) - (a.fps.fhd ?? 0) || b.year - a.year || b.bandwidthGBs - a.bandwidthGBs)
    : [...cpus].sort((a, b) => (b.gbMulti ?? 0) - (a.gbMulti ?? 0) || (b.game2026 ?? 0) - (a.game2026 ?? 0) || launch(b).year - launch(a).year || b.cores - a.cores);
}

// Две карты можно оценивать напрямую только в одной серии испытаний.
export function commonSuite(cards: Gpu[]) {
  if (cards.every(m => m.suite === 2026)) return 2026;
  if (cards.every(m => m.previous)) return 2024;
  return null;
}

// Ориентировочный индекс производительности одной шкалы (только для подбора близких соперников и проверки упора в CPU).
export function approxGpuTierFhd(g: Gpu): number {
  if (g.suite === 2026 && g.fps.fhd) return g.fps.fhd;
  if (g.previous?.fhd) return g.previous.fhd * 0.78;
  if (g.previous?.medium) return g.previous.medium * 0.42;
  return Math.max(15, g.bandwidthGBs * 0.16);
}

export function cpuFhdCeiling(c: Cpu): number {
  if (c.maxRecommendedGpuFhd) return c.maxRecommendedGpuFhd;
  if (c.game2026 != null) {
    if (c.game2026 >= 78) return 999;
    if (c.game2026 >= 65) return 155;
    if (c.game2026 >= 55) return 120;
    if (c.game2026 >= 45) return 95;
    return 75;
  }
  if (c.l3Mb >= 96) return c.socket === 'AM5' ? 999 : 165;
  if (c.gbSingle != null) {
    if (c.gbSingle >= 2900) return 175;
    if (c.gbSingle >= 2500) return 140;
    if (c.gbSingle >= 2100) return 110;
    if (c.gbSingle >= 1700) return 85;
    return 65;
  }
  return launch(c).year >= 2024 ? 130 : launch(c).year >= 2021 ? 95 : 70;
}

export function findRivals(model: Model, limit = 4): Model[] {
  const isGpu = 'vram' in model;
  const list: Model[] = isGpu ? gpus : cpus;
  const pairs = isGpu ? popularGpuPairs : popularCpuPairs;
  const price = launch(model).usd;
  const myYear = modelYear(model);
  const perfOf = (m: Model) => 'vram' in m
    ? approxGpuTierFhd(m)
    : (m.gbMulti ?? (m.game2026 ? m.game2026 * 220 : m.cores * m.boostGHz * 420));
  const myPerf = perfOf(model);

  // Сначала включаем прямых соперников из проверенных популярных пар, чтобы не терять перелинковку.
  const pinnedIds = new Set<string>();
  for (const [a, b] of pairs) {
    if (a === model.id) pinnedIds.add(b);
    else if (b === model.id) pinnedIds.add(a);
  }
  const pinned = list.filter(m => pinnedIds.has(m.id))
    .sort((a, b) => Math.abs(modelYear(a) - myYear) - Math.abs(modelYear(b) - myYear));

  const rest = list
    .filter(m => m.id !== model.id && !pinnedIds.has(m.id) && (price == null || launch(m).usd != null))
    .sort((a, b) => {
      if (price != null) {
        const da = Math.abs(launch(a).usd! - price) + Math.abs(modelYear(a) - myYear) * Math.max(28, price * 0.16);
        const db = Math.abs(launch(b).usd! - price) + Math.abs(modelYear(b) - myYear) * Math.max(28, price * 0.16);
        return da - db;
      }
      const da = Math.abs(perfOf(a) - myPerf) + Math.abs(modelYear(a) - myYear) * 12;
      const db = Math.abs(perfOf(b) - myPerf) + Math.abs(modelYear(b) - myYear) * 12;
      return da - db;
    });

  return [...pinned, ...rest].slice(0, limit);
}
