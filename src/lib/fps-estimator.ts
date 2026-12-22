import { gpus, type Cpu, type Gpu } from './hardware';
import { games, type Game } from './games';
import type { Resolution } from './utils';

export type UpscaleMode = 'native' | 'upscaled';
export type GameCategory = 'all' | 'new2026' | 'shooters' | 'story';

export interface BuildSpec {
  gpu?: Gpu;
  cpu?: Cpu;
  ramGb?: number;
  ramType?: 'DDR4' | 'DDR5';
  pcieBus?: number;
}

export interface FpsEstimate {
  fps: number;
  /** true — прямой замер этой карты в этой игре/разрешении и этом режиме без заметного ограничения со стороны CPU/PCIe/ОЗУ */
  exact: boolean;
  /** true — процессор режет >8 % от потенциала видеокарты */
  cpuLimited: boolean;
  /** исходный FPS видеокарты до учёта CPU/PCIe/ОЗУ */
  gpuFps: number;
}

export interface BuildPowerEstimate {
  /** Ориентировочная нагрузка ПК под играми/работой (Вт) */
  loadWatts: number | null;
  /** Рекомендуемая мощность БП (Вт) */
  recommendedPsu: number | null;
  /** Пиковое тепловыделение/потребление процессора (Вт) */
  cpuPeakWatts: number | null;
  /** Рекомендуемый запас рассеивания кулера CPU (Вт) */
  coolerWatts: number | null;
  /** Короткая рекомендация по охлаждению процессора */
  coolerLabel: string | null;
}

type PresetMode = 'native' | 'ultraQuality' | 'quality' | 'balanced' | 'performance';

const UPSCALE_FACTOR: Record<Resolution, Record<PresetMode, number>> = {
  fhd: { native: 1.0, ultraQuality: 1.13, quality: 1.26, balanced: 1.44, performance: 1.62 },
  qhd: { native: 1.0, ultraQuality: 1.18, quality: 1.34, balanced: 1.56, performance: 1.78 },
  uhd: { native: 1.0, ultraQuality: 1.24, quality: 1.42, balanced: 1.68, performance: 1.94 },
};

function detectPresetMode(preset?: string): PresetMode {
  if (!preset || /без масштабирования/i.test(preset)) return 'native';
  if (/Performance/i.test(preset)) return 'performance';
  if (/Balanced/i.test(preset)) return 'balanced';
  if (/Ultra Quality|77\s*%/i.test(preset)) return 'ultraQuality';
  if (/Quality|70\s*%\s*TSR/i.test(preset)) return 'quality';
  return 'native';
}

export const GAME_CATEGORIES: { id: GameCategory; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'new2026', label: 'Новинки 2026' },
  { id: 'shooters', label: 'Шутеры' },
  { id: 'story', label: 'Сюжетные' },
];

const SHOOTER_GAME_IDS = new Set([
  'arc-raiders',
  'battlefield-6',
  'battlefield-v',
  'borderlands-3',
  'borderlands-4',
  'call-of-duty-black-ops-cold-war',
  'call-of-duty-black-ops-6',
  'call-of-duty-black-ops-7',
  'call-of-duty-modern-warfare-2019',
  'call-of-duty-modern-warfare-3',
  'cod-mw4',
  'cs2',
  'doom-eternal',
  'fortnite',
  'gears-5',
  'ghost-recon-breakpoint',
  'immortals-of-aveum',
  'mechwarrior-5-clans',
  'metro-exodus',
  'remnant-2',
  'stalker-2',
  'serious-sam-4',
  'the-division-2',
  'valorant',
  'warhammer-40-000-space-marine-2',
]);

const STORY_GAME_IDS = new Set([
  'a-plague-tale-innocence',
  'alan-wake-2',
  'assassin-s-creed-mirage',
  'assassin-s-creed-shadows',
  'assassin-s-creed-valhalla',
  'avatar-frontiers-of-pandora',
  'baldur-s-gate-3',
  'black-myth-wukong',
  'control',
  'control-resonant',
  'cyberpunk-2077',
  'cyberpunk-2077-phantom-liberty',
  'dead-island-2',
  'death-stranding',
  'death-stranding-2-on-the-beach',
  'diablo-iv',
  'dragon-age-the-veilguard',
  'dragon-s-dogma-2',
  'final-fantasy-xvi',
  'ghost-of-tsushima',
  'ghostrunner-2',
  'god-of-war-ragnarok',
  'hitman-3',
  'hogwarts-legacy',
  'horizon-forbidden-west',
  'horizon-zero-dawn',
  'jusant',
  'kingdom-come-deliverance-2',
  'lego-horizon-adventures',
  'lords-of-the-fallen',
  'mafia-definitive-edition',
  'mafia-the-old-country',
  'metro-exodus',
  'outcast-a-new-beginning',
  'phantom-blade-zero',
  'pragmata',
  'ratchet-clank-rift-apart',
  'red-dead-redemption-2',
  'resident-evil-requiem',
  'stalker-2',
  'senua-s-saga-hellblade-2',
  'shadow-of-the-tomb-raider',
  'silent-hill-2',
  'spider-man-2',
  'star-wars-jedi-fallen-order',
  'star-wars-outlaws',
  'star-wars-jedi-survivor',
  'starfield',
  'the-elder-scrolls-iv-oblivion-remastered',
  'the-last-of-us-part-i',
  'tlou-part-2',
  'the-outer-worlds-2',
  'the-talos-principle-2',
  'warhammer-40-000-space-marine-2',
  'watch-dogs-legion',
]);

