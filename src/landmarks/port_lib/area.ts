// Builds one working-port area from its data.json (written by assets-src/port/build.ts).
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { LandmarkInstance, LandmarkModule } from '@/systems/landmarks/api';
import type { Lamp } from '@/systems/atmosphere/api';
import { rngFor } from '@/shared/rng';
import { MB, type V3 } from './mesh';
import { bake, disposeGroup, instanced, registerLamps, setInst, type Inst } from './mats';
import * as M from './models';
import { boxship, bulker, tug, type CargoShip } from './ships';

type P = { x: number; z: number };
export interface AreaData {
  id: string; x: number; z: number;
  silos: (P & { r: number; h: number; steel: boolean; id: number })[]; tanks: (P & { r: number; h: number; id: number })[];
  galleries: { a: V3; b: V3; w: number }[]; towers?: (P & { ry: number; h: number })[]; loaders?: (P & { ry: number })[];
  warehouses: (P & { L: number; D: number; ry: number; h: number; id: number; multi: number })[];
  cranes: (P & { ry: number; yaw: number; c: number; v: number; move: number })[]; sts: (P & { ry: number; s: number })[]; yard: (P & { ry: number; s: number })[];
  blocks: (P & { ux: number; uz: number; L: number; rows: number; w: number; dens: number; seed: number })[];
  wagons: (P & { ry: number; k: number; c: number })[]; masts: (P & { h: number })[]; heaps: (P & { r: number; h: number; k: number })[];
  ships: (P & { t: string; ry: number; L?: number; hull?: number; open?: number; cargo?: number })[]; vehicles: (P & { ry: number; k: number; c: number; load: number })[];
}
const HEAP = [0x8a4f34, 0x3a3634, 0xc9b27a, 0x5d4a44];
const WAG = [[0xb9bdb8, 0x6f8f7a, 0xc9a25a, 0x8a9aa4], [0x3c3f42, 0xd2cfc4, 0x5a4a40, 0x2f4a5c], [0x7a4a38, 0x5f6a62, 0x8a4032, 0x4a5a66]];

export function groundY(ctx: GameContext, x: number, z: number): number { const h = ctx.terrain.ready ? ctx.terrain.heightAt(x, z) : 2.2; return Math.max(1.8, Math.min(h, 12)); }

/** containers of all blocks, split in 40' and 20' lists */
/** `shell`: leave out the boxes that are walled in on all sides (far version) */
function stacks(d: AreaData, gy: (x: number, z: number) => number, shell = false) {
  const c40: Inst[] = [], c20: Inst[] = [];
  for (const b of d.blocks) {
    const g = rngFor('stack', d.id, b.seed), ang = Math.atan2(b.ux, b.uz), bays = Math.floor((b.L - 6) / 13.1), y0 = gy(b.x + b.ux * b.L / 2, b.z + b.uz * b.L / 2) + 0.02;
    const hs = new Map<number, number>(), put: { l: Inst[]; a: Inst; i: number; r: number; k: number }[] = [], H = (i: number, r: number) => hs.get(i * 64 + r) ?? 0;
    for (let i = 0; i < bays; i++) {
      if (g() < 0.07 / b.dens) continue; const s = 6 + i * 13.1 + 6.2, tall = 1 + Math.floor(g() * 3.4 * b.dens + 0.6), split = g() < 0.35, fam = Math.floor(g() * M.CONTAINER_COLORS.length);
      for (let r = 0; r < b.rows; r++) {
        const h = Math.max(0, Math.min(4, tall + Math.floor(g() * 2.4) - 1)), o = (r - (b.rows - 1) / 2) * 2.72;
        for (let k = 0; k < h; k++) for (let e = 0; e < (split ? 2 : 1); e++) {
          const ss = s + (split ? (e ? 3.1 : -3.1) : 0) + (g() - 0.5) * 0.12, color = M.CONTAINER_COLORS[g() < 0.35 ? fam : Math.floor(g() * M.CONTAINER_COLORS.length)];
          hs.set(i * 64 + r, h); put.push({ l: split ? c20 : c40, i, r, k, a: { x: b.x + b.ux * ss - b.uz * o, y: y0 + k * 2.6, z: b.z + b.uz * ss + b.ux * o, ry: ang + (g() < 0.5 ? Math.PI : 0), color } });
        }
      }
    }
    for (const { l, a, i, r, k } of put) if (!shell || !(r > 0 && H(i, r) > k + 1 && H(i, r - 1) > k && H(i, r + 1) > k && H(i - 1, r) > k && H(i + 1, r) > k)) l.push(a);
  }
  return { c40, c20 };
}

