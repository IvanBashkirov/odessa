// Everything that is sold on Privoz, as procedural stall geometry.
// Stall frame: x along the counter (−w/2…w/2), +z towards the customers, y = 0 on the ground. Seller stands at z ≈ −1.15.
import { rngFor, type Rng } from '../../shared/rng';
import { Builder, lin, mixc, type Col, type V2 } from './builder';

const M = 'm';
type RGB = [number, number, number];
export interface TagSpec { x: number; y: number; z: number; tilt: number; ry: number; h: number; text: string; style?: string }
export interface StallKind {
  /** english tag used in the JSON: what is sold */
  goods: string; uk: string; ru: string;
  w: number; variants: number;
  tags: string[];
  build(b: Builder, q: number, r: Rng, tags: TagSpec[]): void;
}

// ───────────────────────────── small shapes
/** Ellipsoid (upper part only when full=false). Radii rx,ry,rz, turned by yaw, then rolled. */
export function blob(b: Builder, x: number, y: number, z: number, rx: number, ry: number, rz: number, col: Col, o: { yaw?: number; seg?: number; rings?: number; full?: boolean; top?: Col; stripe?: Col; tilt?: number } = {}) {
  const seg = o.seg ?? 6, rings = o.rings ?? 2, B = b.buf(M); const c0 = lin(col), c1 = o.top === undefined ? c0 : lin(o.top);
  const lo = o.full ? -Math.PI / 2 : -0.35; const ca = Math.cos(o.yaw ?? 0), sa = Math.sin(o.yaw ?? 0), ct = Math.cos(o.tilt ?? 0), st = Math.sin(o.tilt ?? 0);
  const put = (a: number, e: number, s: number) => {
    const ce = Math.cos(e), nx0 = ce * Math.cos(a), ny0 = Math.sin(e), nz0 = ce * Math.sin(a);
    let px = nx0 * rx, py = ny0 * ry; const pz = nz0 * rz; let nx = nx0 / rx, ny = ny0 / ry; const nz = nz0 / rz;
    [px, py] = [px * ct - py * st, px * st + py * ct]; [nx, ny] = [nx * ct - ny * st, nx * st + ny * ct];
    const t = (ny0 + 0.4) / 1.4, sh = 0.55 + 0.45 * Math.min(1, Math.max(0, t * 1.6));
    let c: RGB = [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
    if (o.stripe !== undefined && s % 2) c = [...lin(o.stripe)];
    c = [c[0] * sh, c[1] * sh, c[2] * sh];
    return b.vert(B, x + px * ca + pz * sa, y + py, z - px * sa + pz * ca, nx * ca + nz * sa, ny, -nx * sa + nz * ca, c, 0, 0);
  };
  const base = B.p.length / 3;
  for (let i = 0; i < rings; i++) for (let s = 0; s < seg; s++) put(s / seg * Math.PI * 2, lo + (Math.PI / 2 - lo) * i / rings, s);
  const top = put(0, Math.PI / 2, 0);
  for (let i = 0; i < rings - 1; i++) for (let s = 0; s < seg; s++) { const p = base + i * seg + s, n = base + i * seg + (s + 1) % seg; B.i.push(p, p + seg, n, n, p + seg, n + seg); }
  for (let s = 0; s < seg; s++) B.i.push(base + (rings - 1) * seg + s, top, base + (rings - 1) * seg + (s + 1) % seg);
}
/** Fish lying on its side. */
export function fish(b: Builder, x: number, y: number, z: number, L: number, yaw: number, back: Col, belly: Col, o: { h?: number; t?: number; tail?: Col } = {}) {
  const h = (o.h ?? 0.22) * L, t = (o.t ?? 0.1) * L; const B = b.buf(M); const ca = Math.cos(yaw), sa = Math.sin(yaw); const kb = lin(back), kl = lin(belly);
  const put = (px: number, py: number, pz: number, nx: number, ny: number, nz: number, c: RGB) => b.vert(B, x + px * ca + pz * sa, y + py, z - px * sa + pz * ca, nx * ca + nz * sa, ny, -nx * sa + nz * ca, c, 0, 0);
  const S: [number, number][] = [[-0.5, 0.1], [-0.4, 0.62], [-0.22, 1], [0.05, 0.92], [0.28, 0.42], [0.38, 0.2]]; const base = B.p.length / 3; const n = 5;
  for (const [sx, k] of S) for (let i = 0; i < n; i++) { const a = i / (n - 1) * Math.PI; const zz = Math.cos(a) * h / 2 * k, yy = Math.sin(a) * t * k; put(sx * L, yy, zz, sx * 0.4, Math.sin(a) * 2, Math.cos(a), i < 1 ? kl : i > 2 ? kb : [(kb[0] + kl[0]) / 2 * 1.15, (kb[1] + kl[1]) / 2 * 1.15, (kb[2] + kl[2]) / 2 * 1.2]); }
  for (let s = 0; s < S.length - 1; s++) for (let i = 0; i < n - 1; i++) { const p = base + s * n + i, q = p + n; B.i.push(p, q, p + 1, p + 1, q, q + 1); }
  const tc = o.tail ?? back;
  b.at(x, y, z, yaw, () => b.tri(M, tc, [0.36 * L, 0.012, 0], [0.5 * L, 0.012, h * 0.42], [0.5 * L, 0.012, -h * 0.42]));
}
export function leafBunch(b: Builder, x: number, y: number, z: number, h: number, sp: number, cols: Col[], r: Rng, n = 9, stem: Col = 0x9ab46a) {
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r() * 0.7, o = sp * (0.45 + 0.55 * r()), hh = h * (0.75 + 0.35 * r()); const c = cols[Math.floor(r() * cols.length)]; const w = sp * 0.42;
    const tx = x + Math.cos(a) * o, tz = z + Math.sin(a) * o, px = -Math.sin(a) * w, pz = Math.cos(a) * w; const mx = x + Math.cos(a) * o * 0.55, mz = z + Math.sin(a) * o * 0.55;
    b.quad(M, stem, [x, y, z], [mx + px, y + hh * 0.55, mz + pz], [tx, y + hh, tz], [mx - px, y + hh * 0.55, mz - pz], undefined, c);
    b.quad(M, stem, [x, y, z], [mx - px, y + hh * 0.55, mz - pz], [tx, y + hh, tz], [mx + px, y + hh * 0.55, mz + pz], undefined, c);
  }
}

