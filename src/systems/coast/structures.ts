// Piers, groynes (траверсы), breakwaters (волнорез), moles, quay walls and rubble shores: geometry + collision from public/data/sea/coast.json.
import type { StaticShape, SurfacePatch } from '@/core/api';
import { rand01, rngFor } from '@/shared/rng';
import { pointInRing, polylineLength, ringBounds } from '@/shared/geom';
import { MB, inset, type V3 } from './mesh';

export interface Structure { id: string; cls: string; ring: number[]; axis?: number[]; w?: number; top: number; name?: string }
export interface Run { kind: 'beach' | 'quay' | 'rock' | 'wild'; p: number[] }
export interface CoastData { structures: Structure[]; runs: Run[]; rocks: [number, number][] }
export interface Env { ground(x: number, z: number): number; sdf(x: number, z: number): number }
export interface Built { base: MB; detail: MB; statics: StaticShape[]; surfaces: SurfacePatch[]; boulders: Boulder[]; tetrapods: Boulder[]; fittings: Fitting[]; lamps: { x: number; y: number; z: number; color: number }[] }
/** repeated ironmongery: 0 = tyre fender on its chain, 1 = bollard */
export interface Fitting { k: 0 | 1; x: number; y: number; z: number; ry: number }
export interface Boulder { x: number; y: number; z: number; s: number; r: number; v: number }
export const newBuilt = (): Built => ({ base: new MB('concrete'), detail: new MB('paint'), statics: [], surfaces: [], boulders: [], tetrapods: [], fittings: [], lamps: [] });

const CONC = 0xb9b3a4, CONC2 = 0xa8a294, DARKC = 0x8d897d, RUST = 0x7c4a30, ROCK = 0xb3a88f;
const RAILS = [0x5f8fa6, 0xd9d6c8, 0x6f9c98, 0x8a5a3c, 0xcfd4d2];

/** ride along a polyline cutting it in blocks */
function blocks(axis: number[], len: number, fn: (cx: number, cz: number, ry: number, L: number, i: number, s: number) => void) {
  let i = 0, s = 0;
  for (let k = 2; k < axis.length; k += 2) {
    const ax = axis[k - 2], az = axis[k - 1], dx = axis[k] - ax, dz = axis[k + 1] - az, l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / len)), L = l / n, ry = Math.atan2(-dz, dx);
    for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; fn(ax + dx * t, az + dz * t, ry, L, i++, s + (j + 0.5) * L); }
    s += l;
  }
}
const slab = (m: MB, L: number, w: number, y0: number, y1: number, bev = 0.07) => {
  // block with a chamfered top edge, dark foot
  const x = L / 2 - 0.015, z = w / 2, b = bev;
  m.quad([-x, y0, z], [x, y0, z], [x, y1 - b, z], [-x, y1 - b, z], 0.55, 1); m.quad([x, y0, -z], [-x, y0, -z], [-x, y1 - b, -z], [x, y1 - b, -z], 0.55, 1);
  m.quad([x, y0, z], [x, y0, -z], [x, y1 - b, -z], [x, y1 - b, z], 0.5, 0.75); m.quad([-x, y0, -z], [-x, y0, z], [-x, y1 - b, z], [-x, y1 - b, -z], 0.5, 0.75);
  m.quad([-x, y1 - b, z], [x, y1 - b, z], [x, y1, z - b], [-x, y1, z - b], 1.05); m.quad([x, y1 - b, -z], [-x, y1 - b, -z], [-x, y1, -z + b], [x, y1, -z + b], 1.05);
  m.quad([-x, y1, z - b], [x, y1, z - b], [x, y1, -z + b], [-x, y1, -z + b], 1, 1, [0, 0, L, w]);
};
function ladder(d: MB, x: number, z: number, ry: number, top: number) { // local +z = outward
  d.push(x, 0, z, ry); d.mat('paint', 0x9aa3a4);
  for (const s of [-0.25, 0.25]) { d.tube([[s, -1.4, 0.12], [s, top + 0.75, 0.12], [s, top + 0.95, -0.05], [s, top + 0.85, -0.35], [s, top, -0.42]], 0.025, 5); }
  d.color(RUST); for (let y = -1.2; y < top; y += 0.3) d.beam([-0.25, y, 0.12], [0.25, y, 0.12], 0.035);
  d.pop();
}
/** weathered pipe railing following a polyline, with random missing rails */
function railing(d: MB, a: V3, b: V3, col: number, seed: number) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 2.1)), r = rngFor('rail', seed), P = (t: number, h: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + h, a[2] + (b[2] - a[2]) * t];
  d.mat('paint', col);
  for (let k = 0; k <= n; k++) { d.color(r() < 0.25 ? RUST : col, 0.85 + r() * 0.2); d.beam(P(k / n, 0), P(k / n, 1.05), 0.055); d.color(RUST).beam(P(k / n, 0), P(k / n, 0.1), 0.075); }
  for (let k = 0; k < n; k++) for (const [h, w] of [[1.05, 0.06], [0.7, 0.035], [0.36, 0.035]] as const) { if (h < 1 && r() < 0.07) continue; d.color(r() < 0.12 ? RUST : col, 0.85 + r() * 0.2); d.beam(P(k / n, h), P((k + 1) / n, h), w); }
}
function lifebuoy(d: MB, x: number, y: number, z: number, ry: number) { d.push(x, y, z, ry, Math.PI / 2); const p: V3[] = []; for (let i = 0; i <= 14; i++) { const t = (i / 14) * Math.PI * 2; p.push([Math.cos(t) * 0.3, 0, Math.sin(t) * 0.3]); } d.mat('paint', 0xd8542c).tube(p.slice(0, 8), 0.065, 6); d.color(0xf0ede2).tube(p.slice(7), 0.065, 6); d.pop(); }
function lampPost(o: Built, x: number, y: number, z: number, h = 4.2) { const d = o.detail; d.mat('paint', 0x4d5a58).cyl(x, y, z, 0.09, 0.05, h, 6); d.mat('glow', 0xffc98a, 0.8).sphere(x, y + h + 0.12, z, 0.16, 8, 5); o.lamps.push({ x, y: y + h + 0.1, z, color: 0xffc98a }); }

