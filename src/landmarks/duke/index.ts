// The Duke de Richelieu, his square, and the two semicircular buildings that frame the view down the Potemkin Stairs.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import { Mason, Frame, disposeTree, sculpt, balustrade, castIronLamp, PROFILES, type LandmarkModule, type V3 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { dukeFrame, halfWidth, BRONZE, IRON, LIME, TRIM } from '../primorsky_lib/site';
import { classicBuilding, type FacadeStyle } from '../primorsky_lib/facade';
import { duke } from '../primorsky_lib/figures';
import { balusters, chain, plaque, registerLamps } from '../primorsky_lib/parts';

const PINK = 0xa58c82;
const RINGS = ['w160105824', 'w38141283'].map((k) => (osm as any)[k].polygons[0].outer as number[]);
const STYLE: FacadeStyle = {
  wall: 0xecca92, trim: TRIM, floors: [4.3, 4.7, 3.5], bay: 3.35, rustic: true, cornice: 1.35, dentils: true,
  order: { kind: 'corinthian', from: 1, w: 0.62 },
  win: [{ w: 1.35, h: 2.55, sill: 0.95, arch: true, keystone: true }, { w: 1.3, h: 2.75, sill: 0.8, head: 'cornice' }, { w: 1.25, h: 1.75, sill: 0.75 }],
  roof: { h: 2.3, inset: 4.6, color: 0x8d9593 }, attic: 0.75,
};

/** shallow bas-relief panel in the xy plane, facing +z */
function relief(b: Mason, w: number, h: number, seed: number) {
  const rng = rngFor('relief', seed), fig: { x: number; r: number; lean: number; s: number }[] = [];
  for (let i = 0; i < 4; i++) fig.push({ x: -w * 0.36 + (i * w * 0.72) / 3 + (rng() - 0.5) * 0.06, r: 0.052 + rng() * 0.012, lean: (rng() - 0.5) * 0.35, s: 0.82 + rng() * 0.12 });
  const H = (x: number, y: number) => {
    let d = 0; const Y = y / h + 0.5;
    for (const f of fig) { const cx = f.x + f.lean * (Y - 0.4) * 0.3, body = Y < f.s - 0.16 ? f.r * (1.25 - 0.5 * Math.sin(Y * 3.6)) : 0, dx = (x - cx) / (body || 1); if (body && Math.abs(dx) < 1) d = Math.max(d, Math.sqrt(1 - dx * dx) * 0.045 + 0.005 * Math.sin(dx * 14)); const hd = Math.hypot(x - cx, (Y - f.s + 0.07) * h) / 0.042; if (hd < 1) d = Math.max(d, Math.sqrt(1 - hd * hd) * 0.045);
      const ax = x - cx - (Y - 0.62) * 0.35, ay = Math.abs(Y - 0.62); if (ay < 0.12 && Math.abs(ax - 0.06) < 0.022) d = Math.max(d, 0.03); }
    return d + (Y < 0.06 ? 0.025 : 0);
  };
  const rows: V3[][] = []; const nx = 44, ny = 28;
  for (let j = 0; j <= ny; j++) rows.push(Array.from({ length: nx + 1 }, (_, i) => { const x = -w / 2 + (w * i) / nx, y = -h / 2 + (h * j) / ny; return [x, y, H(x, y)] as V3; }));
  b.grid(rows);
  for (const [x0, y0, x1, y1] of [[-w / 2 - 0.05, -h / 2 - 0.05, w / 2 + 0.05, -h / 2], [-w / 2 - 0.05, h / 2, w / 2 + 0.05, h / 2 + 0.05], [-w / 2 - 0.05, -h / 2, -w / 2, h / 2], [w / 2, -h / 2, w / 2 + 0.05, h / 2]]) b.box(x0, y0, -0.02, x1, y1, 0.055, '');
}

