import type { APIRoute } from 'astro';
import { gpus, cpus } from '../lib/hardware';
import { games } from '../lib/games';
import { popularGpuPairs, popularCpuPairs } from '../lib/utils';

export const GET: APIRoute = ({ site }) => {
  const origin = site ? site.origin : 'https://it3d-pc.ru';
  const paths = [
    '/',
    '/compare/',
    '/gpu/',
    '/cpu/',
    '/games/',
    '/calculator/',
    '/method/',
    ...gpus.map(g => `/gpu/${g.slug}/`),
    ...cpus.map(c => `/cpu/${c.slug}/`),
    ...games.map(g => `/games/${g.id}/`),
    ...popularGpuPairs.map(([a, b]) => `/compare/${a}-vs-${b}/`),
    ...popularCpuPairs.map(([a, b]) => `/compare/${a}-vs-${b}/`),
  ];

  const unique = [...new Set(paths)];
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    unique.map(p => `  <url><loc>${origin}${p}</loc></url>`).join('\n') +
    '\n</urlset>\n';

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
