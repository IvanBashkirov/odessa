// Life on the water: ships at anchor on the roadstead, one under way in the approach channel, small craft, buoys, beach floats, harbour lights.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { SeaApi } from '@/systems/sea/api';
import type { LandmarksApi } from '@/systems/landmarks/api';
import type { DynamicLight, Lamp, LightsApi } from '@/systems/atmosphere/api';
import { polylineLength, pointAlong } from '@/shared/geom';
import { rand01, rngFor } from '@/shared/rng';
import { Lighthouse } from './lighthouse';
import { CAST, makeBatch } from './batch';
import { CoastMaterials, disposeTree } from './materials';
import { MB, type V3 } from './mesh';

interface P { id: number; x: number; z: number }
export interface Marks { lights: (P & { name?: string; major?: boolean; colour: string; period: number; h: number })[]; buoys: (P & { type: string; colour: string; light?: string; period: number })[]; anchors: (P & { ref: string })[]; berths: P[]; marinas: P[]; dolphins: P[] }

/** strong lights whose long reflections the sea shader draws: xyz + radiant colour */
export interface SeaLamps { set(i: number, x: number, y: number, z: number, r: number, g: number, b: number): void; count: number }

interface Floater { model: number; id: number; x: number; z: number; ry: number; draft: number; s: number; cable: number; ph: number; color?: number; far: number; still: boolean; set: boolean; on: boolean }
interface Mover { model: number; id: number; path: number[]; len: number; v: number; off: number; draft: number; heel: number; far: number; on: boolean; m: THREE.Matrix4; x: number; z: number; lights: { l: DynamicLight | undefined; p: V3 }[] }
const COLS: Record<string, number> = { red: 0xc8281e, green: 0x1f7a4a, white: 0xf2f0e8, yellow: 0xe2b93b, blue: 0x2a5fa8 };
const LCOL: Record<string, [number, number, number]> = { red: [1, 0.14, 0.08], green: [0.12, 1, 0.42], white: [1, 0.92, 0.75], yellow: [1, 0.78, 0.25], blue: [0.3, 0.5, 1] };

