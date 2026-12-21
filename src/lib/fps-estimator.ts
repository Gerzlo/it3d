import { gpus, type Cpu, type Gpu } from './hardware';
import { games, type Game } from './games';
import type { Resolution } from './utils';

export interface BuildSpec {
  gpu?: Gpu;
  cpu?: Cpu;
  ramGb?: number;
  ramType?: 'DDR4' | 'DDR5';
  pcieBus?: number;
}

export interface FpsEstimate {
  fps: number;
  /** true — прямой замер этой карты в этой игре/разрешении без заметного ограничения со стороны CPU/PCIe/ОЗУ */
  exact: boolean;
  /** true — процессор режет >8 % от потенциала видеокарты */
  cpuLimited: boolean;
  /** исходный FPS видеокарты до учёта CPU/PCIe/ОЗУ */
  gpuFps: number;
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

/** Оценка базового FPS видеокарты в конкретной игре и разрешении (до учёта CPU/PCIe/ОЗУ). */
function gpuRawGameFps(gpu: Gpu, game: Game, res: Resolution): { fps: number; measured: boolean; standMax: number } | null {
  const direct = game.results.find(r => r.gpuId === gpu.id)?.[res];
  const allInRes = game.results.map(r => r[res]).filter((v): v is number => v != null && v > 0);
  const standMax = allInRes.length ? Math.max(...allInRes) : 140;

  if (direct != null && direct > 0) {
    return { fps: direct, measured: true, standMax };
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
      let est = weightedSum / weightTotal;
      // Поправка на дефицит VRAM в тяжёлых играх 2024+ (только если референсы были с большим объёмом памяти).
      const avgRefVram = nearest.reduce((s, r) => s + r.gpu.vram, 0) / nearest.length;
      if (game.year >= 2024 && avgRefVram >= 12) {
        if (res === 'uhd' && gpu.vram <= 8) est *= 0.80;
        else if (res === 'qhd' && gpu.vram <= 8) est *= 0.91;
      } else if (game.year >= 2024 && avgRefVram >= 8 && res === 'fhd' && gpu.vram <= 6) {
        est *= 0.88;
      }
      return { fps: est, measured: false, standMax };
    }
  }

  // Запасной путь: если именно в целевом res в этой игре нет замеров, но есть в 1440p (например, игры 2026 без 1080p).
  if (res !== 'qhd') {
    const qhdEst = gpuRawGameFps(gpu, game, 'qhd');
    const qhdStand = gpuStand2026(gpu, 'qhd');
    if (qhdEst && qhdStand && qhdStand > 0) {
      const ratio = targetStand / qhdStand;
      // В 1080p масштабирование чуть мягче из-за движковых ограничений игры.
      const dampedRatio = res === 'fhd' ? 1 + (ratio - 1) * 0.88 : ratio;
      return { fps: qhdEst.fps * dampedRatio, measured: false, standMax: qhdEst.standMax * dampedRatio };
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

/** Точный расчёт FPS конкретной сборки в конкретной игре и разрешении. */
export function estimateBuildGameFps(build: BuildSpec, game: Game, res: Resolution): FpsEstimate | null {
  if (!build.gpu) return null;
  const raw = gpuRawGameFps(build.gpu, game, res);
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

/** Приоритетный список игр для таблицы в калькуляторе: сперва свежие хиты с лучшим покрытием замеров. */
export function rankedGamesForBuilds(
  oldBuild: BuildSpec | null,
  newBuild: BuildSpec,
  oldRes: Resolution,
  newRes: Resolution,
): {
  game: Game;
  oldEst: FpsEstimate | null;
  newEst: FpsEstimate | null;
  score: number;
}[] {
  const rows: { game: Game; oldEst: FpsEstimate | null; newEst: FpsEstimate | null; score: number }[] = [];

  for (const game of games) {
    const newEst = estimateBuildGameFps(newBuild, game, newRes);
    const oldEst = oldBuild?.gpu ? estimateBuildGameFps(oldBuild, game, oldRes) : null;
    if (!newEst && !oldEst) continue;
    // Если сравниваются две сборки, оставляем игры, где есть результат у обеих.
    if (oldBuild?.gpu && newBuild.gpu && (!oldEst || !newEst)) continue;

    // Рейтинг сортировки: актуальность года + наличие прямых замеров.
    let score = game.year * 10;
    if (newEst?.exact) score += 25;
    if (oldEst?.exact) score += 20;
    if (game.results.some(r => r[newRes] != null)) score += 12;
    rows.push({ game, oldEst, newEst, score });
  }

  rows.sort((a, b) => b.score - a.score || b.game.results.length - a.game.results.length || a.game.name.localeCompare(b.game.name));
  return rows;
}
