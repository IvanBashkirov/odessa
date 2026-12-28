// Three things worth doing from where the player stands, different in kind: a game, a person, a place.
import type { PropsApi } from '@/systems/props/api';
import type { Game } from './core/game';
import { headingTo } from './core/game';
import { save } from './core/save';
import { L, tx } from './core/text';
import { inAlbum, sombre } from './discoveries';

const PERSON = new Set(['semki', 'bench', 'market', 'glasses', 'melon', 'cats']), PLACE = new Set(['promenade', 'beach', 'walkhome', 'tram5']);
export interface Near { id: string; title: string; text: string; x: number; z: number; d: number; h: number; start?: string }
export function nearby(g: Game): Near[] {
  const q = g.pos, all: (Near & { k: 'game' | 'person' | 'place'; w: number })[] = [], add = (k: 'game' | 'person' | 'place', id: string, title: string, text: string, p: { x: number; z: number }, w: number, start?: string) => { const d = Math.hypot(p.x - q.x, p.z - q.z); all.push({ k, id, title, text, x: p.x, z: p.z, d, h: headingTo(q, p), start, w: d + w }); };
  for (const a of g.acts) { if (a.id === 'opening' && save.acts.opening?.n || g.run?.id === a.id || (a.open && !a.open(g))) continue; add(PERSON.has(a.id) ? 'person' : PLACE.has(a.id) ? 'place' : 'game', `a:${a.id}`, L(a.name), L(a.blurb), a.at(g), (save.acts[a.id]?.n ?? 0) * 900, a.id); }
  const l = g.ctx.settings.lang; for (const p of g.gaz?.places ?? []) { if (p.auto || p.gone || save.found[p.id] || !inAlbum(p) || sombre(p) || /hospital|factory|station_bus|cemetery/.test(p.type)) continue; const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < 3500) add('place', `p:${p.id}`, l === 'en' ? p.en || p.uk : l === 'ru' ? p.ru || p.uk : p.uk, L(tx('A postcard you do not have yet. Walk up and look at it.', 'Листівка, якої у вас ще нема. Підійдіть і подивіться.', 'Открытка, которой у вас ещё нет. Подойдите и посмотрите.')), p, (p.rank - 1) * 320); }
  for (const v of g.ctx.use<PropsApi>('props')?.vendorsNear(q.x, q.z, 220) ?? []) { if (v.kind !== 'kvass' && v.kind !== 'icecream') continue; const kv = v.kind === 'kvass'; add('person', `v:${v.id}`, L(kv ? tx('Cold kvass', 'Холодний квас', 'Холодный квас') : tx('Ice cream in a wafer cup', 'Пломбір у стаканчику', 'Пломбир в стаканчике')), L(tx('It is August. You have hryvnias in your pocket. Draw your own conclusions.', 'Серпень. У кишені гривні. Робіть висновки.', 'Август. В кармане гривны. Делайте выводы.')), v.customer, 40); }
  all.sort((a, b) => a.w - b.w); const out: Near[] = [], pick = (f: (n: (typeof all)[0]) => boolean) => { const n = all.find((e) => !out.includes(e) && f(e)); if (n) out.push(n); };
for (const k of ['game', 'person', 'place'] as const) pick((n) => n.k === k); while (out.length < 3 && out.length < all.length) pick(() => true); return out.sort((a, b) => a.d - b.d);
}
