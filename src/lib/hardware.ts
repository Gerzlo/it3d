import metaData from '../data/meta.json';
import gpusData from '../data/gpus.json';
import cpusData from '../data/cpus.json';
import launchData from '../data/launch.json';
import {
  resolutions, resKeys, normalize, formatFps, formatInt,
  popularGpuPairs, popularCpuPairs, staticPairSlug,
  type Resolution, type Scores, type Kind,
} from './utils';

export {
  resolutions, resKeys, normalize, formatFps, formatInt,
  popularGpuPairs, popularCpuPairs, staticPairSlug,
  type Resolution, type Scores, type Kind,
};

export interface GpuProBench {
  davinciStudio?: number;
  davinciEncode?: number;
  davinciAi?: number;
  topazVideo?: number;
  sd15?: number;
  sdxl?: number;
  on1Resize?: number;
}

export interface Gpu {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  brand: 'NVIDIA' | 'AMD' | 'Intel';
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
  source?: string;
  bandwidthGBs: number;
  boostMHz: number | null;
  suite: 2026 | 2024 | null;
  previous: (Scores & { medium: number | null }) | null;
  av1Encode: boolean;
  blenderScore: number | null;
  pro?: GpuProBench;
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
  const { usd, year } = launchData.prices[item.id as keyof typeof launchData.prices];
  if (!year) throw new Error('Проверьте год выхода для ' + item.name);
  return { usd, year, label: usd == null ? '—' : '$' + usd };
}

export function modelYear(item: Model): number {
  return 'year' in item ? item.year : launch(item).year;
}

// Информация о поколении/серии модели и её позиции внутри поколения.
export function gpuGeneration(g: Gpu): { label: string; rank: number; subRank: number } {
  const name = g.shortName;
  const chip = g.chip;
  let label = g.arch;
  let rank = 10;

  if (g.brand === 'NVIDIA') {
    if (/^RTX 50/.test(chip)) { label = 'RTX 5000'; rank = 290; }
    else if (/^RTX 40/.test(chip)) { label = 'RTX 4000'; rank = 280; }
    else if (/^RTX 30/.test(chip)) { label = 'RTX 3000'; rank = 270; }
    else if (/^RTX 20/.test(chip) || chip === 'Titan RTX') { label = 'RTX 2000'; rank = 260; }
    else if (/^GTX 16/.test(chip)) { label = 'GTX 1600'; rank = 250; }
    else if (/^GTX 10/.test(chip) || chip.startsWith('Titan X')) { label = 'GTX 1000'; rank = 240; }
  } else if (g.brand === 'AMD') {
    if (/^RX 90/.test(chip)) { label = 'RX 9000'; rank = 190; }
    else if (/^RX 7/.test(chip)) { label = 'RX 7000'; rank = 180; }
    else if (/^RX 6/.test(chip)) { label = 'RX 6000'; rank = 170; }
    else if (/^RX 5\d{3}/.test(chip)) { label = 'RX 5000'; rank = 160; }
    else if (g.arch === 'Vega') { label = 'Radeon Vega'; rank = 150; }
    else if (/^RX 5\d{2}\b/.test(chip)) { label = 'RX 500'; rank = 140; }
    else if (/^RX 4\d{2}\b/.test(chip)) { label = 'RX 400'; rank = 130; }
  } else {
    if (/^Arc B/i.test(chip)) { label = 'Arc B-серия'; rank = 90; }
    else if (/^Arc A/i.test(chip)) { label = 'Arc A-серия'; rank = 80; }
  }

  let modelNum = 0;
  if (chip === 'Titan RTX') modelNum = 2095;
  else if (chip === 'Titan Xp') modelNum = 1095;
  else if (chip === 'Titan X') modelNum = 1092;
  else if (chip === 'VII') modelNum = 700;
  else if (chip === 'RX Vega 64') modelNum = 640;
  else if (chip === 'RX Vega 56') modelNum = 560;
  else {
    const m = chip.match(/(?:^|\D)(\d{3,4})\b/);
    modelNum = m ? Number(m[1]) : 0;
  }

  let variant = 50;
  if (/Ti Super/i.test(chip)) variant = 85;
  else if (/\bXTX\b/i.test(chip)) variant = 85;
  else if (/\bTi\b/i.test(chip)) variant = 78;
  else if (/\b50th\b/i.test(chip)) variant = 76;
  else if (/\bXT\b/i.test(chip)) variant = 74;
  else if (/\bSuper\b/i.test(chip)) variant = 68;
  else if (/\bGRE\b/i.test(chip)) variant = 38;
  else if (/\bD v2\b/i.test(chip)) variant = 25;
  else if (/\bD\b/i.test(chip)) variant = 32;
  else if (/2048SP/i.test(chip)) variant = 20;

  let memBonus = g.vram;
  if (/GDDR6X/i.test(name)) memBonus += 0.5;
  else if (/GDDR6/i.test(name)) memBonus += 0.3;
  else if (/GDDR5X/i.test(name)) memBonus += 0.2;

  const subRank = modelNum * 1000 + variant * 10 + memBonus * 0.1;
  return { label, rank, subRank };
}

