// Археологічний музей (F. Gonsiorovskyi, 1883): one tall classicist storey on a podium, six-column portico, and Laocoön in the round bed in front.
// Outline and height (15 m) from OSM w160116249, door n3903490668, statue n3903490661. Local frame: +z = the portico (west), y = 0 the paving before it.
import type { GameContext } from '@/core/api';
import { Frame, Mason, entablature, pediment, sculpt, type LandmarkModule } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, figures, apron, assemble, edges, nextFrame, outward, rectRing, shrink, type Op } from '../hist_lib/lib';
import { laocoon } from './laocoon';

const WALL = 0xecd698, TRIM = 0xf6f0e0, ROOF = 0x8c9694, FLOOR = 1.35, BODY = 10.4, ENT = 1.6, BASE = -5, PX = 6.9, PZ = -4.6, STEPS = 9, TREAD = 0.34;
const COLS = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((i) => -0.15 + i * 2.52);

async function museum(H: House, ring: number[]) {
  const { b, lod } = H; H.trim = TRIM; H.glow = 0xffd896; H.frame = 0x7a5a3e;
  // the portico is open: the body runs straight behind it
  const body = (() => { const o: number[] = []; for (let i = 0; i < ring.length; i += 2) { const x = ring[i], z = ring[i + 1]; if (z > -1 && Math.abs(x) < 7.5) { if (Math.abs(x) > 1) o.push(x, PZ); } else o.push(x, z); } return outward(o); })();
  await H.rest(); for (const e of edges(body)) { await H.rest(); if (e.L < 0.3) continue; b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
    const h = e.L / 2, porch = e.nz > 0.9 && Math.abs(e.x) < 5 && e.z > -6, front = e.nz > 0.9 && e.z > -8, n = Math.round(e.L / 3.9), ops: Op[] = [];
    if (porch) { ops.push({ x: 0, y: FLOOR, w: 2.1, h: 4.5, f: 'door', frame: 0x54351f, t: 0.32, tp: 0.1, head: 'pediment' }); for (const x of [-4.4, 4.4]) ops.push({ x, y: 3.1, w: 1.6, h: 3.9, t: 0.24, head: 'cornice', rows: 3, lit: 0.8 }); }
    else if (e.L > 3) for (let i = 0; i < n; i++) { const x = -h + (e.L / n) * (i + 0.5); ops.push({ x, y: 3.1, w: 1.7, h: 4.2, k: 'round', t: 0.26, key: true, head: undefined, rows: 3, lit: 0.6 }); if (!front) ops.push({ x, y: -1.4, w: 1.2, h: 1.3, k: 'seg', rise: 0.2, t: 0, f: 'lead', lit: 0.3 }); }
    H.wall(-h, h, BASE, FLOOR, 0, ops.filter((o) => o.y < FLOOR && o.f === 'lead'), { mat: 'hist_ashlar', c: 0xd9ccab, depth: 0.4 }); b.shade((_x, y) => (y > BODY - 0.8 ? 0.84 : 1), () => H.wall(-h, h, FLOOR, BODY, 0, ops.filter((o) => o.y >= FLOOR), { mat: 'plaster', c: WALL, depth: 0.42 }));
    if (!lod && e.L > 3 && !porch) for (let i = 0; i <= n; i++) if (!front && e.nz < 0.5 && Math.abs(e.nx) < 0.5) { b.mat('stone', TRIM); const x = Math.max(-h + 0.4, Math.min(h - 0.4, -h + (e.L / n) * i)); b.box(x - 0.33, FLOOR, 0, x + 0.33, BODY, 0.14, 'bt'); } else H.col('corinthian', Math.max(-h + 0.4, Math.min(h - 0.4, -h + (e.L / n) * i)), FLOOR, 0, BODY - FLOOR, 0.66, { pilaster: true, depth: 0.15 });
  }); }
  await H.rest(); b.mat('granite', 0x918d85); b.sweep([[0.14, BASE], [0.14, FLOOR - 0.25], [0, FLOOR]], body, 0, { closed: true });
  const full = outward([...ring]); b.mat('stone', TRIM); if (lod) H.cornice(full, BODY, ENT, 0.8, { closed: true }); else entablature(b, full, BODY, { h: ENT, proj: 0.8, closed: true, dentils: true });
  const y1 = BODY + ENT; b.mat('stone', TRIM); b.cap([full], BODY + 0.02, -1); b.mat('tin', ROOF); b.cap([full], y1);
  // attic of the great hall and its roof
  const hall = rectRing(-13.6, -28.2, 8.2, -6.2); b.mat('plaster', WALL); b.sweep([[0, 0], [0, 1.6]], hall, y1, { closed: true }); H.cornice(hall, y1 + 1.4, 0.5, 0.35, { closed: true }); H.tinRoof(hall, y1 + 1.86, 0.3, 7, 1.7, ROOF); H.tinRoof(rectRing(9.4, -36.8, 16.6, -5), y1, 0.4, 3, 1.2, ROOF);
  // portico
  await H.rest(); b.mat('granite', 0xa8a196); b.box(-PX - 0.35, BASE, PZ, PX + 0.05, FLOOR, 0.3, 'bnt'); b.mat('tiles', 0xc8bea9); b.cap([rectRing(-PX - 0.35, PZ, PX + 0.05, 0.3)], FLOOR);
  await H.rest(); b.mat('granite', 0xaea79b); for (let i = 1; i < STEPS; i++) b.box(-5.6, BASE, 0, 5.3, FLOOR - (i * FLOOR) / STEPS, 0.3 + i * TREAD, 'bn'); for (const x of [-6.35, 6.0]) { b.box(x - 0.7, BASE, 0.2, x + 0.7, FLOOR, 0.3 + STEPS * TREAD + 0.2, 'b'); b.mat('stone', TRIM); b.box(x - 0.78, FLOOR, 0.1, x + 0.78, FLOOR + 0.16, 0.3 + STEPS * TREAD + 0.28, ''); b.mat('granite', 0xaea79b); }
  await H.rest(); for (const x of COLS) H.col('corinthian', x, FLOOR, -0.62, BODY - FLOOR, 0.92, { segs: 14, flutes: lod ? undefined : 12 }); for (const x of [COLS[0], COLS[5]]) H.col('corinthian', x, FLOOR, PZ, BODY - FLOOR, 0.86, { pilaster: true, depth: 0.2 });
  await H.rest(); b.mat('stone', TRIM); pediment(b, y1, 0.02, PX * 2 + 0.2, 2.9, 8, { t: 0.5, proj: 0.7, roof: 'tin', roofColor: ROOF, dentils: !lod });
  await H.rest(); b.mat('stone', TRIM); b.box(-0.4, y1 + 2.1, -0.4, 0.4, y1 + 3.15, 0.78, ''); b.box(-0.48, y1 + 3.15, -0.48, 0.48, y1 + 3.27, 0.86, '');
  await H.rest(); if (!lod) { b.mat('stone', 0xefe4c6); b.at({ y: y1 + 1.25, z: -0.32 }, () => { b.at({ rx: Math.PI / 2 }, () => b.lathe([[0.62, 0], [0.62, 0.12], [0.5, 0.16], [0.46, 0.08], [0, 0.08]], 20)); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.ellipsoid(s * (0.95 + i * 0.42), -0.3 - i * 0.07, 0.05, 0.27, 0.13 - i * 0.012, 0.07, 8, 5); }); }
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    await figures();
    const ox = 212.7, oz = 328.2, f0 = new Frame(ox, 0, oz, 274), g = f0.toWorld(0, 4), f = new Frame(ox, ctx.terrain.heightAt(g.x, g.z) + 0.08, oz, 274), ring = outward(f.ringLocal((osm as any).w160116249.polygons[0].outer));
    const full = new Mason('stone', TRIM); await museum(new House(full, 0, rngFor('archaeology')), ring); await nextFrame(); const low = new Mason('stone', TRIM); await museum(new House(low, 1, rngFor('archaeology')), ring);
    const pave = apron(ctx, full, f, -15, -5.5, 17, 11.5, 0xb9ad98);
    // Laocoön in his flower bed
    const st = (osm as any).n3903490661, F = new Frame(st.x, ctx.terrain.heightAt(st.x, st.z), st.z, 274), L = f.toLocal(st.x, st.z), dy = F.y - f.y, A = laocoon();
    for (const [b, lod] of [[full, 0], [low, 1]] as const) b.at({ x: L.x, y: dy, z: L.z }, () => {
      b.mat('granite', 0xa09a90); b.lathe([[3.1, -0.5], [3.1, 0.34], [2.8, 0.34], [2.8, 0.1]], lod ? 10 : 36); b.mat('paint', 0x5b4634); b.lathe([[2.8, 0.2], [0, 0.34]], 16);
      b.mat('granite', 0xb4aea3); b.block(0, 0, 0, 2.9, 0.42, 1.7, 0.05); b.mat('marble', 0xe4ddcf); b.block(0, 0.42, 0, 2.55, 0.24, 1.36, 0.06); b.block(0, 0.66, 0, 2.3, 1.0, 1.12, 0.02); b.block(0, 1.66, 0, 2.6, 0.2, 1.36, 0.06, true); b.mat('marble', 0xf0ebe0);
      if (lod) { b.lathe([[0.7, 1.86], [0.5, 3], [0.15, 3.8]], 6); return; } b.at({ y: 1.98 }, () => { sculpt(b, A.f, A.bounds, 0.036); });
      const r = rngFor('laocoon-bed'); for (let i = 0; i < 130; i++) { const a = r() * 6.283, q = 1.75 + r() * 0.95, x = Math.sin(a) * q, z = Math.cos(a) * q; if (Math.abs(x) < 1.6 && Math.abs(z) < 1.0) continue; const s = 0.09 + r() * 0.07; b.mat('paint', 0x55753e); b.ellipsoid(x, 0.3, z, s * 1.3, s, s * 1.3, 5, 3); b.color([0xd8483a, 0xf0d35a, 0xf2ece0, 0xd0567e][Math.floor(q * 8) % 4]); b.ellipsoid(x, 0.36 + s * 0.7, z, s * 0.62, s * 0.45, s * 0.62, 5, 3); }
    });
    const p = new Mason('plaster'); p.prism(shrink(rectRing(-14.6, -29.6, 8.7, PZ), 0.2), BASE, BODY + ENT); p.prism(rectRing(8.6, -40.5, 17, -4), BASE, BODY + ENT); p.lathe([[6.1, BASE], [6.1, BODY + ENT]], 12, { cx: -15.4, cz: -18 }); p.prism(rectRing(-13.4, -28, 8, -6.4), BODY + ENT, BODY + ENT + 2.8); p.box(-PX, BODY, PZ, PX - 0.3, BODY + ENT, -0.1, ''); p.quad([-PX, BODY + ENT, -0.2], [PX, BODY + ENT, -0.2], [0, BODY + ENT + 2.8, -0.2], [0, BODY + ENT + 2.8, -0.2]); for (const x of COLS) p.lathe([[0.42, 0], [0.4, BODY]], 6, { cx: x, cz: -0.62 }); p.box(-PX, BASE, PZ, PX, FLOOR, 0.3); p.box(L.x - 1.1, dy, L.z - 0.5, L.x + 1.1, dy + 1.8, L.z + 0.5); p.lathe([[0.75, dy + 1.8], [0.45, dy + 3.2], [0.1, dy + 3.9]], 6, { cx: L.x, cz: L.z });
    const V = (x: number, y: number, z: number, i: number, r: number, kind = 'facade') => ({ x, y, z, color: 0xffd8a4, range: r, intensity: i, kind });
    return assemble(ctx, { id: 'archaeology', f, full, low, proxy: p,
      statics: [f.poly(ring.reduce<number[]>((o, _v, i) => (i % 2 ? o : [...o, ring[i], ring[i + 1] > -1 && Math.abs(ring[i]) < 7.5 ? PZ : ring[i + 1]]), []), BASE, BODY), ...COLS.map((x) => f.circle(x, -0.62, 0.52, FLOOR, BODY, 'stone')), f.rect(-7.05, 0.2, -5.65, 3.6, BASE, FLOOR + 0.1, 'stone'), f.rect(5.3, 0.2, 6.7, 3.6, BASE, FLOOR + 0.1, 'stone'), F.circle(0, 0, 1.55, 0, 4, 'stone'), F.circle(0, 0, 3.1, -0.5, 0.34, 'stone')],
      surfaces: [pave, f.surface([-PX - 0.35, PZ, PX, PZ, PX, 0.3 + STEPS * TREAD, -PX - 0.35, 0.3 + STEPS * TREAD], (_x, z) => FLOOR - (Math.max(0, Math.min(STEPS, Math.ceil((z - 0.3) / TREAD))) * FLOOR) / STEPS, 1.2, 'stone')],
      lamps: [V(-4.5, 5.5, -3, 0.9, 11, 'bulb'), V(4.5, 5.5, -3, 0.9, 11, 'bulb'), V(-9.5, 0.5, 3, 0.9, 18), V(9.5, 0.5, 3, 0.9, 18), V(L.x - 2.2, dy + 0.7, L.z + 2, 0.9, 8), V(L.x + 2.2, dy + 0.7, L.z + 2, 0.9, 8)],
      signs: [{ t: 'Одеський археологічний музей\nНАН України', style: 'plaque', x: -2.1, y: 3.2, z: PZ + 0.06, h: 0.62, w: 0.95 }, { t: '4\nвул. Ланжеронівська', style: 'house_number', x: 2.1, y: 3.4, z: PZ + 0.06, h: 0.32 }, { t: 'Лаокоон', style: 'plaque', x: L.x, y: dy + 1.15, z: L.z + 0.575, h: 0.22 }] });
  },
};
export default mod;
