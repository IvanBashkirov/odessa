// Trains of Odesa-Holovna on the real rails: they stand, whistle, crawl out over the points and gather speed; others come in.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { RoadsApi } from '@/systems/roads/api';
import type { RailLine, TransitData } from './derive';
const CARL = 24.5, DARK = 0x2a2c2e; type Kind = 'coach' | 'emu' | 'emuHead' | 'loco' | 'wagon' | 'tank';
interface Path { pts: number[]; cum: Float64Array; length: number }
interface Train { path: Path; cars: Kind[]; s: number; v: number; dir: 1 | -1; state: 'stand' | 'go'; t: number; end: number; shunt: boolean; cap: number }
const LEN: Record<Kind, number> = { coach: CARL, emu: CARL, emuHead: CARL, loco: 19.5, wagon: 14.6, tank: 12.4 };
const mk = (l: { pts: number[] }): Path => { const n = l.pts.length / 2, c = new Float64Array(n); for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(l.pts[i * 2] - l.pts[i * 2 - 2], l.pts[i * 2 + 1] - l.pts[i * 2 - 1]); return { pts: l.pts, cum: c, length: c[n - 1] }; };
export class Trains {
  list: Train[] = []; private inst = new Map<Kind, THREE.InstancedMesh[]>(); private ready = false; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private one = new THREE.Vector3(1, 1, 1); private at3 = new THREE.Vector3(); shown = 0;
  constructor(readonly ctx: GameContext, readonly R: RoadsApi, D: TransitData) {
    // platforms 2, 4, 5, 7, 9 are taken by the standing trains of the station itself
    const line = (p: number, d: RegExp) => D.rail.find((l) => l.platform === p && d.test(l.dest.uk ?? '')); const add = (l: RailLine | undefined, cars: Kind[], state: Train['state'], t: number) => { if (!l) return; const path = mk(l), len = cars.reduce((a, c) => a + LEN[c], 0); this.list.push({ path, cars, s: state === 'stand' ? len + 14 : 3600, v: state === 'stand' ? 0 : 14, dir: state === 'stand' ? 1 : -1, state, t, end: 5200, shunt: false, cap: 22 }); };
    const C = (n: number): Kind[] => ['loco', ...Array(n).fill('coach')] as Kind[], E = (n: number): Kind[] => ['emuHead', ...Array(n).fill('emu'), 'emuHead'] as Kind[];
    add(line(1, /Київ/), C(9), 'stand', 55); add(line(3, /Подільськ/), E(4), 'go', 0); add(line(6, /Білгород/), E(4), 'stand', 150); add(line(8, /Вознесенськ/), C(6), 'go', 0);
    D.shunt.slice(0, 3).forEach((l, i) => { const path = mk(l), cars: Kind[] = ['loco', 'wagon', i % 2 ? 'tank' : 'wagon', 'tank', 'wagon', 'wagon']; const len = cars.reduce((a, c) => a + LEN[c], 0); if (path.length > len + 60) this.list.push({ path, cars, s: len + 6, v: 0, dir: 1, state: 'stand', t: 8 + i * 9, end: path.length - 6, shunt: true, cap: 3.2 }); });
  }
  async load() {
    const [{ Builder }, { material }, { coach }] = await Promise.all([import('@/landmarks/privoz/builder'), import('@/landmarks/privoz/mats'), import('@/landmarks/vokzal/parts')]); const need = new Map<Kind, number>(); for (const t of this.list) for (const c of t.cars) need.set(c, (need.get(c) ?? 0) + 1);
    for (const [k, n] of need) { const b = new Builder(); let j = 0; if (k === 'coach' || k === 'emu' || k === 'emuHead') coach(b, k, () => (j++ % 3 ? 0xffe2ae : 0x6b6a60)); else this.body(b, k); const a: THREE.InstancedMesh[] = []; for (const key of b.bufs.keys()) { const M = material(this.ctx, key); const im = new THREE.InstancedMesh(b.geometry(key, M.repeat), M.mat, n); im.frustumCulled = false; im.count = 0; im.castShadow = key === 'train' || key === 'paint'; im.receiveShadow = true; im.name = `trains:${k}:${key}`; this.ctx.scene.add(im); a.push(im); } this.inst.set(k, a); } this.ready = true;
  }
  private body(b: any, k: Kind) {
    const L = LEN[k] - 1.2, bog = (z: number) => { for (const s of [-1, 1]) { b.box('paint', 0x34373a, s * 1.02, 0.42, z, 0.12, 0.42, 3.4, ''); for (const w of [-1.2, 0, 1.2]) if (w || k === 'loco') { b.box('paint', 0x4a4744, s * 0.8, 0.02, z + w, 0.14, 0.92, 0.92, ''); } } }; bog(-L * 0.31); bog(L * 0.31); b.box('paint', DARK, 0, 0.92, 0, 2.7, 0.24, L, '');
    if (k === 'loco') { const G = 0x2d6b4d, R = 0xa8322a, Y = 0xe3c04a; b.box('paint', G, 0, 1.15, 0, 3.02, 2.45, L - 1.6, ''); for (const s of [-1, 1]) { b.box('paint', G, 0, 1.15, s * (L / 2 - 0.62), 2.86, 1.3, 1.3, ''); b.box('glass', 0x20282c, 0, 2.42, s * (L / 2 - 0.72), 2.5, 0.92, 0.5, ''); b.box('paint', G, 0, 3.3, s * (L / 2 - 0.85), 2.86, 0.3, 0.9, ''); b.box('paint', R, 0, 0.55, s * (L / 2 - 0.02), 2.9, 0.62, 0.12, ''); for (const x of [-1, 1]) b.box('paint', 0xf3ecd0, x * 0.95, 1.62, s * (L / 2 + 0.04), 0.34, 0.34, 0.06, ''); b.box('paint', Y, s * 1.515, 1.82, 0, 0.02, 0.2, L - 2.2, ''); b.box('paint', R, s * 1.515, 1.58, 0, 0.02, 0.16, L - 2.2, ''); for (let i = -2; i <= 2; i++) b.box('paint', 0x223a30, s * 1.52, 2.35, i * 2.5, 0.03, 0.72, 1.4, ''); } b.box('paint', 0x7f8a86, 0, 3.6, 0, 2.5, 0.28, L - 2.6, ''); for (const s of [-1, 1]) { b.bar('metal', 0x8a8f92, [0, 3.95, s * 4.4], [0, 4.7, s * 5.6], 0.08); b.bar('metal', 0x8a8f92, [0, 4.7, s * 5.6], [0, 5.35, s * 4.7], 0.07); b.box('metal', 0x8a8f92, 0, 5.35, s * 4.7, 1.7, 0.06, 0.22, ''); } }
    else if (k === 'wagon') { const c = 0x7a4a38; b.box('paint', c, 0, 1.16, 0, 3.0, 2.2, L, 'b'); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) b.box('paint', 0x68402f, s * 1.53, 1.16, -L / 2 + 0.6 + (i * (L - 1.2)) / 7, 0.1, 2.2, 0.16, ''); b.box('paint', 0xc9b88a, 0, 3.3, 0, 2.7, 0.16, L - 0.5, ''); }
    else { b.box('paint', 0x9a9d98, 0, 1.25, 0, 2.0, 2.3, L - 0.8, ''); b.box('paint', 0x9a9d98, 0, 1.6, 0, 2.7, 1.55, L - 0.9, ''); b.box('paint', 0x55595a, 0, 3.5, 0, 0.9, 0.35, 0.9, ''); }
  }
  private pt(p: Path, s: number, o: { x: number; z: number }) { s = Math.max(0, Math.min(p.length, s)); let lo = 1, hi = p.cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (p.cum[m] < s) lo = m + 1; else hi = m; } const t = (s - p.cum[lo - 1]) / (p.cum[lo] - p.cum[lo - 1] || 1); o.x = p.pts[lo * 2 - 2] + (p.pts[lo * 2] - p.pts[lo * 2 - 2]) * t; o.z = p.pts[lo * 2 - 1] + (p.pts[lo * 2 + 1] - p.pts[lo * 2 - 1]) * t; }
  private horn(t: Train, kind: string) { const o = { x: 0, z: 0 }; this.pt(t.path, t.s, o); if (Math.hypot(o.x - this.ctx.focus.x, o.z - this.ctx.focus.z) < 1500) this.ctx.bus.emit('audio:play', { kind, at: { x: o.x, y: this.ctx.terrain.heightAt(o.x, o.z) + 3, z: o.z } } as any); }
  update(dt: number) {
    for (const t of this.list) {
      const len = t.cars.reduce((a, c) => a + LEN[c], 0); if (t.state === 'stand') { t.t -= dt; if (t.t <= 0) { t.state = 'go'; t.v = 0; if (t.dir > 0) this.horn(t, t.shunt ? 'shunting' : 'train_horn'); } continue; }
      const lo = len + (t.shunt ? 6 : 14); const room = t.dir > 0 ? t.end - t.s : t.s - lo; const yard = t.s < 900 ? 6.5 : t.s < 1700 ? 12 : t.cap; const vt = Math.min(t.shunt ? t.cap : yard, t.dir < 0 || t.shunt ? Math.sqrt(2 * 0.28 * Math.max(0, room)) + 0.12 : 99); t.v += Math.max(-0.5 * dt, Math.min(0.32 * dt, vt - t.v)); t.s += t.dir * t.v * dt;
      if (room < 0.3) { t.s = t.dir > 0 ? t.end : lo; if (t.shunt) { t.dir = -t.dir as 1 | -1; t.state = 'stand'; t.t = 12; t.v = 0; } else if (t.dir > 0) { t.dir = -1; t.state = 'stand'; t.t = 60; } else { t.dir = 1; t.state = 'stand'; t.t = 110; t.v = 0; this.horn(t, 'station_chime'); } }
    }
    if (!this.ready) return; const n = new Map<Kind, number>(), a = { x: 0, z: 0 }, b = { x: 0, z: 0 }, c = this.ctx.camera.position; this.shown = 0;
    for (const t of this.list) { let s = t.s; t.cars.forEach((k, i) => { const l = LEN[k]; this.pt(t.path, s - l * 0.18, a); this.pt(t.path, s - l * 0.82, b); s -= l; const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; if (Math.hypot(x - c.x, z - c.z) > 1600 * this.ctx.settings.viewScale) return; const ya = this.y(a), yb = this.y(b); const last = i === t.cars.length - 1; // front of a model is +Z
      this.e.set(-Math.atan2(ya - yb, l * 0.64), Math.atan2(a.x - b.x, a.z - b.z) + (k === 'emuHead' && last ? Math.PI : 0), 0); if (k === 'emuHead' && last) this.e.x = -this.e.x; this.m.compose(this.at3.set(x, (ya + yb) / 2, z), this.q.setFromEuler(this.e), this.one); const j = n.get(k) ?? 0; for (const im of this.inst.get(k) ?? []) im.setMatrixAt(j, this.m); n.set(k, j + 1); this.shown++; }); }
    for (const [k, l] of this.inst) for (const im of l) { im.count = n.get(k) ?? 0; im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true; }
  }
  private y(p: { x: number; z: number }) { return this.ctx.terrain.heightAt(p.x, p.z) + 0.2; }
  dispose() { for (const l of this.inst.values()) for (const im of l) { im.removeFromParent(); im.geometry.dispose(); } }
}
