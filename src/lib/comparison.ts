import {
  gpus, cpus, games, formatFps, formatRub, pricePerFps,
  popularGpuPairs, popularCpuPairs, type Gpu, type Cpu,
} from './hardware';

export const resolutions = { fhd: '1080p', qhd: '1440p', uhd: '4K' };
export type Resolution = keyof typeof resolutions;
export type Kind = 'gpu' | 'cpu';

export function choosePair(kind: Kind, left?: string | null, right?: string | null) {
  const models = kind === 'gpu' ? gpus : cpus;
  const [first, second] = (kind === 'gpu' ? popularGpuPairs : popularCpuPairs)[0];
  const a = models.find(m => m.slug === left) ?? models.find(m => m.id === first)!;
  const b = models.find(m => m.slug === right && m.id !== a.id)
    ?? models.find(m => m.id === second && m.id !== a.id)
    ?? models.find(m => m.id !== a.id)!;
  return { a, b };
}

type Row = { label: string; left: string; right: string; href?: string };
type Model = Gpu | Cpu;

function priceDifference(a: Model, b: Model) {
  if (!a.dns.price || !b.dns.price) return 'Для сравнения цен нужны данные об обеих моделях.';
  const gap = b.dns.price - a.dns.price;
  if (!gap) return 'Цены одинаковые.';
  const cheaper = gap > 0 ? a : b;
  return cheaper.shortName + ' дешевле на ' + formatRub(Math.abs(gap)) + '.';
}

function gpuSummary(a: Gpu, b: Gpu, res: Resolution) {
  const [faster, slower] = a.fps[res] > b.fps[res] ? [a, b] : [b, a];
  const gain = faster.fps[res] - slower.fps[res];
  const percent = formatFps(gain / slower.fps[res] * 100);
  const speed = gain > 0
    ? faster.shortName + ' быстрее на ' + formatFps(gain) + ' FPS (' + percent + ' %) в ' + resolutions[res] + '.'
    : 'В ' + resolutions[res] + ' средняя частота кадров одинаковая.';
  const cost = faster.dns.price && slower.dns.price ? faster.dns.price - slower.dns.price : null;
  const extra = cost && cost > 0 && gain > 0 ? ' Доплата за 1 FPS — ' + formatRub(cost / gain) + '.' : '';
  return speed + ' ' + priceDifference(a, b) + extra;
}

function processorSummary(a: Cpu, b: Cpu) {
  const gap = a.gamingIndex - b.gamingIndex;
  const speed = gap
    ? 'В играх лидирует ' + (gap > 0 ? a : b).shortName + ' (' + Math.max(a.gamingIndex,b.gamingIndex) + ' против ' + Math.min(a.gamingIndex,b.gamingIndex) + ' баллов).'
    : 'У процессоров одинаковый игровой индекс.';
  return speed + ' ' + priceDifference(a,b);
}

function gpuDetails(a: Gpu, b: Gpu, res: Resolution) {
  const rows: Row[] = [];
  function add(label: string, value: (card: Gpu) => string) {
    rows.push({label, left: value(a), right: value(b)});
  }

  for (const key of Object.keys(resolutions) as Resolution[]) {
    add(resolutions[key] + ' Ultra', g => formatFps(g.fps[key]) + ' FPS');
  }
  add('Цена за FPS в ' + resolutions[res], g => formatRub(pricePerFps(g, res)));
  add('Видеопамять', g => g.vram + ' ГБ ' + g.vramType);
  add('Блок питания', g => 'от ' + g.recommendedPsu + ' Вт');
  add('Разъём', g => g.connector);
  add('Мощность', g => g.tdp + ' Вт');
  add('Интерфейс', g => g.pcie);
  add('Шина памяти', g => g.busWidth + ' бит');
  add('Апскейл', g => g.upscaler);
  add('Трассировка лучей', g => g.rtTier);
  add('Blender Cycles', g => g.blenderScore ? g.blenderScore + ' балл.' : '—');

  const tests: Row[] = [];
  for (const game of games) {
    const left = game.results.find(r => r.gpuId === a.id);
    const right = game.results.find(r => r.gpuId === b.id);
    if (!left || !right) continue;
    tests.push({
      label: game.name,
      left: formatFps(left[res]) + ' FPS',
      right: formatFps(right[res]) + ' FPS',
      href: '/games/?game=' + game.id + '&res=' + res,
    });
  }
  const notes: string[] = [];
  if (a.vram !== b.vram && Math.min(a.vram, b.vram) <= 8) {
    notes.push('На карте с меньшим объёмом видеопамяти может потребоваться снизить качество текстур.');
  }
  if (a.pcieLanes === 8 || b.pcieLanes === 8) {
    notes.push('На плате PCIe 3.0 карта с восемью линиями может терять кадры при нехватке видеопамяти.');
  }
  if (a.recommendedPsu !== b.recommendedPsu || a.connector !== b.connector) {
    notes.push('Перед заменой сверьте мощность и разъёмы блока питания.');
  }
  return {
    summary: gpuSummary(a, b, res), rows, tests, notes,
    caption: 'Средний FPS на Ultra без масштабирования. Условия отдельных игр могут отличаться.',
    action: 'Проверить замену на ' + b.shortName,
    href: '/calculator/?old=' + a.slug + '&gpu=' + b.slug + '&res=' + res,
  };
}

function cpuDetails(a: Cpu, b: Cpu) {
  const rows: Row[] = [];
  function add(label: string, value: (cpu: Cpu) => string) {
    rows.push({label, left: value(a), right: value(b)});
  }
  add('Игровой индекс', c => c.gamingIndex + ' балл.');
  add('Несколько потоков', c => c.multiIndex + ' балл.');
  add('Сокет', c => c.socket);
  add('Память', c => c.ramType);
  add('Ядра / потоки', c => c.cores + ' / ' + c.threads);
  add('Кэш L3', c => c.l3Mb + ' МБ');
  add('Версия PCIe', c => c.pcieVersion);
  add('TDP', c => c.tdp + ' Вт');
  add('Графика в CPU', c => c.igpu ? 'Есть' : 'Нет');

  const notes = a.socket === b.socket
    ? ['Сокет совпадает. Проверьте поддержку процессора в BIOS вашей платы.']
    : ['Для перехода с ' + a.socket + ' на ' + b.socket + ' нужна другая материнская плата. Проверьте совместимость памяти.'];
  return {
    summary: processorSummary(a, b), rows, tests: [] as Row[], notes,
    caption: 'Для игрового индекса за 100 баллов взят Ryzen 7 9800X3D.',
    action: 'Подобрать видеокарту для ' + b.shortName,
    href: '/calculator/?cpu=' + b.slug,
  };
}

export function compare(kind: Kind, left: string, right: string, res: Resolution) {
  const { a, b } = choosePair(kind, left, right);
  const details = 'fps' in a && 'fps' in b
    ? gpuDetails(a, b, res)
    : 'socket' in a && 'socket' in b ? cpuDetails(a, b) : null;
  if (!details) throw new Error('Для сравнения нужны два устройства одного типа.');
  details.rows.unshift({label:'Цена', left:formatRub(a.dns.price), right:formatRub(b.dns.price)});
  return { a, b, ...details };
}
