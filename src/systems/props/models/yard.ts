import type { G } from '../geo';
import { L, G as Geo } from '../geo';
import type { Rng } from '../../../shared/rng';
import { GREEN, BLUE, SKY, BROWN, YELLOW, RED, CREAM, IRON, STEEL, CONC, WOOD, WHITE, TURQ, ORANGE, DKGREEN } from './street';
type M = (g: G, v: number, lod: number, r: Rng) => void;
type V3 = [number, number, number];
const pickc = (a: string[], v: number) => a[v % a.length];
const PLAY = [RED, YELLOW, BLUE, GREEN, ORANGE, SKY];

// ───────────────────────────────────────────────── playground: welded Soviet pipe, repainted every May
const swing: M = (g, v, lod) => {
  const a = PLAY[v % 6], b = PLAY[(v + 1) % 6]; g.mat(L.paint, a, 0.55);
  for (const s of [-1, 1]) { g.bar([s * 1.5, 0, 0.7], [s * 1.35, 2.15, 0], 0.03, 6); g.bar([s * 1.5, 0, -0.7], [s * 1.35, 2.15, 0], 0.03, 6); g.bar([s * 1.45, 0.75, 0.46], [s * 1.45, 0.75, -0.46], 0.018, 5); }
  g.mat(L.paint, b, 0.55); g.bar([-1.4, 2.15, 0], [1.4, 2.15, 0], 0.035, 7, 0.035, true);
  const seats = v % 2 ? [0] : [-0.6, 0.6];
  seats.forEach((x, i) => { const an = i ? -0.1 : 0.06; g.push().move(x, 2.12, 0).rotX(an); g.mat(L.rust, STEEL, 0.6, 0.4); for (const s of [-0.22, 0.22]) g.bar([s, 0, 0], [s, -1.62, 0], lod ? 0.012 : 0.009, 4); g.mat(L.wood, i ? PLAY[(v + 3) % 6] : WOOD); g.box(0, -1.66, 0, 0.5, 0.035, 0.24, { ch: 0.006 }); if (v % 2) { g.mat(L.paint, b, 0.55); g.tube([[-0.22, -1.3, 0.13], [0.22, -1.3, 0.13]], 0.012, 4); g.tube([[-0.22, -1.3, -0.13], [0.22, -1.3, -0.13]], 0.012, 4); g.box(0, -1.62, -0.13, 0.46, 0.3, 0.02); } g.pop(); });
  if (!lod) { g.mat(L.plain, '#A08A68'); for (const x of seats) { g.push().move(x, 0.012, 0); g.lathe([[0.55, 0], [0, 0.004]], 10); g.pop(); } }
};
const slide: M = (g, v, lod) => {
  const a = PLAY[(v + 2) % 6], b = PLAY[(v + 1) % 6]; g.mat(L.paint, a, 0.55);
  // ladder at the back (-Z), chute toward +Z
  for (const s of [-0.26, 0.26]) { g.bar([s, 0, -1.6], [s, 1.62, -0.85], 0.022, 5); g.tube([[s, 0.62, -1.42], [s, 2.3, -0.75], [s, 2.25, -0.35], [s, 1.75, -0.05]], 0.016, 5); g.bar([s, 0, -0.4], [s, 1.6, -0.4], 0.024, 5); }
  if (!lod) for (let i = 1; i < 7; i++) { const t = i / 7; g.bar([-0.26, 1.62 * t, -1.6 + 0.75 * t], [0.26, 1.62 * t, -1.6 + 0.75 * t], 0.013, 5); }
  g.mat(L.wood, WOOD); g.box(0, 1.6, -0.62, 0.54, 0.035, 0.5);
  const pr = (t: number): [number, number] => { const z = -0.38 + t * 2.4; const y = t < 0.8 ? 1.62 - (t / 0.8) * 1.3 : 0.32 - Math.sin(((t - 0.8) / 0.2) * Math.PI / 2) * 0.05; return [y, z]; };
  g.mat(L.paint, '#C2C6C4', 0.22, 0.75); g.grid(1, 8, (u, t) => { const [y, z] = pr(t); return [(u - 0.5) * 0.48, y, z]; });
  g.mat(L.paint, b, 0.55); for (const s of [-1, 1]) g.grid(1, 8, (u, t) => { const [y, z] = pr(t); return [s * 0.245, y - 0.05 + u * 0.2, z]; }); for (const s of [-0.22, 0.22]) g.bar([s, 0, 1.55], [s, 0.42, 1.5], 0.02, 5);
};
const sandbox: M = (g, v, lod) => {
  const R = 1.55; g.mat(L.wood, pickc([GREEN, BLUE, YELLOW], v)); for (const s of [-1, 1]) { g.box(0, 0, s * R, 2 * R + 0.12, 0.28, 0.06); g.box(s * R, 0, 0, 0.06, 0.28, 2 * R); g.box(0, 0.27, s * R, 2 * R + 0.3, 0.04, 0.24, { ch: 0.006 }); }
  g.mat(L.plain, '#DCC698', 0.95); g.grid(8, 8, (a, b) => { const x = (a - 0.5) * 2 * R, z = (b - 0.5) * 2 * R; return [x, 0.15 + Math.sin(x * 2.3 + v) * 0.035 + Math.cos(z * 2.9 + x) * 0.03, z]; }, { two: false });
  // the mushroom: white stem, red cap, white dots
  g.mat(L.paint, WHITE, 0.6); g.lathe([[0.14, 0], [0.1, 0.4], [0.1, 1.95]], 10, { smooth: true }); const cap = pickc([RED, ORANGE, '#4F7FA8'], v), n = lod ? 10 : 18;
  g.mat(L.paint, cap, 0.5); g.push().move(0, 1.78, 0); g.lathe([[1.28, 0], [1.24, 0.1], [0.95, 0.36], [0.5, 0.56], [0, 0.62]], n, { smooth: true }); g.mat(L.paint, CREAM, 0.7); g.lathe([[0.1, 0.12], [1.28, 0]], n, { sh: [0.6, 0.85] });
  if (!lod) { g.mat(L.paint, WHITE, 0.5); for (let i = 0; i < 11; i++) { const a = i * 2.4, rr = 0.35 + (i % 3) * 0.32; g.push().rotY(a).move(rr, 0.62 - rr * rr * 0.4 + (rr > 0.9 ? -0.02 : 0), 0).rotZ(-rr * 0.75); g.ball(0, 0, 0, 0.1, 0.022, 0.1, 8, 2, { y0: 0 }); g.pop(); } } g.pop();
  if (!lod) { g.mat(L.plain, RED, 0.4); g.push().move(0.7, 0.18, 0.8).rotZ(0.4); g.lathe([[0.07, 0], [0.1, 0.17], [0.09, 0.17], [0.065, 0.02]], 9); g.pop(); g.mat(L.plain, YELLOW, 0.4); g.box(-0.6, 0.19, 0.9, 0.07, 0.02, 0.1); g.bar([-0.6, 0.2, 0.95], [-0.62, 0.22, 1.15], 0.01, 4); }
};
const seesaw: M = (g, v) => { g.mat(L.paint, PLAY[v % 6], 0.55); for (const s of [-1, 1]) g.tube([[-0.28, 0, s * 0.14], [0, 0.52, s * 0.14], [0.28, 0, s * 0.14]], 0.022, 5); g.push().move(0, 0.54, 0).rotZ(0.14); g.mat(L.wood, PLAY[(v + 1) % 6]); g.box(0, 0, 0, 2.7, 0.045, 0.22, { ch: 0.008 }); g.mat(L.paint, STEEL, 0.5, 0.4); for (const s of [-1, 1]) g.tube([[s * 0.95, 0.04, 0.1], [s * 0.93, 0.27, 0.1], [s * 0.93, 0.27, -0.1], [s * 0.95, 0.04, -0.1]], 0.012, 5); g.pop(); g.mat(L.plain, '#2B2C2E'); for (const s of [-1, 1]) { g.push().move(s * 1.28, 0, 0); g.lathe([[0.2, 0], [0.22, 0.06], [0.2, 0.11], [0.1, 0.11]], 10); g.pop(); } };
const dome: M = (g, v, lod) => {
  const R = 1.45, n = 10, rows = 4, P = (i: number, j: number): V3 => { const a = ((i + (j % 2) * 0.5) / n) * 6.2832, e = (j / rows) * 1.35; return [Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R * 1.06, Math.sin(a) * Math.cos(e) * R]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { g.mat(L.paint, PLAY[(j + v) % 6], 0.55); const s = lod ? 3 : 5; g.bar(P(i, j + 1), P(i + 1, j + 1), 0.016, s); g.bar(P(i, j), P(j % 2 ? i + 1 : i, j + 1), 0.016, s); g.bar(P(i, j), P(j % 2 ? i : i - 1, j + 1), 0.016, s); }
};
const rocket: M = (g, v, lod) => {
  // «ракета»: pipe ribs around three floors, nose cone and fins
  const c1 = v ? RED : BLUE, c2 = v ? YELLOW : RED, n = 10, prof: [number, number][] = [[0.62, 0.35], [0.84, 1.2], [0.86, 2.2], [0.7, 3.2], [0.36, 3.95]];
  g.mat(L.paint, c1, 0.55); for (let i = 0; i < n; i++) { if (i === 0) continue; const a = (i / n) * 6.2832 + Math.PI / 2; g.tube(prof.map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r] as V3), 0.018, lod ? 3 : 5); }
  g.mat(L.paint, c2, 0.55); for (const [r, y] of [[0.62, 0.35], [0.84, 1.2], [0.86, 2.2], [0.7, 3.2]]) g.tube(Geo.arc(0, 0, r, 0, 6.2832, 14).map((p) => [p[0], y, p[1]] as V3), 0.022, lod ? 3 : 5);
  g.mat(L.paint, c2, 0.5); g.push().move(0, 3.9, 0); g.lathe([[0.42, 0], [0.36, 0.25], [0.16, 0.75], [0, 1.05]], 12, { smooth: true }); g.pop(); g.mat(L.corrugated, '#A9A79C'); for (const y of [1.2, 2.2]) { g.push().move(0, y, 0); g.lathe([[0.84, 0], [0, 0.01]], 12, { a0: 0.6, a1: 5.6 }); g.lathe([[0, -0.01], [0.84, -0.02]], 12, { a0: 0.6, a1: 5.6 }); g.pop(); }
  for (let i = 0; i < 4; i++) { g.push().rotY((i / 4) * 6.2832 + 0.785); g.mat(L.paint, c1, 0.55); g.extrude([[0.6, 0.45], [1.15, 0], [1.2, 0.1], [0.86, 1.35]], -0.012, 0.012); g.pop(); }
  g.mat(L.paint, STEEL); for (const s of [-0.2, 0.2]) g.bar([s, 0, 0.95], [s, 3.2, 0.62], 0.014, 4); if (!lod) for (let i = 1; i < 11; i++) g.bar([-0.2, i * 0.29, 0.95 - i * 0.03], [0.2, i * 0.29, 0.95 - i * 0.03], 0.01, 4);
};
const carousel: M = (g, v) => { g.mat(L.paint, STEEL, 0.5, 0.3); g.cyl(0, 0, 0, 0.07, 0.8, 8); g.mat(L.wood, PLAY[(v + 1) % 6]); g.cyl(0, 0.16, 0, 0.88, 0.05, 16); g.mat(L.paint, PLAY[v % 6], 0.55); g.tube(Geo.arc(0, 0, 0.74, 0, 6.2832, 16).map((p) => [p[0], 0.78, p[1]] as V3), 0.018, 5); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832, c = Math.cos(a), s = Math.sin(a); g.tube([[c * 0.78, 0.2, s * 0.78], [c * 0.74, 0.78, s * 0.74], [c * 0.06, 0.78, s * 0.06]], 0.015, 5); g.push().rotY(-a - 0.52).move(0.52, 0.42, 0); g.mat(L.wood, PLAY[(v + i) % 6]); g.box(0, 0, 0, 0.24, 0.03, 0.4); g.mat(L.paint, PLAY[v % 6], 0.55); g.pop(); } };
const playset: M = (g, v, lod) => {
  // two plastic-roofed towers, bridge, slide, tube
  const c = [[RED, YELLOW, BLUE], ['#5F9A4E', ORANGE, SKY], ['#7A5FA0', YELLOW, TURQ]][v % 3], post = v === 1 ? '#A57B4E' : '#6E7F86';
  for (const x of [-1.3, 1.3]) {
    g.mat(v === 1 ? L.wood : L.paint, post, 0.55); for (const a of [-0.6, 0.6]) for (const b of [-0.6, 0.6]) g.bar([x + a, 0, b], [x + a, x < 0 ? 2.45 : 2.15, b], 0.05, 6, 0.05, true);
    const fl = x < 0 ? 1.15 : 0.9; g.mat(L.plain, '#7E8488'); g.box(x, fl, 0, 1.3, 0.05, 1.3); g.mat(L.plain, c[x < 0 ? 0 : 1], 0.45);
    if (x < 0) { for (let i = 0; i < 4; i++) { g.push().move(x, 2.4, 0).rotY((i * Math.PI) / 2); g.triangle([-0.85, 0, 0.85], [0.85, 0, 0.85], [0, 0.85, 0]); g.triangle([0.85, -0.01, 0.85], [-0.85, -0.01, 0.85], [0, 0.84, 0], 0.7); g.pop(); } } else { g.push().move(x, 2.1, 0).rotX(Math.PI / 2); g.lathe([[0.72, -0.72], [0.72, 0.72]], 12, { a0: Math.PI, a1: Math.PI * 2 }); g.pop(); g.push().move(x, 2.1, 0).rotX(Math.PI / 2); g.lathe([[0.7, 0.72], [0.7, -0.72]], 12, { a0: Math.PI, a1: Math.PI * 2 }); g.pop(); }
    g.mat(L.plain, c[2], 0.45); g.box(x, fl + 0.05, -0.6, 1.1, 0.65, 0.04, { ch: 0.012 }); if (x > 0) g.box(x + 0.6, fl + 0.05, 0, 0.04, 0.65, 1.1, { ch: 0.012 });
  }
  g.mat(L.wood, WOOD); for (let i = 0; i < 7; i++) g.box(-0.6 + i * 0.2, 0.98 - Math.sin(((i + 0.5) / 7) * Math.PI) * 0.12 + (6 - i) * 0.03, 0, 0.17, 0.04, 0.9); g.mat(L.plain, '#3E5F86'); for (const z of [-0.5, 0.5]) for (const h of [0.45, 0.85]) g.tube([[-0.7, 1.15 + h, z], [0, 0.95 + h, z], [0.7, 0.92 + h, z]], 0.014, 4);
  // slide from tower A to +Z
  g.mat(L.plain, c[1], 0.35); const pr = (t: number): V3 => [0, t < 0.82 ? 1.2 - (t / 0.82) * 0.95 : 0.25, 0.6 + t * 2.0]; g.push().move(-1.3, 0, 0); g.grid(4, 9, (u, t) => { const p = pr(t), a = (u - 0.5) * 2; return [a * 0.27, p[1] + Math.pow(Math.abs(a), 3) * 0.17, p[2]]; }); g.pop();
  // climbing holds + ladder on tower B
  if (!lod) { g.mat(L.paint, post, 0.5); for (let i = 1; i < 5; i++) g.bar([1.0, i * 0.2, 0.62 + (4 - i) * 0.05], [1.6, i * 0.2, 0.62 + (4 - i) * 0.05], 0.016, 5); for (const x of [1.0, 1.6]) g.bar([x, 0, 0.85], [x, 1.5, 0.6], 0.018, 5); }
  g.mat(L.plain, '#A8695B', 0.95); g.box(0, 0.0, 0.7, 5.2, 0.025, 4.6, { no: 'y' });
};
const spring: M = (g, v) => { g.mat(L.paint, '#3A3F42', 0.4, 0.3); const pts: V3[] = []; for (let i = 0; i <= 30; i++) { const a = i * 0.9; pts.push([Math.cos(a) * 0.1, 0.03 + i * 0.012, Math.sin(a) * 0.1]); } g.tube(pts, 0.014, 4); const c = PLAY[v % 6], p: [number, number][] = v === 0 ? [[-0.42, 0.62], [-0.3, 0.45], [0.2, 0.45], [0.42, 0.55], [0.5, 0.78], [0.38, 0.98], [0.22, 0.9], [0.18, 0.68], [-0.15, 0.62]] : v === 1 ? [[-0.4, 0.42], [0.4, 0.42], [0.48, 0.55], [0.32, 0.58], [0.2, 0.82], [-0.12, 0.82], [-0.2, 0.6], [-0.46, 0.58]] : [[-0.5, 0.6], [-0.2, 0.42], [0.25, 0.46], [0.5, 0.62], [0.3, 0.74], [0.05, 0.78], [-0.05, 0.95], [-0.18, 0.72], [-0.36, 0.7], [-0.5, 0.86]]; for (const s of [-1, 1]) { g.mat(L.plain, c, 0.45); g.extrude(p, s * 0.13 - 0.012, s * 0.13 + 0.012); } g.mat(L.plain, '#2F3336'); g.box(-0.05, 0.6, 0, 0.3, 0.035, 0.28); g.bar([0.2, 0.78, -0.22], [0.2, 0.78, 0.22], 0.014, 5); g.mat(L.paint, STEEL); g.box(0, 0, 0, 0.35, 0.03, 0.35); };
const ladder_wall: M = (g, v, lod) => { for (let i = 0; i < 4; i++) { g.mat(L.paint, PLAY[(i + v) % 6], 0.55); const x = -1.3 + i * 0.866; g.bar([x, 0, 0], [x, 2.3, 0], 0.024, 6, 0.024, true); if (i < 3) { const n = i === 1 ? 4 : 7; for (let j = 1; j <= n; j++) g.bar([x, (j * 2.25) / n, 0], [x + 0.866, (j * 2.25) / n, 0], 0.015, lod ? 3 : 5); } } g.mat(L.paint, PLAY[(v + 2) % 6], 0.55); g.tube(Geo.arc(0, 2.3, 1.3, 0, Math.PI, 12, 0, 0.5), 0.02, 5); };

