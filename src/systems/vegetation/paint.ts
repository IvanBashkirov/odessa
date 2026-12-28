// Hand-painted (in code) leaf cards and bark, drawn with a 2D canvas inside the generator worker.
import { mulberry32, type Rng } from '../../shared/rng';
import { BARK, LEAF, LAYERS, LAYER_SIZE as N, type BarkName, type LeafName } from './layers';

type C2D = OffscreenCanvasRenderingContext2D;
type RGB = [number, number, number];
const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: RGB, k: number): RGB => [Math.min(255, a[0] * k), Math.min(255, a[1] * k), Math.min(255, a[2] * k)];

// ───────────────────────────── leaf outlines: unit leaf, base at (0,0), tip at (0,-1)
type Outline = (g: C2D) => void;
const oval = (w: number, belly = 0.5): Outline => (g) => {
  g.moveTo(0, 0); g.bezierCurveTo(w, -belly * 0.35, w * 0.95, -belly * 1.5, 0, -1); g.bezierCurveTo(-w * 0.95, -belly * 1.5, -w, -belly * 0.35, 0, 0);
};
const heart = (w: number): Outline => (g) => {
  g.moveTo(0, -0.08); g.bezierCurveTo(w * 0.5, 0.12, w * 1.25, -0.2, w * 0.85, -0.55); g.quadraticCurveTo(w * 0.35, -0.82, 0, -1);
  g.quadraticCurveTo(-w * 0.35, -0.82, -w * 0.85, -0.55); g.bezierCurveTo(-w * 1.25, -0.2, -w * 0.5, 0.12, 0, -0.08);
};
const lobed = (pts: [number, number][]): Outline => (g) => {
  g.moveTo(0, 0); for (const [x, y] of pts) g.lineTo(x, y); for (let i = pts.length - 1; i >= 0; i--) g.lineTo(-pts[i][0], pts[i][1]); g.closePath();
};
const planeLeaf = lobed([[0.2, 0.06], [0.52, -0.02], [0.44, -0.18], [0.7, -0.34], [0.62, -0.42], [0.66, -0.58], [0.4, -0.52], [0.3, -0.56], [0.24, -0.76], [0.12, -0.84], [0, -1]]);
const mapleLeaf = lobed([[0.16, 0.05], [0.5, 0.06], [0.4, -0.12], [0.74, -0.26], [0.6, -0.36], [0.72, -0.62], [0.46, -0.52], [0.26, -0.5], [0.3, -0.78], [0.14, -0.76], [0, -1]]);
const oakLeaf = lobed([[0.1, -0.1], [0.24, -0.18], [0.16, -0.3], [0.34, -0.4], [0.22, -0.52], [0.38, -0.64], [0.24, -0.74], [0.26, -0.88], [0.1, -0.97], [0, -1]]);
const silverLeaf = lobed([[0.25, -0.02], [0.42, -0.2], [0.34, -0.34], [0.46, -0.5], [0.28, -0.62], [0.24, -0.8], [0, -1]]);
const grapeLeaf = lobed([[0.14, 0.1], [0.46, 0.06], [0.58, -0.14], [0.5, -0.26], [0.68, -0.44], [0.52, -0.58], [0.34, -0.56], [0.3, -0.78], [0.12, -0.86], [0, -1]]);
const triLeaf = lobed([[0.2, 0.03], [0.46, -0.1], [0.5, -0.24], [0.3, -0.58], [0.12, -0.84], [0, -1]]);

interface LeafStyle { outline: Outline; back: RGB; front: RGB; vein?: number; stem?: number }

