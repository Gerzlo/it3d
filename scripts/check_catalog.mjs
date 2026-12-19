import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const data = name => JSON.parse(readFileSync('src/data/' + name + '.json', 'utf8'));
const cpus = data('cpus');
const gpus = data('gpus');
const {prices, sources} = data('launch');
const models = [...gpus, ...cpus];
const ids = new Set(models.map(m=>m.id));
assert.equal(ids.size, models.length, 'Повторяющийся идентификатор');
for (const item of models) {
  const price = prices[item.id];
  assert(price && (price.usd === null || price.usd > 0) && Number.isInteger(price.year), 'Цена и год выхода для ' + item.name);
  assert(new URL(sources[price.source]).protocol === 'https:', 'Источник цены для ' + item.name);
  const kind = 'socket' in item ? 'cpu' : 'gpu';
  const page = readFileSync(join('dist', kind, item.slug, 'index.html'), 'utf8');
  assert(page.includes('data-brand="' + item.brand + '"'), 'Марка для ' + item.name);
  if(price.usd) assert(page.includes('$' + price.usd), 'Стартовая цена для ' + item.name);
  const plus = page.indexOf('>Плюсы<');
  assert(plus > 0 && plus > page.indexOf('>Цена на старте<'), 'Проверьте порядок характеристик для ' + item.name);
  if (kind === 'gpu') {
    assert(item.cores > 0 && item.busWidth > 0 && item.bandwidthGBs > 0 && item.vram > 0, 'Параметры видеокарты ' + item.name);
    assert(new URL(item.source).protocol === 'https:', 'Источник параметров ' + item.name);
    if(item.suite) assert(page.indexOf('>Средний FPS<') > plus, 'Проверьте порядок игровых тестов для ' + item.name);
  } else {
    assert(item.baseGHz > 0 && item.boostGHz >= item.baseGHz, 'Частоты для ' + item.name);
    for (const value of [item.game2026, item.multi2026]) {
      assert(value === null || (Number.isFinite(value) && value > 0 && value <= 100), 'Проверьте тесты ' + item.name);
    }
  }
}

for (const game of data('games')) {
  assert(game.results.length>0 && new Set(game.results.map(row=>row.gpuId)).size===game.results.length,game.name);
  for (const result of game.results) {
    for(const key of ['fhd','qhd','uhd']){
      if(result[key]===null)continue;
      assert(result[key]>0 && Number.isFinite(result[key]) && game.tests[key]?.url?.startsWith('https://'),game.name+' '+key);
    }
    assert(gpus.some(m=>m.id === result.gpuId), 'Нет видеокарты ' + result.gpuId + ' для ' + game.name);
  }
}
const main=readFileSync('dist/index.html','utf8');
assert(main.includes('id="cmp-root"') && !main.includes('Готовые сборки') && !main.includes('Популярные сравнения'));
const files = readdirSync('dist', { recursive:true }).filter(path=>/\.(html|js)$/.test(path));
for (const file of files) {
  const text = readFileSync(join('dist',file),'utf8');
  assert(!/₽|dns-shop\.ru|\bDNS\b/.test(text), 'В сборку попали цены магазина. Проверьте ' + file);
}
console.log('Проверено ' + cpus.length + ' процессоров, ' + gpus.length + ' видеокарт и ' + files.filter(f=>f.endsWith('.html')).length + ' страниц.');
