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
    return { peakWatts: 88, coolerWatts: 130, coolerLabel: 'от 130 Вт' };
  }

  // Intel: у K/KS и старших не-K реальное потребление (PL2) заметно выше паспортного TDP
  const isK = /\b\d{3,5}K(?:F|S)?\b/i.test(name);
  const isKS = /KS\b/i.test(name);
  const isTier9 = /\b(i9|Ultra 9)\b/i.test(name);
  const isTier7 = /\b(i7|Ultra 7)\b/i.test(name);
  const isTier5 = /\b(i5|Ultra 5)\b/i.test(name);

  if (isKS) return { peakWatts: 270, coolerWatts: 280, coolerLabel: 'СЖО 360 мм (от 280 Вт)' };
  if (isTier9 && (isK || cpu.tdp >= 125)) return { peakWatts: 250, coolerWatts: 260, coolerLabel: 'СЖО 360 мм (от 260 Вт)' };
  if (isTier7 && (isK || cpu.tdp >= 125)) {
    const olderGen = /-(10|11|12)\d{3}/i.test(name);
    return olderGen
      ? { peakWatts: 190, coolerWatts: 220, coolerLabel: 'от 220 Вт' }
      : { peakWatts: 230, coolerWatts: 240, coolerLabel: 'СЖО от 240 Вт' };
  }
  if (isTier5 && (isK || cpu.tdp >= 125)) return { peakWatts: 175, coolerWatts: 200, coolerLabel: 'от 200 Вт' };
  if (isTier9) return { peakWatts: 180, coolerWatts: 200, coolerLabel: 'от 200 Вт' };
  if (isTier7 && cpu.tdp >= 95) return { peakWatts: 165, coolerWatts: 180, coolerLabel: 'от 180 Вт' };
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

/** Приведённый сводный FPS видеокарты на шкале стенда 2026 года. */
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
    // Если есть замер на другом разрешении (например, 1080p Medium у слабых карт или только qhd), аккуратно пересчитываем.
    const fallbackRes: Resolution[] = res === 'fhd' ? ['qhd', 'uhd'] : res === 'qhd' ? ['fhd', 'uhd'] : ['qhd', 'fhd'];
    for (const alt of fallbackRes) {
      const altSelf = gpu.suite === 2026 ? gpu.fps[alt] : (gpu.previous?.[alt] != null ? gpu.previous[alt]! * RES_BRIDGE_RATIO[alt] : null);
      if (altSelf == null) continue;
      const refs = gpus
        .filter(b => b.suite === 2026 && b.fps[alt] != null && b.fps[res] != null)
        .sort((a, b) => Math.abs(Math.log(a.fps[alt]! / altSelf)) - Math.abs(Math.log(b.fps[alt]! / altSelf)))
        .slice(0, 3);
      if (refs.length) {
        const scale = refs.reduce((sum, b) => sum + b.fps[res]! / b.fps[alt]!, 0) / refs.length;
        val = altSelf * scale;
        break;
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
  const coreFactor = cpu.cores <= 4 ? 0.88 : cpu.cores === 6 ? 0.97 : 1.0;
  return Math.min(100, Math.max(25, Math.round(single * coeff * coreFactor * 10) / 10));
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

  if (refs.length >= 3) {
    // Сортируем по близости логарифма производительности (взвешенный k-NN, k=3).
    refs.sort((a, b) => Math.abs(Math.log(a.stand / targetStand)) - Math.abs(Math.log(b.stand / targetStand)));
    const nearest = refs.slice(0, 3);
    // Отсекаем экстремальную экстраполяцию (> 3.8x разрыва от ближайшей протестированной карты).
    const closestFactor = Math.max(nearest[0].stand / targetStand, targetStand / nearest[0].stand);
    if (closestFactor <= 3.8) {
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
      if (combined < fps * 0.96) exact = false;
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

/** Точный расчёт FPS конкретной сборки в конкретной игре, разрешении и режиме масштабирования. */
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
