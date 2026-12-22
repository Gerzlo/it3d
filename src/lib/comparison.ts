import {
  catalog, launch, commonSuite, type Model, type Gpu, type Cpu,
} from './hardware';
import { games } from './games';
import { compareGpuGameFps, estimateCpuPeakWatts } from './fps-estimator';
import {
  keys, resolutions, resKeys, formatFps, formatInt, staticPairSlug,
  type Kind, type Resolution,
} from './utils';

export { keys, type Kind, type Resolution };

export function selection(kind: Kind, ids: (string | null | undefined)[] = []) {
  const available = catalog(kind);
  const selected: Model[] = [];
  for (const id of ids.slice(0, 6)) {
    const item = available.find(m => m.slug === id);
    if (item && !selected.includes(item)) selected.push(item);
  }
  return selected;
}

export function comparisonUrl(kind: Kind, models: Model[], res?: Resolution, queryOnly = false) {
  if (!queryOnly && models.length === 2 && !res) {
    const pair = staticPairSlug(kind, models[0].id, models[1].id);
    if (pair) return '/compare/' + pair + '/';
  }
  const params = new URLSearchParams({ type: kind });
  models.slice(0, 6).forEach((m, i) => params.set(keys[i], m.slug));
  if (kind === 'gpu' && res) params.set('res', res);
  return '/compare/?' + params;
}

function architecture(c: Cpu) {
  if (c.brand === 'AMD') {
    const family = c.shortName.split(' ')[2]?.[0];
    if (family === '1') return c.id === 'ryzen-5-1600-af' ? 'Zen+' : 'Zen';
    if (family === '2') return c.igpu ? 'Zen' : 'Zen+';
    if (family === '3') return c.igpu ? 'Zen+' : 'Zen 2';
    if (family === '4') return 'Zen 2';
    if (family === '5') return 'Zen 3';
    if (family === '7' || family === '8') return 'Zen 4';
    if (family === '9') return 'Zen 5';
    return 'Zen';
  }
  if (c.socket === 'LGA1851') return c.id.endsWith('plus') ? 'Arrow Lake Refresh' : 'Arrow Lake';
  if (c.socket === 'LGA1200') return c.id.includes('-11') ? 'Rocket Lake' : 'Comet Lake';
  if (c.socket === 'LGA1151-v2') return /-9\d{3}/.test(c.id) ? 'Coffee Lake Refresh' : 'Coffee Lake';
  if (c.socket === 'LGA1151') return 'Kaby Lake';
  return c.id.includes('-12') ? 'Alder Lake' : c.id.includes('-14') ? 'Raptor Lake Refresh' : 'Raptor Lake';
}

function isTuringRtx(g: Gpu) {
  return g.arch === 'Turing' && (g.chip.startsWith('RTX') || g.chip === 'Titan RTX');
}

function gpuProcess(g: Gpu): string {
  switch (g.arch) {
    case 'Blackwell': return 'TSMC 4 нм (4NP)';
    case 'Ada Lovelace': return 'TSMC 4 нм (4N)';
    case 'Ampere': return 'Samsung 8 нм';
    case 'Turing': return 'TSMC 12 нм';
    case 'Pascal': return /^GTX 1050/.test(g.chip) ? 'Samsung 14 нм' : 'TSMC 16 нм';
    case 'RDNA 4': return 'TSMC 4 нм';
    case 'RDNA 3': return /^RX 7[46]00/.test(g.chip) ? 'TSMC 6 нм' : 'TSMC 5 нм + 6 нм';
    case 'RDNA 2': return /^RX 6[45]00/.test(g.chip) ? 'TSMC 6 нм' : 'TSMC 7 нм';
    case 'RDNA': return 'TSMC 7 нм';
    case 'Vega': return g.chip === 'VII' ? 'TSMC 7 нм' : 'GlobalFoundries 14 нм';
    case 'Polaris': return g.chip === 'RX 590' ? 'GlobalFoundries 12 нм' : 'GlobalFoundries 14 нм';
    case 'Battlemage': return 'TSMC 5 нм (N5)';
    case 'Alchemist': return 'TSMC 6 нм (N6)';
    default: return '—';
  }
}

function gpuTflops(g: Gpu): string {
  if (!g.boostMHz) return '—';
  const mult = g.brand === 'AMD' && (g.arch === 'RDNA 3' || g.arch === 'RDNA 4') ? 4 : 2;
  const val = (g.cores * g.boostMHz * mult) / 1_000_000;
  return formatFps(val) + '\u00a0ТФлопс';
}

function gpuMemSpeed(g: Gpu): string {
  if (!g.bandwidthGBs || !g.busWidth) return '—';
  const gbps = Math.round((g.bandwidthGBs * 8 / g.busWidth) * 10) / 10;
  return (Number.isInteger(gbps) ? String(gbps) : formatFps(gbps)) + '\u00a0Гбит/с';
}

