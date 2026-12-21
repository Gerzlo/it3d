import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://it3d-pc.ru',
  output: 'static',
  // Срезы магазина, ссылки на сторонние сайты и заметки редакции нужны только локально.
  vite: {
    plugins: [{
      name: 'it3d-public-data',
      enforce: 'pre',
      transform(code, id) {
        const cleanId = id.replaceAll('\\', '/');
        if (/\/src\/data\/(gpus|cpus)\.json$/.test(cleanId)) {
          const items = JSON.parse(code).map(({ dns, verdict, benchmarkNote, pros, cons, gamingIndex, multiIndex, source, ...item }) => item);
          return { code: JSON.stringify(items), map: null };
        }
        if (/\/src\/data\/launch\.json$/.test(cleanId)) {
          const { prices } = JSON.parse(code);
          const stripped = Object.fromEntries(
            Object.entries(prices).map(([k, v]) => [k, { usd: v.usd, year: v.year }])
          );
          return { code: JSON.stringify({ prices: stripped }), map: null };
        }
        if (/\/src\/data\/games\.json$/.test(cleanId)) {
          const items = JSON.parse(code).map(({ source, tests, ...game }) => ({
            ...game,
            tests: Object.fromEntries(
              Object.entries(tests).map(([res, info]) => [
                res,
                { preset: String(info.preset || '').replace(/\s*ComputerBase/gi, '').trim() || 'Настройки теста' },
              ])
            ),
          }));
          return { code: JSON.stringify(items), map: null };
        }
        return;
      },
    }],
  },
  build: {
    format: 'directory',
  },
});
