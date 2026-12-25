/** Одна строка соответствует одной игре при фиксированных разрешении и режиме. */
type Value = { fps: number; exact: boolean };
type ResultRow = { oldEst: Value | null; newEst: Value | null };
export type FpsSummary = {
  count: number;
  before: Value | null;
  after: Value | null;
  exact: boolean;
  change: { fps: number; percent: number } | null;
};

function valid(value: Value | null): value is Value {
  return value !== null && Number.isFinite(value.fps) && value.fps > 0;
}

export function summarizeFps(rows: readonly ResultRow[], compare: boolean): FpsSummary {
  // В таблице и исходных оценках FPS даны с точностью до десятых.
  let count = 0, oldTotal = 0, newTotal = 0;
  let oldExact = true, newExact = true;
  for (const { oldEst, newEst } of rows) {
    if (!valid(newEst)) continue;
    if (compare) {
      if (!valid(oldEst)) continue;
      oldTotal += Math.round(oldEst.fps * 10);
      oldExact &&= oldEst.exact;
    }
    newTotal += Math.round(newEst.fps * 10);
    newExact &&= newEst.exact;
    count++;
  }
  const mean = (total: number) => Math.round(total / count) / 10;
  const difference = newTotal - oldTotal;
  return {
    count,
    before: count && compare ? { fps: mean(oldTotal), exact: oldExact } : null,
    after: count ? { fps: mean(newTotal), exact: newExact } : null,
    exact: count > 0 && oldExact && newExact,
    change: count && compare && oldTotal > 0 ? {
      fps: Math.sign(difference) * mean(Math.abs(difference)),
      percent: Math.round(100 * difference / oldTotal),
    } : null,
  };
}