function leaf(g: C2D, r: Rng, st: LeafStyle, x: number, y: number, ang: number, len: number, depth: number) {
  // depth 0 = back/shadow, 1 = front/lit
  const squash = 0.62 + r() * 0.38; // foreshortening
  const m0 = mix(st.back, st.front, Math.min(1, Math.max(0, depth + (r() - 0.5) * 0.5))), lum = m0[0] * 0.3 + m0[1] * 0.59 + m0[2] * 0.11;
  const base = mul(mix(m0, [lum * 1.02, lum, lum * 0.92], 0.2), 0.86 + r() * 0.16);
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(len * squash * (r() < 0.5 ? -1 : 1), len);
  if (st.stem) { g.strokeStyle = css(mul(base, 0.8)); g.lineWidth = 0.035; g.beginPath(); g.moveTo(0, st.stem); g.lineTo(0, 0); g.stroke(); }
  g.beginPath(); st.outline(g); g.fillStyle = css(base); g.fill();
  g.save(); g.clip();
  // folded along the midrib: one half catches the light
  g.fillStyle = css(mul(base, 1.17), 0.75); g.fillRect(0, -1.1, 1.2, 1.4);
  g.fillStyle = css(mul(base, 0.8), 0.35); g.fillRect(-1.2, -0.35, 2.4, 0.6);
  if (st.vein !== 0) {
    g.strokeStyle = css(mix(base, [235, 240, 190], 0.38), 0.75); g.lineWidth = 0.028;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -0.95); g.stroke();
    if ((st.vein ?? 1) > 0 && len > 36) { g.lineWidth = 0.016; g.beginPath(); for (let i = 1; i < 5; i++) { const v = -i * 0.18; g.moveTo(0, v); g.lineTo(0.42, v - 0.2); g.moveTo(0, v); g.lineTo(-0.42, v - 0.2); } g.stroke(); }
  }
  g.restore(); g.restore();
}

/** a compound pinnate leaf (acacia, sophora, walnut) */
function pinnate(g: C2D, r: Rng, st: LeafStyle, x: number, y: number, ang: number, len: number, pairs: number, lw: number, depth: number, droop = 0.3) {
  const cx = Math.sin(ang), cy = -Math.cos(ang);
  const bend = (r() - 0.5) * 0.7 + droop * Math.sign(cx || 1);
  let px = x, py = y, a = ang;
  const step = len / pairs;
  g.strokeStyle = css(mul(st.back, 0.95)); g.lineWidth = Math.max(1.1, len * 0.014); g.beginPath(); g.moveTo(x, y);
  const pts: [number, number, number][] = [];
  for (let i = 0; i < pairs; i++) { a += bend / pairs; px += Math.sin(a) * step; py -= Math.cos(a) * step; pts.push([px, py, a]); g.lineTo(px, py); }
  g.stroke(); void cy;
  for (let i = 0; i < pts.length; i++) {
    const [lx, ly, la] = pts[i]; const k = 0.75 + 0.25 * Math.sin((i / pts.length) * Math.PI);
    for (const s of [-1, 1]) leaf(g, r, st, lx, ly, la + s * (1.15 + (r() - 0.5) * 0.25), lw * k, depth);
  }
  const [lx, ly, la] = pts[pts.length - 1]; leaf(g, r, st, lx, ly, la, lw, depth);
}

/** seven-fingered chestnut leaf */
function palmate(g: C2D, r: Rng, st: LeafStyle, x: number, y: number, ang: number, len: number, depth: number, fingers = 7) {
  for (let i = 0; i < fingers; i++) {
    const t = i / (fingers - 1) - 0.5; const k = 1 - Math.abs(t) * 0.85;
    leaf(g, r, st, x, y, ang + t * 3.5, len * k, depth);
  }
}

interface Sprig { twig: RGB; spread: number; sides: number; layers: number; put(g: C2D, r: Rng, x: number, y: number, ang: number, depth: number): void; along: number; reach?: number; /** 0..1: share of side twigs and second leaves left out, so sky shows between the twigs */ open?: number }

