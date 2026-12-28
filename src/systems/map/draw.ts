// Canvas painter for the city plan. One look for the minimap and the full map: a lithographed plan on limestone paper.
import { L, TILE } from './format';
import { short, type Batch, type LabelLine, type MapData } from './data';

export interface View { x: number; z: number; /** px per metre */ s: number; w: number; h: number; /** radians, clockwise map rotation */ rot?: number }
export const C = {
  sea: '#a5c9cb', land: '#efe6cd', green: '#cfd9ab', wood: '#bfce9c', beach: '#ecd59a', water: '#a5c9cb', industry: '#e4d9c0', cemetery: '#d2d7b4', pier: '#dcd0b6', square: '#f8f1de',
  building: '#d9c49a', buildingEdge: '#b39a6c', civic: '#cc9379', road: '#fdf9ec', casing: '#bda983', major: '#f9dfa4', path: '#b59f78', tram: '#b0392b', rail: '#7b776f', ink: '#20313f', seaInk: '#1b6473', enamel: '#1f4e8c',
};
const FILL: Record<number, string> = { [L.land]: C.land, [L.green]: C.green, [L.wood]: C.wood, [L.beach]: C.beach, [L.water]: C.water, [L.industry]: C.industry, [L.cemetery]: C.cemetery, [L.pier]: C.pier, [L.square]: C.square, [L.building]: C.building, [L.civic]: C.civic };
/** order of filled layers, bottom up */
const AREAS = [L.land, L.industry, L.green, L.wood, L.cemetery, L.beach, L.water, L.pier, L.square];
const ROADS: { l: number; m: number; min: number; from: number; fill: string }[] = [
  { l: L.track, m: 2.5, min: 0.6, from: 0.25, fill: C.path }, { l: L.path, m: 1.6, min: 0.6, from: 0.5, fill: C.path }, { l: L.service, m: 3.6, min: 0.6, from: 0.3, fill: C.road },
  { l: L.minor, m: 8, min: 0.7, from: 0.05, fill: C.road }, { l: L.pedestrian, m: 8, min: 1, from: 0.08, fill: '#f6e6c8' }, { l: L.tertiary, m: 10, min: 1.2, from: 0.02, fill: C.road }, { l: L.secondary, m: 13, min: 1.7, from: 0, fill: C.road }, { l: L.primary, m: 15, min: 2.2, from: 0, fill: C.major },
];