// ───────────────────────────── produce that is heaped in crates
interface Prod { r: number; col: Col[]; top?: Col; shape?: 'ball' | 'long' | 'cone' | 'grape' | 'leaf' | 'melon'; len?: number; gloss?: number; sy?: number; cap?: Col }
export const PROD: Record<string, Prod> = {
  tomato: { r: 0.036, col: [0xc9281a, 0xd23a1f, 0xb81f18, 0xd8502a], gloss: 0.6 },
  mikado: { r: 0.05, col: [0xc4475a, 0xb83a50, 0xcf5a62], sy: 0.75, gloss: 0.5 },
  cream: { r: 0.028, col: [0xd1301c, 0xc42a1e], shape: 'long', len: 1.5, gloss: 0.6 },
  yellowtom: { r: 0.036, col: [0xe8a52a, 0xe0922a], gloss: 0.5 },
  cucumber: { r: 0.02, col: [0x3f6b2c, 0x4c7a34, 0x55833c], shape: 'long', len: 3.2, gloss: 0.2 },
  courgette: { r: 0.032, col: [0x8fae55, 0x7a9c48, 0xa7bd6b], shape: 'long', len: 3.4, gloss: 0.3 },
  aubergine: { r: 0.042, col: [0x2a1433, 0x331a3e, 0x241029], shape: 'long', len: 2.5, gloss: 0.95, cap: 0x5d7a3a },
  peppery: { r: 0.042, col: [0xe6c02c, 0xd9b52c, 0xcfc65a], sy: 1.15, gloss: 0.7, cap: 0x5a7d33 },
  pepperr: { r: 0.042, col: [0xb51f1a, 0xc9301e, 0xd4581f], sy: 1.15, gloss: 0.7, cap: 0x5a7d33 },
  pepperg: { r: 0.04, col: [0x9dba4a, 0x86a93e, 0xb8c46a], sy: 1.15, gloss: 0.7, cap: 0x5a7d33 },
  potato: { r: 0.04, col: [0xb8955f, 0xa88452, 0xc4a36c], sy: 0.75 },
  onion: { r: 0.036, col: [0xc07a34, 0xb06a2a, 0xcc8c46], gloss: 0.35 },
  redonion: { r: 0.036, col: [0x7a2546, 0x8a3052], gloss: 0.4 },
  carrot: { r: 0.02, col: [0xdc7424, 0xd06818, 0xe28434], shape: 'cone', len: 7 },
  beet: { r: 0.042, col: [0x5a1a2c, 0x6a2234, 0x4a1626] },
  garlic: { r: 0.027, col: [0xe9e2d2, 0xdcd0c4, 0xd9c6cc], sy: 0.8 },
  cabbage: { r: 0.1, col: [0xa9c47a, 0xb8cf8e, 0x9ab86a], top: 0xc9dba2 },
  apricot: { r: 0.024, col: [0xe99a3c, 0xe58a34, 0xefab50], top: 0xe07a3a },
  peach: { r: 0.036, col: [0xe8a04a, 0xe3b060, 0xe59450], top: 0xb8382c },
  nectarine: { r: 0.033, col: [0xd98a3a, 0xcc5a30], top: 0xa3221e, gloss: 0.5 },
  plum: { r: 0.022, col: [0x43294a, 0x523354, 0x5c4260], shape: 'long', len: 1.3 },
  cherry: { r: 0.0135, col: [0x6e0f18, 0x8a141c, 0x5a0c14], gloss: 0.9 },
  strawberry: { r: 0.017, col: [0xc4201e, 0xd32c22], gloss: 0.5 },
  blackberry: { r: 0.015, col: [0x231528, 0x2e1a34], gloss: 0.5 },
  raspberry: { r: 0.012, col: [0xb8304c, 0xc43a56] },
  grapeg: { r: 0.012, col: [0xb9c56a, 0xa9b95a, 0xc9cc7e], shape: 'grape', gloss: 0.5 },
  graped: { r: 0.012, col: [0x3a2148, 0x4a2a54, 0x2c1a3a], shape: 'grape', gloss: 0.4 },
  graper: { r: 0.012, col: [0x9a4a4a, 0xa85a50, 0x8a3c44], shape: 'grape', gloss: 0.4 },
  apple: { r: 0.038, col: [0xb9c24a, 0xc8b84a, 0xb03a26], top: 0xb8402a, gloss: 0.5 },
  applegreen: { r: 0.038, col: [0xa5bf4a, 0xb4c95a], gloss: 0.5 },
  pear: { r: 0.034, col: [0xc9b94e, 0xb9ae48], sy: 1.4, gloss: 0.3 },
  lemon: { r: 0.03, col: [0xe8cc3a, 0xe3c23a], shape: 'long', len: 1.35, gloss: 0.4 },
  corn: { r: 0.026, col: [0xe3c252, 0xa9bd62, 0x98b058], shape: 'long', len: 4 },
  walnut: { r: 0.018, col: [0xb08a58, 0xa07a4a] },
  fig: { r: 0.022, col: [0x4a3450, 0x5c4a48, 0x6a7a42], sy: 1.1 },
  dill: { r: 0.05, col: [0x4f7d32, 0x5d8c3a, 0x44702c], shape: 'leaf' },
};
const PRICE: Record<string, string[]> = {
  tomato: ['Помідор 30', 'Помидор свой 32', 'Свої! 35'], mikado: ['Мікадо 45 грн', 'Мікадо 50'], cream: ['Сливка 25'], yellowtom: ['Жовті 40'], cucumber: ['Огірок 35', 'Огурчики 35', 'Ніжинські 40'], courgette: ['Кабачок 20', 'Молоді 25'], aubergine: ['Синенькі 30', 'Синенькие 28', 'Синенькі 28'], peppery: ['Перець 35', 'Болгарський 38'], pepperr: ['Гогошари 40', 'Солодкий 42'], pepperg: ['На фарш 30'],
  potato: ['Картопля 18', 'Картошка 18', 'Розсипчаста 20'], onion: ['Цибуля 15', 'Лук 15'], redonion: ['Ялтинська 60'], carrot: ['Морква 22', 'Морковка 22'], beet: ['Буряк 17', 'На борщ 17'], garlic: ['Часник 120', 'Чеснок 120'], cabbage: ['Капуста 16', 'Молода 20'], apricot: ['Абрикос 55', 'Абрикоса 50'], peach: ['Персик 60', 'Персик — сахар! 65', 'Мед, а не персик!'], nectarine: ['Нектарин 70'], plum: ['Слива 35', 'Угорка 38'], cherry: ['Черешня 90', 'Черешня крупная 95'], strawberry: ['Полуниця 85', 'Клубника 85'], blackberry: ['Ожина 70'], raspberry: ['Малина 80'],
  grapeg: ['Аркадія 70', 'Кишмиш 90'], graped: ['Молдова 50', 'Ізабелла 45'], graper: ['Дамські пальчики 80'], apple: ['Яблука 25'], applegreen: ['Семеренко 28'], pear: ['Груша 45'], lemon: ['Лимон 65'], corn: ['Кукурудза 10 шт', 'Пшонка 10 шт'], fig: ['Інжир 100'], dill: ['Кріп 10'], walnut: ['Горіх 110'],
};
export function heap(b: Builder, name: string, w: number, d: number, q: number, r: Rng, h = 0.05) {
  const p = PROD[name]; b.gloss = p.gloss ?? 0.08; const one = () => p.col[Math.floor(r() * p.col.length)];
  if (q === 1) { // one little pyramid per handful of fruit: dark between them, light on top, so it reads as a heap and not as a cloth
    const st = Math.max(0.075, p.r * 2.1), nx = Math.max(3, Math.min(7, Math.round(w / st))), nz = Math.max(2, Math.min(4, Math.round(d / st))), B = b.buf(M), base = B.p.length / 3, up = Math.min(0.05, Math.max(0.028, p.r * 0.95));
    const top = (x: number, z: number) => h * (0.7 + 0.75 * (1 - Math.max(Math.abs(x / w), Math.abs(z / d)) * 2));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = w * (i / nx - 0.5), z = d * (j / nz - 0.5); b.vert(B, x, top(x, z), z, (i / nx - 0.5) * 0.8, 1, (j / nz - 0.5) * 0.8, lin(one(), 0.42), 0, 0); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = w * ((i + 0.5) / nx - 0.5) + (r() - 0.5) * 0.02, z = d * ((j + 0.5) / nz - 0.5) + (r() - 0.5) * 0.02, c = one(); const m = b.vert(B, x, top(x, z) + up * (0.8 + 0.4 * r()), z, (r() - 0.5) * 0.5, 1, 0.25 + (r() - 0.5) * 0.5, p.top !== undefined && r() < 0.5 ? mixc(c, p.top, 0.6) : lin(c, 1.05), 0, 0); const a = base + j * (nx + 1) + i, e = a + nx + 1; B.i.push(a, e, m, e, e + 1, m, e + 1, a + 1, m, a + 1, a, m); }
    b.gloss = 0; return;
  }
  if (q >= 1) {
    // bumpy mound with per-vertex colour — reads as a heap from a few metres
    const nx = q === 1 ? Math.max(4, Math.min(8, Math.round(w / 0.07))) : 1, nz = q === 1 ? 4 : 1; const B = b.buf(M); const base = B.p.length / 3; const amp = q === 1 ? Math.min(0.04, p.r * 0.8) : 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const e = Math.min(i, nx - i, j, nz - j) === 0 ? 0 : 1; const c = lin(one(), q === 1 ? (e ? 0.7 + 0.45 * r() : 0.5) : 0.85);
      b.vert(B, -w / 2 + w * i / nx, (q === 2 ? h : e * h * 1.5 + r() * amp), -d / 2 + d * j / nz, (r() - 0.5) * 1.1 * (q === 1 ? 1 : 0), 1, (r() - 0.5) * 1.1 * (q === 1 ? 1 : 0), c, 0, 0);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i; B.i.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    b.gloss = 0; return;
  }
  if (p.shape !== 'leaf') { // the body of the heap, so no crate bottom shows between the fruit
    const nx = 8, nz = 5, B = b.buf(M), base = B.p.length / 3; const grape = p.shape === 'grape'; const gl = b.gloss; if (grape) b.gloss = 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const X = i / nx - 0.5, Z = j / nz - 0.5; const e = 1 - Math.max(Math.abs(X), Math.abs(Z)) * 2; b.vert(B, X * w, h * (0.62 + 0.42 * Math.min(1, e * 1.4)) + (grape ? 0.02 * r() * e : 0), Z * d, 0, 1, 0, lin(one(), grape ? 0.3 + 0.25 * r() : 0.42), 0, 0); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i; B.i.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    b.gloss = gl;
  }
  if (p.shape === 'leaf') { const nx = Math.round(w / 0.1), nz = Math.max(2, Math.round(d / 0.12)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) leafBunch(b, -w / 2 + (i + 0.5) * w / nx, 0, -d / 2 + (j + 0.5) * d / nz, 0.2, 0.09, p.col, r, 6); b.gloss = 0; return; }
  if (p.shape === 'grape') {
    // an icosahedron without its underside, smooth normals: rounder than a lathe of the same 15 triangles
    const B = b.buf(M); const berry = (x: number, y: number, z: number, R: number, c: any) => { const o = B.p.length / 3, a0 = r() * 1.26; b.vert(B, x, y + R, z, 0, 1, 0, c, 0, 0);
      for (const [ny, off] of [[0.447, 0], [-0.447, 0.628]]) for (let q = 0; q < 5; q++) { const an = a0 + off + q * 1.2566, nx = Math.cos(an) * 0.894, nz = Math.sin(an) * 0.894; b.vert(B, x + nx * R, y + ny * R, z + nz * R, nx, ny, nz, c, 0, 0); }
      for (let q = 0; q < 5; q++) { const t = o + 1 + q, u = o + 1 + (q + 1) % 5, l = o + 6 + q, m = o + 6 + (q + 1) % 5; B.i.push(o, u, t, t, u, l, u, m, l); } };
    const nx = Math.max(2, Math.round(w / 0.105)), nz = Math.max(2, Math.round(d / 0.088));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const cx = -w / 2 + (i + 0.5) * w / nx, cz = -d / 2 + (j + 0.5) * d / nz, a = r() * 6.28, base = one();
      for (let k = 0; k < 11; k++) { const t = k / 11, rr = 0.046 * (1 - t * 0.75) * Math.sqrt(r()), an = r() * 6.28, al = (t - 0.45) * 0.13; berry(cx + Math.cos(a) * al + Math.cos(an) * rr, h * 1.02 + 0.03 * (1 - t) + 0.022 * r(), cz - Math.sin(a) * al + Math.sin(an) * rr, 0.0175, mixc(base, lin(one(), 0.75 + 0.5 * r()), 0.6)); } }
    for (let k = 0; k < 4; k++) { const x = (r() - 0.5) * w * 0.8, z = (r() - 0.5) * d * 0.8, a = r() * 6.28; b.at(x, h + 0.062, z, a, () => { blob(b, 0, 0, 0, 0.0085, 0.0045, 0.0045, 0xe0a81e, { seg: 5, rings: 2, full: true, stripe: 0x1c1612 }); blob(b, 0.011, 0.001, 0, 0.004, 0.004, 0.004, 0x1c1612, { seg: 4, rings: 1 }); for (const s of [-1, 1]) b.tri(M, 0xb9b4a4, [0.004, 0.004, 0], [-0.012, 0.009, s * 0.011], [-0.003, 0.008, s * 0.013]); }); } // wasps
    b.gloss = 0; return;
  }
  let sxs = 1; const L = (p.len ?? 1) * p.r, long = p.shape === 'long' || p.shape === 'cone'; const sx = long ? Math.max(L * 1.7, p.r * 2) : p.r * 1.95, sz = p.r * 1.8;
  const small = p.r < 0.02 && !long; if (small && p.r < 0.014) sxs = 1.22; const layers = small ? 1 : 2;
  for (let l = 0; l < layers; l++) {
    const ww = w - l * p.r * 3, dd = d - l * p.r * 2.4; const nx = Math.max(1, Math.floor(ww / (sx * sxs))), nz = Math.max(1, Math.floor(dd / (sz * sxs)));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (l && r() < 0.12) continue;
      const x = (i + 0.5 - nx / 2) * ww / nx + ((j % 2) - 0.5) * p.r * 0.5 + (r() - 0.5) * p.r * 0.4, z = (j + 0.5 - nz / 2) * dd / nz + (r() - 0.5) * p.r * 0.4;
      const mound = h * (0.75 + 0.5 * (1 - Math.max(Math.abs(x) / w, Math.abs(z) / d) * 2)); const y = mound + l * p.r * 1.25 - p.r * 0.2; const c = one();
      if (long) { const yaw = (r() - 0.5) * 0.5; blob(b, x, y, z, L, p.r, p.r, c, { yaw, seg: 6, rings: 2 }); if (p.cap !== undefined) blob(b, x + Math.cos(yaw) * L * 0.92, y, z - Math.sin(yaw) * L * 0.92, p.r * 0.45, p.r * 0.5, p.r * 0.5, p.cap, { seg: 4, rings: 1 }); }
      else { blob(b, x, y, z, p.r, p.r * (p.sy ?? 0.95), p.r, c, { seg: small ? 5 : p.r >= 0.034 ? 7 : 6, rings: p.r >= 0.034 ? 3 : 2, top: p.top !== undefined && r() < 0.75 ? mixc(c, p.top, 0.4 + 0.6 * r()) : undefined, yaw: r() * 3 }); if (p.cap !== undefined && l) blob(b, x, y + p.r * (p.sy ?? 1), z, p.r * 0.3, 0.012, p.r * 0.3, p.cap, { seg: 4, rings: 1 }); }
    }
  }
  b.gloss = 0;
}

