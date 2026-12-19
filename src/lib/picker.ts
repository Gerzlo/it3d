import { catalog, normalize, type Kind, type Model } from './hardware';

type Options = {
  kind: Kind;
  chosen: Model[];
  // Индекс нужен для замены одного элемента. Без него открыт групповой выбор.
  index?: number;
  optional?: boolean;
  onSelect: (items: Model[]) => void;
};

export function brandName(item: Model) {
  const name = document.createElement('span');
  name.dataset.brand = item.brand;
  name.textContent = item.shortName;
  return name;
}

export function openPicker({kind, chosen, index, optional, onSelect}: Options) {
  const dialog = document.querySelector<HTMLDialogElement>('#picker')!;
  const input = dialog.querySelector('input')!;
  const list = dialog.querySelector<HTMLElement>('.pick-list')!;
  const filters = dialog.querySelector<HTMLElement>('.pick-filters')!;
  const foot = dialog.querySelector('footer')!;
  const apply = foot.querySelector('button')!;
  const items = catalog(kind);
  const draft = chosen.slice();
  const multi = index === undefined;
  const ordered = multi ? [...draft,...items.filter(m=>!draft.some(d=>d.id===m.id))] : items;
  let filter = '';
  dialog.querySelector('h2')!.textContent = kind === 'gpu'
    ? multi ? 'Видеокарты' : 'Выберите видеокарту'
    : multi ? 'Процессоры' : 'Выберите процессор';
  input.placeholder = kind === 'gpu' ? 'Название или объём памяти' : 'Название или сокет';
  input.value = '';
  list.classList.toggle('multi', multi);
  foot.hidden = !multi;
  dialog.querySelector<HTMLButtonElement>('header button')!.onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientY < r.top || event.clientY > r.bottom || event.clientX < r.left || event.clientX > r.right) dialog.close();
    }
  };
  function finish() {
    dialog.close();
    onSelect(draft);
  }
  apply.onclick = finish;
  const remove = dialog.querySelector<HTMLButtonElement>('.pick-remove')!;
  remove.hidden = multi || draft.length <= 2;
  if (!remove.hidden && index !== undefined) {
    remove.textContent = 'Убрать ' + draft[index].shortName + ' из сравнения';
    remove.onclick = () => { draft.splice(index,1); finish(); };
  }
  const group=dialog.querySelector<HTMLSelectElement>('.pick-group')!;
  const groupKey=(item: Model)=>{
    if('socket' in item)return item.socket;
    const match=item.chip.match(/^(GTX|RTX|RX) (\d+)/);
    return match?match[1]+' '+(match[1]==='RX'&&match[2].length===4?match[2][0]+'000':match[2].slice(0,-2)+'00'):item.arch;
  };
  function groups(){
    group.replaceChildren(new Option(kind==='cpu'?'Все сокеты':'Все серии',''),...[...new Set(items.filter(m=>!filter||m.brand===filter).map(groupKey))].map(s=>new Option(s,s)));
  }
  groups();
  group.onchange=()=>{list.scrollTop=0;update();};
  const rows = ordered.map(item => {
    const button = document.createElement('button');
    const spec = document.createElement('small');
    spec.textContent = 'socket' in item ? item.socket : item.vram + ' ГБ';
    const name = brandName(item);
    if ('vram' in item) name.textContent = item.shortName.replace(/ \d+ ГБ$/, '');
    button.append(name,spec);
    button.type = 'button';
    button.setAttribute('aria-label', [item.brand,name.textContent,spec.textContent].join(' '));
    button.onclick = () => {
      if (index !== undefined) {
        draft[index] = item;
        finish();
        return;
      }
      const pos = draft.findIndex(m => m.id === item.id);
      if (pos >= 0) draft.splice(pos,1);
      else if (draft.length < 5) draft.push(item);
      update();
    };
    return {item,button,search: normalize([item.brand,item.name,spec.textContent,item.slug].join(' '))};
  });
  const clear = document.createElement('button');
  clear.type='button';
  clear.textContent = 'Без старой видеокарты';
  clear.onclick = () => { draft.length = 0; finish(); };
  const empty = document.createElement('p');
  empty.textContent = 'Нет совпадений. Попробуйте другой запрос или выберите «Все».';
  list.replaceChildren(clear,...rows.map(row => row.button),empty);
  function update() {
    const query = normalize(input.value);
    let count = 0;
    for (const {button,item,search} of rows) {
      const pos = draft.findIndex(m => m.id === item.id);
      button.hidden = Boolean(filter && item.brand !== filter) || !search.includes(query) || !!group.value && group.value!==groupKey(item);
      if (!button.hidden) count++;
      button.disabled = multi ? pos < 0 && draft.length >= 5 : pos >= 0 && pos !== index;
      button.setAttribute('aria-pressed',String(multi ? pos >= 0 : pos === index));
    }
    remove.hidden = multi || draft.length <= 2 || Boolean(filter || query);
    clear.hidden = !optional || Boolean(filter || query);
    empty.hidden = count > 0;
    apply.disabled = draft.length < 2;
    foot.querySelector('span')!.textContent = draft.length < 2 ? 'Выберите хотя бы две' : 'Выбрано ' + draft.length + ' из 5';
    filters.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',String(b.value === filter)));
  }
  filters.replaceChildren(...['',...new Set(items.map(item => item.brand))].map(brand => {
    const button = document.createElement('button');
    button.value = brand;
    button.textContent = brand || 'Все';
    if (brand) button.dataset.brand = brand;
    button.onclick = () => { filter = brand; groups(); list.scrollTop = 0; update(); };
    return button;
  }));
  input.oninput = () => { list.scrollTop = 0; update(); };
  update();
  const desktop = matchMedia('(pointer: fine)').matches;
  input.autofocus = desktop;
  dialog.showModal();
  if (desktop) input.focus();
  else dialog.focus({preventScroll:true});
  list.scrollTop = 0;
}

// Калькулятор и раздел игр сохраняют обычные поля формы без JavaScript.
export function enhanceSelect(select: HTMLSelectElement, kind: Kind, optional = false) {
  const items = catalog(kind);
  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'choose-model';
  control.setAttribute('aria-haspopup','dialog');
  const current = () => items.filter(item => item.id === select.value);
  function refresh() {
    const [item] = current();
    control.replaceChildren(item ? brandName(item) : 'Без старой видеокарты');
    control.setAttribute('aria-label', (select.getAttribute('aria-label') || 'Выбор модели') + ', ' + control.textContent);
  }
  control.onclick = () => openPicker({kind, chosen:current(), index:0, optional, onSelect: selected => {
    select.value = selected[0]?.id ?? '';
    select.dispatchEvent(new Event('input',{bubbles:true}));
    select.dispatchEvent(new Event('change', {bubbles:true}));
  }});
  select.hidden = true;
  select.after(control);
  select.addEventListener('change', refresh);
  refresh();
  return refresh;
}
