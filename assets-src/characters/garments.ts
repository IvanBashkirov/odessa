// Tailor's shop: clothes, shoes, hair and hats as distance fields around the body.
import type { Body } from './body';
import { Table, clamp, column, cone, ellip, mix, noise, smax, smin, sphere, ss, box, type F } from './sdf';
import type { WeightOpts } from './body';
import { collarMesh, clothMesh, neckDrop } from './cloth';
import type { Raw } from './sdf';

export type Region = 0 | 1 | 2 | 3 | 4; // torso, armL, armR, legL, legR
export interface PartDef {
  /** where fine painted lines need extra vertices */ fine?: (x: number, y: number, z: number) => boolean;
  name: string;
  /** higher layers hide lower ones where they enclose them */
  layer: number;
  slot: number;
  sdf: F;
  /** closed solid used for the hidden-surface test (default: sdf) */
  /** uncut shape and signed distance to its openings (negative = cloth). Cap triangles are removed, so garments are open shells. */
  raw?: F; edge?: F;
  /** further clean pieces (collars, straps, lapels), joined after decimation */
  extras?: () => Raw[];
  /** delete triangles where > 0 (open borders that overlap a neighbour part) */
  trim?: F;
  lo: number[]; hi: number[]; h: number; tris: number;
  zones?: { in: (x: number, y: number, z: number) => boolean; tris: number }[];
  weight?: WeightOpts;
  /** which triangle regions get arm / leg UV frames */
  uv?: 'top' | 'bottom' | 'skirt' | 'plain' | 'lateral' | 'head';
  feature?: number;
  flutter?: (x: number, y: number, z: number) => number;
  /** per-vertex tint (linear multiplier) and slot override */
  paint?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => { t?: [number, number, number]; slot?: number } | undefined;
  /** hidden by hats: remove everything above the brim plane */
  isHair?: boolean; hides?: F;
  /** wind AO radius */
  ao?: number;
}

export const SLOT = { skin: 0, hair: 1, eye: 2, top: 3, bottom: 4, shoes: 5, hat: 6, outer: 7, trim: 8, accA: 9, accB: 10, metal: 11, under: 12, brow: 13, lips: 14, direct: 15 } as const;
export const FEAT = { none: 0, placket: 1, zip: 2, jeans: 3, hivis: 4, doubleBreast: 5, robe: 6, trackzip: 7, lace: 8 } as const;

export class Tailor {
  s: number; M: boolean; S: number[]; Lu: number; Lf: number;
  colBody: ReturnType<typeof column>;
  constructor(public b: Body) {
    this.s = b.s; this.M = b.sex === 'm'; this.S = b.J.upArmL;
    this.Lu = 0.285 * b.s; this.Lf = 0.252 * b.s;
    this.colBody = column(b.torsoT, 2.25);
  }

  // ─────────────────────────────── cloth folds
  /** soft ridged folds */
  static ridge(a: number, b: number, c: number) { const n = noise(a, b, c); return 1 - 2 * Math.abs(n) ** 0.8; }

