// Procedural plant geometry. Pure TypeScript (runs in the generator worker).
// Trees: trunk + limbs grown toward leaf clumps scattered in a species-specific crown envelope (cheapest-attachment
// skeleton, pipe-model radii), leaves as cards around every clump with crown-shaped normals and baked AO.
import { rngFor, type Rng } from '../../shared/rng';
import { CROWN_BASE, SPECIES, type SpeciesName } from './species';
import { barkLayer, leafLayer, type BarkName, type LeafName } from './layers';

type V3 = [number, number, number];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export interface GeoOut { pos: Float32Array; nor: Int8Array; uv: Float32Array; a: Uint8Array; b: Uint8Array; /** leaf cards: offset of the corner from the card centre, × 127/3 per metre */ c: Int8Array; idx: Uint16Array | Uint32Array; tris: number }

class Mesh {
  p: number[] = []; n: number[] = []; t: number[] = []; a: number[] = []; b: number[] = []; o: number[] = []; i: number[] = [];
  get count() { return this.p.length / 3; }
  vert(p: V3, n: V3, u: number, v: number, layer: number, kind: number, sway: number, phase: number, ao: number, hue: number, ctr: V3 = p) {
    this.o.push(p[0] - ctr[0], p[1] - ctr[1], p[2] - ctr[2], 0); this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.t.push(u, v);
    this.a.push(layer, kind * 255, clamp01(sway) * 255, phase * 255); this.b.push(clamp01(ao) * 255, clamp01(hue) * 255, 0, 0);
  }
  /** card: centre c, half extents, right/up axes; u flipped randomly */
  card(c: V3, right: V3, up: V3, hw: number, hh: number, nAt: (p: V3) => V3, layer: number, sway: number, phase: number, ao: number, hue: number, flip: boolean, bend = 0, uv: [number, number, number, number] = [0, 0, 1, 1]) {
    const s = this.count; const fwd = cross(right, up);
    for (let k = 0; k < 4; k++) {
      const x = k === 1 || k === 2 ? 1 : -1, y = k >= 2 ? 1 : -1;
      const p = add(add(add(c, right, x * hw), up, y * hh), fwd, bend * (y > 0 ? -hh * 0.5 : hh * 0.1));
      const ux = (x + 1) / 2;
      this.vert(p, nAt(p), uv[0] + (uv[2] - uv[0]) * (flip ? 1 - ux : ux), uv[1] + (uv[3] - uv[1]) * (y + 1) / 2, layer, 1, sway, phase, ao * (y > 0 ? 1.06 : 0.9), hue, c);
    }
    this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  tube(path: V3[], rad: number[], sides: number, layer: number, rep: number, swayAt: (p: V3) => number, ao = 1, phase = 0, flare = 0, aoAt: ((p: V3) => number) | null = null) {
    if (path.length < 2) return;
    let d = nrm(sub(path[1], path[0])); let u = nrm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); let vv = 0;
    const base = this.count; const turns = Math.max(1, Math.round((rad[0] * 6.283) / rep));
    for (let k = 0; k < path.length; k++) {
      d = nrm(k === 0 ? sub(path[1], path[0]) : k === path.length - 1 ? sub(path[k], path[k - 1]) : sub(path[k + 1], path[k - 1]));
      u = nrm(sub(u, [d[0] * dot(u, d), d[1] * dot(u, d), d[2] * dot(u, d)])); const w = cross(d, u);
      if (k) vv += len(sub(path[k], path[k - 1])) / rep;
      for (let s = 0; s <= sides; s++) {
        const an = (s / sides) * 6.2831853; const n: V3 = nrm(add([u[0] * Math.cos(an), u[1] * Math.cos(an), u[2] * Math.cos(an)], w, Math.sin(an)));
        const fl = flare ? 1 + flare * Math.exp(-Math.max(0, path[k][1]) / 0.3) * (0.6 + 0.55 * Math.max(0, Math.cos(an * 3 + phase * 9))) : 1;
        const p = add(path[k], n, rad[k] * fl);
        this.vert(p, n, (s / sides) * turns, vv, layer, 0, swayAt(p), phase, ao * (0.72 + 0.28 * clamp01(path[k][1] / 1.2)) * (aoAt ? aoAt(p) : 1), 0.5);
      }
    }
    const S = sides + 1;
    for (let k = 0; k < path.length - 1; k++) for (let s = 0; s < sides; s++) {
      const a = base + k * S + s, b = a + 1, c = a + S, e = c + 1; this.i.push(a, b, c, b, e, c);
    }
  }
  box(c: V3, h: V3, layer: number, ao = 1, hue = 0.5) {
    const ax: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let f = 0; f < 3; f++) for (const s of [-1, 1]) {
      const n = ax[f].map((v) => v * s) as V3; const u = ax[(f + 1) % 3], v = ax[(f + 2) % 3]; const b = this.count;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const hu = h[(f + 1) % 3], hv = h[(f + 2) % 3];
        this.vert(add(add(add(c, n, h[f]), u, x * hu), v, y * hv), n, x * hu, y * hv, layer, 0, 0, 0, ao, hue);
      }
      if (s > 0) this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else this.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
  }
  out(): GeoOut {
    const nv = this.count; const nor = new Int8Array(nv * 4); for (let k = 0; k < nv; k++) { const l = Math.hypot(this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2]) || 1; for (let c = 0; c < 3; c++) nor[k * 4 + c] = (this.n[k * 3 + c] / l) * 127; }
    return { pos: new Float32Array(this.p), nor, uv: new Float32Array(this.t), a: new Uint8Array(this.a.map((v) => Math.round(v))), b: new Uint8Array(this.b.map((v) => Math.round(v))), c: new Int8Array(this.o.map((v) => Math.round(Math.max(-1, Math.min(1, v / 3)) * 127))),
      idx: nv > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), tris: this.i.length / 3 };
  }
}