// ───────────────────────────── furniture
const WOOD: Col[] = [0xb08d5f, 0xa27f52, 0xbc9a6c, 0x93734b];
export function crate(b: Builder, w: number, d: number, h: number, q: number, col: Col, fill: Col = 0x6b5638) {
  if (q === 2) { b.quad(M, col, [-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2]); return; }
  if (q === 1) { b.box(M, col, 0, 0, 0, w, h, d, 'bt'); return; }
  const n = 3, g = h / n; const t = 0.012;
  for (let i = 0; i < n; i++) { const y = i * g + 0.004; b.box(M, lin(col, 0.92 + 0.08 * i), 0, y, d / 2 - t / 2, w, g - 0.014, t, 'b'); b.box(M, col, 0, y, -d / 2 + t / 2, w, g - 0.014, t, 'b'); b.box(M, col, w / 2 - t / 2, y, 0, t, g - 0.014, d - 2 * t, 'bfk'); b.box(M, col, -w / 2 + t / 2, y, 0, t, g - 0.014, d - 2 * t, 'bfk'); }
  b.quad(M, fill, [-w / 2, h * 0.45, d / 2], [w / 2, h * 0.45, d / 2], [w / 2, h * 0.45, -d / 2], [-w / 2, h * 0.45, -d / 2]);
}
const CLOTH: Col[] = [0x4f7f62, 0x3f6f9a, 0xb5493a, 0xe6dcc4, 0x7a8f56, 0x9a6a86, 0xd9b26a];
function table(b: Builder, w: number, d: number, h: number, q: number, r: Rng, cloth?: Col) {
  if (cloth !== undefined) { // oilcloth skirt with folds
    if (q === 0) { const n = 18; for (let i = 0; i < n; i++) { const a = -w / 2 + w * i / n, e = a + w / n; const za = d / 2 + (i % 2 ? 0.02 : 0), ze = d / 2 + (i % 2 ? 0 : 0.02); b.quad(M, lin(cloth, 0.6), [a, 0.12, za], [e, 0.12, ze], [e, h, d / 2], [a, h, d / 2], undefined, cloth); } }
    else b.quad(M, lin(cloth, 0.6), [-w / 2, 0.12, d / 2], [w / 2, 0.12, d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2], undefined, cloth);
    b.quad(M, cloth, [-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]);
    for (const s of [-1, 1]) { const x = s * w / 2; const p = [[x, 0.12, d / 2 * s], [x, 0.12, -d / 2 * s], [x, h, -d / 2 * s], [x, h, d / 2 * s]]; b.quad(M, lin(cloth, 0.55), p[0], p[1], p[2], p[3], undefined, lin(cloth, 0.9)); }
    return;
  }
  const c = WOOD[Math.floor(r() * WOOD.length)];
  if (q === 2) { b.box(M, lin(c, 0.55), 0, 0, 0, w, h, d); return; }
  b.box(M, c, 0, h - 0.04, 0, w, 0.04, d, '');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(M, lin(c, 0.8), sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 0.06, h - 0.04, 0.06, 'bt', 0.6);
  if (q === 0) for (const sz of [-1, 1]) b.box(M, lin(c, 0.75), 0, 0.2, sz * (d / 2 - 0.06), w - 0.1, 0.05, 0.03, '');
}
let electronic = false; // set per stall variant
function scale(b: Builder, x: number, y: number, z: number) { // market dial scales, face to the customer
  if (electronic) { b.box(M, 0xe6e6e0, x, y, z, 0.34, 0.08, 0.3, 'b', 0.8); b.gloss = 0.75; b.box(M, 0xc9cdd0, x, y + 0.085, z, 0.32, 0.018, 0.27, ''); b.gloss = 0; b.bar(M, 0xd9d9d4, [x, y + 0.05, z - 0.14], [x, y + 0.42, z - 0.14], 0.035); b.box(M, 0xe6e6e0, x, y + 0.4, z - 0.14, 0.26, 0.13, 0.05, ''); b.gloss = 0.6; b.box(M, 0x1f2f26, x, y + 0.43, z - 0.113, 0.21, 0.07, 0.004, ''); b.gloss = 0; for (let i = 0; i < 4; i++) b.box(M, 0x6fe08a, x - 0.07 + i * 0.045, y + 0.445, z - 0.11, 0.022, 0.04, 0.003, ''); return; }
  b.box(M, 0xcfd3d2, x, y, z, 0.34, 0.1, 0.26, 'b', 0.7); b.gloss = 0.8;
  for (let i = 0; i < 4; i++) { const R = 0.034 - i * 0.006, X = x - 0.22 - (i % 2) * 0.03, Z = z + 0.1 - i * 0.075; b.lathe(M, i > 1 ? 0xb8923c : 0x3a3d40, X, y, Z, [[R, 0], [R, R * 1.7], [R * 0.4, R * 2], [R * 0.45, R * 2.5], [0, R * 2.8]], 9); } // iron and brass weights
  b.lathe(M, 0xc9cdd0, x, y + 0.13, z + 0.02, [[0.02, 0], [0.15, 0.015], [0.17, 0.035]], 12); b.lathe(M, 0xb9bdc0, x, y + 0.129, z + 0.02, [[0.17, 0.036], [0.15, 0.012], [0.0, 0.0]], 12); b.gloss = 0;
  b.box(M, 0x7f9aa8, x, y + 0.1, z - 0.12, 0.09, 0.26, 0.06);
  b.atE(x, y + 0.44, z - 0.07, Math.PI / 2, 0, 0, () => { b.cyl(M, 0x7f9aa8, 0, -0.05, 0, 0.17, 0.17, 0.1, 16); b.cyl(M, 0xf1eee2, 0, 0.05, 0, 0.15, 0.15, 0.004, 16); });
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; b.box(M, 0x2a2a2a, x + Math.cos(a) * 0.125, y + 0.435 + Math.sin(a) * 0.125, z - 0.013, 0.01, 0.018, 0.004); }
  b.atE(x, y + 0.44, z - 0.012, 0, 0, 0.6, () => b.box(M, 0xb0281f, 0, 0, 0, 0.012, 0.12, 0.004, ''));
}
function bags(b: Builder, x: number, y: number, z: number) { // roll of thin plastic bags on a hook
  b.bar(M, 0x777b7d, [x, y + 0.35, z], [x, y, z], 0.01); b.gloss = 0.4;
  for (let i = 0; i < 4; i++) b.atE(x, y - 0.32, z + (i - 1.5) * 0.02, 0, 0.25 * (i - 1.5), 0, () => { const c = lin([0x9fc4d8, 0xe6e6e2, 0xd9d9cf, 0xa9cfc4][i]); b.quad(M, c, [-0.1, 0, 0], [0.1, 0, 0.02], [0.07, 0.34, 0], [-0.07, 0.34, 0]); b.quad(M, c, [0.1, 0, 0.02], [-0.1, 0, 0], [-0.07, 0.34, 0], [0.07, 0.34, 0]); });
  b.gloss = 0;
}
export function basin(b: Builder, x: number, y: number, z: number, R: number, h: number, col: Col, q: number, rim: Col = 0x2f5f9a) {
  b.gloss = 0.7; b.lathe(M, col, x, y, z, [[R * 0.7, 0], [R, h]], q ? 8 : 14); b.lathe(M, rim, x, y, z, [[R, h - 0.012], [R * 1.05, h], [R * 0.98, h + 0.006]], q ? 8 : 14); if (!q) b.lathe(M, lin(col, 0.8), x, y, z, [[R * 0.98, h], [R * 0.72, 0.02]], 14); b.gloss = 0;
}
export function bucket(b: Builder, x: number, y: number, z: number, R: number, h: number, col: Col, q: number) { b.gloss = 0.35; b.lathe(M, col, x, y, z, [[R * 0.78, 0], [R, h * 0.97], [R * 1.06, h]], q ? 7 : 12); b.gloss = 0; }
function disc(b: Builder, x: number, y: number, z: number, R: number, col: Col, seg = 10) { const r: number[] = []; for (let i = 0; i < seg; i++) r.push(x + Math.cos(i / seg * 6.283) * R, z + Math.sin(i / seg * 6.283) * R); b.poly(M, col, r, y); }
export function sack(b: Builder, x: number, y: number, z: number, R: number, h: number, fill: Col, q: number, r: Rng, cloth: Col = 0xd3c19a) {
  b.lathe(M, cloth, x, y, z, [[R * 0.86, 0], [R * 1.05, h * 0.3], [R, h * 0.8], [R * 1.12, h], [R * 0.98, h * 1.03]], q ? 7 : 12);
  blob(b, x, y + h * 0.95, z, R * 0.98, R * 0.42, R * 0.98, lin(fill, 0.85), { seg: q ? 7 : 12, rings: q ? 2 : 3, top: fill });
}
export function jar(b: Builder, x: number, y: number, z: number, R: number, h: number, col: Col, lid: Col, seg = 8) {
  b.gloss = 0.95; b.lathe(M, col, x, y, z, [[R * 0.9, 0], [R, h * 0.08], [R, h * 0.78], [R * 0.72, h * 0.88]], seg); b.gloss = 0.4; b.lathe(M, lid, x, y, z, [[R * 0.76, h * 0.87], [R * 0.76, h], [0, h]], seg); b.gloss = 0;
}
function bottle(b: Builder, x: number, y: number, z: number, R: number, h: number, col: Col, seg = 7) { b.gloss = 0.95; b.lathe(M, col, x, y, z, [[R, 0], [R, h * 0.62], [R * 0.35, h * 0.86], [R * 0.33, h * 0.93]], seg); b.gloss = 0.3; b.lathe(M, 0x3b6ea5, x, y, z, [[R * 0.4, h * 0.93], [R * 0.4, h], [0, h]], seg); b.gloss = 0; }
export function cat(b: Builder, x: number, z: number, ry: number, col: Col, white = true) { // loaf-shaped, asleep
  b.at(x, 0, z, ry, () => { blob(b, 0, 0.09, 0, 0.2, 0.11, 0.11, col, { seg: 9, rings: 4, full: true }); blob(b, 0.2, 0.15, 0.02, 0.066, 0.06, 0.06, col, { seg: 8, rings: 4, full: true }); if (white) blob(b, 0.225, 0.13, 0.03, 0.045, 0.036, 0.04, 0xe9e2d6, { seg: 6, rings: 3, full: true });
    for (const s of [-1, 1]) b.tri(M, col, [0.19, 0.19, 0.02 + s * 0.045 + 0.02], [0.19, 0.19, 0.02 + s * 0.045 - 0.02], [0.185, 0.245, 0.02 + s * 0.05]);
    for (let i = 0; i < 6; i++) { const a = 2.6 + i * 0.35; blob(b, Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.13, 0.035, 0.024, 0.024, col, { seg: 5, rings: 2 }); } });
}

