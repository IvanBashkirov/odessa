// Vorontsov Palace (Boffo, 1826–30) and the Tuscan colonnade over the port, with the two stone lions.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import { Mason, Frame, disposeTree, sculpt, column, placement, entablature, PROFILES, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { ringArea, ringCentroid } from '@/shared/geom';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { classicBuilding, insetRing, type FacadeStyle } from '../primorsky_lib/facade';
import { lion } from '../primorsky_lib/figures';
import { registerLamps } from '../primorsky_lib/parts';

const O = osm as any, ring = (id: number) => O['w' + id].polygons[0].outer as number[];
const cen = (id: number) => ringCentroid(ring(id));
const COLS = [...Array.from({ length: 22 }, (_, i) => 1228947625 + i)].filter((i) => i !== 1228947630 && i !== 1228947643).map(cen);
const PCOLS = Array.from({ length: 15 }, (_, i) => cen(1044305413 + i));
const BASE = ring(1228947643), ROOFED = ring(1228947647);
const WHITE = 0xf5f0e4, WALL = 0xf0e3c2;
const STYLE: FacadeStyle = {
  wall: WALL, trim: WHITE, floors: [5.6, 4.6], bay: 4.1, cornice: 1.5, dentils: true,
  win: [{ w: 1.45, h: 3.1, sill: 0.7, head: 'cornice' }, { w: 1.3, h: 1.9, sill: 1.15 }], roof: { h: 0.5, inset: 1.6, color: 0x9aa09d },
};
/** least-squares circle through the concave side of the stylobate */
function circle(p: V2[]): { x: number; z: number; r: number } {
  const n = p.length, mx = p.reduce((a, q) => a + q[0], 0) / n, mz = p.reduce((a, q) => a + q[1], 0) / n;
  let uu = 0, uv = 0, vv = 0, a = 0, b = 0;
  for (const q of p) { const u = q[0] - mx, v = q[1] - mz, w = u * u + v * v; uu += u * u; uv += u * v; vv += v * v; a += u * w; b += v * w; }
  const d = 2 * (uu * vv - uv * uv), cx = (a * vv - b * uv) / d, cz = (b * uu - a * uv) / d;
  return { x: cx + mx, z: cz + mz, r: Math.hypot(p[0][0] - mx - cx, p[0][1] - mz - cz) };
}
const PTS: V2[] = []; for (let i = 0; i < BASE.length; i += 2) PTS.push([BASE[i], BASE[i + 1]]);
const INNER = circle(PTS.slice(11)); // the surveyed ring lists the 11 outer (sea side) corners first, then the 11 on the concave palace side
const ANG = COLS.map((c) => Math.atan2(c.x - INNER.x, c.z - INNER.z)); // measured from +z
const FLOOR = 1.2, H = 7.2, STEPS = 7, TREAD = 0.36;

function arcPts(r: number, a0: number, a1: number, n: number): number[] { const o: number[] = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; o.push(INNER.x + Math.sin(a) * r, INNER.z + Math.cos(a) * r); } return o; }