// ───────────────────────────────────────────────── sport
function net(g: G, a: V3, b: V3, c: V3, d: V3, col = '#DAD8CC') { g.st({ l: L.chain, c: col, to: 'cut' }); g.quad(a, b, c, d, { two: true }); }
function goalF(g: G, w: number, h: number, d: number, r: number, c: string, stripes: boolean) {
  const n = stripes ? 6 : 1; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { g.mat(L.paint, i % 2 ? RED : c, 0.5); g.bar([(s * w) / 2, (i * h) / n, 0], [(s * w) / 2, ((i + 1) * h) / n, 0], r, 6); } g.mat(L.paint, c, 0.5); const m = stripes ? 9 : 1; for (let i = 0; i < m; i++) { g.mat(L.paint, i % 2 ? RED : c, 0.5); g.bar([-w / 2 + (i * w) / m, h, 0], [-w / 2 + ((i + 1) * w) / m, h, 0], r, 6); }
  g.mat(L.paint, '#8C9196', 0.6); for (const s of [-1, 1]) { g.tube([[(s * w) / 2, h, 0], [(s * w) / 2, h, -d * 0.4], [(s * w) / 2, 0, -d], [(s * w) / 2, 0, 0]], r * 0.5, 4); net(g, [(s * w) / 2, 0, 0], [(s * w) / 2, 0, -d], [(s * w) / 2, h, -d * 0.4], [(s * w) / 2, h, 0]); } g.mat(L.paint, '#8C9196', 0.6); g.bar([-w / 2, 0, -d], [w / 2, 0, -d], r * 0.5, 4); net(g, [-w / 2, 0, -d], [w / 2, 0, -d], [w / 2, h, -d * 0.4], [-w / 2, h, -d * 0.4]); net(g, [-w / 2, h, -d * 0.4], [w / 2, h, -d * 0.4], [w / 2, h, 0], [-w / 2, h, 0]);
}
const goal: M = (g, v) => goalF(g, 3, 2, 1.0, 0.04, WHITE, v === 0);
const goal_big: M = (g) => goalF(g, 7.32, 2.44, 1.8, 0.06, WHITE, false);
const hoop: M = (g, v, lod) => { const c = pickc([BLUE, '#5A6267', GREEN], v); g.mat(L.paint, c, 0.55); g.bar([0, 0, -0.9], [0, 2.9, -0.9], 0.07, 8, 0.06); g.bar([0, 2.8, -0.9], [0, 3.35, -0.02], 0.045, 6); g.bar([0, 2.3, -0.9], [0, 3.0, -0.02], 0.03, 5); g.mat(v === 1 ? L.paint : L.wood, v === 1 ? '#E9E7DE' : '#DCD3BC', 0.55); g.box(0, 2.9, 0, 1.8, 1.05, 0.04, { ch: 0.006 }); g.mat(L.paint, v === 2 ? BLUE : RED, 0.55); for (const s of [-1, 1]) { g.box(s * 0.3, 3.0, 0.024, 0.05, 0.45, 0.006); g.box(s * 0.875, 2.9, 0.024, 0.05, 1.05, 0.006); } for (const y of [3.0, 3.42]) g.box(0, y, 0.024, 0.6, 0.05, 0.006); g.box(0, 2.9, 0.024, 1.8, 0.05, 0.006); g.box(0, 3.9, 0.024, 1.8, 0.05, 0.006); g.mat(L.paint, ORANGE, 0.5); g.tube(Geo.arc(0, 0, 0.225, 0, 6.2832, lod ? 8 : 14).map((p) => [p[0], 3.05, 0.27 + p[1]] as V3), 0.011, 5); if (!lod && v !== 2) { g.st({ l: L.chain, c: WHITE, to: 'cut' }); g.push().move(0, 2.65, 0.27); g.lathe([[0.13, 0], [0.22, 0.4]], 12); g.lathe([[0.215, 0.4], [0.125, 0]], 12); g.pop(); } };
const volley: M = (g) => { g.mat(L.paint, '#5A6267', 0.55); for (const s of [-1, 1]) g.bar([s * 4.75, 0, 0], [s * 4.75, 2.55, 0], 0.045, 7, 0.045, true); net(g, [-4.7, 1.45, 0], [4.7, 1.45, 0], [4.7, 2.42, 0], [-4.7, 2.42, 0], '#3A3E40'); g.mat(L.fabric, WHITE); g.box(0, 2.4, 0, 9.4, 0.06, 0.012); };
const tennis_net: M = (g) => { g.mat(L.paint, '#2F4F3E', 0.55); for (const s of [-1, 1]) g.bar([s * 5.6, 0, 0], [s * 5.6, 1.08, 0], 0.045, 7, 0.045, true); net(g, [-5.6, 0.05, 0], [5.6, 0.05, 0], [5.6, 1.0, 0], [-5.6, 1.0, 0], '#26292B'); g.mat(L.fabric, WHITE); g.box(0, 0.96, 0, 11.2, 0.07, 0.014); };
const pullup: M = (g, v) => { const c = v ? '#D8B040' : BLUE; g.mat(L.paint, c, 0.55); [-1.2, 0, 1.2].forEach((x, i) => g.bar([x, 0, 0], [x, 2.55 - (i === 2 ? 0.45 : 0), 0], 0.045, 7, 0.045, true)); g.mat(L.paint, v ? BLUE : '#D8B040', 0.45); g.bar([-1.2, 2.45, 0], [0, 2.45, 0], 0.017, 6); g.bar([0, 2.0, 0], [1.2, 2.0, 0], 0.017, 6); for (const s of [-1, 1]) { g.bar([s * 0.28 - 2.2, 0, 0.7], [s * 0.28 - 2.2, 1.3, 0.7], 0.03, 6); g.bar([s * 0.28 - 2.2, 0, -0.7], [s * 0.28 - 2.2, 1.3, -0.7], 0.03, 6); g.bar([s * 0.28 - 2.2, 1.3, -0.95], [s * 0.28 - 2.2, 1.3, 0.95], 0.022, 6); } };
const trainer: M = (g, v) => {
  const Y = '#E0B93A', B = '#3F74A8'; g.mat(L.concrete, CONC); g.cyl(0, 0, 0, 0.24, 0.03, 12); g.mat(L.paint, B, 0.45); g.bar([0, 0, 0], [0, 1.45, 0], 0.05, 8, 0.05, true); g.mat(L.paint, Y, 0.45);
  if (v === 0) { for (const s of [-1, 1]) { const a = s * 0.35; g.bar([s * 0.08, 1.3, 0], [s * 0.16, 0.25, a], 0.022, 6); g.box(s * 0.16, 0.22, a, 0.14, 0.03, 0.34); g.bar([s * 0.1, 1.25, 0], [s * 0.2, 1.65, -a * 0.8], 0.018, 5); } } // walker
  else if (v === 1) { g.box(0, 0.42, 0.45, 0.4, 0.04, 0.36); g.box(0, 0.5, 0.66, 0.4, 0.45, 0.04); g.bar([0, 0.4, 0.45], [0, 0.4, 0], 0.03, 6); for (const s of [-1, 1]) g.tube([[s * 0.05, 1.4, 0], [s * 0.42, 1.35, 0.25], [s * 0.42, 1.0, 0.4]], 0.018, 5); } // chest press
  else if (v === 2) { g.tube(Geo.arc(0, 1.15, 0.4, 0, 6.2832, 18, 0.12), 0.02, 5); g.bar([-0.4, 1.15, 0.12], [0.4, 1.15, 0.12], 0.014, 5); g.bar([0, 1.15, 0], [0, 1.15, 0.12], 0.03, 6); } // tai-chi wheel
  else if (v === 3) { g.cyl(0.45, 0.12, 0, 0.17, 0.05, 12); g.cyl(-0.45, 0.12, 0, 0.17, 0.05, 12); g.bar([-0.45, 0.1, 0], [0.45, 0.1, 0], 0.03, 6); g.tube(Geo.arc(0, 1.2, 0.5, 0, Math.PI, 10, 0, 0.12), 0.02, 5); } // twister
  else { g.box(0.15, 0.45, 0.5, 0.36, 0.04, 0.34); g.bar([0.15, 0.42, 0.5], [0, 0.42, 0], 0.03, 6); for (const s of [-1, 1]) g.bar([0.15 + s * 0.1, 0.3, 0.05], [0.15 + s * 0.1, 0.55, -0.1], 0.02, 5); g.box(0.15, 0.5, 0.68, 0.36, 0.42, 0.04); }
  g.mat(L.plain, '#EFEAD8'); g.box(0, 1.2, 0.052, 0.16, 0.2, 0.008);
};
const pingpong: M = (g, v) => { g.mat(v ? L.concrete : L.paint, v ? '#8FA69A' : '#2F6B5A', 0.6); g.box(0, 0.7, 0, 2.74, 0.06, 1.52, { ch: 0.012 }); g.mat(L.concrete, CONC); for (const x of [-0.85, 0.85]) g.box(x, 0, 0, 0.18, 0.7, 1.1, { ch: 0.02 }); g.mat(L.paint, WHITE); g.box(0, 0.76, 0, 0.03, 0.003, 1.52); g.box(0, 0.76, 0, 2.74, 0.003, 0.02); g.mat(L.paint, STEEL, 0.5, 0.4); g.box(0, 0.76, 0, 0.012, 0.15, 1.7); };
const picnic: M = (g, v) => { const c = v ? '#7A5A3C' : '#A57B4E'; g.mat(L.wood, c); for (let i = 0; i < 5; i++) g.box(0, 0.73, -0.32 + i * 0.16, 1.9, 0.04, 0.145); for (const s of [-1, 1]) { for (const o of [0, 0.15]) g.box(0, 0.44, s * (0.62 + o), 1.9, 0.04, 0.14); g.push().move(s * 0.7, 0, 0); g.bar([0, 0, 0.72], [0, 0.72, 0.25], 0.035, 4); g.bar([0, 0, -0.72], [0, 0.72, -0.25], 0.035, 4); g.box(0, 0.38, 0, 0.05, 0.08, 1.6); g.pop(); } };