function gpuUpscaler(g: Gpu): string {
  if (g.brand === 'NVIDIA') {
    if (g.arch === 'Blackwell') return 'DLSS 4 (Multi Frame Gen)';
    if (g.arch === 'Ada Lovelace') return 'DLSS 3.5 (Frame Gen)';
    if (g.arch === 'Ampere' || isTuringRtx(g)) return 'DLSS 3.5 (без Frame Gen)';
    return 'FSR 3 / XeSS (без DLSS)';
  }
  if (g.brand === 'Intel') {
    return g.arch === 'Battlemage' ? 'XeSS 2 (Frame Gen)' : 'XeSS (XMX AI)';
  }
  if (g.arch === 'RDNA 4') return 'FSR 4 (AI + Frame Gen)';
  if (g.arch === 'RDNA 3' || g.arch === 'RDNA 2') return 'FSR 3 (Frame Gen)';
  return 'FSR 3';
}

function gpuRt(g: Gpu): string {
  switch (g.arch) {
    case 'Blackwell': return 'RT-ядра 4-го пок.';
    case 'Ada Lovelace': return 'RT-ядра 3-го пок.';
    case 'Ampere': return 'RT-ядра 2-го пок.';
    case 'Turing': return isTuringRtx(g) ? 'RT-ядра 1-го пок.' : 'Нет';
    case 'RDNA 4': return 'RT-ускорители 3-го пок.';
    case 'RDNA 3': return 'RT-ускорители 2-го пок.';
    case 'RDNA 2': return 'RT-ускорители 1-го пок.';
    case 'Battlemage': return 'RT-блоки 2-го пок. (Xe2)';
    case 'Alchemist': return 'RT-блоки 1-го пок. (Xe)';
    default: return 'Нет';
  }
}

function gpuAi(g: Gpu): string {
  switch (g.arch) {
    case 'Blackwell': return 'Tensor 5-го пок. (FP4 / FP8)';
    case 'Ada Lovelace': return 'Tensor 4-го пок. (FP8)';
    case 'Ampere': return 'Tensor 3-го пок.';
    case 'Turing': return isTuringRtx(g) ? 'Tensor 2-го пок.' : 'Нет';
    case 'RDNA 4': return 'AI-ускорители 2-го пок. (FP8)';
    case 'RDNA 3': return 'AI-ускорители 1-го пок.';
    case 'Battlemage': return 'XMX-ядра 2-го пок.';
    case 'Alchemist': return 'XMX-ядра 1-го пок.';
    default: return 'Нет';
  }
}

function gpuCodecs(g: Gpu): string {
  if (g.brand === 'NVIDIA') {
    if (g.arch === 'Blackwell') return 'AV1, HEVC (4:2:2), H.264 · NVENC 9';
    if (g.arch === 'Ada Lovelace') return 'AV1, HEVC, H.264 · NVENC 8';
    if (g.arch === 'Ampere') return 'HEVC, H.264 · декод AV1 (NVENC 7)';
    if (g.arch === 'Turing') return /^GTX 16[35]0\b/.test(g.chip) ? 'HEVC, H.264 (NVENC)' : 'HEVC, H.264 · NVENC 7';
    return 'HEVC, H.264 · NVENC 6';
  }
  if (g.brand === 'Intel') return 'AV1, HEVC, H.264 · Xe Media';
  if (g.arch === 'RDNA 4') return 'AV1, HEVC, H.264 · VCN 5';
  if (g.arch === 'RDNA 3') return 'AV1, HEVC, H.264 · VCN 4';
  if (g.arch === 'RDNA 2') {
    if (/^RX 6[45]00/.test(g.chip)) return 'Нет аппаратного кодирования';
    return 'HEVC, H.264 · декод AV1 (VCN 3)';
  }
  if (g.arch === 'RDNA') return 'HEVC, H.264 · VCN 2';
  return 'HEVC, H.264';
}

function gpuOutputs(g: Gpu): string {
  switch (g.arch) {
    case 'Blackwell': return 'DisplayPort 2.1b, HDMI 2.1b';
    case 'Ada Lovelace': return 'DisplayPort 1.4a, HDMI 2.1a';
    case 'Ampere': return 'DisplayPort 1.4a, HDMI 2.1';
    case 'Turing': return 'DisplayPort 1.4a, HDMI 2.0b';
    case 'Pascal': return 'DisplayPort 1.4, HDMI 2.0b';
    case 'RDNA 4': return 'DisplayPort 2.1a, HDMI 2.1b';
    case 'RDNA 3': return 'DisplayPort 2.1, HDMI 2.1';
    case 'RDNA 2': return 'DisplayPort 1.4a, HDMI 2.1';
    case 'Battlemage': return 'DisplayPort 2.1, HDMI 2.1a';
    case 'Alchemist': return 'DisplayPort 2.0, HDMI 2.1';
    default: return 'DisplayPort 1.4, HDMI 2.0b';
  }
}