function colonnade(b: Mason, lod: 0 | 1) {
  const n = lod ? 14 : 36, rs = COLS.map((c) => Math.hypot(c.x - INNER.x, c.z - INNER.z)), rMid = (Math.min(...rs) + Math.max(...rs)) / 2;
  const ri = Math.min(...rs.filter((r) => r < rMid)) - 0.95, ro = Math.max(...rs.filter((r) => r > rMid)) + 0.95, pad = 1.0;
  // the ends are cut square to the columns: the angular range differs between the two rows
  const U = ANG.map((a) => (a < 0 ? a + Math.PI * 2 : a)), rg = (f: (r: number) => boolean) => { const q = U.filter((_, i) => f(rs[i])), rr = rs.filter(f); return [Math.min(...q), Math.max(...q), rr.reduce((x, y) => x + y, 0) / rr.length]; };
  const I = rg((r) => r < rMid), X = rg((r) => r > rMid), at = (r: number, e: 0 | 1) => I[e] + ((X[e] - I[e]) * (r - I[2])) / (X[2] - I[2]);
  const band = (r0: number, r1: number, p = pad): number[] => { const x = arcPts(r1, at(r1, 0) - p / r1, at(r1, 1) + p / r1, n), y = arcPts(r0, at(r0, 0) - p / r0, at(r0, 1) + p / r0, n), o = x.slice(); for (let i = y.length - 2; i >= 0; i -= 2) o.push(y[i], y[i + 1]); return ringArea(o) > 0 ? o : (() => { const q: number[] = []; for (let i = o.length - 2; i >= 0; i -= 2) q.push(o[i], o[i + 1]); return q; })(); };
  b.mat('ashlar', 0xe0d4b8); b.grounded(0, 1.2, 0.7, () => b.prism(band(ri, ro), -5, FLOOR - 0.16, { top: false }));
  b.mat('paving', 0xb9afa0); b.prism(band(ri - 0.06, ro + 0.06), FLOOR - 0.16, FLOOR);
  b.mat('granite', 0xa8a198); for (let i = 1; i < STEPS; i++) b.prism(band(ri - i * TREAD, ri + 0.05, pad * 0.9), -0.6, FLOOR - (i * FLOOR) / STEPS);
  // entablature: annular beam over both rows
  b.mat('stone', WHITE);
  const beam = band(ri + 0.16, ro - 0.16, pad * 0.8), top = FLOOR + H;
  entablature(b, beam, top, { h: 1.75, proj: 0.5, closed: true, dentils: false });
  b.shade(() => 0.9, () => b.cap([beam], top + 0.02, -1));
  b.prism(insetRing(beam, 0.25), top + 1.7, top + 2.15); b.mat('tin', 0x9aa09d); b.cap([insetRing(beam, 0.3)], top + 2.17, 1);
  return { floor: band(ri, ro), ri, ro, band };
}
function palace(b: Mason, lod: 0 | 1) {
  const rng = rngFor('vorontsov');
  classicBuilding(b, ring(38138387), STYLE, () => 'front', rng, { lod, base: -1.2 });
  classicBuilding(b, ring(1044305431), { ...STYLE, floors: [5.7], cornice: 1.1, roof: { h: 0.2, inset: 0.8, color: 0x9aa09d } }, () => 'front', rng, { lod, base: -1.2 });
  // one-storey colonnaded terrace round the entrance side
  for (const id of [1044305428, 1044305430]) {
    const r = ring(id); b.mat('stone', WHITE); entablature(b, insetRing(r, 0.35), 5.0, { h: 1.35, proj: 0.5, closed: true, dentils: !lod });
    b.shade(() => 0.85, () => b.cap([insetRing(r, 0.35)], 5.02, -1)); b.prism(insetRing(r, 0.4), 6.3, 6.75); b.mat('tiles', 0xb5aa9a); b.cap([insetRing(r, 0.5)], 6.77, 1);
    b.mat('granite', 0x9a958c); b.prism(insetRing(r, -0.45), -1, 0.15); b.prism(insetRing(r, -0.1), 0.1, 0.3);
  }
  // glass lantern over the great hall
  const l = ring(1044305429); b.mat('stone', WHITE); b.prism(l, 11, 12.4); b.mat('glass', 0xffd9a0); const c = ringCentroid(l);
  for (let i = 0; i < l.length; i += 2) { const j = (i + 2) % l.length; b.quad([l[j], 12.42, l[j + 1]], [l[i], 12.42, l[i + 1]], [c.x, 13.8, c.z], [c.x, 13.8, c.z], 0.5); }
}