// ───────────────────────────── display helpers
function tiers(b: Builder, q: number, r: Rng, w: number, goods: string[], tags: TagSpec[], texts: string[], o: { rows?: number; cloth?: Col; blocks?: boolean } = {}) {
  const rows = o.rows ?? 3, n = Math.max(2, Math.round(w / 0.68)), pw = w / n; const D = 0.4; const cloth = o.cloth ?? (r() < 0.6 ? CLOTH[Math.floor(r() * CLOTH.length)] : undefined);
  table(b, w, 1.25, 0.56, q, r, cloth); const tilt = 0.26;
  let ti = Math.floor(r() * 3);
  for (let k = 0; k < rows; k++) {
    const y = 0.6 + k * 0.17, z = 0.42 - k * D * 0.97;
    if (k > 0 && q < 2) b.box(M, 0x7b6343, 0, 0.56, z, w - 0.05, y - 0.56 - 0.04, 0.05, 'bt');
    for (let i = 0; i < n; i++) {
      const g = goods[(o.blocks === false ? i + k : Math.floor((i + 0.01 + k * 0.4) * goods.length / (n + 0.8))) % goods.length]; const x = -w / 2 + (i + 0.5) * pw; const wood = r() < 0.75 ? WOOD[Math.floor(r() * 4)] : [0x3f7a55, 0x355f8c, 0x2f2f33, 0xa33b2c][Math.floor(r() * 4)];
      b.atE(x, y, z, tilt, 0, 0, () => { crate(b, pw - 0.05, D - 0.02, 0.13, q, wood); b.at(0, q === 2 ? 0.02 : 0.06, 0, 0, () => heap(b, g, pw - 0.09, D - 0.06, q, r, 0.07)); });
      if ((i + k) % 2 === 0) { const pl = PRICE[g] ?? texts; const t = pl[ti % pl.length]; ti++; tags.push({ x: x + 0.05, y: y + 0.22, z: z + 0.03, tilt: -0.15, ry: (r() - 0.5) * 0.3, h: 0.13, text: t }); if (q === 0) b.bar(M, 0x8a7350, [x + 0.05, y + 0.05, z + 0.02], [x + 0.05, y + 0.18, z + 0.02], 0.008); }
    }
  }
  if (q === 0) { scale(b, w / 2 - 0.25, 0.56 + rows * 0.17, -0.62 + (rows < 3 ? 0.2 : 0)); bags(b, -w / 2 + 0.12, 1.55, -0.45); if (r() < 0.35) cat(b, -0.3 + r() * 0.8, 0.1, r() * 6, [0x8a6a42, 0x3a3634, 0x9a948a, 0xc08a4a][Math.floor(r() * 4)]); }
  if (q < 2) for (let i = 0; i < 2; i++) b.at(-w / 2 + 0.3 + r() * (w - 0.8), 0.001, 0.1, r() * 0.4, () => crate(b, 0.5, 0.34, 0.24, 1, WOOD[i])); // spare crates under the table
}
function pyramid(b: Builder, x: number, y: number, z: number, rx: number, n: number, layers: number, fn: (x: number, y: number, z: number) => void, d = 3) {
  for (let l = 0; l < layers; l++) for (let i = 0; i < n - l; i++) for (let j = 0; j < Math.max(1, d - l); j++) fn(x + (i - (n - l - 1) / 2) * rx * 2.02, y + rx * 0.9 + l * rx * 1.5, z + (j - (Math.max(1, d - l) - 1) / 2) * rx * 1.95);
}
function hangRow(b: Builder, w: number, y: number, z: number) { b.bar(M, 0x6b5a42, [-w / 2, y, z], [w / 2, y, z], 0.03); for (const s of [-1, 1]) b.bar(M, 0x6b5a42, [s * w / 2, 0, z], [s * w / 2, y, z], 0.04); }
function counterTile(b: Builder, w: number, q: number) { // white-tiled fish counter with a sloping front tray
  const h = 0.82; b.gloss = 0.7;
  if (q === 2) { b.box(M, 0xd3dbd8, 0, 0, 0, w, h, 1.1, 'b', 0.6); b.gloss = 0; return; }
  const n = q ? 1 : Math.round(w / 0.2); for (let i = 0; i < n; i++) for (let j = 0; j < (q ? 1 : 4); j++) { const a = -w / 2 + w * i / n, e = a + w / n, yy = q ? h : h / 4; const g = q ? 0 : 0.006; const c = lin(q ? 0xd5dedb : 0xdfe7e3, (0.72 + 0.09 * j) * (0.95 + ((i * 7 + j * 5) % 5) * 0.02)); b.quad(M, c, [a + g, j * yy + g, 0.55], [e - g, j * yy + g, 0.55], [e - g, (j + 1) * yy - g, 0.55], [a + g, (j + 1) * yy - g, 0.55]); }
  b.box(M, 0x9fb0ae, 0, 0, 0, w, h - 0.002, 1.09, 'b', 0.6);
  b.box(M, 0xb9c2c2, 0, h, 0.55, w, 0.06, 0.03, 'b'); b.gloss = 0;
}
function iceBed(b: Builder, x: number, z: number, w: number, d: number, y: number, q: number, r: Rng) {
  b.gloss = 0.3; const nx = q ? 1 : 22, nz = q ? 1 : 16; const B = b.buf(M); const base = B.p.length / 3; const top = (j: number) => y + 0.03 + (1 - j / nz) * 0.24;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const c = lin(0xe9ece6, 0.72 + 0.4 * r()); b.vert(B, x - w / 2 + w * i / nx, top(j) + (q || j === nz || j === 0 || i === 0 || i === nx ? 0.008 : 0.03 * r()), z - d / 2 + d * j / nz, (r() - 0.5) * 2, 1.4, 0.3 + (r() - 0.5) * 2, c, 0, 0); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i; B.i.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  b.gloss = 0.4; const sc = lin(0x9fb0b4, 0.8), z0 = z - d / 2, z1 = z + d / 2, x0 = x - w / 2, x1 = x + w / 2, yb = y - 0.02;
  if (q < 2) { b.quad(M, sc, [x0, yb, z1], [x1, yb, z1], [x1, top(nz) + 0.012, z1], [x0, top(nz) + 0.012, z1]); b.quad(M, sc, [x1, yb, z1], [x1, yb, z0], [x1, top(0) + 0.012, z0], [x1, top(nz) + 0.012, z1]); b.quad(M, sc, [x0, yb, z0], [x0, yb, z1], [x0, top(nz) + 0.012, z1], [x0, top(0) + 0.012, z0]); b.quad(M, sc, [x1, yb, z0], [x0, yb, z0], [x0, top(0) + 0.012, z0], [x1, top(0) + 0.012, z0]); }
  b.gloss = 0;
}
function ring(b: Builder, x: number, y: number, z: number, R: number, t: number, col: Col, q: number) { // sausage ring hanging in the XY plane
  const B = b.buf(M), n = q ? 9 : 16, m = q ? 4 : 6, base = B.p.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const a = i / n * 6.283, e = j / m * 6.283, tt = t * (0.92 + 0.1 * Math.sin(i * 2.1)); const nx = Math.cos(a) * Math.cos(e), ny = Math.sin(a) * Math.cos(e), nz = Math.sin(e); b.vert(B, x + Math.cos(a) * R + nx * tt, y + Math.sin(a) * R * 1.2 + ny * tt, z + nz * tt, nx, ny, nz, lin(col, 0.75 + 0.35 * (ny * 0.5 + 0.5)), 0, 0); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = base + i * m + j, q2 = base + i * m + (j + 1) % m; B.i.push(p, p + m, q2, q2, p + m, q2 + m); }
}
interface FishSpec { L: number; back: Col; belly: Col; h?: number; t?: number; n: number; mess?: number }
const FISH: Record<string, FishSpec> = {
  bychok: { L: 0.2, back: 0x5a4a34, belly: 0xb8a684, h: 0.24, t: 0.13, n: 62, mess: 1 },
  tyulka: { L: 0.095, back: 0x5f7f86, belly: 0xdfe4e0, h: 0.2, n: 210, mess: 2 },
  stavryda: { L: 0.23, back: 0x4d6a66, belly: 0xd9dcd4, h: 0.2, n: 46, mess: 0.5 },
  skumbriya: { L: 0.36, back: 0x2f5a62, belly: 0xdde2dc, h: 0.19, n: 20, mess: 0.15 },
  hlosa: { L: 0.27, back: 0x6a5a40, belly: 0x8f7d5c, h: 0.6, t: 0.05, n: 13, mess: 0.4 },
  kambala: { L: 0.48, back: 0x4a4234, belly: 0x776a50, h: 0.82, t: 0.05, n: 3, mess: 0.3 },
  korop: { L: 0.46, back: 0x6a5a34, belly: 0xc9a860, h: 0.34, t: 0.13, n: 9, mess: 0.2 },
  sudak: { L: 0.45, back: 0x5a6250, belly: 0xc9c9b4, h: 0.2, n: 12, mess: 0.2 },
  losos: { L: 0.62, back: 0x5a6a72, belly: 0xdcdcd6, h: 0.24, t: 0.12, n: 6, mess: 0.1 },
  sarhan: { L: 0.46, back: 0x3f7a78, belly: 0xd9e0dc, h: 0.08, t: 0.05, n: 24, mess: 0.2 },
};
function fishTray(b: Builder, name: string, x: number, z: number, w: number, d: number, y: number, q: number, r: Rng) {
  const f = FISH[name]; iceBed(b, x, z, w, d, y, q, r); if (q === 2) { b.gloss = 0.7; b.quad(M, mixc(f.back, f.belly, 0.45), [x - w * 0.42, y + 0.06, z + d * 0.42], [x + w * 0.42, y + 0.06, z + d * 0.42], [x + w * 0.42, y + 0.29, z - d * 0.4], [x - w * 0.42, y + 0.29, z - d * 0.4]); b.gloss = 0; return; }
  b.gloss = 0.7; const mess = f.mess ?? 0.3; const big = q ? Math.max(1, 0.2 / f.L) : 1;
  const FL = f.L * 1.15; const cols = Math.max(1, Math.floor(w * 0.96 / Math.max(FL * (f.h ?? 0.22) * 0.98 * big, 0.02))); const rows = Math.max(2, Math.min(Math.floor(d / (FL * 0.62)), q ? 3 : 9)); const n = cols * rows;
  for (let i = 0; i < n; i++) {
    const cx = i % cols, cz = Math.floor(i / cols); const u = (cx + 0.5 + (cz % 2) * 0.5 - 0.25) / cols - 0.5, vv = (cz + 0.5) / rows - 0.5;
    const zz = z + vv * (d - 0.04) * (1 - 0.5 * FL / d) + (r() - 0.5) * 0.03 * mess, xx = x + u * w * 0.92 + (r() - 0.5) * 0.02; const k = 0.88 + 0.22 * r();
    fish(b, xx, y + 0.07 + (0.5 - (zz - z) / d) * 0.24 + (cz % 3) * 0.02 + r() * 0.012 * mess, zz, FL * k * (q ? big : 1), Math.PI / 2 + (r() - 0.5) * mess * 0.9 + (r() < 0.5 ? 0 : mess > 0.9 ? Math.PI : 0), lin(f.back, 0.85 + 0.3 * r()), f.belly, { h: f.h, t: f.t });
  }
  b.gloss = 0;
}
function fishStall(names: string[]) {
  return (b: Builder, q: number, r: Rng, tags: TagSpec[], texts: string[], w: number) => {
    counterTile(b, w, q); const n = names.length, pw = w / n;
    names.forEach((nm, i) => { const x = -w / 2 + (i + 0.5) * pw; fishTray(b, nm, x, 0.1, pw - 0.06, 0.82, 0.83, q, r); if (q === 0) { b.box(M, 0x8d9a9c, x + pw / 2, 0.83, 0.1, 0.02, 0.12, 0.84); } tags.push({ x: x + (r() - 0.5) * 0.2, y: 1.22, z: -0.24, tilt: -0.2, ry: (r() - 0.5) * 0.3, h: 0.17, text: texts[i % texts.length] }); });
    if (q === 0) { scale(b, w / 2 - 0.28, 0.83, -0.42); bags(b, -w / 2 + 0.1, 1.62, -0.45); b.box(M, 0xb79a6c, -w / 2 + 0.45, 0.83, -0.43, 0.5, 0.03, 0.24); b.box(M, 0x8f979a, -w / 2 + 0.5, 0.862, -0.42, 0.24, 0.004, 0.035); bucket(b, w / 2 - 0.2, 0, -0.75, 0.15, 0.28, 0x3f6f9a, q); if (n === 4 && r() < 0.6) cat(b, 0.2, 0.75, r() * 6, 0xa8743c); }
  };
}
const produce = (goods: string[], o: { rows?: number; blocks?: boolean } = {}) => (b: Builder, q: number, r: Rng, t: TagSpec[], x: string[], w: number) => tiers(b, q, r, w, goods, t, x, o);

// ───────────────────────────── the catalogue
type Fn = (b: Builder, q: number, r: Rng, tags: TagSpec[], texts: string[], w: number) => void;
const K = (goods: string, uk: string, ru: string, w: number, variants: number, tags: string[], fn: Fn): StallKind => ({ goods, uk, ru, w, variants, tags, build: (b, q, r, t) => fn(b, q, r, t, tags, w) });