function vtsTower(m: MB, x: number, z: number, y: number, low: boolean) { // harbour traffic control post at the root of the Raid mole
  const r = rngFor('vts'); m.push(x, y, z, 0.78);
  m.mat('plaster', 0xe9e2d0).box(0, 0, 0, 26, 7.2, 15, { ao: 0.75 }); for (const f of [1.2, 4.6]) { windows4(m, 26, 15, f, r, low); }
  m.mat('plaster', 0xe4dcc8).box(2, 7.2, 0, 13, 10, 11); windows4(m, 13, 11, 8.6, r, low, 2); windows4(m, 13, 11, 12.4, r, low, 2);
  m.mat('concrete', 0xd9d2c2).cyl(2, 17.2, 0, 3.4, 3.0, 15, low ? 8 : 20, { ao: 0.9 }); m.mat('paint', 0xe9e6dc).cyl(2, 31.2, 0, 3.1, 6.4, 1.8, 8, { bottom: true }); m.mat('win', 0x9fd0c0, 0.35).cyl(2, 33, 0, 6.0, 6.5, 2.8, 8); m.mat('paint', 0xe9e6dc).cyl(2, 35.8, 0, 7.1, 6.8, 0.6, 8, { bottom: true });
  if (!low) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m.beam([2 + Math.cos(a) * 6.05, 33, Math.sin(a) * 6.05], [2 + Math.cos(a) * 6.55, 35.8, Math.sin(a) * 6.55], 0.16); }
  m.mat('paint', 0xc23b2a).truss([2, 36.4, 0], [2, 48, 0], 1.3, 1.3, 0.5, 0.5, low ? 3 : 8, 0.12, 0.07); m.mat('paint', 0xf2f0e8).box(2, 42, 0, 0.5, 0.4, 5, { bottom: true }); m.mat('glow', 0xff2a18).sphere(2, 48.4, 0, 0.35, 6, 4); m.pop();
}
function windows4(m: MB, L: number, D: number, y: number, r: () => number, low: boolean, cx = 0) { const o = { w: 1.4, h: 1.6, gap: low ? 4 : 1.5, lit: 0.45, rng: r, off: 0.05, margin: 1.2 }; M.windows(m, cx - L / 2, D / 2, cx + L / 2, D / 2, y, o); M.windows(m, cx + L / 2, -D / 2, cx - L / 2, -D / 2, y, o); M.windows(m, cx + L / 2, D / 2, cx + L / 2, -D / 2, y, o); M.windows(m, cx - L / 2, -D / 2, cx - L / 2, D / 2, y, o); }