export function paint(g: CanvasRenderingContext2D, d: MapData, v: View, dpr: number, opt: { mini?: boolean } = {}) {
  const { s, w, h } = v, rot = v.rot ?? 0;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = C.sea; g.fillRect(0, 0, w, h);
  const world = () => { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(w / 2, h / 2); g.rotate(rot); g.scale(s, s); g.translate(-v.x, -v.z); };
  world();
  const R = (rot ? Math.hypot(w, h) : 0) / 2 / s, hx = rot ? R : w / 2 / s, hz = rot ? R : h / 2 / s;
  const x0 = v.x - hx, x1 = v.x + hx, z0 = v.z - hz, z1 = v.z + hz;
  const vis = (b: Batch) => b.x1 >= x0 && b.x0 <= x1 && b.z1 >= z0 && b.z0 <= z1;
  const by = new Map<number, Batch[]>();
  const take = (bs: Batch[]) => { for (const b of bs) if (vis(b)) { let a = by.get(b.layer); if (!a) by.set(b.layer, (a = [])); a.push(b); } };
  take(d.over);
  if (s > 0.16) for (let cx = Math.floor((x0 - 100) / TILE); cx <= Math.floor((x1 + 100) / TILE); cx++) for (let cz = Math.floor((z0 - 100) / TILE); cz <= Math.floor((z1 + 100) / TILE); cz++) { const t = d.tile(cx, cz); if (t) take(t.batches); }

  g.lineJoin = 'round'; g.lineCap = 'round';
  // engraved water lining along the coast
  if (!opt.mini) for (const b of by.get(L.land) ?? []) { for (const [k, a] of [[26, 0.10], [15, 0.14], [6, 0.22]] as const) { g.lineWidth = k / s; g.strokeStyle = `rgba(27,100,115,${a})`; g.stroke(b.path); } }
  for (const l of AREAS) for (const b of by.get(l) ?? []) {
    g.fillStyle = FILL[l]; g.fill(b.path, l === L.land ? 'nonzero' : 'evenodd');
    if (l === L.land || l === L.water) { g.lineWidth = 1 / s; g.strokeStyle = '#4f8f97'; g.stroke(b.path); }
    if (l === L.pier) { g.lineWidth = 0.8 / s; g.strokeStyle = '#8f8468'; g.stroke(b.path); }
  }
  // streets under buildings would hide passages: casing, buildings, then fills
  const width = (r: typeof ROADS[number]) => Math.max(r.m, r.min / s);
  g.strokeStyle = C.casing;
  if (s > 0.09) for (const r of ROADS) if (s >= r.from && r.l !== L.path && r.l !== L.track) for (const b of by.get(r.l) ?? []) { g.lineWidth = width(r) + 1.5 / s; g.stroke(b.path); }
  for (const l of [L.building, L.civic]) for (const b of by.get(l) ?? []) {
    g.fillStyle = FILL[l]; g.fill(b.path, 'evenodd');
    if (s > 0.42) { g.lineWidth = Math.min(1, s) * 0.8 / s; g.strokeStyle = l === L.civic ? '#9c5d47' : C.buildingEdge; g.stroke(b.path); }
  }
  for (const r of ROADS) if (s >= r.from) {
    g.strokeStyle = s < 0.09 && r.fill === C.road ? '#cdbb95' : s < 0.09 ? '#c98f4e' : r.fill;
    if (r.l === L.path) g.setLineDash([4 / s, 3 / s]);
    for (const b of by.get(r.l) ?? []) { g.lineWidth = s < 0.09 ? r.min / s * 0.8 : width(r); g.stroke(b.path); }
    g.setLineDash([]);
  }
  // rails
  g.lineCap = 'butt';
  for (const b of by.get(L.rail) ?? []) { g.strokeStyle = C.rail; g.lineWidth = Math.max(1.4, 1.8 * s) / s; g.stroke(b.path); if (s > 0.12) { g.strokeStyle = '#f4ecd8'; g.lineWidth = Math.max(0.7, 1 * s) / s; g.setLineDash([7 / s, 7 / s]); g.stroke(b.path); g.setLineDash([]); } }
  for (const b of by.get(L.tram) ?? []) { g.strokeStyle = C.tram; g.lineWidth = Math.max(opt.mini ? 1.2 : s < 0.1 ? 1 : 1.5, 0.9 * s) / s; g.stroke(b.path); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { x0, x1, z0, z1 };
}

// ───────────────────────────────────────────────────────── labels
class Boxes {
  private c = new Map<number, [number, number, number, number][]>();
  hit(x0: number, y0: number, x1: number, y1: number, add: boolean): boolean {
    for (let i = Math.floor(x0 / 96); i <= Math.floor(x1 / 96); i++) for (let j = Math.floor(y0 / 96); j <= Math.floor(y1 / 96); j++) for (const b of this.c.get(i * 1000 + j) ?? []) if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return true;
    if (add) this.add(x0, y0, x1, y1);
    return false;
  }
  add(x0: number, y0: number, x1: number, y1: number) { for (let i = Math.floor(x0 / 96); i <= Math.floor(x1 / 96); i++) for (let j = Math.floor(y0 / 96); j <= Math.floor(y1 / 96); j++) { const k = i * 1000 + j; let a = this.c.get(k); if (!a) this.c.set(k, (a = [])); a.push([x0, y0, x1, y1]); } }
}
const widths = new Map<string, number>();
const wOf = (g: CanvasRenderingContext2D, font: string, ch: string) => { const k = font + ch; let w = widths.get(k); if (w === undefined) { g.font = font; w = g.measureText(ch).width; widths.set(k, w); } return w; };
export function resetFontCache() { widths.clear(); }
const LBL: Record<number, { from: number; size: number; bold?: boolean }> = { [L.primary]: { from: 0.055, size: 14, bold: true }, [L.secondary]: { from: 0.08, size: 13.5, bold: true }, [L.tertiary]: { from: 0.13, size: 13 }, [L.minor]: { from: 0.27, size: 12.5 }, [L.pedestrian]: { from: 0.2, size: 13 } };

const KIND_COL: Record<string, string> = { culture: '#7a3d63', shop: '#a8432f', beach: '#1b7585', park: '#4d7034', monument: '#4a4f57', tram: '#b0392b', school: '#5a5f35', place: '#1f4e8c' };

export function labels(g: CanvasRenderingContext2D, d: MapData, v: View, dpr: number, lang: string, occupied: [number, number, number, number][] = []) {
  const { s, w, h } = v, B = new Boxes();
  for (const o of occupied) B.add(...o);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sx = (x: number) => (x - v.x) * s + w / 2, sy = (z: number) => (z - v.z) * s + h / 2;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const halo = (t: string, x: number, y: number, col: string, hw = 3.5, hc = '#f6efdcea') => { g.lineWidth = hw; g.strokeStyle = hc; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
  const wrap = (t: string, max: number) => { const out: string[] = []; let cur = ''; for (const q of t.split(' ')) { const n = cur ? cur + ' ' + q : q; if (cur && g.measureText(n).width > max) { out.push(cur); cur = q; } else cur = n; } out.push(cur); return out; };

  // sea
  if (s < 0.4) for (const [x, z] of s < 0.09 ? [[5200, 5200]] : [[5400, 3500], [4200, 9500], [6400, -3800]]) { const X = sx(x), Y = sy(z); if (X < -200 || X > w + 200 || Y < -50 || Y > h + 50) continue; g.font = `italic 400 ${s < 0.05 ? 20 : 27}px "PT Serif"`; if (!B.hit(X - 110, Y - 18, X + 110, Y + 18, true)) halo('Чорне море', X, Y, C.seaInk, 0.001); }
  // neighbourhoods at city scale
  if (s < 0.34) {
    const seen = new Set<string>();
    for (const q of [...d.districts].sort((a, b) => b.area - a.area)) {
      if (/water|beach/.test(q.kind) || /^(Поля|Промзона)/.test(q.names.uk!) || seen.has(q.names.uk!)) continue;
      const X = sx(q.x), Y = sy(q.z); if (X < 0 || X > w || Y < 0 || Y > h) continue;
      const px = Math.sqrt(q.area) * s; if (px < 46) continue;
      const fs = Math.max(12.5, Math.min(21, 9 + px * 0.045)); g.font = `700 ${fs}px "PT Serif"`;
      const ls = wrap(q.names.uk!.split(':')[0].split(',')[0], 150), W = Math.max(...ls.map((t) => g.measureText(t).width)) / 2 + 5, H = ls.length * fs * 0.6 + 3;
      if (B.hit(X - W, Y - H, X + W, Y + H, true)) continue; seen.add(q.names.uk!);
      ls.forEach((t, i) => halo(t, X, Y + (i - (ls.length - 1) / 2) * fs * 1.12, q.kind === 'park' ? '#4d7034' : '#6b4a35', 4));
    }
  }
  // sights
  const maxRank = s > 1.1 ? 4 : s > 0.55 ? 3 : s > 0.22 ? 2 : s > 0.06 ? 1 : 0;
  for (const q of [...d.sights].sort((a, b) => a.rank - b.rank)) {
    if (q.rank > maxRank) continue;
    const X = sx(q.x), Y = sy(q.z); if (X < -20 || X > w + 20 || Y < -20 || Y > h + 20) continue;
    if (B.hit(X - 7, Y - 7, X + 7, Y + 7, true)) continue;
    const col = KIND_COL[q.kind] ?? C.enamel, r = q.rank === 1 ? 6 : 4.5;
    g.beginPath(); g.arc(X, Y, r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 1.8; g.strokeStyle = '#fbf8ee'; g.stroke();
    if (q.rank <= maxRank) {
      const fs = q.rank === 1 ? 14.5 : 12.5; g.font = `${q.rank === 1 ? 700 : 400} ${fs}px "PT Sans"`;
      const ls = wrap(q.names.uk!, 170).slice(0, 3), W = Math.max(...ls.map((t) => g.measureText(t).width)); g.textAlign = 'left';
      const H = ls.length * fs * 0.62;
      if (!B.hit(X + r + 4, Y - H, X + r + 6 + W, Y + H, true)) ls.forEach((t, i) => halo(t, X + r + 5, Y + (i - (ls.length - 1) / 2) * fs * 1.12, col));
      else if (!B.hit(X - r - 6 - W, Y - H, X - r - 4, Y + H, true)) { g.textAlign = 'right'; ls.forEach((t, i) => halo(t, X - r - 5, Y + (i - (ls.length - 1) / 2) * fs * 1.12, col)); }
      g.textAlign = 'center';
    }
  }
  // tram numbers
  if (s > 0.09) { g.font = '700 12px "PT Sans Narrow"'; for (const t of d.trams) eachAt(t, v, 520, (X, Y) => { const n = d.names[t.name].uk!, W = g.measureText(n).width / 2 + 5; if (n.length > 14 || B.hit(X - W - 3, Y - 11, X + W + 3, Y + 11, true)) return; g.fillStyle = C.tram; g.beginPath(); g.roundRect(X - W, Y - 8, W * 2, 16, 3); g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#fbf8ee'; g.stroke(); g.fillStyle = '#fbf8ee'; g.fillText(n, X, Y + 0.5); }); }
  // streets
  for (const l of [L.primary, L.secondary, L.tertiary, L.pedestrian, L.minor]) {
    const c = LBL[l]; if (s < c.from) continue;
    const fs = c.size + Math.min(4, Math.max(0, (s - 0.5) * 2.2)), font = `${c.bold ? 700 : 400} ${fs}px "PT Sans Narrow"`;
    for (const ln of d.lines) if (ln.layer === l) along(g, d, ln, v, font, fs, B, lang);
  }
  // water, parks, beaches
  for (const a of d.areas) {
    if (a.size * s < 70 || s < 0.12) continue; const X = sx(a.x), Y = sy(a.z); if (X < 0 || X > w || Y < 0 || Y > h) continue;
    g.font = 'italic 400 14px "PT Serif"'; const ls = wrap(d.names[a.name].uk!, Math.max(90, a.size * s * 0.8)); const W = Math.max(...ls.map((t) => g.measureText(t).width)) / 2 + 4, H = ls.length * 9;
    if (ls.length > 4 || B.hit(X - W, Y - H, X + W, Y + H, true)) continue;
    ls.forEach((t, i) => halo(t, X, Y + (i - (ls.length - 1) / 2) * 16, a.layer === L.water ? C.seaInk : a.layer === L.beach ? '#8a6420' : '#4d7034', 3));
  }
  // house numbers
  if (s > 1.15) {
    g.font = `400 ${Math.min(14, 9 + s * 1.4)}px "PT Sans Narrow"`;
    const hx = w / 2 / s, hz = h / 2 / s;
    for (let cx = Math.floor((v.x - hx) / TILE); cx <= Math.floor((v.x + hx) / TILE); cx++) for (let cz = Math.floor((v.z - hz) / TILE); cz <= Math.floor((v.z + hz) / TILE); cz++) for (const n of d.tile(cx, cz)?.nums ?? []) {
      const X = sx(n.x), Y = sy(n.z); if (X < 0 || X > w || Y < 0 || Y > h) continue; const W = n.t.length * 3.4 + 2;
      if (B.hit(X - W, Y - 7, X + W, Y + 7, true)) continue; g.fillStyle = '#5d4524'; g.fillText(n.t, X, Y);
    }
  }
}
function eachAt(ln: LabelLine, v: View, every: number, fn: (x: number, y: number, a: number) => void) {
  const hx = v.w / 2 / v.s, hz = v.h / 2 / v.s; if (ln.x1 < v.x - hx || ln.x0 > v.x + hx || ln.z1 < v.z - hz || ln.z0 > v.z + hz || ln.len * v.s < 60) return;
  const L0 = ln.len * v.s, n = Math.max(1, Math.round(L0 / every)), p = ln.pts; let k = 0, acc = 0;
  for (let i = 2; i < p.length && k < n; i += 2) {
    const dx = (p[i] - p[i - 2]) * v.s, dz = (p[i + 1] - p[i - 1]) * v.s, l = Math.hypot(dx, dz);
    while (k < n && acc + l >= ((k + 0.5) / n) * L0) { const t = (((k + 0.5) / n) * L0 - acc) / l; const X = (p[i - 2] - v.x) * v.s + v.w / 2 + dx * t, Y = (p[i - 1] - v.z) * v.s + v.h / 2 + dz * t; if (X > 0 && X < v.w && Y > 0 && Y < v.h) fn(X, Y, Math.atan2(dz, dx)); k++; }
    acc += l;
  }
}
function along(g: CanvasRenderingContext2D, d: MapData, ln: LabelLine, v: View, font: string, fs: number, B: Boxes, _lang: string) {
  const { s, w, h } = v, hx = w / 2 / s, hz = h / 2 / s;
  if (ln.x1 < v.x - hx || ln.x0 > v.x + hx || ln.z1 < v.z - hz || ln.z0 > v.z + hz) return;
  const text = short(d.names[ln.name].uk!), chars = [...text], cw = chars.map((c) => wOf(g, font, c)), tw = cw.reduce((a, b) => a + b, 0);
  const total = ln.len * s; if (total < tw + 14) return;
  const p = ln.pts, n = Math.max(1, Math.round(total / Math.max(460, tw * 2.6)));
  const at = (dist: number): [number, number, number] => { let acc = 0; for (let i = 2; i < p.length; i += 2) { const dx = (p[i] - p[i - 2]) * s, dz = (p[i + 1] - p[i - 1]) * s, l = Math.hypot(dx, dz); if (acc + l >= dist || i === p.length - 2) { const t = l ? (dist - acc) / l : 0; return [(p[i - 2] - v.x) * s + w / 2 + dx * t, (p[i - 1] - v.z) * s + h / 2 + dz * t, Math.atan2(dz, dx)]; } acc += l; } return [0, 0, 0]; };
  for (let k = 0; k < n; k++) {
    let start = ((k + 0.5) / n) * total - tw / 2;
    const [mx, my] = at(start + tw / 2); if (mx < -tw / 2 || mx > w + tw / 2 || my < -20 || my > h + 20) continue;
    const e0 = at(start), e1 = at(start + tw), flip = e1[0] < e0[0];
    const pos: [number, number, number][] = []; let c = 0, ok = true;
    for (let i = 0; i < chars.length; i++) { const q = at(flip ? start + tw - c - cw[i] / 2 : start + c + cw[i] / 2); if (flip) q[2] += Math.PI; pos.push(q); c += cw[i]; }
    for (let i = 1; i < pos.length && ok; i++) { let a = Math.abs(pos[i][2] - pos[0][2]) % (2 * Math.PI); if (a > Math.PI) a = 2 * Math.PI - a; if (a > 0.8) ok = false; }
    if (!ok) continue;
    const r = fs * 0.62; for (let i = 0; i < pos.length && ok; i += 2) if (B.hit(pos[i][0] - r, pos[i][1] - r, pos[i][0] + r, pos[i][1] + r, false)) ok = false;
    if (!ok) continue;
    for (const q of pos) B.add(q[0] - r - 2, q[1] - r - 1, q[0] + r + 2, q[1] + r + 1);
    g.font = font; g.lineWidth = 3.2; g.strokeStyle = '#fdf9ecf0'; g.fillStyle = C.ink;
    for (const pass of [0, 1]) for (let i = 0; i < chars.length; i++) { g.save(); g.translate(pos[i][0], pos[i][1]); g.rotate(pos[i][2]); if (pass) g.fillText(chars[i], 0, 0.5); else g.strokeText(chars[i], 0, 0.5); g.restore(); }
  }
}
export function drawRoute(g: CanvasRenderingContext2D, pts: ArrayLike<number>, v: View, dpr: number) {
  if (pts.length < 4) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(v.w / 2, v.h / 2); g.rotate(v.rot ?? 0); g.lineJoin = g.lineCap = 'round';
  g.beginPath(); for (let i = 0; i < pts.length; i += 2) { const x = (pts[i] - v.x) * v.s, y = (pts[i + 1] - v.z) * v.s; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.lineWidth = 7; g.strokeStyle = '#fbf8ee'; g.stroke(); g.lineWidth = 4; g.strokeStyle = C.enamel; g.stroke();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
export function pin(g: CanvasRenderingContext2D, x: number, y: number, k = 1) { g.save(); g.translate(x, y); g.scale(k, k); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-3, -9, -10, -13, -10, -21); g.arc(0, -21, 10, Math.PI, 0); g.bezierCurveTo(10, -13, 3, -9, 0, 0); g.fillStyle = '#a8432f'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fbf8ee'; g.stroke(); g.beginPath(); g.arc(0, -21, 3.8, 0, 7); g.fillStyle = '#fbf8ee'; g.fill(); g.restore(); }
export function arrow(g: CanvasRenderingContext2D, x: number, y: number, rad: number, k = 1) { g.save(); g.translate(x, y); g.rotate(rad); g.scale(k, k); g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 4.5); g.lineTo(-8, 9); g.closePath(); g.fillStyle = C.enamel; g.lineWidth = 2.4; g.strokeStyle = '#fbf8ee'; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); }
