import {
  catalog, games, launch, resolutions, formatFps, cpuTests, geekbench, gpuTests, gpuArchive, commonSuite, resKeys,
  type Model, type Kind, type Resolution, type Gpu, type Cpu,
} from './hardware';
export type { Kind, Resolution } from './hardware';

export const keys = ['a','b','c','d','e'];
const defaults = { gpu: ['rtx-5060-8gb','rx-9060-xt-8gb'], cpu: ['ryzen-7-9800x3d', 'ryzen-7-9850x3d'] };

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
    return 'Zen ' + ({'3':2, '5':3, '7':4, '8':4, '9':5} as Record<string, number>)[family];
  }
  if (c.socket === 'LGA1851') return c.id.endsWith('plus') ? 'Arrow Lake Refresh' : 'Arrow Lake';
  if (c.socket === 'LGA1200') return c.id.includes('-11') ? 'Rocket Lake' : 'Comet Lake';
  if (c.socket === 'LGA1151-v2') return 'Coffee Lake';
  return c.id.includes('-12') ? 'Alder Lake' : c.id.includes('-14') ? 'Raptor Lake Refresh' : 'Raptor Lake';
}

type Row = { label:string; values:string[]; urls?:string[]; source?:boolean };
export function specifications(models: Model[]) {
  const rows: Row[] = [];
  function add<T extends Model>(list:T[], label:string, get:(m:T)=>string|number) {
    const values = list.map(m=>String(get(m)));
    if (values.some(value=>value!=='—')) rows.push({label,values});
  }
  add(models, 'Бренд', m=>m.brand);
  add(models, 'Год выхода', m=>'year' in m ? m.year : launch(m).year);
  if ('vram' in models[0]) {
    const list = models as Gpu[];
    add(list,'Архитектура', m=>m.arch);
    add(list,'Видеопамять', m=>m.vram + ' ГБ');
    add(list,'Тип памяти', m=>m.vramType);
    add(list,'Шина памяти', m=>m.busWidth + ' бит');
    add(list,'Пропускная способность', m=>m.bandwidthGBs.toLocaleString('ru-RU') + ' ГБ/с');
    add(list,'Шейдеры',m=>m.cores.toLocaleString('ru-RU'));
    add(list,'Частота Boost',m=>m.boostMHz ? m.boostMHz+' МГц':'—');
    add(list,'Интерфейс', m=>m.pcie);
    add(list,'Мощность', m=>m.tdp ? m.tdp+' Вт':'—');
    add(list,'Блок питания', m=>m.recommendedPsu ? 'от '+m.recommendedPsu+' Вт':'—');
    add(list,'Разъём питания',m=>m.connector??'—');
    add(list,'Запись AV1', m=>m.av1Encode ? 'Да' : 'Нет');
  } else {
    const list = models as Cpu[];
    add(list,'Архитектура', m=>architecture(m));
    add(list,'Сокет', m=>m.socket);
    add(list,'Ядра', m=>m.cores);
    add(list,'Потоки', m=>m.threads);
    if(list.some(m=>m.brand==='Intel' && (m.socket==='LGA1851'||m.cores*2!==m.threads && m.socket==='LGA1700'))) {
      add(list,'Ядра P + E',m=>{
        if(m.brand!=='Intel'||!['LGA1700','LGA1851'].includes(m.socket)) return '—';
        const p = m.socket==='LGA1851' ? (m.shortName.startsWith('Core Ultra 5')?6:8) : m.threads-m.cores;
        return p+' + '+(m.cores-p);
      });
    }
    add(list,'Базовая частота', m=>formatFps(m.baseGHz) + ' ГГц');
    add(list,'Макс. частота', m=>formatFps(m.boostGHz) + ' ГГц');
    add(list,'Кэш L3', m=>m.l3Mb + ' МБ');
    add(list,'Память', m=>m.ramType);
    add(list,'Версия PCIe', m=>m.pcieVersion);
    add(list,'TDP / PBP', m=>m.tdp + ' Вт');
    add(list,'Встроенная графика', m=>m.igpu ? 'Есть' : 'Нет');
  }
  if(models.some(m=>launch(m).usd)) rows.push({label:'Цена на старте', values:models.map(m=>launch(m).label), urls:models.map(m=>launch(m).url), source:true});
  return rows;
}