// ───────────────────────────────────────────────── yard life
const CLOTH = ['#EDE8DC', '#A9BBC9', '#D9A08B', '#E6CF8E', '#7FA6C2', '#B9C9A3', '#C98F86', '#F3EEE2', '#5F7FA8', '#A8443A', '#E7E2D4', '#8E7FA0'];
/** far washing: posts and a row of plain coloured cloths */
function laundryFar(g: G, v: number, r: Rng, c: string) {
  g.mat(L.paint, c, 0.7); for (const s of [-1, 1]) g.box(s * 2.6, 0, 0, 0.07, 2.12, 0.07, { no: 'yY' }); let x = -2.3 + r() * 0.5;
  while (x < 1.8) { const w = 0.45 + r() * 1.1, h = 0.6 + r() * 0.8, z = v % 3 ? 0.35 : 0; g.mat(L.fabric, CLOTH[Math.floor(r() * CLOTH.length)], 0.95); g.quad([x, 2.0 - h, z], [x + w, 2.0 - h, z], [x + w, 2.0, z], [x, 2.0, z], { two: true }); x += w + 0.1 + r() * 0.5; }
}
function garment(g: G, r: Rng, x: number, y: number, z: number): number {
  const k = r(), c = CLOTH[Math.floor(r() * CLOTH.length)], c2 = CLOTH[Math.floor(r() * CLOTH.length)]; g.mat(L.fabric, c, 0.95);
  const wave = (a: number, b: number) => Math.sin(a * 11 + x * 3) * 0.022 * b + Math.sin(a * 5 + x) * 0.03 * b; let w = 0.5;
  const piece = (cx: number, w0: number, y0: number, y1: number, w1 = w0, col = c, nu = 3, nv = 4) => { g.mat(L.fabric, col, 0.95); g.grid(nu, nv, (a, b) => { const ww = w0 + (w1 - w0) * b; return [x + cx + (a - 0.5) * ww, y - y0 - (y1 - y0) * b, z + wave(a, b)]; }, { sway: (_a, b) => Math.max(0.02, ((y0 + (y1 - y0) * b) / 1.5) * 0.9), sh: (a, b) => 0.94 + 0.08 * Math.sin(a * 11 + x * 3) - b * 0.04 }); };
  if (k < 0.34) { // bed sheet / duvet cover
    w = 1.3 + r() * 0.5; const h = 1.05 + r() * 0.4; piece(w / 2, w, 0, h, w, c, 6, 3); if (r() < 0.45) for (let i = 0; i < 4; i++) { g.mat(L.fabric, c2, 0.95); const xx = (w * (i + 0.5)) / 4; g.grid(1, 4, (a, b) => { const u = (xx + (a - 0.5) * 0.1) / w; return [x + xx + (a - 0.5) * 0.1, y - h * b, z + wave(u, b) + 0.004]; }, { two: false, sway: (_a, b) => Math.max(0.02, (h * b / 1.5) * 0.9) }); }
  } else if (k < 0.62) { w = 0.52; piece(0.26, 0.46, 0, 0.66, 0.48, c, 2, 3); piece(0.0, 0.2, 0.0, 0.2, 0.15, c, 1, 2); piece(0.52, 0.2, 0.0, 0.2, 0.15, c, 1, 2); w = 0.66; } // T-shirt
  else if (k < 0.78) { w = 0.44; piece(0.21, 0.4, 0, 0.24, 0.4, c, 2, 1); piece(0.1, 0.18, 0.24, 0.95, 0.15, c, 1, 2); piece(0.32, 0.18, 0.24, 0.95, 0.15, c, 1, 2); } // trousers
  else if (k < 0.9) { w = 0.5; piece(0.25, 0.48, 0, 0.75, 0.48, c, 2, 3); } // towel
  else { w = 0.42; for (let i = 0; i < 4; i++) piece(0.05 + i * 0.1, 0.07, 0, 0.2, 0.06, c2, 1, 1); } // socks
  if (r() < 0.9) { g.mat(L.wood, '#D9B26A'); g.box(x + 0.04, y - 0.05, z, 0.012, 0.09, 0.02); g.box(x + w - 0.06, y - 0.05, z, 0.012, 0.09, 0.02); }
  return w + 0.07 + r() * 0.12;
}
const laundry: M = (g, v, lod, r) => {
  const c = pickc([GREEN, '#7E8488', BLUE, BROWN], v); g.mat(L.paint, c, 0.7); if (lod) { laundryFar(g, v, r, c); return; } const lines = v % 3 === 0 ? [-0.5, 0, 0.5] : [-0.35, 0.35];
  for (const s of [-1, 1]) { g.bar([s * 2.6, 0, 0], [s * 2.6, 2.12, 0], 0.035, 6, 0.035, true); g.bar([s * 2.6, 2.08, -0.62], [s * 2.6, 2.08, 0.62], 0.022, 5, 0.022, true); }
  for (const z of lines) { g.mat(L.plain, '#D9D6CC'); const n = 4; for (let i = 0; i < n; i++) { const f = (t: number): V3 => [-2.6 + 5.2 * t, 2.08 - Math.sin(t * Math.PI) * 0.09, z]; g.bar(f(i / n), f((i + 1) / n), 0.0055, 3); }
    let x = -2.35 + r() * 0.8; while (x < 1.9) { if (r() < 0.16) { x += 0.4 + r() * 0.6; continue; } const t = (x + 2.6) / 5.2; const w = garment(g, r, x, 2.08 - Math.sin(t * Math.PI) * 0.09, z); x += w; } }
  if (!lod && v % 2) { g.mat(L.plain, '#C96A5E', 0.4); g.push().move(1.9, 0, 0.5); g.lathe([[0.17, 0], [0.24, 0.2], [0.26, 0.21], [0.22, 0.19]], 12); g.pop(); }
  if (!lod && v % 3 === 1) { g.mat(L.wood, '#B08D62'); g.bar([0.2, 0, 0.75], [0.0, 2.0, 0.34], 0.016, 4); }
};
const carpet: M = (g, v) => { g.mat(L.paint, pickc([GREEN, BLUE, '#7E8488', RED], v), 0.7); for (const s of [-1, 1]) g.bar([s * 1.1, 0, 0], [s * 1.1, 1.75, 0], 0.032, 6); g.bar([-1.1, 1.75, 0], [1.1, 1.75, 0], 0.03, 6, 0.03, true); g.bar([-1.1, 1.05, 0], [1.1, 1.05, 0], 0.024, 6);
  if (v % 2) { // the wall carpet, out for a beating
    const w = 1.5, H = 1.35; const f = (a: number, b: number): V3 => { const t = b * 2 - 1; return [(a - 0.5) * w, 1.79 - Math.abs(t) * (t < 0 ? H : H * 0.6), t * 0.05 + (t < 0 ? -0.01 : 0.01)]; }; const layers: [string, number, number][] = [['#8E2F2C', 0, 0], ['#D9B26A', 0.07, 0.003], ['#7A2A2C', 0.1, 0.006], ['#2F4660', 0.2, 0.009], ['#A8443A', 0.24, 0.012]];
    for (const [c, m, o] of layers) { g.mat(L.fabric, c, 0.98); g.grid(4, 16, (a, b) => { const p = f(m + a * (1 - 2 * m), m * 0.5 + b * (1 - m)); const s = p[2] < 0 ? -1 : 1; return [p[0], p[1] + (Math.abs(p[2]) < 0.012 ? o : 0), p[2] + s * o]; }, { two: m === 0 ? true : false }); if (m) g.grid(4, 16, (a, b) => { const p = f(m + (1 - a) * (1 - 2 * m), m * 0.5 + b * (1 - m)); const s = p[2] < 0 ? -1 : 1; return [p[0], p[1] + (Math.abs(p[2]) < 0.012 ? o : 0), p[2] + s * o]; }, { two: false }); }
  } };
