// Site: everything a seaside landmark module needs to author in WORLD coordinates and get one or two draw calls out.
import * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import { Geo, PAT, hex, tmpl, type AddOpts, type RGB } from './geo';
import { toMesh, poolMaterial } from './material';
import { jetMaterial, JetBuilder } from './jets';
import { library, palm } from './props';
import { Crowd, type Item } from './batch';
import { packing, part, type Part } from './kit';
import { tint } from './bake';
import { addLamps, type LampDef } from './lamps';

export type P2 = [number, number];
export const pairs = (a: ArrayLike<number>): P2[] => { const o: P2[] = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
/** offset an open polyline to its left (as seen walking along it, +d = left when x east / z south) */
export function offset(l: P2[], d: number): P2[] {
  return l.map((p, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)]; let nx = 0, nz = 0; const add = (u: P2, v: P2) => { const dx = v[0] - u[0], dz = v[1] - u[1], k = Math.hypot(dx, dz) || 1; nx += dz / k; nz += -dx / k; }; if (i > 0) add(a, p); if (i < l.length - 1) add(p, b); const k = Math.hypot(nx, nz) || 1, m = i > 0 && i < l.length - 1 ? Math.min(1.6, 2 / k) : 1; return [p[0] + nx / k * d * m, p[1] + nz / k * d * m]; });
}
/** resample a polyline at a fixed step */
export function resample(l: P2[], step: number): P2[] {
  const o: P2[] = [l[0]]; let need = step;
  for (let i = 1; i < l.length; i++) { let [ax, az] = l[i - 1]; const [bx, bz] = l[i]; let len = Math.hypot(bx - ax, bz - az); while (len >= need) { const t = need / len; ax += (bx - ax) * t; az += (bz - az) * t; o.push([ax, az]); len -= need; need = step; } need -= len; }
  const e = l[l.length - 1], q = o[o.length - 1]; if (Math.hypot(e[0] - q[0], e[1] - q[1]) > step * 0.3) o.push(e); else o[o.length - 1] = e; return o;
}

