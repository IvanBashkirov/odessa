import type { G } from '../geo';
import { L, G as Geo } from '../geo';
import type { Rng } from '../../../shared/rng';
type M = (g: G, v: number, lod: number, r: Rng) => void;
type V3 = [number, number, number];

export const GREEN = '#4B7457', DKGREEN = '#2F4F3E', BLUE = '#4F7FA8', SKY = '#7FAFC9', BROWN = '#6F4A33', YELLOW = '#D8B040', RED = '#A8443A', CREAM = '#E7DCC0', IRON = '#262B2B', STEEL = '#8C9196', CONC = '#C6C0B2', WOOD = '#A57B4E', WHITE = '#F0EBDD', TURQ = '#5FA39A', ORANGE = '#CF7A35';
const pickc = (a: string[], v: number) => a[v % a.length];

/** wooden slats along X at given (y, z, tilt) */
function slats(g: G, len: number, w: number, t: number, rows: [number, number, number][], cols: string[]) {
  rows.forEach(([y, z, a], i) => {
    g.mat(L.wood, cols[i % cols.length], 0.75);
    g.push().move(0, y, z).rotX(a); g.box(0, -t / 2, 0, len, t, w, { ch: 0.006 }); g.pop();
  });
}

const bench_soviet: M = (g, v, lod) => {
  const paints = [['#5E8A63'], ['#8A5A3A'], ['#4F7FA8', '#D8B040'], ['#B08A5A', '#A57B4E'], ['#7FA6B8'], ['#9A4B3C', '#C9A24E']][v % 6];
  // cast concrete ends: seat bracket + sloped back support
  const prof: [number, number][] = [[-0.26, 0], [-0.14, 0], [-0.1, 0.27], [0.1, 0.27], [0.14, 0], [0.3, 0], [0.26, 0.36], [0.37, 0.82], [0.3, 0.84], [0.19, 0.42], [-0.24, 0.42], [-0.27, 0.34]];
  for (const x of [-0.68, 0.68]) { g.mat(L.concrete, v % 3 === 1 ? '#D9D4C6' : '#BDB7A8'); g.push().move(x, 0, 0).rotY(Math.PI / 2); g.extrude(prof, -0.055, 0.055); g.pop(); }
  if (lod) { g.mat(L.wood, paints[0]); g.box(0, 0.42, 0, 1.9, 0.04, 0.46); g.push().move(0, 0.52, -0.25).rotX(-0.22); g.box(0, 0, 0, 1.9, 0.32, 0.03); g.pop(); return; }
  slats(g, 1.9, 0.095, 0.036, [[0.44, 0.2, 0], [0.44, 0.09, 0], [0.44, -0.02, 0], [0.44, -0.13, 0]], paints);
  slats(g, 1.9, 0.095, 0.034, [[0.56, -0.215, 1.34], [0.68, -0.245, 1.34], [0.8, -0.275, 1.34]], paints);
};
const bench_modern: M = (g, v) => {
  const wood = pickc(['#9C6B40', '#8A5D3B', '#B78A57', '#5E4632'], v);
  for (const x of [-0.75, 0.75]) {
    g.mat(L.paint, IRON, 0.45, 0.5);
    const arc: V3[] = [[x, 0, 0.26], [x, 0.4, 0.22], [x, 0.4, -0.18], [x, 0.86, -0.32]];
    for (let i = 0; i < 3; i++) g.bar(arc[i], arc[i + 1], 0.022, 4);
    g.bar([x, 0.38, -0.16], [x, 0, -0.3], 0.022, 4); g.tube([[x, 0.4, 0.22], [x, 0.63, 0.2], [x, 0.65, 0.1], [x, 0.64, -0.24]], 0.02, 5);
    g.box(x, 0, 0.26, 0.09, 0.02, 0.1); g.box(x, 0, -0.3, 0.09, 0.02, 0.1);
  }
  slats(g, 1.8, 0.062, 0.03, [[0.435, 0.2, 0], [0.43, 0.125, 0], [0.425, 0.05, 0], [0.425, -0.025, 0], [0.43, -0.1, 0]], [wood]);
  slats(g, 1.8, 0.062, 0.028, [[0.54, -0.205, 1.28], [0.625, -0.23, 1.28], [0.71, -0.255, 1.28], [0.795, -0.28, 1.28]], [wood]);
};
const bench_plain: M = (g, v) => {
  g.mat(L.concrete, '#BDB7A8'); for (const x of [-0.6, 0.6]) g.box(x, 0, 0, 0.16, 0.4, 0.38, { ch: 0.02 });
  slats(g, 1.75, 0.11, 0.04, [[0.42, 0.14, 0], [0.42, 0, 0], [0.42, -0.14, 0]], [pickc(['#5E8A63', '#A57B4E', '#8A5A3A', '#6F97B0'], v)]);
};
const bench_bulvar: M = (g, v) => {
  // long boulevard sofa: cast-iron scrolled legs, S-curve of thin slats
  const wood = v ? '#E9E2D0' : '#7A8F6B';
  for (const x of [-1.3, 0, 1.3]) {
    g.mat(L.paint, IRON, 0.5, 0.4);
    g.tube([[x, 0, 0.3], [x, 0.2, 0.22], [x, 0.38, 0.28], [x, 0.4, 0.05], [x, 0.38, -0.2], [x, 0.6, -0.27], [x, 0.9, -0.38]], 0.026, 5);
    g.tube([[x, 0.38, -0.18], [x, 0.2, -0.2], [x, 0, -0.36]], 0.026, 5); g.tube(Geo.arc(0, 0, 0.09, 0, 5.2, 7).map((p) => [x, 0.24 + p[1], 0.02 + p[0]] as V3), 0.012, 4);
    if (x) g.tube([[x, 0.42, 0.24], [x, 0.62, 0.26], [x, 0.66, 0.12], [x, 0.64, -0.26]], 0.022, 5);
  }
  const rows: [number, number, number][] = [];
  for (let i = 0; i < 7; i++) { const t = i / 6; rows.push([0.43 - Math.sin(t * Math.PI) * 0.02, 0.27 - t * 0.42, 0]); }
  for (let i = 0; i < 7; i++) { const t = i / 6; rows.push([0.5 + t * 0.42, -0.205 - t * 0.15 - Math.sin(t * Math.PI) * 0.02, 1.25]); }
  slats(g, 3.0, 0.048, 0.024, rows, [wood]);
};

const bin_tip: M = (g, v, lod) => {
  const c = pickc([GREEN, BLUE, '#6E7376', BROWN, SKY], v);
  g.mat(L.paint, c, 0.7); for (const x of [-0.24, 0.24]) g.box(x, 0, 0, 0.035, 0.68, 0.035);
  g.bar([-0.24, 0.5, 0], [0.24, 0.5, 0], 0.012, 4); g.push().move(0, 0.5, 0).rotX(v === 1 ? 0.16 : 0.03).move(0, -0.38, 0);
  const n = lod ? 7 : 12; g.lathe([[0.125, 0], [0.19, 0.5], [0.2, 0.52], [0.18, 0.52], [0.165, 0.42]], n); g.mat(L.plain, '#3A3530'); g.push().move(0, 0.4, 0); g.lathe([[0.17, 0], [0, 0.03]], n); g.pop();
  g.mat(L.plain, '#D9D4C8'); g.push().move(0.04, 0.42, 0.02).rotX(0.6); g.box(0, 0, 0, 0.1, 0.05, 0.07); g.pop(); g.pop();
};
const bin_vase: M = (g, v) => {
  g.mat(L.concrete, pickc(['#CFC9BA', '#E9E4D6', '#B7B0A0'], v));
  g.lathe([[0.2, 0], [0.21, 0.05], [0.13, 0.12], [0.15, 0.2], [0.25, 0.42], [0.28, 0.6], [0.3, 0.63], [0.3, 0.67], [0.24, 0.67], [0.22, 0.5]], 14, { smooth: false });
  g.mat(L.plain, '#38332E'); g.push().move(0, 0.55, 0); g.lathe([[0.23, 0], [0, 0.02]], 10); g.pop();
};
const bin_modern: M = (g, v) => {
  g.mat(L.paint, IRON, 0.5, 0.3); g.cyl(0, 0, 0, 0.21, 0.05, 14); g.cyl(0, 0.05, 0, 0.19, 0.66, 14, { cap: false }); g.cyl(0, 0.94, 0, 0.23, 0.03, 14); for (const a of [0.7, 2.3, 3.9, 5.5]) g.bar([Math.cos(a) * 0.18, 0.7, Math.sin(a) * 0.18], [Math.cos(a) * 0.18, 0.95, Math.sin(a) * 0.18], 0.01, 4);
  g.mat(L.plain, '#24262A'); g.push().move(0, 0.64, 0); g.lathe([[0.19, 0], [0, 0.02]], 12); g.pop();
  if (v !== 1) { g.mat(L.wood, v ? '#8A5D3B' : '#A57B4E'); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; g.push().rotY(a).move(0, 0.08, 0.2); g.box(0, 0, 0, 0.07, 0.6, 0.018, { no: 'zy' }); g.pop(); } }
};

