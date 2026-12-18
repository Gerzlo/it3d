import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://it3d-pc.ru',
  output: 'static',
  build: {
    format: 'directory',
  },
});