function monument(b: Mason, cell: number) {
  const fine = cell < 0.03;
  b.mat('granite', 0x9a9389); b.grounded(0, 0.4, 0.7, () => { b.block(0, 0, 0, 5.3, 0.16, 5.3, 0.03); });
  b.mat('polished', PINK);
  b.grounded(0.16, 0.8, 0.62, () => { b.block(0, 0.16, 0, 3.1, 0.34, 3.1, 0.04); b.block(0, 0.5, 0, 2.62, 0.32, 2.62, 0.04); b.block(0, 0.82, 0, 2.2, 0.3, 2.2, 0.04); });
  const sq = (h: number) => [-h, -h, h, -h, h, h, -h, h];
  b.sweep(PROFILES.base(0.2, 0.13), sq(0.9), 1.12, { closed: true });
  b.box(-0.9, 1.12, -0.9, 0.9, 3.2, 0.9, 'bt');
  b.sweep(PROFILES.cornice(0.3, 0.24), sq(0.9), 3.1, { closed: true });
  b.block(0, 3.4, 0, 1.75, 0.3, 1.75, 0.04); b.block(0, 3.7, 0, 1.25, 0.16, 1.25, 0.03);
  if (fine) {
    b.mat('brass', 0x9c7a3c);
    [Math.PI / 2, Math.PI, -Math.PI / 2].forEach((ry, i) => b.at({ ry }, () => b.at({ y: 2.18, z: 0.905 }, () => relief(b, 1.25, 0.82, i))));
    // the shell of 1854: iron patch with a cannonball on the corner of the plinth
    b.mat('iron', 0x3c3a38); b.at({ x: -1.1, y: 0.98, z: 0.72, ry: -Math.PI / 2 }, () => { b.box(-0.2, -0.13, -0.02, 0.2, 0.13, 0.02, ''); b.ellipsoid(0, 0, 0.02, 0.09, 0.09, 0.06, 10, 6); });
    // chain fence
    const P = 2.45, posts: V3[] = [];
    for (const [x, z] of [[-P, -P], [0, -P], [P, -P], [P, 0], [P, P], [0, P], [-P, P], [-P, 0]]) posts.push([x, 0.16, z]);
    b.mat('iron', IRON);
    for (const p of posts) b.lathe([[0.11, 0], [0.11, 0.06], [0.06, 0.1], [0.05, 0.55], [0.075, 0.58], [0.075, 0.63], [0.05, 0.66], [0.07, 0.73], [0.045, 0.8], [0, 0.84]], 10, { cx: p[0], cz: p[2], y: p[1] });
    for (let i = 0; i < 8; i++) { const a = posts[i], c = posts[(i + 1) % 8]; chain(b, [a[0], 0.78, a[2]], [c[0], 0.78, c[2]], 0.24); }
  }
  b.at({ y: 3.86 }, () => { b.mat('granite', 0x5c5a52); b.block(0, 0, 0, 0.72, 0.07, 0.72, 0.01); b.mat('bronze', BRONZE); const d = duke(); b.at({ y: 0.07 }, () => { sculpt(b, d.f, d.bounds, cell); }); });
}

function buildings(b: Mason, lod: 0 | 1, F: Frame) {
  RINGS.forEach((r, k) => {
    classicBuilding(b, r, STYLE, (_i, L, a, c) => {
      const m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], n = [(c[1] - a[1]) / L, -(c[0] - a[0]) / L], p = F.toLocal(m[0] + n[0] * 3, m[1] + n[1] * 3), q = F.toLocal(m[0], m[1]);
      const party = k === 0 ? [-45.1, -38.3] : [21.4, 42.7];
      if (Math.hypot(m[0] - party[0], m[1] - party[1]) < 2.5) return 'blind';
      if (p.z > -21 && p.z > q.z - 0.5) return 'front';
      if (Math.abs(p.x) < 42 && p.z > -75 && Math.abs(q.x) > Math.abs(p.x) + 1.2 && (Math.abs(q.x) < 16 || q.z > -46)) return 'front';
      if (k === 0 && Math.hypot(m[0] + 59, m[1] - 15.8) < 6) return 'front';
      return 'plain';
    }, rngFor('semicircle', k), { lod });
  });
}