export function matchesGameCategory(game: Game, category: GameCategory): boolean {
  if (category === 'all') return true;
  if (category === 'new2026') return game.year >= 2026;
  if (category === 'shooters') return SHOOTER_GAME_IDS.has(game.id);
  if (category === 'story') return STORY_GAME_IDS.has(game.id);
  return true;
}

const PSU_STEPS = [400, 450, 500, 550, 600, 650, 700, 750, 850, 1000, 1200];

function snapPsu(watts: number): number {
  for (const step of PSU_STEPS) {
    if (step >= watts) return step;
  }
  return 1200;
}

function estimateCpuThermal(cpu: Cpu): { peakWatts: number; coolerWatts: number; coolerLabel: string } {
  const name = cpu.shortName;
  if (cpu.brand === 'AMD') {
    if (cpu.tdp >= 200) return { peakWatts: 250, coolerWatts: 260, coolerLabel: 'СЖО 360 мм (от 260 Вт)' };
    if (cpu.tdp >= 170) return { peakWatts: 220, coolerWatts: 240, coolerLabel: 'СЖО от 240 Вт' };
    if (cpu.tdp >= 120) {
      if (/X3D/i.test(name) && cpu.cores <= 8) return { peakWatts: 125, coolerWatts: 180, coolerLabel: 'от 180 Вт' };
      return { peakWatts: 165, coolerWatts: 200, coolerLabel: 'от 200 Вт' };
    }
    if (cpu.tdp >= 105) return { peakWatts: 142, coolerWatts: 180, coolerLabel: 'от 180 Вт' };
    if (cpu.tdp >= 95) return { peakWatts: 125, coolerWatts: 160, coolerLabel: 'от 160 Вт' };
    return { peakWatts: 88, coolerWatts: 130, coolerLabel: 'от 130 Вт' };
  }

  // Intel: у K/KS и старших не-K реальное потребление (PL2) заметно выше паспортного TDP
  const isK = /\b\d{3,5}K(?:F|S)?\b/i.test(name);
  const isKS = /KS\b/i.test(name);
  const isTier9 = /\b(i9|Ultra 9)\b/i.test(name);
  const isTier7 = /\b(i7|Ultra 7)\b/i.test(name);
  const isTier5 = /\b(i5|Ultra 5)\b/i.test(name);
  const isGen7to9 = /-(7|8|9)\d{3}/i.test(name);

  if (isKS) return { peakWatts: 270, coolerWatts: 280, coolerLabel: 'СЖО 360 мм (от 280 Вт)' };
  if (isGen7to9) {
    if (isTier9 && isK) return { peakWatts: 190, coolerWatts: 220, coolerLabel: 'от 220 Вт' };
    if (isTier9) return { peakWatts: 145, coolerWatts: 180, coolerLabel: 'от 180 Вт' };
    if (isTier7 && isK) return { peakWatts: 155, coolerWatts: 180, coolerLabel: 'от 180 Вт' };
    if (isTier7) return { peakWatts: 120, coolerWatts: 150, coolerLabel: 'от 150 Вт' };
    if (isTier5 && isK) return { peakWatts: 130, coolerWatts: 160, coolerLabel: 'от 160 Вт' };
    if (isTier5) return { peakWatts: 95, coolerWatts: 130, coolerLabel: 'от 130 Вт' };
    return { peakWatts: 75, coolerWatts: 110, coolerLabel: 'от 110 Вт' };
  }
  if (isTier9 && (isK || cpu.tdp >= 125)) return { peakWatts: 250, coolerWatts: 260, coolerLabel: 'СЖО 360 мм (от 260 Вт)' };
  if (isTier7 && (isK || cpu.tdp >= 125)) {
    const olderGen = /-(10|11|12)\d{3}/i.test(name);
    return olderGen
      ? { peakWatts: 190, coolerWatts: 220, coolerLabel: 'от 220 Вт' }
      : { peakWatts: 230, coolerWatts: 240, coolerLabel: 'СЖО от 240 Вт' };
  }
  if (isTier5 && (isK || cpu.tdp >= 125)) return { peakWatts: 175, coolerWatts: 200, coolerLabel: 'от 200 Вт' };
  if (isTier9) return { peakWatts: 180, coolerWatts: 200, coolerLabel: 'от 200 Вт' };
  if (isTier7) return { peakWatts: 155, coolerWatts: 180, coolerLabel: 'от 180 Вт' };
  if (isTier5) return { peakWatts: 115, coolerWatts: 140, coolerLabel: 'от 140 Вт' };
  return { peakWatts: 85, coolerWatts: 120, coolerLabel: 'от 120 Вт' };
}