export const KINDS: Record<string, StallKind> = {
  tomato: K('tomatoes', 'помідори', 'помидоры', 2.7, 3, ['Мікадо 45 грн', 'Помідор 30', 'Сливка 25', 'Свої! 35', 'Жовті 40'], produce(['tomato', 'mikado', 'cream', 'tomato', 'yellowtom'])),
  aubergine: K('aubergines and peppers', 'синенькі та перець', 'синенькие и перец', 2.7, 2, ['Синенькі 30', 'Перець 35', 'Гогошари 40', 'Болгарський 38'], produce(['aubergine', 'peppery', 'pepperr', 'aubergine', 'pepperg'])),
  cucumber: K('cucumbers and courgettes', 'огірки, кабачки', 'огурцы, кабачки', 2.7, 2, ['Огірок 35', 'Кабачок 20', 'Молоді 25', 'Ніжинські 40'], produce(['cucumber', 'courgette', 'cucumber', 'dill'])),
  roots: K('potatoes, onions, carrots', 'картопля, цибуля, морква', 'картошка, лук, морковь', 2.7, 2, ['Картопля 18', 'Цибуля 15', 'Морква 22', 'Буряк 17', 'Часник 120'], produce(['potato', 'onion', 'carrot', 'beet', 'redonion', 'garlic'])),
  cabbage: K('cabbage and beet', 'капуста, буряк', 'капуста, буряк', 2.7, 1, ['Капуста 16', 'Молода 20', 'Буряк 17'], produce(['cabbage', 'cabbage', 'beet', 'carrot'], { rows: 3 })),
  mixedveg: K('mixed vegetables', 'овочі', 'овощи', 2.7, 3, ['Помідор 32', 'Огірок 35', 'Перець 35', 'Синенькі 30', 'Кукурудза 10 шт', 'Кріп 10'], produce(['tomato', 'cucumber', 'peppery', 'aubergine', 'carrot', 'corn', 'dill', 'pepperr'], { blocks: false })),
  peach: K('peaches, apricots', 'персики, абрикоси', 'персики, абрикосы', 2.7, 3, ['Персик 60', 'Абрикос 55', 'Мед, а не персик!', 'Нектарин 70'], produce(['peach', 'apricot', 'nectarine', 'peach'])),
  grapes: K('grapes', 'виноград', 'виноград', 2.7, 2, ['Аркадія 70', 'Молдова 50', 'Кишмиш 90', 'Дамські пальчики 80'], produce(['grapeg', 'graped', 'graper', 'grapeg'])),
  plums: K('plums, apples, pears', 'сливи, яблука, груші', 'сливы, яблоки, груши', 2.7, 2, ['Слива 35', 'Яблука 25', 'Груша 45', 'Інжир 100'], produce(['plum', 'apple', 'pear', 'applegreen', 'fig'])),
  berries: K('cherries and berries', 'черешня, ягоди', 'черешня, ягоды', 2.7, 2, ['Черешня 90', 'Малина 80', 'Ожина 70', 'Полуниця 85'], produce(['cherry', 'raspberry', 'strawberry', 'blackberry', 'cherry'])),
  greens: K('herbs in bunches', 'зелень', 'зелень', 2.4, 2, ['Кріп 10', 'Петрушка 10', 'Кінза 12', 'Базилік 15', 'Цибулька 10'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.1, 0.72, q, r, CLOTH[Math.floor(r() * CLOTH.length)]); const G: Col[][] = [[0x4f7d32, 0x5d8c3a], [0x3c6b2a, 0x47782f], [0x5a2f4c, 0x6a3a58], [0x6f9a44, 0x86ad52], [0x8fae62, 0x9fbd70]];
    if (q === 2) { for (let i = 0; i < 5; i++) b.box(M, G[i][0], -w / 2 + (i + 0.5) * w / 5, 0.72, 0, w / 5 - 0.03, 0.18, 0.9, 'bk'); return; }
    for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) { const g = G[Math.floor(i / 2) % 5]; leafBunch(b, -w / 2 + 0.12 + i * (w - 0.24) / 9, 0.73, 0.4 - j * 0.25, 0.24 + j * 0.04, 0.12, g, r, q ? 3 : 8); }
    for (let i = 0; i < 5; i++) tags.push({ x: -w / 2 + 0.24 + i * 0.48, y: 0.84, z: 0.57, tilt: -0.3, ry: 0, h: 0.1, text: tx[i] });
    if (q === 0) bags(b, -w / 2 + 0.12, 1.55, -0.45);
  }),
  garlic: K('strings of garlic, onions, dried peppers', 'часник, цибуля в косах', 'чеснок, лук в косах', 2.7, 1, ['Часник 120', 'Ялтинська цибуля 60', 'Перець гіркий 5 шт'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.0, 0.65, q, r, 0x4f7f62); hangRow(b, w, 2.1, -0.15); const C: Col[][] = [[0xe9e2d2, 0xd9c6cc], [0x7a2546, 0x8a3052], [0xa31d18, 0xb8301e], [0xc07a34, 0xb06a2a]];
    for (let i = 0; i < 12; i++) { const x = -w / 2 + 0.15 + i * (w - 0.3) / 11, c = C[(i * 3 + Math.floor(i / 4)) % 4]; const L = 0.8 + 0.25 * r(); if (q) { b.box(M, c[0], x, 2.05 - L, -0.15, 0.12, L, 0.1, q === 2 ? 'btlrk' : 'b', 0.8); continue; } const pep = c === C[2]; b.bar(M, 0xb9a878, [x, 2.1, -0.15], [x, 2.05 - L, -0.15], 0.014); for (let k = 0; k < 26; k++) { const a = k * 2.4, y = 2.03 - L * k / 26; if (pep) blob(b, x + Math.cos(a) * 0.045, y - 0.03, -0.15 + Math.sin(a) * 0.045, 0.012, 0.055, 0.012, c[k % 2], { seg: 5, rings: 2, full: true }); else blob(b, x + Math.cos(a) * 0.045, y, -0.15 + Math.sin(a) * 0.045, 0.034, 0.03, 0.034, c[k % 2], { seg: 6, rings: 3, full: true }); } }
    ['garlic', 'onion', 'redonion', 'garlic'].forEach((g, i) => b.at(-w / 2 + (i + 0.5) * w / 4, 0.65, 0.25, 0, () => { crate(b, w / 4 - 0.06, 0.45, 0.12, q, WOOD[i]); b.at(0, 0.05, 0, 0, () => heap(b, g, w / 4 - 0.1, 0.4, q, r, 0.06)); }));
    tx.forEach((t, i) => tags.push({ x: -0.8 + i * 0.8, y: 0.92, z: 0.44, tilt: -0.2, ry: 0, h: 0.13, text: t }));
  }),
  melons: K('watermelons and melons', 'кавуни, дині', 'арбузы, дыни', 3.0, 3, ['Херсонські! 8 грн', 'Кавун 9 грн', 'Диня «Колгоспниця» 25', 'На виріз'], (b, q, r, tags, tx, w) => {
    const dark = () => [0x23482a, 0x2c5530, 0x35603a][Math.floor(r() * 3)];
    const wm = (x: number, y: number, z: number) => { b.gloss = 0.45; const k = 0.92 + 0.16 * r(); blob(b, x, y, z, 0.15 * k, 0.135 * k, 0.14 * k, dark(), { seg: q === 0 ? 14 : 7, rings: q === 0 ? 5 : 2, yaw: r() * 6, stripe: q === 0 ? 0x86a657 : undefined, top: q ? 0x5f8548 : undefined }); b.gloss = 0; };
    const ml = (x: number, y: number, z: number) => blob(b, x, y, z, 0.12, 0.09, 0.09, [0xe0b13a, 0xd9a634, 0xe6c052][Math.floor(r() * 3)], { seg: q ? 6 : 10, rings: q ? 2 : 4, yaw: r() * 6, tilt: (r() - 0.5) * 0.4 });
    if (q === 2) { b.box(M, 0x3f6b3c, -0.5, 0, -0.1, 1.7, 0.55, 1.3, 'b', 0.6); b.box(M, 0xd9a634, 0.95, 0, -0.1, 0.9, 0.4, 1.1, 'b', 0.6); return; }
    b.box(M, 0x8a6f4a, 0, 0, -0.1, w, 0.08, 1.5, 'b'); pyramid(b, -0.5, 0.06, -0.1, 0.15, 6, 4, wm, 5); pyramid(b, 0.97, 0.06, -0.1, 0.115, 4, 3, ml, 5);
    // cut half showing red flesh
    b.gloss = 0.6; b.atE(-0.45, 0.62, 0.42, 1.15, 0, 0, () => { b.cyl(M, 0xdfe6b8, 0, 0, 0, 0.15, 0.15, 0.006, 14); b.cyl(M, 0xc8322c, 0, 0.006, 0, 0.135, 0.135, 0.004, 14); for (let i = 0; i < 9; i++) blob(b, Math.cos(i * 0.7) * 0.085, 0.01, Math.sin(i * 0.7) * 0.085, 0.006, 0.004, 0.004, 0x1f1712, { seg: 4, rings: 1 }); }); b.gloss = 0;
    tags.push({ x: -0.7, y: 0.95, z: 0.1, tilt: 0, ry: 0.1, h: 0.24, text: tx[0], style: 'cardboard_sign' }, { x: 1.0, y: 0.62, z: 0.2, tilt: 0, ry: -0.1, h: 0.18, text: tx[2], style: 'cardboard_sign' });
    if (q === 0) scale(b, 0.25, 0.5, -0.65);
  }),
  pickles: K('pickles from the barrel', 'соління з бочки', 'соленья из бочки', 2.7, 2, ['Огурцы бочковые 60', 'Капуста 50', 'Помідор солоний 55', 'Синенькі з морквою 110', 'Моченi яблука 45'], (b, q, r, tags, tx, w) => {
    for (let i = 0; i < 3; i++) { const x = -w / 2 + 0.45 + i * 0.9; b.lathe(M, 0x8a6a42, x, 0, 0.3, [[0.27, 0], [0.33, 0.32], [0.3, 0.72]], q ? 8 : 16); for (const y of [0.12, 0.55]) b.lathe(M, 0x4a4a48, x, y, 0.3, [[0.315 + (y > 0.3 ? 0.007 : -0.005), 0], [0.325 + (y > 0.3 ? -0.002 : 0.004), 0.05]], q ? 8 : 16); disc(b, x, 0.66, 0.3, 0.29, [0x7f8f3c, 0xdad09a, 0xb8432c][i]); if (q === 0) b.at(x, 0.64, 0.3, 0, () => heap(b, ['cucumber', 'garlic', 'tomato'][i], 0.36, 0.36, 0, r, 0.04)); }
    b.at(0, 0, -0.42, 0, () => table(b, w, 0.55, 0.85, q, r, 0xe6dcc4)); const C: Col[] = [0xe6dfae, 0xd98a3a, 0x7f8f3c, 0xb8432c, 0x8a2a3c, 0xcfc07a];
    for (let i = 0; i < 6; i++) { const x = -w / 2 + 0.24 + i * 0.44; if (q === 2) { b.box(M, C[i], x, 0.85, -0.42, 0.36, 0.12, 0.36); continue; } basin(b, x, 0.85, -0.42, 0.19, 0.12, 0xe9ebe6, q); blob(b, x, 0.93, -0.42, 0.175, 0.09, 0.175, lin(C[i], 0.8), { seg: 9, rings: 3, top: C[i] }); }
    tx.forEach((t, i) => tags.push({ x: -w / 2 + 0.24 + i * 0.52, y: 1.12, z: -0.58, tilt: -0.1, ry: 0, h: 0.12, text: t }));
  }),
  dairy: K('brynza, cottage cheese, sour cream', 'бринза, сир, сметана', 'брынза, творог, сметана', 2.7, 2, ['Брынза овечья 220', 'Сир домашній 130', 'Сметана 110', 'Масло 280', 'Бринза коров\'яча 180'], (b, q, r, tags, tx, w) => {
    b.at(0, 0, 0, 0, () => table(b, w, 1.05, 0.84, q, r, 0xf0ece0)); b.gloss = 0.15;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const x = -w / 2 + 0.24 + i * 0.44, z = 0.28 - j * 0.45; if (q === 2) { b.box(M, 0xf3efe2, x, 0.84, z, 0.36, 0.13, 0.36); continue; }
      basin(b, x, 0.84, z, 0.19, 0.11, 0xeef0ec, q, (i + j) % 2 ? 0x2f5f9a : 0x2f2f33);
      if ((i + j) % 3 === 0) { const s = [[-0.05, -0.04], [0.06, 0.03]]; s.forEach(([a, c], k) => b.at(x + a, 0.88 + k * 0.05, z + c, r() * 1.5, () => b.box(M, 0xf4efde, 0, 0, 0, 0.16, 0.1, 0.13, 'b', 0.85))); } else blob(b, x, 0.92, z, 0.17, (i + j) % 3 === 1 ? 0.09 : 0.02, 0.17, 0xe6e0cc, { seg: 9, rings: 3, top: 0xfbf8ee }); }
    if (q === 0) { for (let i = 0; i < 5; i++) jar(b, -0.9 + i * 0.14, 0.84, -0.44, 0.05, 0.17, 0xf5f0e0, 0x3b6ea5); scale(b, w / 2 - 0.25, 0.84, -0.42); }
    tx.forEach((t, i) => tags.push({ x: -w / 2 + 0.25 + i * 0.53, y: 1.03, z: 0.06, tilt: -0.2, ry: 0, h: 0.12, text: t }));
  }),
  honey: K('honey', 'мед', 'мёд', 2.4, 1, ['Акація 200', 'Соняшник 150', 'Різнотрав\'я 170', 'Липа 220', 'Свій мед!'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.0, 0.78, q, r, 0xd9b26a); const C: Col[] = [0xe8b84a, 0xd9902a, 0xb8641e, 0x8a4516, 0xf0cf7a, 0xc97a24];
    for (let k = 0; k < 3; k++) { b.box(M, 0xa27f52, 0, 0.78 + k * 0.1, 0.3 - k * 0.28, w - 0.1, k ? 0.1 : 0.02, 0.26, 'b'); for (let i = 0; i < 13; i++) { const x = -w / 2 + 0.16 + i * (w - 0.32) / 12, y = 0.8 + k * 0.1 + (k ? 0.08 : 0); if (q === 2) { if (i % 3 === 0) b.box(M, C[(i + k) % 6], x + 0.15, y, 0.3 - k * 0.28, 0.42, 0.16, 0.1); } else jar(b, x, y, 0.3 - k * 0.28, 0.062, 0.12 + 0.05 * (k % 2) + 0.02 * k, C[(Math.floor(i / 2) + k) % 6], [0xc9a12c, 0xf0ece0, 0xb0281f][k], q ? 5 : 10); } }
    tx.forEach((t, i) => tags.push({ x: -w / 2 + 0.25 + i * 0.47, y: 0.88, z: 0.45, tilt: -0.25, ry: 0, h: 0.1, text: t }));
  }),
  oil: K('sunflower oil', 'олія', 'масло подсолнечное', 2.4, 1, ['Олія домашня 70', 'Смажена! 75', 'Пахне насінням', 'Насіння 40'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.0, 0.75, q, r, 0x7a8f56);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 14; i++) { const x = -w / 2 + 0.14 + i * (w - 0.28) / 13; if (q === 2) { if (i % 4 === 0 && j % 2 === 0) b.box(M, 0xcf9a2a, x + 0.2, 0.75, 0.3 - j * 0.2, 0.5, 0.26, 0.12); } else bottle(b, x, 0.75, 0.36 - j * 0.2, 0.045, 0.26 + 0.05 * ((i + j) % 3 === 0 ? 1 : 0), [0xd9a22c, 0xc98a1e, 0xe0b040][(i + j) % 3], q ? 5 : 8); }
    sack(b, -0.7, 0, 0.8, 0.24, 0.5, 0x3a3634, q, r); sack(b, -0.1, 0, 0.8, 0.24, 0.5, 0x6a645a, q, r);
    tx.forEach((t, i) => tags.push(i < 2 ? { x: -0.7 + i * 0.9, y: 1.1, z: 0.36, tilt: -0.05, ry: 0, h: 0.15, text: t } : { x: -0.7 + (i - 2) * 0.6, y: 0.68, z: 0.8, tilt: -0.2, ry: 0, h: 0.13, text: t }));
  }),
  spices: K('spices', 'спеції', 'специи', 3.0, 2, ['Хмелі-сунелі 30', 'Паприка 25', 'Куркума 20', 'Зіра до плову 35', 'Барбарис 40', 'Перець мелений 30'], (b, q, r, tags, tx, w) => {
    const C: Col[] = [0xb8371e, 0xd99a1e, 0x7a4a26, 0x8a8a3c, 0x5a3a26, 0xc9661e, 0x9a2a1e, 0xc9b27a, 0x4f5f2c, 0x2f2622, 0xe0c25a, 0x8a5a34];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) { const x = -w / 2 + 0.2 + i * (w - 0.4) / 7, z = 0.42 - j * 0.42, y = j * 0.22; if (q === 2) { b.box(M, C[(i * 5 + j * 3) % 12], x, 0, z, 0.36, 0.5 + y, 0.4, 'b', 0.7); continue; } sack(b, x, y, z, 0.18, 0.46, C[(i * 5 + j * 3) % 12], q, r, j ? 0xe3d6b4 : 0xd3c19a); if (q === 0 && (i + j) % 2) b.atE(x + 0.03, y + 0.52, z, 0, 0.6, 0.5, () => { b.gloss = 0.8; b.lathe(M, 0xb9bdc0, 0, 0, 0, [[0.01, 0], [0.05, 0.02], [0.055, 0.05]], 8); b.box(M, 0xb9bdc0, 0.1, 0.03, 0, 0.12, 0.012, 0.02, ''); b.gloss = 0; }); }
    if (q < 2) b.box(M, 0x8a6f4a, 0, 0, 0, w - 0.1, 0.22, 0.42, 'b'); b.at(0, 0, -0.45, 0, () => { b.box(M, 0x93734b, 0, 0, 0, w, 0.95, 0.35, 'b', 0.6); if (q < 2) for (let i = 0; i < 12; i++) jar(b, -w / 2 + 0.14 + i * 0.245, 0.95, 0, 0.055, 0.15, C[(i * 7) % 12], 0x3a3634, q ? 5 : 8); });
    tx.forEach((t, i) => tags.push({ x: -w / 2 + 0.3 + i * 0.48, y: 0.72, z: 0.3, tilt: -0.2, ry: 0, h: 0.11, text: t }));
  }),
  nuts: K('nuts and dried fruit', 'горіхи, сухофрукти', 'орехи, сухофрукты', 2.7, 1, ['Горіх волоський 110', 'Курага 160', 'Родзинки 120', 'Чорнослив 140', 'Мигдаль 280'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.1, 0.7, q, r, 0x9a6a86); const C: Col[] = [0xb08a58, 0xd98a2c, 0x6a4a2a, 0x2c2026, 0xa8703c, 0xd9c08a, 0x7a5a34, 0xc9b06a, 0xb8432c, 0x9a7a4a];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) { const x = -w / 2 + 0.28 + i * 0.535, z = 0.27 - j * 0.52, c = C[i + j * 5], y = 0.7 + j * 0.12; b.atE(x, y, z, 0.15, 0, 0, () => { b.box(M, 0xa27f52, 0, 0, 0, 0.5, 0.1, 0.48, q === 2 ? 'bk' : 'b', 0.8); if (q === 2) return; blob(b, 0, 0.09, 0, 0.23, 0.13, 0.21, lin(c, 0.75), { seg: 10, rings: 4, top: c }); if (q === 0) for (let k = 0; k < 34; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.19; blob(b, Math.cos(a) * d, 0.09 + 0.125 * Math.sqrt(Math.max(0, 1 - d * d / 0.05)), Math.sin(a) * d * 0.9, 0.02, 0.013, 0.015, lin(c, 0.8 + 0.4 * r()), { seg: 5, rings: 2, yaw: r() * 6 }); } }); }
    tx.forEach((t, i) => tags.push({ x: -w / 2 + 0.28 + i * 0.535, y: 0.95, z: 0.4, tilt: -0.2, ry: 0, h: 0.11, text: t })); if (q === 0) scale(b, 0, 0.7, -0.66 + 0.15);
  }),
  eggs: K('eggs', 'яйця', 'яйца', 2.4, 1, ['Яйце домашнє 45', 'Десяток 42', 'Перепелині 30'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.0, 0.72, q, r); for (let i = 0; i < 6; i++) { const x = -w / 2 + 0.22 + i * 0.39, z = i % 2 ? -0.2 : 0.18, n = 1 + (i * 7) % 5; b.box(M, 0x9a948a, x, 0.72, z, 0.33, 0.045 * n, 0.33, 'b', 0.75); const y = 0.72 + 0.045 * n; if (q) { b.quad(M, i % 2 ? 0xd9b08a : 0xefe6d6, [x - 0.15, y + 0.03, z + 0.15], [x + 0.15, y + 0.03, z + 0.15], [x + 0.15, y + 0.03, z - 0.15], [x - 0.15, y + 0.03, z - 0.15]); continue; } for (let a = 0; a < 6; a++) for (let c = 0; c < 6; c++) if (r() > 0.05) blob(b, x - 0.135 + a * 0.054, y + 0.012, z - 0.135 + c * 0.054, 0.022, 0.03, 0.022, i % 2 ? [0xd9a880, 0xe0b590][(a + c) % 2] : 0xf0e8d8, { seg: 6, rings: 3 }); }
    tx.forEach((t, i) => tags.push({ x: -0.8 + i * 0.75, y: 0.88, z: 0.47, tilt: -0.2, ry: 0, h: 0.14, text: t }));
  }),
  bread: K('bread, bagels', 'хліб, бублики', 'хлеб, бублики', 2.4, 1, ['Український 28', 'Бублик 8', 'Паляниця 35', 'Плацинда 40'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.0, 0.72, q, r, 0xe6dcc4); if (q === 2) { b.box(M, 0xa8703c, 0, 0.72, 0, w - 0.2, 0.25, 0.7); return; }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) { const c: Col = [0xa8652c, 0x7a4420, 0xc08a48][(i + j) % 3]; if (j < 2) blob(b, -w / 2 + 0.2 + i * 0.33, 0.77 + j * 0.05, 0.3 - j * 0.32, 0.14, 0.085, j ? 0.13 : 0.1, lin(c, 0.8), { seg: q ? 7 : 11, rings: 3, top: c, yaw: r() }); else blob(b, -w / 2 + 0.2 + i * 0.33, 0.85, -0.34, 0.15, 0.06, 0.07, c, { seg: 8, rings: 3 }); }
    if (q === 0) { hangRow(b, w, 1.9, -0.2); for (let s = 0; s < 6; s++) for (let k = 0; k < 9; k++) b.atE(-w / 2 + 0.3 + s * 0.36, 1.84 - k * 0.055, -0.2, Math.PI / 2, 0, 0, () => b.lathe(M, [0xc08a48, 0xa8652c][k % 2], 0, 0, 0, [[0.055, -0.012], [0.075, 0], [0.055, 0.014], [0.035, 0], [0.055, -0.012]], 8)); }
    tx.forEach((t, i) => tags.push({ x: -0.85 + i * 0.57, y: 0.86, z: 0.47, tilt: -0.2, ry: 0, h: 0.12, text: t }));
  }),
  halva: K('halva, kozinaki, churchkhela', 'халва, козинаки, чурчхела', 'халва, козинаки, чурчхела', 2.7, 1, ['Халва 90', 'Козинаки 25', 'Чурчхела 50', 'Рахат-лукум 120'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.0, 0.75, q, r, 0xb5493a); hangRow(b, w, 1.95, -0.1);
    for (let i = 0; i < 6; i++) { const x = -w / 2 + 0.25 + i * 0.44; b.at(x, 0.75, 0.15, (r() - 0.5) * 0.3, () => { b.box(M, [0xb8a27a, 0x8a7458, 0xc9b48a][i % 3], 0, 0, 0, 0.34, 0.14 + 0.05 * (i % 2), 0.3, 'b', 0.85); if (q === 0) b.box(M, 0x5a4634, 0, 0.14 + 0.05 * (i % 2), 0, 0.34, 0.004, 0.3); }); }
    const CC: Col[] = [0x7a3420, 0xb8641e, 0x5a2434, 0xc98a2c, 0x4a5a2c]; for (let i = 0; i < 22; i++) { const x = -w / 2 + 0.12 + i * (w - 0.24) / 21; if (q) { if (i % 2 === 0) b.box(M, CC[i % 5], x, 1.6, -0.1, 0.08, 0.32, 0.04, q === 2 ? 'btklr' : 'b'); continue; } for (let k = 0; k < 7; k++) blob(b, x, 1.87 - k * 0.045, -0.1, 0.02, 0.027, 0.02, CC[i % 5], { seg: 6, rings: 3, full: true }); }
    tx.forEach((t, i) => tags.push({ x: -0.95 + i * 0.63, y: 1.03, z: 0.33, tilt: -0.2, ry: 0, h: 0.12, text: t }));
  }),
  flowers: K('flowers', 'квіти', 'цветы', 2.8, 3, ['Троянди 25 шт', 'Айстри 40', 'Чорнобривці 30', 'Гладіолуси 35', 'Соняхи 30'], (b, q, r, tags, tx, w) => {
    const C: Col[][] = [[0xb52a34, 0xc93a44], [0xe6b83a, 0xd99a2a], [0xd98aa6, 0xe0a6ba], [0xf0ece0, 0xe6dfd0], [0x7a4a8a, 0x9a6aa6], [0xd9622a, 0xe07a34]];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const x = -w / 2 + 0.25 + i * 0.46 + (j % 2) * 0.1, z = 0.5 - j * 0.5, y = j * 0.22, c = C[(i * 2 + j * 3 + Math.floor(r() * 2)) % 6]; if (j && q < 2) b.box(M, 0x8a6f4a, x, 0, z, 0.4, y, 0.4, 'b', 0.6); bucket(b, x, y, z, 0.15, 0.32, [0x3f6f9a, 0xe6e2d6, 0x4f7f62, 0x2f2f33][(i + j) % 4], q);
      if (q === 2) { b.box(M, c[0], x, y + 0.45, z, 0.36, 0.24, 0.36, 'b', 0.5); continue; } leafBunch(b, x, y + 0.26, z, 0.4, 0.17, [0x4f7d32, 0x3c6b2a], r, q ? 4 : 8, 0x3c5a28); const n = q ? 7 : 15; for (let k = 0; k < n; k++) { const a = k * 2.4, d = 0.2 * Math.sqrt(k / n); const R = q ? 0.06 : 0.042; blob(b, x + Math.cos(a) * d, y + 0.64 + 0.09 * r() - d * 0.35, z + Math.sin(a) * d, R, R * 0.8, R, lin(c[0], 0.75), { seg: 6, rings: 2, top: c[1] }); } }
    tx.slice(0, 4).forEach((t, i) => tags.push({ x: -0.95 + i * 0.63, y: 0.2, z: 0.68, tilt: -0.15, ry: 0, h: 0.13, text: t }));
  }),
  dried: K('dried and smoked fish', 'в\'ялена та копчена риба', 'вяленая и копчёная рыба', 2.7, 2, ['Вобла 180', 'Бычок вяленый 150', 'Скумбрія копчена 240', 'Тараня 200', 'Під пиво!'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.05, 0.8, q, r, 0x3f6f9a); hangRow(b, w, 2.05, 0.05); hangRow(b, w, 1.75, -0.3);
    const hang = (x: number, y: number, z: number, L: number, back: Col, belly: Col, h: number) => b.atE(x, y - L / 2, z, 0, Math.PI / 2 + (r() - 0.5) * 0.5, 0, () => b.atE(0, 0, 0, Math.PI / 2, 0, -Math.PI / 2, () => fish(b, 0, 0, 0, L, 0, back, belly, { h, t: 0.09 })));
    if (q === 2) { b.quad(M, 0xa8803c, [-w / 2, 1.7, 0.05], [w / 2, 1.7, 0.05], [w / 2, 2.0, 0.05], [-w / 2, 2.0, 0.05]); b.quad(M, 0x8f7d5c, [-w / 2, 1.5, -0.3], [w / 2, 1.5, -0.3], [w / 2, 1.72, -0.3], [-w / 2, 1.72, -0.3]); } else { b.gloss = 0.6; const n1 = q ? 9 : 20, n2 = q ? 12 : 32; for (let i = 0; i < n1; i++) hang(-w / 2 + 0.12 + i * (w - 0.24) / (n1 - 1), 2.03, 0.06, 0.36 * (q ? 1.1 : 1), 0x5a3a1e, 0xd9a24a, 0.2 * (q ? 1.6 : 1)); for (let i = 0; i < n2; i++) hang(-w / 2 + 0.1 + i * (w - 0.2) / (n2 - 1), 1.73, -0.3, 0.2, 0x8a7a5a, 0xc9b88a, 0.3 * (q ? 1.5 : 1)); b.gloss = 0; }
    b.gloss = 0.5; for (let t = 0; t < 4; t++) { const x = -w / 2 + 0.35 + t * 0.66; b.box(M, 0xa27f52, x, 0.8, 0.12, 0.6, 0.06, 0.6, q === 2 ? 'bk' : 'b'); if (q === 2) { b.box(M, [0xa8803c, 0x8f7d5c][t % 2], x, 0.84, 0.12, 0.5, 0.06, 0.5); continue; } const n = q ? 6 : 18; for (let i = 0; i < n; i++) fish(b, x - 0.24 + 0.48 * (i % (n / 2)) / (n / 2 - 1), 0.87 + 0.02 * r(), 0.12 + (i < n / 2 ? 0.14 : -0.14), t % 2 ? 0.2 : 0.3, Math.PI / 2 + (r() - 0.5) * 0.3, t % 2 ? 0x8a7a5a : 0x6a4420, t % 2 ? 0xc9b88a : 0xd9a24a, { h: q ? 0.4 : 0.26 }); } b.gloss = 0;
    tx.forEach((t, i) => tags.push({ x: -w / 2 + 0.3 + i * 0.53, y: 1.0, z: 0.45, tilt: -0.2, ry: 0, h: 0.12, text: t }));
  }),
  fish_sea: K('Black Sea fish', 'чорноморська риба', 'черноморская рыба', 3.1, 3, ['Бички 120', 'Тюлечка 90', 'Ставридка 140', 'Сарган 160'], fishStall(['bychok', 'tyulka', 'stavryda', 'sarhan'])),
  fish_flat: K('flounder and turbot', 'глоса, камбала', 'глосса, камбала', 3.1, 2, ['Глоса 220', 'Камбала 450', 'Бички 120'], fishStall(['hlosa', 'kambala', 'bychok'])),
  fish_river: K('river and liman fish', 'річкова та лиманська риба', 'речная и лиманская рыба', 3.1, 2, ['Короп живий 130', 'Судак 210', 'Короп 125'], fishStall(['korop', 'sudak', 'korop'])),
  fish_ice: K('mackerel and salmon on ice', 'скумбрія, лосось на льоду', 'скумбрия, лосось на льду', 3.1, 2, ['Скумбрія 170', 'Лосось 480', 'Скумбрія с/с 190'], fishStall(['skumbriya', 'losos', 'skumbriya'])),
  crayfish: K('live crayfish, shrimp, mussels', 'раки, рачки, мідії', 'раки, рачки, мидии', 3.1, 2, ['Раки живі 250', 'Рачки варёные 30', 'Мідії 90', 'Рапани 140'], (b, q, r, tags, tx, w) => {
    counterTile(b, w, q); const C: Col[] = [0x4a4a34, 0xd9684a, 0x23262c, 0xb8a684]; for (let i = 0; i < 4; i++) { const x = -w / 2 + 0.4 + i * 0.77; if (q === 2) { b.box(M, C[i], x, 0.82, 0.1, 0.62, 0.22, 0.6); continue; } basin(b, x, 0.84, 0.1, 0.32, 0.22, i ? 0xeef0ec : 0x3f6f9a, q, 0x2f5f9a); b.gloss = 0.7; blob(b, x, 0.94, 0.1, 0.3, 0.13, 0.3, lin(C[i], 0.7), { seg: 12, rings: 3, top: C[i] });
      if (q === 0) for (let k = 0; k < 46; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.26, y = 0.95 + 0.12 * Math.sqrt(1 - d * d / 0.09); const X = x + Math.cos(a) * d, Z = 0.1 + Math.sin(a) * d; if (i === 0 && k < 16) { fish(b, X, y, Z, 0.13, r() * 6, 0x3f4430, 0x6a6a48, { h: 0.32, t: 0.12 }); b.at(X, y + 0.01, Z, r() * 6, () => { b.bar(M, 0x4a4a34, [0, 0, 0], [0.07, 0.02, 0.03], 0.012); b.bar(M, 0x4a4a34, [0, 0, 0], [0.07, 0.02, -0.03], 0.012); }); } else if (i) blob(b, X, y, Z, i === 1 ? 0.024 : 0.032, 0.012, i === 1 ? 0.009 : 0.017, lin(C[i], 0.8 + 0.5 * r()), { seg: 6, rings: 2, yaw: r() * 6 }); } b.gloss = 0; }
    tx.forEach((t, i) => tags.push({ x: -w / 2 + 0.4 + i * 0.77, y: 1.2, z: -0.25, tilt: -0.15, ry: 0, h: 0.16, text: t })); if (q === 0) { scale(b, w / 2 - 0.25, 0.83, -0.42); for (let i = 0; i < 9; i++) b.lathe(M, 0xf0ece0, -0.5 + i * 0.09, 0.83, -0.42, [[0.025, 0], [0.038, 0.1]], 6); }
  }),
  salo: K('salo, sausage, smoked meat', 'сало, ковбаса', 'сало, колбаса', 2.7, 2, ['Сало 160', 'Сало з часником 180', 'Колбаса домашняя 260', 'Буженина 300', 'Куштуйте!'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.05, 0.84, q, r, 0xf0ece0); hangRow(b, w, 1.95, -0.3); b.gloss = 0.35;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) b.at(-w / 2 + 0.2 + i * 0.33, 0.84, 0.3 - j * 0.36, (r() - 0.5) * 0.25, () => { if (q === 2) { b.box(M, 0xeadcd0, 0, 0, 0, 0.27, 0.09, 0.2); return; } const l: Col[] = [0xd9b98a, 0xf3e9e0, 0xd98a86, 0xf3e6dc]; const h = [0.012, 0.04, 0.02, 0.022]; let y = 0; l.forEach((c, k) => { b.box(M, c, 0, y, 0, 0.27, h[k] * (1 + 0.3 * j), 0.17, k === 3 ? 'b' : 'bt'); y += h[k] * (1 + 0.3 * j); }); });
    if (q === 2) b.box(M, 0x7a3422, 0, 1.55, -0.3, w - 0.3, 0.35, 0.05, 'btklr');
    else { for (let i = 0; i < 9; i++) { const x = -w / 2 + 0.2 + i * 0.29; ring(b, x, 1.75, -0.3, 0.095, 0.026, [0x8a3a22, 0x6a2a1a, 0x9a4a2a][i % 3], q); b.bar(M, 0xd9cdb0, [x, 1.95, -0.3], [x, 1.88, -0.3], 0.01); } for (let i = 0; i < 5; i++) blob(b, -0.9 + i * 0.4, 0.9, -0.36, 0.17, 0.07, 0.09, 0x7a3a24, { seg: 9, rings: 3 }); }
    b.gloss = 0; if (q === 0) scale(b, w / 2 - 0.25, 0.84, -0.42); tx.forEach((t, i) => tags.push({ x: -w / 2 + 0.3 + i * 0.52, y: 1.05, z: 0.12, tilt: -0.2, ry: 0, h: 0.12, text: t }));
  }),
  household: K('household goods', 'господарські товари', 'хозтовары', 2.9, 2, ['Все по 25', 'Тазік 60', 'Прищепки 15', 'Терка одеська 50'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.1, 0.7, q, r, 0xe6dcc4); const C: Col[] = [0x3f8fc4, 0xc9443a, 0x4fa06a, 0xe0b83a, 0xd97aa0, 0xe9e6dc]; if (q === 2) { for (let i = 0; i < 6; i++) b.box(M, C[i], -w / 2 + (i + 0.5) * w / 6, 0.7, 0, w / 6 - 0.08, 0.25 + 0.1 * (i % 3), 0.8); return; }
    hangRow(b, w, 2.1, -0.35); for (let i = 0; i < 8; i++) { const x = -w / 2 + 0.2 + i * 0.36; b.atE(x, 1.85, -0.33, 0.12, 0, 0, () => { b.atE(0, 0, 0, Math.PI / 2, 0, 0, () => b.lathe(M, C[i % 6], 0, 0, 0, i % 2 ? [[0.15, 0], [0.2, 0.09]] : [[0.02, 0], [0.13, 0.015], [0.15, 0.04]], q ? 7 : 12)); }); }
    for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) bucket(b, -w / 2 + 0.28 + i * 0.46, 0.7 + k * 0.05, -0.2, 0.16, 0.2, C[(i + k) % 6], q); for (let i = 0; i < (q ? 8 : 20); i++) b.at(-w / 2 + 0.2 + r() * (w - 0.4), 0.7, 0.15 + r() * 0.32, r() * 3, () => b.box(M, C[Math.floor(r() * 6)], 0, 0, 0, 0.1 + 0.1 * r(), 0.03 + 0.06 * r(), 0.07 + 0.05 * r())); 
    tx.forEach((t, i) => tags.push({ x: -1.05 + i * 0.7, y: 0.86, z: 0.5, tilt: -0.2, ry: 0, h: 0.14, text: t }));
  }),
  brooms: K('brooms, mops, ropes', 'віники, мітли, мотузки', 'веники, мётлы, верёвки', 2.7, 1, ['Віник 45', 'Мітла 70', 'Швабра 90'], (b, q, r, tags, tx, w) => {
    if (q === 2) { b.box(M, 0xc9a85a, 0, 0, 0, w, 1.1, 0.5, 'b', 0.6); return; } b.box(M, 0x93734b, 0, 0.5, -0.1, w, 0.05, 0.05, ''); b.box(M, 0x93734b, 0, 1.2, -0.25, w, 0.05, 0.05, '');
    for (let i = 0; i < 16; i++) { const x = -w / 2 + 0.12 + i * (w - 0.24) / 15; b.atE(x, 0.05, 0.12, -0.2, (r() - 0.5) * 0.6, 0, () => { b.lathe(M, 0xc9a85a, 0, 0, 0, [[0.12, 0], [0.07, 0.32], [0.028, 0.45]], q ? 5 : 8); b.lathe(M, 0xb0281f, 0, 0.36, 0, [[0.05, 0], [0.043, 0.03]], q ? 5 : 8); b.cyl(M, 0xb08d5f, 0, 0.45, 0, 0.018, 0.018, i % 2 ? 0.35 : 1.1, 5); }); }
    for (let i = 0; i < 4; i++) b.lathe(M, [0xe6e2d6, 0x3f8fc4, 0xd9b26a, 0x4fa06a][i], -0.9 + i * 0.6, 0, 0.55, [[0.13, 0], [0.19, 0.05], [0.13, 0.11], [0.08, 0.05]], 10);
    tx.forEach((t, i) => tags.push({ x: -0.8 + i * 0.8, y: 0.95, z: 0.02, tilt: -0.1, ry: 0, h: 0.16, text: t }));
  }),
  socks: K('socks and tights', 'шкарпетки, колготки', 'носки, колготки', 2.7, 2, ['Шкарпетки 3 пари 50', 'Труси 40', 'Все бавовна!', 'Футболки 120'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.1, 0.68, q, r, 0x3f6f9a); const C: Col[] = [0x2c2c30, 0x5a6470, 0xe6e2d6, 0xb5493a, 0x3f5f8a, 0xd98aa6, 0x7a8f56, 0xc9b27a];
    if (q === 2) { for (let i = 0; i < 6; i++) b.box(M, C[i], -w / 2 + (i + 0.5) * w / 6, 0.68, 0, w / 6 - 0.03, 0.12, 0.95); b.quad(M, C[4], [-w / 2, 1.2, -0.4], [w / 2, 1.2, -0.4], [w / 2, 2.05, -0.4], [-w / 2, 2.05, -0.4]); return; }
    for (let i = 0; i < 11; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < (q ? 1 : 2); k++) b.at(-w / 2 + 0.14 + i * 0.24, 0.68 + k * 0.028, 0.4 - j * 0.24, (r() - 0.5) * 0.2, () => b.box(M, C[Math.floor(r() * 8)], 0, 0, 0, 0.1, 0.026 * (q ? 2 : 1), 0.2, 'b', 0.8));
    hangRow(b, w, 2.15, -0.4); for (let i = 0; i < 6; i++) { const x = -w / 2 + 0.25 + i * 0.44, c = C[(i * 3 + 1) % 8]; const f: V2[] = [[-0.13, 0], [0.13, 0], [0.13, 0.38], [0.2, 0.32], [0.22, 0.42], [0.1, 0.56], [-0.1, 0.56], [-0.22, 0.42], [-0.2, 0.32], [-0.13, 0.38]]; b.at(x, 1.53, -0.39, 0, () => { b.polyXY(M, c, f, 0.01); b.at(0, 0, 0, Math.PI, () => b.polyXY(M, lin(c, 0.8), f, 0.0)); }); }
    tx.forEach((t, i) => tags.push({ x: -0.95 + i * 0.65, y: 0.86, z: 0.5, tilt: -0.2, ry: 0, h: 0.13, text: t }));
  }),
  slippers: K('slippers and beach shoes', 'капці, в\'єтнамки', 'тапочки, вьетнамки', 2.7, 1, ['Капці 80', 'В\'єтнамки 60', 'Для моря 90'], (b, q, r, tags, tx, w) => {
    table(b, w, 1.2, 0.6, q, r, 0x7a8f56); const C: Col[] = [0x3f8fc4, 0xc9443a, 0x2c2c30, 0xd97aa0, 0x4fa06a, 0xe0b83a, 0x8a5a34]; if (q === 2) { for (let i = 0; i < 7; i++) b.box(M, C[i], -w / 2 + (i + 0.5) * w / 7, 0.6, 0, w / 7 - 0.04, 0.12, 1.0); return; }
    for (let j = 0; j < 3; j++) { if (j) b.box(M, 0x93734b, 0, 0.6, 0.38 - j * 0.38, w, 0.12 * j, 0.34, 'b'); for (let i = 0; i < 11; i++) for (const s of [-1, 1]) b.at(-w / 2 + 0.14 + i * 0.24 + s * 0.052, 0.6 + 0.12 * j, 0.38 - j * 0.38, s * 0.06, () => { const c = C[(i * 3 + j) % 7]; blob(b, 0, 0.012, 0, 0.046, 0.022, 0.125, lin(c, 0.7), { seg: q ? 5 : 8, rings: 2 }); blob(b, 0, 0.03, 0.045, 0.047, 0.045, 0.055, c, { seg: 6, rings: 2 }); }); }
    tx.forEach((t, i) => tags.push({ x: -0.8 + i * 0.8, y: 0.8, z: 0.55, tilt: -0.2, ry: 0, h: 0.14, text: t }));
  }),
};
export type KindId = keyof typeof KINDS;