const domino: M = (g, v) => {
  const c = pickc([GREEN, BROWN, BLUE], v); g.mat(L.paint, '#5A6267'); for (const x of [-0.45, 0.45]) { g.bar([x, 0, 0], [x, 0.7, 0], 0.035, 6); for (const s of [-1, 1]) g.bar([x, 0, s * 0.72], [x, 0.42, s * 0.72], 0.032, 6); }
  g.mat(L.wood, c); for (let i = 0; i < 4; i++) g.box(0, 0.7, -0.27 + i * 0.18, 1.35, 0.035, 0.17); for (const s of [-1, 1]) for (const o of [-0.075, 0.075]) g.box(0, 0.42, s * 0.72 + o, 1.35, 0.035, 0.135);
  if (v === 1) { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.mat(L.plain, (i + j) % 2 ? '#3A2A20' : '#E6D9B8', 0.6); g.box(-0.18 + i * 0.05, 0.735, -0.18 + j * 0.05, 0.05, 0.003, 0.05, { no: 'y' }); } for (let i = 0; i < 11; i++) { g.mat(L.plain, i % 2 ? '#2B2320' : '#EADFC2', 0.4); g.cyl(-0.18 + ((i * 3) % 8) * 0.05, 0.738, -0.18 + ((i * 5) % 8) * 0.05, 0.014, 0.05, 6, { r1: 0.007 }); } }
  else { // a left-over game of kozel
    let x = -0.25, z = 0; for (let i = 0; i < 9; i++) { g.mat(L.plain, '#EDE6D2', 0.4); const t = i === 4; g.box(x, 0.735, z, t ? 0.024 : 0.048, 0.01, t ? 0.048 : 0.024); g.mat(L.plain, '#2B2320'); g.box(x, 0.746, z, 0.003, 0.001, 0.02); x += 0.05; if (i === 5) z += 0.03; } g.mat(L.plain, '#C9CFC6', 0.2); g.cyl(0.45, 0.735, 0.18, 0.033, 0.1, 8); }
};
function tyre(g: G, y: number, R = 0.33, c = '#3A3C3E', n = 14) { g.mat(L.paint, c, 0.7); g.push().move(0, y, 0); g.lathe([[R * 0.62, 0.02], [R * 0.9, 0], [R, 0.05], [R, 0.14], [R * 0.9, 0.19], [R * 0.62, 0.17]], n, { smooth: true }); g.pop(); }
const flowers = (g: G, y: number, R: number, n: number, k: number) => { for (let i = 0; i < n; i++) { const a = g.rnd() * 6.28, q = Math.sqrt(g.rnd()) * R, h = 0.1 + g.rnd() * 0.18, x = Math.cos(a) * q, z = Math.sin(a) * q; g.mat(L.plain, i % 3 ? '#56773F' : '#6E8B4E'); g.push().move(x, y, z).rotY(a); g.triangle([-0.05, 0, 0], [0.05, 0, 0], [0.02, h, 0.05]); g.triangle([0.05, 0, 0], [-0.05, 0, 0], [0.02, h, 0.05]); g.triangle([0, 0, 0.05], [0, 0, -0.05], [0.05, h * 0.9, 0]); g.triangle([0, 0, -0.05], [0, 0, 0.05], [0.05, h * 0.9, 0]); g.pop(); if (i % 2 === 0) { g.mat(L.plain, [['#D0544A', '#E9B6BE'], ['#E2B93B', '#CF7A35'], ['#A678A8', '#F0EBDD']][k % 3][i % 4 ? 0 : 1], 0.8); g.ball(x + 0.02, y + h, z, 0.035, 0.028, 0.035, 5, 3); } } };
const tyre_tub: M = (g, v) => { const c = [WHITE, SKY, YELLOW, '#D9A08B', '#B9C9A3', '#5A7FA0'][v % 6]; tyre(g, 0, 0.33, c); if (v % 2) tyre(g, 0.18, 0.3, [RED, WHITE, GREEN][v % 3]); const y = v % 2 ? 0.33 : 0.15; g.mat(L.plain, '#5B4632'); g.push().move(0, y, 0); g.lathe([[0.22, 0], [0, 0.03]], 10); g.pop(); flowers(g, y, 0.22, 18, v); };
const tyre_swan: M = (g, v) => {
  const c = v === 1 ? '#2B2D30' : WHITE; g.mat(L.paint, c, 0.6); // cut tyre: body bowl with wings, S-neck, red beak
  g.push().move(0, 0.05, 0); g.lathe([[0.16, 0], [0.32, 0.06], [0.37, 0.18], [0.33, 0.3], [0.29, 0.3], [0.3, 0.17], [0.15, 0.05]], 14, { smooth: true }); g.pop();
  for (const s of [-1, 1]) g.grid(5, 3, (a, b) => [s * (0.34 + b * 0.12 - a * a * 0.12), 0.22 + b * (0.32 + a * 0.1), 0.2 - a * 0.62 - b * 0.06], {});
  const neck: V3[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; neck.push([0, 0.3 + t * 0.72 + Math.sin(t * 3.1) * 0.05, 0.3 + Math.sin(t * 4.4) * 0.17 - t * 0.02]); } for (let i = 0; i < 12; i++) g.bar(neck[i], neck[i + 1], 0.055 - i * 0.0016, 7, 0.053 - i * 0.0016); const h = neck[12]; g.ball(h[0], h[1] + 0.02, h[2] + 0.03, 0.06, 0.055, 0.085, 8, 6); g.mat(L.paint, '#C9452E', 0.5); g.bar([0, h[1] + 0.01, h[2] + 0.1], [0, h[1] - 0.04, h[2] + 0.22], 0.026, 6, 0.006); g.mat(L.plain, '#15171A'); for (const s of [-1, 1]) g.ball(s * 0.05, h[1] + 0.035, h[2] + 0.06, 0.011, 0.011, 0.011, 5, 4);
  g.mat(L.plain, '#5B4632'); g.push().move(0, 0.24, 0); g.lathe([[0.28, 0], [0, 0.03]], 10); g.pop(); flowers(g, 0.25, 0.22, 20, v);
};
const shed: M = (g, v, lod, r) => {
  const w = 2.4, d = 1.9, h = 1.95, k = v % 3; const cols = k === 0 ? [GREEN, '#6F8F72', '#7E8488', '#8A6A48'] : k === 1 ? ['#8A6A48', '#7A5A3C', '#A08A68', '#6F97B0'] : ['#8E4B3A', '#7E8488', '#A09484', '#5F7F6A'];
  if (lod) { g.mat(k === 1 ? L.wood : L.rust, cols[0], 0.85); g.box(0, 0, 0, w, h, d, { no: 'yY' }); g.push().move(0, h + 0.05, 0).rotX(0.12); g.mat(k === 2 ? L.rust : L.slate, k === 2 ? '#A9674B' : '#A9A79E', 0.95); g.box(0, 0, 0, w + 0.35, 0.04, d + 0.4); g.pop(); return; }
  // patchwork of planks / tin sheets / old doors
  const wall = (len: number, fn: () => void) => { g.push(); fn(); let x = -len / 2, i = 0; while (x < len / 2 - 0.01) { const pw = Math.min(len / 2 - x, k === 1 ? 0.16 : 0.45 + r() * 0.4); g.mat(k === 1 ? L.wood : r() < 0.5 ? L.rust : L.corrugated, cols[Math.floor(r() * cols.length)], 0.85); const dh = (r() - 0.5) * 0.06; g.box(x + pw / 2, 0, (r() - 0.5) * 0.02, pw - 0.005, h + dh, 0.03, { no: 'y' }); x += pw; if (++i > 40) break; } g.pop(); };
  wall(w, () => g.move(0, 0, d / 2)); wall(w, () => g.move(0, 0, -d / 2)); wall(d, () => g.move(w / 2, 0, 0).rotY(Math.PI / 2)); wall(d, () => g.move(-w / 2, 0, 0).rotY(Math.PI / 2));
  g.mat(L.wood, pickc(['#4F7FA8', '#6F4A33', '#8A5A3A', '#5E8A63'], v)); g.box(-0.35, 0.03, d / 2 + 0.03, 0.85, 1.8, 0.04, { ch: 0.006 }); if (!lod) { for (const y of [0.35, 1.45]) g.box(-0.35, y, d / 2 + 0.055, 0.8, 0.1, 0.025); g.mat(L.paint, '#3A3D40', 0.4, 0.6); g.box(0.0, 0.92, d / 2 + 0.075, 0.06, 0.08, 0.03); }
  g.push().move(0, h + 0.05, 0).rotX(0.12); g.mat(k === 2 ? L.rust : L.slate, k === 2 ? '#A9674B' : '#A9A79E', 0.95); g.box(0, 0, 0, w + 0.35, 0.04, d + 0.4); if (!lod) { for (let i = 0; i < 3; i++) { g.mat(L.plain, i ? '#8F8876' : '#33363A'); g.push().move(-0.8 + i * 0.75, 0.04, (r() - 0.5) * 1).rotY(r() * 3); if (i === 1) { g.pop(); g.push().move(0.2, 0.03, 0.2); tyre(g, 0, 0.3); } else g.box(0, 0, 0, 0.4, 0.1, 0.2); g.pop(); } } g.pop();
};
const pigeonry: M = (g, v, lod) => {
  // голубятня: tall painted box on posts, mesh flight cage on top, ladder
  const c = pickc([BLUE, GREEN, SKY], v); g.mat(L.wood, c); g.box(0, 1.9, 0, 1.9, 1.35, 1.9); g.mat(L.paint, '#6E7376'); for (const x of [-0.85, 0.85]) for (const z of [-0.85, 0.85]) g.box(x, 0, z, 0.1, 1.9, 0.1); g.mat(L.rust, '#8E8A80'); for (const s of [-1, 1]) { g.box(s * 0.9, 0, 0, 0.03, 1.85, 1.7); } g.box(0, 0, -0.9, 1.7, 1.85, 0.03);
  g.mat(L.wood, WHITE); g.box(0, 2.0, 0.96, 0.75, 1.15, 0.03); g.mat(L.wood, c); g.box(0, 2.05, 0.98, 0.62, 1.05, 0.03); g.mat(L.plain, '#1E2224'); for (let i = 0; i < 6; i++) { g.push().move(-0.72 + (i % 2) * 0.24 + (i > 3 ? 1.2 : 0), 2.2 + Math.floor(i / 2) * 0.32 - (i > 3 ? 0.4 : 0), 0.955); g.quad([-0.06, 0, 0], [0.06, 0, 0], [0.06, 0.15, 0], [-0.06, 0.15, 0]); g.pop(); }
  g.mat(L.wood, WHITE); for (const y of [3.25, 4.55]) for (const s of [-1, 1]) { g.box(0, y, s * 0.92, 1.9, 0.05, 0.05); g.box(s * 0.92, y, 0, 0.05, 0.05, 1.9); } for (const x of [-0.92, 0.92]) for (const z of [-0.92, 0.92]) g.box(x, 3.25, z, 0.05, 1.35, 0.05); for (const s of [-1, 1]) { net(g, [-0.92, 3.25, s * 0.92], [0.92, 3.25, s * 0.92], [0.92, 4.55, s * 0.92], [-0.92, 4.55, s * 0.92], '#A9AFAC'); net(g, [s * 0.92, 3.25, 0.92], [s * 0.92, 3.25, -0.92], [s * 0.92, 4.55, -0.92], [s * 0.92, 4.55, 0.92], '#A9AFAC'); }
  g.mat(L.wood, WOOD); g.box(0, 3.75, 0, 1.8, 0.04, 0.06); g.box(0, 4.1, 0.4, 1.8, 0.04, 0.06); g.box(0, 3.27, 1.15, 1.4, 0.03, 0.45); for (const s of [-0.22, 0.22]) g.bar([s, 0, 1.6], [s, 2.05, 1.0], 0.025, 4); for (let i = 1; i < 7; i++) g.bar([-0.22, i * 0.29, 1.6 - i * 0.085], [0.22, i * 0.29, 1.6 - i * 0.085], 0.016, 4);
  if (!lod) for (let i = 0; i < 7; i++) { g.mat(L.plain, ['#E9E7E1', '#8A8F96', '#6A6F78', '#C9B9A6'][i % 4], 0.8); const x = -0.75 + i * 0.25, on = i % 2, y = on ? 4.62 : 3.31, z = on ? 0.92 : 1.2; g.push().move(x, y + 0.06, z).rotY(i * 1.3); g.ball(0, 0, 0, 0.05, 0.055, 0.1, 6, 4); g.ball(0, 0.07, 0.07, 0.03, 0.035, 0.035, 5, 3); g.box(0, 0, -0.13, 0.05, 0.015, 0.1); g.pop(); }
};
const pump: M = (g, v) => { const c = pickc([BLUE, GREEN, '#8E4B3A'], v); g.mat(L.concrete, CONC); g.box(0, 0, 0.25, 0.8, 0.07, 1.0, { ch: 0.02 }); g.mat(L.paint, c, 0.55); g.lathe([[0.13, 0.06], [0.13, 0.14], [0.085, 0.18], [0.08, 0.82], [0.11, 0.86], [0.11, 0.95], [0.06, 1.04], [0, 1.06]], 12, { smooth: false }); g.tube([[0, 0.72, 0.06], [0, 0.74, 0.22], [0, 0.66, 0.27]], 0.03, 7); g.mat(L.paint, '#3A3D40', 0.45, 0.5); g.tube([[0, 0.98, -0.05], [0, 1.08, -0.25], [0, 0.95, -0.62]], 0.018, 5); g.mat(L.plain, '#5F7076', 0.08); g.push().move(0, 0.075, 0.42); g.lathe([[0.26, 0], [0, 0.002]], 12); g.pop(); };

export const YARD: Record<string, M> = { swing, slide, sandbox, seesaw, dome, rocket, carousel, playset, spring, ladder_wall, goal, goal_big, hoop, volley, tennis_net, pullup, trainer, pingpong, picnic, laundry, carpet, domino, tyre_tub, tyre_swan, shed, pigeonry, pump };
void IRON; void DKGREEN;