/** Расчёт пиковой нагрузки ПК, рекомендуемого БП и кулера процессора. */
export function estimateBuildPower(build: BuildSpec): BuildPowerEstimate {
  const cpuInfo = build.cpu ? estimateCpuThermal(build.cpu) : null;
  const gpu = build.gpu;

  if (!cpuInfo && !gpu) {
    return { loadWatts: null, recommendedPsu: null, cpuPeakWatts: null, coolerWatts: null, coolerLabel: null };
  }

  const gpuWatts = gpu ? (gpu.tdp ?? 75) : 0;
  const cpuLoad = cpuInfo ? cpuInfo.peakWatts * (gpu ? 0.78 : 1.0) : 0;
  const baseOverhead = 55;
  const loadWatts = Math.round((gpuWatts + cpuLoad + baseOverhead) / 10) * 10;

  let recommendedPsu: number | null = null;
  if (gpu) {
    const rec = gpu.recommendedPsu;
    if (rec != null) {
      recommendedPsu = rec;
      // Повышаем рекомендацию на шаг, только если горячий CPU (>= 220 Вт) заметно нагружает БП сверх базового стенда
      if (cpuInfo && cpuInfo.peakWatts >= 220 && gpuWatts >= 220) {
        const scaled = snapPsu(loadWatts * 1.32);
        if (rec < 1000 && scaled > rec) recommendedPsu = scaled;
        else if (rec >= 1000 && loadWatts >= 840) recommendedPsu = 1200;
      }
    } else {
      recommendedPsu = snapPsu(Math.max(400, loadWatts * 1.45));
    }
  }

  return {
    loadWatts,
    recommendedPsu,
    cpuPeakWatts: cpuInfo?.peakWatts ?? null,
    coolerWatts: cpuInfo?.coolerWatts ?? null,
    coolerLabel: cpuInfo?.coolerLabel ?? null,
  };
}

const gpuById = new Map(gpus.map(g => [g.id, g]));

// Мост 2024 → 2026: карты, у которых есть замеры на обоих стендах.
const bridgeGpus = gpus.filter(g => g.suite === 2026 && g.previous != null);

