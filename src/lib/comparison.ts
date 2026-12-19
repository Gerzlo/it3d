import {
  catalog, launch, commonSuite, type Model, type Gpu, type Cpu,
} from './hardware';
import { games } from './games';
import {
  keys, resolutions, resKeys, formatFps, formatInt,
  cpuTests, geekbench, gpuTests, gpuArchive, staticPairSlug,
  type Kind, type Resolution,
} from './utils';

export { keys, type Kind, type Resolution };

const defaults = { gpu: ['rtx-5060-8gb', 'rx-9060-xt-8gb'], cpu: ['ryzen-7-9800x3d', 'ryzen-7-9850x3d'] };

export function selection(kind: Kind, ids: (string | null | undefined)[] = []) {
  const available = catalog(kind);
  const selected: Model[] = [];
  for (const id of ids.slice(0, 5)) {
    const item = available.find(m => m.slug === id);
    if (item && !selected.includes(item)) selected.push(item);
  }
  for (const id of defaults[kind]) {
    const item = available.find(m => m.id === id)!;
    if (selected.length < 2 && !selected.includes(item)) selected.push(item);
  }
  return selected;
}

export function comparisonUrl(kind: Kind, models: Model[], res?: Resolution, queryOnly = false) {
  if (!queryOnly && models.length === 2 && !res) {
    const pair = staticPairSlug(kind, models[0].id, models[1].id);
    if (pair) return '/compare/' + pair + '/';
  }
  const params = new URLSearchParams({ type: kind });
  models.slice(0, 5).forEach((m, i) => params.set(keys[i], m.slug));
  if (kind === 'gpu' && res) params.set('res', res);
  return '/?' + params;
}

function architecture(c: Cpu) {
  if (c.brand === 'AMD') {
    const family = c.shortName.split(' ')[2][0];
    return 'Zen ' + ({ '3': 2, '5': 3, '7': 4, '8': 4, '9': 5 } as Record<string, number>)[family];
  }
  if (c.socket === 'LGA1851') return c.id.endsWith('plus') ? 'Arrow Lake Refresh' : 'Arrow Lake';
  if (c.socket === 'LGA1200') return c.id.includes('-11') ? 'Rocket Lake' : 'Comet Lake';
  if (c.socket === 'LGA1151-v2') return 'Coffee Lake';
  return c.id.includes('-12') ? 'Alder Lake' : c.id.includes('-14') ? 'Raptor Lake Refresh' : 'Raptor Lake';
}

type Row = { label: string; values: string[]; urls?: string[]; source?: boolean };
export function specifications(models: Model[]) {
  const rows: Row[] = [];
  function add<T extends Model>(list: T[], label: string, get: (m: T) => string | number) {
    const values = list.map(m => String(get(m)));
    if (values.some(value => value !== '—')) rows.push({ label, values });
  }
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
    rows.push({ label: 'Цена на старте', values: models.map(m => launch(m).label), urls: models.map(m => launch(m).url), source: true });
  }
  return rows;
}

// Сравниваем параметры внутри выбранной группы; для одиночной карточки (или при полном равенстве) даём реальные сильные стороны модели.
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
  return value.replace(/(\d) (ГБ|МБ|ГГц|Вт|мм|бит)/g, '$1\u00a0$2');
}