function gpuDirectX(g: Gpu): string {
  if (['Blackwell', 'Ada Lovelace', 'Ampere', 'RDNA 4', 'RDNA 3', 'RDNA 2', 'Battlemage', 'Alchemist'].includes(g.arch) || isTuringRtx(g)) {
    return 'DirectX 12 Ultimate';
  }
  return g.arch === 'Polaris' ? 'DirectX 12 (12_0)' : 'DirectX 12 (12_1)';
}

function cpuProcess(c: Cpu): string {
  const arch = architecture(c);
  if (c.brand === 'AMD') {
    if (arch === 'Zen 5') return 'TSMC 4 нм';
    if (arch === 'Zen 4') return /\b8\d{3}/.test(c.shortName) ? 'TSMC 4 нм' : 'TSMC 5 нм';
    if (arch === 'Zen 3' || arch === 'Zen 2') return 'TSMC 7 нм';
    if (arch === 'Zen+') return 'GlobalFoundries 12 нм';
    return 'GlobalFoundries 14 нм';
  }
  if (arch.startsWith('Arrow Lake')) return 'TSMC 3 нм (N3B)';
  if (arch.startsWith('Raptor Lake') || arch === 'Alder Lake') return 'Intel 7 (10 нм)';
  return 'Intel 14 нм';
}

function cpuMaxRam(c: Cpu): string {
  if (c.socket === 'AM5') return architecture(c) === 'Zen 5' ? 'DDR5-5600 (2 канала)' : 'DDR5-5200 (2 канала)';
  if (c.socket === 'AM4') {
    const arch = architecture(c);
    if (arch === 'Zen 3' || arch === 'Zen 2') return 'DDR4-3200 (2 канала)';
    if (arch === 'Zen+') return 'DDR4-2933 (2 канала)';
    return 'DDR4-2666 (2 канала)';
  }
  if (c.socket === 'LGA1851') return 'DDR5-6400 (2 канала)';
  if (c.socket === 'LGA1700') {
    const fastDdr5 = /-(13|14)(600|700|900)/.test(c.id);
    return fastDdr5 ? 'DDR5-5600 / DDR4-3200' : 'DDR5-4800 / DDR4-3200';
  }
  if (c.socket === 'LGA1200') {
    if (c.id.includes('-11')) return 'DDR4-3200 (2 канала)';
    return /i[79]-10/.test(c.id) ? 'DDR4-2933 (2 канала)' : 'DDR4-2666 (2 канала)';
  }
  if (c.socket === 'LGA1151-v2') return /i3-/.test(c.id) ? 'DDR4-2400 (2 канала)' : 'DDR4-2666 (2 канала)';
  return 'DDR4-2400 (2 канала)';
}

function cpuOverclock(c: Cpu): string {
  if (c.brand === 'AMD') {
    if (/X3D/i.test(c.shortName) && /\b[57]\d{3}X3D/i.test(c.shortName)) {
      return 'Только PBO (множитель закрыт)';
    }
    return 'Разблокирован';
  }
  return /\b\d{3,5}K(?:F|S)?\b/i.test(c.shortName) ? 'Разблокирован (на платах Z)' : 'Заблокирован';
}

function cpuSimd(c: Cpu): string {
  const arch = architecture(c);
  if (arch === 'Zen 5') return 'AVX-512 (512-бит), AVX2';
  if (arch === 'Zen 4' || arch === 'Rocket Lake') return 'AVX-512, AVX2';
  return 'AVX2';
}

type Row = { label: string; values: string[]; urls?: string[] };

function makeAdder(rows: Row[]) {
  return function add<T extends Model>(list: T[], label: string, get: (m: T) => string | number) {
    const values = list.map(m => String(get(m)));
    if (values.some(value => value !== '—')) rows.push({ label, values });
  };
}

