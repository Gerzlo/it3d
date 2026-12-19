import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://it3d-pc.ru',
  output: 'static',
  // Срезы магазина и заметки редакции нужны локальным скриптам.
  // Исключаем эти поля до сборки, чтобы они не попали в клиентский JS.
  vite: {
    plugins: [{
      name: 'it3d-public-data',
      enforce: 'pre',
      transform(code, id) {
        if (!/\/src\/data\/(gpus|cpus)\.json$/.test(id)) return;
        const items = JSON.parse(code).map(({ dns, verdict, benchmarkNote, pros, cons, gamingIndex, multiIndex, ...item }) => item);
        return { code: JSON.stringify(items), map: null };
      },
    }],
  },
  build: {
    format: 'directory',
  },
});