const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const g1 = ctx.terrain.heightAt(-170, -232), g2 = ctx.terrain.heightAt(-190, -292);
    const P = new Frame(0, g1, 0, 180), C = new Frame(0, g2, 0, 180), object = new THREE.Group(), low = new THREE.Group();
    const p = new Mason(); palace(p, 0); object.add(p.build(ctx, { frame: P, name: 'vorontsov-palace' }));
    const pl = new Mason(); palace(pl, 1);
    for (const q of PCOLS) pl.mat('stone', WHITE).lathe([[0.4, 0.2], [0.34, 5]], 6, { cx: q.x, cz: q.z }); low.add(pl.build(ctx, { frame: P, name: 'palace-low', shadow: false }));
    const c = new Mason(); const info = colonnade(c, 0); object.add(c.build(ctx, { frame: C, name: 'colonnade' }));
    const cl = new Mason(); colonnade(cl, 1); for (const q of COLS) cl.mat('stone', WHITE).lathe([[0.52, FLOOR], [0.5, FLOOR + 3], [0.42, FLOOR + H]], 8, { cx: q.x, cz: q.z }); low.add(cl.build(ctx, { frame: C, name: 'colonnade-low', shadow: false }));
    const tc = new Mason('stone', WHITE); column(tc, 'tuscan', { H, D: 0.98, segs: 26 });
    object.add(tc.buildInstanced(ctx, COLS.map((q, i) => placement({ x: q.x, y: FLOOR, z: q.z, ry: ANG[i] })), { frame: C, name: 'colonnade-columns' }));
    const pc = new Mason('stone', WHITE); column(pc, 'doric', { H: 4.72, D: 0.62, segs: 20 });
    object.add(pc.buildInstanced(ctx, PCOLS.map((q) => placement({ x: q.x, y: 0.3, z: q.z, ry: 0.14 })), { frame: P, name: 'palace-columns' }));

    // lions guarding the gate, facing the visitor who comes from the colonnade
    const lm = new Mason(), li = lion(), lions = [O.n4368544631, O.n4368544632], statics: StaticShape[] = [];
    lm.mat('stone', 0xe9e2d2); lm.block(0, 0, 0, 1.25, 0.2, 2.5, 0.03); lm.block(0, 0.2, 0, 1.05, 0.95, 2.25, 0.03); lm.sweep(PROFILES.cornice(0.16, 0.1), [-0.52, -1.12, 0.52, -1.12, 0.52, 1.12, -0.52, 1.12], 1.0, { closed: true }); lm.block(0, 1.16, 0, 1.05, 0.08, 2.2, 0.02);
    lm.mat('marble', 0xddd6c6); lm.at({ y: 1.24, z: -0.08 }, () => { sculpt(lm, li.f, li.bounds, 0.032); });
    const LF = (n: any, h: number) => new Frame(n.x, ctx.terrain.heightAt(n.x, n.z), n.z, h);
    object.add(lm.buildInstanced(ctx, lions.map((n) => LF(n, 353).matrix), { name: 'lions' }));
    for (const n of lions) statics.push(LF(n, 353).rect(-0.6, -1.2, 0.6, 1.2, 0, 2, 'stone'));

    const abs = (r: number[], y0: number, y1: number, g: number, tag: string): StaticShape => ({ kind: 'poly', ring: r, y0: g + y0, y1: g + y1, tag });
    statics.push(abs(ring(38138387), -2, 11.5, g1, 'building'), abs(ring(1044305431), -2, 7, g1, 'building'));
    for (const q of PCOLS) statics.push({ kind: 'circle', x: q.x, z: q.z, r: 0.42, y0: g1, y1: g1 + 5, tag: 'stone' });
    for (const q of COLS) statics.push({ kind: 'circle', x: q.x, z: q.z, r: 0.6, y0: g2, y1: g2 + 9, tag: 'stone' });
    const stepTop = (x: number, z: number) => { const d = info.ri - Math.hypot(x - INNER.x, z - INNER.z); return g2 + (d <= 0 ? FLOOR : FLOOR - (Math.min(STEPS - 1, Math.ceil(d / TREAD)) * FLOOR) / STEPS); };
    const surfaces = [{ ring: info.band(info.ri - (STEPS - 1) * TREAD, info.ro), heightAt: stepTop, thickness: 6, tag: 'stone' }, ...[1044305428, 1044305430].map((id) => ({ ring: insetRing(ring(id), -0.1), heightAt: () => g1 + 0.3, thickness: 1, tag: 'stone' }))];
    const mid = COLS.map((q) => ({ x: q.x, z: q.z })).filter((_, i) => i % 4 === 0);
    const undo = registerLamps(ctx, 'landmark:vorontsov', [...mid.map((q) => ({ x: q.x + (INNER.x - q.x) * 0.14, y: g2 + FLOOR + 0.6, z: q.z + (INNER.z - q.z) * 0.14, color: 0xffd9a8, range: 13, intensity: 0.8, kind: 'facade' })), ...PCOLS.filter((_, i) => i % 4 === 1).map((q) => ({ x: q.x, y: g1 + 4.4, z: q.z + 1.2, color: 0xffcf98, range: 12, intensity: 0.7, kind: 'facade' }))]);
    return { object, low, collision: { statics, surfaces }, dispose() { undo(); disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
void ROOFED;