/** a leafy twig growing from the bottom centre, filling a ragged disc */
function sprig(g: C2D, r: Rng, s: Sprig) {
  const reach = s.reach ?? 0.42, open = s.open ?? 0;
  for (let L = 0; L < s.layers; L++) {
    const depth = s.layers === 1 ? 0.6 : L / (s.layers - 1);
    const twigs: [number, number, number, number][] = []; // x,y,ang,len
    const mainLen = N * (0.8 - 0.06 * L);
    let x = N * (0.5 + (r() - 0.5) * 0.06), y = N * 0.985, a = (r() - 0.5) * 0.3;
    const steps = s.sides;
    g.strokeStyle = css(mul(s.twig, 0.7 + depth * 0.5)); g.lineCap = 'round';
    for (let i = 0; i < steps; i++) {
      const st = mainLen / steps; const nx = x + Math.sin(a) * st, ny = y - Math.cos(a) * st;
      g.lineWidth = 7 * (1 - i / steps) + 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny; a += (r() - 0.5) * 0.3;
      const t = (i + 1) / steps; const side = i % 2 ? 1 : -1;
      const len = N * reach * (0.55 + 0.6 * Math.sin(Math.min(1, t * 1.05) * Math.PI)) * (0.8 + r() * 0.35) * (open ? 0.62 + 0.55 * r() : 1);
      if (!open || r() > open * 0.35) twigs.push([x, y, a + side * (s.spread * (0.8 + r() * 0.4)), len]);
      if (r() < 0.65 * (1 - open * 0.6)) twigs.push([x, y, a - side * (s.spread * (0.8 + r() * 0.5)), len * 0.7]);
    }
    twigs.push([x, y, a, N * 0.09]);
    for (const [tx, ty, ta, tl] of twigs) {
      const n = Math.max(1, Math.round(tl / s.along)); let px = tx, py = ty, an = ta;
      g.lineWidth = 2; g.strokeStyle = css(mul(s.twig, 0.75 + depth * 0.5)); g.beginPath(); g.moveTo(px, py);
      const at: [number, number, number][] = [];
      for (let i = 0; i < n; i++) { an += (r() - 0.5) * 0.35; px += Math.sin(an) * tl / n; py -= Math.cos(an) * tl / n; g.lineTo(px, py); at.push([px, py, an]); }
      g.stroke();
      at.forEach(([ax, ay, aa], i) => {
        const inb = (v: number) => v > N * 0.09 && v < N * 0.91; if (!inb(ax) || ay < N * 0.09) return;
        s.put(g, r, ax, ay, aa + (i % 2 ? 1 : -1) * (0.5 + r() * 0.7), depth * (0.75 + r() * 0.3));
        if (r() < 0.55 * (1 - open * 0.7)) s.put(g, r, ax, ay, aa + (i % 2 ? -1 : 1) * (0.4 + r() * 0.9), depth);
      });
    }
  }
}

const twigBrown = hex('#6b5a45');
function simple(outline: Outline, back: string, front: string, len: number, o: Partial<Sprig> & { vein?: number; twigC?: string } = {}): (g: C2D, r: Rng) => void {
  const st: LeafStyle = { outline, back: hex(back), front: hex(front), vein: o.vein ?? 1, stem: 0.22 };
  return (g, r) => sprig(g, r, { twig: o.twigC ? hex(o.twigC) : twigBrown, spread: o.spread ?? 0.95, sides: o.sides ?? 7, layers: o.layers ?? 3, along: o.along ?? len * 0.62, reach: o.reach, open: o.open,
    put: (g2, r2, x, y, a, d) => leaf(g2, r2, st, x, y, a, len * (0.75 + r2() * 0.4), d) });
}

/** needles radiating from shoots */
function needles(back: string, front: string, needleLen: number, o: { shoots: number; dens: number; width: number; twig: string; up?: number; from?: number; layers?: number }): (g: C2D, r: Rng) => void {
  const b = hex(back), f = hex(front), tw = hex(o.twig);
  return (g, r) => {
    const LN = o.layers ?? 3;
    for (let L = 0; L < LN; L++) for (let i = 0; i < o.shoots; i++) {
      const t = i / (o.shoots - 1) - 0.5; const a = t * 2.5 + (r() - 0.5) * 0.3; const len = N * (0.82 - Math.abs(t) * 0.55) * (0.72 + 0.28 * r());
      let x = N * 0.5, y = N * 0.97; let an = a * 0.75; const n = 26;
      for (let k = 0; k < n; k++) {
        const nx = x + Math.sin(an) * len / n, ny = y - Math.cos(an) * len / n; an += (-an * (o.up ?? 0.02)) + (r() - 0.5) * 0.06;
        g.strokeStyle = css(mul(tw, 0.7 + L * 0.15)); g.lineWidth = 4.5 * (1 - k / n) + 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        if (k > (o.from ?? 6)) for (let q = 0; q < o.dens; q++) {
          const s = r() < 0.5 ? -1 : 1; const na = an + s * (0.25 + r() * 0.95); const nl = needleLen * (0.7 + r() * 0.5);
          const ex = nx + Math.sin(na) * nl, ey = ny - Math.cos(na) * nl; if (ex < 8 || ex > N - 8 || ey < 8) continue;
          g.strokeStyle = css(mul(mix(b, f, Math.min(1, (L * 1.2) / LN + r() * 0.4)), 0.9 + r() * 0.2)); g.lineWidth = o.width * (0.8 + r() * 0.5);
          g.beginPath(); g.moveTo(nx, ny); g.quadraticCurveTo(nx + Math.sin(na - s * 0.15) * nl * 0.5, ny - Math.cos(na - s * 0.15) * nl * 0.5, ex, ey); g.stroke();
        }
        x = nx; y = ny;
      }
    }
  };
}