function esc(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function link(url: string, label: string, external = false) {
  return '<a href="' + esc(url) + '"' + (external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(label) + '</a>';
}

type RowOptions = {
  spec?: boolean;
  titleUrl?: string;
  rich?: boolean;
  scores?: (number | null | undefined)[];
  showDelta?: boolean;
};

// Одна разметка для статических страниц пар, карточек и интерактивного сравнения.
export function matrix(models: Model[], res: Resolution = 'fhd', showAll = false) {
  const cards = models[0] && 'vram' in models[0];
  const kind = cards ? 'gpu' : 'cpu';
  const single = models.length === 1;
  const span = models.length + 1;

  function row({ label, values, urls, source }: Row, options: RowOptions = {}) {
    const common = options.spec && new Set(values).size === 1;
    const valid = !single && options.scores
      ? options.scores.filter((n): n is number => n != null && Number.isFinite(n) && n > 0)
      : [];
    const hasDiff = valid.length >= 2 && Math.max(...valid) > Math.min(...valid);
    const top = hasDiff ? Math.max(...valid) : null;
    const base = hasDiff && options.showDelta
      ? (models.length === 2 ? Math.min(...valid) : (options.scores![0] ?? null))
      : null;

    return '<tr' + (common ? ' class="equal"' : '') + '><th scope="row">' +
      (options.titleUrl ? link(options.titleUrl, label) : esc(label)) + '</th>' +
      values.map((value, i) => {
        const num = options.scores?.[i] ?? null;
        const isBest = top != null && num === top;
        let deltaHtml = '';
        if (options.showDelta && base != null && base > 0 && num != null && num > 0) {
          if (models.length === 2 && isBest) {
            const pct = Math.round((num / base - 1) * 100);
            if (pct >= 1) deltaHtml = ' <small class="delta gain">+' + pct + '\u00a0%</small>';
          } else if (models.length > 2 && i > 0) {
            const pct = Math.round((num / base - 1) * 100);
            if (pct !== 0) {
              deltaHtml = ' <small class="delta ' + (pct > 0 ? 'gain' : 'loss') + '">' + (pct > 0 ? '+' : '') + pct + '\u00a0%</small>';
            }
          }
        }
        const content = options.rich
          ? value
          : (urls && value !== '—' ? link(urls[i], value, source) : esc(measure(value))) + deltaHtml;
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
  output.push(row({ label: 'Плюсы', values: models.map(m => '<ul>' + advantages(m, models).map(s => '<li>' + esc(measure(s)) + '</li>').join('') + '</ul>') }, { rich: true }));

  if (cards) {
    const list = models as Gpu[];
    const suite = commonSuite(list);
    const sets = suite ? [suite] : [2026, 2024].filter(y => list.some(m => m.suite === y));
    if (sets.length > 1) output.push(wide('Тесты разных лет проведены на разных стендах. Сравнивайте FPS внутри одной серии.'));
    for (const year of sets) {
      const current = year === 2026;
      const scores = list.map(m => current ? (m.suite === 2026 ? m.fps : null) : m.previous);
      output.push(section('Средний FPS', link(current ? gpuTests : gpuArchive, 'Tom’s Hardware · ' + year + ' ↗', true)));
      for (const key of resKeys) {
        const nums = scores.map(s => s?.[key] ?? null);
        const values = nums.map(n => formatFps(n));
        if (values.some(v => v !== '—')) output.push(row({ label: resolutions[key] + ' Ultra', values }, { scores: nums, showDelta: true }));
      }
      if (!current && list.some(m => m.previous?.medium)) {
        const nums = list.map(m => m.previous?.medium ?? null);
        output.push(row({ label: '1080p Medium', values: nums.map(n => formatFps(n)) }, { scores: nums, showDelta: true }));
      }
    }
    const records = games.map(g => ({ g, results: list.map(m => g.results.find(r => r.gpuId === m.id)) }));
    const tabs = resKeys.map(key => {
      const enabled = records.some(r => r.results.some(test => test?.[key]));
      return '<button class="seg-btn' + (key === res ? ' active' : '') + '" data-res="' + key + '" aria-pressed="' + (key === res) + '"' + (enabled ? '' : ' disabled') + '>' + resolutions[key] + '</button>';
    }).join('');
    const available = records.map(r => ({ ...r, count: r.results.filter(t => t?.[res]).length }))
      .filter(r => r.count).sort((a, b) => b.count - a.count || b.g.year - a.g.year);
    if (records.some(r => r.results.some(Boolean))) {
      output.push(section('FPS в играх', '<div class="seg-group" role="group" aria-label="Разрешение игр">' + tabs + '</div>'));
      const complete = available.filter(r => r.count === models.length);
      const subset = complete.length ? complete : available;
      if (!complete.length) output.push(wide(available.length ? 'Общих замеров нет. Прочерк означает, что карту не тестировали.' : 'Для этого разрешения нет замеров.'));
      for (const { g, results } of subset.slice(0, showAll ? undefined : 6)) {
        const nums = results.map(r => r?.[res] ?? null);
        output.push(row({ label: g.name, values: nums.map(n => formatFps(n)) }, { titleUrl: '/games/' + g.id + '/?res=' + res, scores: nums, showDelta: true }));
      }
      if (!showAll && subset.length > 6) output.push(wide('<button type="button" class="more-games" data-more>Ещё ' + (subset.length - 6) + ' ↓</button>'));
    } else if (!sets.length) {
      output.push(wide('Проверенных игровых замеров для этих моделей пока нет.'));
    }
    if (list.some(m => m.blenderScore)) {
      const nums = list.map(m => m.blenderScore);
      output.push(section('Рендеринг'), row({ label: 'Blender Cycles, баллы', values: nums.map(n => formatInt(n)) }, { scores: nums, showDelta: true }));
    }
    if (single) output.push(row({ label: 'Спецификации', values: list.map(m => m.shortName), urls: list.map(m => m.source), source: true }));
  } else {
    const list = models as Cpu[];
    if (list.some(m => m.gbMulti || m.gbSingle)) {
      output.push(section('Производительность', link(geekbench, 'Geekbench 7 ↗', true)));
      const singleScores = list.map(m => m.gbSingle);
      const multiScores = list.map(m => m.gbMulti);
      output.push(row({ label: 'Одно ядро', values: singleScores.map(n => formatInt(n)) }, { scores: singleScores, showDelta: true }));
      output.push(row({ label: 'Все ядра', values: multiScores.map(n => formatInt(n)) }, { scores: multiScores, showDelta: true }));
    }
    const hasGame = list.some(m => m.game2026);
    const hasWork = list.some(m => m.multi2026);
    if (hasGame || hasWork) {
      output.push(section(hasGame && hasWork ? 'Игры и рабочие задачи' : hasGame ? 'Игровые тесты' : 'Рабочие задачи', link(cpuTests, 'Tom’s Hardware · 2026 ↗', true)));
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
