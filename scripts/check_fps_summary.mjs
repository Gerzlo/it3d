import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeFps } from '../src/lib/fps-summary.ts';

// Синтетические значения проверяют только арифметику. В каталог они не попадают.
const row = (a, b, exact = true) => ({
  oldEst: a == null ? null : { fps: a, exact: true },
  newEst: b == null ? null : { fps: b, exact },
});

test('Одинаковый набор игр, процент от средних, а не среднее процентов', () => {
  const result = summarizeFps([row(20, 40), row(80, 80), row(500, null), row(null, 700)], true);
  assert.equal(result.count, 2);
  assert.equal(result.before.fps, 50);
  assert.equal(result.after.fps, 60);
  assert.deepEqual(result.change, { fps: 10, percent: 20 });
  assert.equal(result.exact, true);
});

test('Один расчётный результат делает итог оценкой', () => {
  const result = summarizeFps([row(42.9, 81, false)], true);
  assert.deepEqual(result.change, { fps: 38.1, percent: 89 });
  assert.equal(result.exact, false);
  assert.equal(result.before.exact, true);
  assert.equal(result.after.exact, false);
  assert.equal(summarizeFps([row(20,30), row(20,30,false)], true).exact, false);
});

test('Обмен сборками меняет базу расчёта, нулевая разница допустима', () => {
  assert.deepEqual(summarizeFps([row(81, 42.9)], true).change, { fps: -38.1, percent: -47 });
  assert.deepEqual(summarizeFps([row(55, 55)], true).change, { fps: 0, percent: 0 });
});

test('Без сопоставимых данных нет процента, даже при двух непустых списках', () => {
  for (const sample of [[], [row(3, null),row(null, 5)], [row(0, 60)], [row(NaN, 55)], [row(60, Infinity)]]) {
    const result = summarizeFps(sample, true);
    assert.equal(result.count, 0);
    assert.equal(result.change, null);
  }
});

test('Для одной сборки считаем только доступные FPS, без прироста', () => {
  const result = summarizeFps([row(null, 30), row(null, 50), row(null, null)], false);
  assert.equal(result.count, 2);
  assert.equal(result.after.fps, 40);
  assert.equal(result.before, null);
  assert.equal(result.change, null);
});

test('Отношение рассчитывается до округления значений для показа', () => {
  const result = summarizeFps([row(1, 1), row(1, 1.1)], true);
  assert.equal(result.change.percent, 5);
  assert.equal(result.change.fps, 0.1);
});
