// Prop models for the seaside, authored once as templates (origin on the ground, +Z = toward the sea) and baked into chunks.
// Slots: tints[0] main paint, tints[1] second colour. Each entry: [near, far?] — far is a few triangles for the distance.
import { Geo, PAT, hex, mixc, shade, tmpl, type RGB } from './geo';
import { uvOf, rect } from './atlas';

const WOOD = hex('#C9A878'), WOODD = hex('#8F6F4B'), WHITEP = hex('#F1EDE2'), STEEL = hex('#9AA0A3'), CONC = hex('#BDB5A5'), RUST = hex('#8A5638'), BLUE = hex('#3E86BE'), RED = hex('#C23B2C');
const DARK = hex('#2A2D2E');
const wood = (g: Geo, c: RGB = WOOD, slot = 0) => g.brush(c, { pat: PAT.wood, slot });
const metal = (g: Geo, c: RGB = STEEL, slot = 0, gloss = 0.35) => g.brush(c, { pat: PAT.metal, gloss, slot });

/** upright picture (sign atlas), centred, facing +Z; two-sided unless back=false */
export function sign(g: Geo, key: string, x: number, y: number, z: number, w: number, h = w / rect(key).ar, o: { glow?: number; back?: boolean; yaw?: number } = {}) {
  g.brush([255, 255, 255], { glow: o.glow ?? 0, gloss: 0.15 });
  g.at(x, y, z, o.yaw ?? 0, () => {
    g.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], false, uvOf(key));
    if (o.back !== false) g.quad([w / 2, 0, -0.03], [-w / 2, 0, -0.03], [-w / 2, h, -0.03], [w / 2, h, -0.03], false, uvOf(key));
  });
}
export const S = (n: number, r0 = 0, f = (a: number) => a) => Array.from({ length: n }, (_, i) => f(r0 + i / n * Math.PI * 2));

export function chair(g: Geo, c: RGB) { // the immortal plastic monobloc
  g.brush(c, { gloss: 0.4 });
  g.box(0, 0.42, 0, 0.44, 0.035, 0.42);
  for (const [x, z] of [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]]) g.at(x, 0, z, 0, () => g.box(0, 0, 0, 0.045, 0.43, 0.045, { skip: 'tb' }), z > 0 ? 0.08 : -0.12);
  g.at(0, 0.45, -0.2, 0, () => { for (let i = -2; i <= 2; i++) g.box(i * 0.09, 0, 0, 0.05, 0.36, 0.02, { skip: 'b' }); g.box(0, 0.34, 0, 0.44, 0.07, 0.03); }, -0.18);
  for (const s of [-1, 1]) { g.box(s * 0.23, 0.62, 0.02, 0.05, 0.025, 0.4); g.box(s * 0.23, 0.42, 0.19, 0.04, 0.2, 0.04, { skip: 'tb' }); }
}
export function table(g: Geo, c: RGB, round = true, cloth = false) {
  g.brush(c, { gloss: 0.35 });
  if (round) g.cyl(0, 0.7, 0, 0.44, 0.03, 16); else g.box(0, 0.7, 0, 0.8, 0.03, 0.8);
  for (const a of [0.78, 2.36, 3.93, 5.5]) g.bar(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32, Math.cos(a) * 0.2, 0.7, Math.sin(a) * 0.2, 0.022, 5);
  if (cloth) { g.brush(hex('#F3EEE2'), { flut: 0.2 }); g.box(0, 0.735, 0, 0.62, 0.006, 0.62, { yaw: 0.78 }); }
}
export function lantern(g: Geo, h = 4, c: RGB = hex('#22302B'), glowC: RGB = hex('#FFD9A0')) {
  g.brush(c, { gloss: 0.3 }); g.lathe(0, 0, 0, [0.2, 0, 0.2, 0.12, 0.12, 0.2, 0.09, 0.55, 0.055, 0.7, 0.04, h - 0.5], 8);
  g.lathe(0, h - 0.5, 0, [0.04, 0, 0.13, 0.05, 0.13, 0.08], 8);
  g.brush(glowC, { glow: 1, gloss: 0.4 }); g.sphere(0, h - 0.2, 0, 0.2, 12, 8);
  g.brush(c, { gloss: 0.3 }); g.lathe(0, h - 0.03, 0, [0.12, 0, 0, 0.1], 8);
}
/** Trachycarpus-ish palm in a tub: the Arcadia signature. */
export function palm(g: Geo, h = 3.2, tub = true, seed = 1, q: 0 | 1 | 2 = 0) { // q: 0 near, 1 beyond 30 m, 2 far
  let y0 = 0; const seg = [14, 8, 6][q], blades = [11, 5, 2][q], leaves = [24, 24, 15][q];
  if (tub) { g.brush(hex('#D9D2C2'), { pat: PAT.plaster }); g.lathe(0, 0, 0, q ? [0.4, 0, 0.52, 0.7, 0.46, 0.66, 0, 0.62] : [0.42, 0, 0.42, 0.06, 0.38, 0.08, 0.5, 0.62, 0.55, 0.64, 0.55, 0.72, 0.46, 0.72, 0.46, 0.62, 0, 0.62], seg, { ao: 0.25 }); y0 = 0.6; }
  g.brush(hex('#7A6248'), { pat: PAT.thatch });
  const p: number[] = []; const n = [9, 3, 1][q]; for (let i = 0; i <= n; i++) { const t = i / n; p.push((q ? 0.128 : 0.11 + 0.035 * (i % 2)) + 0.03 * t, y0 + t * h); }
  g.lathe(0, 0, 0, p, q ? 5 : 8);
  const top = y0 + h; let s = seed * 7919; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // fan leaves: a thin stalk and a pleated hand of pointed blades, the oldest ones hanging dry
  for (let i = 0; i < leaves; i++) {
    const a = i * 2.39996 + seed, el = 1.3 - (i / leaves) * 2.0, L = 0.55 + r() * 0.2, c = i / leaves > 0.84 ? hex('#A38C58') : mixc(hex('#4F6F3A'), hex('#8CA356'), r() * 0.8);
    g.at(0, top, 0, a, () => {
      const X = Math.cos(el), Yy = Math.sin(el), bx = X * L, by = Yy * L - 0.05; if (q < 2) { g.brush(mixc(c, hex('#8a7a4a'), 0.4), { flut: 0.3 }); g.quad([0, 0, 0.012], [0, 0, -0.012], [bx, by, -0.01], [bx, by, 0.01], true); }
      for (let k = 0; k < blades; k++) { const j = blades === 11 ? k - 5 : (k + 0.5) / blades * 11 - 5.5, w = 0.055 * 11 / blades * (q ? 0.85 : 1), f = j * 0.27, R = (0.78 - 0.05 * Math.abs(j)) * (0.92 + r() * 0.16), dx = Math.cos(f), dz = Math.sin(f), drop = 0.16 + 0.05 * Math.abs(j);
        const pt = (d: number, o: number, y: number) => [bx + X * dx * d - X * dz * o, by + Yy * dx * d + y, dz * d + dx * o]; g.brush(k % 2 ? c : mixc(c, [255, 255, 255], 0.08), { flut: 0.6, gloss: 0.25 });
        g.quad(pt(0.02, 0, 0), pt(R * 0.55, -w, 0.03), pt(R, 0, -drop), pt(R * 0.55, w, -0.01), true); }
    });
  }
}

export interface Prop { near: Geo; far?: Geo; /** within 13 m */ hero?: Geo; /** beyond 150 m */ dot?: Geo; /** shadow caster */ shade?: Geo; /** collision: circle radius or [w,d] box */ solid?: number | [number, number]; h?: number }
type Lib = Record<string, Prop>;
let lib: Lib | null = null;

const TOPCHAN: RGB[] = ['#7FA9BF', '#C4AE8A', '#E4DDCB', '#8DAF9A', '#CDB68C', '#A98A6C'].map(hex);
export const PAL = {
  topchan: TOPCHAN,
  stripe: ['#5582A6', '#B5584B', '#5B9A94', '#D9BE74', '#CF8C62', '#8490B4', '#74997A', '#B47C8E'].map(hex),
  canvas: ['#BE5A4C', '#6496B4', '#DDBD78', '#76A796', '#D9926F', '#EFE9DA', '#A39AB4', '#D3A0A6'].map(hex),
  cabin: ['#5E9CC6', '#73A9CB', '#5189B2', '#88B9CC', '#7FA9C6'].map(hex),
  towel: ['#C4635A', '#E3C67C', '#6A9FBF', '#EFE9DB', '#DDA1AC', '#7FAE9B', '#9E93B4', '#DFA573', '#56758F'].map(hex),
};

/** raised backs of all beds: hinge (m behind the middle, local z) and angle from the horizontal (rad) */
export const BACK = { z: -0.39, a: 0.58 };