function flowersOver(base: (g: C2D, r: Rng) => void, cols: string[], n: number, rad: number, petals: number, y0 = 0.1, y1 = 0.75, heartC = '#e8c75a'): (g: C2D, r: Rng) => void {
  return (g, r) => {
    base(g, r);
    for (let i = 0; i < n; i++) {
      const x = N * (0.12 + r() * 0.76), y = N * (y0 + r() * (y1 - y0)), c = hex(cols[Math.floor(r() * cols.length)]), q = rad * (0.7 + r() * 0.5), sq = 0.6 + r() * 0.4;
      g.save(); g.translate(x, y); g.rotate(r() * 6); g.scale(1, sq);
      for (let ring = 0; ring < 2; ring++) for (let p = 0; p < petals; p++) {
        const a = (p + ring * 0.5) / petals * 6.283; g.fillStyle = css(mul(c, (ring ? 1.08 : 0.86) + r() * 0.1));
        g.beginPath(); g.ellipse(Math.cos(a) * q * (0.55 - ring * 0.25), Math.sin(a) * q * (0.55 - ring * 0.25), q * 0.46, q * 0.36, a, 0, 6.283); g.fill();
      }
      g.fillStyle = css(hex(heartC)); g.beginPath(); g.arc(0, 0, q * 0.16, 0, 6.283); g.fill(); g.restore();
    }
  };
}

function blades(back: string, front: string, n: number, w: number, o: { head?: string; bend: number; h: number }): (g: C2D, r: Rng) => void {
  return (g, r) => {
    const b = hex(back), f = hex(front);
    for (let i = 0; i < n; i++) {
      const d = i / n, x0 = N * (0.18 + r() * 0.64), h = N * o.h * (0.6 + r() * 0.4), bend = (r() - 0.5) * o.bend * N + (x0 - N / 2) * 0.35;
      const tip = Math.min(N * 0.95, Math.max(N * 0.05, x0 + bend)); const c = mul(mix(b, f, d * 0.8 + r() * 0.2), 0.9 + r() * 0.2);
      g.fillStyle = css(c); g.beginPath(); g.moveTo(x0 - w, N); g.quadraticCurveTo(x0 - w * 0.6 + bend * 0.2, N - h * 0.6, tip, N - h); g.quadraticCurveTo(x0 + w * 0.9 + bend * 0.2, N - h * 0.6, x0 + w, N); g.fill();
      if (o.head && r() < 0.45) { const hc = hex(o.head); for (let k = 0; k < 26; k++) { g.fillStyle = css(mul(hc, 0.75 + r() * 0.45), 0.95); g.beginPath(); g.ellipse(tip + (r() - 0.5) * 20, N - h + (r() - 0.25) * 74, 3.2, 8, (r() - 0.5) * 1.1, 0, 6.3); g.fill(); } }
    }
  };
}

const pinn = (back: string, front: string, len: number, pairs: number, lw: number, outline: Outline, along: number, layers = 3, open = 0) => (g: C2D, r: Rng) => {
  const st: LeafStyle = { outline, back: hex(back), front: hex(front), vein: -1 };
  sprig(g, r, { twig: hex('#5e5040'), spread: 0.95, sides: 6, layers, along, reach: 0.38, open, put: (g2, r2, x, y, a, d) => pinnate(g2, r2, st, x, y, a, len * (0.75 + r2() * 0.4), pairs, lw, d) });
};