function tanker(L: number, hullCol: number, ships: any, seed: number): MB { // product tanker built on the port agent's hull + a plain house
  const m: MB = ships.bulker({ L, hull: hullCol, seed, low: true, open: -1 }).mb; return m;
}
function buoyModel(c1: number, c2: number | null, vertical: boolean): MB {
  const m = new MB(); m.mat('paint', c1).lathe(0, 0, [[0.05, -0.8], [1.15, -0.6], [1.3, 0], [1.3, 0.55], [1.0, 0.8], [0, 0.85]], 14);
  const seg = 5; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, b = a + Math.PI / 2; for (let j = 0; j < seg; j++) { const y0 = 0.8 + j * 0.62, y1 = y0 + 0.62, r0 = 0.75 - j * 0.09, r1 = 0.75 - (j + 1) * 0.09; m.color(c2 !== null && (vertical ? k % 2 : j % 2) ? c2 : c1); m.beam([Math.cos(a) * r0, y0, Math.sin(a) * r0], [Math.cos(a) * r1, y1, Math.sin(a) * r1], 0.09); m.beam([Math.cos(a) * r0, y0, Math.sin(a) * r0], [Math.cos(b) * r1, y1, Math.sin(b) * r1], 0.05); } }
  m.color(c1).cyl(0, 3.7, 0, 0.34, 0.34, 0.12, 10, { bottom: true }); m.mat('glow', 0xffffff, 0.5).cyl(0, 3.82, 0, 0.11, 0.11, 0.3, 8); m.mat('paint', c2 ?? c1).sphere(0, 4.5, 0, 0.26, 8, 6); return m;
}
function rowboat(): MB { // шаланда-style wooden boat, 5 m
  const m = new MB(), st: V3[][] = [], L = 5, B = 0.85;
  const row = (t: number): V3[] => { const w = B * Math.pow(Math.max(0, Math.sin(Math.PI * (0.16 + t * 0.84))), 0.6), sh = 0.42 + 0.35 * (t - 0.45) ** 2 * 2, x = -L / 2 + t * L; return [[x, -0.18, 0], [x, -0.05, w * 0.62], [x, 0.2, w * 0.92], [x, sh, w]]; };
  for (let i = 0; i <= 10; i++) st.push(row(i / 10)); const mir = st.map((s) => s.map((p) => [p[0], p[1], -p[2]] as V3)), inn = st.map((s) => s.map((p) => [p[0], p[1] + 0.05, p[2] * 0.93] as V3)), inm = mir.map((s) => s.map((p) => [p[0], p[1] + 0.05, p[2] * 0.93] as V3));
  m.mat('paint', 0xffffff).loft(st); m.loft(mir, undefined, true); m.color(0x9c7a50).loft(inn, undefined, true); m.loft(inm); m.color(0x8a6a44); for (const x of [-1.5, -0.2, 1.1]) m.box(x, 0.24, 0, 0.26, 0.05, 1.5, { bottom: true }); m.color(0xb99b6a).beam([-1.6, 0.42, -0.2], [1.4, 0.44, -0.45], 0.06); m.color(0x2a2c2e).box(-2.45, 0.3, 0, 0.3, 0.5, 0.26); return m;
}
function sailboat(yachtMB: MB): MB { // the yacht with sails set
  const m = yachtMB; m.mat('sail', 0xf6f2e6); const D = 1.05, A: V3 = [0.75, D + 1.7, 0.02], C: V3 = [-3.8, D + 1.75, 0.55], T: V3 = [0.8, D + 13.2, 0.1];
  const tri = (a: V3, b: V3, c: V3, belly: number) => { const n = 6, secs: V3[][] = []; for (let i = 0; i <= n; i++) { const t = i / n, r: V3[] = []; for (let j = 0; j <= 4; j++) { const u = j / 4, p = [0, 1, 2].map((k) => (a[k] * (1 - u) + b[k] * u) * (1 - t) + c[k] * t) as V3; p[2] += Math.sin(u * Math.PI) * (1 - t) * belly; r.push(p); } secs.push(r); } m.loft(secs); m.loft(secs, undefined, true); };
  tri(A, C, T, 0.55); tri([5.4, D + 0.7, 0], [0.2, D + 1.1, 1.0], [1.0, D + 12.4, 0.05], 0.6); return m;
}

