import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const data = name => JSON.parse(readFileSync('src/data/' + name + '.json', 'utf8'));
const cpus = data('cpus');
const gpus = data('gpus');
const games = data('games');
const { prices, sources } = data('launch');
const models = [...gpus, ...cpus];
const ids = new Set(models.map(m => m.id));
assert.equal(ids.size, models.length, 'Повторяющийся идентификатор');

for (const item of models) {
  const price = prices[item.id];
  assert(price && (price.usd === null || price.usd > 0) && Number.isInteger(price.year), 'Цена и год выхода для ' + item.name);
  assert(new URL(sources[price.source]).protocol === 'https:', 'Источник цены для ' + item.name);
  const kind = 'socket' in item ? 'cpu' : 'gpu';
  const page = readFileSync(join('dist', kind, item.slug, 'index.html'), 'utf8');
  assert(page.includes('data-brand="' + item.brand + '"'), 'Марка для ' + item.name);
  assert(!page.includes('<li>—</li>'), 'Пустой плюс на странице ' + item.name);
  assert(page.includes('rel="canonical"'), 'Нет canonical для ' + item.name);
  if (price.usd) assert(page.includes('$' + price.usd), 'Стартовая цена для ' + item.name);
  const plus = page.indexOf('>Плюсы<');
  assert(plus > 0 && plus > page.indexOf('>Цена на старте<'), 'Проверьте порядок характеристик для ' + item.name);
  if (kind === 'gpu') {
    assert(item.cores > 0 && item.busWidth > 0 && item.bandwidthGBs > 0 && item.vram > 0, 'Параметры видеокарты ' + item.name);
    assert(new URL(item.source).protocol === 'https:', 'Источник параметров ' + item.name);
    if (item.suite) assert(page.indexOf('>Средний FPS<') > plus, 'Проверьте порядок игровых тестов для ' + item.name);
    const hasGames = games.some(g => g.results.some(r => r.gpuId === item.id && (r.fhd != null || r.qhd != null || r.uhd != null)));
    if (!hasGames) assert(!page.includes('/games/?gpu=' + item.id), 'Пустая ссылка на игры у ' + item.name);
  } else {
    assert(item.baseGHz > 0 && item.boostGHz >= item.baseGHz, 'Частоты для ' + item.name);
    for (const value of [item.game2026, item.multi2026]) {
      assert(value === null || (Number.isFinite(value) && value > 0 && value <= 100), 'Проверьте тесты ' + item.name);
    }
  }
}

for (const game of games) {
  assert(game.results.length > 0 && new Set(game.results.map(row => row.gpuId)).size === game.results.length, game.name);
  const gamePage = readFileSync(join('dist', 'games', game.id, 'index.html'), 'utf8');
  const escapedName = game.name.replaceAll('&', '&amp;');
  assert(gamePage.includes(escapedName) && gamePage.includes('data-brand='), 'Страница игры ' + game.name);
  for (const result of game.results) {
    for (const key of ['fhd', 'qhd', 'uhd']) {
      if (result[key] === null) continue;
      assert(result[key] > 0 && Number.isFinite(result[key]) && game.tests[key]?.url?.startsWith('https://'), game.name + ' ' + key);
    }
    assert(gpus.some(m => m.id === result.gpuId), 'Нет видеокарты ' + result.gpuId + ' для ' + game.name);
  }
}

