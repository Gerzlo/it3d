// Настройки принадлежат браузеру. Не записываем в историю произвольные параметры URL.
export type Part = 'cpu' | 'gpu' | 'mb' | 'ramc' | 'psu' | 'res' | 'hz';
export const parts: Part[] = ['cpu', 'gpu', 'mb', 'ramc', 'psu', 'res', 'hz'];
export type Pc = Record<Part, string>;
type Entry = { href: string; label: string };
type List = 'favorites' | 'recent';
const key = (name: string) => 'it3d.v1.' + name;

function read(name: List | 'pc'): unknown {
  try { return JSON.parse(localStorage.getItem(key(name)) || 'null'); }
  catch { return null; }
}

export function save(name: List | 'pc', data: Pc | Entry[] | null) {
  try {
    if (data === null) localStorage.removeItem(key(name));
    else localStorage.setItem(key(name), JSON.stringify(data));
    return true;
  } catch { return false; }
}

export const mbShortLabels: Record<string, string> = {
  'am5-a620': 'A620 / B840',
  'am5-b650': 'B650',
  'am5-b650e': 'B650E / B850',
  'am5-x870': 'X670E / X870',
  'am4-a320': 'A320 / B350 / X370',
  'am4-a520': 'A520',
  'am4-b450': 'B450 / X470',
  'am4-b550': 'B550 / X570',
  'lga1851-b860': 'B860',
  'lga1851-z890': 'Z890',
  'lga1700-h610-d4': 'H610 (DDR4)',
  'lga1700-b760-d4': 'B660 / B760 (DDR4)',
  'lga1700-b760-d5': 'B660 / B760 (DDR5)',
  'lga1700-z790-d5': 'Z690 / Z790 (DDR5)',
  'lga1200-b460': 'H410 / B460 / Z490',
  'lga1200-b560': 'H510 / B560 / Z590',
  'lga1151-b360': 'H310 / B360 / Z390',
  'lga1151-b250': 'H110 / B150 / B250',
  'lga1151-z270': 'Z170 / Z270',
};

export function savedPc(): Pc | null {
  const pc = read('pc') as Pc | null;
  if (!pc || !parts.every(k => typeof pc[k] === 'string' && /^[a-zA-Z0-9.-]{0,80}$/.test(pc[k]))) return null;
  return pc.cpu || pc.gpu ? pc : null;
}

export function calculatorUrl(pc: Pc, change?: {kind:'cpu'|'gpu'; slug:string}) {
  const p = new URLSearchParams();
  for (const k of parts) {
    if (pc[k]) p.set('o' + k, pc[k]);
    if (change && pc[k]) p.set('n' + k, pc[k]);
  }
  if (change) p.set('n' + change.kind, change.slug);
  return '/calculator/?' + p;
}

export function entries(name: List): Entry[] {
  const data = read(name);
  if (!Array.isArray(data)) return [];
  return data.filter(item => item && typeof item.label === 'string' && typeof item.href === 'string'
    && /^\/(?:gpu|cpu|games|compare)\/[a-z\d-]*\/?(?:\?[a-zA-Z0-9_=&%-]+)?$/.test(item.href));
}

export function remember(item: Entry) {
  const list = entries('recent');
  const id = (href: string) => href.replace(/&res=\w+$/, '');
  if (list[0]?.href !== item.href) save('recent', [item, ...list.filter(x => id(x.href) !== id(item.href))].slice(0, 8));
}

export function favorite(button: HTMLButtonElement, item: Entry) {
  const refresh = () => {
    const active = entries('favorites').some(x => x.href === item.href);
    const label = (active ? 'Убрать из избранного' : 'В избранное') + ' · ' + item.label;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(active));
  };
  refresh();
  button.onclick = () => {
    const list = entries('favorites');
    const next = list.filter(x => x.href !== item.href);
    if (next.length === list.length) next.unshift(item);
    if (!save('favorites', next)) {
      alert('Браузер не разрешил сохранить избранное на устройстве.');
      return;
    }
    refresh();
  };
}
