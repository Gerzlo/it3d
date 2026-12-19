import { gpus, cpus } from '../lib/hardware';
import { games } from '../lib/games';

export function GET() {
  const items: [string, string, string, string?][] = [
    ...gpus.map((g): [string, string, string, string] => [g.name, 'Видеокарта', '/gpu/' + g.slug + '/', g.brand]),
    ...cpus.map((c): [string, string, string, string] => [c.name, 'Процессор', '/cpu/' + c.slug + '/', c.brand]),
    ...games.map((g): [string, string, string] => [g.name, 'Игра', '/games/' + g.id + '/']),
  ];
  return new Response(JSON.stringify(items), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
