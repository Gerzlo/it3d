export type Resolution = 'fhd' | 'qhd' | 'uhd';
export type Scores = Record<Resolution, number | null>;
export type Kind = 'gpu' | 'cpu';

export const resolutions: Record<Resolution, string> = { fhd: '1080p', qhd: '1440p', uhd: '4K' };
export const resKeys = Object.keys(resolutions) as Resolution[];
export const keys = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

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

export function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-zа-яё0-9]/g, '');
}

export function formatFps(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace('.', ',');
}

export function formatInt(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return Math.round(val).toLocaleString('ru-RU');
}

export function transferUrl(kind: Kind, models: { slug: string }[], res: Resolution): string {
  const [first, second] = models;
  if (!first) return '/calculator/';
  const p = new URLSearchParams();
  if (second) p.set('o' + kind, first.slug);
  p.set('n' + kind, (second ?? first).slug);
  if (kind === 'gpu') {
    if (second) p.set('ores', res);
    p.set('nres', res);
  }
  return '/calculator/?' + p;
}

export function staticPairSlug(kind: Kind, firstId: string, secondId: string): string | null {
  const pairs = kind === 'gpu' ? popularGpuPairs : popularCpuPairs;
  const match = pairs.find(([a, b]) => (a === firstId && b === secondId));
  return match ? match[0] + '-vs-' + match[1] : null;
}