export function specifications(models: Model[]) {
  const rows: Row[] = [];
  const add = makeAdder(rows);
  add(models, 'Бренд', m => m.brand);
  add(models, 'Год выхода', m => 'year' in m ? m.year : launch(m).year);
  if ('vram' in models[0]) {
    const list = models as Gpu[];
    add(list, 'Архитектура', m => m.arch);
    add(list, 'Видеопамять', m => m.vram + ' ГБ');
    add(list, 'Тип памяти', m => m.vramType);
    add(list, 'Шина памяти', m => m.busWidth + ' бит');
    add(list, 'Пропускная способность', m => m.bandwidthGBs.toLocaleString('ru-RU') + ' ГБ/с');
    add(list, 'Шейдеры', m => m.cores.toLocaleString('ru-RU'));
    add(list, 'Частота Boost', m => m.boostMHz ? m.boostMHz + ' МГц' : '—');
    add(list, 'Интерфейс', m => m.pcie);
    add(list, 'Мощность', m => m.tdp ? m.tdp + ' Вт' : '—');
    add(list, 'Блок питания', m => m.recommendedPsu ? 'от ' + m.recommendedPsu + ' Вт' : '—');
    add(list, 'Разъём питания', m => m.connector ?? '—');
    add(list, 'Длина карты', m => m.lengthMm ? m.lengthMm + ' мм' : '—');
    add(list, 'Запись AV1', m => m.av1Encode ? 'Да' : 'Нет');
  } else {
    const list = models as Cpu[];
    add(list, 'Архитектура', m => architecture(m));
    add(list, 'Сокет', m => m.socket);
    add(list, 'Ядра', m => m.cores);
    add(list, 'Потоки', m => m.threads);
    if (list.some(m => m.brand === 'Intel' && (m.socket === 'LGA1851' || m.cores * 2 !== m.threads && m.socket === 'LGA1700'))) {
      add(list, 'Ядра P + E', m => {
        if (m.brand !== 'Intel' || !['LGA1700', 'LGA1851'].includes(m.socket)) return '—';
        const p = m.socket === 'LGA1851' ? (m.shortName.startsWith('Core Ultra 5') ? 6 : 8) : m.threads - m.cores;
        return p + ' + ' + (m.cores - p);
      });
    }
    add(list, 'Базовая частота', m => formatFps(m.baseGHz) + ' ГГц');
    add(list, 'Макс. частота', m => formatFps(m.boostGHz) + ' ГГц');
    add(list, 'Кэш L3', m => m.l3Mb + ' МБ');
    add(list, 'Память', m => m.ramType);
    add(list, 'Версия PCIe', m => m.pcieVersion);
    add(list, 'TDP / PBP', m => m.tdp + ' Вт');
    add(list, 'Встроенная графика', m => m.igpu ? 'Есть' : 'Нет');
  }
  if (models.some(m => launch(m).usd)) {
    rows.push({ label: 'Цена на старте', values: models.map(m => launch(m).label) });
  }
  return rows;
}

export function advancedSpecifications(models: Model[]) {
  const rows: Row[] = [];
  const add = makeAdder(rows);
  if ('vram' in models[0]) {
    const list = models as Gpu[];
    add(list, 'Техпроцесс', gpuProcess);
    add(list, 'Мощность FP32', gpuTflops);
    add(list, 'Скорость памяти', gpuMemSpeed);
    add(list, 'Апскейлинг', gpuUpscaler);
    add(list, 'Трассировка лучей', gpuRt);
    add(list, 'Тензорные / AI-блоки', gpuAi);
    add(list, 'Видеокодеки', gpuCodecs);
    add(list, 'Видеовыходы', gpuOutputs);
    add(list, 'Поддержка DirectX', gpuDirectX);
  } else {
    const list = models as Cpu[];
    add(list, 'Техпроцесс', cpuProcess);
    add(list, 'Кэш L3 на ядро', m => {
      const perCore = Math.round((m.l3Mb / m.cores) * 10) / 10;
      return (Number.isInteger(perCore) ? String(perCore) : formatFps(perCore)) + ' МБ';
    });
    add(list, 'Лимит мощности (PPT / PL2)', m => 'до ' + estimateCpuPeakWatts(m) + ' Вт');
    add(list, 'Макс. частота ОЗУ', cpuMaxRam);
    add(list, 'Разгон множителем', cpuOverclock);
    add(list, 'Векторные инструкции', cpuSimd);
  }
  return rows;
}