function median(values: number[]): number {
  if (!values.length) return 1;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const RES_BRIDGE_RATIO: Record<Resolution, number> = {
  fhd: median(bridgeGpus.filter(g => g.fps.fhd && g.previous?.fhd).map(g => g.fps.fhd! / g.previous!.fhd!)),
  qhd: median(bridgeGpus.filter(g => g.fps.qhd && g.previous?.qhd).map(g => g.fps.qhd! / g.previous!.qhd!)),
  uhd: median(bridgeGpus.filter(g => g.fps.uhd && g.previous?.uhd).map(g => g.fps.uhd! / g.previous!.uhd!)),
};

const standCache = new Map<string, number | null>();

// Откалиброванные пары «родственная измеренная карта → коэффициент» для 39 видеокарт без сводного стенда в базе.
const UNMEASURED_GPU_ANCHOR: Record<string, [string, number]> = {
  'rtx-5090-d-32gb': ['rtx-5090-32gb', 0.99],
  'rtx-5090-d-v2-24gb': ['rtx-5090-32gb', 0.95],
  'rtx-4090-d-24gb': ['rtx-4090-24gb', 0.94],
  'rtx-4070-gddr6-12gb': ['rtx-4070-12gb', 0.98],
  'rtx-3060-ti-gddr6x-8gb': ['rtx-3060-ti-8gb', 1.07],
  'rtx-3060-8gb': ['rtx-3060-12gb', 0.84],
  'rtx-3050-6gb': ['rtx-3050-8gb', 0.77],
  'rtx-2060-12gb': ['rtx-2060-super-8gb', 0.93],
  'titan-xp-12gb': ['gtx-1080-ti-11gb', 1.05],
  'titan-x-12gb': ['gtx-1080-ti-11gb', 0.95],
  'gtx-1060-gddr5x-6gb': ['gtx-1060-6gb', 1.02],
  'gtx-1060-5gb': ['gtx-1060-6gb', 0.95],
  'gtx-1050-3gb': ['gtx-1050-ti-4gb', 0.86],
  'rx-9060-8gb': ['rx-9060-xt-8gb', 0.87],
  'rx-9050-8gb': ['rx-9060-xt-8gb', 0.60],
  'rx-9050-4gb': ['rx-9060-xt-8gb', 0.48],
  'rx-7700-16gb': ['rx-7700-xt-12gb', 0.88],
  'rx-7650-gre-8gb': ['rx-7600-8gb', 1.02],
  'rx-7400-8gb': ['rx-7600-8gb', 0.64],
  'rx-6750-gre-12gb': ['rx-6700-xt-12gb', 1.01],
  'rx-6750-gre-10gb': ['rx-6700-10gb', 1.02],
  'rx-6500-xt-8gb': ['rx-6500-xt-4gb', 1.12],
  'rx-5700-xt-50th-8gb': ['rx-5700-xt-8gb', 1.03],
  'rx-5600-6gb': ['rx-5600-xt-6gb', 0.89],
  'rx-5500-4gb': ['rx-5500-xt-4gb', 0.98],
  'rx-5300-xt-4gb': ['rx-5500-xt-4gb', 0.82],
  'rx-5300-3gb': ['rx-5500-xt-4gb', 0.84],
  'rx-580-4gb': ['rx-580-8gb', 0.91],
  'rx-580-2048sp-8gb': ['rx-580-8gb', 0.88],
  'rx-570-8gb': ['rx-570-4gb', 1.08],
  'rx-560-2gb': ['rx-560-4gb', 0.88],
  'rx-550-4gb': ['rx-560-4gb', 0.56],
  'rx-550-2gb': ['rx-560-4gb', 0.50],
  'rx-480-8gb': ['rx-580-8gb', 0.93],
  'rx-480-4gb': ['rx-580-8gb', 0.86],
  'rx-470-8gb': ['rx-570-4gb', 1.02],
  'rx-470-4gb': ['rx-570-4gb', 0.94],
  'rx-460-4gb': ['rx-560-4gb', 0.89],
  'rx-460-2gb': ['rx-560-4gb', 0.80],
  'arc-a310-4gb': ['arc-a380-6gb', 0.72],
};

function scaleFromAltRes(altSelf: number, alt: Resolution, res: Resolution): number {
  if (alt === res) return altSelf;
  const refs = gpus
    .filter(b => b.suite === 2026 && b.fps[alt] != null && b.fps[res] != null)
    .sort((a, b) => Math.abs(Math.log(a.fps[alt]! / altSelf)) - Math.abs(Math.log(b.fps[alt]! / altSelf)))
    .slice(0, 3);
  if (refs.length) {
    const scale = refs.reduce((sum, b) => sum + b.fps[res]! / b.fps[alt]!, 0) / refs.length;
    return altSelf * scale;
  }
  const fallback: Record<Resolution, number> = { fhd: 1.0, qhd: 0.72, uhd: 0.42 };
  return altSelf * (fallback[res] / fallback[alt]);
}

/** Приведённый сводный FPS видеокарты на шкале стенда 2026 года (покрывает все 126 карт каталога). */
export function gpuStand2026(gpu: Gpu, res: Resolution): number | null {
  const key = gpu.id + ':' + res;
  if (standCache.has(key)) return standCache.get(key)!;

  let val: number | null = null;
  if (gpu.suite === 2026 && gpu.fps[res] != null) {
    val = gpu.fps[res]!;
  } else if (gpu.previous?.[res] != null) {
    const prevVal = gpu.previous[res]!;
    // Локальный мост по 3 ближайшим картам, у которых есть и 2024, и 2026.
    const refs = bridgeGpus
      .filter(b => b.fps[res] != null && b.previous?.[res] != null)
      .sort((a, b) => Math.abs(Math.log(a.previous![res]! / prevVal)) - Math.abs(Math.log(b.previous![res]! / prevVal)))
      .slice(0, 3);
    const ratio = refs.length
      ? refs.reduce((sum, b) => sum + b.fps[res]! / b.previous![res]!, 0) / refs.length
      : RES_BRIDGE_RATIO[res];
    val = prevVal * ratio;
  } else {
    // 1. Другое разрешение на том же стенде (включая 1080p Medium у GTX 1060 3 ГБ / GTX 1050 2 ГБ).
    const fallbackRes: Resolution[] = res === 'fhd' ? ['qhd', 'uhd'] : res === 'qhd' ? ['fhd', 'uhd'] : ['qhd', 'fhd'];
    for (const alt of fallbackRes) {
      const altSelf = gpu.suite === 2026 ? gpu.fps[alt] : (gpu.previous?.[alt] != null ? gpu.previous[alt]! * RES_BRIDGE_RATIO[alt] : null);
      if (altSelf != null) {
        val = scaleFromAltRes(altSelf, alt, res);
        break;
      }
    }
    if (val == null && gpu.previous?.medium != null) {
      const fhdEst = gpu.previous.medium * 0.52 * RES_BRIDGE_RATIO.fhd;
      val = scaleFromAltRes(fhdEst, 'fhd', res);
    }

    // 2. Откалиброванная родственная карта той же архитектуры.
    if (val == null) {
      const anchor = UNMEASURED_GPU_ANCHOR[gpu.id];
      if (anchor) {
        const refGpu = gpuById.get(anchor[0]);
        const refVal = refGpu ? gpuStand2026(refGpu, res) : null;
        if (refVal != null) val = refVal * anchor[1];
      }
    }

    // 3. Универсальный аппаратный фолбэк по архитектуре (если в каталог добавят новую модель без тестов).
    if (val == null) {
      const hwScore = (g: Gpu) => Math.pow(Math.max(256, g.cores) * (g.boostMHz ?? 1600), 0.62) * Math.pow(Math.max(48, g.bandwidthGBs), 0.38);
      const myScore = hwScore(gpu);
      const peers = gpus
        .filter(b => b.id !== gpu.id && b.arch === gpu.arch && (b.suite != null || b.previous != null))
        .sort((a, b) => Math.abs(Math.log(hwScore(a) / myScore)) - Math.abs(Math.log(hwScore(b) / myScore)));
      const peer = peers[0];
      const peerVal = peer ? gpuStand2026(peer, res) : null;
      if (peer && peerVal != null) {
        val = peerVal * Math.min(1.6, Math.max(0.35, myScore / hwScore(peer)));
      }
    }
  }

  standCache.set(key, val);
  return val;
}

/** Откалиброванный игровой индекс процессора (0..100, где 97 ≈ Ryzen 7 9800X3D, медианная ошибка 2.4 %). */
export function cpuGamingIndex(cpu: Cpu, ramType?: 'DDR4' | 'DDR5'): number {
  const effectiveRam = ramType ?? (cpu.ramType.includes('DDR5') ? 'DDR5' : 'DDR4');
  if (cpu.game2026 != null) {
    if (cpu.socket === 'LGA1700' && effectiveRam === 'DDR4') return Math.round(cpu.game2026 * 9.3) / 10;
    return cpu.game2026;
  }
  const single = cpu.gbSingle ?? 1850;
  const isX3D = /X3D/i.test(cpu.shortName);
  let coeff = 0.0260;
  if (isX3D) coeff = cpu.socket === 'AM5' ? 0.0322 : 0.0315;
  else if (cpu.socket === 'LGA1700') coeff = effectiveRam === 'DDR4' ? 0.0270 : 0.0292;
  else if (cpu.socket === 'LGA1851') coeff = 0.0258;
  else if (cpu.socket === 'AM5') coeff = 0.0265;
  else if (cpu.socket === 'AM4') coeff = 0.0258;
  else coeff = 0.0252;
  const coreFactor = cpu.cores <= 4 ? (cpu.threads <= 4 ? 0.84 : 0.88) : cpu.cores === 6 ? 0.97 : 1.0;
  return Math.min(100, Math.max(20, Math.round(single * coeff * coreFactor * 10) / 10));
}

/** Оценка базового FPS видеокарты в конкретной игре, разрешении и режиме масштабирования (до учёта CPU/PCIe/ОЗУ). */
function gpuRawGameFps(
  gpu: Gpu,
  game: Game,
  res: Resolution,
  upscale: UpscaleMode = 'native',
): { fps: number; measured: boolean; standMax: number } | null {
  const targetMode: PresetMode = upscale === 'upscaled' ? 'quality' : 'native';
  const sourceMode = detectPresetMode(game.tests[res]?.preset);
  const modeScale = UPSCALE_FACTOR[res][targetMode] / UPSCALE_FACTOR[res][sourceMode];

  const direct = game.results.find(r => r.gpuId === gpu.id)?.[res];
  const allInRes = game.results.map(r => r[res]).filter((v): v is number => v != null && v > 0);
  // Базовый потолок движка держим на нативной шкале: DLSS/FSR не поднимает лимит процессора.
  const rawStandMax = allInRes.length ? Math.max(...allInRes) : 140;
  const nativeStandMax = rawStandMax / UPSCALE_FACTOR[res][sourceMode];

  if (direct != null && direct > 0) {
    return {
      fps: direct * modeScale,
      measured: sourceMode === targetMode,
      standMax: nativeStandMax,
    };
  }

  const targetStand = gpuStand2026(gpu, res);
  if (targetStand == null || targetStand <= 0) return null;

  // Ищем реальные замеры других карт в этой же игре и в этом же разрешении.
  const refs = game.results
    .filter(r => r[res] != null && r[res]! > 0)
    .map(r => {
      const refGpu = gpuById.get(r.gpuId);
      const refStand = refGpu ? gpuStand2026(refGpu, res) : null;
      return refGpu && refStand && refStand > 0 ? { gpu: refGpu, fps: r[res]!, stand: refStand } : null;
    })
    .filter((x): x is { gpu: Gpu; fps: number; stand: number } => Boolean(x));

  if (refs.length >= 2) {
    // Сортируем по близости логарифма производительности (взвешенный k-NN, k=3).
    refs.sort((a, b) => Math.abs(Math.log(a.stand / targetStand)) - Math.abs(Math.log(b.stand / targetStand)));
    const nearest = refs.slice(0, 3);
    let weightedSum = 0;
    let weightTotal = 0;
    for (const ref of nearest) {
      const dist = Math.abs(Math.log(ref.stand / targetStand));
      const w = 1 / (0.12 + dist);
      weightedSum += w * (ref.fps * (targetStand / ref.stand));
      weightTotal += w;
    }
    let est = weightedSum / weightTotal * modeScale;
    // Поправка на дефицит VRAM в тяжёлых играх 2024+ (при DLSS/FSR нагрузка на видеопамять чуть ниже).
    const avgRefVram = nearest.reduce((s, r) => s + r.gpu.vram, 0) / nearest.length;
    if (game.year >= 2024 && avgRefVram >= 12) {
      if (res === 'uhd' && gpu.vram <= 8) est *= upscale === 'upscaled' ? 0.88 : 0.80;
      else if (res === 'qhd' && gpu.vram <= 8) est *= upscale === 'upscaled' ? 0.95 : 0.91;
    } else if (game.year >= 2024 && avgRefVram >= 8 && res === 'fhd' && gpu.vram <= 6) {
      est *= upscale === 'upscaled' ? 0.93 : 0.88;
    }
    return { fps: est, measured: false, standMax: nativeStandMax };
  }

  // Запасной путь: если именно в целевом res в этой игре нет замеров, но есть в 1440p (например, игры 2026 без 1080p).
  if (res !== 'qhd') {
    const qhdEst = gpuRawGameFps(gpu, game, 'qhd', upscale);
    const qhdStand = gpuStand2026(gpu, 'qhd');
    if (qhdEst && qhdStand && qhdStand > 0) {
      const ratio = targetStand / qhdStand;
      // В 1080p масштабирование чуть мягче из-за движковых ограничений игры.
      const dampedRatio = res === 'fhd' ? 1 + (ratio - 1) * 0.88 : ratio;
      // Учитываем разницу в эффективности DLSS/FSR между целевым разрешением и 1440p.
      const resUpscaleAdjust = upscale === 'upscaled'
        ? UPSCALE_FACTOR[res].quality / UPSCALE_FACTOR.qhd.quality
        : 1.0;
      return {
        fps: qhdEst.fps * dampedRatio * resUpscaleAdjust,
        measured: false,
        standMax: qhdEst.standMax * dampedRatio,
      };
    }
  }

  return null;
}

/** Применяет ограничения процессора, шины PCIe и ОЗУ к базовому FPS видеокарты. */
function applyBuildFactors(
  gpuFps: number,
  measured: boolean,
  standMax: number,
  build: BuildSpec,
  res: Resolution,
  gameYear: number,
): FpsEstimate {
  let fps = gpuFps;
  let exact = measured;
  let cpuLimited = false;

  // 1. Влияние процессора (мягкий физический потолок CPU-конвейера; эталон стенда = 97 для 9800X3D).
  if (build.cpu) {
    const idx = cpuGamingIndex(build.cpu, build.ramType);
    const ratio = Math.min(1.03, Math.max(0.32, idx / 97));
    // Потолок эталонного стенда зависит от того, насколько лёгкая/киберспортивная игра для CPU.
    const refCap = Math.max(230, standMax * 1.25);
    const cpuCap = refCap * ratio;
    if (ratio < 0.96) {
      const p = 5;
      const combined = 1 / Math.pow(Math.pow(1 / Math.max(fps, 1), p) + Math.pow(1 / Math.max(cpuCap, 1), p), 1 / p);
      if (combined < fps * 0.92) cpuLimited = true;
      // Любая поправка превращает замер стенда в прогноз для сборки.
      exact = false;
      fps = combined;
    }
  }

  // 2. Шина PCIe 3.0 ×8 (для карт с 8 и менее линиями PCIe).
  if (build.gpu && build.pcieBus && build.pcieBus <= 3 && build.gpu.pcieLanes <= 8) {
    fps *= res === 'fhd' ? 0.95 : 0.96;
    exact = false;
  }

  // 3. Критическая нехватка ОЗУ (8 ГБ в современных играх 2024+).
  if (build.ramGb && build.ramGb <= 8 && gameYear >= 2024) {
    fps *= 0.88;
    exact = false;
  }

  return {
    fps: Math.max(1, Math.round(fps * 10) / 10),
    exact,
    cpuLimited,
    gpuFps: Math.round(gpuFps * 10) / 10,
  };
}

/** Оценка FPS конкретной сборки в конкретной игре, разрешении и режиме масштабирования. */
export function estimateBuildGameFps(
  build: BuildSpec,
  game: Game,
  res: Resolution,
  upscale: UpscaleMode = 'native',
): FpsEstimate | null {
  if (!build.gpu) return null;
  const raw = gpuRawGameFps(build.gpu, game, res, upscale);
  if (!raw) return null;
  return applyBuildFactors(raw.fps, raw.measured, raw.standMax, build, res, game.year);
}

/** Расчёт сводного среднего FPS сборки (Ultra) в выбранном разрешении. */
export function estimateBuildAverageFps(build: BuildSpec, res: Resolution): FpsEstimate | null {
  if (!build.gpu) return null;
  const direct = build.gpu.suite === 2026 && build.gpu.fps[res] != null;
  const stand = gpuStand2026(build.gpu, res);
  if (stand == null) return null;
  return applyBuildFactors(stand, direct, 215, build, res, 2026);
}

/** Приоритетный список игр для таблицы в калькуляторе: порядок стабилен при переключении Натив / DLSS. */
export function rankedGamesForBuilds(
  oldBuild: BuildSpec | null,
  newBuild: BuildSpec,
  oldRes: Resolution,
  newRes: Resolution,
  upscale: UpscaleMode = 'native',
): {
  game: Game;
  oldEst: FpsEstimate | null;
  newEst: FpsEstimate | null;
  score: number;
}[] {
  const rows: { game: Game; oldEst: FpsEstimate | null; newEst: FpsEstimate | null; score: number }[] = [];

  for (const game of games) {
    const newEst = estimateBuildGameFps(newBuild, game, newRes, upscale);
    const oldEst = oldBuild?.gpu ? estimateBuildGameFps(oldBuild, game, oldRes, upscale) : null;
    if (!newEst && !oldEst) continue;
    // Если сравниваются две сборки, оставляем игры, где есть результат у обеих.
    if (oldBuild?.gpu && newBuild.gpu && (!oldEst || !newEst)) continue;

    // Стабильный рейтинг сортировки: актуальность года + наличие прямых замеров карт в базе.
    let score = game.year * 10;
    if (newBuild.gpu && game.results.some(r => r.gpuId === newBuild.gpu!.id && r[newRes] != null)) score += 25;
    if (oldBuild?.gpu && game.results.some(r => r.gpuId === oldBuild.gpu!.id && r[oldRes] != null)) score += 20;
    if (game.results.some(r => r[newRes] != null)) score += 12;
    rows.push({ game, oldEst, newEst, score });
  }

  rows.sort((a, b) => b.score - a.score || b.game.results.length - a.game.results.length || a.game.name.localeCompare(b.game.name));
  return rows;
}

/** Пиковое энергопотребление процессора под нагрузкой (PPT / PL2), Вт. */
export function estimateCpuPeakWatts(cpu: Cpu): number {
  return estimateCpuThermal(cpu).peakWatts;
}

/**
 * Оценка FPS видеокарты в конкретной игре и разрешении для таблицы сравнения:
 * сохраняет точные стендовые замеры без пересчёта пресета, а при их отсутствии
 * рассчитывает ориентировочный FPS по ближайшим замерам и соотношению разрешений стенда.
 */
export function compareGpuGameFps(
  gpu: Gpu,
  game: Game,
  res: Resolution,
): { fps: number; exact: boolean } | null {
  const direct = game.results.find(r => r.gpuId === gpu.id)?.[res];
  if (direct != null && direct > 0) {
    return { fps: direct, exact: true };
  }

  const targetStand = gpuStand2026(gpu, res);
  if (targetStand == null || targetStand <= 0) return null;

  // 1. Если эта же карта замерялась в этой же игре в другом разрешении — масштабируем от её собственного замера,
  // учитывая реальную поправку пресета/масштабирования этой игры по картам, у которых есть оба разрешения.
  const ownRow = game.results.find(r => r.gpuId === gpu.id);
  const altOrder: Resolution[] = res === 'fhd' ? ['qhd', 'uhd'] : res === 'uhd' ? ['qhd', 'fhd'] : ['uhd', 'fhd'];
  if (ownRow) {
    for (const alt of altOrder) {
      const ownAlt = ownRow[alt];
      const altStand = gpuStand2026(gpu, alt);
      if (ownAlt != null && ownAlt > 0 && altStand != null && altStand > 0) {
        const standRatio = targetStand / altStand;
        const baseRatio = res === 'fhd' && alt === 'qhd' ? 1 + (standRatio - 1) * 0.88 : standRatio;
        let presetAdj = 1.0;
        const bridges = game.results
          .filter(r => r[res] != null && r[res]! > 0 && r[alt] != null && r[alt]! > 0)
          .map(r => {
            const bGpu = gpuById.get(r.gpuId);
            const bRes = bGpu ? gpuStand2026(bGpu, res) : null;
            const bAlt = bGpu ? gpuStand2026(bGpu, alt) : null;
            if (!bRes || !bAlt) return null;
            const expected = res === 'fhd' && alt === 'qhd' ? 1 + (bRes / bAlt - 1) * 0.88 : bRes / bAlt;
            return (r[res]! / r[alt]!) / expected;
          })
          .filter((x): x is number => x != null && Number.isFinite(x) && x > 0.5 && x < 2.2);
        if (bridges.length >= 2) {
          bridges.sort((a, b) => a - b);
          const mid = bridges[Math.floor(bridges.length / 2)];
          // Для перехода к меньшему разрешению (1440p -> 1080p) не занижаем результат ниже исходного.
          presetAdj = Math.min(1.55, Math.max(res === 'fhd' ? 1.0 : 0.72, mid));
        } else if (game.tests[res]?.preset && game.tests[alt]?.preset) {
          const mTarget = detectPresetMode(game.tests[res]?.preset);
          const mAlt = detectPresetMode(game.tests[alt]?.preset);
          if (mTarget !== mAlt) {
            presetAdj = UPSCALE_FACTOR[res][mTarget] / UPSCALE_FACTOR[alt][mAlt];
          }
        }
        return { fps: Math.max(1, Math.round(ownAlt * baseRatio * presetAdj * 10) / 10), exact: false };
      }
    }
  }

  // 2. Ближайшие замеры других карт в этой же игре и этом же разрешении (сохраняет пресет игры).
  const refs = game.results
    .filter(r => r[res] != null && r[res]! > 0)
    .map(r => {
      const refGpu = gpuById.get(r.gpuId);
      const refStand = refGpu ? gpuStand2026(refGpu, res) : null;
      return refGpu && refStand && refStand > 0 ? { gpu: refGpu, fps: r[res]!, stand: refStand } : null;
    })
    .filter((x): x is { gpu: Gpu; fps: number; stand: number } => Boolean(x));

  if (refs.length >= 2) {
    refs.sort((a, b) => Math.abs(Math.log(a.stand / targetStand)) - Math.abs(Math.log(b.stand / targetStand)));
    const nearest = refs.slice(0, 3);
    let weightedSum = 0;
    let weightTotal = 0;
    for (const ref of nearest) {
      const dist = Math.abs(Math.log(ref.stand / targetStand));
      const w = 1 / (0.12 + dist);
      weightedSum += w * (ref.fps * (targetStand / ref.stand));
      weightTotal += w;
    }
    let est = weightedSum / weightTotal;
    const avgRefVram = nearest.reduce((s, r) => s + r.gpu.vram, 0) / nearest.length;
    if (game.year >= 2024 && avgRefVram >= 12) {
      if (res === 'uhd' && gpu.vram <= 8) est *= 0.80;
      else if (res === 'qhd' && gpu.vram <= 8) est *= 0.91;
    } else if (game.year >= 2024 && avgRefVram >= 8 && res === 'fhd' && gpu.vram <= 6) {
      est *= 0.88;
    }
    return { fps: Math.max(1, Math.round(est * 10) / 10), exact: false };
  }

  // 3. Запасной пересчёт через 1440p этой же игры (если в целевом res в базе вообще нет замеров).
  if (res !== 'qhd') {
    const qhdEst = compareGpuGameFps(gpu, game, 'qhd');
    const qhdStand = gpuStand2026(gpu, 'qhd');
    if (qhdEst && qhdStand != null && qhdStand > 0) {
      const ratio = targetStand / qhdStand;
      const dampedRatio = res === 'fhd' ? 1 + (ratio - 1) * 0.88 : ratio;
      return { fps: Math.max(1, Math.round(qhdEst.fps * dampedRatio * 10) / 10), exact: false };
    }
  }

  return null;
}