interface TreeSpec {
  bark: BarkName; leaves: LeafName[];
  /** height where the crown begins / where the trunk forks (leader species: fork = 1) */
  clear: number; fork: number; limbs: number;
  /** crown radius fraction at crown-height fraction t */
  prof: (t: number) => number;
  clumps: number; clumpR: number; cards: number; card: number;
  /** 0 = shell only, 1 = fills the volume */
  fill: number; wiggle: number; lumpy: number;
  /** cost weight of path length (higher = straighter limbs from the trunk) */
  bf: number; up: number; droop: number; aspect?: number; flat?: number; trunks?: number; lean?: number; barkRep?: number; tier?: number; twigMin?: number;
}
const dome = (lo: number, peak: number, pw = 2) => (t: number) => t < peak ? lo + (1 - lo) * Math.sin((t / peak) * Math.PI / 2) : Math.pow(Math.max(0, 1 - Math.pow((t - peak) / (1.0001 - peak), pw)), 0.62);

const T: Partial<Record<SpeciesName, TreeSpec>> = {
  plane: { bark: 'plane', leaves: ['plane', 'plane2'], clear: 6.1, fork: 5.9, limbs: 5, prof: dome(0.55, 0.42, 2.2), clumps: 42, clumpR: 1.6, cards: 25, card: 1.25, fill: 0.35, wiggle: 0.13, lumpy: 0.3, bf: 0.3, up: 0.35, droop: 0.15, barkRep: 1.6, flat: 0.6 },
  acacia: { bark: 'acacia', leaves: ['acacia', 'acacia2'], clear: 5.2, fork: 4.4, limbs: 3, prof: dome(0.5, 0.55, 2), clumps: 29, clumpR: 1.2, cards: 20, card: 1.12, fill: 0.3, wiggle: 0.3, lumpy: 0.5, bf: 0.22, up: 0.4, droop: 0.25, lean: 0.07, barkRep: 1.1, flat: 0.6 },
  chestnut: { bark: 'smooth', leaves: ['chestnut'], clear: 5.1, fork: 4.6, limbs: 5, prof: dome(0.62, 0.36, 2), clumps: 42, clumpR: 1.25, cards: 23, card: 1.15, fill: 0.2, wiggle: 0.1, lumpy: 0.14, bf: 0.35, up: 0.3, droop: 0.18, flat: 0.65 },
  linden: { bark: 'smooth', leaves: ['linden'], clear: 5.0, fork: 0.8, limbs: 4, prof: dome(0.7, 0.3, 1.5), clumps: 40, clumpR: 1.1, cards: 22, card: 1.05, fill: 0.25, wiggle: 0.08, lumpy: 0.15, bf: 0.45, up: 0.35, droop: 0.12, flat: 0.65 },
  sophora: { bark: 'acacia', leaves: ['sophora'], clear: 5.0, fork: 4.3, limbs: 5, prof: dome(0.7, 0.5, 2.6), clumps: 37, clumpR: 1.2, cards: 20, card: 1.08, fill: 0.2, wiggle: 0.22, lumpy: 0.24, bf: 0.25, up: 0.2, droop: 0.2, flat: 0.6 },
  maple: { bark: 'smooth', leaves: ['maple'], clear: 4.9, fork: 4.5, limbs: 5, prof: dome(0.7, 0.45, 2.4), clumps: 39, clumpR: 1.15, cards: 23, card: 1.1, fill: 0.25, wiggle: 0.1, lumpy: 0.14, bf: 0.35, up: 0.4, droop: 0.1, flat: 0.65 },
  poplar: { bark: 'poplar', leaves: ['poplar'], clear: 1.7, fork: 0.93, limbs: 7, prof: (t) => 0.55 + 0.45 * Math.sin(Math.min(1, t / 0.4) * 1.57) - Math.pow(Math.max(0, (t - 0.35) / 0.65), 1.9) * 0.86, clumps: 92, clumpR: 0.85, cards: 9, card: 1.3, fill: 0.35, wiggle: 0.05, lumpy: 0.22, bf: 0.16, up: 1.7, droop: -0.8 },
  silverPoplar: { bark: 'poplar', leaves: ['silverPoplar'], clear: 5.2, fork: 5.2, limbs: 4, prof: dome(0.55, 0.5, 2.2), clumps: 42, clumpR: 1.4, cards: 22, card: 1.18, fill: 0.3, wiggle: 0.16, lumpy: 0.32, bf: 0.28, up: 0.45, droop: 0.15, flat: 0.62 },
  willow: { bark: 'walnut', leaves: ['willow'], clear: 3.6, fork: 2.6, limbs: 5, prof: dome(0.8, 0.45, 2.2), clumps: 54, clumpR: 1.1, cards: 15, card: 1.58, fill: 0.15, wiggle: 0.18, lumpy: 0.15, bf: 0.25, up: 0.3, droop: 9, aspect: 2.0 },
  birch: { bark: 'birch', leaves: ['birch'], clear: 3.4, fork: 0.93, limbs: 5, prof: dome(0.6, 0.35, 1.5), clumps: 54, clumpR: 1.0, cards: 13, card: 1.23, fill: 0.4, wiggle: 0.08, lumpy: 0.25, bf: 0.4, up: 0.5, droop: 0.9, barkRep: 0.8 },
  pine: { bark: 'pine', leaves: ['pine'], clear: 4.6, fork: 0.92, limbs: 6, prof: (t) => Math.min(1, 0.72 + t) * Math.pow(1 - t, 0.52) + 0.12, clumps: 58, clumpR: 1.0, cards: 13, card: 1.2, fill: 0.35, wiggle: 0.1, lumpy: 0.62, bf: 0.6, up: 0.12, droop: -0.4, flat: 0.34, lean: 0.05, tier: 6 },
  umbrellaPine: { bark: 'pine', leaves: ['umbrellaPine'], clear: 7.2, fork: 6.2, limbs: 6, prof: (t) => 1 - Math.pow(t, 2.4) * 0.72, clumps: 66, clumpR: 1.1, cards: 14, card: 1.15, fill: 0.25, wiggle: 0.16, lumpy: 0.34, bf: 0.25, up: 0.25, droop: -0.7, flat: 0.36, lean: 0.12 },
  thuja: { bark: 'cherry', leaves: ['thuja'], clear: 0.15, fork: 0.95, limbs: 4, prof: (t) => 0.7 + 0.3 * Math.sin(Math.min(1, t / 0.25) * 1.57) - Math.pow(Math.max(0, (t - 0.2) / 0.8), 1.5) * 0.95, clumps: 74, clumpR: 0.34, cards: 7, card: 0.85, fill: 0.02, wiggle: 0.02, lumpy: 0.1, bf: 0.2, up: 1.6, droop: -1.4, twigMin: 0.04 },
  spruce: { bark: 'pine', leaves: ['spruce'], clear: 0.5, fork: 0.97, limbs: 6, prof: (t) => (1 - t) * 0.95 + 0.05, clumps: 100, clumpR: 0.6, cards: 9, card: 0.95, fill: 0.15, wiggle: 0.02, lumpy: 0.18, bf: 1, up: -0.12, droop: 0.35, flat: 0.45, tier: 11, twigMin: 0.03 },
  apricot: { bark: 'cherry', leaves: ['apricot'], clear: 1.35, fork: 1.0, limbs: 4, prof: dome(0.7, 0.45, 2.3), clumps: 38, clumpR: 0.82, cards: 13, card: 0.95, fill: 0.2, wiggle: 0.2, lumpy: 0.24, bf: 0.25, up: 0.4, droop: 0.15, barkRep: 0.7 },
  cherry: { bark: 'cherry', leaves: ['cherry'], clear: 1.2, fork: 1.0, limbs: 4, prof: dome(0.65, 0.45, 2.2), clumps: 30, clumpR: 0.7, cards: 13, card: 0.84, fill: 0.25, wiggle: 0.16, lumpy: 0.26, bf: 0.28, up: 0.55, droop: 0.1, barkRep: 0.6 },
  walnut: { bark: 'walnut', leaves: ['walnut'], clear: 3.9, fork: 3.4, limbs: 5, prof: dome(0.72, 0.45, 2.4), clumps: 42, clumpR: 1.2, cards: 19, card: 1.2, fill: 0.2, wiggle: 0.14, lumpy: 0.2, bf: 0.28, up: 0.25, droop: 0.2, flat: 0.65 },
  mulberry: { bark: 'walnut', leaves: ['mulberry'], clear: 3.7, fork: 3.1, limbs: 6, prof: dome(0.8, 0.45, 2.8), clumps: 42, clumpR: 1.05, cards: 21, card: 1.0, fill: 0.15, wiggle: 0.22, lumpy: 0.14, bf: 0.22, up: 0.25, droop: 0.2, flat: 0.65 },
  tamarisk: { bark: 'cherry', leaves: ['tamarisk'], clear: 0.4, fork: 0.25, limbs: 6, trunks: 1, prof: dome(0.6, 0.6, 2.2), clumps: 24, clumpR: 0.72, cards: 8, card: 1.15, fill: 0.5, wiggle: 0.25, lumpy: 0.4, bf: 0.2, up: 0.6, droop: 0.3 },
  oleaster: { bark: 'acacia', leaves: ['oleaster'], clear: 1.0, fork: 0.9, limbs: 4, prof: dome(0.7, 0.5, 2.2), clumps: 34, clumpR: 0.85, cards: 11, card: 1.05, fill: 0.3, wiggle: 0.34, lumpy: 0.42, bf: 0.2, up: 0.3, droop: 0.4, lean: 0.14 },
  yardAcacia: { bark: 'acacia', leaves: ['acacia', 'acacia2'], clear: 3.9, fork: 3.6, limbs: 3, prof: dome(0.55, 0.5, 2), clumps: 30, clumpR: 0.95, cards: 13, card: 1.1, fill: 0.3, wiggle: 0.24, lumpy: 0.4, bf: 0.22, up: 0.6, droop: 0.2, lean: 0.05, barkRep: 1.1 },
  yardMulberry: { bark: 'walnut', leaves: ['mulberry'], clear: 3.5, fork: 3.1, limbs: 5, prof: dome(0.75, 0.45, 2.6), clumps: 34, clumpR: 0.85, cards: 13, card: 0.95, fill: 0.15, wiggle: 0.2, lumpy: 0.2, bf: 0.22, up: 0.5, droop: 0.1 },
  yardWalnut: { bark: 'walnut', leaves: ['walnut'], clear: 3.7, fork: 3.3, limbs: 4, prof: dome(0.7, 0.45, 2.4), clumps: 34, clumpR: 0.95, cards: 12, card: 1.15, fill: 0.2, wiggle: 0.16, lumpy: 0.22, bf: 0.28, up: 0.5, droop: 0.1 },
  yardApricot: { bark: 'cherry', leaves: ['apricot'], clear: 3.4, fork: 2.9, limbs: 4, prof: dome(0.7, 0.45, 2.3), clumps: 26, clumpR: 0.75, cards: 12, card: 0.85, fill: 0.2, wiggle: 0.22, lumpy: 0.26, bf: 0.25, up: 0.6, droop: 0.05, barkRep: 0.7 },
  oak: { bark: 'walnut', leaves: ['oak'], clear: 4.5, fork: 4.0, limbs: 5, prof: dome(0.65, 0.48, 2.2), clumps: 42, clumpR: 1.3, cards: 22, card: 1.15, fill: 0.25, wiggle: 0.22, lumpy: 0.26, bf: 0.26, up: 0.25, droop: 0.1, flat: 0.65 },
  lilac: { bark: 'smooth', leaves: ['lilac'], clear: 0.3, fork: 0.2, limbs: 7, prof: dome(0.7, 0.55, 2.4), clumps: 26, clumpR: 0.5, cards: 9, card: 0.75, fill: 0.2, wiggle: 0.15, lumpy: 0.2, bf: 0.15, up: 0.9, droop: 0 },
  privet: { bark: 'smooth', leaves: ['privet'], clear: 0.05, fork: 0.1, limbs: 5, prof: dome(0.8, 0.4, 2.8), clumps: 22, clumpR: 0.26, cards: 8, card: 0.42, fill: 0.02, wiggle: 0.1, lumpy: 0.05, bf: 0.2, up: 0.5, droop: 0 },
  scrub: { bark: 'smooth', leaves: ['scrub'], clear: 0.1, fork: 0.1, limbs: 6, prof: dome(0.75, 0.4, 2.2), clumps: 20, clumpR: 0.42, cards: 7, card: 0.72, fill: 0.3, wiggle: 0.25, lumpy: 0.45, bf: 0.15, up: 0.5, droop: 0.1 },
  undergrowth: { bark: 'smooth', leaves: ['undergrowth'], clear: 0.05, fork: 0.1, limbs: 6, prof: dome(0.8, 0.4, 2.2), clumps: 14, clumpR: 0.42, cards: 6, card: 0.75, fill: 0.3, wiggle: 0.25, lumpy: 0.45, bf: 0.15, up: 0.5, droop: 0.1 },
  rose: { bark: 'cherry', leaves: ['rose'], clear: 0.1, fork: 0.08, limbs: 4, prof: dome(0.6, 0.6, 2.2), clumps: 7, clumpR: 0.18, cards: 6, card: 0.42, fill: 0.2, wiggle: 0.2, lumpy: 0.2, bf: 0.15, up: 0.8, droop: 0 },
};