export class Afloat {
  readonly group = new THREE.Group(); private ctx: GameContext; private mats: CoastMaterials; private marks: Marks; private floaters: Floater[] = []; private lh: Lighthouse | null = null; private moving: Mover[] = [];
  private flash: { x: number; y: number; z: number; c: [number, number, number]; per: number; ph: number; k: number; own?: boolean; on?: number; dyn?: DynamicLight }[] = []; private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private n = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0); private ax = new THREE.Vector3(1, 0, 0); private q2 = new THREE.Quaternion(); private p = new THREE.Vector3(); private seenAt = -1; private fx = Infinity; private fz = Infinity;
  constructor(ctx: GameContext, mats: CoastMaterials, marks: Marks) { this.ctx = ctx; this.mats = mats; this.marks = marks; this.group.name = 'afloat'; }

  private models: THREE.BufferGeometry[] = []; private boats: THREE.BatchedMesh | null = null; private tint = new THREE.Color();
  /** register a model (everything afloat shares the paint material, so all of it is one batch) */
  private model(mb: MB): number { const g = this.mats.geoms(mb).get('paint'); this.models.push(g ?? new THREE.BufferGeometry()); return this.models.length - 1; }
  private add(model: number, o: { x: number; z: number; ry: number; draft?: number; s?: number; color?: number; cable?: number; far?: number; still?: boolean }) {
    this.floaters.push({ model, id: -1, x: o.x, z: o.z, ry: o.ry, draft: o.draft ?? 0, s: o.s ?? 1, cable: o.cable ?? 0, ph: rand01(o.x, o.z) * 100, color: o.color, far: o.far ?? 900, still: !!o.still, set: false, on: true });
  }
  private instances(mb: MB, list: { x: number; z: number; ry: number; draft?: number; s?: number; color?: number }[], far: number) { const m = this.model(mb); for (const l of list) this.add(m, { ...l, far }); }
  private anchored: { x: number; z: number }[] = [];
  async build() {
    const { ctx, marks } = this, sea = ctx.use<SeaApi>('sea'); if (!sea) return;
    const lights = ctx.use<LightsApi>('lights'), lamps: Lamp[] = [];
    let ships: any = null; try { ships = await import('@/landmarks/port_lib/ships'); } catch (e) { console.warn('[coast] no ship models', e); }
    // ── roadstead: charted anchor berths of the port + the outer anchorage everybody watches from the beaches
    const windHead = 1.05, spots: { x: number; z: number; t: number }[] = [];
    marks.anchors.forEach((a, i) => { if ([1, 3, 6].includes(i)) spots.push({ x: a.x, z: a.z, t: i }); });
    for (const [x, z, t] of [[5200, 900, 2], [6900, 2700, 0], [5000, 3900, 4], [8200, 4600, 1], [6100, 6100, 3], [7900, 7600, 2], [5600, 8800, 0], [9300, 1500, 4], [4700, 11200, 1]]) spots.push({ x, z, t });
    if (ships) {
      const kinds: { mb: () => MB; D: number; L: number }[] = [
        { mb: () => ships.bulker({ L: 172, hull: 0x2f4a5c, seed: 11, low: true, open: -1 }).mb, D: 8, L: 172 }, { mb: () => ships.bulker({ L: 138, hull: 0x7c3a30, seed: 12, low: true, open: -1 }).mb, D: 6, L: 138 },
        { mb: () => tanker(150, 0x23282c, ships, 13), D: 7, L: 150 }, { mb: () => ships.bulker({ L: 118, hull: 0x3f6a58, seed: 14, low: true, open: -1 }).mb, D: 5, L: 118 }, { mb: () => ships.boxship({ L: 176, seed: 15, low: true }).mb, D: 11, L: 176 } ];
      kinds.forEach((k, t) => {
        const list = spots.filter((s) => s.t % 5 === t); if (!list.length) return;
        const mb = k.mb(); if (t === 4) this.stack(mb, ships, 176, 15);
const id = this.model(mb); for (const s of list) this.add(id, { x: s.x, z: s.z, ry: windHead + (rand01(s.x, s.z) - 0.5) * 0.35, draft: -0.6 - rand01(s.z) * 1.2, cable: 1, far: 16000 });
        for (const s of list) { const ry = windHead + (rand01(s.x, s.z) - 0.5) * 0.35, c = Math.cos(ry), sn = Math.sin(ry); // riding lights: white fore and aft, deck lights
          for (const [f, y, I, sz] of [[0.45, k.D + 11, 7, 20], [-0.4, k.D + 15, 7, 20], [-0.38, k.D + 4, 5, 26], [-0.3, k.D + 7, 4, 14], [0.1, k.D + 5, 3, 10]]) lamps.push({ x: s.x + c * k.L * f, y, z: s.z - sn * k.L * f, color: 0xffe2b4, range: 45, intensity: I, kind: 'glow', size: sz }); }
      });
      for (const s of spots) this.anchored.push({ x: s.x, z: s.z });
      // under way: a bulker creeping in along the approach channel, and the harbour катер
      // a closed round: in to the turning basin, about, and out again on a parallel lane (never nearer than 160 m to a wall)
      const path = [10400, 2600, 7600, 1300, 5200, 150, 3600, -620, 2500, -1010, 1750, -1130, 1330, -1115, 1260, -1150, 1290, -1215, 1750, -1225, 2500, -1130, 3600, -780, 5200, -50, 7600, 1050, 10400, 2300, 10400, 2600];
      this.addMoving(ships.bulker({ L: 158, hull: 0x24487c, seed: 21, low: true, open: -1 }).mb, path, 5.2, 700, [[71, 18, 0], [-62, 23, 0]], -1, 0, 16000);
      // the катер keeps to open water: it turns off the Raid mole, clear of the berths of the New Mole
      this.addMoving(ships.kater(0xf2f0e8, 0x2a5f8f, false), [1330, -1130, 1700, -1080, 2300, -760, 2700, 900, 2420, 1900, 2560, 3600, 2820, 5600, 2560, 6500, 2900, 5400, 2660, 3500, 2560, 1900, 2850, 800, 2400, -860, 1700, -1160, 1330, -1130], 5.8, 1500, [[-4, 6, 0], [3, 8, 0]], 0, 0, 2500);
      // yachts at sail off Arcadia and Lanzheron
      const sail = this.model(sailboat(ships.yacht()));
      for (const [i, c] of ([[2750, 2100, 420], [3300, 3300, 640], [2950, 5400, 380], [3700, 6500, 700], [2300, 8200, 420]] as V3[]).entries()) { const p: number[] = []; for (let k = 0; k <= 28; k++) { const a = (k / 28) * Math.PI * 2 * (i % 2 ? 1 : -1) + i; p.push(c[0] + Math.cos(a) * c[2] * 0.55, c[1] + Math.sin(a) * c[2]); } this.addMoving(sail, p, 1.9 + i * 0.2, i * 777, [], 0, 0.15, 4000); }
      // moored small craft at the clubs
      const r = rngFor('moorings'), y: any[] = [], mo: any[] = [];
      const cl: [number, number, number, number][] = [[1925, 1700, 30, 9], [1890, 7720, 60, 7], [250, 12640, 70, 8], [1700, 8250, 30, 5], [-3010, 16020, 50, 14], [6090, -6700, 45, 12]]; // the New Mole basin belongs to port_marina
      const H = 1.05, ux = Math.cos(H), uz = -Math.sin(H), taken: [number, number][] = []; // berths in rows: 15 m bow to stern, 6.5 m abeam
      for (const [x, z, R, n] of cl) {
        const cells: [number, number, number][] = []; for (let a = -Math.ceil(R / 15); a <= R / 15; a++) for (let c = -Math.ceil(R / 6.5); c <= R / 6.5; c++) { const px = x + ux * a * 15 - uz * c * 6.5, pz = z + uz * a * 15 + ux * c * 6.5, d = Math.hypot(px - x, pz - z); if (d < R) cells.push([px, pz, d + rand01(px, pz) * R * 0.5]); }
        cells.sort((p, q) => p[2] - q[2]); let k = 0;
        for (const [px, pz] of cells) { if (k >= n) break; if (sea.coastDistance(px, pz) < 9 || ctx.terrain.heightAt(px, pz) > -0.3 || taken.some((t) => Math.hypot(t[0] - px, t[1] - pz) < 6.4)) continue; taken.push([px, pz]); (r() < 0.6 ? y : mo).push({ x: px, z: pz, ry: H + (r() - 0.5) * 0.12, s: 0.8 + r() * 0.25, color: [0xffffff, 0xf4efe0, 0xdfe8ee, 0xffffff][Math.floor(r() * 4)] }); k++; }
      }
      if (y.length) this.instances(ships.yacht(), y, 1500); if (mo.length) this.instances(ships.motorboat(), mo, 1200);
    }
    // fishermen's boats inside and just outside the волнорез
    { const r = rngFor('rowboats'), l: any[] = []; for (const [x, z] of [[1990, 1560], [2040, 2350], [1900, 2650], [2330, 3600], [2500, 4450], [2590, 5250], [2480, 6050], [2260, 6750], [2120, 7300], [1750, 8650], [1640, 9150], [1300, 9900], [1190, 10600], [1010, 11500]]) l.push({ x: x + r() * 40, z: z + r() * 40, ry: r() * 6.28, color: [0x4f86a8, 0xe9e2d0, 0x5f8f6a, 0xb8503c, 0x3f6f8f][Math.floor(r() * 5)] }); this.instances(rowboat(), l, 700); }
    // ── buoys: charted ones + the lateral pairs of the approach channel
    { const red: any[] = [], green: any[] = [], safe: any[] = [], yel: any[] = []; const add = (l: any[], x: number, z: number, c: string, per: number) => { l.push({ x, z, ry: rand01(x, z) * 6, draft: 0 }); this.flash.push({ x, y: 4.0, z, c: LCOL[c] ?? LCOL.white, per, ph: rand01(z, x) * per, k: 1 }); };
      for (const b of marks.buoys) add(/red/.test(b.colour) && /white/.test(b.colour) ? safe : /green/.test(b.colour) ? green : yel, b.x, b.z, b.light ?? (/green/.test(b.colour) ? 'green' : 'white'), b.period || 6);
      const ch = [5400, 250, 3600, -620, 2500, -1010], len = polylineLength(ch); for (let k = 0; k < 5; k++) { const p = pointAlong(ch, (len * (k + 0.5)) / 5); add(red, p.x + p.tz * 95, p.z - p.tx * 95, 'red', 3); add(green, p.x - p.tz * 95, p.z + p.tx * 95, 'green', 3); }
      add(safe, 6900, 950, 'white', 6);
      for (const [l, c] of [[red, COLS.red], [green, COLS.green], [yel, COLS.yellow]] as [any[], number][]) for (const b of l) b.color = c; const plain = [...red, ...green, ...yel]; if (plain.length) this.instances(buoyModel(0xffffff, null, false), plain, 900); if (safe.length) this.instances(buoyModel(COLS.red, COLS.white, true), safe, 900); }
    // ── lights on the moles
    const lm = ctx.use<LandmarksApi>('landmarks'), hasLh = !!lm?.get('lighthouse');
    for (const l of marks.lights) {
      if (l.x < -11000 || l.x > 9000) continue;
      if (l.id === 703128124) { if (!hasLh) { this.lh = new Lighthouse(ctx, this.mats, l.x, l.z, 2.2); this.group.add(this.lh.group); } this.flash.push({ x: l.x, y: 25.6, z: l.z, c: [1, 0.3, 0.16], per: 12, ph: 0, k: 9, own: !hasLh }); continue; } // own = false: the landmark flashes, we only mirror it in the water
      if (l.major && !/seamark|Mys|Oleks/i.test(l.name ?? 'x') && l.name === undefined) continue; // the two old towers up on Bolshoi Fontan belong to others
      const y = Math.max(1.2, ctx.terrain.heightAt(l.x, l.z), sea.coastDistance(l.x, l.z) > 0 ? 3 : 0), h = Math.min(9, Math.max(4, l.h - 3)), c = /red/.test(l.colour) ? COLS.red : /green/.test(l.colour) ? COLS.green : 0xf2f0e8;
      const small = new MB(); small.mat('paint', c).lathe(0, 0, [[0.9, y], [0.7, y + 0.6], [0.45, y + h * 0.8], [0.85, y + h * 0.82], [0.85, y + h * 0.86], [0.35, y + h * 0.88], [0.3, y + h], [0, y + h + 0.3]], 12); small.color(0xf2f0e8).cyl(0, y + h * 0.35, 0, 0.625, 0.565, h * 0.18, 12, { top: false }); this.add(this.model(small), { x: l.x, z: l.z, ry: 0, far: 2500, still: true });
      this.flash.push({ x: l.x, y: y + h + 0.1, z: l.z, c: LCOL[l.colour] ?? LCOL.white, per: l.period, ph: rand01(l.x) * 5, k: 2 });
    }
    for (const f of this.flash) if (f.own !== false) f.dyn = lights?.dynamic({ position: new THREE.Vector3(f.x, f.y, f.z), color: new THREE.Color(...f.c), range: 20 * Math.sqrt(f.k), cone: 0, intensity: 0 });
    lights?.addGroup('coast:roadstead', lamps);
    const B = (this.boats = makeBatch('coast-boats', this.mats.get('paint').mat, this.floaters.length + this.moving.length, this.models, CAST.c1)), ids = this.models.map((g) => B.addGeometry(g)); this.models.length = 0;
    for (const o of this.floaters) { o.id = B.addInstance(ids[o.model]); B.setColorAt(o.id, this.tint.set(o.color ?? 0xffffff)); }
    for (const m of this.moving) { m.id = B.addInstance(ids[m.model]); B.setColorAt(m.id, this.tint.set(0xffffff)); }
    this.group.add(B); this.group.matrixAutoUpdate = false;
  }
  private stack(mb: MB, ships: any, L: number, seed: number) { // containers of the box ship as plain coloured blocks
    try { for (const c of ships.boxship({ L, seed, low: true }).containers ?? []) mb.mat('paint', c.color).box(c.x, c.y, c.z, 12.1, 2.55, 2.4); } catch { /* optional */ }
  }
  private addMoving(mb: MB | number, path: number[], v: number, off: number, lights: V3[], draft: number, heel: number, far: number) {
    const L = this.ctx.use<LightsApi>('lights');
    this.moving.push({ model: typeof mb === 'number' ? mb : this.model(mb), id: -1, path, len: polylineLength(path), v, off, draft, heel, far, on: true, m: new THREE.Matrix4(), x: 0, z: 0, lights: lights.map((p) => ({ p, l: L?.dynamic({ color: new THREE.Color(1, 0.88, 0.68), range: 30, cone: 0, intensity: 0 }) })) });
  }
  private tilt(x: number, z: number, L: number, ry: number, extra = 0) { // rotation from the wave slope, damped by length
    const sea = this.ctx.use<SeaApi>('sea')!; sea.waveNormalAt(x, z, this.n); const k = Math.min(1, 5 / L); this.q.setFromEuler(this.e.set(0, ry, 0)); this.q2.setFromUnitVectors(this.up, this.v.set(this.n.x * k, 1, this.n.z * k).normalize()); this.q.premultiply(this.q2); if (extra) this.q.multiply(this.q2.setFromAxisAngle(this.ax, extra)); return this.q;
  }
  /** street level well inland: houses hide the water, nothing afloat is drawn */
  inland = false;
  update(_dt: number) {
    const ctx = this.ctx, sea = ctx.use<SeaApi>('sea'), B = this.boats; if (!sea || !B) return; const f = ctx.camera.position, t = ctx.elapsed, night = ctx.time.night, frame = ctx.frame;
    // who is worth drawing: re-decided when the view point or the line of sight changed
    if (sea.sightVersion !== this.seenAt || Math.hypot(f.x - this.fx, f.z - this.fz) > 40) {
      this.seenAt = sea.sightVersion; this.fx = f.x; this.fz = f.z; const k = (1 + Math.max(0, f.y - 6) / 45) * ctx.settings.viewScale; let n = 0;
      for (const o of this.floaters) { const on = Math.hypot(o.x - f.x, o.z - f.z) < Math.min(16000, o.far * k) && sea.seen(o.x, o.z, 60); if (on !== o.on) { o.on = on; B.setVisibleAt(o.id, on); } if (on) n++; }
      for (const m of this.moving) { const on = !m.x || (Math.hypot(m.x - f.x, m.z - f.z) < Math.min(16000, m.far * k) && sea.seen(m.x, m.z, 80)); if (on !== m.on) { m.on = on; B.setVisibleAt(m.id, on); } if (on) n++; }
      this.any = n > 0;
    }
    B.visible = this.any && !this.inland;
    for (const o of this.floaters) {
      if (o.set && (o.still || !o.on)) continue; const near = (o.x - f.x) ** 2 + (o.z - f.z) ** 2 < 9e4; if (o.set && !near && (frame + o.id * 7) % 20) continue; o.set = true;
      const big = o.cable > 0, y = big || o.still ? 0 : sea.levelAt(o.x, o.z) ?? 0, sway = o.still ? 0 : Math.sin(t * 0.05 + o.ph) * (big ? 0.03 : 0.1); if (big || o.still) this.q.setFromEuler(this.e.set(0, o.ry + sway, 0)); else this.tilt(o.x, o.z, 5, o.ry + sway);
      B.setMatrixAt(o.id, this.m4.compose(this.p.set(o.x, y + o.draft, o.z), this.q, this.s.setScalar(o.s)));
    }
    for (const m of this.moving) {
      const near = (m.x - f.x) ** 2 + (m.z - f.z) ** 2 < 1.4e6; if (m.x && !(near && m.on) && (frame + m.id * 5) % 12) continue;
      const u = ((t + m.off) * m.v) % m.len, p = pointAlong(m.path, u), a = pointAlong(m.path, Math.min(m.len, u + 30)), b = pointAlong(m.path, Math.max(0, u - 30)), ry = Math.atan2(-(a.z - b.z), a.x - b.x); m.x = p.x; m.z = p.z;
      B.setMatrixAt(m.id, m.m.compose(this.p.set(p.x, (near ? sea.levelAt(p.x, p.z) ?? 0 : 0) * (m.draft ? 0.1 : 0.8) + m.draft - 0.05, p.z), this.tilt(p.x, p.z, m.draft ? 90 : 9, ry, m.heel), this.s.setScalar(1)));
      for (const l of m.lights) if (l.l) { l.l.position.set(l.p[0], l.p[1], l.p[2]).applyMatrix4(m.m); l.l.intensity = m.on ? night * 1.2 : 0; }
    }
    // navigation lights blink, the lighthouse gives three flashes every twelve seconds
    if (night < 0.01 && this.dark) return; this.dark = night < 0.01;
    const L = this.lh?.update(t) ?? 0;
    for (const fl of this.flash) {
      const p = (t + fl.ph) % fl.per; let on = night * (p < Math.min(1, fl.per * 0.3) ? 1 : 0.04);
      if (fl.per === 12 && fl.own) on = L; else if (fl.own === false) { const az = Math.atan2(f.z - fl.z, f.x - fl.x) - (t / 12) * Math.PI * 2; let k = 0; for (let i = 0; i < 3; i++) k = Math.max(k, Math.cos(az - (i * Math.PI) / 6)); on = night * (0.12 + 0.88 * Math.pow(Math.max(0, k), 300)); } // the three beams of the landmark sweeping past
      if (fl.dyn) fl.dyn.intensity = on * 1.6 * Math.sqrt(fl.k); fl.on = on;
    }
    if (sea.inView && frame % 3 === 0) this.seaLamps(night);
  }
  private dark = false; private any = true;
  /** hand the strongest lights around to the sea shader */
  private seaLamps(night: number) {
    const sea = this.ctx.use<any>('sea'); const arr = sea?.lamps as { pos: THREE.Vector4[]; col: THREE.Vector3[] } | undefined; if (!arr) return; const f = this.ctx.focus, c: { x: number; y: number; z: number; r: number; g: number; b: number; w: number }[] = [];
    if (night > 0.02) { for (const l of this.flash) { const k = (l.on ?? 0) * l.k * 5, d = Math.hypot(l.x - f.x, l.z - f.z); if (k > 0.05) c.push({ x: l.x, y: l.y, z: l.z, r: l.c[0] * k, g: l.c[1] * k, b: l.c[2] * k, w: k / (d + 200) }); }
      for (const o of this.anchored) { const d = Math.hypot(o.x - f.x, o.z - f.z), k = night * 14; c.push({ x: o.x, y: 17, z: o.z, r: k, g: k * 0.82, b: k * 0.56, w: k / (d + 200) }); }
      for (const m of this.moving) if (m.lights.length) { const p = m, d = Math.hypot(p.x - f.x, p.z - f.z), k = night * (m.draft ? 14 : 5); c.push({ x: p.x, y: m.draft ? 18 : 6, z: p.z, r: k, g: k * 0.82, b: k * 0.56, w: k / (d + 200) }); } }
    c.sort((a, b) => b.w - a.w); for (let i = 0; i < arr.pos.length; i++) { const q = c[i]; if (q) { arr.pos[i].set(q.x, q.y, q.z, 1); arr.col[i].set(q.r, q.g, q.b); } else arr.pos[i].w = 0; }
  }
  dispose() { disposeTree(this.group); this.lh?.dispose(); }
}