const dumpster: M = (g, v, lod) => {
  const c = pickc(['#4E8A55', '#8F969A', '#4A79A8', '#4E8A55', '#C9A93E', '#8F969A'], v);
  const zinc = c === '#8F969A';
  g.mat(zinc ? L.rust : L.paint, zinc ? '#A9AFB2' : c, zinc ? 0.55 : 0.6, zinc ? 0.35 : 0);
  // tapered body: base 1.16×0.78 → top 1.3×1.0
  const y0 = 0.22, y1 = 1.12, bw = 0.56, bd = 0.37, tw = 0.64, td = 0.49;
  const P = (sx: number, sz: number, t: number): V3 => [sx * (bw + (tw - bw) * t), y0 + (y1 - y0) * t, sz * (bd + (td - bd) * t)];
  g.quad(P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1), { sh: [0.8, 0.8, 1, 1] }); g.quad(P(1, -1, 0), P(-1, -1, 0), P(-1, -1, 1), P(1, -1, 1), { sh: [0.8, 0.8, 1, 1] });
  g.quad(P(1, 1, 0), P(1, -1, 0), P(1, -1, 1), P(1, 1, 1), { sh: [0.8, 0.8, 1, 1] }); g.quad(P(-1, -1, 0), P(-1, 1, 0), P(-1, 1, 1), P(-1, -1, 1), { sh: [0.8, 0.8, 1, 1] });
  g.quad([-bw, y0, -bd], [bw, y0, -bd], [bw, y0, bd], [-bw, y0, bd]);
  g.box(0, y1 - 0.03, 0, 1.36, 0.06, 1.06, { ch: 0.012 });
  if (!lod) {
    for (const x of [-0.36, 0, 0.36]) { g.push().move(x, 0.3, 0.41).rotX(0.133); g.box(0, 0, 0, 0.07, 0.72, 0.035); g.pop(); g.push().move(x, 0.3, -0.41).rotX(-0.133); g.box(0, 0, 0, 0.07, 0.72, 0.035); g.pop(); }
    g.mat(L.paint, STEEL, 0.5, 0.5); for (const s of [-1, 1]) g.bar([s * 0.64, 0.98, 0], [s * 0.76, 0.98, 0], 0.03, 8, 0.03, true);
    for (const x of [-0.46, 0.46]) for (const z of [-0.28, 0.28]) { g.mat(L.plain, '#2B2C2E'); g.push().move(x, 0.1, z).rotZ(Math.PI / 2); g.lathe([[0.0, -0.028], [0.1, -0.028], [0.1, 0.028], [0, 0.028]], 10); g.pop(); g.mat(L.paint, STEEL, 0.5, 0.4); g.box(x, 0.12, z, 0.09, 0.12, 0.05); }
  }
  // lid: closed / half open / missing with rubbish
  const open = v === 1 || v === 3;
  if (v === 5) {
    const bags = ['#2A2C30', '#3E6FA0', '#E6E2D8', '#2A2C30', '#C9BE9A']; bags.forEach((b, i) => { g.mat(L.fabric, b, 0.45); g.ball(-0.42 + i * 0.21, 1.12, (i % 2) * 0.3 - 0.15, 0.2, 0.18, 0.2, 8, 5); });
  } else {
    g.mat(L.plain, zinc ? '#7E8589' : c, 0.55); g.push().move(0, y1 + 0.05, -0.5).rotX(open ? -1.9 : 0);
    g.grid(6, 3, (u, w) => [(u - 0.5) * 1.34, Math.sin(w * Math.PI) * 0.09 + 0.03, w * 1.04], { two: true }); g.pop();
    if (open) { g.mat(L.fabric, '#2A2C30', 0.45); g.ball(-0.25, 1.05, 0.05, 0.28, 0.2, 0.25, 8, 5); g.mat(L.plain, '#B08D62'); g.push().move(0.25, 1.0, 0).rotZ(0.4).rotY(0.3); g.box(0, 0, 0, 0.4, 0.3, 0.3); g.pop(); }
  }
};
const dump_junk: M = (g, v, _l, r) => {
  for (let i = 0; i < 4 + v; i++) { g.mat(L.fabric, ['#2A2C30', '#44688A', '#D8D3C6', '#33363A'][Math.floor(r() * 4)], 0.45); const s = 0.17 + r() * 0.12; g.ball((r() - 0.5) * 1.3, s * 0.7, (r() - 0.5) * 0.7, s * 1.1, s * 0.8, s, 8, 5); }
  for (let i = 0; i < 3; i++) { g.mat(L.plain, i ? '#B99768' : '#A8845A'); g.push().move((r() - 0.5) * 1.6, 0, (r() - 0.5) * 0.8).rotY(r() * 3); if (r() < 0.5) g.box(0, 0, 0, 0.5, 0.32, 0.36); else g.box(0, 0, 0, 0.7, 0.03, 0.5); g.pop(); }
  if (v === 1) { g.mat(L.fabric, '#8A5E4B'); g.push().move(0.9, 0, 0).rotY(0.3); g.box(0, 0.15, 0, 0.9, 0.3, 0.8, { ch: 0.05 }); g.box(0, 0.15, -0.36, 0.9, 0.7, 0.2, { ch: 0.05 }); for (const s of [-1, 1]) g.box(s * 0.42, 0.15, 0, 0.16, 0.5, 0.8, { ch: 0.05 }); g.pop(); } // the thrown-out armchair
};
const pet_cage: M = (g, v) => {
  g.mat(L.paint, v ? YELLOW : GREEN); const w = 0.6, d = 0.5, h = 1.5;
  for (const x of [-w, w]) for (const z of [-d, d]) g.box(x, 0, z, 0.04, h, 0.04); for (const y of [0.12, h - 0.04]) { for (const z of [-d, d]) g.box(0, y, z, 1.2, 0.04, 0.04); for (const x of [-w, w]) g.box(x, y, 0, 0.04, 0.04, 1.0); }
  g.st({ l: L.chain, c: '#B9BDB9', to: 'cut' }); g.quad([-w, 0.1, d], [w, 0.1, d], [w, h, d], [-w, h, d], { two: true }); g.quad([-w, 0.1, -d], [w, 0.1, -d], [w, h, -d], [-w, h, -d], { two: true }); g.quad([w, 0.1, d], [w, 0.1, -d], [w, h, -d], [w, h, d], { two: true }); g.quad([-w, 0.1, d], [-w, 0.1, -d], [-w, h, -d], [-w, h, d], { two: true });
  for (let i = 0; i < 26; i++) { g.mat(L.plain, ['#A9C7D6', '#8FB59A', '#D7E3E6', '#6E97B8'][i % 4], 0.25); const a = g.rnd() * 6.28; const x = (g.rnd() - 0.5) * 0.95, y = 0.16 + g.rnd() * 0.75, z = (g.rnd() - 0.5) * 0.75; g.bar([x, y, z], [x + Math.cos(a) * 0.2, y + (g.rnd() - 0.5) * 0.15, z + Math.sin(a) * 0.2], 0.045, 6, 0.03, true); }
  g.text([0, 1.25, d + 0.03], 0.7, 0.18, 'ПЕТ-ПЛЯШКИ', 'label');
};

