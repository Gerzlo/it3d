import gamesData from '../data/games.json';
import { resKeys, type Resolution, type Scores } from './utils';

export interface Game {
  id: string;
  name: string;
  source?: string;
  year: number;
  tests: Partial<Record<Resolution, { url?: string; preset: string }>>;
  results: (Scores & { gpuId: string })[];
}

export const games = gamesData as Game[];

export function bestResolution(models: { id: string }[]): Resolution {
  const count = (key: Resolution) => games.reduce((sum, g) => {
    const matches = models.filter(m => g.results.some(r => r.gpuId === m.id && r[key] != null)).length;
    return sum + (matches === models.length ? games.length * models.length + 1 : matches);
  }, 0);
  return [...resKeys].sort((a, b) => count(b) - count(a))[0];
}

export function gpuGameCount(gpuId: string): number {
  return games.filter(g => g.results.some(r => r.gpuId === gpuId && (r.fhd != null || r.qhd != null || r.uhd != null))).length;
}

export function sharedGameCount(firstGpuId: string, secondGpuId: string, res?: Resolution): number {
  const checkKeys = res ? [res] : resKeys;
  return games.filter(g => {
    const a = g.results.find(r => r.gpuId === firstGpuId);
    const b = g.results.find(r => r.gpuId === secondGpuId);
    return a && b && checkKeys.some(k => a[k] != null && b[k] != null);
  }).length;
}