  /** torso sections with ease, hanging straight from the widest point above. `cling` 1 = follows the body, 0 = hangs */
  drape(y0: number, y1: number, ease: (y: number) => number, cling: number | ((y: number) => number), extra?: (y: number, r: number[]) => void): Table {
    const T = this.b.torsoT, s = this.s, rows: number[][] = [], n = 28;
    let px = 0, pf = 0, pb = 0;
    for (let i = 0; i <= n; i++) {
      const y = y1 + ((y0 - y1) * i) / n, e = ease(y / s) * s, c = typeof cling === 'number' ? cling : cling(y / s);
      let bf = T.at(y, 3), bb = T.at(y, 4), bx = T.at(y, 2);
      const u = y / s;
      if (!this.M) bf += s * 0.030 * Math.exp(-(((u - 1.262) / 0.075) ** 2)); // bust
      bb += s * 0.018 * Math.exp(-(((u - 0.90) / 0.07) ** 2)); // seat
      if (u < 0.88) { bx = Math.max(bx, T.at(0.9 * s, 2)); bf = Math.max(bf, T.at(0.9 * s, 3)); bb = Math.max(bb, T.at(0.9 * s, 4)); }
      const step = Math.abs(y0 - y1) / n;
      const k = mix(0.10, 3, c * c);
      px = Math.max(bx + e, px - k * step); pf = Math.max(bf + e, pf - k * step); pb = Math.max(bb + e, pb - k * step);
      const r = [y, T.at(y, 0), T.at(y, 1), px, pf, pb];
      extra?.(u, r);
      rows.push(r);
    }
    return new Table(rows);
  }
  sleeve(ease: (t: number) => number, tEnd: number, folds = 0.003): F {
    const T = this.b.armT, s = this.s, rows: number[][] = [];
    for (let i = 0; i <= 22; i++) { const t = (0.56 * s * i) / 22, e = ease(t / s) * s; rows.push([t, T.at(t, 0) - e * 0.25, T.at(t, 1), T.at(t, 2) + e, T.at(t, 3) + e, T.at(t, 4) + e]); }
    const C = column(new Table(rows), 2);
    const Lu = this.Lu;
    return (x, y, z) => {
      const [a, t, b] = this.b.armUV(x, y, z);
      let d = C(a, t, b);
      if (folds && d < 0.03) {
        const el = Math.exp(-(((t - Lu) / (0.06 * s)) ** 2));
        const hem = ss(tEnd - 0.10 * s, tEnd, t) * (tEnd > 0.45 * s ? 1 : 0.4);
        const q = x > 0 ? 0 : 31.7;
        d -= folds * ((0.35 + 1.1 * el + 0.9 * hem) * Tailor.ridge(a * 7 + q, t * (13 + 8 * el) + b * 9, b * 8) - 0.2) * ss(0, 0.06, t);
      }
      return d;
    };
  }

  neckhole(kind: 'crew' | 'v' | 'scoop' | 'shirt' | 'straps' | 'high' | 'boat' | 'tank'): F {
    const s = this.s;
    if (kind === 'crew') return cone(0, 1.46 * s, 0.02 * s, 0, 1.60 * s, 0.0, 0.066 * s, 0.10 * s);
    if (kind === 'high') return cone(0, 1.52 * s, 0.0, 0, 1.64 * s, 0.0, 0.066 * s, 0.10 * s);
    if (kind === 'boat') { const a = ellip(0, 1.485 * s, 0.03 * s, 0.115 * s, 0.035 * s, 0.12 * s); return a; }
    if (kind === 'scoop') { const a = ellip(0, 1.462 * s, 0.075 * s, 0.078 * s, 0.075 * s, 0.10 * s), c = this.neckhole('crew'); return (x, y, z) => smin(a(x, y, z), c(x, y, z), 0.02); }
    if (kind === 'tank' || kind === 'straps') {
      const deep = kind === 'straps' ? 1.392 : 1.42;
      const c = this.neckhole('crew');
      const wide = kind === 'straps' ? 0.092 : 0.076;
      const front = ellip(0, (deep + 0.09) * s, 0.09 * s, wide * s, 0.1 * s, 0.10 * s), back = ellip(0, (deep + 0.085) * s, -0.13 * s, wide * s, (kind === 'straps' ? 0.11 : 0.07) * s, 0.10 * s);
      return (x, y, z) => Math.min(c(x, y, z), front(x, y, z), back(x, y, z));
    }
    if (kind === 'shirt') return (x, y, z) => { // the band line under the collar, with the top button undone
      const u = y / s, line = 1.479 - neckDrop(Math.atan2(x, z + 0.028 * s)), w = z > 0 ? Math.max(Math.abs(x) / s - 0.0125 * clamp((u - 1.400) / 0.045), 1.400 - u) * 0.9 : 1;
      return Math.min(Math.max(line - u, Math.hypot(x, z + 0.024 * s) / s - 0.080), w) * s; };
    // v: a wedge down the front
    const c = cone(0, 1.468 * s, 0.012 * s, 0, 1.60 * s, 0.0, 0.060 * s, 0.085 * s), depth = kind === 'v' ? 0.115 : 0.06;
    return (x, y, z) => {
      const u = (y / s - (1.475 - depth)) / (depth + 0.02);
      const wedge = z > 0 ? Math.max(Math.abs(x) / s - 0.058 * u, -u * 0.05) * s * 0.86 : 1;
      return Math.min(c(x, y, z), wedge);
    };
  }

