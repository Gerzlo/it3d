import {
  catalog, games, launch, resolutions, formatFps, cpuTests, popularGpuPairs,
  type Model, type Kind, type Resolution, type Gpu, type Cpu,
} from './hardware';
export type { Kind, Resolution } from './hardware';

export const keys = ['a','b','c','d','e'];
const defaults = { gpu: popularGpuPairs[0], cpu: ['ryzen-7-9800x3d', 'ryzen-7-9850x3d'] };

export function selection(kind: Kind, ids: (string | null | undefined)[] = []) {
  const available = catalog(kind);
  const selected: Model[] = [];
  for (const id of ids.slice(0,5)) {
    const item = available.find(m => m.slug === id);
    if (item && !selected.includes(item)) selected.push(item);
  }
  for (const id of defaults[kind]) {
    const item = available.find(m => m.id === id)!;
    if (selected.length < 2 && !selected.includes(item)) selected.push(item);
  }
  return selected;
}

export function comparisonUrl(kind: Kind, models: Model[], res?: Resolution) {
  const params = new URLSearchParams({type:kind});
  models.slice(0,5).forEach((m,i) => params.set(keys[i], m.slug));
  if (kind === 'gpu' && res) params.set('res',res);
  return '/compare/?' + params;
}

function architecture(c: Cpu) {
  if (c.brand === 'AMD') {
    const family = c.shortName.split(' ')[2][0];
    return 'Zen ' + ({'3':2, '5':3, '7':4, '9':5} as Record<string, number>)[family];
  }
  if (c.socket === 'LGA1851') return c.id.endsWith('plus') ? 'Arrow Lake Refresh' : 'Arrow Lake';
  if (c.socket === 'LGA1200') return 'Comet Lake';
  if (c.socket === 'LGA1151-v2') return 'Coffee Lake';
  return c.id.includes('-12') ? 'Alder Lake' : c.id.includes('-14') ? 'Raptor Lake Refresh' : 'Raptor Lake';
}

type Row = { label:string; values:string[]; urls?:string[]; source?:boolean };
export function specifications(models: Model[]) {
  const rows: Row[] = [];
  function add<T extends Model>(list:T[], label:string, get:(m:T)=>string|number) {
    rows.push({label, values:list.map(m=>String(get(m)))});
  }
  add(models, 'Бренд', m=>m.brand);
  add(models, 'Год выхода', m=>'year' in m ? m.year : launch(m).year);
  if ('vram' in models[0]) {
    const list = models as Gpu[];
    add(list,'Архитектура', m=>m.arch);
    add(list,'Видеопамять', m=>m.vram + ' ГБ');
    add(list,'Тип памяти', m=>m.vramType);
    add(list,'Шина памяти', m=>m.busWidth + ' бит');
    add(list,'Интерфейс', m=>m.pcie);
    add(list,'Мощность', m=>m.tdp + ' Вт');
    add(list,'Блок питания', m=>'от ' + m.recommendedPsu + ' Вт');
    add(list,'Питание карты', m=>m.connector.replace(' (от слота PCIe)',''));
    add(list,'Длина карты', m=>'≈ ' + m.lengthMm + ' мм');
    add(list,'Апскейл', m=>m.upscaler);
    add(list,'Запись AV1', m=>m.av1Encode ? 'Да' : 'Нет');
  } else {
    const list = models as Cpu[];
    add(list,'Архитектура', m=>architecture(m));
    add(list,'Сокет', m=>m.socket);
    add(list,'Ядра', m=>m.cores);
    add(list,'Потоки', m=>m.threads);
    add(list,'Базовая частота', m=>formatFps(m.baseGHz) + ' ГГц');
    add(list,'Макс. частота', m=>formatFps(m.boostGHz) + ' ГГц');
    add(list,'Кэш L3', m=>m.l3Mb + ' МБ');
    add(list,'Память', m=>m.ramType);
    add(list,'Версия PCIe', m=>m.pcieVersion);
    add(list,'TDP / PBP', m=>m.tdp + ' Вт');
    add(list,'Встроенная графика', m=>m.igpu ? 'Есть' : 'Нет');
  }
  rows.push({label:'Цена на старте', values:models.map(m=>launch(m).label), urls:models.map(m=>launch(m).url), source:true});
  return rows;
}