// ───────────────────────────────────────────────── stops
function stopBench(g: G, x: number, len: number, z: number, c: string) {
  g.mat(L.paint, STEEL, 0.6, 0.3); for (const s of [-1, 1]) { g.box(x + s * (len / 2 - 0.2), 0, z, 0.06, 0.42, 0.3); }
  g.push().move(x, 0, z); slats(g, len, 0.085, 0.034, [[0.45, 0.14, 0], [0.45, 0.035, 0], [0.45, -0.07, 0], [0.45, -0.17, 0]], [c]); g.pop();
}
/** '{name}' is replaced by the stop's own name at merge time */
const NAME = '{name}';
const shelter_soviet: M = (g, v, lod) => {
  const paint = pickc(['#E4DCC6', '#A9BBC9', '#D9B26A', '#B9C9A3'], v), band = pickc([BLUE, '#C98F3E', TURQ, RED], v);
  g.mat(L.plaster, paint); g.box(0, 0, -0.74, 4.2, 2.42, 0.2, { ch: 0.02 });
  for (const s of [-1, 1]) { const p: [number, number][] = [[-0.62, 0], [0.62, 0], [0.62, 0.25], [0.18, 1.1], [0.42, 2.42], [-0.62, 2.42]]; g.push().move(s * 2.0, 0, -0.1).rotY(-Math.PI / 2); g.extrude(p, -0.09, 0.09); g.pop(); }
  // mosaic band: coloured smalt tiles
  if (!lod) {
    const cols = [band, '#E9E2D0', '#D8B040', SKY, band];
    for (let i = 0; i < 24; i++) for (let j = 0; j < 5; j++) { const wv = Math.sin(i * 0.55 + v) * 1.4 + 2; const c = j < wv ? cols[(i + j * 2) % 3 === 0 ? 3 : 0] : (i * 7 + j * 3) % 11 === 0 ? cols[2] : cols[1]; g.mat(L.plain, c, 0.35); const x = -1.78 + i * 0.155, y = 1.15 + j * 0.155; g.quad([x + 0.006, y, -0.635], [x + 0.15, y, -0.635], [x + 0.15, y + 0.144, -0.635], [x + 0.006, y + 0.144, -0.635]); }
  } else { g.mat(L.plain, band); g.box(0, 1.15, -0.63, 3.7, 0.78, 0.02); }
  // roof slab, folded profile, with tar edge
  g.mat(L.concrete, '#C9C3B4'); g.push().move(0, 2.42, 0.05); const p: [number, number][] = []; for (let i = 0; i <= 6; i++) p.push([-2.45 + (i * 4.9) / 6, i % 2 ? 0.2 : 0.02]); for (let i = 6; i >= 0; i--) p.push([-2.45 + (i * 4.9) / 6, (i % 2 ? 0.2 : 0.02) + 0.13]); g.extrude(p, -1.0, 0.95); g.pop();
  stopBench(g, 0, 2.9, -0.36, pickc(['#5E8A63', '#8A5A3A', '#6F97B0', '#A57B4E'], v));
  g.text([0, 2.2, -0.62], 2.6, 0.32, NAME, 'stop_name');
};
const shelter_glass: M = (g, v, lod) => {
  const fr = pickc(['#3B4145', '#6E767B', '#2F5F88'], v);
  g.mat(L.paint, fr, 0.45, 0.4); for (const x of [-1.95, -0.65, 0.65, 1.95]) g.box(x, 0, -0.68, 0.07, 2.35, 0.07); g.box(-1.95, 0, 0.55, 0.07, 2.35, 0.07); g.box(1.95, 0, 0.55, 0.07, 2.35, 0.07);
  g.box(0, 2.35, 0, 4.3, 0.1, 1.65, { ch: 0.02 }); g.mat(L.plain, '#E9EDEE', 0.6); g.st({ l: L.plain, c: '#EEF2F2', e: 0.55 }); g.box(0, 2.335, 0, 2.6, 0.016, 0.16, { no: 'Y' });
  g.mat(L.paint, fr, 0.45, 0.4); for (const y of [0.32, 2.05]) g.box(0, y, -0.68, 3.9, 0.04, 0.04);
  g.st({ l: L.plain, c: '#BFD6D8', r: 0.08, to: 'glass', a: 0.26 }); for (const x of [-1.3, 0, 1.3]) g.quad([x - 0.6, 0.36, -0.68], [x + 0.6, 0.36, -0.68], [x + 0.6, 2.05, -0.68], [x - 0.6, 2.05, -0.68], { two: true }); g.quad([-1.95, 0.3, 0.5], [-1.95, 0.3, -0.62], [-1.95, 2.1, -0.62], [-1.95, 2.1, 0.5], { two: true });
  // citylight on the right end
  g.mat(L.paint, fr, 0.45, 0.4); g.box(1.95, 0.3, -0.06, 0.16, 1.9, 1.2, { ch: 0.02 });
  const ad = [['#2E86A0', 'Море\nпоруч'], ['#D9B26A', 'Одеса —\nце любов'], ['#A8443A', 'Опера.\nНовий сезон']][v % 3];
  g.st({ l: L.plain, c: ad[0], e: 0.7, r: 0.3 }); for (const s of [-1, 1]) { const x = 1.95 + s * 0.085; if (s > 0) g.quad([x, 0.4, 0.48], [x, 0.4, -0.6], [x, 2.1, -0.6], [x, 2.1, 0.48]); else g.quad([x, 0.4, -0.6], [x, 0.4, 0.48], [x, 2.1, 0.48], [x, 2.1, -0.6]); g.text([x + s * 0.01, 1.35, -0.06], 0.95, 0.42, ad[1], 'poster', (s * Math.PI) / 2); }
  if (!lod) stopBench(g, -0.4, 2.4, -0.38, '#A57B4E');
  g.text([-0.3, 2.4, 0.84], 2.4, 0.26, NAME, 'stop_name'); g.mat(L.paint, '#2A4F78'); g.box(-0.3, 2.26, 0.82, 2.5, 0.29, 0.02);
};
const shelter_steel: M = (g, v, lod) => {
  const c = pickc([BLUE, GREEN, '#8E9497', '#B98A3A'], v);
  g.mat(L.paint, c); for (const x of [-1.75, 0, 1.75]) { g.bar([x, 0, -0.66], [x, 2.2, -0.66], 0.035, 6); g.bar([x, 2.15, -0.66], [x, 2.42, 0.75], 0.03, 5); g.bar([x, 1.7, -0.66], [x, 2.3, 0.1], 0.02, 5); }
  g.mat(L.corrugated, v === 2 ? '#C6CBCB' : c, 0.55); g.quad([-2.0, 2.45, 0.85], [2.0, 2.45, 0.85], [2.0, 2.19, -0.85], [-2.0, 2.19, -0.85], { two: true });
  g.mat(L.corrugated, v === 3 ? '#E9E2D0' : c, 0.6); for (const x of [-0.875, 0.875]) g.box(x, 0.28, -0.68, 1.68, 1.75, 0.02);
  if (!lod) { stopBench(g, 0, 2.8, -0.38, pickc(['#A57B4E', '#8A5A3A'], v)); g.mat(L.plain, '#E9E4D6'); [[-1.2, 1.2, 0.05], [-0.9, 1.35, -0.08], [0.6, 1.25, 0.04], [1.25, 1.4, -0.03]].forEach(([x, y, a]) => { g.push().move(x, y, -0.665).rotZ(a); g.quad([-0.1, 0, 0], [0.1, 0, 0], [0.1, 0.28, 0], [-0.1, 0.28, 0]); g.pop(); }); }
  g.mat(L.paint, '#2A4F78'); g.box(0, 2.46, 0.8, 2.6, 0.34, 0.03); g.text([0, 2.63, 0.825], 2.5, 0.3, NAME, 'stop_name');
};
const stop_sign: M = (g, v) => { // v ≥ 2: only the name plate and timetable, hung on the pole of the infra road sign
  if (v >= 2) { g.mat(L.paint, '#2A4F78'); g.box(0, 1.82, 0.045, 0.62, 0.34, 0.02); g.text([0, 1.99, 0.06], 0.6, 0.3, NAME, 'stop_name'); g.mat(L.plain, '#EFE9DA'); g.box(0, 1.28, 0.045, 0.32, 0.44, 0.012); g.text([0, 1.63, 0.058], 0.28, 0.09, 'РОЗКЛАД', 'label'); return; }
  g.mat(L.paint, v ? STEEL : '#6E7376', 0.6, 0.2); g.bar([0, 0, 0], [0, 2.75, 0], 0.028, 7, 0.028, true); g.mat(L.concrete, CONC); g.cyl(0, 0, 0, 0.16, 0.05, 8);
  g.mat(L.paint, '#2A4F78'); g.box(0, 2.3, 0.035, 0.62, 0.36, 0.02); g.text([0, 2.48, 0.05], 0.6, 0.3, NAME, 'stop_name');
  g.mat(L.plain, '#EFE9DA'); g.box(0, 1.55, 0.035, 0.32, 0.44, 0.012); g.text([0, 1.9, 0.048], 0.28, 0.09, 'РОЗКЛАД', 'label');
};