function buildLevel(ctx: GameContext, d: AreaData, low: boolean, lamps: Lamp[] | null): { group: THREE.Group; update?: (t: number) => void } {
  const g = new THREE.Group(), m = new MB(), gy = (x: number, z: number) => groundY(ctx, x, z), Y = 2.2; g.position.set(d.x, 0, d.z);
  const lx = (x: number) => x - d.x, lz = (z: number) => z - d.z;
  m.push(-d.x, 0, -d.z); // builder works in world metres, geometry is local to the area centre
  for (const s of d.silos) M.silo(m, s.x, s.z, gy(s.x, s.z), s.r, s.h, s.steel, low);
  for (const s of d.tanks) M.oilTank(m, s.x, s.z, gy(s.x, s.z), s.r, s.h, s.id, low);
  for (const q of d.galleries) M.gallery(m, [q.a[0], q.a[1] + Y, q.a[2]], [q.b[0], q.b[1] + Y, q.b[2]], q.w, 2.6, Y, low);
  for (const t of d.towers ?? []) { const y = gy(t.x, t.z); m.push(t.x, y, t.z, t.ry); m.mat('concrete', 0xcfc6b2).box(0, 0, 0, 9, t.h, 8, { ao: 0.75 }); const r = rngFor('tower', t.x); for (let f = 4; f < t.h - 3; f += low ? 8 : 4.2) for (const s of [-1, 1]) M.windows(m, -s * 4.5, s * 4, s * 4.5, s * 4, f, { w: 1.2, h: 1.4, gap: 1.6, lit: 0.3, rng: r }); m.mat('corr', 0x8e9599).box(0, t.h, 0, 6, 3.4, 5.4); m.mat('glow', 0xff2a18, 0.7).sphere(0, t.h + 3.8, 0, 0.3, 6, 4); m.pop(); lamps?.push({ x: t.x + 6, y: y + t.h * 0.7, z: t.z, color: 0xffd9a8, range: 40, intensity: 1.4, kind: 'bulb', size: 2 }); }
  for (const t of d.loaders ?? []) { m.push(t.x, gy(t.x, t.z), t.z, t.ry); m.mat('paint', 0x8f979c); for (const s of [-3.5, 3.5]) for (const x of [-3, 2]) m.beam([x, 0, s], [x * 0.6, 17, s * 0.6], 0.6); m.box(0, 16, 0, 8, 1, 6, { bottom: true }); m.truss([0, 18, 0], [19, 21, 0], 1.6, 1.6, 1.2, 1.2, low ? 3 : 8, 0.2, 0.1); m.beam([18.6, 20.6, 0], [18.9, 11, 0], 0.9); m.mat('corr', 0xb9bfc0).box(-1, 17, 0, 6, 3.4, 4); m.mat('glow', 0xffe0b0).box(12, 19, 0.9, 0.6, 0.3, 0.3); m.pop(); }
  for (const w of d.warehouses) M.warehouse(m, w.x, w.z, gy(w.x, w.z) - 0.05, w.ry, w.L, w.D, w.h, w.id, low, w.multi);
  for (const h of d.heaps) M.heap(m, h.x, h.z, gy(h.x, h.z) - 0.05, h.r, h.h, HEAP[h.k], h.x);
  if (d.id === 'port_containers') { vtsTower(m, 1354, -333, 2.2, low); }

  const boxes: Inst[] = [];
  for (const s of d.ships) {
    const sh: { mb: MB; lamps?: Lamp[]; containers?: Inst[] } | CargoShip = s.t === 'box' ? boxship({ L: s.L, low }) : s.t === 'bulk' ? bulker({ L: s.L, hull: s.hull, open: s.open, cargo: s.cargo, seed: Math.round(Math.abs(s.x)), low }) : { mb: tug(low) };
    append(m, sh.mb, s.x, 0, s.z, s.ry); const c = Math.cos(s.ry), n = Math.sin(s.ry), W = (x: number, z: number) => [s.x + x * c + z * n, s.z - x * n + z * c];
    if (lamps) for (const l of sh.lamps ?? []) { const [x, z] = W(l.x, l.z); lamps.push({ ...l, x, z }); }
    for (const k of sh.containers ?? []) { const [x, z] = W(k.x, k.z); boxes.push({ ...k, x, z, ry: k.ry + s.ry }); }
  }

  const uppers: { ims: THREE.InstancedMesh[]; list: Inst[]; cr: AreaData['cranes'] }[] = [];
  const add = (l: THREE.Object3D[]) => { if (l.length) g.add(...l); };
  const loc = (a: Inst): Inst => ({ ...a, x: lx(a.x), z: lz(a.z) });
  if (low) {
    for (const c of d.cranes) { const y = gy(c.x, c.z); append(m, M.jibGantry(true), c.x, y, c.z, c.ry, 1, M.JIB_COLORS[c.c]); append(m, M.jibUpper(true, c.v ? 0.2 : 0.7), c.x, y + 12.6, c.z, c.ry + c.yaw, 1, M.JIB_COLORS[c.c]); }
    for (const c of d.sts) append(m, M.stsCrane(true), c.x, gy(c.x, c.z), c.z, c.ry, c.s);
    for (const c of d.yard) append(m, M.yardGantry(true, 23.5 * c.s), c.x, gy(c.x, c.z), c.z, c.ry);
    for (const c of d.masts) append(m, M.mast(c.h, true), c.x, gy(c.x, c.z), c.z, 0);
    for (const w of d.wagons) { m.push(w.x, gy(w.x, w.z), w.z, w.ry); m.mat('paint', WAG[w.k][w.c]).box(0, 1, 0, 2.8, w.k === 2 ? 2.4 : 3.2, [13.4, 10.8, 12.7][w.k]); m.pop(); }
  } else {
    const G: Inst[] = [], U: [Inst[], AreaData['cranes']][] = [[[], []], [[], []]];
    for (const c of d.cranes) { const y = gy(c.x, c.z), color = M.JIB_COLORS[c.c]; G.push(loc({ x: c.x, y, z: c.z, ry: c.ry, color })); U[c.v][0].push(loc({ x: c.x, y: y + 12.6, z: c.z, ry: c.ry + c.yaw, color })); U[c.v][1].push(c); }
    add(instanced(ctx, M.jibGantry(), G, { name: 'gantry' })); U.forEach(([list, cr], v) => { if (!list.length) return; const ims = instanced(ctx, M.jibUpper(false, v ? 0.2 : 0.7), list, { name: 'jib' }); add(ims); if (cr.some((c) => c.move)) { ims.forEach((i) => { i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.userData.moving = true; }); uppers.push({ ims, list, cr }); } });
    add(instanced(ctx, M.stsCrane(), d.sts.map((c) => loc({ x: c.x, y: gy(c.x, c.z), z: c.z, ry: c.ry, sx: c.s, sy: c.s, sz: c.s })), { name: 'sts' }));
    add(instanced(ctx, M.yardGantry(), d.yard.map((c) => loc({ x: c.x, y: gy(c.x, c.z), z: c.z, ry: c.ry, sx: c.s })), { name: 'rtg' }));
    add(instanced(ctx, M.mast(), d.masts.map((c) => loc({ x: c.x, y: gy(c.x, c.z), z: c.z, ry: c.x })), { name: 'mast', cast: true }));
    [M.hopperWagon, M.tankWagon, M.gondolaWagon].forEach((f, k) => add(instanced(ctx, f(), d.wagons.filter((w) => w.k === k).map((w) => loc({ x: w.x, y: gy(w.x, w.z) + 0.28, z: w.z, ry: w.ry, color: WAG[k][w.c] })), { name: 'wagon' + k })));
    const veh = [0xd8a53a, 0xc8552f, 0xe2e0d6, 0x3a6d98]; add(instanced(ctx, M.tractor(), d.vehicles.filter((v) => v.k === 0).map((v) => loc({ x: v.x, y: gy(v.x, v.z), z: v.z, ry: v.ry, color: veh[v.c] })), { name: 'tractor' })); add(instanced(ctx, M.reachStacker(), d.vehicles.filter((v) => v.k === 1).map((v) => loc({ x: v.x, y: gy(v.x, v.z), z: v.z, ry: v.ry, color: veh[v.c % 2] })), { name: 'stacker' }));
    for (const v of d.vehicles) if (v.k === 0 && v.load) { const q = rngFor('load', v.x); boxes.push({ x: v.x - Math.sin(v.ry) * 1.6, y: gy(v.x, v.z) + 1.42, z: v.z - Math.cos(v.ry) * 1.6, ry: v.ry, color: M.CONTAINER_COLORS[Math.floor(q() * M.CONTAINER_COLORS.length)] }); }
  }
  const { c40, c20 } = stacks(d, gy, low); c40.push(...boxes);
  if (low) { add(instanced(ctx, M.container(12.19, 0), c40.map(loc), { name: 'c40', cast: false })); add(instanced(ctx, M.container(6.06, 1), c20.map(loc), { name: 'c20', cast: false })); }
  else for (let v = 0; v < 2; v++) { add(instanced(ctx, M.container(12.19, v), c40.filter((_, i) => (i * 7 >> 1) % 2 === v).map(loc), { name: 'c40' })); add(instanced(ctx, M.container(6.06, v + 2), c20.filter((_, i) => (i * 7 >> 1) % 2 === v).map(loc), { name: 'c20' })); }
  m.pop();
  g.add(...bake(ctx, m, { name: d.id, cast: !low }).children);
  if (!uppers.length) return { group: g };
  return { group: g, update(t) { for (const u of uppers) { u.cr.forEach((c, i) => { if (!c.move) return; const a = { ...u.list[i], ry: c.ry + c.yaw + Math.sin(t * 0.05 + c.x) * 0.9 }; for (const im of u.ims) setInst(im, i, a); }); for (const im of u.ims) im.instanceMatrix.needsUpdate = true; } } };
}