let groundAt: ((x: number, z: number) => number) | null = null;
function rubble(o: Built, x: number, z: number, y: number, s: number, key: number) { const g = groundAt ? groundAt(x, z) : -9; if (g > y - s * 0.3) y = g + s * 0.12; /* stones on the sand sit in it */ o.boulders.push({ x, y, z, s, r: rand01(x, z, key) * 6.28, v: Math.floor(rand01(z, x, key + 1) * 3) }); }

function edgesInWater(ring: number[], env: Env, min = 1.2) {
  const out: { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; L: number; d: number }[] = [], n = ring.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, ax = ring[i], az = ring[i + 1], bx = ring[j], bz = ring[j + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
    const nx = (bz - az) / L, nz = -(bx - ax) / L, d = env.sdf((ax + bx) / 2 + nx, (az + bz) / 2 + nz); if (d > min) out.push({ ax, az, bx, bz, nx, nz, L, d });
  }
  return out;
}

export function buildStructure(s: Structure, o: Built, env: Env, port: boolean) {
  groundAt = env.ground;
  const { base: b, detail: d } = o, seed = parseInt(s.id.slice(1)) || 1, r = rngFor('coast', seed);
  const surf = (ring: number[], y: number | ((x: number, z: number) => number), thickness = 0.5) => o.surfaces.push({ ring, heightAt: typeof y === 'number' ? () => y : y, thickness, tag: 'pier' });
  const bb = ringBounds(s.ring);
  switch (s.cls) {
    case 'volnorez': { // the long offshore breakwater: massive blocks, awash, green with weed — swimmers' goal number one
      b.mat('concrete');
      blocks(s.axis!, 3.7, (x, z, ry, L, i) => { b.color(i % 3 ? DARKC : CONC2, 0.8 + r() * 0.35); const low = r() < 0.12 ? 0.45 : 0; b.push(x + (r() - 0.5) * 0.5, 0, z + (r() - 0.5) * 0.5, ry + (r() - 0.5) * 0.09, (r() - 0.5) * 0.11, (r() - 0.5) * 0.09); slab(b, L - r() * 0.35, s.w! * (0.78 + r() * 0.3), -3.2, s.top - 0.04 - low + (r() - 0.5) * 0.26, 0.24); b.pop();
        for (const sg of [-1, 1]) if (r() < 0.55) { const q = (r() - 0.5) * L, off = s.w! / 2 + 0.4 + r() * 0.9; o.tetrapods.push({ x: x + Math.cos(ry) * q + Math.sin(ry) * off * sg, z: z - Math.sin(ry) * q + Math.cos(ry) * off * sg, y: -0.75 - r() * 0.4, s: 0.9 + r() * 0.3, r: r() * 6.28, v: 0 }); } });
      surf(s.ring, s.top, 3); break;
    }
    case 'traverse': { // concrete groyne: people sunbathe on the warm slabs and dive off the end
      const ax = s.axis!, len = polylineLength(ax); b.mat('concrete');
      const flip = env.sdf(ax[0], ax[1]) > env.sdf(ax[ax.length - 2], ax[ax.length - 1]);
      const w = s.w!, col = RAILS[seed % RAILS.length];
      blocks(ax, 6, (x, z, ry, L, i, sAt) => {
        const g = env.ground(x, z); b.color(r() < 0.3 ? CONC2 : CONC, 0.92 + r() * 0.16); b.push(x, 0, z, ry, (r() - 0.5) * 0.008, (r() - 0.5) * 0.012); slab(b, L, w, -3, s.top + (r() - 0.5) * 0.05); b.pop();
        const water = env.sdf(x, z) > 2; if (!water) return;
        // a lower bathing step on alternating sides
        if (i % 3 === 1) { const sg = i % 2 ? 1 : -1, ox = Math.sin(ry) * (w / 2 + 0.55) * sg, oz = Math.cos(ry) * (w / 2 + 0.55) * sg; b.color(CONC2); b.push(x + ox, 0, z + oz, ry); slab(b, L * 0.9, 1.1, -3, 0.62); b.pop(); surf(rect(x + ox, z + oz, ry, L * 0.9, 1.1), 0.62); }
        else if (i % 3 === 2) { const sg = r() < 0.5 ? 1 : -1; ladder(d, x + Math.sin(ry) * (w / 2) * sg, z + Math.cos(ry) * (w / 2) * sg, ry + (sg < 0 ? Math.PI : 0), s.top); }
        const t = flip ? sAt : len - sAt; // distance from the sea end
        if (t < 7) { for (const sg of [-1, 1]) if (r() < 0.8) rubble(o, x + Math.sin(ry) * (w / 2 + 1) * sg, z + Math.cos(ry) * (w / 2 + 1) * sg, -0.5, 0.9 + r() * 0.6, i); }
        void g;
      });
      surf(s.ring, s.top, 3);
      const n = ax.length, ex = flip ? ax[0] : ax[n - 2], ez = flip ? ax[1] : ax[n - 1], px = flip ? ax[2] : ax[n - 4], pz = flip ? ax[3] : ax[n - 3], l = Math.hypot(ex - px, ez - pz) || 1, ux = (ex - px) / l, uz = (ez - pz) / l;
      ladder(d, ex, ez, Math.atan2(ux, uz), s.top);
      if (seed % 3 === 0) for (const sg of [-1, 1]) { const q = w / 2 - 0.15; railing(d, [ex - ux * 1 - uz * q * sg, s.top, ez - uz * 1 + ux * q * sg], [ex - ux * 13 - uz * q * sg, s.top, ez - uz * 13 + ux * q * sg], col, seed + sg); }
      // depth mark painted at the end: «Глибина» is left to the sign makers; a red-white post is enough here
      d.mat('paint', 0xf0ede2).cyl(ex - ux * 0.6 + uz * (w / 2 - 0.3), s.top, ez - uz * 0.6 - ux * (w / 2 - 0.3), 0.06, 0.06, 1.6, 6); d.color(0xc23a2a).cyl(ex - ux * 0.6 + uz * (w / 2 - 0.3), s.top + 0.9, ez - uz * 0.6 - ux * (w / 2 - 0.3), 0.065, 0.065, 0.35, 6);
      if (seed % 2) lifebuoy(d, ex - ux * 2 + uz * (w / 2 - 0.2), s.top + 1.05, ez - uz * 2 - ux * (w / 2 - 0.2), Math.atan2(ux, uz) + Math.PI / 2);
      break;
    }
    case 'pier': case 'wharf': case 'jetty': { // deck on piles
      const wood = s.cls === 'jetty' || (s.cls === 'pier' && Math.abs(bb.maxX - bb.minX) * Math.abs(bb.maxZ - bb.minZ) < 200 && seed % 3 === 0);
      const top = s.cls === 'wharf' && port ? 2.2 : s.top, col = RAILS[seed % RAILS.length];
      let y = top; if (s.cls === 'jetty') { const g = env.ground(s.ring[0], s.ring[1]); y = Math.max(top, g + 0.35); }
      b.mat(wood ? 'wood' : 'concrete', wood ? 0xb9a888 : CONC);
      const lip = inset(s.ring, 0.06);
      b.prism(s.ring, y - 0.34, y - 0.05, { bottom: true, top: false, ao: 0.7 }); b.prism(lip, y - 0.05, y, { ao: 1 });
      // piles + cross beams
      const step = s.cls === 'wharf' ? 6 : 4.2; b.mat('concrete', DARKC);
      if (s.axis) blocks(s.axis, step, (x, z, ry) => {
        if (env.ground(x, z) > y - 0.4) return; const q = Math.max(0.35, s.w! / 2 - 0.45), sx = Math.sin(ry), cz = Math.cos(ry);
        for (const sg of [-1, 1]) b.cyl(x + sx * q * sg, -4, z + cz * q * sg, 0.24, 0.22, y + 3.66, 8, { top: false, ao: 0.6 });
        b.beam([x - sx * (q + 0.35), y - 0.52, z - cz * (q + 0.35)], [x + sx * (q + 0.35), y - 0.52, z + cz * (q + 0.35)], 0.36, 0.36, true);
      });
      else { const inn = inset(s.ring, 0.6); for (let x = bb.minX + 0.6; x < bb.maxX; x += step) for (let z = bb.minZ + 0.6; z < bb.maxZ; z += step) if (pointInRing(x, z, inn) && env.ground(x, z) < y - 0.4) b.cyl(x, -4, z, 0.26, 0.24, y + 3.66, 8, { top: false, ao: 0.6 }); }
      surf(s.ring, y, 0.45);
      const es = edgesInWater(s.ring, env); let far: (typeof es)[0] | null = null; for (const e of es) if (!far || e.d > far.d) far = e;
      for (const [i, e] of es.entries()) {
        const mx = (e.ax + e.bx) / 2, mz = (e.az + e.bz) / 2, ry = Math.atan2(e.nx, e.nz);
        if (e === far || (e.L > 14 && i % 2 === 0)) ladder(d, mx, mz, ry, y);
        if (s.cls === 'jetty') { if (e.L > 4) for (let q = 2; q < e.L; q += 5) d.mat('paint', 0x5a4c3c).cyl(e.ax + (e.bx - e.ax) * q / e.L, y - 1.5, e.az + (e.bz - e.az) * q / e.L, 0.1, 0.1, 2.1, 6); continue; }
        if (s.cls === 'wharf') { fenders(o, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, y, seed + i); continue; }
        // railings along the sides, the end stays open: that is where one jumps
        if (e === far || e.L < 1.6) continue;
        const k = 0.12, t0 = 0.4 / e.L, t1 = 1 - 1.4 / e.L; if (t1 - t0 < 0.2) continue;
        railing(d, [e.ax - e.nx * k + (e.bx - e.ax) * t0, y, e.az - e.nz * k + (e.bz - e.az) * t0], [e.ax - e.nx * k + (e.bx - e.ax) * t1, y, e.az - e.nz * k + (e.bz - e.az) * t1], col, seed + i);
        o.statics.push({ kind: 'segment', ax: e.ax - e.nx * k + (e.bx - e.ax) * t0, az: e.az - e.nz * k + (e.bz - e.az) * t0, bx: e.ax - e.nx * k + (e.bx - e.ax) * t1, bz: e.az - e.nz * k + (e.bz - e.az) * t1, thickness: 0.1, y0: y, y1: y + 1.05, tag: 'railing' });
      }
      if (far && s.cls === 'pier') { lifebuoy(d, far.ax - far.nx * 0.12, y + 0.8, far.az - far.nz * 0.12, Math.atan2(far.nx, far.nz)); if (seed % 2) lampPost(o, far.ax - far.nx * 0.5 + (far.bx - far.ax) * 0.1, y, far.az - far.nz * 0.5 + (far.bz - far.az) * 0.1); }
      break;
    }
    case 'pontoon': b.mat('concrete', 0x8f9a9c); b.prism(s.ring, -0.5, s.top, { ao: 0.6 }); surf(s.ring, s.top, 1); for (const e of edgesInWater(s.ring, env)) fenders(o, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, s.top, seed); break;
    case 'groyne': { // short stub of dumped blocks with a rough concrete cap
      b.mat('concrete', CONC2); const cap = inset(s.ring, 0.25); b.prism(cap, -2.5, s.top, { ao: 0.55 }); surf(cap, s.top, 3);
      for (const [i, e] of edgesInWater(s.ring, env, 0).entries()) for (let q = 0.6; q < e.L; q += 0.5 + r() * 1.3) { const t = q / e.L, off = r() * r() * 3.2; rubble(o, e.ax + (e.bx - e.ax) * t + e.nx * off, e.az + (e.bz - e.az) * t + e.nz * off, 0.15 - off * 0.32 + (r() - 0.5) * 0.4, 0.45 + r() * r() * 1.5, i); }
      break;
    }
    case 'massif': b.mat('concrete', CONC); b.prism(s.ring, -5, s.top, { ao: 0.5 }); surf(s.ring, s.top, 4); for (const e of edgesInWater(s.ring, env)) if (e.L > 6) ladder(d, (e.ax + e.bx) / 2, (e.az + e.bz) / 2, Math.atan2(e.nx, e.nz), s.top); break;
    case 'mole': { // detached port breakwater: caisson, crown slab, parapet on the sea side, armour stone outside
      const top = s.top; b.mat('concrete', CONC2); b.prism(s.ring, -9, top - 0.25, { ao: 0.45, top: false }); b.mat('concrete', CONC); b.prism(inset(s.ring, -0.12), top - 0.25, top, { bottom: true }); surf(s.ring, top, 6);
      for (const [i, e] of edgesInWater(s.ring, env).entries()) {
        if (e.L < 6) continue; const sea = e.nx * 0.93 - e.nz * 0.36 > 0.25;
        if (sea) { // parapet
          const n = Math.max(1, Math.round(e.L / 8)); for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n - 0.03 / (e.L / n) / n, P = (t: number, off: number): [number, number] => [e.ax + (e.bx - e.ax) * t - e.nx * off, e.az + (e.bz - e.az) * t - e.nz * off]; const p = [P(t0, 0.35), P(t1, 0.35), P(t1, 1.25), P(t0, 1.25)]; b.color(CONC, 0.9 + r() * 0.2); b.prism(p.flat(), top, top + 1.25 + (r() - 0.5) * 0.04, { ao: 0.75 }); }
          const q: [number, number][] = [[e.ax - e.nx * 0.8, e.az - e.nz * 0.8], [e.bx - e.nx * 0.8, e.bz - e.nz * 0.8]]; o.statics.push({ kind: 'segment', ax: q[0][0], az: q[0][1], bx: q[1][0], bz: q[1][1], thickness: 0.9, y0: top, y1: top + 1.25, tag: 'wall' });
          rubbleStrip(b, [e.ax, e.az, e.bx, e.bz], e.nx, e.nz, 7, 1.7, seed + i);
          for (let t = 1; t < e.L; t += 1.9) for (let k = 0; k < 2; k++) { const off = 0.8 + k * 2.1 + r() * 1.2; o.tetrapods.push({ x: e.ax + (e.bx - e.ax) * t / e.L + e.nx * off, z: e.az + (e.bz - e.az) * t / e.L + e.nz * off, y: 1.1 - k * 0.95 + r() * 0.4, s: 1.25 + r() * 0.35, r: r() * 6.28, v: 0 }); }
        } else { // harbour side: bollards, tyres
          fenders(o, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, top, seed + i); bollards(o, e.ax, e.az, e.bx, e.bz, e.nx, e.nz, top);
        }
      }
    }
  }
}
function rect(x: number, z: number, ry: number, L: number, w: number) { const c = Math.cos(ry), s = Math.sin(ry), h = L / 2, k = w / 2; return [[-h, -k], [h, -k], [h, k], [-h, k]].flatMap(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); }