// Сравниваем только параметры, для которых есть значения у всей группы.
export function advantages(item: Model, models: Model[]) {
  const plus: string[] = [];
  function best<T extends Model>(m:T, list:T[], read:(x:T)=>number, text:string) {
    const scores = list.map(read);
    if (read(m) === Math.max(...scores) && read(m) > Math.min(...scores)) plus.push(text);
  }
  const lowPrice = () => best(item,models,m=>-launch(m).usd,'Ниже цена на старте (' + launch(item).label + ')');
  if ('vram' in item) {
    const list = models as Gpu[];
    best(item,list,m=>m.vram,'Больше видеопамяти (' + item.vram + ' ГБ)');
    best(item,list,m=>-m.recommendedPsu,'Достаточно БП от ' + item.recommendedPsu + ' Вт');
    best(item,list,m=>-m.tdp,'Меньше потребление (' + item.tdp + ' Вт)');
    best(item,list,m=>m.pcieLanes,'Больше линий PCIe (×' + item.pcieLanes + ')');
    best(item,list,m=>Number(m.av1Encode),'Аппаратная запись видео в AV1');
    lowPrice();
    if (plus.length && !item.connector.startsWith('Без')) return plus.slice(0,2);
    if (item.connector.startsWith('Без')) plus.push('Питание от слота PCIe без кабеля');
    if (item.vram >= 12 && !plus.some(s=>s.includes('видеопамяти'))) plus.push(item.vram + ' ГБ для текстур высокого разрешения');
    if (item.upscaler.includes('MFG')) plus.push('Генерация нескольких кадров в DLSS 4');
    else if (item.av1Encode && !plus.some(s=>s.includes('AV1'))) plus.push('Аппаратная запись видео в AV1');
    if (item.pcieLanes === 16) plus.push('Полные 16 линий PCIe');
    if (!plus.length) plus.push('Масштабирование ' + item.upscaler);
  } else {
    const list = models as Cpu[];
    best(item,list,m=>m.cores,'Больше ядер (' + item.cores + ')');
    best(item,list,m=>m.l3Mb,'Больше кэша L3 (' + item.l3Mb + ' МБ)');
    best(item,list,m=>m.boostGHz,'Выше частота в турборежиме (' + formatFps(item.boostGHz) + ' ГГц)');
    if (list.every(m=>m.brand === item.brand)) best(item,list,m=>-m.tdp,'Ниже базовая мощность (' + item.tdp + ' Вт)');
    lowPrice();
    best(item,list,m=>Number(m.igpu),'Вывод изображения без видеокарты');
    if (plus.length) return plus.slice(0,2);
    if (item.igpu) plus.push('Вывод изображения без видеокарты');
    if (item.ramType.includes('DDR4')) plus.push('Можно сохранить память DDR4 с совместимой платой');
    if (item.l3Mb >= 96 && !plus.some(s=>s.includes('L3'))) plus.push('Объёмный кэш L3 (' + item.l3Mb + ' МБ)');
    if (item.socket === 'AM5') plus.push('Поддержка DDR5 и PCIe 5.0');
  }
  return plus.slice(0,2);
}

function measure(value: string) {
  return value.replace(/(\d) (ГБ|МБ|ГГц|Вт|мм|бит)/g,'$1\u00a0$2');
}

function esc(value: string) {
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}