interface Node { p: V3; par: number; r: number; path: number; dir: V3; kids: number[] }

function fibDir(i: number, n: number, r: Rng): V3 { const y = 1 - (2 * (i + 0.5)) / n; const a = i * 2.39996 + r() * 0.6; const s = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.cos(a) * s, y, Math.sin(a) * s]; }

function tree(name: SpeciesName, variant: number, lods: number): GeoOut[] {
  const info = SPECIES.find((s) => s.name === name)!; const s = T[name]!; const r = rngFor('veg', name, variant);
  const floor = CROWN_BASE[name] ?? 0; const H = info.h * (0.93 + r() * 0.14), R = info.r * (0.94 + r() * 0.12); const crown0 = Math.max(s.clear * (0.94 + r() * 0.14), floor ? floor + 0.35 : 0), CH = H - crown0;
  const lobeA = r() * 6.28, lobeB = r() * 6.28, lobeC = r() * 6.28; const leanA = r() * 6.28, lean = (s.lean ?? 0.02) * (0.4 + r());
  const env = (t: number, a: number) => R * Math.max(0.03, s.prof(t)) * (1 + s.lumpy * (0.55 * Math.sin(a * 2 + lobeA + t * 2) + 0.45 * Math.sin(a * 3 + lobeB - t * 5) + 0.35 * Math.sin(t * 9 + lobeC + a)));
  const axis = (y: number): V3 => { const k = lean * y + 0.25 * s.wiggle * Math.sin(y * 0.9 + lobeA) * Math.min(1, y / 2); const k2 = 0.25 * s.wiggle * Math.sin(y * 0.7 + lobeB) * Math.min(1, y / 2); return [Math.cos(leanA) * k + k2 * 0.7, y, Math.sin(leanA) * k + k2]; };

  // ── clump centres: best-candidate sampling in the envelope shell
  const clumps: { c: V3; out: number; dir: V3 }[] = [];
  for (let i = 0; i < s.clumps; i++) {
    let best: V3 | null = null, bd = -1, bo = 0;
    for (let k = 0; k < 14; k++) {
      let t = r(); if (r() > s.prof(t) + 0.15) t = r(); if (s.tier) t = (Math.floor(t * s.tier) + 0.35 + r() * 0.3) / s.tier;
      const a = r() * 6.2832; const f = r() < s.fill && !(floor && t < 0.4) ? 0.2 + 0.5 * r() : 0.78 + 0.2 * r(); const e = Math.max(0.05, env(t, a) - s.clumpR * 0.55);
      const ax = axis(crown0 + t * CH); const y = crown0 + s.clumpR * 0.35 + t * (CH - s.clumpR * 0.9);
      const c: V3 = [ax[0] + Math.cos(a) * e * f, y, ax[2] + Math.sin(a) * e * f];
      let d = 1e9; for (const o of clumps) { const q = len(sub(o.c, c)); if (q < d) d = q; }
      if (d > bd) { bd = d; best = c; bo = f; }
    }
    clumps.push({ c: best!, out: bo, dir: [0, 1, 0] });
  }

  // ── skeleton
  const nodes: Node[] = [];
  const push = (p: V3, par: number): number => { const q = par >= 0 ? nodes[par] : null; const d = q ? nrm(sub(p, q.p)) : ([0, 1, 0] as V3); nodes.push({ p, par, r: 0, path: q ? q.path + len(sub(p, q.p)) : 0, dir: d, kids: [] }); if (par >= 0) nodes[par].kids.push(nodes.length - 1); return nodes.length - 1; };
  const grow = (from: number, to: V3, steps: number, up: number, jit: number): number => {
    const a = nodes[from].p, L = len(sub(to, a)); const lead = nrm(add(add(nodes[from].dir, nrm(sub(to, a)), 1.1), [0, 1, 0], up)); const ctl = add(a, lead, L * 0.45); let last = from;
    for (let k = 1; k <= steps; k++) { const t = k / steps; const p0 = mix3(mix3(a, ctl, t), mix3(ctl, to, t), t); const j = k < steps ? jit * L * 0.35 : 0; last = push([p0[0] + (r() - 0.5) * j, p0[1] + (r() - 0.5) * j, p0[2] + (r() - 0.5) * j], last); }
    return last;
  };
  push([0, -0.35, 0], -1); let top = 0; const leader = s.fork < 1; const forkY = leader ? H * s.fork * 0.97 : s.fork * (0.88 + r() * 0.24);
  const seg = Math.max(3, Math.round(forkY / (leader ? 1.4 : 0.9))); for (let k = 1; k <= seg; k++) top = push(axis((forkY * k) / seg), top);
  if (!leader) for (let k = 0; k < s.limbs; k++) {
    const a = lobeC + (k / s.limbs) * 6.2832 + (r() - 0.5) * 0.7; const t = 0.42 + r() * 0.3; const rr = env(t, a) * (0.34 + 0.2 * r()); const ax = axis(crown0 + CH * t);
    const src = Math.max(1, top - (r() < 0.4 ? 1 : 0)); grow(src, [ax[0] + Math.cos(a) * rr, crown0 + CH * t, ax[2] + Math.sin(a) * rr], 5, s.up + 0.35, s.wiggle);
  }
  const order = clumps.map((c, i) => i).sort((a, b) => len(sub(clumps[a].c, axis(forkY * 0.9))) - len(sub(clumps[b].c, axis(forkY * 0.9))));
  const minAttach = leader ? Math.max(0.3, crown0 * 0.75) : forkY * 0.85;
  for (const ci of order) {
    const c = clumps[ci].c; let best = 1, bc = 1e9;
    for (let k = 1; k < nodes.length; k++) {
      const n = nodes[k]; if (n.p[1] < minAttach) continue; const v = sub(c, n.p), d = len(v); if (d < 0.01) continue;
      const cd = dot(v, n.dir) / d; const steep = v[1] / d; const cost = d * (1 + 1.2 * Math.max(0, 0.15 - cd) + (s.up > 0 ? 0.9 * s.up * Math.max(0, 0.35 - steep) : 0)) + s.bf * n.path;
      if (cost < bc) { bc = cost; best = k; }
    }
    const e = grow(best, c, 3, s.up * 0.45, s.wiggle); clumps[ci].dir = nodes[e].dir;
  }
  // pipe model
  const tipR = 0.018 * Math.sqrt(H / 10), P = 2.25; const acc = new Float64Array(nodes.length);
  for (let k = nodes.length - 1; k >= 0; k--) { if (!nodes[k].kids.length) acc[k] = Math.pow(tipR, P); nodes[k].r = Math.pow(acc[k], 1 / P); if (nodes[k].par >= 0) acc[nodes[k].par] += acc[k] + 1e-7; }
  const ks = info.trunk / nodes[1].r; for (const n of nodes) { const f = Math.pow(n.r / nodes[1].r, 0.6); n.r *= 1 + (ks - 1) * f; }
  if (leader) { let k = 1; while (k > 0 && k <= seg) { nodes[k].r = info.trunk * (1 - 0.88 * (k / seg)) + 0.01; k++; } nodes[0].r = info.trunk; }

  const swayAt = (p: V3) => Math.pow(clamp01(p[1] / H), 1.6) * 0.8;
  const cy = crown0 + CH * 0.42; const bl = barkLayer(s.bark);
  // wood darkens as it enters the shade of its own crown, so limbs melt into the foliage instead of ending in the light
  const woodAo = (p: V3) => { if (!floor) return 1; const ax = axis(p[1]), t = clamp01((p[1] - floor + 0.9) / 2.2), q = clamp01(Math.hypot(p[0] - ax[0], p[2] - ax[2]) / R); return 1 - t * t * (3 - 2 * t) * 0.62 * (1 - 0.55 * q); };
  const res: GeoOut[] = [];
  for (let lod = 0; lod < lods; lod++) {
    const m = new Mesh(); const rl = rngFor('vegl', name, variant, lod); const minR = lod === 0 ? (s.twigMin ?? 0.021) : Math.max(0.05, info.trunk * 0.17); // light mesh: trunk, fork and main limbs run on into the foliage
    // chains
    const start: [number, number][] = [[0, -1]];
    while (start.length) {
      const [n0, from] = start.pop()!; const path: V3[] = [], rad: number[] = []; if (from >= 0) { path.push(nodes[from].p); rad.push(Math.min(nodes[from].r * 0.8, nodes[n0].r * 1.15)); }
      let k = n0, cnt = 0;
      for (;;) {
        const n = nodes[k]; const keep = lod === 0 || cnt % 2 === 0 || !n.kids.length || n.kids.reduce((c, q) => c + (nodes[q].r >= minR ? 1 : 0), 0) > 1; if (keep) { path.push(n.p); rad.push(n.r); } cnt++;
        if (!n.kids.length) break; let b = n.kids[0]; for (const q of n.kids) if (nodes[q].r > nodes[b].r) b = q;
        for (const q of n.kids) if (q !== b && nodes[q].r >= minR) start.push([q, k]);
        if (nodes[b].r < minR) { let q = b, m2 = 0; while (nodes[q].kids.length && m2++ < 4) { let w = nodes[q].kids[0]; for (const o of nodes[q].kids) if (nodes[o].r > nodes[w].r) w = o; q = w; } if (path[path.length - 1] !== n.p) { path.push(n.p); rad.push(n.r); } path.push(nodes[q].p); rad.push(0.006); break; } k = b; // never an open end: taper to a point inside a leaf clump
      }
      const R0 = rad[0]; const sides = lod === 0 ? (R0 > 0.2 ? 11 : R0 > 0.1 ? 7 : R0 > 0.045 ? 5 : 3) : (R0 > 0.15 ? 5 : 3);
      const shade = from < 0 ? 1 : 0.82; m.tube(path, rad, sides, bl, s.barkRep ?? 1.2, swayAt, shade, rl(), from < 0 ? 0.32 : 0, woodAo);
    }
    // leaves
    const nCards = lod === 0 ? s.cards : Math.max(2, Math.round(s.cards * (lod === 1 ? 0.4 : 0.2))); const size = s.card * (lod === 0 ? 1 : lod === 1 ? 1.42 : 1.75); const asp = s.aspect ?? 1; const flat = s.flat ?? 0.8;
    for (let ci = 0; ci < clumps.length; ci++) {
      const { c, dir } = clumps[ci]; const ax = axis(cy); const outD = nrm([c[0] - ax[0], (c[1] - cy) * 0.75, c[2] - ax[2]]); const ph = rl(), hue = 0.35 + rl() * 0.3; const cr = s.clumpR * (0.8 + rl() * 0.45);
      for (let k = 0; k < nCards; k++) {
        const fd = fibDir(k, nCards, rl); let d = nrm(add(add(fd, outD, 0.55), [0, 1, 0], 0.25)); if (s.droop > 5) d = nrm([d[0], d[1] * 0.4, d[2]]);
        const rr = cr * (0.35 + 0.5 * rl()); const pos: V3 = [c[0] + d[0] * rr, c[1] + d[1] * rr * flat, c[2] + d[2] * rr];
        // card axes: leaves spray outward, gravity pulls them down (droop) or light pulls them up
        let up: V3; if (s.droop > 5) up = nrm([d[0] * 0.18 + (rl() - 0.5) * 0.12, -1, d[2] * 0.18 + (rl() - 0.5) * 0.12]);
        else up = nrm([d[0] + dir[0] * 0.3 + (rl() - 0.5) * 0.7, d[1] * 0.8 + 0.25 - s.droop + (rl() - 0.5) * 0.6, d[2] + dir[2] * 0.3 + (rl() - 0.5) * 0.7]);
        let rt = cross(up, nrm([d[0] + (rl() - 0.5) * 0.9, d[1] + (rl() - 0.5) * 0.9 + (s.droop < 5 ? 0.5 : 0), d[2] + (rl() - 0.5) * 0.9])); if (len(rt) < 0.15) rt = cross(up, [rl() - 0.5, 0.1, rl() - 0.5]); rt = nrm(rt);
        const sz = size * (0.78 + rl() * 0.44) * 0.5; const hh = sz * asp; let cc = add(pos, up, hh * (s.droop > 5 ? 0.7 : 0.3)); if (cc[1] - hh < 0.05 && H < 4) cc = [cc[0], hh * 0.8, cc[2]]; if (floor && cc[1] - hh * 1.15 < floor) cc = [cc[0], floor + hh * 1.15 + rl() * 0.7, cc[2]]; // pruned: ragged underside, nothing below the crown base
        const nAt = (p: V3): V3 => nrm(add(add(nrm(sub(p, c)), nrm([p[0] - ax[0], (p[1] - cy) * 0.9, p[2] - ax[2]]), 0.9), [0, 1, 0], 0.18));
        const t = clamp01((pos[1] - crown0) / CH); const e = env(t, Math.atan2(pos[2] - ax[2], pos[0] - ax[0])); const rf = clamp01(Math.hypot(pos[0] - ax[0], pos[2] - ax[2]) / Math.max(0.2, e)); const topF = clamp01((t - 0.45) / 0.55);
        const depth = clamp01(Math.max(rf * rf, topF)); const ao = (0.42 + 0.58 * depth) * (0.8 + 0.2 * clamp01(0.5 + d[1] * 0.8)) * (0.72 + 0.28 * t) * 1.06;
        m.card(cc, rt, up, sz, hh, nAt, leafLayer(s.leaves[Math.floor(rl() * s.leaves.length)]), swayAt(pos) * 0.85 + 0.15, (ph + rl() * 0.25) % 1, ao, hue + (rl() - 0.5) * 0.14, rl() < 0.5, 0.25);
      }
    }
    res.push(m.out());
  }
  return res;
}