export interface Variant { kind: string; seed: number }
export const VARIANTS: Variant[] = Object.entries(KINDS).flatMap(([kind, k]) => Array.from({ length: k.variants }, (_, i) => ({ kind, seed: i })));
export function buildStall(v: Variant, q: number): { b: Builder; tags: TagSpec[] } {
  const b = new Builder(); const tags: TagSpec[] = []; const k = KINDS[v.kind]; electronic = (v.seed + v.kind.length) % 5 < 2;
  // the layout stream must not depend on q, tags come from the finest level
  k.build(b, q, rngFor('privoz', v.kind, v.seed), tags); return { b, tags };
}

/** beyond 40 m a stall is a coloured front, a coloured top and two sides */
export function farStall(v: Variant, src: Builder): Builder {
  const b = new Builder(), s = src.buf(M), w = KINDS[v.kind].w; const top = [0, 0, 0, 0], fr = [0, 0, 0, 0]; let y1 = 0.6;
  for (let i = 0; i < s.i.length; i += 3) { const [a, c, d] = [s.i[i] * 3, s.i[i + 1] * 3, s.i[i + 2] * 3]; const ux = s.p[c] - s.p[a], uy = s.p[c + 1] - s.p[a + 1], uz = s.p[c + 2] - s.p[a + 2], vx = s.p[d] - s.p[a], vy = s.p[d + 1] - s.p[a + 1], vz = s.p[d + 2] - s.p[a + 2]; const ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const o = ny > Math.abs(nz) * 0.6 && s.p[a + 1] > 0.45 ? top : nz > 0 ? fr : null; if (!o) continue; const k = Math.hypot(ny, nz); for (let q = 0; q < 3; q++) o[q] += s.c[a + q] * k; o[3] += k; if (o === top) y1 = Math.max(y1, Math.min(1.1, s.p[a + 1])); }
  const T: RGB = top[3] ? [top[0] / top[3], top[1] / top[3], top[2] / top[3]] : lin(0x8a7350), C: RGB = fr[3] ? [fr[0] / fr[3], fr[1] / fr[3], fr[2] / fr[3]] : T; const h = 0.6, x = w / 2;
  b.quad(M, lin(C, 0.8), [-x, 0, 0.55], [x, 0, 0.55], [x, h, 0.55], [-x, h, 0.55]); b.quad(M, T, [-x, h, 0.55], [x, h, 0.55], [x, y1, -0.5], [-x, y1, -0.5]); b.quad(M, lin(C, 0.6), [x, 0, 0.55], [x, 0, -0.5], [x, y1, -0.5], [x, h, 0.55]); b.quad(M, lin(C, 0.6), [-x, 0, -0.5], [-x, 0, 0.55], [-x, h, 0.55], [-x, y1, -0.5]); return b;
}
/** the end of the trading day. 0..3: packing up — half the crates gone, the rest stacked; 4..5: shut, the counter under a tied sheet */
export const IDLE = 6;
export function buildIdle(k: number, q: number): Builder {
  const b = new Builder(), r = rngFor('pz-idle', k), w = 2.7; const G = ['tomato', 'potato', 'peach', 'cucumber'][k % 4];
  if (k < 4) {
    table(b, w, 1.1, 0.6, q, r, k % 2 ? CLOTH[k] : undefined); if (q === 2) { b.box(M, 0x93734b, -0.7, 0.6, -0.1, 0.9, 0.5, 0.6, 'b', 0.7); return b; }
    for (let i = 0; i < 2; i++) b.at(-0.85 + i * 0.62, 0.6, 0.12, (r() - 0.5) * 0.2, () => { crate(b, 0.55, 0.38, 0.17, q, WOOD[i]); b.at(0, 0.07, 0, 0, () => heap(b, G, 0.48, 0.32, Math.max(q, i), r, i ? 0.02 : 0.05)); });
    for (let i = 0; i < 4 + k; i++) b.at(0.75 + (r() - 0.5) * 0.06, 0.6 + i * 0.18, -0.2 + (r() - 0.5) * 0.05, (r() - 0.5) * 0.2, () => crate(b, 0.55, 0.38, 0.17, 1, WOOD[i % 4])); // empties, nested on the counter
    for (let i = 0; i < 5; i++) b.at(0.55 * (k % 2 ? 1 : -1) + (r() - 0.5) * 0.08, i * 0.2, 0.86, (r() - 0.5) * 0.25, () => crate(b, 0.55, 0.36, 0.19, i > 3 ? q : 1, WOOD[(i + 1) % 4])); // a stack ready for the cart
    b.atE(-w / 2 + 0.15, 0, 0.66, -0.12, 0, 0.08, () => { b.lathe(M, 0xc9a85a, 0, 0, 0, [[0.15, 0], [0.08, 0.3], [0.03, 0.42]], 7); b.cyl(M, 0xb08d5f, 0, 0.42, 0, 0.014, 0.014, 0.8, 5); }); blob(b, 0.1, 0.05, 0.75, 0.24, 0.12, 0.17, 0x5d8c3a, { seg: 7, rings: 2, top: 0x9fbd70 }); return b;
  }
  const c = [0x3f6f9a, 0x4f7f62][k - 4]; const N = q === 2 ? 2 : 10, B = b.buf(M), base = B.p.length / 3; // a sheet thrown over the goods, tied with rope
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= N; i++) { const X = -w / 2 + w * i / N, y = [0.14, 0.74, 0.95, 0.9, 0.2][j] + (j && j < 4 && q < 2 ? 0.14 * r() : 0), z = [0.6, 0.54, 0.1, -0.42, -0.56][j]; b.vert(B, X, y, z + (j ? 0 : 0.05 * (r() - 0.5)), 0, j === 0 || j === 4 ? 0.2 : 1, j < 2 ? 1 : j === 4 ? -1 : 0.1, lin(c, 0.7 + 0.35 * r()), 0, 0); }
  for (let j = 0; j < 4; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i; B.i.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
  if (q === 0) for (const x of [-0.8, 0.1, 0.9]) { b.bar(M, 0xd9cdb0, [x, 0.2, 0.63], [x, 0.9, 0.56], 0.014); b.bar(M, 0xd9cdb0, [x, 0.9, 0.56], [x, 1.11, 0.1], 0.014); b.bar(M, 0xd9cdb0, [x, 1.11, 0.1], [x, 1.05, -0.42], 0.014); } return b;
}