for (const required of ['robots.txt', 'sitemap.xml', '404.html', 'og.png', 'favicon.ico', 'tab-icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'site.webmanifest', 'search-index.json']) {
  assert(existsSync(join('dist', required)), 'Отсутствует ' + required);
}

const main = readFileSync('dist/index.html', 'utf8');
for (const href of ['/compare/', '/calculator/', '/gpu/', '/cpu/', '/games/']) {
  assert(main.includes('href="' + href + '"'), 'На главной странице нет ссылки на ' + href);
}
assert(!main.includes('id="cmp-root"'), 'Главная страница должна быть хабом разделов, а не таблицей сравнения');

const comparePage = readFileSync('dist/compare/index.html', 'utf8');
assert(comparePage.includes('id="cmp-root"') && comparePage.includes('id="cmp-empty"'), 'На странице /compare/ отсутствует пустое состояние');
assert(comparePage.includes('0 / 6'), 'Страница /compare/ должна открываться без выбранных моделей и поддерживать до 6 моделей');

const calcPage = readFileSync('dist/calculator/index.html', 'utf8');
assert(calcPage.includes('Старый ПК') && calcPage.includes('Новый ПК'), 'В калькуляторе должны быть блоки «Старый ПК» и «Новый ПК»');

const gpuRating = readFileSync('dist/gpu/index.html', 'utf8');
assert(
  gpuRating.indexOf('RTX 5090') > 0 &&
  gpuRating.indexOf('RTX 4090') > gpuRating.indexOf('RTX 5090') &&
  gpuRating.indexOf('RTX 5080') > gpuRating.indexOf('RTX 4090') &&
  /<optgroup\b[^>]*label="NVIDIA"/.test(gpuRating) &&
  /<optgroup\b[^>]*label="AMD"/.test(gpuRating) &&
  /<optgroup\b[^>]*label="Intel"/.test(gpuRating) &&
  gpuRating.includes('Arc B580'),
  'Видеокарты по умолчанию должны идти по мощности (FPS), а список серий — по производителям (NVIDIA, AMD, Intel)'
);

const cpuRating = readFileSync('dist/cpu/index.html', 'utf8');
assert(/<th[^>]*id="metric"[^>]*>Все ядра<\/th>/.test(cpuRating), 'Заголовок колонки рейтинга CPU');
assert(
  cpuRating.indexOf('Ryzen 9 9950X3D2') > 0 &&
  cpuRating.indexOf('Core Ultra 7 270K Plus') > cpuRating.indexOf('Ryzen 9 9950X3D2') &&
  /<optgroup\b[^>]*label="AMD"/.test(cpuRating) &&
  /<optgroup\b[^>]*label="Intel"/.test(cpuRating),
  'Процессоры по умолчанию должны идти по мощности, а список поколений — по производителям'
);

const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
const sitemapPaths = [...sitemap.matchAll(/<loc>https:\/\/it3d-pc\.ru(\/[^<]*)<\/loc>/g)].map(m => m[1]);
assert(sitemapPaths.length >= 396 && sitemapPaths.includes('/compare/'), 'Проверьте число адресов и /compare/ в sitemap.xml');
for (const urlPath of sitemapPaths) {
  const rel = urlPath.endsWith('/') ? join(urlPath, 'index.html') : urlPath;
  assert(existsSync(join('dist', rel)), 'Битый адрес в sitemap.xml: ' + urlPath);
}

const files = readdirSync('dist', { recursive: true }).filter(path => /\.(html|js|json|xml)$/.test(path));
const htmlTexts = [];
assert(existsSync('dist/method/index.html') && sitemapPaths.includes('/method/'), 'Отсутствует страница /method/ или ссылка на неё в sitemap');
assert(existsSync('dist/my/index.html') && !sitemapPaths.includes('/my/'), 'Личная страница не должна попадать в sitemap');
assert(calcPage.includes('id="swap-builds"') && calcPage.includes('id="o-save"'), 'Нет действий для сборок');
for (const file of files) {
  const text = readFileSync(join('dist', file), 'utf8');
  assert(!/₽|dns-shop\.ru|\bDNS\b/.test(text), 'В сборку попали цены магазина. Проверьте ' + file);
  if (file.endsWith('.html')) {
    htmlTexts.push(text);
    for (const m of text.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"/gi)) {
      const url = m[1];
      assert(url.startsWith('https://dzen.ru/'), 'Сторонняя внешняя ссылка ' + url + ' в ' + file);
    }
    assert(!/Tom['’]s Hardware|ComputerBase/i.test(text), 'Упоминание стороннего сайта в ' + file);
  }
}

const pairDirs = readdirSync('dist/compare').filter(d => d.includes('-vs-'));
for (const pair of pairDirs) {
  assert(htmlTexts.some(html => html.includes('/compare/' + pair + '/')), 'Нет внутренних ссылок на пару ' + pair);
}

console.log(
  'Проверено ' + cpus.length + ' процессоров, ' + gpus.length + ' видеокарт, ' +
  games.length + ' игр и ' + files.filter(f => f.endsWith('.html')).length + ' страниц.'
);
