// Things shared between stories: the market, and where grandma lives.
import type { Actor } from './cast';
import type { Game } from './game';
import type { Pryvoz } from '../activities/haggle';
import type { CourtyardsApi, Yard } from '@/systems/courtyards/api';
import { save } from './save';
/** «наш двор»: a real Moldavanka yard, Богдана Хмельницького 27, unless the player has pinned grandma's own place.
 *  Only the address is ours; where the table, the arch and the paving are is asked of `courtyards` at runtime. */
const ADDRESS = { street: /Богдана Хмельницького/, number: '27' };
export const YARD = { x: -1631, z: 2471 };
export const grandmaAt = () => save.pins.find((p) => p.kind === 'grandma') ?? YARD;
/** her yard, or the yard around the player's own pin; null until it has loaded */
export function homeYard(g: Game): Yard | null {
  const c = g.ctx.use<CourtyardsApi>('courtyards'), p = grandmaAt(); if (!c) return null;
  if (p !== YARD) return c.at(p.x, p.z);
  const y = c.near(p.x, p.z, 70).find((q) => q.address && ADDRESS.street.test(q.address.street) && q.address.number === ADDRESS.number) ?? c.at(p.x, p.z);
  if (y) { YARD.x = y.center[0]; YARD.z = y.center[2]; } return y;
}
/** where a taxi should stop: in front of the archway */
export const streetOf = () => { const p = grandmaAt(); return p === YARD ? { x: -1654.8, z: 2438.8 } : { x: p.x, z: p.z }; };
/** the top of the table in the yard: where the shopping and the watermelon land */
export function tableTop(g: Game): { x: number; y: number; z: number } | null {
  const y = homeYard(g), t = y?.spots('table')[0]; if (!y || !t) return null; const f = g.ground(t.x, t.z, y.center[1]); return { x: t.x, z: t.z, y: t.y > f + 0.4 ? t.y : f + 0.76 };
}
export const world: { pryvoz: Pryvoz | null; grandma: Actor | null } = { pryvoz: null, grandma: null };
export const GRANDMA = 'Бабушка';
/** she comes out into the yard; there is one grandma, whatever the errand */
export function callGrandma(g: Game) {
  const p = grandmaAt(); if (world.grandma && Math.hypot(world.grandma.p.x - p.x, world.grandma.p.z - p.z) < 12) return world.grandma;
  world.grandma?.remove();
  // beside her table, on the side of the arch, and looking at whoever comes in through it
  const snap = () => {
    const y = homeYard(g); if (!y) return null; const [cx, cy, cz] = y.center, t = y.spots('table')[0], m = y.mouths[0]; let x = cx, z = cz;
    if (t && m) { const l = Math.hypot(m.x - t.x, m.z - t.z) || 1; x = t.x + (m.x - t.x) / l * 1.5; z = t.z + (m.z - t.z) / l * 1.5; }
    return { x, y: g.ground(x, z, cy), z, heading: m ? ((Math.atan2(m.x - x, z - m.z) * 180) / Math.PI + 360) % 360 : 90 };
  };
  return (world.grandma = g.cast.add({ id: 'grandma', who: 'babushka', name: GRANDMA, x: p.x, z: p.z, heading: 'h' in p ? ((p as any).h + 180) % 360 : 90, wait: () => p === YARD && !!g.ctx.use('courtyards') && !homeYard(g), snap: p === YARD ? snap : undefined }));
}