export interface Item { name: string; price: number; min: number; unit: string }
const UNIT: Record<string, string> = { greens: 'пучок', oil: 'пляшка', honey: '0,5 л', spices: '100 г', eggs: 'десяток', bread: 'шт', halva: '100 г', flowers: 'шт', household: 'шт', brooms: 'шт', socks: 'шт', slippers: 'пара', crayfish: 'кг' };
/** what a stall variant really shows on its price cards: name, price in hryvnia, the least a stubborn customer can get it for */
export function itemsOf(v: Variant): Item[] {
  const out = new Map<string, Item>(); const read = (t: string) => { const m = /^(.*?)\s(\d+)(?:\s*(шт|грн))?$/.exec(t.replace(/\n/g, ' ')); if (!m) return; const price = +m[2], name = m[1].replace(/[!,]+$/, ''); if (!name || out.has(name)) return; out.set(name, { name, price, min: Math.max(1, Math.round(price * (0.68 + ((name.length * 7 + v.seed * 3) % 10) / 100))), unit: m[3] === 'шт' ? 'шт' : (UNIT[v.kind] ?? 'кг') }); };
  buildStall(v, 1).tags.forEach((t) => read(t.text)); if (!out.size) KINDS[v.kind].tags.forEach(read); return [...out.values()];
}