export function advantages(item: Model, models: Model[]) {
  const plus: string[] = [];
  function best<T extends Model>(m: T, list: T[], read: (x: T) => number, text: string) {
    const scores = list.map(read);
    if (read(m) === Math.max(...scores) && read(m) > Math.min(...scores)) plus.push(text);
  }
  if (models.length > 1) {
    if ('vram' in item) {
      const cards = models as Gpu[];
      best(item, cards, x => x.vram, 'Больше видеопамяти');
      best(item, cards, x => x.bandwidthGBs, 'Выше пропускная способность памяти');
      if (cards.every(x => x.tdp)) best(item, cards, x => -x.tdp!, 'Меньше потребление');
      if (item.connector === 'Питание от слота') plus.push('Без кабеля питания');
      best(item, cards, x => Number(x.av1Encode), 'Запись видео в AV1');
    } else {
      const list = models as Cpu[];
      best(item, list, x => x.cores, 'Больше ядер');
      best(item, list, x => x.l3Mb, 'Больше кэша L3');
      if (list.every(c => c.brand === item.brand)) best(item, list, x => x.boostGHz, 'Выше частота Boost');
      best(item, list, x => Number(x.igpu), 'Работает без видеокарты');
    }
    if (models.every(m => launch(m).usd)) best(item, models, m => -launch(m).usd!, 'Ниже цена на старте');
  }
  if (!plus.length) {
    if ('vram' in item) {
      if (item.connector === 'Питание от слота') plus.push('Без кабеля доп. питания');
      if (item.fps.uhd && item.fps.uhd >= 60) plus.push('Подходит для 4K Ultra');
      else if (item.fps.qhd && item.fps.qhd >= 60) plus.push('Запас производительности для 1440p');
      else if ((item.fps.fhd ?? item.previous?.fhd ?? 0) >= 60) plus.push('Комфортный FPS в 1080p');
      if (item.vram >= 16) plus.push(item.vram + ' ГБ памяти для 4K и 3D-сцен');
      else if (item.vram >= 12) plus.push(item.vram + ' ГБ для тяжёлых текстур');
      if (plus.length < 2 && item.av1Encode) plus.push('Аппаратная запись в AV1');
      if (plus.length < 2 && item.tdp && item.tdp <= 135) plus.push('Энергопотребление ' + item.tdp + ' Вт');
      if (plus.length < 2 && item.pcieLanes === 16) plus.push('Полные 16 линий PCIe');
      if (plus.length < 2 && item.busWidth >= 256) plus.push('Широкая шина ' + item.busWidth + ' бит');
      if (!plus.length) plus.push(item.vram + ' ГБ ' + item.vramType + ' · шина ' + item.busWidth + ' бит');
    } else {
      if (item.l3Mb >= 96) plus.push(item.l3Mb + ' МБ кэша L3 для высокого FPS');
      else if ((item.game2026 ?? 0) >= 75) plus.push('Высокий FPS в современных играх');
      if (item.cores >= 12) plus.push(item.cores + ' ядер и ' + item.threads + ' потоков для работы');
      else if (item.cores >= 8 && (item.gbMulti ?? 0) >= 14000) plus.push('8 ядер с запасом под игры и стрим');
      if (plus.length < 2 && item.tdp <= 65) plus.push('Теплопакет ' + item.tdp + ' Вт — без дорогого охлаждения');
      if (plus.length < 2 && item.ramType.includes('DDR4') && item.ramType.includes('DDR5')) plus.push('Совместим с платами DDR4 и DDR5');
      else if (plus.length < 2 && item.ramType === 'DDR4') plus.push('Доступная память DDR4');
      else if (plus.length < 2 && item.pcieVersion === '5.0') plus.push('Поддержка PCIe 5.0 и DDR5');
      if (plus.length < 2 && item.igpu) plus.push('Встроенное видеоядро');
      if (!plus.length) plus.push(item.cores + ' ядер / ' + item.threads + ' потоков · ' + item.socket);
    }
  }
  return plus.slice(0, 2);
}

function measure(value: string) {
  return value.replace(/(\d) (ГБ|МБ|ГГц|МГц|Вт|мм|бит|нм)/g, '$1\u00a0$2');
}

