// City Hall (the Old Exchange) with its twelve-column Corinthian portico, the Pushkin monument-fountain and the gun of the frigate Tiger.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import { Mason, Frame, disposeTree, sculpt, column, placement, windowFill, landmarkMaterial, PROFILES, curve, type LandmarkModule, type Opening, type V2, type V3 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { BRONZE, TRIM, SEAWARD } from '../primorsky_lib/site';
import { classicBuilding, type FacadeStyle } from '../primorsky_lib/facade';
import { classical, pushkin } from '../primorsky_lib/figures';
import { plaque, registerLamps, chain } from '../primorsky_lib/parts';

const RING = (osm as any).w187865612.polygons[0].outer as number[];
const WALL = 0xf0dfba, WHITE = 0xf4eee0;
const STYLE: FacadeStyle = {
  wall: WALL, trim: WHITE, floors: [5.0, 4.5], bay: 4.0, rustic: true, cornice: 2.0, dentils: true,
  win: [{ w: 1.45, h: 2.7, sill: 1.35, head: 'none', keystone: true }, { w: 1.4, h: 2.3, sill: 0.95, head: 'cornice' }],
  roof: { h: 0.35, inset: 1.4, color: 0xb0b2b4 },
};
const FLOOR = 0.84, COLH = 9.5 - FLOOR, COLX = Array.from({ length: 12 }, (_, i) => -13.86 + i * 2.52);