const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const F = dukeFrame(ctx), W = new Frame(0, F.y, 0, 180); // W: world axes, y from the square
    const object = new THREE.Group(), low = new THREE.Group();
    const statics: StaticShape[] = [];

    const m = new Mason(); monument(m, 0.021); object.add(m.build(ctx, { frame: F, name: 'duke' }));
    const ml = new Mason(); monument(ml, 0.055); low.add(ml.build(ctx, { frame: F, name: 'duke-low', shadow: false }));
    plaque(ctx, object, F, 'ГЕРЦОГУ ЕММАНУИЛУ\nДЕ РИШЕЛЬЕ', 0, 2.2, 0.915, 0.8, 0, 1.3);

    // paving of the square with a compass of setts round the Duke; terraces beside the stair head stand on retaining walls
    const g = new Mason('paving', 0xa89f92), T = 0.05, zE = 25.6;
    const rngP = rngFor('duke-paving');
    void rngP;
    const side = (s: number) => [s * 6.7, 10.4, s * 24, 10.4, s * 24, zE, s * (halfWidth(zE) + 1.2), zE, s * 7.4, 17.8, s * 6.7, 17.8];
    const circle = (r: number, n = 48) => { const o: number[] = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.push(Math.cos(a) * r, Math.sin(a) * r); } return o; };
    g.cap([[-24, -14, 24, -14, 24, 10.4, -24, 10.4], circle(9.2)], T, 1);
    g.cap([[-6.75, 10.4, 6.75, 10.4, 6.75, 17.82, -6.75, 17.82]], T, 1);
    for (const s of [-1, 1]) g.cap([side(s)], T, 1);
    g.mat('sett', 0x77736c); g.cap([circle(9.2), circle(8.6)], T, 1); g.cap([circle(5.2), circle(4.8)], T, 1);
    g.mat('lava', 0x7b7d80); g.cap([circle(8.6), circle(5.2)], T, 1); g.mat('tiles', 0x8f877c); g.cap([circle(4.8), [-2.6, -2.6, 2.6, -2.6, 2.6, 2.6, -2.6, 2.6]], T, 1);
    g.mat('ashlar', 0xcbbd9b);
    for (const s of [-1, 1]) { const x0 = s * 8.6, x1 = s * 24; g.box(Math.min(x0, x1), -7.5, 10.4, Math.max(x0, x1), T - 0.01, zE - 0.02, 'btn'); }
    g.mat('stone', LIME); const bal: THREE.Matrix4[] = [];
    for (const s of [-1, 1]) { const x0 = s * (halfWidth(zE) + 2.25), x1 = s * 24; bal.push(...balustrade(g, [Math.min(x0, x1), zE - 0.35], [Math.max(x0, x1), zE - 0.35], T, { h: 0.95 })); statics.push(F.segment(x0, zE - 0.35, x1, zE - 0.35, 0.4, -1, 1.05, 'stone')); }
    // pairs of historic lanterns
    const lampAt: [number, number][] = [[-10.6, 11.6], [10.6, 11.6], [-15, -8.5], [15, -8.5]], lamps: V3[] = [];
    for (const [x, z] of lampAt) { g.at({ x, y: T, z }, () => { for (const p of castIronLamp(g, { globes: 5, h: 4.6 })) lamps.push([p[0] + x, p[1] + T, p[2] + z]); }); statics.push(F.circle(x, z, 0.28, 0, 4.6, 'lamp')); }
    object.add(g.build(ctx, { frame: F, name: 'duke-square' }));
    object.add(balusters(ctx, F, bal, LIME, 'duke-balusters'));
    const undoLamps = registerLamps(ctx, 'landmark:duke', lampAt.map(([x, z]) => { const p = F.toWorld(x, z); return { x: p.x, y: F.y + 4.6, z: p.z, color: 0xffc98a, range: 20, intensity: 1.1, kind: 'park' }; }));

    const bh = new Mason(); buildings(bh, 0, F); object.add(bh.build(ctx, { frame: W, name: 'semicircle' }));
    const blo = new Mason(); buildings(blo, 1, F); low.add(blo.build(ctx, { frame: W, name: 'semicircle-low', shadow: false }));
    for (const r of RINGS) statics.push({ kind: 'poly', ring: r, y0: F.y - 2, y1: F.y + 14.5, tag: 'building' });
    statics.push(F.rect(-1.55, -1.55, 1.55, 1.55, 0, 3.8, 'stone'));
    for (const [a, c, d, e] of [[-2.45, -2.45, 2.45, -2.45], [2.45, -2.45, 2.45, 2.45], [2.45, 2.45, -2.45, 2.45], [-2.45, 2.45, -2.45, -2.45]]) statics.push(F.segment(a, c, d, e, 0.08, 0, 0.85, 'fence'));
    const surfaces = [F.surface([-24, 10.35, 24, 10.35, 24, zE, 9.2, zE, 6.7, 17.8, -6.7, 17.8, -9.2, zE, -24, zE], T, 6, 'stone'), F.surface([-2.65, -2.65, 2.65, -2.65, 2.65, 2.65, -2.65, 2.65], 0.16, 0.3, 'stone')];
    return { object, low, collision: { statics, surfaces }, dispose() { undoLamps(); disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