const LEAVES: Record<LeafName, (g: C2D, r: Rng) => void> = {
  plane: simple(planeLeaf, '#43602f', '#8caa58', 54, { along: 40, sides: 6, layers: 2, reach: 0.5, open: 0.9 }),
  plane2: simple(planeLeaf, '#4b6a34', '#9ab765', 49, { along: 38, sides: 7, layers: 2, reach: 0.48, open: 1 }),
  acacia: pinn('#567236', '#a3bf6c', 72, 8, 14, oval(0.44), 50, 2),
  acacia2: pinn('#5c7a3a', '#afc977', 66, 7, 13.5, oval(0.44), 50, 2),
  chestnut: (g, r) => { const st: LeafStyle = { outline: oval(0.3, 0.75), back: hex('#365426'), front: hex('#6f9446') };
    sprig(g, r, { twig: twigBrown, spread: 1.0, sides: 6, layers: 2, along: 62, reach: 0.46, open: 0.8, put: (g2, r2, x, y, a, d) => palmate(g2, r2, st, x, y, a, 43 * (0.8 + r2() * 0.35), d) }); },
  linden: simple(heart(0.62), '#48682e', '#92b357', 38, { along: 27, sides: 7, layers: 2, reach: 0.46, open: 0.8 }),
  sophora: pinn('#3f5f2e', '#7b9d50', 70, 7, 16, oval(0.38, 0.42), 48, 2, 0.5),
  maple: simple(mapleLeaf, '#446428', '#8fae4a', 50, { along: 38, sides: 6, layers: 2, reach: 0.48, open: 0.9 }),
  poplar: simple(triLeaf, '#45632e', '#8cab55', 36, { along: 26, sides: 9, layers: 2, spread: 0.7, reach: 0.44, open: 0.7 }),
  silverPoplar: simple(silverLeaf, '#5f7a55', '#c3cfb4', 40, { along: 30, sides: 7, layers: 2, vein: -1, reach: 0.46, open: 0.7 }),
  willow: (g, r) => { // hanging withes, painted upside down: base of the card is the top of the strand
    const st: LeafStyle = { outline: oval(0.13), back: hex('#5e7c37'), front: hex('#adc36c'), vein: -1 };
    for (let i = 0; i < 26; i++) { let x = N * (0.1 + 0.8 * r()), y = N * 0.99, a = (r() - 0.5) * 0.25; const len = N * (0.6 + 0.36 * r()), n = 26, d = i / 26;
      for (let k = 0; k < n; k++) { const nx = x + Math.sin(a) * len / n, ny = y - Math.cos(a) * len / n; g.strokeStyle = css(hex('#8a8a4c')); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        x = nx; y = ny; a += (r() - 0.5) * 0.1; if (x > 20 && x < N - 20 && y > 30) leaf(g, r, st, x, y, a + (k % 2 ? 1 : -1) * (0.35 + r() * 0.3), 44 * (0.8 + r() * 0.3), d); } } },
  birch: simple(oval(0.5, 0.35), '#5a7a35', '#a9c465', 32, { along: 28, sides: 8, layers: 2, open: 0.5 }),
  pine: needles('#26422c', '#5f8150', 56, { shoots: 6, dens: 7, width: 2.9, twig: '#6e5440', from: 12, layers: 2 }),
  umbrellaPine: needles('#2f4d2e', '#7a9a58', 56, { shoots: 7, dens: 8, width: 2.9, twig: '#6e5440', up: 0.05, from: 12, layers: 2 }),
  thuja: (g, r) => { const b = hex('#2f4d2c'), f = hex('#6e9150');
    for (let L = 0; L < 3; L++) for (let i = 0; i < 11; i++) { const a0 = (i / 10 - 0.5) * 1.5; let x = N * (0.5 + (i / 10 - 0.5) * 0.4), y = N * 0.99, a = a0 * 0.7; const n = 24, len = N * (0.9 - Math.abs(a0) * 0.3) * (0.75 + r() * 0.25);
      for (let k = 0; k < n; k++) { x += Math.sin(a) * len / n; y -= Math.cos(a) * len / n; a *= 0.96; for (const s of [-1, 1]) { const l = 34 * (1 - k / n * 0.6) * (0.7 + r() * 0.5); g.strokeStyle = css(mul(mix(b, f, L * 0.35 + r() * 0.35), 0.9 + r() * 0.2)); g.lineWidth = 7 + r() * 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); const ex = Math.min(N - 9, Math.max(9, x + Math.sin(a + s * 0.6) * l)); g.lineTo(ex, Math.max(9, y - Math.cos(a + s * 0.6) * l)); g.stroke(); } } } },
  spruce: needles('#41625f', '#9dbab4', 34, { shoots: 9, dens: 12, width: 3.2, twig: '#6a5a4a' }),
  apricot: simple(heart(0.58), '#4b6b2c', '#97b552', 40, { layers: 2, along: 30, sides: 7, reach: 0.46, open: 0.7, twigC: '#6d4a3a' }),
  cherry: simple(oval(0.44, 0.45), '#3f5f2c', '#7ea04c', 42, { layers: 2, along: 30, sides: 7, reach: 0.46, open: 0.7, twigC: '#6d4638' }),
  walnut: pinn('#46662f', '#8fae54', 96, 3, 42, oval(0.42, 0.5), 70, 2, 0.7),
  mulberry: simple(heart(0.62), '#3f6129', '#83a64a', 48, { along: 34, sides: 7, layers: 2, reach: 0.46, open: 0.8 }),
  tamarisk: (g, r) => { const cols = ['#6f8a68', '#94a884', '#b9a3a0', '#d3a9ad'].map(hex);
    for (let i = 0; i < 46; i++) { let x = N * (0.5 + (r() - 0.5) * 0.25), y = N * 0.99, a = (r() - 0.5) * 1.5; const n = 40, len = N * (0.55 + r() * 0.4), c = cols[Math.min(3, Math.floor(r() * 4.2 * (0.55 + 0.45 * i / 46)))];
      for (let k = 0; k < n; k++) { x += Math.sin(a) * len / n; y -= Math.cos(a) * len / n; a += (r() - 0.5) * 0.12 + a * 0.02; if (x < 14 || x > N - 14 || y < 14) break; if (k > 5) { const w = 6 * (0.6 + r() * 0.7); g.fillStyle = css(mul(c, 0.82 + r() * 0.35)); g.beginPath(); g.ellipse(x + (r() - 0.5) * 9, y, w * 0.6, w, a + (r() - 0.5), 0, 6.3); g.fill(); } } } },
  oak: simple(oakLeaf, '#40602c', '#87a550', 46, { along: 32, sides: 7, layers: 2, reach: 0.46, open: 0.8 }),
  lilac: simple(heart(0.6), '#42643a', '#86a75f', 48, { along: 33, sides: 7, layers: 2, reach: 0.46, open: 0.6 }),
  privet: simple(oval(0.42, 0.42), '#3a5a2a', '#7a9c48', 38, { along: 22, sides: 10, layers: 4 }),
  scrub: simple(oval(0.42, 0.42), '#5f7146', '#a9b27c', 32, { along: 24, sides: 7, layers: 2, reach: 0.46, open: 0.5, twigC: '#7b6a55' }),
  undergrowth: simple(oval(0.5, 0.4), '#46662f', '#8fae57', 46, { along: 32, sides: 7, layers: 2, reach: 0.46, open: 0.5 }),
  reed: blades('#6f7a44', '#b7b67a', 44, 5.5, { head: '#9a7f5e', bend: 0.22, h: 0.95 }),
  rose: flowersOver(simple(oval(0.5, 0.45), '#375427', '#6f8f45', 46, { along: 32, sides: 7 }), ['#c2283a', '#d85a6e', '#f0d6cf', '#e8a24c'], 9, 34, 7, 0.08, 0.6, '#d9a24a'),
  ivy: simple(grapeLeaf, '#3f6229', '#86a94c', 58, { along: 40, sides: 8, layers: 3 }),
  grape: simple(grapeLeaf, '#4c6c2b', '#a2bd56', 72, { along: 52, sides: 7, layers: 2 }),
  canna: (g, r) => { const st: LeafStyle = { outline: oval(0.3, 0.55), back: hex('#41622f'), front: hex('#83a552'), vein: 1 };
    for (let i = 0; i < 9; i++) leaf(g, r, st, N * (0.4 + r() * 0.2), N * (0.98 - i * 0.055), (i % 2 ? 1 : -1) * (0.3 + r() * 0.5), 235, i / 9);
    for (let i = 0; i < 9; i++) { g.fillStyle = css(mul(hex(i % 3 ? '#d43a22' : '#ec7a2c'), 0.85 + r() * 0.3)); g.beginPath(); g.ellipse(N * (0.5 + (r() - 0.5) * 0.2), N * (0.06 + r() * 0.2), 17, 30, (r() - 0.5) * 1.5, 0, 6.3); g.fill(); } },
  petunia: flowersOver(simple(oval(0.5, 0.45), '#466530', '#84a354', 40, { along: 36, sides: 7 }), ['#c9307c', '#f1e9ee', '#8a4bb0', '#e277a8'], 26, 32, 5, 0.06, 0.8, '#f4eecb'),
  marigold: flowersOver(simple(oval(0.22, 0.45), '#3f5f2c', '#6f9040', 44, { along: 32, sides: 7 }), ['#e88a1c', '#f2b52c', '#cf5a1c'], 24, 28, 9, 0.06, 0.75, '#c96a18'),
  salvia: (g, r) => { simple(oval(0.42, 0.45), '#39582c', '#6c8f48', 50, { along: 36, sides: 6, reach: 0.34 })(g, r);
    for (let i = 0; i < 12; i++) { const x = N * (0.14 + r() * 0.72), y0 = N * (0.05 + r() * 0.2); for (let k = 0; k < 16; k++) { g.fillStyle = css(mul(hex('#c92a22'), 0.75 + r() * 0.45)); g.beginPath(); g.ellipse(x + (r() - 0.5) * 24 * (0.3 + k / 16), y0 + k * 11, 6, 10, (r() - 0.5) * 1.6, 0, 6.3); g.fill(); } } },
  oleaster: simple(oval(0.2, 0.5), '#76866a', '#c0c9ae', 44, { along: 26, sides: 8, layers: 2, vein: -1, open: 0.5, twigC: '#6a4a3c' }),
  grass: blades('#64774a', '#a3b077', 64, 2.8, { bend: 0.42, h: 0.88 }),
  grassDry: blades('#9a9468', '#d2c79c', 46, 2.2, { bend: 0.62, h: 0.95 }),
};

