// What gives a yard its people: who hangs washing, waters, sweeps, calls the children in, where a child rides round and round;
// the wireless on a kitchen sill, pots on the stairs. Own dice, so that nothing already furnished moves.
import { pick, range, rngFor } from '../../../src/shared/rng.ts';
import { ITEM_NAMES, ITEMS } from '../../../src/systems/courtyards/items.ts';
import { C, inYard } from './detect.ts';
import { T } from './world.ts';
import type { Comp } from './compose.ts';

const D = Math.PI / 180;
export function lifeSpots(c: Comp) {
  const { rec, y } = c, r = rngFor('yard-life', Math.round(y.cx * 2), Math.round(y.cz * 2)), k = y.cells, soviet = (y.kind as string) === 'soviet';
  // flower pots down the stairs, on the gallery side of the treads
  for (const s of rec.S ?? []) { const l = Math.hypot(s[4] - s[2], s[5] - s[3]) / 100, n = Math.round(l / 0.27), rise = (s[1] - s[7]) / 100 / n; if (n < 6) continue; const ux = (s[4] - s[2]) / 100 / l, uz = (s[5] - s[3]) / 100 / l; let g = (rec.G ?? []).find((g) => g[0] === s[0] && Math.abs(g[1] - s[1]) < 30); g ??= rec.G?.[0]; if (!g) continue; const nx = g[8] / 1000, nz = g[9] / 1000; if (Math.abs(nx * ux + nz * uz) > 0.2) continue; const e = -(s[6] / 200 - 0.17), yaw = Math.atan2(nx, nz); for (let i = 2; i < n - 1; i += 2 + Math.floor(r() * 3)) { if (r() < 0.25) continue; const u = (i + 0.5) * 0.27; c.put('pot', c.ox + s[2] / 100 + ux * u + nx * e, c.oz + s[3] / 100 + uz * u + nz * e, s[1] / 100 - (i + 1) * rise, yaw + r() * 6, { ref: s[0], t: pick(r, [24, 25, 26, 27, 28]), s: Math.floor(r() * 256) }); } }
  // somebody waters the beds, from the side one can stand on
  { const beds = rec.o.filter((o) => /brickbed|bathbed|tyrebed|oleander/.test(ITEM_NAMES[o[0]])); for (let t = 0; t < 14 && beds.length && (rec.s.water?.length ?? 0) < 2; t++) { const o = pick(r, beds), d = ITEMS[ITEM_NAMES[o[0]]].d / 2 + 0.42, a = (o[4] / 10) * D + (r() < 0.5 ? 0 : Math.PI), x = c.ox + o[1] / 100 + Math.sin(a) * d, z = c.oz + o[2] / 100 + Math.cos(a) * d; if (c.free(x, z, 0, 0.45, 0.45, 1)) c.spot('water', x, z, 0, -1, a + Math.PI); } }
  // the broom
  for (let t = 0; t < 40 && !rec.s.sweep; t++) { const i = Math.floor(r() * k.d.length); if (!k.d[i] || c.df[i] < 1.2 || c.df[i] > 3) continue; const x = k.x0 + ((i % k.w) + 0.5) * C, z = k.z0 + (Math.floor(i / k.w) + 0.5) * C; if (c.free(x, z, 0, 1.3, 1.3, 1)) c.spot('sweep', x, z, 0, -1, r() * 6.28); }
  // calling from the rail
  for (const g of [...(rec.G ?? [])].sort(() => r() - 0.5).slice(0, 2)) { const t = range(r, 0.3, 0.7), nx = g[8] / 1000, nz = g[9] / 1000, x = c.ox + (g[4] + (g[6] - g[4]) * t) / 100 + nx, z = c.oz + (g[5] + (g[7] - g[5]) * t) / 100 + nz; if ((rec.s.window ?? []).some((w) => Math.hypot(w[0] / 100 + c.ox - x, w[1] / 100 + c.oz - z) < 1)) continue; c.spot('call', x, z, g[1] / 100, g[0], Math.atan2(nx, nz)); }
  // round and round on the bicycle: the widest free ring (extra = radius, cm)
  { let b: number[] | null = null; for (let t = 0; t < 160; t++) { const i = Math.floor(r() * k.d.length); if (!k.d[i] || c.df[i] < 2.1) continue; const x = k.x0 + ((i % k.w) + 0.5) * C, z = k.z0 + (Math.floor(i / k.w) + 0.5) * C; for (let R = Math.min(soviet ? 3.6 : 4.4, c.df[i] - 0.7); R >= 1.4; R -= 0.4) { if (b && R <= b[2]) break; let ok = true; for (let a = 0; a < 6.28 && ok; a += 0.5 / R) if (!c.free(x + Math.cos(a) * R, z + Math.sin(a) * R, 0, 0.5, 0.5, 1)) ok = false; if (ok) { b = [x, z, R]; break; } } } if (b) c.spot('ride', b[0], b[1], 0, -1, 0, Math.round(b[2] * 100)); }
  void T; void inYard;
}