export function library(): Lib {
  if (lib) return lib;
  const L: Lib = {}; const P = (k: string, near: (g: Geo) => void, o: { far?: (g: Geo) => void; hero?: (g: Geo) => void; dot?: (g: Geo) => void; shade?: (g: Geo) => void; solid?: Prop['solid']; h?: number; ao?: number } = {}) => {
    // built on first use: a landmark that needs three of them must not pay for sixty
    const mk = (): Prop => { const n = tmpl(near); if (o.ao !== 0) n.ao(0, 0.35, o.ao ?? 0.35); return { near: n, far: o.far && tmpl(o.far), hero: o.hero && tmpl(o.hero), dot: o.dot && tmpl(o.dot), shade: o.shade && tmpl(o.shade), solid: o.solid, h: o.h }; };
    Object.defineProperty(L, k, { enumerable: true, configurable: true, get() { const value = mk(); Object.defineProperty(L, k, { enumerable: true, configurable: true, value }); return value; } });
  };

  // ── sun beds. Raised backs all hinge at z = BACK.z and rise BACK.a: people lie to these numbers (docs/contracts/beach.md)
  const topchan = (g: Geo, raised: boolean) => {
    wood(g, [255, 255, 255], 1);
    const L2 = 0.95, slats = raised ? 9 : 13;
    for (const s of [-1, 1]) g.box(s * 0.3, 0.27, raised ? 0.3 : 0, 0.05, 0.08, raised ? 1.3 : 1.9);
    for (let i = 0; i < slats; i++) g.box(((i * 7) % 5 - 2) * 0.004, 0.35, L2 - 0.07 - i * 0.145, 0.74, 0.028, 0.115);
    for (const z of [0.75, raised ? -0.25 : -0.75]) { for (const s of [-1, 1]) g.box(s * 0.3, 0, z, 0.06, 0.28, 0.06, { skip: 'tb' }); g.box(0, 0.12, z, 0.56, 0.05, 0.035); }
    if (raised) g.at(0, 0.36, BACK.z, 0, () => { for (let i = 0; i < 4; i++) g.box(0, 0.0, -0.08 - i * 0.145, 0.74, 0.028, 0.115); for (const s of [-1, 1]) g.box(s * 0.3, -0.05, -0.3, 0.04, 0.05, 0.6); }, BACK.a);
  };
  const topFar = (up: boolean) => (g: Geo) => { // fewer, wider planks with real gaps: the pattern survives the switch
    const pl = (z0: number, z1: number, y: number, n: number) => { const w = (z1 - z0) / n; for (let i = 0; i < n; i++) { const k = 236 + (i * 5 % 3) * 9, c = z0 + (i + 0.5) * w; g.brush([k, k, k], { slot: 1, pat: PAT.wood }); g.quad([-0.37, y, c + w * 0.39], [0.37, y, c + w * 0.39], [0.37, y, c - w * 0.39], [-0.37, y, c - w * 0.39]); } };
    pl(up ? BACK.z : -0.95, 0.95, 0.38, up ? 6 : 9); if (up) g.at(0, 0.38, BACK.z, 0, () => { pl(-0.6, 0, 0, 3); g.brush([150, 150, 150], { slot: 1 }); g.quad([0.37, -0.02, 0], [-0.37, -0.02, 0], [-0.37, -0.02, -0.6], [0.37, -0.02, -0.6], true); }, BACK.a);
    g.brush([200, 200, 200], { slot: 1 }); for (const z of [0.75, up ? -0.25 : -0.75]) g.box(0, 0, z, 0.62, 0.3, 0.05, { skip: 'tb' }); g.box(0, 0.29, up ? 0.28 : 0, 0.7, 0.08, up ? 1.34 : 1.9, { skip: 'tb' }); };
  const bedDot = (y: number, slot: number) => (g: Geo) => { g.brush([240, 240, 240], { slot }); g.box(0, y - 0.05, 0, 0.72, 0.06, 1.88, { skip: 'b' }); };
  const bedShade = (up: boolean) => (g: Geo) => { g.box(0, 0.22, up ? 0.28 : 0, 0.7, 0.08, up ? 1.3 : 1.86); if (up) g.at(0, 0.26, BACK.z, 0, () => g.box(0, 0, -0.33, 0.68, 0.03, 0.64), BACK.a); for (const z of [0.75, up ? -0.25 : -0.75]) g.box(0, 0, z, 0.66, 0.29, 0.05, { skip: 'tb' }); };
  P('topchan', (g) => topchan(g, false), { far: topFar(false), dot: bedDot(0.38, 1), shade: bedShade(false), solid: [0.7, 1.85], h: 0.4 });
  P('topchanR', (g) => topchan(g, true), { far: topFar(true), dot: bedDot(0.4, 1), shade: bedShade(true), solid: [0.7, 1.85], h: 0.45 });
  const lounger = (g: Geo, mattress: boolean, up: boolean) => {
    g.brush([246, 244, 238], { gloss: 0.4 });
    for (const s of [-1, 1]) g.box(s * 0.31, 0.27, up ? 0.27 : -0.07, 0.05, 0.06, up ? 1.36 : 2.04);
    for (const z of up ? [0.85, 0.35, -0.35] : [0.85, 0, -0.95]) for (const s of [-1, 1]) g.at(s * 0.31, 0, z, 0, () => g.box(0, 0, 0, 0.05, 0.3, 0.05, { skip: 'tb' }), z > 0.5 ? 0.12 : -0.08);
    const bed = (z0: number, z1: number, y: number) => {
      if (!mattress) { for (let z = z0 + 0.05; z < z1; z += 0.12) g.box(0, y, z, 0.6, 0.02, 0.085); return; }
      const n = 8, w = 0.62 / n; for (let i = 0; i < n; i++) { g.brush([255, 255, 255], { slot: i % 2 ? 1 : 2 }); g.box(-0.31 + w * (i + 0.5), y + 0.01, (z0 + z1) / 2, w, 0.065, z1 - z0, { skip: 'b' }); }
      g.brush([246, 244, 238], { gloss: 0.4 });
    };
    bed(up ? BACK.z : -1.09, 0.95, 0.31);
    if (up) g.at(0, 0.31, BACK.z, 0, () => { bed(-0.72, 0, 0); g.box(0, -0.03, -0.36, 0.64, 0.03, 0.72); }, BACK.a);
  };
  const longFar = (slot: number, y: number, up: boolean) => (g: Geo) => { // still a bed on legs at 40 m: frame, cushion, back
    g.brush([255, 255, 255], { slot }); const z0 = up ? BACK.z : -1.09; g.box(0, y - 0.03, (z0 + 0.95) / 2, 0.62, 0.06, 0.95 - z0, { skip: 'b' }); if (up) g.at(0, y, BACK.z, 0, () => g.box(0, -0.03, -0.36, 0.62, 0.06, 0.72), BACK.a);
    g.brush([222, 220, 214]); for (const z of [0.8, up ? -0.3 : -0.9]) g.box(0, 0, z, 0.6, y - 0.03, 0.045, { skip: 'tb' }); };
  P('lounger', (g) => lounger(g, true, true), { far: longFar(1, 0.33, true), shade: bedShade(true), solid: [0.7, 1.7], h: 0.45 });
  P('loungerF', (g) => lounger(g, true, false), { far: longFar(1, 0.33, false), shade: bedShade(false), solid: [0.7, 2], h: 0.45 });
  P('loungerP', (g) => lounger(g, false, false), { far: longFar(0, 0.33, false), shade: bedShade(false), solid: [0.7, 2], h: 0.45 });

  // ── parasols
  const pole = (g: Geo, h: number, r = 0.025) => { metal(g, WHITEP); g.cyl(0, 0, 0, r, h, 6); g.brush(CONC, { pat: PAT.stone }); g.cyl(0, -0.02, 0, 0.24, 0.1, 10); };
  const GORES = 10, PR = 1.28, PTOP = 2.42;
  /** sun-bleached canopy: cloth hangs between ten ribs, scalloped valance. rad × acr = quads per gore, sc = points per valance scallop */
  const canopy = (g: Geo, rad: number, acr: number, sc: number) => {
    const rib = (u: number) => PTOP - 0.05 - 0.40 * Math.pow(u, 1.35), step = Math.PI * 2 / GORES;
    const at = (i: number, t: number, u: number) => { const s = 4 * t * (1 - t), a = (i + t) * step, r = PR * u * (1 - 0.055 * s * u) * (acr > 1 ? 1 : 1), chord = 1 - 0.04 * s; return [Math.cos(a) * r * chord, rib(u) - 0.055 * s * Math.pow(u, 1.2) * (acr > 1 ? 1 : 0), Math.sin(a) * r * chord]; };
    for (let i = 0; i < GORES; i++) {
      const slot = i % 2 ? 1 : 2;
      for (const side of [1, -1]) { // upper side bleached by the summer, lower side keeps its colour but the light comes through
        const base = g.n;
        for (let j = 0; j <= rad; j++) for (let q = 0; q <= acr; q++) {
          const u = 0.05 + 0.95 * j / rad, t = q / acr, p = at(i, t, u), e = 0.02, pu = at(i, t, Math.min(1, u + e)), mu = at(i, t, Math.max(0.03, u - e)), pt = at(i, Math.min(1, t + e), u), mt = at(i, Math.max(0, t - e), u);
          const A = [pu[0] - mu[0], pu[1] - mu[1], pu[2] - mu[2]], B = [pt[0] - mt[0], pt[1] - mt[1], pt[2] - mt[2]]; let n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; if (n[1] * side < 0) n = [-n[0], -n[1], -n[2]];
          g.brush([255, 255, 255], { slot, flut: 0.07 + 0.2 * u * u * (0.4 + 0.6 * 4 * t * (1 - t)), pat: PAT.fabric });
          const seam = q === 0 || q === acr ? 0.9 : 1; g.v(p[0], p[1] - (side < 0 ? 0.004 : 0), p[2], n[0], n[1], n[2], seam * (side > 0 ? 1 : 0.97));
        }
        for (let j = 0; j < rad; j++) for (let q = 0; q < acr; q++) { const a = base + j * (acr + 1) + q, b = a + 1, c = a + acr + 1, d = c + 1; if (side > 0) { g.tri(a, b, c); g.tri(b, d, c); } else { g.tri(a, c, b); g.tri(b, c, d); } }
        // valance: two scallops a gore, a light hem along the edge
        const m = acr * sc, vb = g.n; for (let q = 0; q <= m; q++) { const t = q / m, q0 = Math.floor(q / sc), fr = q / sc - q0, pA = at(i, q0 / acr, 1), pB = at(i, Math.min(1, (q0 + 1) / acr), 1), p = pA.map((v, n) => v + (pB[n] - v) * fr), fT = (x: number) => 0.07 + 0.2 * (0.4 + 0.6 * 4 * x * (1 - x)), a = (i + t) * step, drop = sc > 1 ? 0.1 + 0.075 * Math.abs(Math.sin(t * Math.PI * 2)) : 0.15, fl = fT(q0 / acr) + (fT(Math.min(1, (q0 + 1) / acr)) - fT(q0 / acr)) * fr, nx = Math.cos(a) * side, nz = Math.sin(a) * side, lean = 0.015;
          for (const [f, k, w] of [[0, 1, fl], [0.86, 1, 0.55], [1, 1.12, 0.6]]) { g.brush([Math.min(255, 238 * k), Math.min(255, 238 * k), Math.min(255, 238 * k)], { slot: f === 1 ? 2 : slot, flut: w, pat: PAT.fabric }); g.v(p[0] + Math.cos(a) * (lean * f - (f === 0 ? 0.004 : 0)), p[1] - drop * f + (f === 0 ? 0.007 : 0), p[2] + Math.sin(a) * (lean * f - (f === 0 ? 0.004 : 0)), nx, 0.12, nz); } }
        for (let q = 0; q < m; q++) for (let r = 0; r < 2; r++) { const a = vb + q * 3 + r, b = a + 3; if (side > 0) { g.tri(a, b, a + 1); g.tri(b, b + 1, a + 1); } else { g.tri(a, a + 1, b); g.tri(b, a + 1, b + 1); } }
      }
    }
  };
  const ribs = (g: Geo, seg: number, r: number) => { metal(g, hex('#D9D6CC'), 0, 0.45); for (let i = 0; i < GORES; i++) { const a = i / GORES * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), y = (u: number) => PTOP - 0.05 - 0.40 * Math.pow(u, 1.35) - 0.014; const l: number[][] = []; for (let k = 0; k <= seg; k++) { const u = 0.03 + 0.965 * k / seg; l.push([c * PR * u, y(u), s * PR * u]); } g.tube(l, r, r > 0.005 ? 4 : 3); g.bar(c * 0.04, 1.93, s * 0.04, c * PR * 0.56, y(0.56) - 0.004, s * PR * 0.56, r, 4); } };
  P('parasol', (g) => { pole(g, PTOP - 0.03); canopy(g, 2, 2, 1); metal(g, WHITEP); for (let i = 0; i < GORES; i++) { const a = i / GORES * Math.PI * 2; g.bar(0, 1.93, 0, Math.cos(a) * PR * 0.56, 2.17, Math.sin(a) * PR * 0.56, 0.007, 3); } g.brush(WHITEP); g.sphere(0, PTOP, 0, 0.035, 6, 4); }, {
    hero: (g) => {
      metal(g, WHITEP, 0, 0.5); g.cyl(0, 0, 0, 0.024, 1.5, 12); g.cyl(0, 1.36, 0, 0.019, PTOP - 1.38, 12); // lower tube, upper tube
      g.brush(hex('#E9E6DC'), { gloss: 0.4 }); g.lathe(0, 1.4, 0, [0.024, 0, 0.034, 0.01, 0.034, 0.075, 0.026, 0.09], 12); g.at(0, 1.445, 0, 0.6, () => { g.bar(0.03, 0, 0, 0.075, 0, 0, 0.008, 6); g.sphere(0.082, 0, 0, 0.018, 8, 6); }); // height screw
      g.brush(hex('#D8D4C8'), { gloss: 0.4 }); g.lathe(0, 1.72, 0, [0.02, 0, 0.032, 0.012, 0.032, 0.05, 0.022, 0.065], 12); g.at(0, 1.755, 0, 0.6, () => { g.box(0, -0.028, 0, 0.09, 0.056, 0.022); g.brush(hex('#8b8f90'), { gloss: 0.6 }); g.at(0, 0, 0, 0, () => g.cyl(0, -0.02, 0, 0.014, 0.04, 8), Math.PI / 2); }); // tilt joint
      g.brush(hex('#E9E6DC'), { gloss: 0.35 }); g.lathe(0, 1.88, 0, [0.022, 0, 0.044, 0.015, 0.044, 0.05, 0.024, 0.075], 12); // runner
      g.lathe(0, PTOP - 0.09, 0, [0.022, 0, 0.05, 0.012, 0.05, 0.035, 0.02, 0.05], 12); g.brush(hex('#E9E6DC'), { gloss: 0.5 }); g.lathe(0, PTOP - 0.055, 0, [0.075, 0, 0.06, 0.02, 0.018, 0.03, 0.026, 0.055, 0.02, 0.085, 0, 0.1], 10);
      g.brush(CONC, { pat: PAT.stone }); g.lathe(0, -0.03, 0, [0.27, 0, 0.27, 0.07, 0.24, 0.1, 0.05, 0.11, 0.045, 0.2, 0.024, 0.2], 18);
      canopy(g, 5, 6, 2); ribs(g, 5, 0.0065);
    },
    far: (g) => { g.brush([255, 255, 255], { slot: 1 }); g.lathe(0, 0, 0, [PR, 1.84, PR, 1.97, PR * 0.5, 2.22, 0, PTOP], GORES); for (let i = 0; i < g.n; i++) g.slot[i] = 1; const st = Math.PI * 2 / GORES; g.brush([255, 255, 255], { slot: 2 }); for (let i = 0; i < GORES; i += 2) { const a = i * st, b = a + st, p = (q: number, r: number, y: number) => [Math.cos(q) * r, y, Math.sin(q) * r]; g.quad(p(b, PR * 1.005, 1.84), p(a, PR * 1.005, 1.84), p(a, PR * 1.005, 1.975), p(b, PR * 1.005, 1.975)); g.quad(p(b, PR * 1.005, 1.98), p(a, PR * 1.005, 1.98), p(a, 0.03, PTOP + 0.01), p(b, 0.03, PTOP + 0.01)); } g.brush([150, 145, 138], { slot: 1 }); g.lathe(0, 0, 0, [0, PTOP - 0.03, PR * 0.99, 1.9], GORES); g.brush(WHITEP); g.cyl(0, 0, 0, 0.03, 2, 3, 0.03, { cap: false }); },
    dot: (g) => { g.brush([255, 255, 255], { slot: 1 }); g.lathe(0, 0, 0, [PR, 1.84, 0, PTOP], 5); g.brush([130, 122, 112]); g.lathe(0, 0, 0, [0, 2.0, PR, 1.85], 4); },
    shade: (g) => { g.lathe(0, 0, 0, [PR * 0.93, 1.84, PR * 0.93, 1.88, PR * 0.5, 2.12, 0, 2.31], GORES); g.lathe(0, 0, 0, [0, 1.87, PR * 0.93, 1.84], GORES); g.cyl(0, 0, 0, 0.026, 2, 5, 0.026, { cap: false }); }, solid: 0.12, h: 2.2, ao: 0 });
  P('parasolShut', (g) => { pole(g, 2.5); g.brush([255, 255, 255], { slot: 1, flut: 0.12 }); g.lathe(0, 0, 0, [0.05, 1.0, 0.13, 1.15, 0.11, 1.9, 0.03, 2.45], 8); g.brush(WHITEP); g.lathe(0, 0, 0, [0.125, 1.5, 0.13, 1.56], 8); }, { far: (g) => { g.brush([255, 255, 255], { slot: 1 }); g.cyl(0, 1, 0, 0.13, 1.4, 4, 0.03); }, solid: 0.12, h: 2.2, ao: 0 });
  P('straw', (g) => {
    wood(g, hex('#A5865C')); g.cyl(0, 0, 0, 0.045, 2.5, 7);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.bar(0, 2.35, 0, Math.cos(a) * 1.35, 1.92, Math.sin(a) * 1.35, 0.018, 4); }
    const layer = (r: number, y: number, r1: number, y1: number, c: string) => { g.brush(hex(c), { pat: PAT.thatch, flut: 0.1 }); g.lathe(0, 0, 0, [r, y, r1, y1], 22, { wob: (a, yy) => (yy === y ? 1 + 0.05 * Math.sin(a * 11) + 0.03 * Math.sin(a * 23) : 1) }); };
    layer(1.5, 1.8, 0.8, 2.2, '#C7A364'); layer(1.02, 2.06, 0.42, 2.42, '#D4B273'); layer(0.56, 2.34, 0.04, 2.72, '#DFC088');
    g.brush(hex('#7A5F38'), { pat: PAT.thatch }); g.lathe(0, 0, 0, [0.1, 2.0, 1.44, 1.8], 16);
  }, { far: (g) => { g.brush(hex('#CBA96B')); g.lathe(0, 0, 0, [1.5, 1.8, 0, 2.7], 9); g.brush(hex('#7A5F38')); g.lathe(0, 0, 0, [0, 1.95, 1.48, 1.8], 9); g.cyl(0, 0, 0, 0.05, 2, 3, 0.05, { cap: false }); }, solid: 0.14, h: 2.2, ao: 0 });

  // ── the blue spiral changing cabin
  P('cabin', (g) => {
    const pts: number[][] = []; // plan: a snail — walk in along the overlap
    for (let i = 0; i <= 26; i++) { const t = i / 26, a = -0.5 + t * Math.PI * 2.55, r = 0.98 - 0.42 * Math.max(0, t - 0.55) / 0.45; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const sheet = (y0: number, y1: number, slot: number, c: RGB) => {
      metal(g, c, slot, 0.3);
      for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        const base = g.n; for (const s of [1, -1]) { g.v(ax, y0, az, s * ax / la, 0, s * az / la, s > 0 ? 1 : 0.8); g.v(bx, y0, bz, s * bx / lb, 0, s * bz / lb, s > 0 ? 1 : 0.8); g.v(bx, y1, bz, s * bx / lb, 0, s * bz / lb, s > 0 ? 1 : 0.8); g.v(ax, y1, az, s * ax / la, 0, s * az / la, s > 0 ? 1 : 0.8); }
        g.tri(base, base + 2, base + 1); g.tri(base, base + 3, base + 2); g.tri(base + 4, base + 5, base + 6); g.tri(base + 4, base + 6, base + 7); }
    };
    sheet(0.32, 0.74, 0, WHITEP); sheet(0.74, 1.95, 1, [255, 255, 255]);
    metal(g, [225, 225, 225], 1); for (const y of [0.32, 1.95]) g.tube(pts.map((p) => [p[0], y, p[1]]), 0.024, 5);
    g.brush(RUST, { pat: PAT.rust }); g.tube(pts.map((p) => [p[0], 0.31, p[1]]), 0.02, 4);
    for (const i of [0, 5, 10, 15, 20, 26]) { metal(g, [215, 215, 215], 1); g.cyl(pts[i][0], 0, pts[i][1], 0.026, 2.02, 6); }
    wood(g, WOODD); g.box(-0.05, 0.95, 0.3, 0.5, 0.035, 0.24);
  }, { far: (g) => { g.brush([255, 255, 255], { slot: 1 }); g.lathe(0, 0, 0, [0.95, 0.35, 0.95, 1.95], 9); g.lathe(0, 0, 0, [0.9, 1.93, 0, 1.9], 9); }, solid: 1.0, h: 2 });
  P('cabinBox', (g) => { // cross-shaped four-way cabin of sheet metal
    for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * Math.PI / 2, () => { metal(g, [255, 255, 255], 1); g.box(0.62, 0.3, 0, 1.24, 1.6, 0.03); g.box(1.24, 0.3, 0.32, 0.03, 1.6, 0.66); metal(g, WHITEP); g.cyl(1.24, 0, 0, 0.03, 2, 6); g.cyl(1.24, 0, 0.65, 0.03, 2, 6); });
    g.brush(WHITEP); g.cyl(0, 0, 0, 0.04, 2.1, 6);
  }, { far: (g) => { g.brush([255, 255, 255], { slot: 1 }); g.box(0, 0.3, 0, 2.48, 1.6, 0.05); g.box(0, 0.3, 0, 0.05, 1.6, 2.48); }, solid: 1.25, h: 2 });

  // ── rescue
  P('tower', (g) => {
    const H = 2.7;
    for (const [x, z] of [[-0.95, 0.95], [0.95, 0.95], [-0.95, -0.95], [0.95, -0.95]]) { wood(g, WHITEP); g.bar(x * 1.25, 0, z * 1.25, x, H, z, 0.065, 6); g.brush(RED, { pat: PAT.wood }); g.bar(x * 1.01, H - 0.3, z * 1.01, x, H, z, 0.07, 6); }
    wood(g, WHITEP); for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * Math.PI / 2, () => { g.bar(-1.1, 0.7, 1.1, 1.0, 2.4, 1.0, 0.035, 4); });
    wood(g); for (let i = 0; i < 12; i++) g.box(-1.08 + i * 0.196, H, 0, 0.17, 0.05, 2.3);
    for (const [x, z] of [[-1.05, 1.05], [1.05, 1.05], [-1.05, -1.05], [1.05, -1.05]]) { wood(g, WHITEP); g.box(x, H, z, 0.08, 2.15, 0.08); }
    for (const [y, c] of [[H + 0.5, WHITEP], [H + 0.95, RED]] as const) { wood(g, c); g.box(0, y, 1.05, 2.1, 0.1, 0.04); g.box(-1.05, y, 0, 0.04, 0.1, 2.1); g.box(1.05, y, 0, 0.04, 0.1, 2.1); }
    g.brush(RED, { pat: PAT.wood }); // hipped roof
    const R = 1.5, y = H + 2.15, t = y + 0.7; for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * Math.PI / 2, () => { g.brush(k % 2 ? RED : WHITEP, { pat: PAT.wood }); g.quad([-R, y, R], [R, y, R], [0.02, t, 0.02], [-0.02, t, 0.02], false); g.brush([170, 160, 150]); g.quad([R, y - 0.02, R], [-R, y - 0.02, R], [-0.02, y + 0.1, 0], [0.02, y + 0.1, 0]); });
    wood(g, WOODD); for (const s of [-1, 1]) g.bar(s * 0.28, 0, -2.0, s * 0.28, H + 0.1, -1.12, 0.035, 5); for (let i = 1; i < 9; i++) g.bar(-0.28, H * i / 9, -2.0 + 0.88 * i / 9, 0.28, H * i / 9, -2.0 + 0.88 * i / 9, 0.025, 5);
    g.at(0, H + 0.05, 0.3, 0, () => chair(g, WHITEP));
    g.brush(hex('#E8572F'), { gloss: 0.3 }); const ring = (yy: number, z: number) => { const q: number[][] = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; q.push([Math.cos(a) * 0.3, yy + Math.sin(a) * 0.3, z]); } g.tube(q, 0.06, 6, true); }; ring(H + 0.72, 1.14);
    sign(g, 'menu:resc', 0, H - 0.52, 1.06, 1.8);
    metal(g, WHITEP); g.cyl(1.05, y, -1.05, 0.025, 1.9, 5); g.brush(hex('#E2B93B'), { flut: 1 }); g.quad([1.07, y + 1.15, -1.05], [1.95, y + 1.15, -1.05], [1.95, y + 1.55, -1.05], [1.07, y + 1.55, -1.05], true); g.brush(RED, { flut: 1 }); g.quad([1.07, y + 1.5, -1.05], [1.95, y + 1.5, -1.05], [1.95, y + 1.85, -1.05], [1.07, y + 1.85, -1.05], true);
  }, { far: (g) => { g.brush(WHITEP); for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) g.bar(x * 1.2, 0, z * 1.2, x, 4.8, z, 0.06, 3); g.box(0, 2.7, 0, 2.2, 0.9, 2.2); g.brush(RED); g.lathe(0, 0, 0, [1.9, 4.8, 0, 5.6], 4); }, solid: 1.5, h: 2.6 });
  const hull = (g: Geo, c: RGB, c2: RGB, L2 = 1.9, W = 0.68, H = 0.52) => {
    const n = 12, st = (i: number) => { const t = i / n * 2 - 1; const w = W * Math.pow(1 - Math.pow(Math.abs(t < 0 ? t * 0.9 : t), 2.6), 0.6) * (t < -0.99 ? 0.75 : 1); return { z: t * L2, w: Math.max(0.03, w), y: H + 0.16 * t * t * (t > 0 ? 1.6 : 0.6), k: 0.06 + 0.14 * Math.pow(Math.max(0, t), 3) }; };
    for (let i = 0; i < n; i++) { const a = st(i), b = st(i + 1); for (const s of [-1, 1]) {
      const pa = [[0, a.k, a.z], [s * a.w * 0.7, a.k + 0.08, a.z], [s * a.w, a.y, a.z]], pb = [[0, b.k, b.z], [s * b.w * 0.7, b.k + 0.08, b.z], [s * b.w, b.y, b.z]];
      for (let j = 0; j < 2; j++) { g.brush(j ? c : c2, { pat: PAT.wood, gloss: 0.25 }); if (s > 0) g.quad(pa[j], pa[j + 1], pb[j + 1], pb[j]); else g.quad(pb[j], pb[j + 1], pa[j + 1], pa[j]);
        g.brush(shade(WOOD, 0.8), { pat: PAT.wood }); if (s > 0) g.quad(pb[j], pb[j + 1], pa[j + 1], pa[j]); else g.quad(pa[j], pa[j + 1], pb[j + 1], pb[j]); }
      wood(g, WOODD); g.bar(s * a.w, a.y, a.z, s * b.w, b.y, b.z, 0.028, 4); } }
    wood(g); for (const z of [-0.9, 0, 0.85]) g.box(0, H - 0.12, z * L2 / 1.9, W * 1.7, 0.035, 0.24);
  };
  P('boat', (g) => { hull(g, WHITEP, hex('#E8572F')); wood(g); for (const s of [-1, 1]) { g.bar(s * 0.35, 0.6, -1.3, s * 0.42, 0.55, 1.2, 0.022, 5); g.box(s * 0.43, 0.54, 1.35, 0.15, 0.025, 0.5); } g.brush(hex('#E8572F')); const q: number[][] = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; q.push([Math.cos(a) * 0.28, 0.5, -1.35 + Math.sin(a) * 0.28]); } g.tube(q, 0.055, 6, true); }, { far: (g) => { g.brush(WHITEP); g.box(0, 0.05, 0, 1.2, 0.5, 3.4); }, solid: [1.3, 3.7], h: 0.8 });
  P('boatOld', (g) => g.at(0, 0, 0, 0, () => hull(g, [255, 255, 255], hex('#5F7F6A'), 1.8, 0.7, 0.5)), { solid: [1.3, 3.5], h: 0.8 });
  const kayak = (g: Geo, z = 0, x = 0) => g.at(x, 0.02, z, 0, () => { g.brush([255, 255, 255], { slot: 1, gloss: 0.5 }); const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12 * 2 - 1; pts.push([0, 0.17 + t * t * 0.12, t * 1.7]); } g.tube(pts, (t) => 0.02 + 0.27 * Math.pow(Math.sin(Math.PI * Math.min(0.985, Math.max(0.015, t))), 0.65), 10); g.brush(DARK); g.lathe(0, 0.36, 0, [0.24, 0, 0.27, 0.05, 0.2, 0.07, 0, 0.0], 12); });
  P('kayak', (g) => kayak(g), { far: (g) => { g.brush([255, 255, 255], { slot: 1 }); g.box(0, 0, 0, 0.5, 0.35, 3.2); }, solid: [0.55, 3.3], h: 0.4 });
  P('pedal', (g) => { // catamaran with a slide
    for (const s of [-1, 1]) { g.brush([255, 255, 255], { slot: 1, gloss: 0.45 }); const p = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 - 1; p.push([s * 0.62, 0.28 + 0.16 * Math.pow(Math.max(0, t), 3), t * 1.45]); } g.tube(p, (t) => 0.27 * Math.pow(Math.sin(Math.PI * Math.min(0.97, Math.max(0.05, t))), 0.4), 10); }
    g.brush(WHITEP, { gloss: 0.4 }); g.box(0, 0.5, -0.1, 1.3, 0.08, 2.1);
    for (const x of [-0.36, 0.36]) for (const z of [0.2, -0.65]) { g.brush([255, 255, 255], { slot: 2, gloss: 0.4 }); g.box(x, 0.58, z, 0.5, 0.18, 0.44); g.at(x, 0.74, z - 0.2, 0, () => g.box(0, 0, 0, 0.5, 0.42, 0.07), -0.22); }
    metal(g); g.bar(-0.55, 0.58, 0.85, 0.55, 0.58, 0.85, 0.03, 6); g.bar(0, 0.58, 0.6, 0, 1.0, 0.62, 0.02); g.brush(DARK); g.sphere(0, 1.02, 0.62, 0.045, 8, 5);
    g.brush([255, 255, 255], { slot: 2, gloss: 0.5 }); // slide off the back
    const pr = [[1.55, -0.55], [1.5, -0.95], [1.1, -1.4], [0.72, -1.9], [0.62, -2.25]]; for (let i = 0; i < 4; i++) g.quad([-0.24, pr[i + 1][0], pr[i + 1][1]], [0.24, pr[i + 1][0], pr[i + 1][1]], [0.24, pr[i][0], pr[i][1]], [-0.24, pr[i][0], pr[i][1]], true); for (const s of [-1, 1]) g.tube(pr.map((q) => [s * 0.25, q[0] + 0.06, q[1]]), 0.045, 5);
    metal(g, WHITEP); for (const s of [-1, 1]) { g.bar(s * 0.22, 0.55, -0.35, s * 0.22, 1.95, -0.5, 0.02); g.bar(s * 0.22, 0.55, -0.95, s * 0.22, 1.48, -0.95, 0.02); }
  }, { far: (g) => { g.brush([255, 255, 255], { slot: 1 }); for (const s of [-1, 1]) g.box(s * 0.62, 0, 0, 0.5, 0.5, 2.8); g.brush([255, 255, 255], { slot: 2 }); g.box(0, 0.5, -0.4, 1.2, 0.5, 1.5); }, solid: [1.8, 3.2], h: 1.5 });
  P('banana', (g) => { g.brush(hex('#F0C22E'), { gloss: 0.5 }); const p: number[][] = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * 2 - 1; p.push([0, 0.42 + 0.45 * Math.pow(Math.abs(t), 3), t * 2.7]); } g.tube(p, (t) => 0.06 + 0.28 * Math.pow(Math.sin(Math.PI * Math.min(0.99, Math.max(0.01, t))), 0.45), 12); for (const s of [-1, 1]) g.tube([[s * 0.55, 0.2, -2.0], [s * 0.6, 0.18, 0], [s * 0.5, 0.24, 1.9]], (t) => 0.08 + 0.12 * Math.sin(Math.PI * Math.min(0.96, Math.max(0.04, t))), 8); g.brush(hex('#1F4E8C')); for (let i = 0; i < 5; i++) { const z = -1.5 + i * 0.75; g.box(0, 0.72, z, 0.3, 0.05, 0.06); g.tube([[-0.12, 0.74, z + 0.03], [-0.1, 0.84, z], [0.1, 0.84, z], [0.12, 0.74, z + 0.03]], 0.018, 4); } }, { far: (g) => { g.brush(hex('#F0C22E')); g.box(0, 0.1, 0, 0.6, 0.55, 5); }, solid: [1.2, 5], h: 0.9 });
  P('jetski', (g) => { g.brush([255, 255, 255], { slot: 1, gloss: 0.7 }); g.at(0, 0.4, 0, 0, () => g.sphere(0, 0, 0, 0.42, 12, 8, 0.75), 0, 0, 1); g.tube([[0, 0.38, -1.2], [0, 0.36, 0], [0, 0.5, 1.35]], (t) => 0.42 * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.18 + t * 0.8)), 0.5), 10); g.brush(DARK, { gloss: 0.3 }); g.box(0, 0.72, -0.45, 0.32, 0.16, 1.1); g.bar(-0.32, 1.05, 0.3, 0.32, 1.05, 0.3, 0.022); g.bar(0, 0.75, 0.45, 0, 1.05, 0.3, 0.04); g.brush(WHITEP); g.box(0, 0.05, 0, 0.8, 0.1, 2.3); }, { solid: [0.9, 2.6], h: 1 });

  // ── services on the sand
  P('shower', (g) => {
    g.brush(CONC, { pat: PAT.pave }); g.box(0, 0, 0, 2.2, 0.1, 2.2); metal(g, hex('#4C93C7')); g.cyl(0, 0.1, 0, 0.05, 2.35, 8);
    for (let k = 0; k < 4; k++) g.at(0, 0, 0, k * Math.PI / 2, () => { metal(g, hex('#4C93C7')); g.tube([[0, 2.3, 0], [0.25, 2.42, 0], [0.45, 2.36, 0]], 0.022, 6); metal(g, STEEL, 0, 0.6); g.lathe(0.47, 2.22, 0, [0.09, 0, 0.09, 0.02, 0.025, 0.12], 10); g.cyl(0.07, 1.05, 0, 0.02, 0.08, 6); });
    for (const s of [-1, 1]) { metal(g, hex('#4C93C7')); g.tube([[s * 0.8, 0.1, -0.8], [s * 0.8, 0.5, -0.8], [s * 0.8, 0.55, -0.7], [s * 0.8, 0.48, -0.62]], 0.022, 6); g.brush(RED); g.sphere(s * 0.8, 0.58, -0.8, 0.035, 6, 4); }
  }, { solid: 0.12, h: 2.3 });
  P('urn', (g) => { g.brush(CONC, { pat: PAT.stone }); g.lathe(0, 0, 0, [0.16, 0, 0.18, 0.04, 0.15, 0.12, 0.25, 0.5, 0.28, 0.52, 0.28, 0.58, 0.21, 0.58, 0.17, 0.3, 0, 0.28], 12); g.brush(hex('#E8E2D2')); g.sphere(0.05, 0.46, 0.03, 0.07, 6, 4); g.brush(hex('#C23B2C')); g.sphere(-0.07, 0.45, -0.04, 0.055, 6, 4); }, { solid: 0.26, h: 0.6 });
  P('urnM', (g) => { metal(g, [255, 255, 255], 1); for (const s of [-1, 1]) g.tube([[s * 0.24, 0, 0.1], [s * 0.24, 0.6, 0], [s * 0.24, 0, -0.1]], 0.018, 5); g.at(0, 0.16, 0, 0, () => { g.lathe(0, 0, 0, [0.16, 0, 0.2, 0.5, 0.18, 0.5, 0.15, 0.1, 0, 0.1], 12); }, 0.08); }, { solid: 0.24, h: 0.7 });
  P('duck', (g) => { wood(g, hex('#B79A70')); for (const s of [-0.45, 0.45]) g.box(s, 0.0, 0, 0.09, 0.05, 2.0); for (let i = 0; i < 12; i++) g.box(((i * 5) % 7 - 3) * 0.006, 0.05, -0.92 + i * 0.167, 1.2 + ((i * 3) % 4) * 0.01, 0.028, 0.135, { yaw: ((i * 11) % 5 - 2) * 0.006 }); }, { far: (g) => { g.brush(hex('#B79A70')); g.quad([-0.6, 0.08, 1], [0.6, 0.08, 1], [0.6, 0.08, -1], [-0.6, 0.08, -1]); }, ao: 0 });
  P('nameSign', (g) => { for (const s of [-1, 1]) { metal(g, WHITEP); g.cyl(s * 1.75, 0, 0, 0.045, 3.1, 7); } g.brush(hex('#1F4E8C')); g.box(0, 2.25, -0.045, 3.7, 0.76, 0.05); }, { solid: 0.1, h: 3 });
  P('rules', (g) => { metal(g, hex('#4C93C7')); for (const s of [-1, 1]) g.cyl(s * 0.52, 0, -0.03, 0.03, 2.1, 6); g.box(0, 0.7, -0.03, 1.02, 1.36, 0.03); sign(g, 'rules', 0, 0.72, 0.0, 0.98, 1.3, { back: false }); }, { solid: 0.5, h: 2 });
  P('net', (g) => {
    for (const s of [-1, 1]) { metal(g, hex('#E2B93B')); g.cyl(s * 4.7, 0, 0, 0.05, 2.5, 8); g.brush(hex('#D8D3C6')); g.bar(s * 4.7, 2.4, 0, s * 6.0, 0.02, 0, 0.007, 3); }
    g.brush(hex('#F3EEE2'), { flut: 0.6 }); g.box(0, 2.36, 0, 9.3, 0.07, 0.02); g.box(0, 1.42, 0, 9.3, 0.05, 0.02);
    g.brush(hex('#3a3f42'), { flut: 0.6 }); for (let i = 0; i <= 62; i++) g.box(-4.65 + i * 0.15, 1.44, 0, 0.012, 0.94, 0.012, { skip: 'tb' }); for (let i = 1; i < 7; i++) g.box(0, 1.44 + i * 0.134, 0, 9.3, 0.012, 0.012);
    g.brush(hex('#2F6FA8')); for (const s of [-1, 1]) { g.box(s * 4, 0.015, 0, 0.05, 0.012, 16); g.box(0, 0.015, s * 8, 8, 0.012, 0.05); }
    g.brush(hex('#F0C64E'), { gloss: 0.3 }); g.sphere(2.2, 0.11, 3.1, 0.11, 10, 7);
  }, { far: (g) => { g.brush([190, 190, 185]); g.box(0, 1.42, 0, 9.3, 0.9, 0.01); }, h: 2.5, ao: 0 });

  // ── what people leave on the sand
  const towel = (g: Geo, nx: number, nz: number, deep: number) => { // terry cloth thrown on uneven sand, one corner turned, fringe at both ends
    const W = 0.42, L = 0.86, hem = (x: number, z: number) => Math.min(1, Math.max(0, 1 - Math.abs(x) / W) * 3.5) * Math.min(1, Math.max(0, 1 - Math.abs(z) / L) * 7), h = (x: number, z: number) => 0.008 + 0.034 * hem(x, z) + deep * (0.2 + 0.8 * hem(x, z)) * (0.011 * Math.sin(z * 7 + x * 2.3) + 0.008 * Math.sin(x * 11 - z * 4.1) + 0.006 * Math.sin(z * 17 + x * 9)) + 0.05 * Math.max(0, (x / W + z / L) - 1.62) * 2 + 0.03 * Math.max(0, -z / L - 0.86) * 4, bands = [1, 2, 1, 2, 2, 1, 2, 1, 1, 2, 1, 2, 1];
    for (let i = 0; i < nz; i++) { const z0 = -L + i * 2 * L / nz, z1 = z0 + 2 * L / nz, slot = bands[Math.floor((i + 0.5) / nz * bands.length)]; const b = g.n; g.brush([255, 255, 255], { slot, pat: PAT.thatch });
      for (const z of [z1, z0]) for (let q = 0; q <= nx; q++) { const x = -W + q * 2 * W / nx, e = 0.01; g.v(x + 0.006 * Math.sin(z * 9), h(x, z), z, (h(x - e, z) - h(x + e, z)) / (2 * e), 1, (h(x, z - e) - h(x, z + e)) / (2 * e), q === 0 || q === nx ? 0.86 : 1); }
      for (let q = 0; q < nx; q++) { g.tri(b + q, b + q + 1, b + nx + 1 + q); g.tri(b + q + 1, b + nx + 2 + q, b + nx + 1 + q); } }
    if (deep < 1) return; g.brush([250, 246, 236], { slot: 0, flut: 0.05 });
    for (const s of [-1, 1]) for (let q = 0; q < 21; q++) { const x = -W + 0.02 + q * 0.04, y = h(x, s * L), a = [x - 0.011, y, s * L], b2 = [x + 0.011, y, s * L], c = [x + 0.004 + 0.008 * Math.sin(q * 5.1), 0.012, s * (L + 0.05)]; const v = g.n; for (const p of [a, b2, c]) g.v(p[0], p[1], p[2], 0, 1, 0); if (s > 0) g.tri(v, v + 2, v + 1); else g.tri(v, v + 1, v + 2); }
    for (const s of [-1, 1]) for (let i = 0; i < nz; i++) { g.brush([222, 222, 222], { slot: bands[Math.floor((i + 0.5) / nz * bands.length)], pat: PAT.thatch }); const v = g.n; for (const k of [i, i + 1]) { const z = -L + k * 2 * L / nz, x = s * W + 0.006 * Math.sin(z * 9); g.v(x, h(s * W, z), z, s * 0.4, 1, 0); g.v(x + s * 0.003, 0.0, z, s * 0.6, 0.8, 0); } if (s > 0) { g.tri(v, v + 2, v + 1); g.tri(v + 2, v + 3, v + 1); } else { g.tri(v, v + 1, v + 2); g.tri(v + 2, v + 1, v + 3); } }
  };
  P('towel', (g) => towel(g, 2, 13, 0.99), { hero: (g) => towel(g, 6, 26, 1), far: (g) => { for (const [a, b, s] of [[-0.85, -0.3, 1], [-0.3, 0.3, 2], [0.3, 0.85, 1]]) { g.brush([255, 255, 255], { slot: s }); g.quad([-0.42, 0.04, b], [0.42, 0.04, b], [0.42, 0.04, a], [-0.42, 0.04, a]); } }, ao: 0 });
  P('bag', (g) => { g.brush([255, 255, 255], { slot: 1 }); g.lathe(0, 0, 0, [0.2, 0, 0.24, 0.1, 0.22, 0.3, 0.18, 0.34, 0.15, 0.3, 0, 0.28], 10); g.brush(hex('#E8DCC0')); g.tube([[-0.16, 0.3, 0], [-0.1, 0.52, 0.02], [0.1, 0.52, 0.02], [0.16, 0.3, 0]], 0.014, 5); g.brush([255, 255, 255], { slot: 2 }); g.at(0.42, 0.01, 0.16, 0.4, () => { g.box(0, 0, 0, 0.09, 0.022, 0.25); g.box(0.13, 0, 0.05, 0.09, 0.022, 0.25); }); g.brush(hex('#7FC0D8'), { gloss: 0.7 }); g.cyl(-0.3, 0, 0.12, 0.035, 0.22, 8, 0.03); }, { hero: (g) => { // straw-and-canvas tote, flip-flops, a bottle
    const body = tmpl((q) => { q.brush([255, 255, 255], { slot: 1, pat: PAT.thatch }); q.lathe(0, 0, 0, [0.17, 0, 0.2, 0.015, 0.225, 0.1, 0.235, 0.17], 22); q.brush([244, 238, 224], { pat: PAT.thatch }); q.lathe(0, 0, 0, [0.235, 0.17, 0.238, 0.235], 22); q.brush([255, 255, 255], { slot: 1, pat: PAT.thatch }); q.lathe(0, 0, 0, [0.238, 0.235, 0.228, 0.33, 0.222, 0.345, 0.212, 0.34, 0.2, 0.25], 22); q.brush(hex('#C4635A')); q.lathe(0.03, 0, 0, [0.2, 0.25, 0.12, 0.31, 0, 0.32], 12); });
    g.add(body, 0, 0, 0, 0); g.brush(hex('#E8DCC0'), { pat: PAT.thatch });
    for (const s of [-1, 1]) { const l: number[][] = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; l.push([Math.cos(a) * 0.12, 0.31 + Math.sin(a) * (s > 0 ? 0.21 : 0.15), s * (0.2 + Math.sin(a) * (s > 0 ? -0.05 : 0.09))]); } g.tube(l, 0.011, 6); }
    for (const [x, z, w] of [[0.42, 0.16, 0.4], [0.55, 0.19, 0.25]] as const) g.at(x, 0.006, z, w, () => { const ring: number[] = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, sn = Math.sin(a); ring.push(Math.cos(a) * (0.042 + 0.009 * sn), sn * 0.13); } g.brush([255, 255, 255], { slot: 2 }); g.prism(ring, 0, 0.02); g.brush(hex('#2A2D2E')); for (const q of [-1, 1]) g.tube([[0, 0.022, 0.07], [q * 0.028, 0.05, 0.03], [q * 0.045, 0.012, -0.025]], 0.006, 5); });
    g.brush(hex('#7FC0D8'), { gloss: 0.8 }); g.lathe(-0.34, 0, 0.12, [0.033, 0, 0.036, 0.01, 0.036, 0.15, 0.014, 0.19, 0.014, 0.205], 14); g.brush(hex('#2C6FA8'), { gloss: 0.4 }); g.cyl(-0.34, 0.203, 0.12, 0.017, 0.022, 10);
  } });
  P('ring', (g) => { const q: number[][] = []; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; q.push([Math.cos(a) * 0.36, 0.14, Math.sin(a) * 0.36]); } const f = g.n; g.brush([255, 255, 255], { slot: 1, gloss: 0.6 }); g.tube(q, 0.14, 10, true); for (let i = f; i < g.n; i++) if (Math.floor((Math.atan2(g.pos[i * 3 + 2], g.pos[i * 3]) + 3.15) / 0.785) % 2) g.slot[i] = 2; }, { solid: 0.4, h: 0.3 });
  P('airbed', (g) => { for (let i = 0; i < 6; i++) { g.brush([255, 255, 255], { slot: i % 2 ? 1 : 2, gloss: 0.6 }); g.bar(-0.36 + i * 0.144, 0.085, -0.95, -0.36 + i * 0.144, 0.085, 0.95, 0.082, 8); } g.brush([255, 255, 255], { slot: 1, gloss: 0.6 }); g.bar(-0.38, 0.14, -0.88, 0.38, 0.14, -0.88, 0.12, 8); });
  P('castle', (g) => { g.brush(hex('#C9AE7C'), { pat: PAT.thatch }); g.lathe(0, 0, 0, [0.55, 0, 0.4, 0.12, 0.3, 0.14, 0.28, 0.14], 14); for (const [x, z, h] of [[0, 0, 0.34], [0.2, 0.14, 0.2], [-0.2, 0.12, 0.22], [0.02, -0.22, 0.18]]) { g.cyl(x, 0.12, z, 0.09, h, 8, 0.075); g.lathe(x, 0.12 + h, z, [0.08, 0, 0, 0.12], 8); } g.brush(RED, { gloss: 0.4 }); g.at(0.7, 0.09, 0.2, 0.3, () => g.lathe(0, 0, 0, [0.07, 0, 0.1, 0.18, 0.085, 0.18, 0.06, 0.02], 10), 1.45); g.brush(hex('#E2B93B')); g.bar(0.55, 0.02, -0.25, 0.8, 0.05, -0.1, 0.012); g.quad([0.1, 0.72, 0], [0.24, 0.68, 0], [0.24, 0.62, 0], [0.1, 0.6, 0], true); g.bar(0, 0.55, 0, 0.1, 0.74, 0, 0.006, 3); });
  P('mat', (g) => { for (let i = 0; i < 6; i++) { g.brush([255, 255, 255], { slot: i % 2 ? 1 : 2, pat: PAT.thatch }); g.quad([-0.32, 0.03, -0.9 + (i + 1) * 0.29], [0.32, 0.03, -0.9 + (i + 1) * 0.29], [0.32, 0.03, -0.9 + i * 0.29], [-0.32, 0.03, -0.9 + i * 0.29]); } g.brush([225, 220, 205], { slot: 2, pat: PAT.thatch }); g.bar(-0.32, 0.075, -0.92, 0.32, 0.075, -0.92, 0.055, 7); g.box(0, 0, 0, 0.64, 0.028, 1.74, { skip: 'tb' }); }, { ao: 0 });
  P('foldChair', (g) => { // aluminium folding chair with a canvas seat, faces +Z
    g.brush([255, 255, 255], { slot: 1, pat: PAT.fabric }); g.quad([-0.24, 0.41, 0.22], [0.24, 0.41, 0.22], [0.24, 0.39, -0.2], [-0.24, 0.39, -0.2], true); g.quad([-0.24, 0.5, -0.23], [0.24, 0.5, -0.23], [0.24, 0.86, -0.33], [-0.24, 0.86, -0.33], true);
    metal(g, hex('#C9CDD0'), 0, 0.5); for (const q of [-0.26, 0.26]) { g.tube([[q, 0, 0.27], [q, 0.4, -0.2], [q, 0.88, -0.34]], 0.012, 4); g.tube([[q, 0, -0.27], [q, 0.41, 0.24], [q, 0.62, 0.2], [q, 0.62, -0.27]], 0.012, 4); } for (const [y, z] of [[0.01, 0.27], [0.01, -0.27], [0.87, -0.34]]) g.bar(-0.26, y, z, 0.26, y, z, 0.012, 4); }, { solid: [0.55, 0.6], h: 0.85 });
  P('toys', (g) => { // bucket, spade, two moulds, dug hollow
    g.brush([255, 255, 255], { slot: 1, gloss: 0.4 }); g.lathe(0, 0, 0, [0.075, 0, 0.105, 0.19, 0.09, 0.19, 0.068, 0.03, 0, 0.03], 10); g.brush(WHITEP); g.tube([[-0.1, 0.18, 0], [-0.07, 0.25, 0.06], [0.07, 0.25, 0.06], [0.1, 0.18, 0]], 0.006, 4); g.brush([255, 255, 255], { slot: 2, gloss: 0.4 }); g.bar(0.2, 0.02, -0.12, 0.42, 0.03, 0.05, 0.012, 5); g.box(0.47, 0.012, 0.09, 0.08, 0.012, 0.1, { yaw: 0.9 }); g.lathe(0.18, 0.0, 0.3, [0.06, 0, 0.04, 0.05, 0, 0.06], 5); g.brush(hex('#E2B93B'), { gloss: 0.4 }); g.lathe(-0.22, 0, 0.24, [0.055, 0, 0.055, 0.03, 0, 0.055], 7);
    g.brush(hex('#BFA573'), { pat: PAT.thatch }); g.lathe(-0.28, -0.01, -0.12, [0.2, 0, 0.09, 0.09, 0, 0.12], 9); }, { ao: 0 });
  P('castleHalf', (g) => { // a wall, a moat, one tower up and one that slid
    g.brush(hex('#BFA573'), { pat: PAT.thatch }); g.lathe(0, 0, 0, [0.72, 0, 0.6, 0.1, 0.5, 0.02, 0.4, 0.02, 0.32, 0.15, 0, 0.17], 15); g.cyl(-0.08, 0.14, 0.02, 0.1, 0.24, 9, 0.085); g.lathe(0.17, 0.13, 0.1, [0.13, 0, 0.09, 0.08, 0.03, 0.13, 0, 0.13], 9); g.lathe(0.02, 0.13, -0.2, [0.1, 0, 0.085, 0.13, 0, 0.14], 9); g.box(0.5, 0, 0.34, 0.2, 0.09, 0.14, { yaw: 0.7 });
    g.brush([255, 255, 255], { slot: 1, gloss: 0.4 }); g.at(0.62, 0.1, -0.24, 0.8, () => g.lathe(0, 0, 0, [0.075, 0, 0.105, 0.19, 0.09, 0.19, 0.068, 0.03, 0, 0.03], 10), 1.5); }, { solid: 0.5, h: 0.4, ao: 0 });
  P('flops', (g) => { for (const [x, z, a] of [[-0.07, 0, 0.12], [0.08, 0.05, -0.2]]) g.at(x, 0.004, z, a, () => { g.brush([255, 255, 255], { slot: 1 }); g.box(0, 0, 0, 0.095, 0.018, 0.25, { skip: 'b' }); g.brush([255, 255, 255], { slot: 2 }); for (const q of [-1, 1]) g.bar(0, 0.02, 0.07, q * 0.042, 0.03, -0.02, 0.007, 4); }); }, { ao: 0 });
  P('ball', (g) => { for (let i = 0; i < 6; i++) { g.brush(i % 2 ? WHITEP : PAL.canvas[i % 4], { gloss: 0.5 }); const p: number[] = []; for (let k = 0; k <= 6; k++) { const a = -1.5708 + k / 6 * 3.1416; p.push(Math.max(0, Math.cos(a) * 0.17), 0.17 + Math.sin(a) * 0.17); } g.lathe(0, 0, 0, p, 2, { a0: i * 1.0472, a1: (i + 1) * 1.0472 }); } });

  // ── food & drink at the back of the beach
  const awning = (g: Geo, w: number, d: number, y: number, drop = 0.45, z0 = 0) => { const n = Math.round(w / 0.4); for (let i = 0; i < n; i++) { const a = -w / 2 + i * w / n, b = a + w / n; g.brush([255, 255, 255], { slot: i % 2 ? 1 : 2, flut: 0.15 }); g.quad([a, y - drop, z0 + d], [b, y - drop, z0 + d], [b, y, z0], [a, y, z0], true); g.brush([255, 255, 255], { slot: i % 2 ? 1 : 2, flut: 0.7 }); g.quad([a, y - drop - 0.2, z0 + d], [b, y - drop - 0.2, z0 + d], [b, y - drop, z0 + d], [a, y - drop, z0 + d], true); } };
  P('shack', (g) => { // plywood-and-siding food kiosk with a serving hatch; signs are added per instance
    g.brush([255, 255, 255], { slot: 1, pat: PAT.wood }); const W = 4, D = 2.6, H = 2.7;
    g.box(0, 0.12, -D / 2 + 0.05, W, H, 0.1, { ao: 0.2 }); for (const s of [-1, 1]) g.box(s * (W / 2 - 0.05), 0.12, 0, 0.1, H, D, { ao: 0.2 });
    g.box(0, 0.12, D / 2 - 0.05, W, 0.95, 0.1, { ao: 0.2 }); g.box(0, 2.25, D / 2 - 0.05, W, 0.57, 0.1);
    for (const s of [-1, 1]) g.box(s * (W / 2 - 0.2), 1.07, D / 2 - 0.05, 0.4, 1.2, 0.1);
    g.brush(CONC); g.box(0, 0, 0, W + 0.3, 0.12, D + 0.3); g.brush(hex('#8C9196'), { pat: PAT.metal, gloss: 0.3 }); g.at(0, 2.86, 0, 0, () => g.box(0, 0, 0, W + 0.5, 0.08, D + 0.6), 0.05);
    wood(g); g.box(0, 1.05, D / 2 + 0.12, W - 0.5, 0.05, 0.42);
    g.brush(hex('#6b5f50')); g.box(0, 0.13, 0, W - 0.2, 0.02, D - 0.2); g.brush(hex('#FFD79A'), { glow: 0.8 }); g.box(0, 2.6, 0.2, 1.6, 0.05, 0.1);
    g.brush(hex('#D8D3C6')); g.box(0, 0.13, -0.85, 3.2, 0.95, 0.55); metal(g, STEEL, 0, 0.6); g.box(-0.9, 1.08, -0.85, 0.8, 0.4, 0.5); g.box(0.5, 1.08, -0.85, 0.5, 0.55, 0.4);
    const bot = ['#4F8F5A', '#B5702F', '#E2B93B', '#C23B2C', '#7FC0D8']; for (let i = 0; i < 16; i++) { g.brush(hex(bot[i * 7 % 5]), { gloss: 0.6 }); g.lathe(-1.5 + i * 0.2, 1.95, -1.12, [0.045, 0, 0.045, 0.2, 0.018, 0.26, 0.018, 0.32], 6); } wood(g); g.box(0, 1.9, -1.1, 3.4, 0.03, 0.22);
    awning(g, W + 0.2, 1.5, 2.62, 0.4, D / 2);
    for (let i = 0; i < 7; i++) { g.brush([205, 205, 205], { slot: 1, pat: PAT.wood }); g.box(-W / 2 + 0.3 + i * 0.57, 0.12, -D / 2 - 0.005, 0.035, H - 0.02, 0.03, { skip: 'tb' }); }
    metal(g, hex('#B9BDBC')); g.box(1.05, 0.14, -D / 2 - 0.02, 0.86, 2.0, 0.05); g.brush(DARK); g.box(0.75, 1.1, -D / 2 - 0.06, 0.04, 0.14, 0.04); g.brush(WHITEP, { gloss: 0.3 }); g.box(-0.9, 1.75, -D / 2 - 0.2, 0.8, 0.55, 0.3); g.brush(DARK); g.at(-0.75, 2.02, -D / 2 - 0.36, 0, () => g.lathe(0, 0, 0, [0.2, 0, 0, 0.01], 12), -1.57);
    g.brush(RED, { gloss: 0.3 }); g.lathe(-1.55, 0.1, -D / 2 - 0.35, [0.14, 0, 0.15, 0.05, 0.15, 0.6, 0.07, 0.72, 0.05, 0.8], 12); wood(g, WOODD); for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) g.box(-0.75, 0.12 + i * 0.3 + k * 0.065, -D / 2 - 0.35, 0.55, 0.045, 0.38);
  }, { far: (g) => { g.brush([255, 255, 255], { slot: 1 }); g.box(0, 0, 0, 4, 2.8, 2.6); g.brush(hex('#8C9196')); g.box(0, 2.8, 0, 4.4, 0.1, 3); g.brush([255, 255, 255], { slot: 1 }); g.quad([-2, 2.2, 2.8], [2, 2.2, 2.8], [2, 2.6, 1.3], [-2, 2.6, 1.3], true); }, solid: [4, 2.7], h: 2.8 });
  P('terrace', (g) => { // awning on poles with plastic tables
    for (const x of [-2.6, 2.6]) for (const z of [-1.8, 1.8]) { metal(g, WHITEP); g.cyl(x, 0, z, 0.035, 2.5 + (z < 0 ? 0.25 : 0), 6); }
    const n = 9; for (let i = 0; i < n; i++) { const a = -2.8 + i * 5.6 / n, b = a + 5.6 / n; g.brush([255, 255, 255], { slot: i % 2 ? 1 : 2, flut: 0.3 }); g.quad([a, 2.5, 2], [b, 2.5, 2], [b, 2.78, -2], [a, 2.78, -2], true); g.quad([a, 2.26, 2.01], [b, 2.26, 2.01], [b, 2.5, 2], [a, 2.5, 2], true); }
    [[-1.5, 0.7], [1.4, 0.8], [-0.1, -1]].forEach(([x, z], i) => { g.at(x, 0, z, i, () => { table(g, i === 1 ? hex('#3E86BE') : WHITEP, i !== 0); for (let k = 0; k < 3 + (i % 2); k++) g.at(Math.sin(k * 1.7) * 0.72, 0, Math.cos(k * 1.7) * 0.72, k * 1.7 + Math.PI + (k % 2 ? 0.3 : -0.2), () => chair(g, i === 1 ? hex('#3E86BE') : WHITEP));
      g.brush(hex('#D9A035'), { gloss: 0.7 }); g.cyl(0.15, 0.73, 0.1, 0.035, 0.13, 8, 0.042); g.brush(WHITEP); g.cyl(0.15, 0.86, 0.1, 0.042, 0.03, 8); g.brush(hex('#F3EEE2')); g.cyl(-0.1, 0.73, -0.05, 0.11, 0.015, 12); }); });
  }, { far: (g) => { g.brush([255, 255, 255], { slot: 1 }); g.quad([-2.8, 2.5, 2], [2.8, 2.5, 2], [2.8, 2.78, -2], [-2.8, 2.78, -2], true); g.brush(WHITEP); g.box(-1.5, 0.4, 0.7, 1.2, 0.3, 1.2); g.box(1.4, 0.4, 0.8, 1.2, 0.3, 1.2); }, h: 2.4 });
  P('fridge', (g) => { g.brush(hex('#F4F6F4'), { gloss: 0.5 }); g.box(0, 0.08, 0, 1.3, 0.75, 0.62); g.brush(hex('#3D86B5'), { gloss: 0.4 }); g.box(0, 0.3, 0.005, 1.31, 0.3, 0.63, { skip: 'tb' }); g.brush(hex('#BFE0E8'), { gloss: 0.95 }); g.box(0, 0.83, 0, 1.24, 0.05, 0.56); for (let i = 0; i < 8; i++) { g.brush(PAL.towel[i % 8]); g.box(-0.52 + i * 0.15, 0.882, (i % 3 - 1) * 0.14, 0.11, 0.004, 0.16); } sign(g, 'menu:ice', 0, 0.31, 0.325, 1.2, 0.26, { back: false }); g.at(0, 0, 0, 0, () => { metal(g, WHITEP); g.cyl(0.7, 0, -0.1, 0.02, 2.1, 5); for (let i = 0; i < 6; i++) { g.brush(i % 2 ? hex('#3D86B5') : WHITEP, { flut: 0.3 }); const a = i * 1.047, b = a + 1.047; g.quad([0.7 + Math.cos(b), 1.85, -0.1 + Math.sin(b)], [0.7 + Math.cos(a), 1.85, -0.1 + Math.sin(a)], [0.7, 2.15, -0.1], [0.7, 2.15, -0.1], true); } }); }, { solid: [1.3, 0.65], h: 0.9 });
  P('corn', (g) => { // pshonka: the corn lady's trolley with a steaming pot
    metal(g); g.box(0, 0.75, 0, 0.9, 0.04, 0.55); for (const [x, z] of [[-0.4, 0.22], [0.4, 0.22], [-0.4, -0.22], [0.4, -0.22]]) g.cyl(x, 0.1, z, 0.018, 0.66, 5); g.brush(DARK); for (const s of [-1, 1]) g.at(s * 0.42, 0.11, 0.24, 0, () => g.lathe(0, 0, 0, [0, -0.02, 0.1, -0.02, 0.1, 0.02, 0, 0.02], 10), 1.57);
    metal(g, hex('#C9CED0'), 0, 0.7); g.lathe(0.12, 0.79, 0, [0.26, 0, 0.26, 0.36, 0.28, 0.37, 0.25, 0.37, 0.24, 0.3, 0, 0.3], 16); for (let i = 0; i < 7; i++) { g.brush(hex('#F0C23C'), { gloss: 0.3 }); const a = i * 0.9; g.at(0.12 + Math.cos(a) * 0.12, 1.06, Math.sin(a) * 0.12, a, () => g.lathe(0, 0, 0, [0.03, 0, 0.034, 0.12, 0.012, 0.2], 7), 0.35); }
    g.brush(hex('#7FA05A')); g.box(-0.28, 0.79, 0, 0.24, 0.07, 0.36); metal(g, WHITEP); g.cyl(-0.45, 0.75, -0.24, 0.018, 1.5, 5); for (let i = 0; i < 8; i++) { g.brush(i % 2 ? hex('#E2B93B') : WHITEP, { flut: 0.4 }); const a = i * 0.785, b = a + 0.785; g.quad([-0.45 + Math.cos(b), 1.95, -0.24 + Math.sin(b)], [-0.45 + Math.cos(a), 1.95, -0.24 + Math.sin(a)], [-0.45, 2.28, -0.24], [-0.45, 2.28, -0.24], true); }
    sign(g, 'menu:corn', 0, 0.42, 0.29, 0.86, 0.22, { back: false });
  }, { solid: 0.55, h: 1.2 });
  P('barrel', (g) => { // kvas barrel on wheels
    g.brush(hex('#D9A82F'), { gloss: 0.4 }); g.at(0, 0.55, 0, Math.PI / 2, () => g.at(0, 0.55, 0, 0, () => g.lathe(0, -1.05, 0, [0, -0.08, 0.45, -0.03, 0.55, 0.06, 0.55, 2.04, 0.45, 2.13, 0, 2.18], 18), Math.PI / 2)); metal(g, hex('#5b5f60')); g.box(0, 0.42, 0, 1.9, 0.1, 0.7); g.bar(1.1, 0.46, 0, 2.0, 0.3, 0, 0.04); g.brush(DARK); for (const s of [-1, 1]) g.at(-0.1, 0.3, s * 0.45, 0, () => g.lathe(0, 0, 0, [0, -0.08, 0.3, -0.08, 0.3, 0.08, 0, 0.08], 14), 1.57); sign(g, 'menu:kvas', 0, 0.98, 0.575, 1.5, 0.32, { back: false }); metal(g, STEEL, 0, 0.7); g.bar(-1.12, 0.7, 0, -1.3, 0.68, 0, 0.02);
  }, { solid: [2.2, 1.1], h: 1.7 });
  P('chalk1', (g) => sandwich(g, 'chalk:1'), { solid: 0.3, h: 1 }); P('chalk2', (g) => sandwich(g, 'chalk:2'), { solid: 0.3, h: 1 }); P('chalk3', (g) => sandwich(g, 'chalk:3'), { solid: 0.3, h: 1 }); P('chalk4', (g) => sandwich(g, 'chalk:4'), { solid: 0.3, h: 1 });
  P('fishTable', (g) => {
    table(g, WOOD, false); g.brush(hex('#D8D3C6')); g.box(0, 0.732, 0, 0.62, 0.004, 0.5, { yaw: 0.2 }); // newspaper
    for (let i = 0; i < 4; i++) g.at(-0.18 + i * 0.1, 0.75, 0.02 * (i % 2), 0.3 + i * 0.17, () => { g.brush(hex(i % 2 ? '#B08A4C' : '#9C8C6C'), { gloss: 0.5 }); g.tube([[0, 0, -0.14], [0, 0.006, -0.04], [0, 0.004, 0.06], [0, 0, 0.12]], (t) => 0.006 + 0.03 * Math.sin(Math.PI * Math.min(0.95, t + 0.05)), 6); g.quad([0.03, 0, 0.17], [-0.03, 0, 0.17], [0, 0, 0.11], [0, 0, 0.11], true); });
    for (const [x, z] of [[0.28, -0.2], [0.2, 0.25], [-0.32, 0.22]]) { g.brush(hex('#D9A035'), { gloss: 0.8 }); g.cyl(x, 0.73, z, 0.038, 0.12, 9, 0.044); g.brush(hex('#F7F3E8')); g.cyl(x, 0.85, z, 0.045, 0.03, 9, 0.04); } g.brush(hex('#5a3a1a'), { gloss: 0.8 }); g.lathe(0.34, 0.73, 0.04, [0.035, 0, 0.035, 0.18, 0.014, 0.24, 0.014, 0.3], 8);
    for (let k = 0; k < 3; k++) g.at(Math.sin(k * 2.1) * 0.78, 0, Math.cos(k * 2.1) * 0.78, k * 2.1 + Math.PI, () => chair(g, k ? WHITEP : hex('#4F9A84')));
  }, { solid: 0.55, h: 0.8 });
  P('fisher', (g) => { // a fisherman's place: folding stool, bucket, rods on a rest
    g.brush(hex('#5F7F6A')); g.box(0, 0.4, 0, 0.36, 0.02, 0.32); metal(g); for (const s of [-1, 1]) { g.bar(s * 0.16, 0, 0.16, s * 0.16, 0.4, -0.14, 0.012); g.bar(s * 0.16, 0, -0.16, s * 0.16, 0.4, 0.14, 0.012); }
    g.brush(hex('#3E86BE'), { gloss: 0.4 }); g.lathe(0.5, 0, 0.1, [0.11, 0, 0.15, 0.28, 0.135, 0.28, 0.1, 0.12, 0, 0.12], 12); metal(g); g.tube([[0.35, 0.28, 0.1], [0.42, 0.42, 0.1], [0.58, 0.42, 0.1], [0.65, 0.28, 0.1]], 0.006, 4); g.brush(hex('#7E8B52')); g.box(-0.5, 0, 0, 0.36, 0.2, 0.22);
    for (const s of [-0.25, 0.25]) { g.brush(DARK, { gloss: 0.5 }); g.tube([[s, 0.35, 0.2], [s * 1.1, 1.2, 1.3], [s * 1.2, 1.9, 2.5], [s * 1.25, 2.1, 3.3]], (t) => 0.013 - 0.009 * t, 4); g.brush([225, 230, 230]); g.bar(s * 1.25, 2.1, 3.3, s * 1.3, -1.6, 5.4, 0.0025, 3); metal(g); g.bar(s, 0, 0.35, s, 0.5, 0.35, 0.012); }
  }, { ao: 0 });
  P('bucketfish', (g) => { g.brush(WHITEP); g.lathe(0, 0, 0, [0.12, 0, 0.15, 0.26, 0.135, 0.26, 0.11, 0.16, 0, 0.16], 12); for (let i = 0; i < 4; i++) { g.brush(hex('#8b8566'), { gloss: 0.6 }); g.tube([[-0.07 + i * 0.045, 0.17, -0.06], [-0.05 + i * 0.03, 0.19, 0.06]], (t) => 0.02 * (1.1 - t), 5); } });
  P('ladder', (g) => { g.brush(hex('#9a6a48'), { pat: PAT.rust, gloss: 0.1 }); for (const s of [-1, 1]) g.tube([[s * 0.24, 0, -0.45], [s * 0.24, 0.85, -0.3], [s * 0.24, 0.95, 0.05], [s * 0.24, 0.8, 0.16], [s * 0.24, -2.6, 0.16]], 0.024, 6); for (let i = 0; i < 9; i++) g.bar(-0.24, 0.1 - i * 0.31, 0.16, 0.24, 0.1 - i * 0.31, 0.16, 0.016, 5); }, { ao: 0 });
  P('sprayCloth', (g) => { metal(g); for (const s of [-1, 1]) g.cyl(s * 1.2, 0, 0, 0.02, 1.7, 5); g.brush(hex('#d8d3c6')); g.bar(-1.2, 1.65, 0, 1.2, 1.65, 0, 0.006, 3); for (let i = 0; i < 4; i++) { g.brush(PAL.towel[(i * 3) % 9], { flut: 1 }); const a = -1.05 + i * 0.54; g.quad([a, 1.0 + (i % 2) * 0.2, 0], [a + 0.42, 1.0 + (i % 2) * 0.2, 0], [a + 0.42, 1.66, 0], [a, 1.66, 0], true); } });
  P('medpost', (g) => { g.brush(WHITEP, { pat: PAT.plaster }); g.box(0, 0.1, 0, 3.2, 2.6, 2.6, { ao: 0.25 }); g.brush(CONC); g.box(0, 0, 0, 3.6, 0.1, 3); g.brush(hex('#3E86BE'), { pat: PAT.metal }); g.box(0, 2.7, 0, 3.6, 0.12, 3); g.box(-0.8, 0.1, 1.31, 0.85, 2.05, 0.04); g.brush(hex('#5b7f92'), { gloss: 0.9 }); g.box(0.75, 1.0, 1.31, 1.1, 0.9, 0.03); g.brush(WHITEP); g.box(0.75, 1.0, 1.33, 0.05, 0.9, 0.03); sign(g, 'menu:station', 0, 2.82, 0.9, 3.2, 0.6); metal(g, WHITEP); g.cyl(1.4, 2.8, -1, 0.03, 3, 6); g.brush(RED, { flut: 1 }); g.quad([1.42, 5.1, -1], [2.5, 5.1, -1], [2.5, 5.75, -1], [1.42, 5.75, -1], true); }, { far: (g) => { g.brush(WHITEP); g.box(0, 0, 0, 3.2, 2.7, 2.6); g.brush(hex('#3E86BE')); g.box(0, 2.7, 0, 3.6, 0.12, 3); }, solid: [3.2, 2.6], h: 2.8 });
  P('rentHut', (g) => { g.brush([255, 255, 255], { slot: 1, pat: PAT.wood }); g.box(0, 0, 0, 1.6, 2.2, 1.6, { ao: 0.25 }); g.brush(hex('#2b2420')); g.box(0, 1.0, 0.79, 1.1, 0.8, 0.04); wood(g); g.box(0, 0.95, 0.95, 1.3, 0.05, 0.35); g.brush(hex('#C7A364'), { pat: PAT.thatch }); g.lathe(0, 2.1, 0, [1.4, 0, 0.6, 0.5, 0.05, 0.85], 12); sign(g, 'menu:rent', 0, 1.86, 0.83, 1.5, 0.3, { back: false }); }, { far: (g) => { g.brush([255, 255, 255], { slot: 1 }); g.box(0, 0, 0, 1.6, 2.2, 1.6); g.brush(hex('#C7A364')); g.lathe(0, 2.1, 0, [1.4, 0, 0, 0.8], 8); }, solid: [1.6, 1.6], h: 2.2 });
  P('waterSteps', (g) => { g.brush(CONC, { pat: PAT.stone }); for (let i = 0; i < 9; i++) g.box(0, -0.2 - i * 0.2 - 0.6, i * 0.42, 2.4, 0.62, 0.44); for (const s of [-1, 1]) { metal(g, hex('#4C93C7')); g.tube([[s * 1.12, 0, -0.1], [s * 1.12, 0.85, 0], [s * 1.12, -0.85, 3.5], [s * 1.12, -1.6, 3.5]], 0.028, 6); } }, { ao: 0 });
  P('bungalow', (g) => { // club cabana: white timber, curtains, daybed
    wood(g, WHITEP); for (const x of [-1.3, 1.3]) for (const z of [-1.1, 1.1]) g.box(x, 0, z, 0.1, 2.3, 0.1); g.box(0, 0.05, 0, 2.8, 0.1, 2.4); for (const z of [-1.1, 1.1]) g.box(0, 2.3, z, 2.8, 0.12, 0.12); for (let i = 0; i < 9; i++) g.box(-1.28 + i * 0.32, 2.42, 0, 0.06, 0.08, 2.6);
    g.brush(hex('#F7F3EA'), { flut: 0.5 }); g.quad([-1.4, 2.5, 1.3], [1.4, 2.5, 1.3], [1.4, 2.5, -1.3], [-1.4, 2.5, -1.3], true); for (const x of [-1.3, 1.3]) for (const z of [-0.95, 0.95]) { g.brush(hex('#F7F3EA'), { flut: 0.9 }); for (let k = 0; k < 3; k++) g.quad([x + (k % 2 ? 0.06 : -0.02), 0.2, z + (k - 1.5) * 0.14], [x + (k % 2 ? -0.02 : 0.06), 0.2, z + (k - 0.5) * 0.14], [x + (k % 2 ? -0.02 : 0.06), 2.3, z + (k - 0.5) * 0.12], [x + (k % 2 ? 0.06 : -0.02), 2.3, z + (k - 1.5) * 0.12], true); }
    g.brush([255, 255, 255], { slot: 1 }); g.box(0, 0.15, -0.1, 2.2, 0.28, 1.8); g.brush([255, 255, 255], { slot: 2 }); for (const x of [-0.7, 0, 0.7]) g.at(x, 0.45, -0.85, 0, () => g.box(0, 0, 0, 0.5, 0.36, 0.14), -0.3);
  }, { far: (g) => { g.brush(hex('#F7F3EA')); g.box(0, 2.3, 0, 2.8, 0.2, 2.6); g.box(0, 0, 0, 2.6, 0.45, 2.2); for (const x of [-1.3, 1.3]) g.box(x, 0.4, 0, 0.1, 1.9, 2.2); }, solid: [2.8, 2.4], h: 2.4 });
  P('volleyBench', (g) => { wood(g); g.box(0, 0.42, 0, 2.2, 0.05, 0.3); g.brush(CONC, { pat: PAT.stone }); for (const s of [-1, 1]) g.box(s * 0.8, 0, 0, 0.18, 0.42, 0.3); }, { solid: [2.2, 0.35], h: 0.45 });

  // ── Траса здоров'я
  P('tLamp', (g) => { g.brush(hex('#3A4246'), { gloss: 0.35 }); g.box(0, 0, 0, 0.3, 0.08, 0.3); g.cyl(0, 0.05, 0, 0.055, 3.9, 8, 0.04); g.at(0, 3.9, 0.25, 0, () => { g.box(0, 0, 0, 0.22, 0.06, 0.7); g.brush(hex('#FFE2B4'), { glow: 1 }); g.box(0, -0.012, 0.05, 0.17, 0.012, 0.5); }, 0.06); }, { far: (g) => { g.brush(hex('#3A4246')); g.cyl(0, 0, 0, 0.05, 3.9, 3); g.brush(hex('#FFE2B4'), { glow: 1 }); g.box(0, 3.88, 0.25, 0.2, 0.05, 0.6); }, solid: 0.08, h: 4, ao: 0 });
  P('tBench', (g) => { for (let i = 0; i < 4; i++) { wood(g, hex('#A9794C')); g.box(0, 0.42, -0.14 + i * 0.1, 1.8, 0.035, 0.085); } g.at(0, 0.5, -0.2, 0, () => { for (let i = 0; i < 4; i++) g.box(0, i * 0.1, 0, 1.8, 0.085, 0.03); }, -0.2); for (const s of [-1, 1]) { metal(g, hex('#22302B')); g.tube([[s * 0.72, 0, 0.24], [s * 0.72, 0.42, 0.22], [s * 0.72, 0.42, -0.18], [s * 0.72, 0.9, -0.3]], 0.026, 6); g.bar(s * 0.72, 0.42, -0.16, s * 0.72, 0, -0.26, 0.026); g.tube([[s * 0.8, 0.42, 0.2], [s * 0.8, 0.64, 0.2], [s * 0.8, 0.64, -0.24]], 0.02, 5); } }, { solid: [1.8, 0.55], h: 0.5 });
  P('tUrn', (g) => { metal(g, hex('#22302B')); g.cyl(0, 0, 0, 0.03, 0.4, 6); wood(g, hex('#A9794C')); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.box(Math.cos(a) * 0.19, 0.12, Math.sin(a) * 0.19, 0.03, 0.55, 0.075, { yaw: -a }); } g.brush(DARK); g.lathe(0, 0.6, 0, [0.21, 0, 0.21, 0.08, 0.16, 0.08, 0.14, -0.2, 0, -0.2], 12); }, { solid: 0.22, h: 0.7 });
  P('tPost', (g) => { g.brush(hex('#2F7D8C'), { gloss: 0.2, pat: PAT.metal }); g.box(0, 0, 0, 0.42, 1.55, 0.12); g.brush(WHITEP); g.box(0, 0.98, 0, 0.44, 0.03, 0.14); }, { solid: 0.22, h: 1.5 });
  P('tGate', (g) => { for (const s of [-1, 1]) { g.brush(hex('#2F7D8C'), { gloss: 0.2 }); g.cyl(s * 3.2, 0, 0, 0.09, 3.5, 10); } g.brush(hex('#2F7D8C'), { gloss: 0.2 }); g.box(0, 2.9, 0, 6.6, 0.12, 0.12); g.box(0, 3.45, 0, 6.6, 0.1, 0.12); sign(g, 'menu:trasa', 0, 3.0, 0.07, 3.0, 0.46); }, { ao: 0, h: 3.5 });
  P('pullup', (g) => { const xs = [-2.4, -0.9, 0.6, 2.1], hs = [2.5, 2.2, 1.9]; for (const x of xs) { metal(g, hex('#E2B93B')); g.cyl(x, 0, 0, 0.05, 2.7, 8); g.brush(hex('#1F4E8C')); g.cyl(x, 2.7, 0, 0.055, 0.06, 8); } metal(g, STEEL, 0, 0.7); hs.forEach((h, i) => g.bar(xs[i], h, 0, xs[i + 1], h, 0, 0.018, 6)); metal(g, hex('#E2B93B')); for (const s of [-1, 1]) { for (const z of [1.3, 2.9]) g.cyl(s * 0.28 - 1.6, 0, z, 0.04, 1.35, 7); g.tube([[s * 0.28 - 1.6, 1.35, 1.0], [s * 0.28 - 1.6, 1.35, 3.2]], 0.024, 6); }
    for (let i = 0; i < 9; i++) { metal(g, STEEL, 0, 0.6); g.bar(0.8, 2.2, 0.5 + i * 0.32, 1.9, 2.2, 0.5 + i * 0.32, 0.016, 5); } metal(g, hex('#1F4E8C')); for (const x of [0.8, 1.9]) { g.bar(x, 2.2, 0.4, x, 2.2, 3.2, 0.03, 6); g.cyl(x, 0, 0.45, 0.04, 2.2, 7); g.cyl(x, 0, 3.15, 0.04, 2.2, 7); }
    wood(g); g.at(-1.6, 0.35, 4.2, 0, () => g.box(0, 0, 0, 0.36, 0.05, 1.3), 0.22); metal(g, hex('#1F4E8C')); g.bar(-1.6, 0, 3.7, -1.6, 0.42, 3.7, 0.03); g.bar(-1.6, 0, 4.7, -1.6, 0.25, 4.7, 0.03); }, { h: 2.6, ao: 0 });
  P('trainer', (g) => { metal(g, hex('#2F7D8C')); g.cyl(0, 0, 0, 0.07, 1.9, 9); g.box(0, 0, 0, 0.5, 0.03, 0.5); metal(g, hex('#E2B93B')); for (const s of [-1, 1]) { g.tube([[s * 0.08, 1.75, 0], [s * 0.5, 1.7, 0.05], [s * 0.5, 1.05, 0.25], [s * 0.5, 0.95, 0.5]], 0.024, 6); g.brush(DARK); g.box(s * 0.42, 0.42, 0.55, 0.36, 0.06, 0.34); metal(g, hex('#E2B93B')); g.bar(s * 0.08, 0.8, 0, s * 0.4, 0.45, 0.5, 0.026); } }, { solid: 0.3, h: 1.8 });
  P('fountainDrink', (g) => { g.brush(hex('#B9B2A2'), { pat: PAT.stone }); g.lathe(0, 0, 0, [0.28, 0, 0.28, 0.08, 0.17, 0.14, 0.15, 0.72, 0.3, 0.84, 0.32, 0.92, 0.27, 0.92, 0.2, 0.84, 0, 0.82], 14); metal(g, STEEL, 0, 0.8); g.tube([[0, 0.82, 0], [0, 1.0, 0], [0.05, 1.05, 0], [0.1, 1.02, 0]], 0.014, 6); }, { solid: 0.3, h: 0.95 });
  P('swing', (g) => { // rope swing (тарзанка) on a crooked post
    wood(g, hex('#7F6A4E')); g.tube([[0, 0, 0], [0.1, 1.8, 0.1], [0.35, 3.4, 0.4], [1.0, 4.2, 1.3], [1.5, 4.5, 2.2]], (t) => 0.13 - 0.07 * t, 8); g.tube([[0.35, 3.4, 0.4], [-0.3, 4.4, 0.2], [-0.8, 5.1, -0.2]], (t) => 0.07 - 0.045 * t, 6); g.brush(hex('#D2C09A')); g.bar(1.35, 4.42, 1.9, 1.35, 1.05, 1.95, 0.016, 5); wood(g, hex('#A5865C')); g.bar(1.05, 1.05, 1.95, 1.65, 1.05, 1.95, 0.03, 6); g.brush(hex('#D2C09A')); g.sphere(1.35, 1.0, 1.95, 0.05, 6, 5); }, { solid: 0.18, h: 4, ao: 0 });
  P('bikeRack', (g) => { metal(g, STEEL, 0, 0.5); for (let i = 0; i < 5; i++) g.tube([[i * 0.6 - 1.2, 0, -0.3], [i * 0.6 - 1.2, 0.7, -0.28], [i * 0.6 - 1.2, 0.75, 0], [i * 0.6 - 1.2, 0.7, 0.28], [i * 0.6 - 1.2, 0, 0.3]], 0.02, 6); }, { solid: [2.5, 0.6], h: 0.7 });
  P('mural', (g) => { g.brush(hex('#D8C9A3'), { pat: PAT.stone }); g.box(0, -0.4, -0.2, 9, 2.6, 0.4, { ao: 0.25 }); g.brush(CONC); g.box(0, 2.2, -0.2, 9.2, 0.12, 0.55); }, { solid: [9, 0.4], h: 2.3, ao: 0 });
  P('buoy', (g) => { g.brush([255, 255, 255], { slot: 1, gloss: 0.5 }); g.sphere(0, 0.12, 0, 0.27, 12, 8); metal(g); g.cyl(0, 0.36, 0, 0.025, 0.1, 6); }, { ao: 0 });
  P('palmS', (g) => palm(g, 2.0, true, 3), { solid: 0.5, h: 0.8, ao: 0 }); P('palmL', (g) => palm(g, 3.4, true, 7), { solid: 0.5, h: 0.8, ao: 0, far: (g) => { g.brush(hex('#D9D2C2')); g.cyl(0, 0, 0, 0.45, 0.7, 6); g.brush(hex('#7A6248')); g.cyl(0, 0.7, 0, 0.12, 3.4, 4); g.brush(hex('#6F8B4A')); for (let i = 0; i < 7; i++) { const a = i * 0.9; g.quad([0, 4.2, 0], [Math.cos(a - 0.2) * 1.3, 3.8, Math.sin(a - 0.2) * 1.3], [Math.cos(a) * 1.6, 3.5, Math.sin(a) * 1.6], [Math.cos(a + 0.2) * 1.3, 3.8, Math.sin(a + 0.2) * 1.3], true); } } });
  // ── the square at Lanzheron
  P('flowers', (g) => { // 1.3 m of bedding plants; slot 1 = the bloom
    const f = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    g.brush(hex('#4A3B2C'), { pat: PAT.thatch }); g.box(0, -0.02, 0, 1.34, 0.035, 0.56, { skip: 'b' });
    for (let i = 0; i < 44; i++) { const x = (f(i, 1) - 0.5) * 1.3, z = (f(i, 2) - 0.5) * 0.52, a = f(i, 3) * 6.28, w = 0.035 + f(i, 6) * 0.02, h = 0.1 + f(i, 4) * 0.1, c = Math.cos(a), q = Math.sin(a), out = 0.05 + f(i, 7) * 0.05; g.brush(mixc(hex('#4C6B36'), hex('#8CA65C'), f(i, 5)), { flut: 0.2 }); g.quad([x - c * w, 0, z - q * w], [x + c * w, 0, z + q * w], [x + c * w * 0.25 - q * out, h, z + q * w * 0.25 + c * out], [x - c * w * 0.25 - q * out, h, z - q * w * 0.25 + c * out], true); }
    for (let i = 0; i < 26; i++) { const k = 215 + f(i, 9) * 40; g.brush([k, k, k], { slot: 1, flut: 0.2 }); g.sphere((f(i, 6) - 0.5) * 1.28, 0.15 + f(i, 7) * 0.09, (f(i, 8) - 0.5) * 0.54, 0.042 + f(i, 5) * 0.022, 5, 2, 0.7); }
  }, { ao: 0, far: (g) => { g.brush(hex('#59763F'), { pat: PAT.thatch }); for (const [x, z, w] of [[-0.45, 0.04, 0.42], [0, -0.05, 0.5], [0.45, 0.03, 0.42]]) g.lathe(x, 0, z, [w * 0.56, 0, w * 0.46, 0.1, 0, 0.16], 5); g.brush([240, 240, 240], { slot: 1 }); for (let i = 0; i < 9; i++) { const x = -0.56 + i * 0.14, z = (i * 3 % 5 - 2) * 0.09, y = 0.13 + (i % 2) * 0.03; g.quad([x - 0.05, y, z + 0.05], [x + 0.05, y, z + 0.05], [x + 0.05, y + 0.05, z - 0.04], [x - 0.05, y + 0.05, z - 0.04], true); }; }, h: 0.3 });
  P('baluster', (g) => { g.brush(hex('#E9E0CC'), { pat: PAT.plaster }); g.lathe(0, 0, 0, [0.085, 0, 0.05, 0.09, 0.095, 0.28, 0.05, 0.52, 0.075, 0.72], 7); }, { far: (g) => { g.brush(hex('#D9D0BC')); g.lathe(0, 0, 0, [0.06, 0, 0.085, 0.28, 0.06, 0.72], 3); }, dot: (g) => { g.brush(hex('#D9D0BC')); g.box(0, 0, 0, 0.12, 0.72, 0.02, { skip: 'tb' }); }, ao: 0, h: 0.72 });
  const kiosk = (key: string, top: (g: Geo) => void) => (g: Geo) => { // painted timber pavilion, hatch towards +Z, sign on all four sides
    const W = 2.6, D = 2.2, H = 2.35; g.brush(CONC); g.box(0, -0.25, 0, W + 0.3, 0.35, D + 0.3);
    g.brush([255, 255, 255], { slot: 1, pat: PAT.wood }); g.box(0, 0.1, -D / 2 + 0.04, W, H, 0.08, { ao: 0.2 }); for (const q of [-1, 1]) { g.box(q * (W / 2 - 0.04), 0.1, 0, 0.08, 0.95, D, { ao: 0.2 }); g.box(q * (W / 2 - 0.04), 2.0, 0, 0.08, 0.45, D); for (const z of [-1, 1]) g.box(q * (W / 2 - 0.05), 0.1, z * (D / 2 - 0.05), 0.1, H, 0.1); } g.box(0, 0.1, D / 2 - 0.04, W, 0.95, 0.08, { ao: 0.2 }); g.box(0, 2.0, D / 2 - 0.04, W, 0.45, 0.08);
    g.brush(WHITEP); for (let i = 0; i < 9; i++) g.box(-W / 2 + 0.16 + i * 0.285, 0.14, D / 2 + 0.006, 0.03, 0.88, 0.02, { skip: 'tb' }); g.brush(hex('#5E7276'), { gloss: 0.9 }); for (const q of [-1, 1]) g.box(q * (W / 2 - 0.05), 1.05, 0, 0.03, 0.95, D - 0.2);
    wood(g); g.box(0, 1.05, D / 2 + 0.12, W - 0.1, 0.05, 0.4); g.brush(hex('#6b5f50')); g.box(0, 0.11, 0, W - 0.2, 0.02, D - 0.2); g.brush(hex('#FFD79A'), { glow: 0.9 }); g.box(0, 2.3, 0, 1.4, 0.05, 0.12);
    wood(g, WOODD); g.box(0, 1.5, -D / 2 + 0.2, W - 0.4, 0.03, 0.22); const bot = ['#4F8F5A', '#B5702F', '#E2B93B', '#C23B2C', '#7FC0D8']; for (let i = 0; i < 11; i++) { g.brush(hex(bot[i * 7 % 5]), { gloss: 0.6 }); g.lathe(-1 + i * 0.2, 1.53, -D / 2 + 0.2, [0.045, 0, 0.045, 0.18, 0.018, 0.24, 0.018, 0.3], 6); }
    g.brush(hex('#8C9196'), { pat: PAT.metal, gloss: 0.3 }); const e = 0.28, A = [[-W / 2 - e, H + 0.1, D / 2 + e], [W / 2 + e, H + 0.1, D / 2 + e], [W / 2 + e, H + 0.1, -D / 2 - e], [-W / 2 - e, H + 0.1, -D / 2 - e]]; g.box(0, H + 0.06, 0, W + 2 * e, 0.05, D + 2 * e); for (let i = 0; i < 4; i++) g.quad(A[i], A[(i + 1) % 4], [0.001, H + 0.75, 0], [0, H + 0.75, 0]);
    awning(g, W + 0.1, 1.15, 2.42, 0.34, D / 2); for (const a of [0, 1, 2, 3]) g.at(0, 0, 0, a * Math.PI / 2, () => sign(g, key, 0, 2.02 + (a ? 0 : 0.42), a % 2 ? W / 2 + 0.03 : D / 2 + (a ? 0.03 : 0.3), 1.9, 0.4, { back: a === 0 })); g.at(0, H + 0.68, 0, 0, () => top(g)); };
  const kioskFar = (g: Geo) => { g.brush([255, 255, 255], { slot: 1 }); g.box(0, 0, 0, 2.6, 2.45, 2.2, { skip: 'b' }); g.brush(hex('#8C9196')); g.lathe(0, 2.45, 0, [1.95, 0, 0, 0.65], 4); g.brush([255, 255, 255], { slot: 1 }); g.quad([-1.3, 2.05, 2.2], [1.3, 2.05, 2.2], [1.3, 2.42, 1.1], [-1.3, 2.42, 1.1], true); g.brush(WHITEP); g.box(0, 1.1, 1.08, 2.2, 0.9, 0.06); };
  const KI = { far: kioskFar, solid: [2.7, 2.4] as [number, number], h: 2.6 };
  P('kiCorn', kiosk('menu:corn', (g) => { g.brush(hex('#E2B52F'), { gloss: 0.3, pat: PAT.thatch }); g.lathe(0, 0, 0, [0.02, 0, 0.17, 0.12, 0.19, 0.4, 0.13, 0.72, 0, 0.9], 14); g.brush(hex('#7C9A4A')); for (const a of S(5)) g.quad([Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05], [Math.cos(a + 0.9) * 0.14, 0.05, Math.sin(a + 0.9) * 0.14], [Math.cos(a) * 0.34, 0.5, Math.sin(a) * 0.34], [Math.cos(a - 0.9) * 0.14, 0.05, Math.sin(a - 0.9) * 0.14], true); }), KI);
  P('kiRaki', kiosk('menu:raki', (g) => { g.brush(hex('#C4402E'), { gloss: 0.5 }); g.at(0, 0.16, 0, 0.5, () => { for (let i = 0; i < 5; i++) g.sphere(0, 0.02, 0.3 - i * 0.17, 0.17 - i * 0.022, 10, 6, 0.75); for (const q of [-1, 1]) { g.quad([0, 0, -0.42], [q * 0.2, 0, -0.52], [q * 0.18, 0, -0.68], [0, 0, -0.6], true); g.tube([[q * 0.12, 0, 0.35], [q * 0.32, 0.06, 0.5], [q * 0.26, 0.1, 0.72]], 0.04, 6); g.sphere(q * 0.25, 0.11, 0.8, 0.1, 8, 6, 0.6); g.tube([[q * 0.05, 0.08, 0.42], [q * 0.2, 0.3, 0.75], [q * 0.34, 0.25, 1.05]], 0.012, 4); for (let k = 0; k < 3; k++) g.tube([[q * 0.12, 0, 0.2 - k * 0.14], [q * 0.3, 0.05, 0.22 - k * 0.17], [q * 0.4, -0.12, 0.2 - k * 0.2]], 0.018, 4); } }); }), KI);
  P('kiKvas', kiosk('menu:kvas', (g) => { g.brush(hex('#8A5A2B'), { gloss: 0.7 }); g.cyl(0, 0, 0, 0.2, 0.46, 14, 0.22); g.brush(hex('#F3EAD2')); g.sphere(0, 0.47, 0, 0.23, 12, 6, 0.42); g.brush(hex('#D9E6E4'), { gloss: 0.9 }); g.tube([[0.2, 0.38, 0], [0.38, 0.36, 0], [0.38, 0.12, 0], [0.2, 0.1, 0]], 0.028, 7); }), KI);
  P('kiIce', kiosk('menu:ice', (g) => { g.brush(hex('#C99A5B'), { pat: PAT.thatch }); g.lathe(0, 0, 0, [0.02, 0, 0.17, 0.48], 12); g.brush(hex('#F4EDDD'), { gloss: 0.3 }); g.sphere(0, 0.55, 0, 0.2, 12, 8); g.brush(hex('#E2A3A8'), { gloss: 0.3 }); g.sphere(0.03, 0.78, 0.02, 0.16, 12, 8); }), KI);

  P('lantern', (g) => lantern(g), { solid: 0.12, h: 4, ao: 0, far: (g) => { g.brush(hex('#22302B')); g.cyl(0, 0, 0, 0.05, 3.7, 3); g.brush(hex('#FFD9A0'), { glow: 1 }); g.sphere(0, 3.8, 0, 0.22, 6, 4); } });
  return (lib = L);

  function sandwich(g: Geo, key: string) { for (const s of [0, Math.PI]) g.at(0, 0, 0, s, () => g.at(0, 0.02, 0.24, 0, () => { wood(g, WOODD); g.box(0, 0, -0.02, 0.62, 0.95, 0.025); sign(g, key, 0, 0.1, -0.004, 0.56, 0.78, { back: false }); }, -0.2)); }
}
