// World lettering. Every style: measure → cell size, then paint. All sizes in atlas pixels.
import type { SignStyle } from './api';
import type { Draw, PageKind } from './atlas';
import { hashStr, mulberry32, type Rng } from '@/shared/rng';

type C2 = CanvasRenderingContext2D;
export interface SignPlan { w: number; h: number; kind: PageKind; bleed: [number, number, number] | null; draw: Draw }
type Plan = (c: C2, text: string, v: number, rng: Rng) => SignPlan;

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as any;
const width = (c: C2, font: string, t: string) => { c.font = font; return c.measureText(t).width; };
export function rr(c: C2, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }
/** draws text condensed to maxW if needed */
function fit(c: C2, font: string, t: string, x: number, y: number, maxW: number) { c.font = font; c.fillText(t, x, y, maxW); }
function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) { let l = ''; for (const w of para.split(' ')) { if (l && (l + ' ' + w).length > max) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; } out.push(l); }
  return out;
}
/** Brushy unevenness + age, only on already painted pixels. */
export function weather(c: C2, w: number, h: number, rng: Rng, dirt = 1, rust = 0) {
  c.save(); c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 14; i++) { c.globalAlpha = 0.03 + rng() * 0.035; c.strokeStyle = rng() > 0.5 ? '#fff6e0' : '#26221c'; c.lineWidth = h * (0.05 + rng() * 0.18); const y = rng() * h, x = rng() * w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w * 0.2, y + (rng() - 0.5) * h * 0.3, x + w * (0.15 + rng() * 0.4), y + (rng() - 0.5) * h * 0.25); c.stroke(); }
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,248,225,.10)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(40,30,18,.16)'); c.globalAlpha = dirt; c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 5 * dirt; i++) { const x = rng() * w, l = h * (0.2 + rng() * 0.6), lw = 1 + rng() * 3; const q = c.createLinearGradient(0, 0, 0, l); q.addColorStop(0, 'rgba(50,40,28,.22)'); q.addColorStop(1, 'rgba(50,40,28,0)'); c.fillStyle = q; c.globalAlpha = 0.7; c.fillRect(x, 0, lw, l); }
  if (rust) for (const [x, y] of [[0.02, 0.1], [0.98, 0.1], [0.02, 0.9], [0.98, 0.9]]) if (rng() < rust) { const r = h * (0.03 + rng() * 0.09); const q = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * 2); q.addColorStop(0, '#5f3524'); q.addColorStop(0.5, 'rgba(125,70,40,.8)'); q.addColorStop(1, 'rgba(125,70,40,0)'); c.globalAlpha = 1; c.fillStyle = q; c.fillRect(x * w - r * 2, y * h - r * 2, r * 4, r * 4); }
  c.restore();
}
function screws(c: C2, w: number, h: number, m: number, r: number, col = '#b9b6ac') { for (const [x, y] of [[m, m], [w - m, m], [m, h - m], [w - m, h - m]]) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(x + 0.6, y + 0.9, r, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }
function paper(c: C2, w: number, h: number, col: string, rng: Rng, rough = 2) { c.fillStyle = col; c.beginPath(); const n = 9; const j = () => rng() * rough; for (let i = 0; i <= n; i++) c.lineTo((i / n) * (w - 2 * rough) + rough, j()); for (let i = 1; i <= n; i++) c.lineTo(w - j(), (i / n) * h - (i === n ? j() : 0)); for (let i = 1; i <= n; i++) c.lineTo(w - rough - (i / n) * (w - 2 * rough), h - j()); for (let i = 1; i < n; i++) c.lineTo(j(), h - (i / n) * h); c.closePath(); c.fill(); }

const F = {
  sans: (p: number, w = 700) => `${w} ${p}px "PT Sans"`, narrow: (p: number, w = 700) => `${w} ${p}px "PT Sans Narrow"`, serif: (p: number, w = 700) => `${w} ${p}px "PT Serif"`,
  osw: (p: number, w = 600) => `${w} ${p}px "Oswald"`, lob: (p: number) => `400 ${p}px "Lobster"`, russo: (p: number) => `400 ${p}px "Russo One"`,
  play: (p: number, w = 700) => `${w} ${p}px "Playfair Display"`, cav: (p: number, w = 700) => `${w} ${p}px "Caveat"`, rob: (p: number, w = 700) => `${w} ${p}px "Roboto Condensed"`,
};
export const FONT_SPECS = [F.sans(20), F.sans(20, 400), F.narrow(20), F.narrow(20, 400), F.serif(20), F.serif(20, 400), F.osw(20), F.osw(20, 700), F.lob(20), F.russo(20), F.play(20), F.cav(20), F.rob(20), F.rob(20, 500)];

const BOARD: [string, string, string][] = [ // background, text, accent
  ['#B8322A', '#FBF3E2', '#F0C25A'], ['#1F6B4A', '#FBF6E6', '#D9E8C0'], ['#F2ECDD', '#2A2A2C', '#B8322A'], ['#24456F', '#F6F2E6', '#8CC1DD'], ['#E2B33B', '#2B2622', '#B8322A'],
  ['#3A3431', '#F1E6CF', '#D9A35A'], ['#7A2F45', '#F8EBDD', '#E6B7A0'], ['#2F7E8C', '#F8F6EC', '#F0D58A'], ['#EFE4C8', '#5A3A28', '#5F7F6A'], ['#D7703A', '#FFF6E6', '#5A2A18'],
];
const SOVIET = [['#B23A2E', '#6E231D'], ['#EFE4C8', '#9A8F78'], ['#2D5F96', '#1B3A5E'], ['#3E7A55', '#234A33'], ['#C98A3A', '#7C5322']];
const CARD = ['#F4EFE0', '#EFE0B4', '#F1F0EC', '#C6A06E', '#F3D9D0'];
const POSTER = [['#E8D3A2', '#B8412F', '#1F4E6E'], ['#1F4E6E', '#F0D9A0', '#D9694A'], ['#B8412F', '#F4E9D0', '#2B2420'], ['#EDE3C8', '#2E86A0', '#B8322A'], ['#33413A', '#E6CF8E', '#C98F86'], ['#D9A08B', '#3A2A38', '#F6EFDC']];

const styles: Record<SignStyle, Plan> = {
  street_plate(c, text, v, rng) {
    const [a, b] = text.split('\n'), h = b ? 132 : 100, f = F.sans(b ? 58 : 60), f2 = F.sans(27, 400);
    const w = Math.max(h * 2.6, Math.min(1000, Math.max(width(c, f, a), b ? width(c, f2, b) : 0) + 64));
    return { w, h, kind: 'sign', bleed: rgb('#1F4E8C'), draw(c, w, h) {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2A5C9E'); g.addColorStop(1, '#1A4480'); c.fillStyle = g; rr(c, 0, 0, w, h, 9); c.fill();
      c.strokeStyle = '#EFEDE3'; c.lineWidth = 4; rr(c, 7, 7, w - 14, h - 14, 6); c.stroke();
      c.fillStyle = '#F6F3E8'; fit(c, f, a, w / 2, b ? h * 0.40 : h * 0.53, w - 44); if (b) fit(c, f2, b, w / 2, h * 0.77, w - 44);
      screws(c, w, h, 15, 3.5); weather(c, w, h, rng, 0.8, 0.45); } };
  },
  house_number(c, text, v, rng) {
    const [a, b] = text.split('\n'), h = 96, f = F.sans(a.length > 4 ? 56 : 68), w = Math.max(96, width(c, f, a) + 38);
    const round = v % 5 === 4;
    return { w, h, kind: 'sign', bleed: rgb('#1F4E8C'), draw(c, w, h) {
      c.fillStyle = round ? '#F2EFE4' : '#1F4E8C'; rr(c, 0, 0, w, h, round ? 4 : 9); c.fill(); c.strokeStyle = round ? '#1F4E8C' : '#F0EEE4'; c.lineWidth = 4; rr(c, 6, 6, w - 12, h - 12, 6); c.stroke();
      c.fillStyle = round ? '#1D3F70' : '#F7F4EA'; fit(c, f, a, w / 2, b ? h * 0.42 : h * 0.54, w - 24); if (b) fit(c, F.sans(17, 400), b, w / 2, h * 0.82, w - 22);
      weather(c, w, h, rng, 0.8, 0.5); } };
  },
  shop_modern(c, text, v, rng) {
    const [a, b] = text.split('\n'), fonts = [F.sans, F.osw, F.russo, F.rob, F.play], pal = BOARD[v % BOARD.length], ff = fonts[(v >> 4) % fonts.length];
    const f = ff(b ? 46 : 52), f2 = F.sans(21, 400), icon = (v >> 7) % 3 === 0 ? 62 : 0, h = 92;
    const w = Math.max(h * 1.8, Math.min(1000, Math.max(width(c, f, a), b ? width(c, f2, b) : 0) + 56 + icon));
    return { w, h, kind: 'lit', bleed: null, draw(c, w, h) {
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, pal[0]); g.addColorStop(1, shade(pal[0], -0.12)); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = pal[2]; if ((v >> 9) % 3 === 0) c.fillRect(0, h - 8, w, 8); else if ((v >> 9) % 3 === 1) c.fillRect(0, 0, 9, h);
      if (icon) { c.beginPath(); c.arc(44, h / 2, 25, 0, 7); c.fill(); c.fillStyle = pal[0]; c.font = ff(34); c.fillText(a[0]?.toUpperCase() ?? '', 44, h / 2 + 2); }
      c.fillStyle = pal[1]; const x = (w + icon) / 2; fit(c, f, a, x, b ? h * 0.40 : h * 0.52, w - icon - 36); if (b) { c.globalAlpha = 0.9; fit(c, f2, b, x, h * 0.78, w - icon - 36); c.globalAlpha = 1; }
      c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, w - 3, h - 3); weather(c, w, h, rng, 0.35); } };
  },
  shop_soviet(c, text, v, rng) {
    const t = text.toUpperCase(), f = v % 3 === 2 ? F.russo(74) : F.osw(78, 700), sp = 9; c.font = f; let w = 24; for (const ch of t) w += c.measureText(ch).width + sp; w = Math.min(1020, w); const h = 104, pal = SOVIET[v % SOVIET.length], rails = (v >> 3) % 3 !== 0;
    return { w, h, kind: 'sign', bleed: rgb(pal[0]), draw(c, w, h) {
      if (rails) { c.fillStyle = '#6B645A'; c.fillRect(0, h * 0.26, w, 4); c.fillRect(0, h * 0.74, w, 4); }
      c.font = f; c.textAlign = 'left'; let nat = 24 - sp; for (const ch of t) nat += c.measureText(ch).width + sp; const k = Math.min(1, w / nat); c.save(); c.scale(k, 1); let x = 12;
      for (const ch of t) { const cw = c.measureText(ch).width; c.save(); c.translate(x + cw / 2, h * 0.53 + (rng() - 0.5) * 2.5); c.rotate((rng() - 0.5) * (rng() > 0.88 ? 0.09 : 0.012)); c.textAlign = 'center'; c.fillStyle = pal[1]; for (let d = 5; d > 0; d--) c.fillText(ch, d * 0.8, d * 0.8); c.fillStyle = pal[0]; c.fillText(ch, 0, 0); c.restore(); x += cw + sp; }
      c.restore(); weather(c, w, h, rng, 1); } };
  },
  shop_script(c, text, v, rng) {
    const f = F.lob(82), w = Math.min(1000, width(c, f, text) + 56), h = 124, pal = [['#B8322A', '#F3E6CB'], ['#F3EAD3', '#6A3A2C'], ['#2A6C86', '#EFE4C8'], ['#D9A23F', '#5A3420']][v % 4];
    return { w, h, kind: 'sign', bleed: rgb(pal[0]), draw(c, w, h) {
      c.font = f; c.lineWidth = 9; c.strokeStyle = pal[1]; c.strokeText(text, w / 2, h * 0.45, w - 36); c.beginPath(); c.moveTo(w * 0.14, h * 0.86); c.bezierCurveTo(w * 0.4, h * 0.74, w * 0.62, h * 0.97, w * 0.88, h * 0.80); c.lineWidth = 11; c.stroke(); c.strokeStyle = pal[0]; c.lineWidth = 5; c.stroke();
      c.fillStyle = shade(pal[0], -0.35); c.fillText(text, w / 2 + 2, h * 0.45 + 3, w - 36); c.fillStyle = pal[0]; c.fillText(text, w / 2, h * 0.45, w - 36); weather(c, w, h, rng, 0.7); } };
  },
  shop_painted(c, text, v, rng) {
    const [a, b] = text.split('\n'), pal = [['#EFE7D2', '#26467A', '#B8322A'], ['#3F6E8E', '#F4ECD6', '#F0CE78'], ['#E9D28A', '#7A2B22', '#2F5A44'], ['#5F7F6A', '#F6EEDA', '#F0CE78']][v % 4], f = (v >> 3) % 2 ? F.lob(58) : F.serif(52), f2 = F.cav(38), h = b ? 128 : 96;
    const w = Math.max(170, Math.min(1000, Math.max(width(c, f, a), b ? width(c, f2, b) : 0) + 54));
    return { w, h, kind: 'sign', bleed: null, draw(c, w, h) { c.fillStyle = pal[0]; c.fillRect(0, 0, w, h); c.strokeStyle = pal[2]; c.lineWidth = 5; c.strokeRect(8, 8, w - 16, h - 16); c.save(); c.translate(w / 2, b ? h * 0.38 : h * 0.52); c.rotate((rng() - 0.5) * 0.02); c.fillStyle = pal[1]; fit(c, f, a, 0, 0, w - 36); c.restore(); if (b) { c.fillStyle = pal[2]; fit(c, f2, b, w / 2, h * 0.76, w - 36); } weather(c, w, h, rng, 1.6, 0.6); } };
  },
  route_card(c, text, v, rng) {
    const [n, d] = text.split('\n'), fn = F.sans(72), fd = F.narrow(38), nw = Math.max(74, width(c, fn, n) + 26), lines = d ? wrap(d, 20) : [], h = 92, w = Math.min(1000, nw + (d ? Math.max(...lines.map((l) => width(c, fd, l))) + 34 : 0));
    return { w, h, kind: 'lit', bleed: null, draw(c, w, h) { c.fillStyle = '#F5F1E4'; c.fillRect(0, 0, w, h); if (d) { c.fillStyle = ['#B8322A', '#1F4E8C', '#2A2A2C'][v % 3]; c.fillRect(0, 0, nw, h); c.fillStyle = '#F8F4E8'; } else c.fillStyle = '#A92A22'; fit(c, fn, n, nw / 2, h * 0.54, nw - 12); c.fillStyle = '#26262A'; lines.slice(0, 2).forEach((l, i) => fit(c, fd, l, nw + (w - nw) / 2, h * (lines.length > 1 ? 0.3 + i * 0.43 : 0.53), w - nw - 18)); weather(c, w, h, rng, 0.4); } };
  },
  stop_name(c, text, v, rng) {
    const [a, b] = text.split('\n'), f = F.sans(44), h = b ? 124 : 92, f2 = F.narrow(28, 400), w = Math.max(230, Math.min(1000, Math.max(width(c, f, a) + 112, b ? width(c, f2, b) + 112 : 0)));
    return { w, h, kind: 'sign', bleed: null, draw(c, w, h) { c.fillStyle = '#F3F0E6'; c.fillRect(0, 0, w, h); c.fillStyle = '#23548F'; c.fillRect(0, 0, 78, h); c.fillStyle = '#F6F3E8'; // little tram front
      rr(c, 22, h / 2 - 25, 34, 44, 7); c.fill(); c.fillStyle = '#23548F'; rr(c, 27, h / 2 - 17, 24, 17, 3); c.fill(); c.beginPath(); c.arc(30, h / 2 + 10, 3, 0, 7); c.arc(48, h / 2 + 10, 3, 0, 7); c.fill(); c.strokeStyle = '#F6F3E8'; c.lineWidth = 3; c.beginPath(); c.moveTo(30, h / 2 - 33); c.lineTo(48, h / 2 - 33); c.moveTo(39, h / 2 - 33); c.lineTo(39, h / 2 - 25); c.stroke();
      c.fillStyle = '#24262B'; fit(c, f, a, 78 + (w - 78) / 2, b ? h * 0.36 : h * 0.53, w - 102); if (b) { c.fillStyle = '#5B5E66'; fit(c, f2, b, 78 + (w - 78) / 2, h * 0.74, w - 102); } weather(c, w, h, rng, 0.9, 0.3); } };
  },
  chalk_price(c, text, v, rng) {
    const board = v % 4 === 3, ls = text.includes('\n') ? text.split('\n') : text.replace(/\s(?=\d)/, '\n').split('\n'), f = F.cav(54), fp = F.cav(66), w = Math.max(130, Math.min(700, Math.max(...ls.map((l, i) => width(c, i ? fp : f, l))) + 40)), h = 24 + ls.length * 58, base = board ? '#2E3432' : CARD[v % CARD.length];
    return { w, h, kind: 'sign', bleed: rgb(base), draw(c, w, h) { paper(c, w, h, base, rng, 3); if (board) { c.strokeStyle = '#8A6A44'; c.lineWidth = 7; c.strokeRect(3, 3, w - 6, h - 6); } const ink = board ? ['#F2EEE0', '#F2DC8A'] : [['#23324F', '#B02A22'], ['#26262A', '#26262A'], ['#1F4B34', '#B02A22']][(v >> 2) % 3];
      ls.forEach((l, i) => { c.save(); c.translate(w / 2, 12 + 58 * (i + 0.52)); c.rotate((rng() - 0.5) * 0.05); c.fillStyle = ink[i ? 1 : 0]; fit(c, i ? fp : f, l, 0, 0, w - 26); if (i && !board) { c.strokeStyle = ink[1]; c.globalAlpha = 0.75; c.lineWidth = 3; const q = Math.min(w - 30, c.measureText(l).width) / 2; c.beginPath(); c.moveTo(-q, 27); c.quadraticCurveTo(0, 22, q, 28); c.stroke(); } c.restore(); }); weather(c, w, h, rng, 0.5); } };
  },
  cardboard_sign(c, text, v, rng) {
    const ls = wrap(text, 18), f = F.cav(60), w = Math.max(150, Math.min(900, Math.max(...ls.map((l) => width(c, f, l))) + 50)), h = 30 + ls.length * 56;
    return { w, h, kind: 'sign', bleed: rgb('#B99263'), draw(c, w, h) { paper(c, w, h, '#BD976A', rng, 5); c.globalAlpha = 0.10; c.fillStyle = '#5A3A1C'; for (let x = 0; x < w; x += 7) c.fillRect(x, 0, 2, h); c.globalAlpha = 1; ls.forEach((l, i) => { c.save(); c.translate(w / 2, 15 + 56 * (i + 0.5)); c.rotate((rng() - 0.5) * 0.04); c.fillStyle = c.strokeStyle = v % 3 ? '#1F1D1B' : '#8E241C'; fit(c, f, l, 0, 0, w - 34); c.lineWidth = 1.6; c.strokeText(l, 0, 0, w - 34); c.restore(); }); weather(c, w, h, rng, 0.8); } };
  },
  plaque(c, text, v, rng) {
    const ls = wrap(text, 30), big = F.serif(34), sm = F.serif(27, 400), w = Math.max(280, Math.min(760, Math.max(...ls.map((l, i) => width(c, i ? sm : big, l))) + 84)), h = Math.max(120, 66 + ls.length * 39), st = v % 3;
    return { w, h, kind: 'sign', bleed: null, draw(c, w, h) { const bg = ['#3B3836', '#6B5434', '#D9D4C8'][st], ink = ['#D9BE7C', '#F0DFAE', '#3A3632'][st]; const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, shade(bg, 0.10)); g.addColorStop(0.5, bg); g.addColorStop(1, shade(bg, -0.10)); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,240,220,.07)'; for (let i = 0; i < 160; i++) c.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 2); c.strokeStyle = ink; c.globalAlpha = 0.75; c.lineWidth = 2; c.strokeRect(13, 13, w - 26, h - 26); c.globalAlpha = 1; screws(c, w, h, 22, 5, ink);
      ls.forEach((l, i) => { const y = 33 + 39 * (i + 0.52); c.fillStyle = st === 2 ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.55)'; fit(c, i ? sm : big, l, w / 2 + 1, y + 1.6, w - 60); c.fillStyle = ink; fit(c, i ? sm : big, l, w / 2, y, w - 60); }); weather(c, w, h, rng, 0.5); } };
  },
  licence_plate(c, text) {
    return { w: 260, h: 56, kind: 'sign', bleed: rgb('#F4F3EC'), draw(c, w, h) { c.fillStyle = '#F6F5EE'; rr(c, 0, 0, w, h, 5); c.fill(); c.strokeStyle = '#1E1E20'; c.lineWidth = 2.5; rr(c, 2, 2, w - 4, h - 4, 4); c.stroke(); c.fillStyle = '#22539B'; c.fillRect(4, 4, 24, h - 8); c.fillStyle = '#4C8FD6'; c.fillRect(8, 11, 16, 6); c.fillStyle = '#F2CF3E'; c.fillRect(8, 17, 16, 6); c.fillStyle = '#fff'; c.font = F.sans(14); c.fillText('UA', 16, h * 0.70); c.fillStyle = '#1B1B1D'; fit(c, F.rob(43, 500), text, 29 + (w - 33) / 2, h * 0.55, w - 44); } };
  },
  neon(c, text, v) {
    const f = v % 2 ? F.lob(76) : F.russo(60), col = ['#FF5A4A', '#4FD0E8', '#FFB347', '#7FE08A', '#FF7FB0'][v % 5], w = Math.min(1000, width(c, f, text) + 80), h = 124;
    return { w, h, kind: 'lit', bleed: null, draw(c, w, h) { c.fillStyle = '#1C1B22'; c.fillRect(0, 0, w, h); c.font = f; c.shadowColor = col; c.strokeStyle = col; c.lineWidth = 6; for (const b of [34, 16, 6]) { c.shadowBlur = b; c.strokeText(text, w / 2, h * 0.52, w - 50); } c.shadowBlur = 0; c.lineWidth = 2.4; c.strokeStyle = '#FFF3E4'; c.strokeText(text, w / 2, h * 0.52, w - 50); c.shadowColor = col; c.shadowBlur = 12; c.strokeStyle = col; c.lineWidth = 3; rr(c, 10, 10, w - 20, h - 20, 16); c.stroke(); c.shadowBlur = 0; } };
  },
  poster(c, text, v, rng) {
    const w = 256, h = 362, [bg, ink, ac] = POSTER[v % POSTER.length], ls = wrap(text, 13), art = (v >> 3) % 4;
    return { w, h, kind: 'sign', bleed: null, draw(c, w, h) { c.fillStyle = bg; c.fillRect(0, 0, w, h); const hy = h * 0.42; c.fillStyle = ac;
      if (art === 0) { c.beginPath(); c.arc(w * 0.62, hy * 0.62, 58, 0, 7); c.fill(); c.strokeStyle = ink; c.lineWidth = 5; for (let i = 0; i < 4; i++) { c.beginPath(); for (let x = 0; x <= w; x += 8) c.lineTo(x, hy * 0.86 + i * 12 + Math.sin(x * 0.07 + i) * 4); c.stroke(); } }
      else if (art === 1) { c.beginPath(); c.moveTo(w * 0.42, hy); c.lineTo(w * 0.46, 46); c.lineTo(w * 0.56, 46); c.lineTo(w * 0.60, hy); c.fill(); c.fillRect(w * 0.44, 28, w * 0.14, 20); c.globalAlpha = 0.35; c.fillStyle = ink; c.beginPath(); c.moveTo(w * 0.51, 38); c.lineTo(w, 0); c.lineTo(w, 84); c.fill(); c.globalAlpha = 1; }
      else if (art === 2) { c.save(); c.translate(w / 2, hy * 0.55); c.rotate(-0.4); c.beginPath(); c.ellipse(-18, 26, 34, 28, 0, 0, 7); c.ellipse(-14, -14, 25, 21, 0, 0, 7); c.fill(); c.fillRect(-18, -96, 9, 84); c.fillStyle = bg; c.beginPath(); c.arc(-14, 4, 10, 0, 7); c.fill(); c.restore(); }
      else { for (let i = 0; i < 7; i++) { c.globalAlpha = 0.35 + rng() * 0.6; c.fillStyle = i % 2 ? ac : ink; c.beginPath(); c.arc(rng() * w, rng() * hy, 14 + rng() * 42, 0, 7); c.fill(); } c.globalAlpha = 1; }
      c.fillStyle = ink; const n = Math.min(ls.length, 6), lh = Math.min(48, (h * 0.50) / n); ls.slice(0, 6).forEach((l, i) => { let p = i ? lh * 0.62 : lh * 0.98; const ff = i ? F.sans : F.osw; while (p > 12 && width(c, ff(p), l) > w - 34) p--; c.font = ff(p); c.fillText(l, w / 2, h * 0.49 + lh * (i + 0.5)); }); c.strokeStyle = ink; c.lineWidth = 3; c.strokeRect(9, 9, w - 18, h - 18); weather(c, w, h, rng, 1.2); } };
  },
  label(c, text) { const f = F.narrow(40, 400), w = Math.min(1000, width(c, f, text) + 28), h = 56; return { w, h, kind: 'sign', bleed: null, draw(c, w, h) { c.fillStyle = '#26282C'; c.fillRect(0, 0, w, h); c.fillStyle = '#F2EDE0'; fit(c, f, text, w / 2, h * 0.53, w - 16); } }; },
};
export function shade(hex: string, k: number): string { const [r, g, b] = rgb(hex).map((x) => Math.round(Math.min(255, Math.max(0, k > 0 ? x + (255 - x) * k : x * (1 + k))))); return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`; }
export function planSign(c: C2, text: string, style: SignStyle, variant?: number): SignPlan {
  const h = hashStr(style + '|' + text); return (styles[style] ?? styles.label)(c, text, variant ?? h % 65536, mulberry32(h));
}
export { F as FONT };