// Сравниваем только параметры, для которых есть значения у всей группы.
export function advantages(item: Model, models: Model[]) {
  const plus: string[] = [];
  function best<T extends Model>(m:T, list:T[], read:(x:T)=>number, text:string) {
    const scores = list.map(read);
    if (read(m) === Math.max(...scores) && read(m) > Math.min(...scores)) plus.push(text);
  }
  if('vram' in item){
    const cards=models as Gpu[];
    best(item,cards,x=>x.vram,'Больше видеопамяти');
    best(item,cards,x=>x.bandwidthGBs,'Выше пропускная способность памяти');
    if(cards.every(x=>x.tdp)) best(item,cards,x=>-x.tdp!,'Меньше потребление');
    if(item.connector==='Питание от слота') plus.push('Без кабеля питания');
    best(item,cards,x=>Number(x.av1Encode),'Запись видео в AV1');
  } else {
    const list=models as Cpu[];
    best(item,list,x=>x.cores,'Больше ядер');
    best(item,list,x=>x.l3Mb,'Больше кэша L3');
    if(list.every(c=>c.brand===item.brand)) best(item,list,x=>x.boostGHz,'Выше частота Boost');
    best(item,list,x=>Number(x.igpu),'Работает без видеокарты');
  }
  if(models.every(m=>launch(m).usd))best(item,models,m=>-launch(m).usd!,'Ниже цена на старте');
  if(!plus.length){
    if('vram' in item) {
      if(item.vram>=12)plus.push(item.vram+' ГБ для текстур высокого разрешения');
      if(item.av1Encode)plus.push('Запись видео в AV1');
      if(!plus.length&&item.pcieLanes===16)plus.push('Полные 16 линий PCIe');
      if(!plus.length&&item.tdp)plus.push('Потребление '+item.tdp+' Вт');
      if(!plus.length)plus.push('—');
    } else {
      if(item.igpu) plus.push('Работает без видеокарты');
      if(item.ramType.includes('DDR4'))plus.push('Поддержка DDR4');
      if(item.l3Mb>=96)plus.push(item.l3Mb+' МБ кэша L3');
      if(!plus.length)plus.push('Поддержка DDR5');
    }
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
export function matrix(models: Model[], res: Resolution = 'fhd', showAll=false) {
  const cards = models[0] && 'vram' in models[0];
  const kind = cards ? 'gpu' : 'cpu';
  const single = models.length === 1;
  const span = models.length + 1;
  function row({label, values, urls, source}: Row, options: {spec?:boolean; titleUrl?:string; rich?:boolean} = {}) {
    const common = options.spec && new Set(values).size === 1;
    return '<tr' + (common ? ' class="equal"' : '') + '><th scope="row">' +
      (options.titleUrl ? link(options.titleUrl,label) : esc(label)) + '</th>' +
      values.map((value,i) => '<td data-col="' + i + '">' +
        (options.rich ? value : urls && value!=='—' ? link(urls[i],value,source) : esc(measure(value))) + '</td>').join('') + '</tr>';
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
    const suite=commonSuite(list);
    const sets = suite ? [suite] : [2026,2024].filter(y=>list.some(m=>m.suite===y));
    if(sets.length>1)output.push(wide('Тесты разных лет проведены на разных стендах. Сравнивайте FPS внутри одной серии.'));
    for(const year of sets) {
      const current = year===2026;
      const scores = list.map(m=>current ? m.suite===2026 ? m.fps : null : m.previous);
      output.push(section('Средний FPS',link(current?gpuTests:gpuArchive,'Tom’s Hardware · '+year+' ↗',true)));
      for(const key of resKeys) {
        const values=scores.map(s=>formatFps(s?.[key]));
        if (values.some(v=>v!=='—')) output.push(row({label:resolutions[key]+' Ultra',values}));
      }
      if(!current && list.some(m=>m.previous?.medium)) {
        output.push(row({label:'1080p Medium',values:list.map(m=>formatFps(m.previous?.medium))}));
      }
    }
    const records=games.map(g=>({g,results:list.map(m=>g.results.find(r=>r.gpuId===m.id))}));
    const tabs=resKeys.map(key=>{
      const enabled=records.some(r=>r.results.some(test=>test?.[key]));
      return '<button class="seg-btn'+(key===res?' active':'')+'" data-res="'+key+'" aria-pressed="'+(key===res)+'"'+(enabled?'':' disabled')+'>'+resolutions[key]+'</button>';
    }).join('');
    const available=records.map(r=>({...r,count:r.results.filter(t=>t?.[res]).length}))
      .filter(r=>r.count).sort((a,b)=>b.count-a.count || b.g.year-a.g.year);
    if(records.some(r=>r.results.some(Boolean))) {
      output.push(section('FPS в играх','<div class="seg-group" role="group" aria-label="Разрешение игр">'+tabs+'</div>'));
      const complete=available.filter(r=>r.count===models.length);
      const subset=complete.length ? complete : available;
      if(!complete.length)output.push(wide(available.length?'Общих замеров нет. Прочерк означает, что карту не тестировали.':'Для этого разрешения нет замеров.'));
      for(const {g,results} of subset.slice(0,showAll?undefined:6)){
        output.push(row({label:g.name,values:results.map(r=>formatFps(r?.[res]))},{titleUrl:'/games/?game='+g.id+'&res='+res}));
      }
      if(!showAll&&subset.length>6)output.push(wide('<button type="button" class="more-games" data-more>Ещё '+(subset.length-6)+' ↓</button>'));
    } else if(!sets.length) output.push(wide('Проверенных игровых замеров для этих моделей пока нет.'));
    if (list.some(m=>m.blenderScore)) output.push(section('Рендеринг'),row({label:'Blender Cycles, баллы',values:list.map(m=>formatFps(m.blenderScore))}));
    if(single)output.push(row({label:'Спецификации',values:list.map(m=>m.shortName),urls:list.map(m=>m.source),source:true}));
  } else {
    const list=models as Cpu[];
    if (list.some(m=>m.gbMulti || m.gbSingle)) {
      output.push(section('Производительность',link(geekbench,'Geekbench 7 ↗',true)));
      output.push(row({label:'Одно ядро',values:list.map(m=>m.gbSingle?.toLocaleString('ru-RU')??'—')}));
      output.push(row({label:'Все ядра',values:list.map(m=>m.gbMulti?.toLocaleString('ru-RU')??'—')}));
    }
    if (list.some(m=>m.game2026)) {
      output.push(section('Игровые тесты',link(cpuTests,'Tom’s Hardware · 2026 ↗',true)));
      output.push(row({label:'Игры, 1080p',values:list.map(m=>m.game2026?formatFps(m.game2026)+' %':'—')}));
      output.push(wide('За 100 % принят Ryzen 7 9850X3D. Прочерк — модель отсутствует в тесте.'));
    }
  }
  if (!single) output.push(row({label:'О модели', values:models.map(m=>m.shortName), urls:models.map(m=>'/' + kind + '/' + m.slug + '/')}));
  return output.join('');
}