function hall(b: Mason, F: Frame, W: Frame, lod: 0 | 1) {
  const rng = rngFor('duma');
  // body on the surveyed footprint (world coordinates)
  b.at(new THREE.Matrix4().copy(F.matrix).invert().multiply(W.matrix), () => {
    classicBuilding(b, RING, STYLE, (_i, L, a, c) => {
      const p = F.toLocal((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
      if (p.z > -0.6 && Math.abs(p.x) < 15) return 'open'; // the portico
      if (p.z > 5.5 && Math.abs(p.x) > 16) return 'open'; // pavilion fronts: built below
      if (Math.abs(p.x) < 17 && p.z > 0) return 'blind';
      return Math.abs(p.x) > 20 ? 'front' : L > 2 ? 'plain' : 'plain';
    }, rng, { lod });
  });
  // ── end pavilions with statue niches
  for (const s of [-1, 1]) b.at({ x: s * 20.2, z: 6.28 }, () => {
    const niche: Opening = { x: 0, y: 2.7, w: 1.9, h: 4.2, arch: true };
    b.mat('plaster', WALL); b.grounded(0, 2.4, 0.72, () => b.wall(-4.15, 4.15, -1, 9.5, 0, [niche], 0));
    // semicircular niche with a shell of shade
    const rows: V3[][] = []; for (let j = 0; j <= 14; j++) { const y = 2.7 + (3.25 * j) / 8, t = Math.max(0, (j - 8) / 6), yy = j <= 8 ? y : 5.95 + 0.95 * Math.sin(t * Math.PI / 2), r = j <= 8 ? 0.95 : 0.95 * Math.cos(t * Math.PI / 2); rows.push(Array.from({ length: 13 }, (_, i) => { const a = Math.PI + (Math.PI * i) / 12; return [Math.cos(a) * r, yy, Math.sin(a) * r * 0.9] as V3; })); }
    b.mat('plaster', 0xdccfae); b.grid(rows, { mul: (j, i) => 0.55 + 0.4 * Math.abs(i - 6) / 6 });
    b.mat('granite', 0x8d8a82); b.box(-4.22, -1.5, 0, 4.22, 0.55, 0.1); b.mat('stone', WHITE);
    b.block(0, 2.25, 0.05, 2.9, 0.42, 0.7, 0.05, true); b.box(-1.25, 2.67, -0.02, -0.98, 5.95, 0.12, ''); b.box(0.98, 2.67, -0.02, 1.25, 5.95, 0.12, '');
    const arch: V3[] = []; for (let i = 0; i <= 12; i++) { const a = Math.PI - (Math.PI * i) / 12; arch.push([Math.cos(a) * 1.12, 5.95 + Math.sin(a) * 1.12, 0.05]); } b.tube(arch, 0.14, 6);
    b.box(-1.7, 7.45, 0, 1.7, 8.7, 0.08, ''); // relief panel frame above
    b.mat('stone', 0xe0d4b6); b.quad([-1.55, 7.6, 0.09], [1.55, 7.6, 0.09], [1.55, 8.55, 0.09], [-1.55, 8.55, 0.09]);
    b.mat('stone', WHITE);
    if (!lod) for (let i = 0; i < 9; i++) b.ellipsoid(-1.2 + i * 0.3, 8.05 + Math.sin((i / 8) * Math.PI) * -0.22, 0.1, 0.17, 0.12, 0.07, 8, 5);
    for (const x of [-3.7, 3.7]) b.at({ x, y: 0.55 }, () => column(b, 'corinthian', { H: 8.95, D: 0.82, pilaster: true, depth: 0.2 }));
    b.mat('marble', 0xe9e4d8); const st = classical(s > 0 ? { nude: true, hat: true, attr: 'caduceus', armR: 'hip' } : { female: true, attr: 'cornucopia' });
    b.at({ y: 2.67, z: -0.32, s: 1.5 }, () => { sculpt(b, st.f, st.bounds, lod ? 0.09 : 0.034); });
  });
  // ── portico: steps, floor, rear wall with doors, ceiling
  b.mat('granite', 0x9a958c);
  for (let i = 0; i < 6; i++) b.box(-15.95, -0.8, -4, 15.95, FLOOR - i * 0.14, 1.0 + i * 0.36, 'bn' + 'we');
  b.mat('paving', 0xa79f93); b.quad([-15.95, FLOOR + 0.005, 0.7], [15.95, FLOOR + 0.005, 0.7], [15.95, FLOOR + 0.005, -4], [-15.95, FLOOR + 0.005, -4]);
  const ops: Opening[] = [], up: Opening[] = [];
  for (let i = 0; i < 11; i++) { const x = -12.6 + i * 2.52, door = i >= 4 && i <= 6; ops.push({ x, y: FLOOR + (door ? 0.02 : 1.0), w: door ? 1.6 : 1.25, h: door ? 3.5 : 2.5, arch: true }); up.push({ x, y: 6.0, w: 1.2, h: 2.1 }); }
  b.at({ z: -4 }, () => {
    b.mat('plaster', WALL);
    b.shade((_x, y) => 0.92 - 0.3 * Math.max(0, (y - 5) / 4.5), () => b.wall(-16, 16, 0, 9.6, 0, [...ops, ...up], lod ? 0.05 : 0.3));
    ops.forEach((o, i) => windowFill(b, o, 0, { depth: 0.28, trim: WHITE, frame: i >= 4 && i <= 6 ? 0x5b3a26 : 0xe6e0d0, rng, lit: 0.7, sill: !(i >= 4 && i <= 6), door: i >= 4 && i <= 6 }));
    up.forEach((o) => windowFill(b, o, 0, { depth: 0.28, trim: WHITE, rng, lit: 0.5 }));
    b.mat('stone', WHITE); b.sweep(PROFILES.string(0.3, 0.16), [16, 0, -16, 0], 5.2);
    if (!lod) for (const x of COLX) b.at({ x, y: FLOOR }, () => column(b, 'corinthian', { H: COLH, D: 0.72, pilaster: true, depth: 0.18 }));
  });
  b.mat('plaster', WALL); b.quad([-16.02, 0, 0.1], [-16.02, 0, -4], [-16.02, 9.6, -4], [-16.02, 9.6, 0.1], 0.85); b.quad([16.02, 0, -4], [16.02, 0, 0.1], [16.02, 9.6, 0.1], [16.02, 9.6, -4], 0.85);
  b.mat('stone', 0xe8dfcb); b.box(-16, 9.5, -4, 16, 9.9, -1.25, 'tnswe'); // ceiling
  b.box(-16, 9.45, -1.3, 16, 11.4, -0.02, 'st');
  if (!lod) for (let i = 0; i < 11; i++) { const x = -12.6 + i * 2.52; b.color(0xcfc3a6); b.box(x - 0.85, 9.42, -3.5, x + 0.85, 9.5, -1.75, 't'); }
  // ── attic storey with a hipped roof
  const ax = 16.3, z0 = -1.2, z1 = -36.4;
  b.mat('plaster', WALL); b.box(-ax, 11.5, z1, ax, 14.2, z0, 'bt'); b.mat('stone', WHITE); b.sweep(PROFILES.cornice(0.45, 0.4), [-ax, z1, ax, z1, ax, z0, -ax, z0], 13.9, { closed: true });
  b.mat('tin', 0xaeb2b5); const e = ax + 0.3, r = 4; b.quad([-e, 14.34, z0 + 0.3], [e, 14.34, z0 + 0.3], [e - 14, 17.5, z0 - 14], [-e + 14, 17.5, z0 - 14]); b.quad([e, 14.34, z1 - 0.3], [-e, 14.34, z1 - 0.3], [-e + 14, 17.5, z1 + 14], [e - 14, 17.5, z1 + 14]); b.quad([e, 14.34, z0 + 0.3], [e, 14.34, z1 - 0.3], [e - 14, 17.5, z1 + 14], [e - 14, 17.5, z0 - 14]); b.quad([-e, 14.34, z1 - 0.3], [-e, 14.34, z0 + 0.3], [-e + 14, 17.5, z0 - 14], [-e + 14, 17.5, z1 + 14]); b.quad([-e + 14, 17.5, z0 - 14], [e - 14, 17.5, z0 - 14], [e - 14, 17.5, z1 + 14], [-e + 14, 17.5, z1 + 14]);
  void r;
  // ── the clock between Day and Night
  b.at({ z: -0.55 }, () => {
    b.mat('stone', WHITE); b.block(0, 11.52, 0, 9.2, 0.55, 1.5, 0.06); b.block(0, 12.05, -0.05, 3.1, 0.5, 1.25, 0.05);
    b.box(-1.3, 12.55, -0.55, 1.3, 15.15, 0.45, ''); b.sweep(PROFILES.cornice(0.3, 0.26), [1.3, -0.55, 1.3, 0.45, -1.3, 0.45, -1.3, -0.55], 15.1);
    const cr: V3[] = []; for (let i = 0; i <= 10; i++) { const a = Math.PI - (Math.PI * i) / 10; cr.push([Math.cos(a) * 1.25, 15.4 + Math.sin(a) * 0.6, 0.2]); } b.tube(cr, 0.13, 6); b.prism([-1.25, -0.5, 1.25, -0.5, 1.25, 0.2, -1.25, 0.2], 15.38, 15.6);
    b.at({ y: 13.85, z: 0.45, rx: Math.PI / 2 }, () => b.lathe([[1.12, 0], [1.12, 0.06], ...curve([1.12, 0.06], [0.96, 0.12], 'ovolo', 3), [0.96, 0.05]], 32));
    b.mat('lampglass', 0xfff4dc); b.at({ y: 13.85, z: 0.47, rx: Math.PI / 2 }, () => b.lathe([[0.97, 0], [0.97, 0.02], [0, 0.021]], 32));
    b.mat('iron', 0x1c1a18); for (let i = 0; i < 12; i++) b.at({ y: 13.85, z: 0.495, rz: (-i * Math.PI) / 6 }, () => b.box(-0.022, i % 3 ? 0.78 : 0.7, 0, 0.022, 0.9, 0.012, ''));
    b.mat('marble', 0xe6e0d2);
    for (const s of [-1, 1]) { const f = classical({ female: true, seated: true, armR: s > 0 ? 'up' : 'down' }); b.at({ x: s * 2.35, y: 12.05, z: -0.35, ry: s * 0.35, s: 1.45, }, () => { sculpt(b, f.f, f.bounds, lod ? 0.1 : 0.036); b.box(-0.3, 0, -0.35, 0.3, 0.42, 0.25, ''); }); }
  });
}

function pushkinFountain(b: Mason, lod: 0 | 1) {
  b.mat('granite', 0x8d8884);
  const sq = (h: number) => [-h, -h, h, -h, h, h, -h, h];
  b.grounded(0, 0.5, 0.65, () => { b.prism(sq(2.5), -0.3, 0.14); b.prism(sq(2.12), 0.14, 0.62, { holes: [sq(1.82)] }); });
  b.mat('glass', 0x000000); b.cap([sq(1.82), sq(0.8)], 0.5, 1);
  b.mat('polished', 0x8f8781);
  b.grounded(0.1, 1.0, 0.65, () => { b.block(0, 0.1, 0, 2.1, 0.75, 2.1, 0.05); b.block(0, 0.85, 0, 1.7, 0.45, 1.7, 0.06); });
  b.sweep(PROFILES.base(0.22, 0.16), sq(0.6), 1.3, { closed: true }); b.box(-0.6, 1.3, -0.6, 0.6, 3.1, 0.6, 'bt'); b.sweep(PROFILES.cornice(0.3, 0.2), sq(0.6), 3.0, { closed: true }); b.block(0, 3.3, 0, 0.95, 0.28, 0.95, 0.04);
  b.mat('bronze', BRONZE);
  const p = pushkin(); b.at({ y: 3.58 }, () => { sculpt(b, p.f, p.bounds, lod ? 0.06 : 0.021); });
  if (lod) return;
  // four corner dolphins over shell vases
  for (let i = 0; i < 4; i++) b.at({ ry: Math.PI / 4 + (i * Math.PI) / 2 }, () => {
    b.tube([[0, 1.62, 0.78], [0, 1.42, 0.98], [0, 1.16, 1.08], [0, 1.0, 1.2], [0, 1.0, 1.4]], [0.05, 0.12, 0.17, 0.17, 0.07], 10);
    b.ellipsoid(0, 1.7, 0.76, 0.17, 0.05, 0.09, 8, 5); b.ellipsoid(0, 1.27, 1.22, 0.03, 0.12, 0.09, 6, 5); for (const s of [-1, 1]) { b.ellipsoid(s * 0.13, 1.08, 1.27, 0.035, 0.04, 0.035, 6, 5); b.ellipsoid(s * 0.2, 0.98, 1.08, 0.12, 0.03, 0.08, 6, 4); }
    b.lathe([[0.1, 0.12], [0.16, 0.18], [0.07, 0.26], [0.08, 0.36], [0.3, 0.5], [0.44, 0.7], [0.47, 0.72], [0.4, 0.7], [0.1, 0.58]], 16, { cz: 1.72 });
  });
  // lyre, pen and the star on the face
  b.at({ y: 2.28, z: 0.62 }, () => { for (const s of [-1, 1]) b.tube([[0, -0.3, 0.02], [s * 0.2, -0.22, 0.03], [s * 0.17, 0.05, 0.03], [s * 0.25, 0.3, 0.03]], 0.028, 6); b.bar([-0.24, 0.24, 0.03], [0.24, 0.24, 0.03], 0.03); for (const x of [-0.08, 0, 0.08]) b.bar([x, -0.24, 0.03], [x, 0.24, 0.03], 0.01); b.bar([-0.28, -0.34, 0.04], [0.3, 0.1, 0.05], 0.022); });
  b.mat('gold', 0xd0a64a); b.at({ y: 2.88, z: 0.61 }, () => { const o: V2[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.05 : 0.12; o.push([Math.cos(a) * r, Math.sin(a) * r]); } for (let i = 0; i < 10; i++) { const p0 = o[i], q = o[(i + 1) % 10]; b.quad([0, 0, 0.05], [p0[0], p0[1], 0.01], [q[0], q[1], 0.01], [q[0], q[1], 0.01]); } });
}
/** 68-pounder of HMS Tiger on its carriage; muzzle toward +z */
function gun(b: Mason) {
  b.mat('granite', 0x8f8a82); b.grounded(0, 0.5, 0.7, () => { b.block(0, 0, 0, 2.5, 0.22, 3.7, 0.04); b.block(0, 0.22, 0, 2.0, 0.24, 3.1, 0.04); });
  b.at({ y: 0.46 }, () => {
    b.mat('paint', 0x4a3a2a);
    for (const s of [-1, 1]) { b.at({ x: s * 0.42 }, () => { const o: V2[] = [[0.75, 0.18], [0.75, 0.82], [0.35, 0.86], [0.2, 0.72], [-0.15, 0.7], [-0.2, 0.56], [-0.6, 0.53], [-0.65, 0.4], [-1.05, 0.37], [-1.05, 0.18]]; const fl = o.flatMap(([z, y]) => [z, y]); b.at(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)), () => { b.prism(fl, -0.07, 0.07, { bottom: true }); }); }); }
    b.box(-0.4, 0.2, -0.95, 0.4, 0.32, 0.65, '');
    for (const z of [0.5, -0.8]) { b.tube([[-0.68, 0.2, z], [0.68, 0.2, z]], 0.06, 8); for (const s of [-1, 1]) b.at({ x: s * 0.6, y: 0.2, z, rz: Math.PI / 2 }, () => b.lathe([[0, -0.06], [0.2, -0.06], [0.2, 0.06], [0, 0.06]], 14)); }
    b.mat('iron', 0x2a2c2b); b.at({ y: 0.98, z: 0.1, rx: Math.PI / 2 - 0.05 }, () => b.lathe([[0, -1.55], [0.07, -1.52], [0.09, -1.45], [0.05, -1.38], [0.07, -1.34], [0.3, -1.28], [0.36, -1.18], [0.36, -1.08], [0.33, -1.05], [0.34, -0.5], [0.31, -0.45], [0.29, 0.1], [0.27, 0.14], [0.21, 1.45], [0.23, 1.5], [0.27, 1.62], [0.27, 1.68], [0.12, 1.7], [0.11, 1.4]], 20));
    b.tube([[-0.5, 0.95, 0.15], [0.5, 0.95, 0.15]], 0.085, 10);
  });
  b.at({ x: 0.75, z: 1.1, y: 0.46 }, () => { b.mat('iron', 0x2a2c2b); for (const [x, y, z] of [[0, 0.1, 0], [0, 0.1, 0.2], [0, 0.1, -0.2], [0, 0.26, 0.1], [0, 0.26, -0.1]]) b.ellipsoid(x, y, z, 0.1, 0.1, 0.1, 10, 7); });
}