function link(url:string, label:string, external=false) {
  return '<a href="' + esc(url) + '"' + (external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(label) + '</a>';
}

// Одна разметка для статических страниц пар, карточек и интерактивного сравнения.
// В HTML попадают только данные каталога. Параметры адреса проходят через selection().
export function matrix(models: Model[], res: Resolution = 'fhd') {
  const cards = models[0] && 'vram' in models[0];
  const kind = cards ? 'gpu' : 'cpu';
  const single = models.length === 1;
  const span = models.length + 1;
  function row({label, values, urls, source}: Row, options: {spec?:boolean; titleUrl?:string; rich?:boolean} = {}) {
    const common = options.spec && new Set(values).size === 1;
    return '<tr' + (common ? ' class="equal"' : '') + '><th scope="row">' +
      (options.titleUrl ? link(options.titleUrl,label) : esc(label)) + '</th>' +
      values.map((value,i) => '<td data-col="' + i + '">' +
        (options.rich ? value : urls ? link(urls[i],value,source) : esc(measure(value))) + '</td>').join('') + '</tr>';
  }
  function wide(content:string, style='note') {
    return '<tr><td class="' + style + '" colspan="' + span + '">' + content + '</td></tr>';
  }
  function section(title:string, extra='') {
    return wide('<div><h2>' + title + '</h2>' + extra + '</div>', 'matrix-title');
  }
  const output = [specifications(models).map(r=>row(r,{spec:true})).join('')];
  if (models.some(m=>m.id === 'rx-9070-gre-12gb')) output.push(wide('RX 9070 GRE вышла в Китае в 2025 году. Цена указана для мирового запуска в 2026 году.'));
  output.push(row({label:'Плюсы',values:models.map(m=>'<ul>' + advantages(m,models).map(s=>'<li>' + esc(measure(s)) + '</li>').join('') + '</ul>')},{rich:true}));
  if (cards) {
    const list = models as Gpu[];
    output.push(section('Средний FPS на Ultra'));
    for (const key of Object.keys(resolutions) as Resolution[]) {
      output.push(row({label:resolutions[key],values:list.map(m=>formatFps(m.fps[key]))}));
    }
    output.push(wide('Сводка IT 3D без генерации кадров. Для части моделей значения ориентировочные.'));
    const available = games.filter(g=>g.results.some(r=>list.some(m=>m.id===r.gpuId)));
    if (available.length) {
      const tabs = Object.entries(resolutions).map(([key,title]) =>
        '<button class="seg-btn' + (key===res?' active':'') + '" data-res="' + key + '" aria-pressed="' + (key===res) + '">' + title + '</button>'
      ).join('');
      output.push(section('FPS в играх','<div class="seg-group" role="group" aria-label="Разрешение игр">' + tabs + '</div>'));
      for (const game of available) {
        const values = list.map(m=>formatFps(game.results.find(r=>m.id===r.gpuId)?.[res]));
        output.push(row({label:game.name,values},{titleUrl:'/games/?game=' + game.id + '&res=' + res}));
      }
      output.push(wide('Настройки теста — по названию игры. Прочерк означает, что замера нет.'));
    } else output.push(section('FPS в играх'),wide('Для выбранных моделей пока нет отдельных игровых тестов.'));
    if (list.some(m=>m.blenderScore)) {
      output.push(section('Рендеринг'),row({label:'Blender Cycles, баллы',values:list.map(m=>formatFps(m.blenderScore))}));
    }
  } else {
    const list = models as Cpu[];
    const metrics = [
      ['game2026','Игры, 1080p'],['multi2026','Все потоки'],
      ['gamingIndex','Игры'],['multiIndex','Все потоки'],
    ] as const;
    for (const legacy of [false,true]) {
      if (legacy && !list.some(m=>m.game2026 == null && m.gamingIndex != null)) continue;
      const subset = metrics.filter(([key]) => key.endsWith('Index') === legacy && list.some(m=>m[key] != null));
      if (!subset.length) continue;
      output.push(section(legacy ? 'Индексы IT 3D' : 'Тесты процессоров'));
      for (const [key,label] of subset) {
        output.push(row({label,values:list.map(m=>m[key] == null ? '—' : formatFps(m[key]) + (legacy ? ' балл.' : ' %'))}));
      }
      output.push(wide(legacy ? 'Отдельная шкала IT 3D. В играх за 100 баллов принят Ryzen 7 9800X3D.' :
        link(cpuTests,'Tom’s Hardware, 2026 ↗',true) + ' · 100 % в играх — Ryzen 7 9850X3D, в многопоточных задачах — Ryzen 9 9950X3D2. Прочерк — нет замера.'));
    }
  }
  if (!single) output.push(row({label:'О модели', values:models.map(m=>m.shortName), urls:models.map(m=>'/' + kind + '/' + m.slug + '/')}));
  return output.join('');
}
