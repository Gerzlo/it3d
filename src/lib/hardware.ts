import metaData from '../data/meta.json';
import gpusData from '../data/gpus.json';
import cpusData from '../data/cpus.json';
import gamesData from '../data/games.json';
import launchData from '../data/launch.json';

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
  previous: (Scores & {medium:number|null}) | null;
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
  gamingIndex?: number;
  multiIndex?: number;
  maxRecommendedGpuFhd?: number;
  dzenArticle?: string | null;
}

export type Resolution = 'fhd' | 'qhd' | 'uhd';
export type Scores = Record<Resolution,number|null>;
export interface Game {
  id:string;
  name:string;
  source:string;
  year:number;
  tests:Partial<Record<Resolution,{url:string;preset:string}>>;
  results:(Scores & {gpuId:string})[];
}

export const meta = metaData;
export const gpus = gpusData as Gpu[];
export const cpus = cpusData as Cpu[];
export const games = gamesData as Game[];
export type Model = Gpu | Cpu;
export type Kind = 'gpu' | 'cpu';
export const resolutions = { fhd: '1080p', qhd: '1440p', uhd: '4K' };
export const cpuTests = 'https://www.tomshardware.com/reviews/cpu-hierarchy,4312.html';
export const geekbench = 'https://browser.geekbench.com/processor-benchmarks';
export const gpuArchive = 'https://www.tomshardware.com/reviews/gpu-hierarchy,4388-2.html';
export const gpuTests = 'https://www.tomshardware.com/reviews/gpu-hierarchy,4388.html';

export function launch(item: Model) {
  const { usd, year, source } = launchData.prices[item.id as keyof typeof launchData.prices];
  const url = launchData.sources[source as keyof typeof launchData.sources];
  if (!url || !year) throw new Error('Проверьте цену и источник для ' + item.name);
  return { usd, year, url, label: usd == null ? '—' : '$' + usd };
}

export function catalog(type: Kind): Model[] {
  return type === 'gpu' ? [...gpus].sort((a,b) => (b.suite??0)-(a.suite??0) || (b.fps.fhd??0)-(a.fps.fhd??0) || b.year-a.year)
    : [...cpus].sort((a,b) => (b.gbMulti??0)-(a.gbMulti??0) || launch(b).year - launch(a).year);
}

export const resKeys = Object.keys(resolutions) as Resolution[];
export function bestResolution(models:Gpu[]):Resolution {
  const count = (key:Resolution) => games.reduce((sum,g)=>{
    const matches = models.filter(m=>g.results.some(r=>r.gpuId===m.id && r[key]!=null)).length;
    return sum + (matches === models.length ? games.length*models.length+1 : matches);
  },0);
  return [...resKeys].sort((a,b)=>count(b)-count(a))[0];
}

// Две карты можно оценивать только в одной серии испытаний.
export function commonSuite(cards:Gpu[]) {
  if(cards.every(m=>m.suite===2026))return 2026;
  if(cards.every(m=>m.previous))return 2024;
  return null;
}

export function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-zа-яё0-9]/g, '');
}

export function formatFps(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace('.', ',');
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