/** Loose dressing: q as above. */
export const PROPS: Record<string, (b: Builder, r: Rng) => void> = {
  crates: (b, r) => { for (let c = 0; c < 3; c++) { const n = 3 + Math.floor(r() * 5); for (let k = 0; k < n; k++) b.at((c - 1) * 0.64 + (r() - 0.5) * 0.04, k * 0.2, (r() - 0.5) * 0.04, (r() - 0.5) * 0.1, () => crate(b, 0.58, 0.38, 0.19, k === n - 1 ? 0 : 1, WOOD[Math.floor(r() * 4)])); } },
  cardboard: (b, r) => { for (let i = 0; i < 9; i++) b.at((r() - 0.5) * 0.1, i * 0.035, (r() - 0.5) * 0.1, (r() - 0.5) * 0.25, () => b.box(M, [0xb08a5a, 0xa67f50, 0xbd986a][i % 3], 0, 0, 0, 1.0 + r() * 0.25, 0.03, 0.75)); for (let i = 0; i < 3; i++) b.at(0.9 + (r() - 0.5) * 0.3, i * 0.32, (r() - 0.5) * 0.2, r(), () => b.box(M, [0xb08a5a, 0xa67f50, 0xbd986a][i], 0, 0, 0, 0.45, 0.31, 0.36, 'b', 0.8)); },
  cart: (b, r) => { const c = 0x3f5a7a; for (const s of [-1, 1]) { b.bar(M, c, [-0.75, 0.32, s * 0.36], [0.75, 0.32, s * 0.36], 0.05); b.bar(M, c, [-0.75, 0.32, s * 0.3], [-1.35, 0.95, s * 0.25], 0.035); b.atE(0.25, 0.22, s * 0.44, Math.PI / 2, 0, 0, () => { b.lathe(M, 0x222326, 0, -0.04, 0, [[0.13, 0], [0.21, 0.01], [0.21, 0.07], [0.13, 0.08]], 14); b.cyl(M, 0x8a8f92, 0, -0.03, 0, 0.13, 0.13, 0.07, 10); }); b.bar(M, 0x55585a, [-0.6, 0, s * 0.3], [-0.6, 0.32, s * 0.3], 0.04); } b.bar(M, c, [-1.35, 0.95, -0.25], [-1.35, 0.95, 0.25], 0.035); for (let i = 0; i < 6; i++) b.box(M, WOOD[i % 4], -0.65 + i * 0.26, 0.35, 0, 0.23, 0.03, 0.8, ''); for (let k = 0; k < 6; k++) b.at(-0.35 + (k % 2) * 0.62, 0.38 + Math.floor(k / 2) * 0.22, (r() - 0.5) * 0.05, 0.05 * (k - 3), () => { crate(b, 0.58, 0.42, 0.2, 0, WOOD[k % 4]); if (k > 3) b.at(0, 0.09, 0, 0, () => heap(b, k % 2 ? 'peach' : 'tomato', 0.5, 0.34, 0, r, 0.07)); }); },
  sacks: (b, r) => { for (let i = 0; i < 6; i++) b.atE((i % 3) * 0.55 - 0.55 + (r() - 0.5) * 0.1, i < 3 ? 0.13 : 0.36, (r() - 0.5) * 0.15, 0, Math.PI / 2 + (r() - 0.5) * 0.3, 0, () => blob(b, 0, 0, 0, 0.42, 0.16, 0.26, [0xd3c19a, 0xe0d6bc, 0xc4a86a, 0xa9512f][i % 4], { seg: 9, rings: 5, full: true })); },
  cat: (b, r) => cat(b, 0, 0, 0, 0xc08a4a),
  greycat: (b) => cat(b, 0, 0, 0, 0x7a7672),
};
