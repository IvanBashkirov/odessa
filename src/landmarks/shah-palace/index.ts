// Шахський палац (F. Gonsiorovskyi, 1852): English Gothic in pale limestone on the lip of the ravine. Outline from OSM w160454437, whose rounded corners
// are the towers. World-aligned frame, y = 0 the ground before the east front (Hoholia); the plateau falls towards the sea.
import type { GameContext } from '@/core/api';
import { Frame, Mason, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, assemble, edges, nextFrame, outward, shrink, type Op } from '../hist_lib/lib';

const RING = outward((osm as any).w160454437.polygons[0].outer as number[]), STONE = 0xefe0b8, TRIM = 0xf5ecd4, ROOF = 0x7b8385, FL = [5.3, 5.0], TOP = 10.6, BASE = -7, A = 'hist_ashlar';
/** towers read off the rounded corners of the outline: x, z, radius, height */
const TOWERS: [number, number, number, number, number][] = [[-442.7, -318.9, 2.85, 15.6, 8], [-442.6, -288.6, 2.85, 15.6, 8], [-459.6, -298.5, 4.4, 14.2, 12]];
const inTower = (x: number, z: number) => TOWERS.some(([a, c, r]) => Math.hypot(x - a, z - c) < r + 0.35);

async function palace(H: House) {
  const { b, lod } = H; H.trim = TRIM; H.glow = 0xffd896; H.frame = 0x6b5038;
  const goth = (x: number, y: number, w: number, h: number, lights = 2, lit = 0.6): Op => ({ x, y, w, h, k: 'point', rise: w * 0.72, f: lights > 1 ? 'tracery' : 'lead', lights, t: 0.22, tp: 0.08, tc: TRIM, lit });
  await H.rest(); for (const e of edges(RING)) { await H.rest(); if (e.L < 0.3) continue; b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
    const back = e.nx < -0.5 || e.nz < -0.5, h = e.L / 2, tower = inTower(e.a[0], e.a[1]) && inTower(e.b[0], e.b[1]), east = e.nx > 0.95 && e.L > 20, south = e.nz > 0.95 && e.z > -281; if (tower) return;
    const n = e.L < 2.4 ? 0 : Math.max(1, Math.round(e.L / 3.9)), w = e.L / Math.max(1, n), ops: Op[] = [];
    for (let i = 0; i < n; i++) { const x = -h + w * (i + 0.5), ww = Math.min(1.55, w - 1.1); if (ww < 0.5) continue; const mid = (east || south) && Math.abs(x) < 4.75, li = ww > 1 && !back ? 2 : 1; if (!mid) { ops.push(goth(x, 1.3, ww, 3.0, li), goth(x, FL[0] + 0.95, ww, 3.25, li, 0.7)); } if (back && !lod) ops.push({ x, y: -2.4, w: 0.9, h: 1.3, k: 'point', f: 'lead', t: 0, lit: 0.2 }); }
    const mid = east || south; if (south) for (const x of [-2.15, 2.15]) ops.push(goth(x, 1.3, 0.66, 2.7, 1)); if (east) ops.push({ x: 0, y: 1.0, w: 2.6, h: 3.8, k: 'point', rise: 1.5, f: 'tracery', lights: 3, t: 0.3, tc: TRIM, lit: 1 }, { x: 0, y: FL[0] + 0.8, w: 2.9, h: 5.0, k: 'point', rise: 2.0, f: 'tracery', lights: 3, t: 0.34, tc: TRIM, lit: 1 }); if (south) ops.push({ x: 0, y: 0.75, w: 2.0, h: 3.6, k: 'point', rise: 1.3, f: 'door', frame: 0x55361f, t: 0.42, tp: 0.12, tc: TRIM, tc2: 0xdcc795 }, { x: 0, y: FL[0] + 0.8, w: 2.6, h: 4.4, k: 'point', rise: 1.8, f: 'tracery', lights: 3, t: 0.3, tc: TRIM, lit: 1 });
    const gw = 2.9, gt = TOP + 4.4, outer: V2[] = mid ? [[-h, BASE], [h, BASE], [h, TOP], [gw, TOP], [gw, TOP + 1.6], [0, gt], [-gw, TOP + 1.6], [-gw, TOP], [-h, TOP]] : [[-h, BASE], [h, BASE], [h, TOP], [-h, TOP]];
    b.grounded(-1, 2.6, 0.74, () => H.wall(0, 0, 0, 0, 0, ops, { mat: A, c: STONE, depth: 0.4, outer }));
    if (!lod && !back) for (const o of ops) if (o.t && o.y > 0) { const y = o.y + o.h * 0.62, q: Op = { ...o, y, h: o.y + o.h - y }; H.band(q, 0.32, 0.44, 0.17, 0, TRIM); for (const s of [-1, 1]) b.box(o.x + s * (o.w / 2 + 0.38) - 0.13, y - 0.14, 0, o.x + s * (o.w / 2 + 0.38) + 0.13, y + 0.06, 0.2, ''); }
    if (mid) { b.mat('stone', TRIM); for (const s of [-1, 1]) { b.bar([s * (gw + 0.1), TOP + 1.6, 0.02], [0, gt + 0.2, 0.02], 0.42, 0.26); turret(H, s * (gw + 0.35), 0.1, 0.42, FL[0] - 0.8, TOP + 4.0); } b.mat(A, STONE); b.box(-gw, TOP, -0.7, gw, TOP + 1.7, -0.01, 'bs'); b.quad([gw, TOP + 1.6, -0.5], [-gw, TOP + 1.6, -0.5], [0, gt, -0.5], [0, gt, -0.5]); b.mat('stone', TRIM); if (!lod) b.lathe([[0.16, gt + 0.1], [0.2, gt + 0.5], [0.08, gt + 0.7], [0.18, gt + 1.0], [0, gt + 1.5]], 8); }
    for (const s of [-1, 1]) if (e.L > (lod ? 16 : 11) && !inTower(...(s > 0 ? e.a : e.b))) turret(H, s * (h - 0.1), 0.0, 0.62, BASE, TOP + 3.6);
    if (e.L > 1.2) { const runs = mid ? [[h, gw + 0.8], [-gw - 0.8, -h]] : [[h, -h]]; for (const [p, q] of runs) { H.string([p, 0, q, 0], FL[0] - 0.1, 0.3, 0.16); if (!back) H.lombard([p, 0, q, 0], TOP - 0.62, { gap: 0.66, h: 0.55, p: 0.18, point: true }); H.string([p, 0, q, 0], TOP - 0.1, 0.2, 0.24); H.battlements([p, 0.1, q, 0.1], TOP, { c: STONE, w: 0.72 }); } }
    b.mat('granite', 0x96907f); b.box(-h, BASE, 0, h, 0.65, 0.16, 'bn'); b.mat('stone', TRIM); b.quad([-h, 0.65, 0.16], [h, 0.65, 0.16], [h, 0.85, 0], [-h, 0.85, 0]);
  }); }
  await H.rest(); for (const [x, z, r, top, n] of TOWERS) {
    b.at({ x, z }, () => {
      const k = Math.tan(Math.PI / n) * r * 2; for (let i = 0; i < n; i++) b.at({ ry: (i * Math.PI * 2) / n }, () => H.wall(-k / 2, k / 2, BASE, top, r, lod && i % 2 ? [] : [goth(0, 1.5, 0.85, 2.7, 1), goth(0, FL[0] + 1.1, 0.85, 3.0, 1), ...(top > 15 ? [goth(0, 11.9, 0.62, 1.9, 1, 0.3)] : [])], { mat: A, c: STONE, depth: 0.32 }));
      if (lod) { b.mat(A, STONE); H.facet([[r + 0.26, top], [r + 0.26, top + 0.9]], n); return; } b.mat('granite', 0x96907f); H.facet([[r + 0.18, BASE], [r + 0.18, 0.65], [r, 0.9]], n); b.mat('stone', TRIM); for (const [y, p] of [[FL[0] - 0.1, 0.16], [TOP - 0.1, 0.2], [top - 0.35, 0.34]]) H.facet([[r, y], [r + p, y + 0.14], [r + p, y + 0.34], [r, y + 0.42]], n);
      const q: number[] = []; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, R = (r + 0.26) / Math.cos(Math.PI / n); q.push(Math.sin(a) * R, Math.cos(a) * R); } const ring = outward(q); H.battlements(ring, top, { closed: true, c: STONE, w: 0.62, h: 0.7 }); b.mat('tin', ROOF); b.cap([ring], top + 0.1);
      if (!lod && top > 15) { b.mat('paint', 0x3a3f3d); b.bar([0, top, 0], [0, top + 4.2, 0], 0.07); }
    });
  }
  await H.rest(); b.mat('tin', ROOF); b.cap([RING], TOP + 0.05); b.sweep([[-0.9, 0], [-4.4, 1.7]], RING, TOP + 0.05, { closed: true }); b.cap([shrink(RING, 4.4)], TOP + 1.74);
  await H.rest(); if (!lod) for (const [x, z] of [[-452, -308], [-470, -322], [-452, -288]]) { b.mat(A, STONE); H.facet([[0.42, TOP], [0.42, TOP + 4.4]], 8, x, z); H.facet([[0.42, TOP], [0.42, TOP + 4.4]], 8, x + 1, z); b.mat('stone', TRIM); for (const d of [0, 1]) H.facet([[0.42, TOP + 4.2], [0.58, TOP + 4.4], [0.58, TOP + 4.7], [0.3, TOP + 4.8]], 8, x + d, z); }
  // steps to the south door
  const S = edges(RING).find((e) => e.nz > 0.95 && e.z > -281)!; b.at({ x: S.x, z: S.z, ry: S.ry }, () => { b.mat('granite', 0xa9a293); for (let i = 0; i < 5; i++) b.box(-1.5 - i * 0.3, BASE, 0, 1.5 + i * 0.3, 0.75 - i * 0.15, 1.1 + i * 0.36, 'bn'); });
}
/** thin octagonal turret with a stone cap */
function turret(H: House, x: number, z: number, r: number, y0: number, y1: number) { const { b, lod } = H; b.mat(A, STONE); if (lod) H.facet([[r, y0], [r, y1]], 5, x, z); else H.facet([[0.05, y0 - (y0 > 0 ? 1 : 0)], [r, y0], [r, y1]], 8, x, z); b.mat('stone', TRIM); if (!lod) for (const y of [TOP - 0.1, y1 - 0.9]) H.facet([[r, y], [r + 0.12, y + 0.1], [r + 0.12, y + 0.26], [r, y + 0.34]], 8, x, z); H.facet(lod ? [[r + 0.14, y1], [0.03, y1 + 2.1]] : [[r + 0.14, y1], [r + 0.14, y1 + 0.2], [r * 0.7, y1 + 0.7], [0.03, y1 + 2.1]], lod ? 5 : 8, x, z); if (!lod) b.ellipsoid(x, y1 + 2.1, z, 0.11, 0.13, 0.11, 7, 5); }

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const f = new Frame(0, Math.max(ctx.terrain.heightAt(-441, -296), ctx.terrain.heightAt(-453, -278)) + 0.1, 0, 180), full = new Mason('stone', TRIM); await palace(new House(full, 0, rngFor('shah-palace'))); await nextFrame(); const low = new Mason('stone', TRIM); await palace(new House(low, 1, rngFor('shah-palace')));
    const p = new Mason('plaster'); p.prism(shrink(RING, 0.25), BASE, TOP + 1.1); for (const [x, z, r, top, n] of TOWERS) p.lathe([[r, BASE], [r, top + 1]], n, { cx: x, cz: z });
    const V = (x: number, y: number, z: number, i: number, r: number, kind = 'facade') => ({ x, y, z, color: 0xffd6a0, range: r, intensity: i, kind });
    return assemble(ctx, { id: 'shah-palace', f, full, low, proxy: p, statics: [f.poly(RING, BASE, TOP), ...TOWERS.map(([x, z, r]) => f.circle(x, z, r, BASE, TOP))],
      surfaces: [f.surface([-456.6, -279.8, -451.2, -279.8, -451.2, -277.1, -456.6, -277.1], (_x, z) => 0.75 - Math.max(0, Math.min(5, Math.ceil((z + 278.66) / 0.36))) * 0.15, 1.5, 'stone')],
      lamps: [V(-455.7, 3.3, -279, 1, 9, 'bulb'), V(-452, 3.3, -279, 1, 9, 'bulb'), V(-439, 0.8, -297, 1, 20), V(-439, 0.8, -311, 1, 20), V(-449, 0.8, -275, 0.8, 16)],
      signs: [{ t: 'Шахський палац\nархітектор Ф. Гонсіоровський, 1852', style: 'plaque', x: -450.2, y: 2.4, z: -279.72, h: 0.5 }, { t: '2\nвул. Гоголя', style: 'house_number', x: -456.8, y: 2.9, z: -279.46, h: 0.32 }] });
  },
};
export default mod;