/** copy a prepared builder into another one with a transform (and optional tint) */
export function append(m: MB, s: MB, x: number, y: number, z: number, ry: number, scale = 1, tint?: number) {
  const t = tint === undefined ? null : new THREE.Color(tint); m.push(x, y, z, ry); if (scale !== 1) m.scale(scale, scale, scale); const e = m.matrix().elements, k = Math.hypot(e[0], e[1], e[2]) || 1;
  for (const [key, b] of s.bufs) {
    m.mat(key); const o = m.raw(), base = o.p.length / 3, tk = t && key !== 'win' && key !== 'glow' && key !== 'glass';
    for (let i = 0; i < b.p.length; i += 3) { const X = b.p[i], Yy = b.p[i + 1], Z = b.p[i + 2], nx = b.n[i], ny = b.n[i + 1], nz = b.n[i + 2]; o.p.push(e[0] * X + e[4] * Yy + e[8] * Z + e[12], e[1] * X + e[5] * Yy + e[9] * Z + e[13], e[2] * X + e[6] * Yy + e[10] * Z + e[14]); o.n.push((e[0] * nx + e[4] * ny + e[8] * nz) / k, (e[1] * nx + e[5] * ny + e[9] * nz) / k, (e[2] * nx + e[6] * ny + e[10] * nz) / k); if (tk) o.c.push(b.c[i] * t!.r, b.c[i + 1] * t!.g, b.c[i + 2] * t!.b); else o.c.push(b.c[i], b.c[i + 1], b.c[i + 2]); }
    for (const v of b.u) o.u.push(v); for (const i of b.i) o.i.push(i + base);
  }
  m.pop();
}
export function rectRing(x: number, z: number, L: number, D: number, ry: number): number[] { const c = Math.cos(ry), s = Math.sin(ry), o: number[] = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = a * L / 2, Z = b * D / 2; o.push(x + X * c + Z * s, z - X * s + Z * c); } return o; }

