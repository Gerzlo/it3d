import { catalog, modelGroup, normalize, type Kind, type Model } from './hardware';

type Options = {
  kind: Kind;
  chosen: Model[];
  // Индекс нужен для замены одного элемента. Без него открыт групповой выбор.
  index?: number;
  optional?: boolean;
  optionalLabel?: string;
  maxItems?: number;
  minItems?: number;
  allowRemove?: boolean;
  onSelect: (items: Model[]) => void;
};

export function brandName(item: Model) {
  const name = document.createElement('span');
  name.dataset.brand = item.brand;
  name.textContent = item.shortName;
  return name;
}

export function openPicker({
  kind,
  chosen,
  index,
  optional,
  optionalLabel,
  maxItems = 6,
  minItems = 1,
  allowRemove = true,
  onSelect,
}: Options) {
  const dialog = document.querySelector<HTMLDialogElement>('#picker')!;
  const input = dialog.querySelector('input')!;
  const list = dialog.querySelector<HTMLElement>('.pick-list')!;
  const filters = dialog.querySelector<HTMLElement>('.pick-filters')!;
  const foot = dialog.querySelector('footer')!;
  const apply = foot.querySelector('button')!;
  const items = catalog(kind);
  const draft = chosen.slice();
  const multi = index === undefined;
  let filter = '';

  dialog.querySelector('h2')!.textContent = kind === 'gpu'
    ? multi ? 'Выберите видеокарты' : 'Выберите видеокарту'
    : multi ? 'Выберите процессоры' : 'Выберите процессор';
  input.placeholder = kind === 'gpu' ? 'Название, серия или память' : 'Название, серия или сокет';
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
  const canRemove = !multi && allowRemove && index !== undefined && Boolean(draft[index]);
  remove.hidden = !canRemove;
  if (canRemove && index !== undefined) {
    remove.textContent = 'Убрать ' + draft[index].shortName + ' из сравнения';
    remove.onclick = () => { draft.splice(index, 1); finish(); };
  }

  const group = dialog.querySelector<HTMLSelectElement>('.pick-group')!;
  const groupKey = (item: Model) => modelGroup(item).label;

  function groups() {
    const nodes: (HTMLOptionElement | HTMLOptGroupElement)[] = [
      new Option(kind === 'cpu' ? 'Все поколения' : 'Все серии', ''),
    ];
    if (filter) {
      const labels = [...new Set(items.filter(m => m.brand === filter).map(groupKey))];
      nodes.push(...labels.map(s => new Option(s, s)));
    } else {
      const brandList = kind === 'gpu' ? ['NVIDIA', 'AMD', 'Intel'] : ['AMD', 'Intel'];
      for (const b of brandList) {
        const labels = [...new Set(items.filter(m => m.brand === b).map(groupKey))];
        if (!labels.length) continue;
        const optgroup = document.createElement('optgroup');
        optgroup.label = b;
        optgroup.append(...labels.map(s => new Option(s, s)));
        nodes.push(optgroup);
      }
    }
    group.replaceChildren(...nodes);
  }
  groups();
  group.onchange = () => { list.scrollTop = 0; update(); };

  // Строим список с заголовками поколений — строго в порядке catalog() (по поколениям).
  type Entry = {
    item: Model;
    button: HTMLButtonElement;
    group: string;
    search: string;
  };
  const rows: Entry[] = [];
  const headings = new Map<string, HTMLDivElement>();
  const fragment = document.createDocumentFragment();

  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'pick-clear';
  clear.textContent = optionalLabel ?? (kind === 'gpu' ? 'Без видеокарты' : 'Не выбран');
  clear.onclick = () => { draft.length = 0; finish(); };
  fragment.append(clear);

  for (const item of items) {
    const gLabel = groupKey(item);
    if (!headings.has(gLabel)) {
      const heading = document.createElement('div');
      heading.className = 'pick-section';
      heading.textContent = gLabel;
      headings.set(gLabel, heading);
      fragment.append(heading);
    }
    const button = document.createElement('button');
    const spec = document.createElement('small');
    spec.textContent = 'socket' in item ? item.socket : item.vram + ' ГБ';
    const name = brandName(item);
    if ('vram' in item) name.textContent = item.shortName.replace(/ \d+ ГБ$/, '');
    button.append(name, spec);
    button.type = 'button';
    button.setAttribute('aria-label', [item.brand, name.textContent, spec.textContent].join(' '));
    button.onclick = () => {
      if (index !== undefined) {
        draft[index] = item;
        finish();
        return;
      }
      const pos = draft.findIndex(m => m.id === item.id);
      if (pos >= 0) draft.splice(pos, 1);
      else if (draft.length < maxItems) draft.push(item);
      update();
    };
    fragment.append(button);
    rows.push({
      item,
      button,
      group: gLabel,
      search: normalize([item.brand, item.name, gLabel, spec.textContent, item.slug].join(' ')),
    });
  }

  const empty = document.createElement('p');
  empty.textContent = 'Нет совпадений. Попробуйте другой запрос или выберите «Все».';
  fragment.append(empty);
  list.replaceChildren(fragment);

  function update() {
    const query = normalize(input.value);
    const visibleByGroup = new Map<string, number>();
    let count = 0;

    for (const row of rows) {
      const { button, item, search, group: gLabel } = row;
      const pos = draft.findIndex(m => m.id === item.id);
      const hidden = Boolean(filter && item.brand !== filter)
        || !search.includes(query)
        || (Boolean(group.value) && group.value !== gLabel);
      button.hidden = hidden;
      if (!hidden) {
        count++;
        visibleByGroup.set(gLabel, (visibleByGroup.get(gLabel) ?? 0) + 1);
      }
      button.disabled = multi ? pos < 0 && draft.length >= maxItems : pos >= 0 && pos !== index;
      button.setAttribute('aria-pressed', String(multi ? pos >= 0 : pos === index));
    }

    for (const [gLabel, heading] of headings) {
      heading.hidden = !visibleByGroup.get(gLabel) || Boolean(group.value);
    }

    remove.hidden = !canRemove || Boolean(filter || query);
    clear.hidden = !optional || Boolean(filter || query);
    empty.hidden = count > 0;
    apply.disabled = draft.length < minItems;
    foot.querySelector('span')!.textContent = draft.length < minItems
      ? (minItems === 1 ? 'Выберите хотя бы одну модель' : 'Выберите хотя бы ' + minItems)
      : 'Выбрано ' + draft.length + ' из ' + maxItems;
    filters.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.value === filter)));
  }

  const brands = kind === 'gpu' ? ['', 'NVIDIA', 'AMD', 'Intel'] : ['', 'AMD', 'Intel'];
  filters.replaceChildren(...brands.map(brand => {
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
  else dialog.focus({ preventScroll: true });
  list.scrollTop = 0;
}

// Калькулятор и раздел игр сохраняют обычные поля формы без JavaScript.
export function enhanceSelect(select: HTMLSelectElement, kind: Kind, optional = false, optionalLabel?: string) {
  const items = catalog(kind);
  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'choose-model';
  control.setAttribute('aria-haspopup', 'dialog');
  const fallbackLabel = optionalLabel ?? (kind === 'gpu' ? 'Без видеокарты' : 'Не выбран');
  const current = () => items.filter(item => item.id === select.value);

  function refresh() {
    const [item] = current();
    control.replaceChildren(item ? brandName(item) : fallbackLabel);
    control.setAttribute('aria-label', (select.getAttribute('aria-label') || 'Выбор модели') + ', ' + control.textContent);
  }

  control.onclick = () => openPicker({
    kind,
    chosen: current(),
    index: 0,
    optional,
    optionalLabel: fallbackLabel,
    allowRemove: false,
    onSelect: selected => {
      select.value = selected[0]?.id ?? '';
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    },
  });
  select.hidden = true;
  select.after(control);
  select.addEventListener('change', refresh);
  refresh();
  return refresh;
}
