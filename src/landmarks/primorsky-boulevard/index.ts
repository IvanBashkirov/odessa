// Primorsky Boulevard: the promenade itself — paving, lawn strips with four rows of plane trees, long benches, lanterns, the balustrade on the cliff.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import { Mason, Frame, defineMaterial, disposeTree, balustrade, castIronLamp, placement, type LandmarkModule, type V2, type V3 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { dukeFrame, LIME, STONE } from '../primorsky_lib/site';
import { balusters, bench, registerLamps } from '../primorsky_lib/parts';

defineMaterial('lawn', { tex: ['grass'], roughness: 0.95 });
const O = osm as any;
const STRIPS = Object.keys(O).filter((k) => O[k].tags.landuse === 'grass').map((k) => O[k].polygons[0].outer as number[]);

const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const F0 = dukeFrame(ctx), F = new Frame(F0.x, 0, F0.z, F0.heading); // y = absolute height
    const H = (x: number, z: number) => { const p = F.toWorld(x, z); return ctx.terrain.heightAt(p.x, p.z); };
    // the ground is a plane along x; read it on the promenade axis so the paving stays level across
    const Y = (x: number) => H(x, 5);
    const rng = rngFor('primorsky-boulevard');
    const g = new Mason('paving', 0xa89f92), lo = new Mason('paving', 0xa89f92), statics: StaticShape[] = [];
    const strips = STRIPS.map((s) => { const r = F.ringLocal(s), xs = r.filter((_, i) => !(i % 2)), zs = r.filter((_, i) => i % 2); return { r, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; });

    // ── cliff edge polylines in local space, ordered by x
    const edge = (id: string) => { const l = F.ringLocal(O[id].line), p: V2[] = []; for (let i = 0; i < l.length; i += 2) p.push([l[i], l[i + 1]]); return p.sort((a, b) => a[0] - b[0]); };
    const nw: V2[] = [[24, 25.5], ...edge('w372044399').filter((p) => p[0] > 26)], se: V2[] = [...edge('w1229197641').filter((p) => p[0] < -46), [-36.2, 25.4], [-24, 25.5]]; // the funicular station fills the last gap
    const zEdge = (x: number, l: V2[]) => { for (let i = 1; i < l.length; i++) if (x <= l[i][0]) { const t = (x - l[i - 1][0]) / (l[i][0] - l[i - 1][0] || 1); return l[i - 1][1] + (l[i][1] - l[i - 1][1]) * Math.max(0, t); } return l[l.length - 1][1]; };

    // ── way down to Istanbul park: the mapped steps w500508278 reach the edge wall at x -220.83; from there a flight climbs inside a walled well to the paving
    const W = { x0: -222.03, x1: -219.63, xc: -220.83, foot: 34.36, n: 16, run: 0.42, z0: 0, z1: 0, zw: 0, top: 0 };
    W.zw = zEdge(W.xc, se); W.z1 = W.zw + 0.2; W.z0 = W.z1 - (W.n - 1) * W.run; W.top = Y(W.xc) + 0.07;
    /** the parts of [a, b] outside the opening widened by m, as fractions of the span */
    const open = (a: number, b: number, m: number): [number, number][] => { const u = (W.x0 - m - a) / (b - a), v = (W.x1 + m - a) / (b - a); return u >= 1 || v <= 0 ? [[0, 1]] : ([[0, u], [v, 1]] as [number, number][]).filter(([p, q]) => q - p > 0.01); };

    // ── paving in 8 m bays, cut around the lawn strips
    const LIFT = 0.07, ZR = -8.1;
    for (const [xa, xb, l] of [[24, 198, nw], [-284, -24, se]] as [number, number, V2[]][]) {
      for (let x = xa; x < xb - 0.01;) {
        const x2 = Math.min(xb, x + 8), z1a = zEdge(x, l), z1b = zEdge(x2, l);
        if (x < W.x1 && x2 > W.x0) { // cut round the well
          const cut = [x, ...[W.x0, W.x1].filter((v) => v > x && v < x2), x2], at = (v: number, z: number | null): V3 => { const t = (v - x) / (x2 - x); return [v, Y(x) + (Y(x2) - Y(x)) * t + LIFT, z ?? z1a + (z1b - z1a) * t]; };
          g.mat('paving', 0xa89f92);
          for (let i = 1; i < cut.length; i++) { const a = cut[i - 1], c = cut[i], e = (a + c) / 2 > W.x0 && (a + c) / 2 < W.x1 ? W.z0 - 0.32 : null; g.quad(at(a, e), at(c, e), at(c, ZR), at(a, ZR)); }
        }
        for (const b of x < W.x1 && x2 > W.x0 ? [lo] : [g, lo]) {
          b.mat('paving', 0xa89f92);
          b.quad([x, Y(x) + LIFT, z1a], [x2, Y(x2) + LIFT, z1b], [x2, Y(x2) + LIFT, ZR], [x, Y(x) + LIFT, ZR]);
        }
        x = x2;
      }
      // underlay a few centimetres lower: closes the gaps toward the paths of the roads layer, whose edge wanders
      for (let x = xa; x < xb - 0.01; x += 4) { const x2 = Math.min(xb, x + 4), u = LIFT - 0.045; for (const b of [g, lo]) { b.mat('paving', 0xa89f92); b.quad([x, Y(x) + u, ZR], [x2, Y(x2) + u, ZR], [x2, Y(x2) + u, -11.2], [x, Y(x) + u, -11.2]); } }
    }
    for (const s of strips) {
      for (const b of [g, lo]) { b.mat('lawn', 0x7f9a55); b.cap([s.r], (x) => Y(x) + LIFT + 0.07, 1); }
      const m = s.r.length / 2; g.mat('granite', 0x9a958b);
      for (let i = 0; i < m; i++) { const j = (i + 1) % m, a: V2 = [s.r[i * 2], s.r[i * 2 + 1]], c: V2 = [s.r[j * 2], s.r[j * 2 + 1]]; if (Math.hypot(a[0] - c[0], a[1] - c[1]) > 0.5) g.bar([a[0], Y(a[0]) + LIFT + 0.045, a[1]], [c[0], Y(c[0]) + LIFT + 0.045, c[1]], 0.1, 0.12); }
    }

    // ── edge: retaining wall, balustrade toward the north-west, parapet with piers toward the Duma
    const bal: THREE.Matrix4[] = [];
    const retain = (l: V2[]) => { for (let i = 1; i < l.length; i++) { const [a, c] = [l[i - 1], l[i]], n = Math.max(1, Math.round((c[0] - a[0]) / 12)); for (let k = 0; k < n; k++) {
      const P: V2 = [a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n], Q: V2 = [a[0] + ((c[0] - a[0]) * (k + 1)) / n, a[1] + ((c[1] - a[1]) * (k + 1)) / n];
      for (const [u, v] of open(P[0], Q[0], 0.25)) { const p: V2 = [P[0] + (Q[0] - P[0]) * u, P[1] + (Q[1] - P[1]) * u], q: V2 = [P[0] + (Q[0] - P[0]) * v, P[1] + (Q[1] - P[1]) * v];
      for (const b of [g, lo]) { b.mat('ashlar', STONE); const d0 = Math.min(H(p[0], p[1] + 3), Y(p[0])) - 2.5, d1 = Math.min(H(q[0], q[1] + 3), Y(q[0])) - 2.5; b.quad([p[0], d0, p[1] + 0.25], [q[0], d1, q[1] + 0.25], [q[0], Y(q[0]) + LIFT, q[1] + 0.25], [p[0], Y(p[0]) + LIFT, p[1] + 0.25], [0.7, 0.7, 1, 1]); }
      if (p[0] < -36.5 || p[0] > 0) statics.push(F.segment(p[0], p[1], q[0], q[1], 0.45, Math.min(Y(p[0]), Y(q[0])) - 3, Math.max(Y(p[0]), Y(q[0])) + 1.05, 'stone'));
    } } } };
    retain(nw); retain(se);
    g.mat('stone', LIME);
    for (let i = 1; i < nw.length; i++) if (nw[i][0] - nw[i - 1][0] > 0.6) bal.push(...balustrade(g, nw[i - 1], nw[i], 0, { h: 0.95, gap: 0.3, pierEvery: 4.2, yAt: (x) => Y(x) + LIFT }));
    for (let i = 1; i < se.length - 1; i++) {
      const a = se[i - 1], c = se[i], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(L / 5)), ry = Math.atan2(-(c[1] - a[1]), c[0] - a[0]);
      for (let k = 0; k < n; k++) {
        const xa = a[0] + ((c[0] - a[0]) * k) / n, xb = a[0] + ((c[0] - a[0]) * (k + 1)) / n;
        for (const [u, v] of open(xa, xb, 0.25)) {
        const x = xa + ((xb - xa) * (u + v)) / 2, z = a[1] + ((c[1] - a[1]) * (k + (u + v) / 2)) / n, y = Y(x) + LIFT, w = (L / n) * (v - u), sl = Math.atan2(Y(x + 2) - Y(x - 2), 4);
        g.at({ x, y, z, ry, rz: sl }, () => { g.mat('ashlar', STONE); g.box(-w / 2, -0.2, -0.17, w / 2, 0.62, 0.17); g.mat('stone', LIME); g.block(0, 0.62, 0, w + 0.02, 0.13, 0.5, 0.03, true); });
        }
        if (xa < W.x0 - 0.6 || xa > W.x1 + 0.6) g.at({ x: xa, y: Y(xa) + LIFT, z: a[1] + ((c[1] - a[1]) * k) / n, ry }, () => { g.mat('stone', LIME); g.box(-0.28, -0.2, -0.28, 0.28, 0.82, 0.28); g.block(0, 0.82, 0, 0.7, 0.14, 0.7, 0.04, true); });
      }
    }

    // ── the well: granite treads, side walls and four piers in the stone of the edge wall
    const tread = (k: number) => W.foot + ((W.top - W.foot) * k) / W.n; // height after k risers
    g.mat('granite', 0x9a958b);
    for (let k = 1; k < W.n; k++) g.box(W.x0, tread(k) - 0.24, W.z1 - k * W.run - 0.03, W.x1, tread(k), W.z1 - (k - 1) * W.run, 'bnwe');
    g.box(W.x0, W.top - 0.24, W.z0 - 0.32, W.x1, W.top, W.z0, 'bnwe');
    for (const s of [-1, 1]) {
      const xi = s < 0 ? W.x0 : W.x1, low0 = W.foot - 0.9; // xi = inner face, the stone lies outside the clear width
      g.mat('ashlar', STONE); g.box(xi, low0, W.z0 + 0.38, xi + s * 0.34, W.top + 0.62, W.zw - 0.28, 'bns');
      g.mat('stone', LIME); g.block(xi + s * 0.19, W.top + 0.62, (W.z0 + 0.1 + W.zw) / 2, 0.46, 0.13, W.zw - W.z0 - 0.6, 0.03, true);
      for (const [za, zb] of [[W.z0 - 0.18, W.z0 + 0.38], [W.zw - 0.28, W.zw + 0.34]]) {
        g.box(xi, low0, za, xi + s * 0.56, W.top + 0.82, zb); g.block(xi + s * 0.28, W.top + 0.82, (za + zb) / 2, 0.7, 0.14, zb - za + 0.14, 0.04, true);
        statics.push(F.rect(Math.min(xi, xi + s * 0.56), za, Math.max(xi, xi + s * 0.56), zb, low0, W.top + 0.96, 'stone'));
      }
      statics.push(F.rect(Math.min(xi, xi + s * 0.36), W.z0 + 0.3, Math.max(xi, xi + s * 0.36), W.zw - 0.2, low0, W.top + 0.75, 'stone'));
    }

    const deck = (xa: number, xb: number, l: V2[]) => { const top: number[] = []; for (let x = xa; x <= xb + 0.01; x += (xb - xa) / 24) { if (x > W.x0 && x - (xb - xa) / 24 <= W.x0) top.push(W.x0, zEdge(W.x0, l), W.x0, W.z0, W.x1, W.z0, W.x1, zEdge(W.x1, l)); if (x < W.x0 || x > W.x1) top.push(x, zEdge(x, l)); } return F.surface([...top, xb, ZR, xa, ZR], (x) => Y(x) + LIFT, 8, 'slabs'); };
    const surfaces = [deck(23.9, 198, nw), deck(-284, -23.9, se),
      F.surface([W.x0, W.z0 - 0.05, W.x1, W.z0 - 0.05, W.x1, W.z1, W.x0, W.z1], (_x, z) => tread(Math.min(W.n, Math.max(1, Math.floor((W.z1 - z) / W.run + 1e-6) + 1))), 0.5, 'steps')];
    // ── trees, benches, lanterns
    const trees: any[] = [], benches: THREE.Matrix4[] = [], lampM: THREE.Matrix4[] = [], lampPts: V2[] = [];
    for (const s of strips) {
      const n = Math.max(1, Math.round((s.x1 - s.x0) / 7.4)), zc = (s.z0 + s.z1) / 2;
      for (let i = 0; i < n; i++) {
        const x = s.x0 + ((s.x1 - s.x0) * (i + 0.5)) / n + (rng() - 0.5) * 0.7, z = zc + (s.z1 - s.z0 > 5 ? (s.x0 > 0 ? 0 : 0) : 0) + (rng() - 0.5) * 0.3, p = F.toWorld(x, z);
        trees.push({ x: p.x, z: p.z, y: Y(x) + 0.1, species: 'plane', scale: 0.82 + rng() * 0.3, rot: rng() * 6.28, whitewash: false });
      }
    }
    const row = (x0: number, x1: number, step: number, z: number, ry: number) => { const n = Math.floor((x1 - x0) / step); for (let i = 0; i < n; i++) { let x = x0 + (i + 0.5) * ((x1 - x0) / n); if (z > W.z0 - 0.6 && x > W.x0 - 2.2 && x < W.x1 + 2.2) x = W.x0 - 3.2; /* beside the well, not across it */ benches.push(placement({ x, y: Y(x) + LIFT, z, ry })); const p = F.toWorld(x, z); void p;
      statics.push({ ...F.rect(x - 1.4, z - 0.36, x + 1.4, z + 0.36, Y(x), Y(x) + 0.5, 'bench'), ref: { heading: (F.heading + (ry ? 180 : 0)) % 360, seatY: Y(x) + LIFT + 0.47 } } as StaticShape); } };
    row(36, 188, 9.5, 5.95, 0); row(36, 188, 9.5, 11.85, Math.PI);
    row(-190, -40, 9.5, 7.2, 0); row(-272, -200, 9.5, 4.2, 0); row(-272, -40, 11, 15.8, 0);
    const lamps = (x0: number, x1: number, step: number, z: number) => { const n = Math.round((x1 - x0) / step); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; lampPts.push([x, z]); lampM.push(placement({ x, y: Y(x) + LIFT, z })); statics.push(F.circle(x, z, 0.28, Y(x), Y(x) + 4.5, 'lamp')); } };
    lamps(31, 192, 23, 5.75); lamps(42.5, 180.5, 23, 12.05); lamps(-280, -30, 25, 7.6); lamps(-267.5, -42.5, 25, -5.4);

    const object = new THREE.Group(), low = new THREE.Group();
    object.add(g.build(ctx, { frame: F, name: 'boulevard' }), balusters(ctx, F, bal, LIME, 'boulevard-balusters'));
    const bm = new Mason(); bench(bm); object.add(bm.buildInstanced(ctx, benches, { frame: F, name: 'boulevard-bench' }));
    const lm = new Mason(); const globes = castIronLamp(lm, { globes: 4, h: 4.3 }) as V3[]; object.add(lm.buildInstanced(ctx, lampM, { frame: F, name: 'boulevard-lamp' }));
    low.add(lo.build(ctx, { frame: F, name: 'boulevard-low', shadow: false }));
    const undo = registerLamps(ctx, 'landmark:boulevard', lampPts.map(([x, z]) => { const p = F.toWorld(x, z); return { x: p.x, y: Y(x) + globes[0][1], z: p.z, color: 0xffc282, range: 19, intensity: 1, kind: 'park' }; }));
    let dead = false;
    void ctx.when<any>('vegetation').then((v) => { if (!dead) v.addPlanting?.('landmark:boulevard', trees); });
    return { object, low, collision: { statics, surfaces }, dispose() { dead = true; undo(); try { ctx.use<any>('vegetation')?.removePlanting?.('landmark:boulevard'); } catch { /* */ } disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