export function bollards(o: Built, ax: number, az: number, bx: number, bz: number, nx: number, nz: number, y: number) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 20);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = ax + (bx - ax) * t - nx * 0.7, z = az + (bz - az) * t - nz * 0.7; o.fittings.push({ k: 1, x, y, z, ry: 0 }); o.statics.push({ kind: 'circle', x, z, r: 0.3, y0: y, y1: y + 0.7, tag: 'bollard' }); }
}
/** one model per Fitting.k; local +z = away from the wall */
export function fittingModels(): MB[] {
  const t = new MB(), b = new MB(); t.push(0, 0, 0, 0, Math.PI / 2); t.mat('paint', 0x1f2021).lathe(0, 0, [[0.26, -0.13], [0.46, -0.15], [0.54, -0.06], [0.54, 0.06], [0.46, 0.15], [0.26, 0.13], [0.26, -0.13]], 12); t.pop(); t.color(RUST).beam([0, 0.5, -0.1], [0, 1.0, -0.13], 0.04);
  b.mat('paint', 0x2a2c2e).lathe(0, 0, [[0.3, 0], [0.2, 0.12], [0.17, 0.4], [0.3, 0.5], [0.3, 0.6], [0.12, 0.68], [0, 0.68]], 10); return [t, b];
}
/** truck tyres on chains */
export function fenders(o: Built, ax: number, az: number, bx: number, bz: number, nx: number, nz: number, y: number, seed: number) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 6.5), ry = Math.atan2(nx, nz);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; if (rand01(seed, i) < 0.15) continue;
    o.fittings.push({ k: 0, x: ax + (bx - ax) * t + nx * 0.16, y: y - 1.05 + rand01(i, seed) * 0.2, z: az + (bz - az) * t + nz * 0.16, ry });
  }
}
/** sloped, lumpy strip of dumped stone: cheap at any distance, boulders are added on top close by */
export function rubbleStrip(b: MB, p: number[], nx: number | null, nz: number | null, width: number, topY: number | ((x: number, z: number) => number), seed: number) {
  const cols = 5, secs: V3[][] = []; const T = typeof topY === 'number' ? () => topY : topY;
  for (let k = 2; k < p.length; k += 2) {
    const dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.round(l / 2.2));
    for (let j = k === 2 ? 0 : 1; j <= n; j++) {
      const t = j / n, x = p[k - 2] + dx * t, z = p[k - 1] + dz * t; let ox = nx ?? -dz / l, oz = nz ?? dx / l;
      if (nx === null && j === n && k + 2 < p.length) { const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], m = Math.hypot(ex, ez) || 1; ox = ox - ez / m; oz = oz! + ex / m; const q = Math.hypot(ox, oz) || 1; ox /= q; oz /= q; }
      const row: V3[] = [], ty = T(x, z);
      for (let c = 0; c < cols; c++) { const u = c / (cols - 1), nse = rand01(x * 3.1, z * 3.1, c + seed) - 0.5, off = -1.5 + (width + 1.5) * u + nse * 0.7; row.push([x + ox * off, (nx === null && c === 0 ? ty - 0.7 : ty * (1 - u)) + -1.9 * u + nse * 0.9 * (c ? 1 : 0.2), z + oz! * off]); }
      secs.push(row);
    }
  }
  if (secs.length < 2) return; b.mat('rock', ROCK);
  b.loft(secs, (i, j) => 0.55 + 0.5 * rand01(i * 7.7, j * 3.3, seed), true);
}