// ───────────────────────────── bark: tileable value noise → colour + height
function noiseTile(seed: number) {
  const P = 256; const perm = new Float32Array(P * P); const r = mulberry32(seed); for (let i = 0; i < perm.length; i++) perm[i] = r();
  return (x: number, y: number, px: number, py: number) => { // px,py = integer period
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const at = (a: number, b: number) => perm[(((b % py) + py) % py) * P + (((a % px) + px) % px)];
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
type BarkFn = (u: number, v: number, n: (x: number, y: number, px: number, py: number) => number) => [RGB, number];
const fbm = (n: ReturnType<typeof noiseTile>, u: number, v: number, fx: number, fy: number, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * n(u * fx + i * 7, v * fy + i * 3, fx, fy); t += a; a *= 0.5; fx *= 2; fy *= 2; } return s / t; };
const furrow = (dark: string, light: string, fx: number, fy: number, warp: number, sharp: number): BarkFn => {
  const d = hex(dark), l = hex(light);
  return (u, v, n) => {
    const w = (fbm(n, u, v, 3, 3, 3) - 0.5) * warp; const ridge = 1 - Math.abs(2 * n((u + w) * fx, v * fy, fx, fy) - 1); const r2 = 1 - Math.abs(2 * n((u - w) * fx * 2, v * fy * 2, fx * 2, fy * 2) - 1);
    let h = Math.pow(ridge * 0.65 + r2 * 0.35, sharp); h = Math.min(1, h * 1.25); const g = fbm(n, u, v, 16, 24, 3);
    return [mul(mix(d, l, h), 0.82 + g * 0.36), h * 0.85 + g * 0.15];
  };
};
const BARKS: Record<BarkName, BarkFn> = {
  // mottled camouflage: cream where the plates have just fallen, olive and grey where they are old
  plane: (u, v, n) => {
    const a = fbm(n, u, v, 8, 6, 4), b = fbm(n, u + 0.37, v + 0.21, 11, 8, 4), g = fbm(n, u, v, 32, 32, 2);
    const cream = hex('#d3ceb6'), tan = hex('#b7b095'), olive = hex('#949675'), grey = hex('#8b877a');
    let c = tan, h = 0.5; if (a > 0.54) { c = cream; h = 0.25; } else if (a < 0.44) { c = b > 0.5 ? olive : grey; h = 0.85; } else if (b > 0.6) { c = olive; h = 0.65; }
    return [mul(c, 0.86 + g * 0.24), h * 0.9 + g * 0.1];
  },
  acacia: furrow('#3a3027', '#8f7f6a', 7, 2, 0.16, 1.5),
  smooth: furrow('#575248', '#8f897b', 9, 3, 0.1, 0.8),
  poplar: furrow('#4c4a40', '#98957f', 8, 2, 0.12, 1.1),
  birch: (u, v, n) => { const g = fbm(n, u, v, 8, 24, 3); const m = n(u * 5, v * 26, 5, 26), m2 = fbm(n, u + 0.3, v, 3, 5, 3); const black = m > 0.8 || m2 > 0.68;
    return [mul(black ? hex('#3b3833') : hex('#e6e2d6'), 0.84 + g * 0.24), black ? 0.3 : 0.7]; },
  pine: (u, v, n) => { const w = (fbm(n, u, v, 4, 4, 3) - 0.5) * 0.2; const a = n((u + w) * 6, (v + w) * 5, 6, 5), b = n((u - w) * 12, v * 9, 12, 9); const e = Math.min(1, Math.abs(a - 0.5) * 5) * Math.min(1, Math.abs(b - 0.5) * 4 + 0.35); const g = fbm(n, u, v, 24, 24, 2);
    return [mul(mix(hex('#43332a'), mix(hex('#a8714e'), hex('#8c7868'), n(u * 4, v * 3, 4, 3)), e), 0.82 + g * 0.34), e]; },
  cherry: (u, v, n) => { const g = fbm(n, u, v, 6, 20, 3), l = n(u * 6, v * 30, 6, 30); const len = l > 0.76 ? 1 : 0; return [mul(mix(hex('#6b4a40'), hex('#a88a78'), len * 0.8), 0.78 + g * 0.4), 0.5 + len * 0.4]; },
  walnut: furrow('#5a5549', '#b0aa9a', 7, 2, 0.18, 1.0),
  soil: (u, v, n) => { const g = fbm(n, u, v, 6, 6, 5), s = n(u * 40, v * 40, 40, 40); return [mul(mix(hex('#5a4835'), hex('#8c7658'), g), 0.8 + s * 0.35), g]; },
};

export function paintLayer(i: number, out: Uint8Array) {
  if (i < BARK.length) {
    const fn = BARKS[BARK[i]], n = noiseTile(1000 + i * 17);
    for (let y = 0, p = 0; y < N; y++) for (let x = 0; x < N; x++, p += 4) { const [c, h] = fn(x / N, y / N, n); out[p] = c[0]; out[p + 1] = c[1]; out[p + 2] = c[2]; out[p + 3] = Math.max(0, Math.min(255, h * 255)); }
    return;
  }
  const cv = new OffscreenCanvas(N, N); const g = cv.getContext('2d', { willReadFrequently: true })!;
  LEAVES[LEAF[i - BARK.length]](g, mulberry32(77 + i * 131));
  const d = g.getImageData(0, 0, N, N).data;
  // fill transparent texels with the average leaf colour so mips do not bleed black
  let r = 0, gg = 0, b = 0, w = 0; for (let p = 0; p < d.length; p += 4) { const a = d[p + 3]; r += d[p] * a; gg += d[p + 1] * a; b += d[p + 2] * a; w += a; }
  r /= w || 1; gg /= w || 1; b /= w || 1;
  for (let y = 0, p = 0; y < N; y++) for (let x = 0; x < N; x++, p += 4) {
    const q = p; // v flipped at upload: row 0 = bottom of the card
    const s = ((N - 1 - y) * N + x) * 4, a = d[s + 3];
    if (a < 8) { out[q] = r; out[q + 1] = gg; out[q + 2] = b; out[q + 3] = 0; } else { out[q] = d[s]; out[q + 1] = d[s + 1]; out[q + 2] = d[s + 2]; out[q + 3] = a; }
  }
}
export { LAYERS };