export class Site {
  /** landmarks are built in slices: `await s.breathe()` between parts gives the frame back after 5 ms of work */
  private t0 = -1; private done: Geo[] = []; readonly slices: number[] = [];
  async breathe(force = false) { const t = performance.now(), ms = this.t0 < 0 ? 0 : t - this.t0; if (!force && this.t0 >= 0 && ms < 4) return; if (this.t0 >= 0) this.slices.push(+ms.toFixed(1)); await new Promise<void>((r) => setTimeout(r)); this.t0 = performance.now(); }
  g = new Geo(); cut = new Geo(); jets = new JetBuilder();
  statics: StaticShape[] = []; surfaces: SurfacePatch[] = []; lamps: LampDef[] = []; group = new THREE.Group(); low = new Geo();
  private items: Item[] = []; private parts: Record<string, Part> = {}; private todo = new Map<string, () => void>();
  private poolGeo: THREE.BufferGeometry[] = [];
  constructor(readonly ctx: GameContext, readonly id: string, readonly ox: number, readonly oz: number) {}
  H = (x: number, z: number) => this.ctx.terrain.heightAt(x, z);
  /** author in world coordinates */
  world(fn: (g: Geo) => void, g?: Geo) { if (!g) { if (this.g.n > 9000) { this.done.push(this.g); this.g = new Geo(); } g = this.g; } const q = g; q.at(-this.ox, 0, -this.oz, 0, () => fn(q)); return this; }
  letters(fn: (g: Geo) => void) { return this.world(fn, this.cut); }
  prop(name: string, x: number, z: number, yaw = 0, a = 0, b = 0, y = this.H(x, z), o: AddOpts = {}) {
    const p = library()[name]; if (!p) return; if (Object.keys(o).length === 0) { if (!this.todo.has(name)) this.todo.set(name, () => { this.parts[name] = part(name, p); }); this.items.push({ type: name, x, y, z, yaw, a: tint(a), b: tint(b) }); } else { const from = this.g; from.at(-this.ox, 0, -this.oz, 0, () => from.add(p.near, x, y, z, yaw, { tints: [tint(a), tint(b)], ...o })); }
    if (p.solid) { if (typeof p.solid === 'number') this.statics.push({ kind: 'circle', x, z, r: p.solid, y0: y - 0.2, y1: y + (p.h ?? 1), tag: 'prop' }); else this.rect(x, z, yaw, p.solid[0], p.solid[1], y - 0.2, y + (p.h ?? 1)); }
    if (name === 'lantern') this.lamps.push({ x, y: y + 3.85, z, kind: 'bulb', range: 17, intensity: 0.8, color: 0xffcf96 });
  }
  /** potted palm; 4 seeds and half-metre heights share templates */
  palm(x: number, y: number, z: number, h: number, seed: number) {
    const H2 = Math.round(h * 2) / 2, sd = ((seed % 4) + 4) % 4 + 1, k = `palm:${H2}:${sd}`, q = (n: 0 | 1 | 2) => tmpl((g) => palm(g, H2, true, sd, n));
    if (!this.todo.has(k)) this.todo.set(k, () => { const mid = q(1); this.parts[k] = { lods: [[q(0), 30], [mid, 85], [q(2), 1500]], shade: mid, castTo: 110 }; }); this.items.push({ type: k, x, y, z, yaw: seed * 1.7 });
  }
  corners(x: number, z: number, yaw: number, w: number, d: number): number[] { const s = Math.sin(yaw), k = Math.cos(yaw), o: number[] = []; for (const [u, v] of [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]]) o.push(x + u * k + v * s, z - u * s + v * k); return o; }
  rect(x: number, z: number, yaw: number, w: number, d: number, y0: number, y1: number, tag = 'landmark') { this.statics.push({ kind: 'poly', ring: this.corners(x, z, yaw, w, d), y0, y1, tag }); }
  floor(ring: number[], y: number | ((x: number, z: number) => number), thickness = 0.6, tag = 'concrete') { this.surfaces.push({ ring, heightAt: typeof y === 'number' ? () => y : y, thickness, tag }); }
  /** flat strip between two offsets of a line; y constant or per point */
  band(l: P2[], d0: number, d1: number, y0: number | ((p: P2) => number), y1: typeof y0 = y0, g: Geo = this.g) {
    const a = offset(l, d0), b = offset(l, d1), f = (y: typeof y0, p: P2) => (typeof y === 'number' ? y : y(p));
    for (let i = 0; i < l.length - 1; i++) { const A = a[i], B = a[i + 1], C = b[i + 1], D = b[i]; g.quad([A[0], f(y0, A), A[1]], [B[0], f(y0, B), B[1]], [C[0], f(y1, C), C[1]], [D[0], f(y1, D), D[1]]); }
  }
  bandRing(l: P2[], d0: number, d1: number): number[] { return [...offset(l, d0).flat(), ...offset(l, d1).reverse().flat()]; }
  /** shallow water polygon with a rim */
  pool(ring: number[], y: number, o: { rim?: RGB; rimW?: number; h?: number } = {}) {
    const sh = new THREE.ShapeUtils(); void sh; const c = pairs(ring).map(([x, z]) => new THREE.Vector2(x - this.ox, z - this.oz)); const tr = THREE.ShapeUtils.triangulateShape(c, []);
    const pos = new Float32Array(c.length * 3), nor = new Float32Array(c.length * 3); c.forEach((v, i) => { pos.set([v.x, y, v.y], i * 3); nor[i * 3 + 1] = 1; });
    const idx: number[] = []; for (const [p, q, r] of tr) { const cr = (c[q].x - c[p].x) * (c[r].y - c[p].y) - (c[q].y - c[p].y) * (c[r].x - c[p].x); if (cr > 0) idx.push(p, r, q); else idx.push(p, q, r); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); this.poolGeo.push(g);
    const h = o.h ?? 0.35, w = o.rimW ?? 0.4; this.world((k) => { k.brush(o.rim ?? hex('#EFE9DA'), { pat: PAT.plaster, gloss: 0.15 }); const l = pairs([...ring, ring[0], ring[1]]); for (let i = 0; i < l.length - 1; i++) { const [ax, az] = l[i], [bx, bz] = l[i + 1], len = Math.hypot(bx - ax, bz - az); if (len < 0.05) continue; k.box((ax + bx) / 2, y - h + 0.12, (az + bz) / 2, len + w * 0.7, h, w, { yaw: Math.atan2(-(bz - az), bx - ax) }); } });
  }
  async finish(update?: (dt: number, ctx: GameContext) => void): Promise<{ object: THREE.Object3D; low?: THREE.Object3D; collision: { statics: StaticShape[]; surfaces: SurfacePatch[] }; update?: (dt: number, ctx: GameContext) => void; dispose(): void }> {
    const O = { x: this.ox, z: this.oz }, G = this.group;
    this.done.push(this.g); for (const g of this.done) if (g.n) { await this.breathe(); G.add(toMesh(this.ctx, g, O)); } this.done.length = 0; await this.breathe(); if (this.cut.n) G.add(toMesh(this.ctx, this.cut, O, { cutout: true, cast: false }));
    if (this.poolGeo.length) { const m = poolMaterial(this.ctx); const n = this.poolGeo.reduce((s, q) => s + q.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx: number[] = []; let b = 0; for (const q of this.poolGeo) { pos.set(q.attributes.position.array as Float32Array, b * 3); nor.set(q.attributes.normal.array as Float32Array, b * 3); for (const i of q.index!.array) idx.push(i + b); b += q.attributes.position.count; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); const me = new THREE.Mesh(g, m); me.position.set(O.x, 0, O.z); me.receiveShadow = true; G.add(me); }
    if (this.jets.count) { const me = new THREE.Mesh(this.jets.geometry(O.x, O.z), jetMaterial(this.ctx)); me.position.set(O.x, 0, O.z); me.renderOrder = 5; G.add(me); }
    let crowd: Crowd | null = null; if (this.items.length) { for (const f of this.todo.values()) { await this.breathe(); f(); } await this.breathe(true); const steps = packing(this.parts); let st = steps.next(); while (!st.done) { await this.breathe(); st = steps.next(); } const kit = st.value; await this.breathe(); crowd = new Crowd(this.ctx, 'landmark:' + this.id + '-props', kit, this.items.length + 1); await this.breathe(); crowd.set(this.items); crowd.group.userData.moving = true; G.add(crowd.group); }
    await this.breathe(); const off = this.lamps.length ? addLamps(this.ctx, 'landmark:' + this.id, this.lamps) : null; let low: THREE.Object3D | undefined; if (this.low.n) low = toMesh(this.ctx, this.low, O, { cast: false });
    await this.breathe(true); G.userData.slices = this.slices; return { object: G, low, collision: { statics: this.statics, surfaces: this.surfaces }, update, dispose() { off?.(); crowd?.dispose(); for (const r of [G, low]) r?.traverse((q) => (q as THREE.Mesh).geometry?.dispose()); } };
  }
}