  top(o: {
    ease?: number; hem: number; sleeve: number | null; sleeveEase?: (t: number) => number; neck: Parameters<Tailor['neckhole']>[0];
    cling?: number | ((y: number) => number); fold?: number; armhole?: number; waist?: (y: number, r: number[]) => void; hemRib?: boolean; open?: number; collar?: 'shirt' | 'polo' | 'stand' | 'hood' | 'lapel' | 'sailor' | null; pockets?: boolean; hemCurve?: number; easeF?: (y: number) => number;
  }): { sdf: F; raw: F; edge: F; extras?: () => Raw[] } {
    const s = this.s, e = o.ease ?? 0.014, fold = o.fold ?? 0.006, b = this.b;
    const T = this.drape(o.hem * s - 0.02, 1.51 * s, o.easeF ?? (() => e), o.cling ?? 0.12, o.waist);
    const C = column(T, 2.25);
    const sl = o.sleeve === null ? null : this.sleeve(o.sleeveEase ?? (() => e * 0.9), o.sleeve * s, fold * 1.1);
    const nh = this.neckhole(o.neck);
    const trap = cone(0.03 * s, 1.512 * s, -0.036 * s, this.S[0] * 0.92, 1.452 * s, -0.026 * s, 0.036 * s + e * s, 0.034 * s + e * s);
    const bust = this.M ? null : ellip(0.066 * s, 1.262 * s, 0.056 * s, (0.066 + e) * s, (0.066 + e) * s, (0.064 + e) * s, 0.25, 0.2, 0);
    const pec = this.M ? ellip(0.075 * s, 1.318 * s, 0.062 * s, (0.078 + e) * s, (0.054 + e) * s, (0.042 + e) * s, 0, 0.25, 0.12) : null;
    const armBody = b.arm;
    const solid: F = (x, y, z) => {
      const a = Math.sqrt(x * x + 6e-5);
      let d = C(x, y, z); if (d > 0.12 && a < 0.1) return d;
      d = smin(d, b.torsoBare(x, y, z) - e * s * 0.75, 0.03);
      if (sl) d = smin(d, trap(a, y, z), 0.05);
      if (bust) d = smin(d, bust(a, y, z), 0.07);
      if (pec) d = smin(d, pec(a, y, z), 0.05);
      // folds
      if (d < 0.05) {
        const u = y / s, low = ss(1.25, o.hem + 0.02, u);
        const drag = Math.exp(-(((a / s - 0.13) / 0.06) ** 2) - (((u - 1.27) / 0.09) ** 2));
        const q = x > 0 ? 0 : 9.4;
        d -= fold * ((0.35 + 1.0 * low) * Tailor.ridge(x * 11 + 3.1, y * 3.6 + a * 5, z * 11) + 1.3 * drag * Tailor.ridge(a * 9 + y * 15 + q, y * 8 - a * 11, z * 6) + 0.5 * Tailor.ridge(x * 6 + y * 7, y * 9 + 4, z * 7) * ss(1.36, 1.2, u) - 0.3 * (0.25 + low));
        if (o.hemRib) d += 0.012 * s * ss(o.hem + 0.075, o.hem + 0.045, u) * 0.55 - 0.006 * s * Math.exp(-(((u - o.hem - 0.085) / 0.03) ** 2));
      }
      if (sl) d = smin(d, smin(sl(x, y, z), armBody(x, y, z) - (o.sleeveEase ? Math.min(o.sleeveEase(0), 0.012) : e * 0.8) * s, 0.01), 0.05);
      else d = smin(d, armBody(x, y, z) - e * s * 0.8, 0.03);
      return d;
    };
    // vests and strap tops: the shoulder band is drawn directly, so it always has its full width
    const vest = !sl && (o.neck === 'straps' || o.neck === 'tank') ? ((): F => {
      const S = o.neck === 'straps', wide = S ? 0.078 : 0.068, out = S ? 0.114 : 0.126, R = S ? 0.085 : 0.075, dF = S ? 1.385 : 1.400, dB = S ? 1.372 : 1.425;
      return (x, y, z) => {
        const a = Math.abs(x) / s, u = y / s, deep = mix(dB, dF, ss(-0.05, 0.03, z / s)), v = Math.min(0, (u - deep - R) / R);
        const neck = (1 - Math.hypot(a / wide, v)) * wide, k = Math.max(0, 1.43 - u) / 0.125, hole = Math.min(a - out - 0.062 * k * k, u - 1.312);
        return Math.max(neck, hole) * s;
      };
    })() : null;
    const edge: F = (x, y, z) => {
      const hemY = (o.hem + (o.hemCurve ?? 0) * (Math.abs(x) / 0.17) ** 2) * s + 0.003 * noise(x * 7, 1, z * 7);
      let e2 = hemY - y;
      const u = b.armUV(x, y, z);
      if (sl) e2 = Math.max(e2, Math.min(u[1] - o.sleeve! * s, u[0] + 0.12 * s));
      else if (vest) return Math.max(e2, vest(x, y, z), Math.min(u[1] - 0.004 * s, u[0] + 0.10 * s, Math.abs(x) - 0.150 * s));
      else e2 = Math.max(e2, Math.min(u[1] - (o.armhole ?? 0) * s, u[0] + (0.082 - (o.armhole ?? 0) * 0.4) * s), (o.armhole ?? 0) < -0.02 && y > 1.36 * s ? Math.abs(x) - (0.112 + 0.4 * Math.max(0, 1.42 - y / s)) * s : -1);
      e2 = Math.max(e2, -nh(x, y, z));
      if (o.open !== undefined && z > 0) e2 = Math.max(e2, this.openFront(x, y, o.open));
      return e2;
    };
    const pk = o.pockets ? box(0.085 * s, 1.31 * s, 0.128 * s, 0.034 * s, 0.038 * s, 0.02, 0.004) : null;
    const raw: F = pk ? (x, y, z) => { const d = solid(x, y, z); return d > 0.05 || z < 0 ? d : Math.min(d, smax(d - 0.0028, pk(x, y, z), 0.002)); } : solid;
    const sdf: F = (x, y, z) => { const d = raw(x, y, z); return d > 0.08 ? d : Math.max(d, edge(x, y, z)); };
    const kind = o.collar;
    const extras = !kind ? undefined : (): Raw[] => {
      if (kind === 'hood' || kind === 'sailor') return [];
      const l = [collarMesh(b, raw, kind)];
      if (kind === 'lapel') { // the revers: a second layer of cloth folded back along the V, notched under the collar
        const lap: F = (x, y, z) => { const a = Math.abs(x) / s, u = y / s, inn = Math.max(o.open! * (0.25 + 1.0 * ss(1.12, 1.44, u)), 0) , w = u < 1.365 ? mix(0.004, 0.074, clamp((u - 1.13) / 0.235)) : u < 1.385 ? 0.040 : 0.052 - (u - 1.385) * 0.25;
          return Math.max(inn - 0.002 - a, a - inn - w, 1.13 - u, u - 1.478, -(z / s) - 0.02, -nh(x, y, z) / s) * s * 0.8; };
        l.push(clothMesh((x, y, z) => raw(x, y, z) - 0.0052, lap, [-0.2 * s, 1.09 * s, -0.05], [0.2 * s, 1.52 * s, 0.24], 0.0046, 300, 0.003, 0.006, 0.1)); }
      return l;
    };
    return { sdf, raw, edge, extras };
  }
  /** gap of an open jacket front: narrow at the button, spreading up (lapel V) and down */
  openFront(x: number, y: number, w: number): number {
    const u = y / this.s, g = w * (0.25 + 1.0 * ss(1.12, 1.44, u) + 0.8 * ss(1.06, 0.80, u));
    return (g - Math.abs(x) / this.s) * this.s;
  }
  // ─────────────────────────────── trousers
  bottom(o: { ease: (y: number) => number; hem: number; rise?: number; seat?: number; fold?: number; band?: boolean; cuff?: number; crease?: number }): { sdf: F; raw: F; edge: F } {
    const s = this.s, b = this.b, rise = o.rise ?? 1.02, fold = o.fold ?? 0.006, seat = o.seat ?? 0.011;
    const T = this.drape(0.86 * s, (rise + 0.03) * s, () => seat, 0.75);
    const C = column(T, 2.25);
    const L = b.legT, rows: number[][] = [];
    for (let i = 0; i <= 30; i++) { const y = mix(0.03, 0.965, i / 30) * s, e = mix(o.ease(y / s), seat, ss(0.74, 0.87, y / s)) * s, yy = Math.max(y, 0.09 * s); rows.push([y, L.at(yy, 0), L.at(yy, 1), L.at(yy, 2) + e, L.at(yy, 3) + e, L.at(yy, 4) + e]); }
    const CL = column(new Table(rows), 2.1);
    const glute = ellip(0.074 * s, 0.888 * s, (this.M ? -0.066 : -0.072) * s, ((this.M ? 0.078 : 0.09) + seat) * s, ((this.M ? 0.082 : 0.088) + seat) * s, ((this.M ? 0.064 : 0.07) + seat) * s);
    const solid: F = (x, y, z) => {
      const a = Math.abs(x), u = y / s, q = x > 0 ? 0 : 17.3;
      let l = smin(CL(a, y, z), b.leg(x, y, z) - Math.max(0.006, Math.min(o.ease(u), 0.012)) * s, 0.01);
      if (l < 0.04) {
        const knee = Math.exp(-(((u - 0.49) / 0.07) ** 2)), ank = o.hem < 0.15 ? ss(0.24, 0.07, u) : 0, thigh = ss(0.62, 0.84, u);
        l -= fold * ((0.25 + 0.7 * knee * (z < 0.02 ? 1 : 0.4) + 0.55 * ank) * Tailor.ridge(a * 9 + q, y * (7 + 4 * ank + 6 * knee) + z * 6, z * 9 + q) + 0.8 * thigh * Tailor.ridge(a * 14 + y * 9 + q, y * 8 - a * 14, z * 9) - 0.25);
        if (o.crease) l -= o.crease * Math.exp(-(((a - L.at(Math.max(y, 0.09), 0)) / 0.006) ** 2)) * (z > 0 ? 1 : 0.6) * ss(0.95, 0.8, u);
      }
      l = smax(l, (0.0015 + 0.013 * ss(0.80, 0.70, u)) * s - a, 0.018); // the inseams never merge
      let d = smin(smin(C(x, y, z), b.torsoBare(x, y, z) - seat * 0.8 * s, 0.02), glute(a, y, z), 0.05);
      d = smin(d, l + ss(0.89, 0.96, u) * 0.02, 0.055);
      if (o.band !== false) d -= 0.0022 * ss(rise - 0.042, rise - 0.038, u);
      return d;
    };
    const edge: F = (x, y, z) => { void x; return Math.max(y - (rise + (z < 0 ? 0.008 : -0.004)) * s, o.hem * s + (o.hem < 0.15 ? 0.05 * (z + 0.03) * -0.3 : 0) - y); };
    const sdf: F = (x, y, z) => {
      let d0 = solid(x, y, z); if (d0 > 0.08) return d0;
      if (o.cuff) d0 -= 0.003 * ss(o.hem + o.cuff, o.hem + o.cuff - 0.004, y / s);
      return Math.max(d0, edge(x, y, z));
    };
    return { sdf, raw: solid, edge };
  }