// ───────────────────────────── special plants
const UP: V3 = [0, 1, 0];
function special(name: SpeciesName, variant: number, lods: number): GeoOut[] {
  const res: GeoOut[] = [];
  for (let lod = 0; lod < lods; lod++) {
    const m = new Mesh(), r = rngFor('vegs', name, variant), few = lod ? 0.34 : 1, big = lod ? 1.65 : 1;
    if (name === 'hedge') { // 1.5 m long (x), 0.7 deep, 1.0 high — clipped, so cards lie in the faces
      const n = Math.round(74 * few), L = leafLayer('privet');
      for (let k = 0; k < n; k++) {
        const f = r(); let c: V3, d: V3; const x = (r() - 0.5) * 1.5;
        if (f < 0.4) { d = [0, 1, 0]; c = [x, 0.92 + r() * 0.06, (r() - 0.5) * 0.6]; } else { const s = f < 0.7 ? 1 : -1; d = [0, 0.15, s]; c = [x, 0.12 + r() * 0.8, s * (0.27 + r() * 0.05)]; }
        const nn = nrm([d[0] + (r() - 0.5) * 0.9, d[1] + (r() - 0.5) * 0.9, d[2] + (r() - 0.5) * 0.9]); const rt = nrm(cross(Math.abs(nn[1]) > 0.8 ? [r() - 0.5, 0, 1] : UP, nn)); const up = cross(nn, rt); const sz = (0.2 + r() * 0.08) * big;
        m.card(c, rt, up, sz, sz, () => nrm(add(d, [0, 0.25, 0])), L, 0.12, r(), 0.45 + 0.6 * c[1], 0.35 + r() * 0.3, r() < 0.5, 0.2);
      }
    } else if (name === 'reed') {
      const n = Math.round(15 * (lod ? 0.5 : 1)); for (let k = 0; k < n; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * 1.0, h = (2.2 + r() * 0.7) / 2, y = r() * 3.14; const rt: V3 = [Math.cos(y), 0, Math.sin(y)]; m.card([Math.cos(a) * q, h, Math.sin(a) * q], rt, nrm([(r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2]), 0.62 * (lod ? 1.4 : 1), h, (p) => nrm([p[0], 1.2, p[2]]), leafLayer('reed'), 0.75, r(), 0.85, 0.3 + r() * 0.4, r() < 0.5, 0.15); }
    } else if (name === 'canna') {
      for (let k = 0; k < (lod ? 2 : 4); k++) { const y = r() * 0.8 + k * 0.8, h = 0.55 + r() * 0.12; m.card([(r() - 0.5) * 0.3, h, (r() - 0.5) * 0.3], [Math.cos(y), 0, Math.sin(y)], UP, 0.4, h, (p) => nrm([p[0], 1, p[2]]), leafLayer('canna'), 0.3, r(), 0.95, 0.5, r() < 0.5, 0.1); }
    } else if (name === 'petunia' || name === 'marigold' || name === 'salvia') {
      const L = leafLayer(name), h = name === 'salvia' ? 0.21 : 0.16, n = lod ? 3 : 9;
      for (let k = 0; k < n; k++) { const y = r() * 6.28, a = r() * 6.28, q = 0.28 * Math.sqrt(r()); const tilt = lod ? 0.9 : 0.45 + r() * 0.8; const up = nrm([Math.cos(y) * tilt, 1 - tilt * 0.35, Math.sin(y) * tilt]); const rt: V3 = [-Math.sin(y), 0, Math.cos(y)]; m.card([Math.cos(a) * q, h * 0.95, Math.sin(a) * q], rt, up, h * 1.35 * (lod ? 1.5 : 1), h * 1.2, (p) => nrm([p[0] * 0.6, 1, p[2] * 0.6]), L, 0.12, r(), 0.98, 0.5, r() < 0.5, 0.2); }
    } else if (name === 'ivy') { // hangs on a wall: wall plane is z=0, outside is +z; 3.4 m wide, ~5 m high
      const n = Math.round(150 * few), L = leafLayer('ivy'), top = 4.7;
      for (let k = 0; k < n; k++) {
        const t = Math.pow(r(), 0.9), w = 1.75 * (0.55 + 0.45 * Math.sin(t * 3.1 + variant) * (0.8 + 0.4 * r())) * (t > 0.86 ? 0.75 : 1); const c: V3 = [(r() - 0.5) * 2 * w, 0.2 + t * top, 0.06 + r() * 0.2 + 0.12 * Math.sin(t * 6 + variant * 2)];
        const nn = nrm([(r() - 0.5) * 0.7, 0.35 + (r() - 0.5) * 0.5, 1]); const up = nrm([(r() - 0.5) * 0.7, -0.75, 0.32]); const rt = nrm(cross(up, nn)); const sz = (0.36 + r() * 0.14) * big;
        m.card(c, rt, up, sz, sz, () => nrm([(c[0]) * 0.12, 0.45, 1]), L, 0.12, r(), 0.62 + 0.38 * t, 0.3 + r() * 0.4, r() < 0.5, 0.2);
      }
      if (!lod) for (let k = 0; k < 4; k++) { const x = (r() - 0.5) * 1.6; m.tube([[x, 0, 0.05], [x + (r() - 0.5) * 0.4, 1.3, 0.06], [x + (r() - 0.5) * 1, 2.8, 0.05], [x + (r() - 0.5) * 1.8, 4.2, 0.04]], [0.035, 0.028, 0.018, 0.008], 4, barkLayer('walnut'), 0.6, () => 0, 0.8); }
    } else if (name === 'pergola') { // welded pipe frame 4 × 3 × 2.4 m carrying a vine
      const W = 2, D = 1.5, Ht = 2.35, pipe = barkLayer('smooth');
      for (const x of [-W, W]) for (const z of [-D, D]) m.tube([[x, 0, z], [x, Ht, z]], [0.028, 0.028], lod ? 3 : 6, pipe, 0.5, () => 0, 0.75);
      for (const z of [-D, D]) m.tube([[-W, Ht, z], [W, Ht, z]], [0.024, 0.024], 4, pipe, 0.5, () => 0, 0.7);
      if (!lod) for (let k = 0; k <= 5; k++) { const x = -W + (k / 5) * 2 * W; m.tube([[x, Ht, -D], [x, Ht + 0.12, 0], [x, Ht, D]], [0.016, 0.016, 0.016], 3, pipe, 0.5, () => 0, 0.65); }
      for (const [x, z] of [[-W + 0.15, -D + 0.1], [W - 0.2, D - 0.1]] as [number, number][]) m.tube([[x, 0, z], [x + 0.12, 0.9, z + 0.06], [x - 0.05, 1.7, z], [x * 0.8, Ht, z * 0.7], [x * 0.2, Ht + 0.1, z * 0.2]], [0.05, 0.042, 0.035, 0.028, 0.015], lod ? 3 : 5, barkLayer('walnut'), 0.6, () => 0, 0.85);
      const n = Math.round(150 * few), L = leafLayer('grape');
      for (let k = 0; k < n; k++) {
        const side = r() < 0.24; const x = (r() - 0.5) * 2 * (W + 0.25), z = side ? (r() < 0.5 ? -1 : 1) * (D + 0.05) : (r() - 0.5) * 2 * (D + 0.2); const y = side ? Ht + 0.06 - r() ** 2 * 0.34 : Ht + 0.1 + r() * 0.28; const a = r() * 6.28; const sz = (0.4 + r() * 0.16) * big * (side ? 0.72 : 1); // the fringe stays above head height: people sit under it
        const nn: V3 = side ? nrm([(r() - 0.5) * 0.6, 0.3, Math.sign(z)]) : nrm([(r() - 0.5) * 0.8, 1, (r() - 0.5) * 0.8]); const up = side ? nrm([(r() - 0.5) * 0.5, -1, 0.1]) : nrm(cross(nn, [Math.cos(a), 0, Math.sin(a)])); const rt = nrm(cross(up, nn));
        m.card([x, y, z], rt, up, sz, sz, () => nrm([x * 0.1, 1, z * 0.25]), L, 0.15, r(), side ? 0.8 : 0.98, 0.35 + r() * 0.3, r() < 0.5, 0.2);
      }
    }
    res.push(m.out());
  }
  return res;
}

export function buildSpecies(id: number, variant: number, lods = 2): GeoOut[] {
  const name = SPECIES[id].name; return T[name] ? tree(name, variant, lods) : special(name, variant, lods);
}