// ───────────────────────────────────────────────── kiosks (МАФ)
interface KOpt { w: number; d: number; h: number; body: string; trim: string; layer?: number; sign: string; style?: string; awn?: [string, string]; roof?: 'flat' | 'crown'; glass?: 'front' | 'wrap'; goods: (g: G) => void; e?: number }
function kiosk(g: G, lod: number, o: KOpt) {
  const { w, d, h } = o, z1 = d / 2, sill = 0.95, top = h - 0.62;
  g.mat(L.concrete, '#A9A394'); g.box(0, 0, 0, w + 0.1, 0.12, d + 0.1);
  g.mat(o.layer ?? L.paint, o.body, 0.6);
  g.box(0, 0.12, -0.02, w, sill - 0.12, d - 0.04, { no: 'yY' }); g.box(0, top, 0, w, h - top, d, { no: 'y' }); // skirt, header
  g.box(0, sill, -d / 2 + 0.05, w, top - sill, 0.1, { no: 'yY' }); // back
  for (const s of [-1, 1]) { g.box(s * (w / 2 - 0.05), sill, o.glass === 'wrap' ? -d / 4 : -0.02, 0.1, top - sill, o.glass === 'wrap' ? d / 2 : d - 0.06, { no: 'yY' }); g.box(s * (w / 2 - 0.05), sill, z1 - 0.05, 0.1, top - sill, 0.1, { no: 'yY' }); }
  // lit interior
  g.st({ l: L.plain, c: '#F2E6C8', e: o.e ?? 0.5 }); g.quad([-w / 2 + 0.1, sill, -d / 2 + 0.12], [w / 2 - 0.1, sill, -d / 2 + 0.12], [w / 2 - 0.1, top, -d / 2 + 0.12], [-w / 2 + 0.1, top, -d / 2 + 0.12], { sh: [0.7, 0.7, 0.9, 0.9] });
  g.mat(L.plain, '#8F8876'); g.quad([-w / 2 + 0.1, sill, z1 - 0.05], [w / 2 - 0.1, sill, z1 - 0.05], [w / 2 - 0.1, sill, -d / 2 + 0.1], [-w / 2 + 0.1, sill, -d / 2 + 0.1]);
  g.st({ l: L.plain, c: '#F4EEDD', e: 0.9 }); g.quad([-w / 2 + 0.1, top, -d / 2 + 0.1], [w / 2 - 0.1, top, -d / 2 + 0.1], [w / 2 - 0.1, top, z1 - 0.05], [-w / 2 + 0.1, top, z1 - 0.05]);
  if (!lod) o.goods(g);
  // frames, glass, hatch
  g.mat(L.paint, o.trim, 0.5); g.box(0, sill - 0.04, z1 + 0.09, w * 0.94, 0.045, 0.26, { ch: 0.01 });
  for (const x of [-w / 2 + 0.12, -0.32, 0.32, w / 2 - 0.12]) g.box(x, sill, z1 - 0.03, 0.045, top - sill, 0.05); g.box(0, top - 0.05, z1 - 0.03, w - 0.2, 0.05, 0.05);
  g.st({ l: L.plain, c: '#8FA9AE', r: 0.06, to: 'glass', a: 0.24 });
  g.quad([-w / 2 + 0.14, sill, z1 - 0.02], [-0.34, sill, z1 - 0.02], [-0.34, top, z1 - 0.02], [-w / 2 + 0.14, top, z1 - 0.02]); g.quad([0.34, sill, z1 - 0.02], [w / 2 - 0.14, sill, z1 - 0.02], [w / 2 - 0.14, top, z1 - 0.02], [0.34, top, z1 - 0.02]); g.quad([-0.3, sill + 0.45, z1 - 0.02], [0.3, sill + 0.45, z1 - 0.02], [0.3, top, z1 - 0.02], [-0.3, top, z1 - 0.02]);
  if (o.glass === 'wrap') for (const s of [-1, 1]) { const x = s * (w / 2 - 0.02), a: V3 = [x, sill, s > 0 ? z1 - 0.1 : 0], b: V3 = [x, sill, s > 0 ? 0 : z1 - 0.1]; g.quad(a, b, [x, top, b[2]], [x, top, a[2]], { two: true }); }
  // door on the back-left side
  g.mat(L.paint, o.trim, 0.55); g.push().move(-w / 2 - 0.005, 0.14, -d * 0.12).rotY(-Math.PI / 2); g.box(0, 0, 0, 0.72, 1.95, 0.03); g.pop();
  // roof
  g.mat(L.paint, o.trim, 0.6); g.box(0, h, 0, w + 0.24, 0.07, d + 0.24, { ch: 0.02 });
  if (o.roof === 'crown') { g.box(0, h + 0.07, z1 - 0.02, w * 0.9, 0.42, 0.08, { ch: 0.02 }); g.text([0, h + 0.28, z1 + 0.03], w * 0.86, 0.38, o.sign, o.style ?? 'shop_modern'); } else g.text([0, top + (h - top) * 0.52, z1 + 0.015], w * 0.9, 0.42, o.sign, o.style ?? 'shop_modern');
  if (o.awn) { const n = Math.max(6, Math.round(w / 0.26)); for (let i = 0; i < n; i++) { g.mat(L.fabric, o.awn[i % 2]); const x0 = -w / 2 + (i * w) / n, x1 = x0 + w / n; g.quad([x0, top - 0.28, z1 + 0.85], [x1, top - 0.28, z1 + 0.85], [x1, top + 0.05, z1], [x0, top + 0.05, z1], { two: true }); g.quad([x0, top - 0.42, z1 + 0.86], [x1, top - 0.42, z1 + 0.86], [x1, top - 0.28, z1 + 0.85], [x0, top - 0.28, z1 + 0.85], { two: true }); } g.mat(L.paint, STEEL, 0.5, 0.4); for (const s of [-1, 1]) g.bar([s * w * 0.48, top - 0.3, z1 + 0.84], [s * w * 0.48, top - 0.45, z1], 0.012, 4); }
  // AC box on the roof
  if (!lod) { g.mat(L.plain, '#DAD8CE'); g.box(-w / 4, h + 0.07, -d / 4, 0.78, 0.5, 0.3, { ch: 0.02 }); }
}
const shelf = (g: G, w: number, d: number, rows: [number, number, string[], 'loaf' | 'jar' | 'mag' | 'flower'][]) => {
  for (const [y, z, cols, kind] of rows) {
    g.mat(L.plain, '#D7CDB4'); g.box(0, y - 0.025, z, w - 0.24, 0.02, 0.26, { no: 'xX' });
    const st = kind === 'mag' ? 0.2 : kind === 'loaf' ? 0.2 : 0.12, n = Math.floor((w - 0.36) / st);
    for (let i = 0; i < n; i++) { const x = -((n - 1) * st) / 2 + i * st; if (g.rnd() < 0.08) continue; g.mat(L.plain, cols[Math.floor(g.rnd() * cols.length)], kind === 'jar' ? 0.35 : 0.8); if (kind === 'mag') { g.push().move(x, y, z).rotX(-0.25); g.box(0, 0, 0, 0.17, 0.24, 0.01, { no: 'xXyz' }); g.pop(); } else if (kind === 'loaf') g.ball(x, y + 0.05, z, 0.085, 0.06, 0.12, 7, 4, { y0: -0.6 }); else if (kind === 'jar') g.box(x, y, z, 0.09, 0.14 + g.rnd() * 0.12, 0.1, { no: 'yz' }); else g.ball(x, y + 0.12, z, 0.1, 0.12, 0.1, 6, 4); }
  }
  void d;
};
const kiosk_bread: M = (g, v, lod) => kiosk(g, lod, { w: 2.6, d: 2.1, h: 2.7, body: v ? '#D9A24A' : '#C98F4A', trim: v ? '#7A4A28' : '#E9DDBE', sign: v ? 'ХЛІБ' : 'ОДЕСЬКИЙ КОРОВАЙ', style: 'shop_soviet', roof: v ? 'crown' : 'flat', goods: (q) => shelf(q, 2.6, 2.1, [[1.0, 0.75, ['#B9783C', '#8F5526', '#C98F4A'], 'loaf'], [1.3, 0.2, ['#B9783C', '#8F5526', '#D2A25C'], 'loaf'], [1.65, 0.1, ['#B9783C', '#C98F4A'], 'loaf']]) });
const MAG = ['#A8443A', '#2F5F88', '#D8B040', '#E9E2D0', '#4B7457', '#B98AA0', '#2B2C2E', '#CF7A35'];
const kiosk_press: M = (g, v, lod) => { kiosk(g, lod, { w: 2.7, d: 1.9, h: 2.7, body: v ? '#4F7FA8' : '#3F6F98', trim: '#E4E6E2', sign: 'ПРЕСА', roof: 'crown', glass: 'wrap', goods: (q) => shelf(q, 2.7, 1.9, [[1.0, 0.78, MAG, 'mag'], [1.27, 0.8, MAG, 'mag'], [1.54, 0.8, MAG, 'mag'], [1.8, 0.78, MAG, 'mag']]) }); };
const kiosk_shawarma: M = (g, v, lod) => kiosk(g, lod, { w: 3.0, d: 2.2, h: 2.7, body: v ? '#A8443A' : '#CF7A35', trim: '#33302C', sign: v ? 'ШАУРМА НА ВУГІЛЛІ' : 'ШАУРМА', awn: v ? undefined : ['#A8443A', '#EDE3C8'], goods: (q) => { q.mat(L.paint, STEEL, 0.35, 0.6); q.box(0.8, 0.96, 0.2, 0.6, 0.1, 0.5); q.bar([0.8, 1.0, 0.2], [0.8, 1.95, 0.2], 0.015, 5); q.mat(L.concrete, '#9A5A32', 0.5); q.push().move(0.8, 1.12, 0.2); q.lathe([[0.1, 0], [0.17, 0.2], [0.21, 0.5], [0.16, 0.62], [0, 0.64]], 9, { smooth: true }); q.pop(); q.mat(L.plain, '#5C8A46'); q.box(-0.6, 0.97, 0.6, 0.35, 0.1, 0.3); q.mat(L.plain, '#A8443A'); q.box(-1.0, 0.97, 0.6, 0.35, 0.1, 0.3); q.text([-0.75, 1.75, -0.9], 1.0, 0.36, 'Шаурма 120\nМ\'ясна 150', 'chalk_price'); } });
const kiosk_coffee: M = (g, v, lod) => {
  kiosk(g, lod, { w: 2.2, d: 2.0, h: 2.8, body: pickc(['#3A3F3C', '#8A5D3B', '#5FA39A'], v), layer: v === 1 ? L.wood : L.paint, trim: pickc(['#C9A45C', '#33302C', '#F0EBDD'], v), sign: pickc(['КАВА', 'КАВА з собою', 'КАВА & ЧАЙ'], v), style: v === 1 ? 'shop_script' : 'shop_modern', awn: v === 2 ? ['#5FA39A', '#F0EBDD'] : undefined, goods: (q) => { q.mat(L.paint, '#B9BDBE', 0.25, 0.7); q.box(0.62, 0.96, 0.1, 0.62, 0.42, 0.45, { ch: 0.02 }); q.mat(L.plain, '#2B2C2E'); q.cyl(0.25, 0.96, 0.15, 0.08, 0.4, 8); shelf(q, 2.2, 2, [[1.62, -0.3, ['#E9E2D0', '#8A5D3B', '#C9A45C'], 'jar']]); for (let i = 0; i < 4; i++) { q.mat(L.plain, '#F0EBDD'); q.cyl(-0.75 + i * 0.1, 0.96, 0.7, 0.035, 0.24 - i * 0.03, 7, { r1: 0.045 }); } } });
  if (!lod) { // chalk A-board
    g.push().move(1.45, 0, 1.35).rotY(-0.25); g.mat(L.wood, '#7A5233'); for (const s of [-1, 1]) { g.push().move(0, 0, s * 0.16).rotX(-s * 0.18); g.box(0, 0, 0, 0.55, 0.92, 0.025); g.mat(L.plain, '#2C332F'); g.box(0, 0.12, s * 0.015, 0.47, 0.72, 0.01); if (s > 0) g.text([0, 0.52, 0.024], 0.44, 0.32, 'Еспресо 35\nЛате 55', 'chalk_price'); g.mat(L.wood, '#7A5233'); g.pop(); } g.pop();
  }
};
const kiosk_food: M = (g, v, lod) => kiosk(g, lod, { w: 3.2, d: 2.3, h: 2.7, body: pickc(['#E4E0D2', '#5F8F6A', '#A9BBC9', '#D9B26A'], v), layer: v % 2 ? L.paint : L.corrugated, trim: pickc(['#2F5F88', '#E9E2D0', '#A8443A', '#4B7457'], v), sign: pickc(['ПРОДУКТИ', 'М\'ЯСО', 'ВСЕ ВІД 5 ГРН', 'ВИПІЧКА'], v), style: v === 1 ? 'shop_soviet' : 'shop_modern', awn: v === 3 ? ['#4B7457', '#EDE3C8'] : undefined, goods: (q) => shelf(q, 3.2, 2.3, [[1.0, 0.85, MAG, 'jar'], [1.35, 0.1, MAG, 'jar'], [1.68, 0, MAG, 'jar']]) });
const FLO = ['#C94F5E', '#E9B6BE', '#F0EBDD', '#D8B040', '#A678A8', '#E58A4E'];
const kiosk_flowers: M = (g, v, lod) => {
  kiosk(g, lod, { w: 2.6, d: 2.0, h: 2.7, body: v ? '#B9C9A3' : '#4B7457', trim: '#F0EBDD', sign: 'КВІТИ', style: 'shop_script', glass: 'wrap', goods: (q) => shelf(q, 2.6, 2, [[1.0, 0.7, FLO, 'flower'], [1.4, 0.1, FLO, 'flower']]) });
  if (!lod) for (let i = 0; i < 6; i++) { const x = -1.15 + i * 0.46, z = 1.4 + (i % 2) * 0.22; g.mat(L.plain, i % 2 ? '#3E6FA0' : '#2F4F3E', 0.4); g.cyl(x, 0, z, 0.1, 0.3, 8, { r1: 0.13, cap: false }); g.mat(L.plain, '#56773F'); g.ball(x, 0.34, z, 0.13, 0.14, 0.13, 7, 4); for (let k = 0; k < 7; k++) { g.mat(L.plain, FLO[(i + (k % 2)) % 6]); g.ball(x + (g.rnd() - 0.5) * 0.26, 0.48 + g.rnd() * 0.12, z + (g.rnd() - 0.5) * 0.26, 0.05, 0.045, 0.05, 5, 3); } }
};
const shelter_kiosk: M = (g, v, lod) => {
  g.push().move(2.2, 0, -0.1); [kiosk_press, kiosk_food, kiosk_coffee][v % 3](g, v, lod, () => 0.5); g.pop();
  const c = pickc([BLUE, '#8E9497', TURQ], v); g.mat(L.paint, c); for (const x of [-2.6, 0.7]) { g.bar([x, 0, -0.75], [x, 2.4, -0.75], 0.035, 6); g.bar([x, 0, 0.7], [x, 2.55, 0.7], 0.035, 6); }
  g.mat(L.corrugated, c, 0.55); g.quad([-2.8, 2.62, 0.95], [0.85, 2.62, 0.95], [0.85, 2.4, -0.95], [-2.8, 2.4, -0.95], { two: true }); g.mat(L.corrugated, '#DAD6C8', 0.6); g.box(-0.95, 0.25, -0.77, 3.3, 1.8, 0.02);
  if (!lod) stopBench(g, -0.95, 2.6, -0.45, '#8A5A3A'); g.mat(L.paint, '#2A4F78'); g.box(-0.95, 2.62, 0.9, 2.5, 0.32, 0.03); g.text([-0.95, 2.78, 0.93], 2.4, 0.28, NAME, 'stop_name');
};