function esc(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function link(url: string, label: string) {
  return '<a href="' + esc(url) + '">' + esc(label) + '</a>';
}

type RowOptions = {
  spec?: boolean;
  titleUrl?: string;
  rich?: boolean;
  scores?: (number | null | undefined)[];
  showDelta?: boolean;
  lowerBetter?: boolean;
};

export function matrix(models: Model[], res: Resolution = 'fhd', showAll = false) {
  if (!models.length) return '';
  const cards = 'vram' in models[0];
  const kind = cards ? 'gpu' : 'cpu';
  const single = models.length === 1;
  const span = models.length + 1;

  function row({ label, values, urls }: Row, options: RowOptions = {}) {
    const common = options.spec && new Set(values).size === 1;
    const valid = !single && options.scores
      ? options.scores.filter((n): n is number => n != null && Number.isFinite(n) && n > 0)
      : [];
    const hasDiff = valid.length >= 2 && Math.max(...valid) > Math.min(...valid);
    const lower = Boolean(options.lowerBetter);
    const top = hasDiff ? (lower ? Math.min(...valid) : Math.max(...valid)) : null;
    const base = hasDiff && options.showDelta
      ? (models.length === 2 ? (lower ? Math.max(...valid) : Math.min(...valid)) : (options.scores![0] ?? null))
      : null;

    return '<tr' + (common ? ' class="equal"' : '') + '><th scope="row">' +
      (options.titleUrl ? link(options.titleUrl, label) : esc(label)) + '</th>' +
      values.map((value, i) => {
        const num = options.scores?.[i] ?? null;
        const isBest = top != null && num === top;
        let deltaHtml = '';
        if (options.showDelta && base != null && base > 0 && num != null && num > 0) {
          if (models.length === 2 && isBest) {
            const pct = lower
              ? Math.round((base / num - 1) * 100)
              : Math.round((num / base - 1) * 100);
            if (pct >= 1) deltaHtml = ' <small class="delta gain">+' + pct + '\u00a0%</small>';
          } else if (models.length > 2 && i > 0) {
            const pct = lower
              ? Math.round((base / num - 1) * 100)
              : Math.round((num / base - 1) * 100);
            if (pct !== 0) {
              deltaHtml = ' <small class="delta ' + (pct > 0 ? 'gain' : 'loss') + '">' + (pct > 0 ? '+' : '') + pct + '\u00a0%</small>';
            }
          }
        }
        const content = options.rich
          ? value
          : (urls && value !== '—' ? link(urls[i], value) : esc(measure(value))) + deltaHtml;
        return '<td data-col="' + i + '"' + (isBest ? ' class="best"' : '') + '>' + content + '</td>';
      }).join('') + '</tr>';
  }

  function wide(content: string, style = 'note') {
    return '<tr><td class="' + style + '" colspan="' + span + '">' + content + '</td></tr>';
  }
  function section(title: string, extra = '') {
    return wide('<div><h2>' + title + '</h2>' + extra + '</div>', 'matrix-title');
  }

  const output = [specifications(models).map(r => row(r, { spec: true })).join('')];
  if (models.some(m => m.id === 'rx-9070-gre-12gb')) {
    output.push(wide('RX 9070 GRE вышла в Китае в 2025 году. Цена указана для мирового запуска в 2026 году.'));
  }
  if (models.some(m => m.id === 'rx-7900-gre-16gb')) {
    output.push(wide('RX 7900 GRE вышла в 2023 году для Китая и готовых сборок. Цена указана для мирового запуска в 2024 году.'));
  }
  const advRows = advancedSpecifications(models);
  if (advRows.length) {
    output.push(section('Технические детали', '<span class="matrix-meta">Для опытных</span>'));
    output.push(advRows.map(r => row(r, { spec: true })).join(''));
  }
  output.push(row({ label: 'Плюсы', values: models.map(m => '<ul>' + advantages(m, models).map(s => '<li>' + esc(measure(s)) + '</li>').join('') + '</ul>') }, { rich: true }));

  if (cards) {
    const list = models as Gpu[];
    const suite = commonSuite(list);
    const sets = suite ? [suite] : [2026, 2024].filter(y => list.some(m => m.suite === y));
    if (sets.length > 1) output.push(wide('Тесты разных лет проведены на разных стендах. Сравнивайте FPS внутри одной серии.'));
    for (const year of sets) {
      const current = year === 2026;
      const scores = list.map(m => current ? (m.suite === 2026 ? m.fps : null) : m.previous);
      output.push(section('Средний FPS', '<span class="matrix-meta">Стенд ' + year + '</span>'));
      for (const key of resKeys) {
        const nums = scores.map(s => s?.[key] ?? null);
        const values = nums.map(n => formatFps(n));
        if (values.some(v => v !== '—')) output.push(row({ label: resolutions[key] + ' Ultra', values }, { scores: nums, showDelta: true }));
      }
      if (!current && list.some(m => m.previous?.medium)) {
        const nums = list.map(m => m.previous?.medium ?? null);
        output.push(row({ label: '1080p Medium', values: nums.map(n => formatFps(n)) }, { scores: nums, showDelta: true }));
      }
      const effKey: Resolution = current && scores.some(s => s?.qhd) && scores.every(s => !s || s.qhd) ? 'qhd' : 'fhd';
      const effNums = list.map((m, idx) => {
        const f = scores[idx]?.[effKey];
        return f && m.tdp ? Math.round((f / m.tdp) * 1000) / 10 : null;
      });
      if (effNums.some(n => n != null)) {
        output.push(row(
          { label: 'Энергоэффективность (' + resolutions[effKey] + ')', values: effNums.map(n => n != null ? formatFps(n) + '\u00a0FPS / 100\u00a0Вт' : '—') },
          { scores: effNums, showDelta: true },
        ));
      }
    }

    const records = games.map(g => ({ g, results: list.map(m => g.results.find(r => r.gpuId === m.id)) }));
    const directCompleteByRes = (key: Resolution) =>
      records.filter(r => r.results.every(t => t?.[key] != null && t[key]! > 0));
    const complete = directCompleteByRes(res).sort((a, b) => b.g.year - a.g.year || a.g.name.localeCompare(b.g.name));

    const tabs = resKeys.map(key =>
      '<button class="seg-btn' + (key === res ? ' active' : '') + '" data-res="' + key + '" aria-pressed="' + (key === res) + '">' + resolutions[key] + '</button>'
    ).join('');

    const gameRows: { g: typeof games[number]; cells: ({ fps: number; exact: boolean } | null)[] }[] = [];
    let usesEstimates = false;

    if (complete.length) {
      for (const { g, results } of complete) {
        gameRows.push({
          g,
          cells: results.map(r => r?.[res] != null ? { fps: r[res]!, exact: true } : null),
        });
      }
    } else {
      // Нет прямых общих замеров в выбранном разрешении: показываем актуальные игры с прямыми замерами + калиброванным расчётом (~).
      const candidates = records
        .map(({ g, results }) => {
          const cells = list.map(m => compareGpuGameFps(m, g, res));
          if (cells.some(c => c == null)) return null;
          const directInRes = results.filter(r => r?.[res] != null && r[res]! > 0).length;
          const directOtherResAll = resKeys.some(k => k !== res && results.every(r => r?.[k] != null && r[k]! > 0)) ? 1 : 0;
          const directAny = results.filter(Boolean).length;
          return { g, cells, directInRes, directOtherResAll, directAny };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((a, b) =>
          b.directOtherResAll - a.directOtherResAll
          || b.g.year - a.g.year
          || b.directInRes - a.directInRes
          || b.directAny - a.directAny
          || a.g.name.localeCompare(b.g.name)
        );
      for (const item of candidates) {
        if (item.cells.some(c => c && !c.exact)) usesEstimates = true;
        gameRows.push({ g: item.g, cells: item.cells });
      }
    }

    if (gameRows.length) {
      output.push(section('FPS в играх', '<div class="seg-group" role="group" aria-label="Разрешение игр">' + tabs + '</div>'));
      if (usesEstimates) {
        const altDirect = resKeys.filter(k => k !== res && directCompleteByRes(k).length > 0);
        if (altDirect.length) {
          const btns = altDirect
            .map(k => '<button type="button" class="note-res-btn" data-res="' + k + '">' + resolutions[k] + '</button>')
            .join(' и ');
          output.push(wide(
            (single
              ? 'Прямых замеров этой карты в ' + resolutions[res] + ' нет — значения со знаком «~» рассчитаны по стенду. Прямые тесты есть в '
              : 'Общих прямых замеров в ' + resolutions[res] + ' для выбранных карт нет — значения со знаком «~» рассчитаны по стенду. Прямые тесты есть в ')
            + btns + '.'
          ));
        } else {
          output.push(wide('Прямых замеров по отдельным играм для части моделей нет — значения со знаком «~» рассчитаны по ближайшим тестам стенда.'));
        }
      }
      for (const { g, cells } of gameRows.slice(0, showAll ? undefined : 6)) {
        const nums = cells.map(c => c?.fps ?? null);
        const values = cells.map(c => c ? (c.exact ? formatFps(c.fps) : '~' + formatFps(c.fps)) : '—');
        output.push(row({ label: g.name, values }, { titleUrl: '/games/' + g.id + '/?res=' + res, scores: nums, showDelta: true }));
      }
      if (!showAll && gameRows.length > 6) {
        const rem = gameRows.length - 6;
        const mod100 = rem % 100;
        const mod10 = rem % 10;
        const word = (mod100 >= 11 && mod100 <= 14) ? 'игр' : mod10 === 1 ? 'игру' : (mod10 >= 2 && mod10 <= 4) ? 'игры' : 'игр';
        output.push(wide('<button type="button" class="more-games" data-more>Показать ещё ' + rem + ' ' + word + ' ↓</button>', 'more-row'));
      }
    } else if (!sets.length) {
      output.push(wide('Проверенных игровых замеров для этих моделей пока нет.'));
    }

    const proRows: string[] = [];
    if (list.some(m => m.blenderScore != null)) {
      const nums = list.map(m => m.blenderScore);
      proRows.push(row({ label: 'Blender Cycles (3D-рендеринг)', values: nums.map(n => n != null ? formatInt(n) + '\u00a0б.' : '—') }, { scores: nums, showDelta: true }));
    }
    if (list.some(m => m.pro?.davinciStudio != null)) {
      const nums = list.map(m => m.pro?.davinciStudio ?? null);
      proRows.push(row({ label: 'DaVinci Resolve Studio (монтаж)', values: nums.map(n => n != null ? formatFps(n) + '\u00a0б.' : '—') }, { scores: nums, showDelta: true }));
    }
    if (list.some(m => m.pro?.davinciEncode != null)) {
      const nums = list.map(m => m.pro?.davinciEncode ?? null);
      proRows.push(row({ label: 'DaVinci Resolve — кодирование видео', values: nums.map(n => n != null ? formatFps(n) + '\u00a0б.' : '—') }, { scores: nums, showDelta: true }));
    }
    if (list.some(m => m.pro?.davinciAi != null)) {
      const nums = list.map(m => m.pro?.davinciAi ?? null);
      proRows.push(row({ label: 'DaVinci Resolve — AI-эффекты', values: nums.map(n => n != null ? formatFps(n) + '\u00a0б.' : '—') }, { scores: nums, showDelta: true }));
    }
    if (list.some(m => m.pro?.topazVideo != null)) {
      const nums = list.map(m => m.pro?.topazVideo ?? null);
      proRows.push(row({ label: 'Topaz Video AI (апскейл видео)', values: nums.map(n => n != null ? formatFps(n) + '\u00a0FPS' : '—') }, { scores: nums, showDelta: true }));
    }
    if (list.some(m => m.pro?.sd15 != null)) {
      const nums = list.map(m => m.pro?.sd15 ?? null);
      proRows.push(row({ label: 'Stable Diffusion 1.5 (ИИ-генерация)', values: nums.map(n => n != null ? formatFps(n) + '\u00a0с' : '—') }, { scores: nums, showDelta: true, lowerBetter: true }));
    }
    if (list.some(m => m.pro?.sdxl != null)) {
      const nums = list.map(m => m.pro?.sdxl ?? null);
      proRows.push(row({ label: 'Stable Diffusion XL (ИИ-генерация)', values: nums.map(n => n != null ? formatFps(n) + '\u00a0с' : '—') }, { scores: nums, showDelta: true, lowerBetter: true }));
    }
    if (list.some(m => m.pro?.on1Resize != null)) {
      const nums = list.map(m => m.pro?.on1Resize ?? null);
      proRows.push(row({ label: 'ON1 Resize AI (обработка фото)', values: nums.map(n => n != null ? formatFps(n) + '\u00a0с' : '—') }, { scores: nums, showDelta: true, lowerBetter: true }));
    }
    if (proRows.length) {
      const hasTimed = list.some(m => m.pro?.sd15 != null || m.pro?.sdxl != null || m.pro?.on1Resize != null);
      output.push(section('Программы и рабочие задачи', hasTimed ? '<span class="matrix-meta">В секундах меньше — быстрее</span>' : ''));
      output.push(...proRows);
    }
  } else {
    const list = models as Cpu[];
    if (list.some(m => m.gbMulti || m.gbSingle)) {
      output.push(section('Производительность', '<span class="matrix-meta">Синтетический тест</span>'));
      const singleScores = list.map(m => m.gbSingle);
      const multiScores = list.map(m => m.gbMulti);
      output.push(row({ label: 'Одно ядро', values: singleScores.map(n => formatInt(n)) }, { scores: singleScores, showDelta: true }));
      output.push(row({ label: 'Все ядра', values: multiScores.map(n => formatInt(n)) }, { scores: multiScores, showDelta: true }));
    }
    const hasGame = list.some(m => m.game2026);
    const hasWork = list.some(m => m.multi2026);
    if (hasGame || hasWork) {
      output.push(section(hasGame && hasWork ? 'Игры и рабочие задачи' : hasGame ? 'Игровые тесты' : 'Рабочие задачи', '<span class="matrix-meta">Стенд 2026</span>'));
      if (hasGame) {
        const nums = list.map(m => m.game2026);
        output.push(row({ label: 'Игры, 1080p', values: nums.map(n => n ? formatFps(n) + ' %' : '—') }, { scores: nums }));
      }
      if (hasWork) {
        const nums = list.map(m => m.multi2026);
        output.push(row({ label: 'Многопоточные задачи', values: nums.map(n => n ? formatFps(n) + ' %' : '—') }, { scores: nums }));
      }
      const noteParts = [
        hasGame && hasWork
          ? 'За 100 % приняты Ryzen 7 9850X3D в играх и Ryzen 9 9950X3D2 в рабочих задачах.'
          : hasGame ? 'За 100 % принят Ryzen 7 9850X3D.' : 'За 100 % принят Ryzen 9 9950X3D2.',
      ];
      if (hasWork && list.some(m => m.id === 'core-i3-14100f' && m.multi2026)) {
        noteParts.push('Для Core i3-14100F многопоточный замер проведён с DDR4-3200.');
      }
      if (list.some(m => (hasGame && !m.game2026) || (hasWork && !m.multi2026))) {
        noteParts.push('Прочерк — модель отсутствует в тесте.');
      }
      output.push(wide(noteParts.join(' ')));
    }
  }
  if (!single) output.push(row({ label: 'О модели', values: models.map(m => m.shortName), urls: models.map(m => '/' + kind + '/' + m.slug + '/') }));
  return output.join('');
}
