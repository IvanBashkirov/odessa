// The painters' row: 24 small invented pictures (seascapes, courts, boats, cats) brushed on to one canvas atlas.
import * as THREE from 'three';
import { rngFor, type Rng } from '@/shared/rng';
export const COLS = 6, ROWS = 4; const W = 256, H = 192;
type C = CanvasRenderingContext2D;
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t), css = (c: number[], a = 1) => `rgba(${c.map((v) => Math.max(0, Math.min(255, v | 0))).join(',')},${a})`;
/** fill an area with short visible strokes */
function daub(g: C, r: Rng, x0: number, y0: number, x1: number, y1: number, n: number, col: (t: number, u: number) => number[], len: number, wid: number, ang = 0) {
  for (let i = 0; i < n; i++) { const u = r(), t = r(), x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * t, a = ang + (r() - 0.5) * 0.6, l = len * (0.5 + r()), j = (r() - 0.5) * 34; g.strokeStyle = css(col(t, u).map((v) => v + j), 0.85); g.lineWidth = wid * (0.6 + r() * 0.8); g.beginPath(); g.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
}
const SKY = [[[95, 143, 196], [246, 215, 168]], [[120, 160, 200], [232, 225, 205]], [[70, 60, 110], [240, 140, 95]], [[60, 125, 190], [190, 220, 240]], [[45, 55, 95], [120, 120, 160]]], SEA = [[46, 134, 160], [31, 94, 122], [95, 175, 180], [70, 90, 130]];
function sea(g: C, r: Rng, hz: number, k: number) {
  const s = SKY[k % 5], w = SEA[k % 4]; daub(g, r, 0, 0, W, hz, 260, (t) => mix(s[0], s[1], t), 22, 10); daub(g, r, 0, hz, W, H, 330, (t, u) => mix(mix(w, s[1], 0.3), w, t * 1.2 - 0.1 + (Math.abs(u - 0.6) < 0.08 ? -0.5 : 0)), 16, 6);
}
const sail = (g: C, x: number, y: number, s: number, c: string) => { g.fillStyle = '#4a3428'; g.beginPath(); g.ellipse(x, y, s * 0.55, s * 0.13, 0, 0, Math.PI); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(x + 1, y - 2); g.lineTo(x + 1, y - s * 1.3); g.lineTo(x + s * 0.55, y - 3); g.fill(); g.fillStyle = 'rgba(255,250,235,.8)'; g.beginPath(); g.moveTo(x - 2, y - 3); g.lineTo(x - 2, y - s); g.lineTo(x - s * 0.4, y - 3); g.fill(); };
function house(g: C, r: Rng, x: number, y: number, w: number, h: number, c: number[]) {
  daub(g, r, x + 4, y - h, x + w - 4, y, (w * h) / 60, () => c, 7, 5, Math.PI / 2); g.fillStyle = css([150, 70, 55]); g.fillRect(x - 2, y - h - 7, w + 4, 8);
  for (let i = 0; i < Math.floor(w / 17); i++) for (let j = 0; j < Math.floor(h / 27); j++) { g.fillStyle = r() < 0.25 ? '#f0c86a' : '#46566a'; g.fillRect(x + 7 + i * 17, y - h + 8 + j * 27, 7, 13); }
}
const tree = (g: C, r: Rng, x: number, y: number, s: number) => { g.strokeStyle = '#6b5a48'; g.lineWidth = s * 0.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 0.05, y - s); g.stroke(); daub(g, r, x - s * 0.5, y - s * 1.6, x + s * 0.5, y - s * 0.7, 70, (t) => mix([150, 175, 85], [70, 100, 55], t), 6, 6, 0.6); };
function picture(g: C, k: number) {
  const r = rngFor('gorsad-picture', k), P = [[217, 178, 106], [217, 160, 139], [185, 201, 163], [169, 187, 201], [239, 228, 200]];
  switch (k % 8) {
    case 0: sea(g, r, 80, k); for (let i = 0; i < 3; i++) sail(g, 45 + i * 70 + r() * 20, 100 + i * 22, 24 + i * 11, i % 2 ? '#c8503c' : '#f6efe0'); break;
    case 1: sea(g, r, 105, k); daub(g, r, 0, 142, 120, H, 60, () => [120, 105, 90], 12, 8); g.fillStyle = '#f5f1e6'; g.beginPath(); g.moveTo(62, 145); g.lineTo(68, 45); g.lineTo(84, 45); g.lineTo(90, 145); g.fill(); g.fillStyle = '#b8322a'; g.fillRect(66, 30, 20, 16); g.beginPath(); g.moveTo(63, 30); g.lineTo(76, 18); g.lineTo(89, 30); g.fill(); break;
    case 2: daub(g, r, 0, 0, W, 80, 120, (t) => mix(SKY[1][0], SKY[1][1], t), 20, 9); house(g, r, 0, 150, 88, 112, P[k % 5]); house(g, r, 172, 150, 84, 98, P[(k + 1) % 5]); house(g, r, 88, 140, 84, 66, P[(k + 2) % 5]); daub(g, r, 0, 150, W, H, 100, () => [140, 128, 112], 10, 6); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(86, 75); g.quadraticCurveTo(130, 95, 174, 72); g.stroke(); for (let i = 0; i < 6; i++) { g.fillStyle = ['#fff', '#d9534a', '#7fa6c2', '#fff', '#e2b93b', '#fff'][i]; g.fillRect(93 + i * 13, 83 + Math.sin((i / 5) * 3.1) * 5, 9, 14); } break;
    case 3: daub(g, r, 0, 0, W, 90, 150, (t) => mix(SKY[2][0], SKY[2][1], t), 20, 9); for (let i = 0; i < 4; i++) house(g, r, i * 66 - 4, 172, 62, 74 + r() * 34, P[(i + k) % 5]); daub(g, r, 0, 168, W, H, 60, () => [80, 76, 86], 14, 6); tree(g, r, 66, 180, 60); tree(g, r, 196, 182, 66); break;
    case 4: daub(g, r, 0, 0, W, H, 200, () => [96, 118, 130], 18, 12); for (let i = 0; i < 9; i++) { const x = 60 + r() * 136, y = 40 + r() * 65; for (let p = 0; p < 11; p++) { const a = p * 0.57; g.strokeStyle = r() < 0.5 ? '#f2b21b' : '#e89a20'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 17, y + Math.sin(a) * 15); g.stroke(); } g.fillStyle = '#4c3020'; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill(); } g.fillStyle = '#9c4b34'; g.beginPath(); g.moveTo(98, 120); g.lineTo(158, 120); g.lineTo(150, 178); g.lineTo(106, 178); g.fill(); break;
    case 5: sea(g, r, 58, k); daub(g, r, 0, 120, W, H, 180, (t) => mix([201, 162, 107], [90, 110, 60], t), 12, 8, 0.4); for (let i = 0; i < 3; i++) tree(g, r, 30 + i * 32, 158, 44); g.fillStyle = '#ede3c8'; g.fillRect(168, 92, 40, 30); g.fillStyle = '#a7604b'; g.beginPath(); g.moveTo(162, 92); g.lineTo(188, 72); g.lineTo(214, 92); g.fill(); break;
    case 6: daub(g, r, 0, 0, W, 118, 190, (t) => mix([30, 38, 80], [110, 90, 130], t), 20, 9); g.fillStyle = '#f4e8b8'; g.beginPath(); g.arc(196, 42, 17, 0, 7); g.fill(); daub(g, r, 0, 120, W, H, 90, () => [142, 75, 58], 16, 7, 0.1); for (const [x, s, c] of [[90, 1, '#1d1f21'], [132, 0.85, '#c98a4a']] as [number, number, string][]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, 112, 14 * s, 23 * s, 0, 0, 7); g.fill(); g.beginPath(); g.arc(x, 82, 11 * s, 0, 7); g.fill(); for (const q of [-1, 1]) { g.beginPath(); g.moveTo(x + q * 10 * s, 80); g.lineTo(x + q * 9 * s, 64); g.lineTo(x + q * 1, 74); g.fill(); } g.strokeStyle = c; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 130); g.quadraticCurveTo(x + 30, 150, x + 26, 118); g.stroke(); } break;
    default: daub(g, r, 0, 0, W, 70, 110, (t) => mix(SKY[0][0], SKY[0][1], t), 20, 9); daub(g, r, 0, 70, W, H, 240, (t, u) => (Math.abs(u - 0.5) < 0.12 + t * 0.3 ? mix([190, 170, 140], [120, 105, 95], r()) : mix([140, 165, 80], [60, 85, 50], r())), 9, 7); for (let i = 0; i < 4; i++) { tree(g, r, 22 + i * 19, 165 - i * 24, 72 - i * 13); tree(g, r, 234 - i * 19, 165 - i * 24, 72 - i * 13); } g.strokeStyle = '#22302b'; g.lineWidth = 3; g.beginPath(); g.moveTo(152, 168); g.lineTo(152, 96); g.stroke(); g.fillStyle = '#fff0c0'; g.beginPath(); g.arc(152, 92, 6, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(40,30,30,.7)'; g.font = 'italic 11px serif'; g.fillText(['Л.К.', 'Одеса', 'Мар.', 'В.Ш.'][k % 4], 218, 184);
}
export function paintingAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = COLS * W; c.height = ROWS * H; const g = c.getContext('2d')!; g.lineCap = 'round';
  for (let k = 0; k < COLS * ROWS; k++) { g.save(); g.beginPath(); g.rect((k % COLS) * W, Math.floor(k / COLS) * H, W, H); g.clip(); g.translate((k % COLS) * W, Math.floor(k / COLS) * H); g.fillStyle = '#cdbb93'; g.fillRect(0, 0, W, H); picture(g, k); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const uvOf = (k: number) => ({ u0: (k % COLS) / COLS + 0.002, u1: ((k % COLS) + 1) / COLS - 0.002, v0: 1 - (Math.floor(k / COLS) + 1) / ROWS + 0.003, v1: 1 - Math.floor(k / COLS) / ROWS - 0.003 });