const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const gy = ctx.terrain.heightAt(206, 232);
    const F = new Frame(214.8, gy, 250.9, 323.13), W = new Frame(0, gy, 0, 180), P = new Frame(195.7, ctx.terrain.heightAt(195.7, 215.6), 215.6, 323), C = new Frame(221.3, ctx.terrain.heightAt(221.3, 217.1), 217.1, SEAWARD);
    const object = new THREE.Group(), low = new THREE.Group();
    const h = new Mason(); hall(h, F, W, 0); object.add(h.build(ctx, { frame: F, name: 'duma' }));
    const hl = new Mason(); hall(hl, F, W, 1); for (const x of COLX) hl.mat('stone', WHITE).at({ x, y: FLOOR, z: -0.68 }, () => hl.lathe([[0.55, 0], [0.47, 0.4], [0.4, COLH - 1], [0.6, COLH]], 8)); low.add(hl.build(ctx, { frame: F, name: 'duma-low', shadow: false }));
    const c = new Mason('stone', WHITE); column(c, 'corinthian', { H: COLH, D: 0.94, segs: 24 }); object.add(c.buildInstanced(ctx, COLX.map((x) => placement({ x, y: FLOOR, z: -0.68 })), { frame: F, name: 'duma-columns' }));
    const pk = new Mason(); pushkinFountain(pk, 0); object.add(pk.build(ctx, { frame: P, name: 'pushkin' }));
    const pl = new Mason(); pushkinFountain(pl, 1); low.add(pl.build(ctx, { frame: P, name: 'pushkin-low', shadow: false }));
    const gm = new Mason(); gun(gm); object.add(gm.build(ctx, { frame: C, name: 'tiger-gun' }));
    plaque(ctx, object, P, 'А. С. ПУШКИНУ\nГРАЖДАНЕ ОДЕССЫ', 0, 1.72, 0.615, 0.42, 0, 0.95);

    // clock hands follow the game's time
    const { mat } = landmarkMaterial(ctx, 'iron'), hands: THREE.Mesh[] = [];
    for (const [l, w] of [[0.52, 0.07], [0.8, 0.045]]) { const m = new Mason('iron', 0x1c1a18); m.box(-w / 2, -0.14, 0, w / 2, l, 0.012, ''); const g = m.bucketGeometry('iron')!; const me = new THREE.Mesh(g, mat); me.matrixAutoUpdate = false; me.userData.moving = true; hands.push(me); object.add(me); }
    const setHands = () => { const t = ctx.time.hours; hands.forEach((m, i) => { const a = -(i ? t % 1 : (t % 12) / 12) * Math.PI * 2; m.matrix.copy(F.matrix).multiply(new THREE.Matrix4().makeRotationZ(a).setPosition(0, 13.85, -0.04 + i * 0.014)); m.matrixWorldNeedsUpdate = true; }); };
    setHands();
    // fountain jets
    const jets = new THREE.Group(); const jm = landmarkMaterial(ctx, 'clearglass').mat; const jb = new Mason('clearglass', 0xe8f4f6);
    for (let i = 0; i < 4; i++) jb.at({ ry: Math.PI / 4 + (i * Math.PI) / 2 }, () => { jb.tube([[0, 1.0, 1.42], [0, 1.0, 1.55], [0, 0.93, 1.66], [0, 0.72, 1.74]], [0.018, 0.02, 0.024, 0.03], 6); });
    void jm; jets.add(jb.build(ctx, { frame: P, name: 'pushkin-water', shadow: false })); object.add(jets);

    const undo = registerLamps(ctx, 'landmark:duma', [...[-10, -3.4, 3.4, 10].map((x) => { const p = F.toWorld(x, -2.4); return { x: p.x, y: gy + 8.6, z: p.z, color: 0xffd6a0, range: 14, intensity: 0.9, kind: 'facade' }; }), ...[-20, 20].map((x) => { const p = F.toWorld(x, 9); return { x: p.x, y: gy + 1.0, z: p.z, color: 0xffd6a0, range: 11, intensity: 0.7, kind: 'facade' }; })]);
    const statics: StaticShape[] = [
      F.rect(-16, -37.4, 16, -4, -1, 17), F.rect(-24.4, -37.4, -16, 6.3, -1, 11.5), F.rect(16, -37.4, 24.4, 6.3, -1, 11.5), F.circle(-1, -37, 10, -1, 11.5),
      ...COLX.map((x) => F.circle(x, -0.68, 0.55, 0, 9.5, 'stone')), P.rect(-2.1, -2.1, 2.1, 2.1, 0, 0.6, 'stone'), P.rect(-0.95, -0.95, 0.95, 0.95, 0, 4.5, 'stone'), C.rect(-0.85, -1.5, 0.85, 1.8, 0, 1.7, 'stone'),
    ];
    const surfaces = [F.surface([-16, -4, 16, -4, 16, 2.85, -16, 2.85], (_x, z) => (z < 1.0 ? FLOOR : FLOOR - Math.ceil((z - 1.0) / 0.36) * 0.14), 1, 'stone')];
    void TRIM; void chain;
    return { object, low, collision: { statics, surfaces }, update: setHands, dispose() { undo(); disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