// ───────────────────────────────────────────────── summer trade
function umbrella(g: G, x: number, z: number, r: number, h: number, a: string, b: string, n = 8, lod = 0) {
  if (lod) { g.mat(L.fabric, a); g.box(x, 0, z, 0.04, h, 0.04, { no: 'yY' }); for (let i = 0; i < 4; i++) { const t = (k: number): V3 => [x + Math.cos((k / 4) * 6.2832) * r, h, z + Math.sin((k / 4) * 6.2832) * r]; g.mat(L.fabric, i % 2 ? a : b); g.triangle(t(i + 1), t(i), [x, h + 0.36, z]); } return; }
  g.mat(L.paint, WHITE, 0.5); g.bar([x, 0, z], [x, h + 0.35, z], 0.022, 6); g.mat(L.concrete, CONC); g.cyl(x, 0, z, 0.24, 0.09, 10);
  for (let i = 0; i < n; i++) { g.mat(L.fabric, i % 2 ? a : b); const t0 = (i / n) * 6.2832, t1 = ((i + 1) / n) * 6.2832, P = (t: number, k: number, y: number): V3 => [x + Math.cos(t) * r * k, y, z + Math.sin(t) * r * k];
    const top: V3 = [x, h + 0.36, z]; g.triangle(P(t1, 1, h), P(t0, 1, h), top); g.triangle(P(t0, 1, h - 0.005), P(t1, 1, h - 0.005), [x, h + 0.35, z], 0.7); g.quad(P(t1, 1, h - 0.15), P(t0, 1, h - 0.15), P(t0, 1, h), P(t1, 1, h), { two: true }); }
}
const kvass: M = (g, v, lod) => {
  const c = v === 2 ? '#D9A93A' : '#E2B733', n = lod ? 10 : 18;
  g.push().move(0, 1.12, 0).rotZ(-Math.PI / 2); g.mat(L.paint, c, 0.5); g.scale(0.92, 1, 1.02); g.lathe([[0, -1.0], [0.35, -0.98], [0.58, -0.88], [0.64, -0.78], [0.64, 0.78], [0.58, 0.88], [0.35, 0.98], [0, 1.0]], n, { smooth: true });
  g.mat(L.paint, '#B9912A', 0.5); for (const y of [-0.55, 0.55]) { g.push().move(0, y, 0); g.lathe([[0.648, -0.03], [0.655, 0], [0.648, 0.03]], n); g.pop(); } g.pop();
  g.mat(L.paint, c, 0.5); g.cyl(0, 1.66, 0, 0.24, 0.12, 12); g.mat(L.paint, '#6E7376', 0.5, 0.3); g.cyl(0, 1.78, 0, 0.26, 0.03, 12);
  g.mat(L.paint, '#4A4F52'); g.box(0, 0.4, 0, 2.1, 0.09, 0.62); g.box(-1.35, 0.4, 0, 0.8, 0.07, 0.07); g.bar([-1.7, 0, 0], [-1.7, 0.42, 0], 0.025, 5); g.bar([1.0, 0, 0.3], [1.0, 0.42, 0.3], 0.025, 5); g.bar([1.0, 0, -0.3], [1.0, 0.42, -0.3], 0.025, 5);
  for (const z of [-0.62, 0.62]) { g.mat(L.plain, '#2B2C2E'); g.push().move(0.1, 0.29, z).rotX(Math.PI / 2); g.lathe([[0.17, -0.08], [0.29, -0.08], [0.29, 0.08], [0.17, 0.08]], n); g.mat(L.paint, '#C9CCC8', 0.5, 0.3); g.lathe([[0, -0.05], [0.17, -0.05]].reverse() as any, 10); g.cyl(0, -0.05, 0, 0.17, 0.1, 10); g.pop(); g.mat(L.paint, c); g.push().move(0.1, 0.62, z); g.box(0, 0, 0, 0.72, 0.03, 0.2); g.pop(); }
  // serving end: tap, tray, glasses, price
  g.mat(L.paint, '#B9BDBE', 0.3, 0.6); g.box(1.12, 0.75, 0, 0.3, 0.03, 0.5); g.bar([1.0, 0.95, 0], [1.16, 0.95, 0], 0.02, 6); g.bar([1.16, 0.97, 0], [1.16, 0.88, 0], 0.012, 5);
  if (!lod) for (let i = 0; i < 4; i++) { g.st({ l: L.plain, c: i < 2 ? '#7A4520' : '#DCE6E4', r: 0.15 }); g.cyl(1.16, 0.78, -0.18 + i * 0.11, 0.032, 0.12, 7); }
  for (const s of [-1, 1]) g.text([-0.05, 1.18, s * 0.665], 1.1, 0.42, 'КВАС', 'shop_soviet', s > 0 ? 0 : Math.PI);
  umbrella(g, 1.45, 0.55, 1.05, 2.15, v ? BLUE : '#E2B733', WHITE);
  g.mat(L.wood, WOOD); g.box(1.55, 0.42, -0.35, 0.32, 0.03, 0.32); for (const a of [-1, 1]) for (const b of [-1, 1]) g.bar([1.55 + a * 0.13, 0, -0.35 + b * 0.13], [1.55 + a * 0.12, 0.42, -0.35 + b * 0.12], 0.014, 4);
};
const icecream: M = (g, v) => {
  const c = pickc(['#4F7FA8', '#C94F5E', '#5FA39A'], v);
  g.mat(L.paint, WHITE, 0.4); g.box(0, 0.08, 0, 1.4, 0.78, 0.7, { ch: 0.03 }); g.mat(L.paint, c, 0.4); g.box(0, 0.3, 0, 1.415, 0.4, 0.715, { no: 'yY' });
  g.mat(L.plain, '#2B2C2E'); for (const s of [-1, 1]) for (const z of [-1, 1]) g.box(s * 0.6, 0, z * 0.27, 0.07, 0.08, 0.07); g.box(0.5, 0.12, -0.36, 0.3, 0.12, 0.01);
  g.st({ l: L.plain, c: '#A9C3CC', r: 0.08, a: 0.55, to: 'glass' }); g.push().move(0, 0.875, 0); g.box(0, 0, 0, 1.32, 0.025, 0.62); g.pop();
  for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) { g.mat(L.plain, ['#C94F5E', '#E9E2D0', '#8A5D3B', '#4F7FA8', '#D8B040', '#B9C9A3'][(i * 3 + j * 5) % 6]); g.box(-0.58 + i * 0.13, 0.845, -0.22 + j * 0.15, 0.1, 0.02, 0.12, { no: 'y' }); }
  g.text([0, 0.5, 0.365], 1.1, 0.3, 'МОРОЗИВО', 'shop_script'); umbrella(g, 0.95, 0.1, 1.2, 2.2, c, WHITE);
  g.mat(L.fabric, c); g.box(-1.15, 0.42, -0.3, 0.42, 0.03, 0.4); g.mat(L.paint, STEEL, 0.5, 0.4); for (const s of [-1, 1]) g.tube([[-1.15 + s * 0.2, 0, -0.1], [-1.15 + s * 0.2, 0.43, -0.45], [-1.15 + s * 0.2, 0.85, -0.52]], 0.012, 4); g.mat(L.fabric, c); g.box(-1.15, 0.6, -0.5, 0.4, 0.25, 0.02);
};
const melons: M = (g, v, lod) => {
  const w = 1.25, d = 0.7, h = 1.25; g.mat(L.paint, v ? GREEN : '#8E9497', 0.7);
  for (const x of [-w, 0, w]) for (const z of [-d, d]) g.box(x, 0, z, 0.04, h + (z < 0 ? 1.0 : 0.85), 0.04); for (const y of [0.1, 0.65, h]) { for (const z of [-d, d]) g.box(0, y, z, w * 2, 0.035, 0.035); for (const x of [-w, w]) g.box(x, y, 0, 0.035, 0.035, d * 2); }
  if (!lod) { for (let i = -6; i <= 6; i++) for (const z of [-d, d]) g.bar([(i * w) / 6.5, 0.1, z], [(i * w) / 6.5, h, z], 0.006, 3); for (let i = -3; i <= 3; i++) for (const x of [-w, w]) g.bar([x, 0.1, (i * d) / 3.5], [x, h, (i * d) / 3.5], 0.006, 3); }
  const put = (x: number, y: number, z: number, yel: boolean) => { const s = 0.13 + g.rnd() * 0.05; if (yel) g.mat(L.plain, '#DDB040', 0.55); else g.mat(L.melon, '#CFE0B0', 0.4); g.push().move(x, y, z).rotY(g.rnd() * 6).rotX(g.rnd() * 1.2); g.ball(0, 0, 0, s, s * (yel ? 1.15 : 0.95), s, lod ? 5 : 7, lod ? 3 : 4); g.pop(); };
  const nx = lod ? 5 : 8, nz = lod ? 3 : 4; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = -w + 0.17 + (i * (2 * w - 0.34)) / (nx - 1), z = -d + 0.17 + (j * (2 * d - 0.34)) / (nz - 1); put(x, 0.75 + g.rnd() * 0.28 + (x > 0 ? 0 : 0.08), z, x > w * 0.45); if ((i === 0 || i === nx - 1 || j === nz - 1) && !lod) { put(x, 0.24, z, x > w * 0.45); put(x, 0.5, z, x > w * 0.45); } }
  g.mat(L.fabric, v ? '#4F7FA8' : '#C9BE9A'); g.grid(6, 3, (a, b) => [(a - 0.5) * 2.9, 2.14 + b * -0.0 + (1 - b) * 0.12 - Math.sin(a * Math.PI) * 0.1 - Math.sin(b * Math.PI) * 0.06, (b - 0.5) * 1.9], { sway: () => 0.02 });
  // cut melon on a table + scales + price
  g.mat(L.wood, WOOD); g.box(1.75, 0.68, 0.2, 0.7, 0.03, 0.6); for (const a of [-1, 1]) for (const b of [-1, 1]) g.bar([1.75 + a * 0.3, 0, 0.2 + b * 0.25], [1.75 + a * 0.3, 0.68, 0.2 + b * 0.25], 0.015, 4);
  g.mat(L.melon, '#CFE0B0', 0.4); g.push().move(1.62, 0.83, 0.25).rotX(-0.5); g.lathe([[0, -0.15], [0.1, -0.12], [0.15, -0.02], [0.15, 0]], 12, { smooth: true }); g.mat(L.plain, '#D0473E', 0.35); g.lathe([[0.135, 0.002], [0, 0.006]], 12); g.pop(); g.mat(L.paint, '#C9CCC8', 0.4); g.box(1.9, 0.71, 0.2, 0.26, 0.08, 0.26);
  g.text([-0.55, 0.42, d + 0.03], 0.62, 0.34, 'КАВУНИ\n12 грн/кг', 'cardboard_sign'); g.text([0.75, 0.42, d + 0.03], 0.55, 0.3, 'ДИНІ 25', 'cardboard_sign');
};
/** літній майданчик: one parasol, a table for four; seats face the table */
const cafe_set: M = (g, v, lod) => {
  const [a, b] = ([['#EFE6D2', '#EFE6D2'], ['#F0EBDD', '#8E3B3A'], ['#3F5F46', '#3F5F46'], ['#E9DFC6', '#C9A45C'], ['#F0EBDD', '#4F7FA8']] as [string, string][])[v % 5], wood = v % 2 ? '#7A5234' : '#A9855A', R = 1.5, h = 2.3;
  g.mat(L.wood, '#8A6A48', 0.6); g.box(0, 0, 0, 0.055, 2.95, 0.055); g.mat(L.concrete, '#8F8A7E'); g.box(0, 0, 0, 0.55, 0.09, 0.55, { ch: 0.02 });
  for (let i = 0; i < 4; i++) { g.push().rotY((i * Math.PI) / 2); g.mat(L.fabric, i % 2 ? a : b); g.triangle([-R, h, R], [R, h, R], [0, 2.92, 0]); g.triangle([R, h - 0.004, R], [-R, h - 0.004, R], [0, 2.9, 0], 0.72); g.quad([-R, h - 0.2, R], [R, h - 0.2, R], [R, h, R], [-R, h, R], { two: true }); g.pop(); }
  if (lod) { g.mat(L.wood, wood); g.box(0, 0.71, 0, 0.85, 0.05, 0.85); return; }
  g.mat(L.wood, wood, 0.55); g.box(0, 0.72, 0, 0.88, 0.035, 0.88, { ch: 0.01 }); g.mat(L.paint, IRON, 0.5, 0.3); for (const s of [-1, 1]) for (const t of [-1, 1]) g.box(s * 0.36, 0, t * 0.36, 0.035, 0.72, 0.035, { no: 'yY' });
  for (let i = 0; i < 4; i++) { g.push().rotY((i * Math.PI) / 2 + (g.rnd() - 0.5) * 0.25).move((g.rnd() - 0.5) * 0.08, 0, 0.78 + g.rnd() * 0.06); g.mat(L.wood, wood, 0.6); g.box(0, 0.43, 0, 0.42, 0.03, 0.42); g.box(0, 0.66, 0.21, 0.42, 0.1, 0.02); g.box(0, 0.81, 0.225, 0.42, 0.08, 0.02); g.mat(L.paint, IRON, 0.5, 0.3); for (const s of [-1, 1]) { g.box(s * 0.19, 0, -0.18, 0.028, 0.43, 0.028, { no: 'yY' }); g.box(s * 0.19, 0, 0.21, 0.028, 0.89, 0.028, { no: 'y' }); } g.pop(); }
  g.mat(L.plain, '#F4F0E4', 0.3); g.cyl(-0.18, 0.755, 0.2, 0.045, 0.07, 7, { r1: 0.055 }); g.cyl(0.22, 0.755, -0.14, 0.045, 0.07, 7, { r1: 0.055 }); g.mat(L.plain, '#3F5F46', 0.2); g.cyl(0.2, 0.755, 0.2, 0.035, 0.2, 7, { r1: 0.02 }); g.mat(L.plain, '#C9A45C', 0.5); g.box(-0.2, 0.755, -0.2, 0.16, 0.02, 0.22);
};
const corn: M = (g, v) => {
  g.mat(L.paint, v ? RED : '#E2B733', 0.6); g.box(0, 0.4, 0, 0.9, 0.42, 0.55, { ch: 0.02 }); g.mat(L.plain, '#2B2C2E'); for (const x of [-0.32, 0.32]) for (const z of [-0.26, 0.26]) { g.push().move(x, 0.14, z).rotX(Math.PI / 2); g.lathe([[0, -0.02], [0.14, -0.02], [0.14, 0.02], [0, 0.02]], 10); g.pop(); g.bar([x, 0.14, z], [x, 0.42, z], 0.014, 4); }
  g.mat(L.paint, '#B9BDBE', 0.3, 0.6); g.cyl(-0.15, 0.82, 0, 0.22, 0.32, 14); g.cyl(-0.15, 1.14, 0, 0.23, 0.03, 14); for (let i = 0; i < 5; i++) { g.mat(L.plain, '#E3BF45', 0.5); g.bar([0.2 + i * 0.05, 0.86, -0.15], [0.2 + i * 0.05, 0.86, 0.08], 0.024, 6, 0.014, true); g.mat(L.plain, '#A9BF6A'); g.bar([0.2 + i * 0.05, 0.86, -0.15], [0.2 + i * 0.05, 0.87, -0.24], 0.018, 5, 0.006); }
  g.bar([0.45, 0.8, 0.25], [0.8, 0.95, 0.25], 0.015, 5); g.text([0, 0.62, 0.285], 0.75, 0.26, 'КУКУРУДЗА', 'shop_painted'); umbrella(g, -0.35, -0.22, 0.95, 2.05, v ? '#E2B733' : RED, WHITE);
};
const lottery: M = (g, v) => {
  g.mat(L.fabric, v ? '#2F5F88' : '#A8443A'); g.box(0, 0.74, 0, 1.05, 0.03, 0.6); g.grid(8, 1, (a, b) => [(a - 0.5) * 1.05, 0.74 - b * 0.55, 0.3 + Math.sin(a * 25) * 0.015], {}); g.mat(L.paint, STEEL, 0.5, 0.4); for (const x of [-0.48, 0.48]) g.tube([[x, 0, 0.25], [x, 0.74, -0.25]], 0.012, 4), g.tube([[x, 0, -0.25], [x, 0.74, 0.25]], 0.012, 4);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { g.mat(L.plain, MAG[(i * 3 + j) % 8]); g.box(-0.43 + i * 0.14, 0.77, -0.18 + j * 0.17, 0.11, 0.005, 0.14, { no: 'y' }); }
  g.text([0, 0.5, 0.33], 0.85, 0.28, v ? 'СТАРТОВІ ПАКЕТИ' : 'ЛОТЕРЕЯ', 'shop_modern'); umbrella(g, 0, -0.32, 0.95, 2.05, v ? YELLOW : RED, WHITE); g.mat(L.fabric, '#4B7457'); g.box(0, 0.42, -0.65, 0.4, 0.03, 0.35); g.mat(L.paint, STEEL); for (const s of [-1, 1]) g.tube([[s * 0.18, 0, -0.5], [s * 0.18, 0.43, -0.82]], 0.012, 4), g.tube([[s * 0.18, 0, -0.82], [s * 0.18, 0.43, -0.5]], 0.012, 4);
};
const coffee_van: M = (g, v, lod) => {
  const c = pickc(['#C98F4A', '#5FA39A', '#A8443A'], v); // panel van, tail (+Z) open to customers
  const pr: [number, number][] = [[-1.72, 0.3], [2.3, 0.3], [2.42, 0.5], [2.4, 0.86], [1.62, 1.04], [1.1, 1.72], [0.9, 1.8], [-1.6, 1.82], [-1.72, 1.7]];
  g.push().move(0, 0, 0.0).rotY(Math.PI / 2); g.mat(L.paint, c, 0.35); g.extrude(pr, -0.83, 0.83, { smooth: true }); g.mat(L.plain, '#1E262B', 0.1);
  for (const s of [-1, 1]) { const z = s * 0.835; const w: [number, number][] = [[1.5, 1.06], [1.05, 1.66], [0.45, 1.68], [0.45, 1.06]]; const p = w.map(([x, y]) => [x, y, z] as V3); if (s < 0) g.quad(p[0], p[3], p[2], p[1]); else g.quad(p[0], p[1], p[2], p[3]); } g.pop();
  g.mat(L.plain, '#1E262B', 0.1); g.quad([0.72, 1.07, -1.61], [-0.72, 1.07, -1.61], [-0.68, 1.68, -1.14], [0.68, 1.68, -1.14]);
  for (const x of [-0.76, 0.76]) for (const z of [-1.55, 1.05]) { g.mat(L.plain, '#26272A'); g.push().move(x, 0.31, z).rotZ(Math.PI / 2); g.lathe([[0, -0.1], [0.3, -0.1], [0.31, 0], [0.3, 0.1], [0, 0.1]], lod ? 8 : 16); g.mat(L.paint, '#B9BDBE', 0.35, 0.5); g.lathe([[0, -0.105], [0.17, -0.105]].reverse() as any, 10); g.lathe([[0.17, 0.105], [0, 0.105]], 10); g.pop(); }
  g.mat(L.plain, '#33363A'); g.box(0, 0.32, -2.42, 1.6, 0.2, 0.08); g.box(0, 0.32, 1.74, 1.62, 0.18, 0.08); g.st({ l: L.plain, c: '#EDE8D8', r: 0.1 }); for (const s of [-1, 1]) g.box(s * 0.62, 0.62, -2.4, 0.3, 0.16, 0.06);
  // open tail: lit interior, machine, tailgate up
  g.st({ l: L.plain, c: '#E7C78F', e: 0.7 }); g.quad([-0.72, 0.62, 1.726], [0.72, 0.62, 1.726], [0.72, 1.68, 1.726], [-0.72, 1.68, 1.726], { sh: [0.6, 0.6, 0.9, 0.9] }); g.mat(L.wood, WOOD); g.box(0, 0.82, 1.85, 1.5, 0.04, 0.45); g.mat(L.paint, '#C4C8C8', 0.25, 0.7); g.box(-0.2, 0.86, 1.82, 0.62, 0.42, 0.34, { ch: 0.02 }); g.mat(L.plain, '#F0EBDD'); for (let i = 0; i < 4; i++) g.cyl(0.3 + i * 0.1, 0.86, 1.88, 0.035, 0.22 - i * 0.03, 7);
  g.mat(L.paint, c, 0.35); g.push().move(0, 1.8, 1.7).rotX(-0.25); g.box(0, 0, 0.5, 1.5, 0.05, 1.0, { ch: 0.01 }); g.pop(); for (const s of [-1, 1]) g.bar([s * 0.7, 1.35, 1.72], [s * 0.7, 1.95, 2.3], 0.012, 4);
  g.text([0.855, 1.3, 0.55], 1.3, 0.42, 'КАВА', 'shop_script', Math.PI / 2); g.text([-0.855, 1.3, 0.55], 1.3, 0.42, 'КАВА', 'shop_script', -Math.PI / 2);
};
const FRUIT = ['#C0392F', '#D98A32', '#E2C04A', '#6F9A46', '#6A3F6A', '#D9A08B', '#8FAE62', '#A8443A'];
const fruit_stall: M = (g, v, lod) => {
  g.mat(L.wood, WOOD); g.push().move(0, 0.62, 0).rotX(0.22); g.box(0, 0, 0, 2.2, 0.03, 1.1); 
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = -0.81 + i * 0.54, z = -0.26 + j * 0.53, k = (i + j * 3 + v) % 8; g.mat(L.wood, '#C9A872'); g.box(x, 0.03, z, 0.5, 0.09, 0.48, { no: 'yY' }); g.mat(L.plain, FRUIT[k], 0.5); if (lod) g.box(x, 0.05, z, 0.46, 0.08, 0.44); else for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) g.ball(x - 0.17 + a * 0.113, 0.1 + g.rnd() * 0.03, z - 0.17 + b * 0.113, 0.062, 0.062, 0.062, 5, 2, { y0: 0 }); }
  g.pop(); g.mat(L.wood, '#8A6A48'); for (const x of [-1, 1]) for (const z of [-0.45, 0.45]) g.box(x, 0, z, 0.05, z < 0 ? 0.75 : 0.5, 0.05); umbrella(g, 0.3, -0.75, 1.4, 2.25, pickc([GREEN, BLUE, ORANGE], v), WHITE, 8, lod); g.text([-0.55, 0.42, 0.6], 0.5, 0.26, pickc(['Персик\n60 грн', 'Помідор\n35 грн', 'Виноград\n70 грн'], v), 'cardboard_sign');
};
function crate(g: G, x: number, y: number, z: number, a: number, fill: number, c: string, lod = 0) {
  g.push().move(x, y, z).rotY(a); g.mat(L.wood, c);
  if (lod) g.box(0, 0.01, 0, 0.58, 0.27, 0.39, { no: 'y' });
  else { // three slats a side (thin two-sided boards), corner posts, floor
    for (const h of [0.03, 0.12, 0.21]) { for (const s of [-1, 1]) { g.quad([-0.29, h, s * 0.195], [0.29, h, s * 0.195], [0.29, h + 0.07, s * 0.195], [-0.29, h + 0.07, s * 0.195], { two: true }); g.quad([s * 0.288, h, 0.19], [s * 0.288, h, -0.19], [s * 0.288, h + 0.07, -0.19], [s * 0.288, h + 0.07, 0.19], { two: true }); } }
    g.quad([-0.285, 0.02, 0.19], [0.285, 0.02, 0.19], [0.285, 0.02, -0.19], [-0.285, 0.02, -0.19], { sh: [0.6, 0.6, 0.6, 0.6] }); for (const p of [-1, 1]) for (const r of [-1, 1]) g.box(p * 0.27, 0, r * 0.175, 0.03, 0.29, 0.03, { no: 'y' });
  }
  if (fill >= 0) { g.mat(L.plain, FRUIT[fill % 8], 0.55); if (lod) g.box(0, 0.22, 0, 0.52, 0.07, 0.34, { no: 'y' }); else for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) g.ball(-0.22 + i * 0.11, 0.22, -0.12 + j * 0.12, 0.062, 0.062, 0.062, 5, 2, { y0: 0 }); } g.pop();
}
const crates: M = (g, v, lod, r) => { const n = 2 + (v % 3); for (let i = 0; i < n; i++) crate(g, 0, i * 0.29, 0, (r() - 0.5) * 0.15, i === n - 1 && v % 2 ? v * 3 : -1, '#C4A373', lod); for (let i = 0; i < 1 + (v % 2); i++) crate(g, 0.66, i * 0.29, 0.05, 0.1 + (r() - 0.5) * 0.3, v % 2 ? -1 : v + i, '#B08D62', lod); if (v === 3) { g.mat(L.plain, '#7A5FA0', 0.5); g.box(-0.62, 0, 0.1, 0.5, 0.3, 0.36); } };
const tarp_pile: M = (g, v, lod) => { const c = pickc(['#4F7FA8', '#5F7F5A', '#A9A595'], v); g.mat(L.fabric, c, 0.55); g.grid(lod ? 6 : 10, lod ? 4 : 7, (a, b) => { const x = (a - 0.5) * 2, z = (b - 0.5) * 2, e = Math.max(Math.abs(x), Math.abs(z)); return [x * (0.8 + (e > 0.8 ? 0.22 : 0)), (e > 0.75 ? Math.max(0, (1 - e) * 3.2) : 0.8 + Math.sin(x * 5 + v) * 0.05 + Math.cos(z * 6) * 0.04), z * (0.5 + (e > 0.8 ? 0.16 : 0))]; }, { two: false, sh: (a, b) => 0.9 + Math.sin(a * 23 + b * 9) * 0.1 }); g.mat(L.plain, '#DDD6C4'); for (const x of [-0.35, 0.4]) g.tube([[x, 0.02, 0.62], [x, 0.82, 0.42], [x, 0.84, -0.42], [x, 0.02, -0.62]], 0.012, 4); crate(g, 1.2, 0, 0.2, 0.4, -1, '#B08D62', lod); };
const guard_booth: M = (g, v) => {
  const c = pickc(['#E4DCC6', '#7FA6C2', '#5F8F6A'], v); g.mat(v === 1 ? L.corrugated : L.paint, c, 0.7); g.box(0, 0.08, 0, 1.6, 0.95, 1.4); g.box(0, 2.0, 0, 1.6, 0.42, 1.4); for (const x of [-0.77, 0.77]) for (const z of [-0.67, 0.67]) g.box(x, 1.0, z, 0.07, 1.02, 0.07);
  g.st({ l: L.plain, c: '#33424A', r: 0.08, e: 0.15 }); g.box(0, 1.03, 0, 1.52, 0.97, 1.32, { no: 'yY' }); g.mat(L.paint, WHITE); g.box(0, 1.0, 0.68, 1.55, 0.05, 0.06); g.box(0, 1.5, 0.68, 0.04, 0.5, 0.04); g.mat(L.paint, '#6E7376'); g.box(0, 2.42, 0, 1.85, 0.07, 1.65, { ch: 0.02 }); g.push().move(0.81, 0.1, -0.1).rotY(Math.PI / 2); g.mat(L.paint, '#8A5A3A'); g.box(0, 0, 0, 0.7, 1.95, 0.03); g.pop(); g.text([0, 2.2, 0.71], 0.9, 0.22, 'ОХОРОНА', 'label');
};
const parcel_locker: M = (g, v, lod) => {
  const red = v === 0; g.mat(L.paint, red ? '#C6352F' : '#D9B23C', 0.45); g.box(0, 0.08, 0, 2.9, 2.1, 0.56, { ch: 0.02 }); g.mat(L.concrete, '#A9A394'); g.box(0, 0, 0, 3.0, 0.08, 0.7);
  if (!lod) for (let i = 0; i < 7; i++) { if (i === 3) continue; let y = 0.16; const H = [0.18, 0.18, 0.36, 0.18, 0.36, 0.18, 0.3]; for (let j = 0; j < 7; j++) { const h = H[(i * 2 + j) % 7]; if (y + h > 1.82) break; g.mat(L.paint, red ? '#E9E7E1' : '#F0EBDD', 0.45); g.box(-1.23 + i * 0.41, y, 0.285, 0.385, h - 0.02, 0.012, { no: 'z' }); y += h; } }
  g.mat(L.plain, '#22262A', 0.15); g.box(0, 0.16, 0.285, 0.385, 1.66, 0.012); g.st({ l: L.plain, c: '#9FC4D6', e: 0.9, r: 0.1 }); g.box(0, 1.28, 0.295, 0.26, 0.18, 0.01); g.mat(L.paint, red ? '#A82A26' : '#4B7457', 0.45); g.box(0, 2.18, 0.12, 3.1, 0.07, 0.95, { ch: 0.02 }); g.text([0, 2.0, 0.29], 1.9, 0.26, red ? 'НОВА ПОШТА' : 'УКРПОШТА', 'shop_modern');
};
const pay_terminal: M = (g, v) => { g.mat(L.paint, v ? '#4B7457' : '#2F5F88', 0.45); g.box(0, 0, 0, 0.55, 1.45, 0.42, { ch: 0.03 }); g.st({ l: L.plain, c: '#7FB0CC', e: 0.9, r: 0.1 }); g.push().move(0, 1.0, 0.2).rotX(-0.2); g.box(0, 0, 0, 0.38, 0.3, 0.04); g.pop(); g.mat(L.plain, '#2B2C2E'); g.box(0, 0.6, 0.215, 0.3, 0.2, 0.02); g.mat(L.paint, v ? '#D8B040' : '#E9E2D0', 0.45); g.box(0, 1.45, 0, 0.58, 0.2, 0.44, { ch: 0.03 }); g.text([0, 1.55, 0.225], 0.52, 0.14, v ? 'ПОПОВНЕННЯ' : 'ТЕРМІНАЛ', 'label'); };
const vending: M = (g, v) => { g.mat(L.paint, v ? '#A8443A' : '#5C3F2C', 0.4); g.box(0, 0, 0, 0.9, 1.85, 0.75, { ch: 0.03 }); if (v) { g.st({ l: L.plain, c: '#E9F0F0', e: 0.8 }); g.box(-0.1, 0.55, 0.37, 0.6, 1.15, 0.02); for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { g.mat(L.plain, MAG[(i * 3 + j) % 8], 0.4); g.box(-0.34 + i * 0.12, 0.6 + j * 0.22, 0.39, 0.08, 0.15, 0.02); } } else { g.st({ l: L.plain, c: '#C98F4A', e: 0.6 }); g.box(0, 1.0, 0.375, 0.7, 0.55, 0.012); g.text([0, 1.65, 0.38], 0.6, 0.18, 'КАВА', 'shop_script'); g.mat(L.plain, '#2B2C2E'); g.box(0, 0.62, 0.37, 0.26, 0.24, 0.02); } };
const water_kiosk: M = (g, v) => { g.mat(L.paint, v ? '#5FA3C9' : '#E9EDEA', 0.45); g.box(0, 0.06, 0, 1.05, 2.0, 0.9, { ch: 0.05 }); g.mat(L.paint, '#2F6F98', 0.45); g.box(0, 2.06, 0, 1.15, 0.12, 1.0, { ch: 0.03 }); g.mat(L.plain, '#5B6569', 0.3); g.box(0, 0.7, 0.44, 0.5, 0.55, 0.03); g.mat(L.paint, STEEL, 0.3, 0.6); g.box(0, 0.7, 0.52, 0.5, 0.03, 0.18); g.text([0, 1.7, 0.46], 0.9, 0.32, 'ПИТНА ВОДА', 'shop_modern'); g.text([0, 1.4, 0.46], 0.4, 0.14, '2 грн / 1 л', 'label'); };

export const STREET: Record<string, M> = {
  bench_soviet, bench_modern, bench_plain, bench_bulvar, bin_tip, bin_vase, bin_modern, dumpster, dump_junk, pet_cage, shelter_soviet, shelter_glass, shelter_steel, shelter_kiosk, stop_sign,
  kiosk_bread, kiosk_press, kiosk_shawarma, kiosk_coffee, kiosk_food, kiosk_flowers, kvass, icecream, melons, cafe_set, corn, lottery, coffee_van, fruit_stall, crates, tarp_pile, guard_booth, parcel_locker, pay_terminal, vending, water_kiosk,
};