export function cpuGeneration(c: Cpu): { label: string; rank: number; subRank: number } {
  const s = c.shortName;
  let label = c.socket;
  let rank = 10;
  let modelNum = 0;
  let variant = 50;

  if (c.brand === 'AMD') {
    const m = s.match(/Ryzen\s+\d\s+(\d)(\d{3})([A-Za-z0-9]*)/);
    const gen = m ? m[1] : '';
    modelNum = m ? Number(m[1] + m[2]) : 0;
    const suf = (m ? m[3] : '').toUpperCase();

    if (gen === '9') { label = 'Ryzen 9000 · AM5'; rank = 290; }
    else if (gen === '8') { label = 'Ryzen 8000 · AM5'; rank = 280; }
    else if (gen === '7') { label = 'Ryzen 7000 · AM5'; rank = 270; }
    else if (gen === '5') { label = 'Ryzen 5000 · AM4'; rank = 250; }
    else if (gen === '4') { label = 'Ryzen 4000 · AM4'; rank = 240; }
    else if (gen === '3') { label = 'Ryzen 3000 · AM4'; rank = 230; }
    else if (gen === '2') { label = 'Ryzen 2000 · AM4'; rank = 220; }
    else if (gen === '1') { label = 'Ryzen 1000 · AM4'; rank = 210; }

    if (suf === 'X3D2') variant = 95;
    else if (suf === 'X3D') variant = 88;
    else if (suf === 'XT') variant = 76;
    else if (suf === 'X') variant = 68;
    else if (/\bAF\b/i.test(s)) variant = 58;
    else if (suf === '') variant = 55;
    else if (suf === 'GT') variant = 42;
    else if (suf === 'G') variant = 35;
    else if (suf === 'F') variant = 25;
  } else {
    if (s.startsWith('Core Ultra')) {
      label = 'Core Ultra 200 · LGA1851';
      rank = 190;
      const m = s.match(/(\d{3})([A-Za-z]*)(?:\s+(Plus))?/i);
      modelNum = m ? Number(m[1]) : 0;
      const suf = (m ? m[2] : '').toUpperCase();
      const plus = Boolean(m && m[3]);
      if (suf === 'K' && plus) variant = 90;
      else if (suf === 'K') variant = 80;
      else if (suf === 'KF') variant = 72;
      else if (suf === '') variant = 55;
      else if (suf === 'F') variant = 45;
    } else {
      const m = s.match(/i(\d)-(\d{4,5})([A-Za-z]*)/i);
      const num = m ? Number(m[2]) : 0;
      const gen = Math.floor(num / 1000);
      modelNum = num;
      const suf = (m ? m[3] : '').toUpperCase();

      if (gen === 14) { label = 'Core 14-е пок. · LGA1700'; rank = 180; }
      else if (gen === 13) { label = 'Core 13-е пок. · LGA1700'; rank = 170; }
      else if (gen === 12) { label = 'Core 12-е пок. · LGA1700'; rank = 160; }
      else if (gen === 11) { label = 'Core 11-е пок. · LGA1200'; rank = 150; }
      else if (gen === 10) { label = 'Core 10-е пок. · LGA1200'; rank = 140; }
      else if (gen === 9) { label = 'Core 9-е пок. · LGA1151-v2'; rank = 130; }
      else if (gen === 8) { label = 'Core 8-е пок. · LGA1151-v2'; rank = 120; }
      else if (gen === 7) { label = 'Core 7-е пок. · LGA1151'; rank = 110; }

      if (suf === 'KS') variant = 95;
      else if (suf === 'K') variant = 80;
      else if (suf === 'KF') variant = 72;
      else if (suf === '') variant = 55;
      else if (suf === 'F') variant = 45;
    }
  }

  return { label, rank, subRank: modelNum * 100 + variant };
}

export function modelGroup(item: Model) {
  return 'vram' in item ? gpuGeneration(item) : cpuGeneration(item);
}

// Сортировка по умолчанию: строго по поколениям (сначала новые серии, внутри — от старших моделей к младшим).
export function catalog(type: Kind): Model[] {
  const list: Model[] = type === 'gpu' ? [...gpus] : [...cpus];
  return list.sort((a, b) => {
    const ga = modelGroup(a);
    const gb = modelGroup(b);
    return gb.rank - ga.rank || gb.subRank - ga.subRank || a.shortName.localeCompare(b.shortName);
  });
}

// Две карты можно оценивать напрямую только в одной серии испытаний.
export function commonSuite(cards: Gpu[]) {
  if (cards.every(m => m.suite === 2026)) return 2026;
  if (cards.every(m => m.previous)) return 2024;
  return null;
}

// Ориентировочный индекс производительности одной шкалы (для подбора соперников и проверки упора в CPU).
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