  /** skirt from the waist: half-widths given at (y) rows [y, rx, rzF, rzB] in units; pleats count + amplitude at the hem */
  skirt(o: { waist: number; hem: number; rows: number[][]; pleats: number; amp: number; soft?: number }): { sdf: F; raw: F; edge: F } {
    const s = this.s, T = new Table(o.rows.map((r) => [r[0] * s, 0, -0.006 * s, r[1] * s, r[2] * s, r[3] * s]));
    const C = column(T, 2.1);
    const solid: F = (x, y, z) => {
      let d = C(x, y, z);
      if (d < 0.1) {
        const u = y / s, k = ss(o.waist - 0.02, mix(o.waist, o.hem, 0.75), u), th = Math.atan2(x, z);
        const w = th * o.pleats + 2.2 * noise(Math.sin(th) * 2.1 + 5, y * 2.5, Math.cos(th) * 2.1);
        d -= o.amp * k * (Math.sin(w) * 0.75 + 0.35 * Math.sin(w * 0.5 + 1.3)) + (o.soft ?? 0.003) * Tailor.ridge(x * 8, y * 6, z * 8);
      }
      return d;
    };
    const edge: F = (x, y, z) => Math.max(y - o.waist * s, o.hem * s - y + 0.004 * noise(x * 6, 3, z * 6));
    return { raw: solid, edge, sdf: (x, y, z) => Math.max(solid(x, y, z), edge(x, y, z)) };
  }
}

export const tailorBox = (s: number) => ({ lo: [-0.72 * s, 0.6 * s, -0.24], hi: [0.72 * s, 1.62 * s, 0.26] });
void sphere;