// ───────────────────────────────────────────── shore runs
export function buildRun(run: Run, idx: number, sectionOf: (x: number, z: number) => Built, env: Env, port: (x: number, z: number) => boolean) {
  const p = run.p; groundAt = env.ground;
  if (run.kind === 'rock') {
    // cut in ≤ 60 m pieces so each lands in its own section
    for (let i = 0; i + 2 < p.length;) {
      const piece = [p[i], p[i + 1]]; let l = 0, j = i;
      while (j + 2 < p.length && l < 60) { l += Math.hypot(p[j + 2] - p[j], p[j + 3] - p[j + 1]); j += 2; piece.push(p[j], p[j + 1]); }
      const o = sectionOf(piece[0], piece[1]), topAt = (x: number, z: number) => Math.min(1.7, Math.max(0.4, env.ground(x, z) + 0.22));
      rubbleStrip(o.base, piece, null, null, 5, topAt, idx);
      for (let k = 2; k < piece.length; k += 2) {
        const dx = piece[k] - piece[k - 2], dz = piece[k + 1] - piece[k - 1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
        for (let s = 0.5; s < L; s += 0.75) { const x0 = piece[k - 2] + dx * s / L, z0 = piece[k - 1] + dz * s / L, h = rand01(x0, z0), off = -1.2 + h * 5.4; const u = (off + 1.5) / 6.5, sz = 0.38 + rand01(z0, x0) ** 3 * 1.35; rubble(o, x0 + nx * off, z0 + nz * off, topAt(x0, z0) * (1 - u) - 1.9 * u + sz * 0.16, sz, idx); }
      }
      i = j;
    }
    return;
  }
  if (run.kind !== 'quay') return;
  for (let k = 2; k < p.length; k += 2) {
    const ax = p[k - 2], az = p[k - 1], bx = p[k], bz = p[k + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.2) continue;
    const ux = (bx - ax) / l, uz = (bz - az) / l, nx = -uz, nz = ux; // water side
    const n = Math.max(1, Math.round(l / 48));
    for (let q = 0; q < n; q++) {
      const t0 = q / n, t1 = (q + 1) / n, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const o = sectionOf(mx, mz), b = o.base, isPort = port(mx, mz);
      let top = 2.2; if (!isPort) top = Math.min(2.6, Math.max(1.1, env.ground(mx - nx * 14, mz - nz * 14)));
      // how wide may the apron be before it meets the opposite side of a narrow mole?
      let W = 0; for (let w = 1; w <= 11; w++) { if (env.sdf(mx - nx * w, mz - nz * w) < -w * 0.72) W = w; else break; } W = Math.max(1.3, W + 0.5);
      const P = (x: number, z: number, off: number, y: number): V3 => [x - nx * off, y, z - nz * off];
      const jit = 0.94 + rand01(mx, mz) * 0.12; b.mat('concrete', CONC2, jit);
      const sub = Math.max(1, Math.round((l / n) / 12)); // panels of the wall face
      for (let s = 0; s < sub; s++) { const g0 = s / sub, g1 = (s + 1) / sub, ex0 = x0 + (x1 - x0) * g0, ez0 = z0 + (z1 - z0) * g0, ex1 = x0 + (x1 - x0) * g1, ez1 = z0 + (z1 - z0) * g1; b.color(CONC2, jit * (0.93 + rand01(ex1, ez1) * 0.14)); b.quad(P(ex0, ez0, 0.12, -7), P(ex1, ez1, 0.12, -7), P(ex1, ez1, 0.12, top - 0.55), P(ex0, ez0, 0.12, top - 0.55), 0.45, 0.95); }
      // coping beam, proud of the wall
      b.color(CONC, jit); b.quad(P(x0, z0, 0.12, top - 0.55), P(x1, z1, 0.12, top - 0.55), P(x1, z1, 0, top - 0.5), P(x0, z0, 0, top - 0.5), 0.5); b.quad(P(x0, z0, 0, top - 0.5), P(x1, z1, 0, top - 0.5), P(x1, z1, 0, top - 0.02), P(x0, z0, 0, top - 0.02)); b.quad(P(x0, z0, 0, top - 0.02), P(x1, z1, 0, top - 0.02), P(x1, z1, 0.1, top + 0.08), P(x0, z0, 0.1, top + 0.08), 1.1);
      b.quad(P(x0, z0, 0.1, top + 0.08), P(x1, z1, 0.1, top + 0.08), P(x1, z1, 1.1, top + 0.08), P(x0, z0, 1.1, top + 0.08), 1, 1, [0, 0, l / n, 1]);
      const y1 = top + 0.035; b.color(DARKC, 1.05 * jit); b.quad(P(x0, z0, 1.1, y1), P(x1, z1, 1.1, y1), P(x1, z1, W, y1), P(x0, z0, W, y1), 0.92, 1, [0, 0, l / n, W - 1.1]); b.quad(P(x0, z0, W, y1), P(x1, z1, W, y1), P(x1, z1, W, y1 - 1.6), P(x0, z0, W, y1 - 1.6), 0.8, 0.5);
      const ring = [...P(x0, z0, 0, 0), ...P(x1, z1, 0, 0), ...P(x1, z1, W, 0), ...P(x0, z0, W, 0)].filter((_, i) => i % 3 !== 1);
      o.surfaces.push({ ring, heightAt: () => top + 0.05, thickness: 5, tag: 'quay' });
      if (l / n > 7) { fenders(o, x0, z0, x1, z1, nx, nz, top, idx + q); bollards(o, x0, z0, x1, z1, nx, nz, top + 0.06); if (rand01(mz, mx) < 0.4) ladder(o.detail, mx, mz, Math.atan2(nx, nz), top); }
    }
  }
}