export function portArea(d: AreaData): LandmarkModule {
  return {
    async build(ctx: GameContext): Promise<LandmarkInstance> {
      const lamps: Lamp[] = [], hi = buildLevel(ctx, d, false, lamps); await new Promise((r) => setTimeout(r, 0)); const lo = buildLevel(ctx, d, true, null);
      const gy = (x: number, z: number) => groundY(ctx, x, z), st: StaticShape[] = [];
      for (const c of d.masts) { const w = (Math.round(c.x * 7) % 5) < 2; lamps.push({ x: c.x, y: gy(c.x, c.z) + c.h - 1, z: c.z, color: w ? 0xffe8c8 : 0xffb46b, range: 95, intensity: 4.6, kind: 'street', size: 8 }); st.push({ kind: 'circle', x: c.x, z: c.z, r: 0.7, y0: 0, y1: 30, tag: 'pole' }); }
      // ship-to-shore cranes: a string of deck lights along the boom, work light on the legs, red aviation light
      for (const c of d.sts) { const at = (x: number, y: number, z: number, o: Partial<Lamp>) => lamps.push({ x: c.x + (x * Math.cos(c.ry) + z * Math.sin(c.ry)) * c.s, y: y * c.s + 2.2, z: c.z + (-x * Math.sin(c.ry) + z * Math.cos(c.ry)) * c.s, color: 0xfff0d8, range: 60, intensity: 2.6, kind: 'street', ...o }); at(14, 34, 0, { size: 5 }); for (const x of [-14, -4, 6, 24, 34, 42]) at(x, 34.5, x % 4 ? 2 : -2, { kind: 'glow', range: 14, intensity: 2.2, size: 4 }); for (const z of [-7, 7]) at(0, 13, z, { range: 34, intensity: 2, size: 4 }); at(2, 56, 0, { kind: 'glow', color: 0xff3020, range: 8, intensity: 1.8, size: 4 }); }
      for (const c of d.cranes) { const y = gy(c.x, c.z); lamps.push({ x: c.x, y: y + 12, z: c.z, color: 0xffd9a8, range: 40, intensity: 2.6, kind: 'street', size: 4 }, { x: c.x, y: y + 24, z: c.z, color: 0xffe6c0, range: 12, intensity: 1.8, kind: 'glow', size: 3.5 }); }
      for (const c of d.yard) for (const e of [-9, 0, 9]) lamps.push({ x: c.x + Math.cos(c.ry) * e, y: gy(c.x, c.z) + 19, z: c.z - Math.sin(c.ry) * e, color: 0xfff0d8, range: 36, intensity: 2, kind: 'street', size: 3.5 });
      // conveyor galleries, silo catwalks and tank stairs carry small sodium lights
      for (const q of d.galleries) { const L = Math.hypot(q.b[0] - q.a[0], q.b[2] - q.a[2]), n = Math.max(1, Math.round(L / 18)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; lamps.push({ x: q.a[0] + (q.b[0] - q.a[0]) * t, y: q.a[1] + (q.b[1] - q.a[1]) * t + 4.6, z: q.a[2] + (q.b[2] - q.a[2]) * t, color: 0xffc07a, range: 10, intensity: 1.3, kind: 'glow', size: 2.4 }); } }
      for (const q of [...d.silos, ...d.tanks]) lamps.push({ x: q.x + q.r + 0.4, y: gy(q.x, q.z) + q.h + 0.8, z: q.z, color: 0xffd2a0, range: 16, intensity: 1.4, kind: 'bulb', size: 2.4 });
      for (const s of [...d.silos, ...d.tanks]) st.push({ kind: 'circle', x: s.x, z: s.z, r: s.r, y0: 0, y1: s.h + 2, tag: 'tank' });
      for (const w of d.warehouses) { const y = gy(w.x, w.z); st.push({ kind: 'poly', ring: rectRing(w.x, w.z, w.L, w.D, w.ry), y0: y - 2, y1: y + w.h, tag: 'building' }); const nl = Math.max(1, Math.round(w.L / 26)); for (const s of [-1, 1]) for (let k = 0; k < nl; k++) { const e = ((k + 0.5) / nl - 0.5) * w.L; lamps.push({ x: w.x + Math.cos(w.ry) * e + Math.sin(w.ry) * s * (w.D / 2 + 1.2), y: y + Math.min(6.4, w.h - 0.8), z: w.z - Math.sin(w.ry) * e + Math.cos(w.ry) * s * (w.D / 2 + 1.2), color: 0xffb870, range: 24, intensity: 1.5, kind: 'street', size: 2.2 }); } }
      for (const t of d.towers ?? []) st.push({ kind: 'poly', ring: rectRing(t.x, t.z, 9, 8, t.ry), y0: 0, y1: t.h, tag: 'building' });
      for (const c of d.cranes) for (const a of [-5.25, 5.25]) for (const b of [-4.6, 4.6]) st.push({ kind: 'circle', x: c.x + a * Math.cos(c.ry) + b * Math.sin(c.ry), z: c.z - a * Math.sin(c.ry) + b * Math.cos(c.ry), r: 0.9, y0: 0, y1: 13, tag: 'crane' });
      for (const w of d.wagons) st.push({ kind: 'poly', ring: rectRing(w.x, w.z, 3, 14, w.ry), y0: 0, y1: 6.5, tag: 'wagon' });
      for (const b of d.blocks) st.push({ kind: 'poly', ring: rectRing(b.x + b.ux * b.L / 2, b.z + b.uz * b.L / 2, b.rows * 2.72, b.L - 10, Math.atan2(b.ux, b.uz)), y0: 0, y1: 10, tag: 'containers' });
      for (const h of d.heaps) st.push({ kind: 'circle', x: h.x, z: h.z, r: h.r * 0.75, y0: 0, y1: h.h, tag: 'heap' });
      for (const s of d.ships) { const L = s.L ?? 29, B = s.t === 'box' ? 30 : s.t === 'tug' ? 9 : L * 0.155; st.push({ kind: 'poly', ring: rectRing(s.x, s.z, L * 0.94, B, s.ry), y0: -3, y1: 9, tag: 'ship' }); }
      if (d.id === 'port_containers') st.push({ kind: 'poly', ring: rectRing(1354, -333, 26, 15, 0.78), y0: 0, y1: 18, tag: 'building' });
      const off = registerLamps(ctx, d.id, lamps);
      return { object: hi.group, low: lo.group, collision: { statics: st }, update: hi.update ? (_dt, c) => { if (hi.group.visible) hi.update!(c.elapsed); } : undefined, dispose() { off(); disposeGroup(hi.group); disposeGroup(lo.group); } };
    },
  };
}
