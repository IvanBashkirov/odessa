// The painted ceiling of the loggia: twelve coffers with the signs of the zodiac, brushed on one canvas.
import * as THREE from 'three';
import { rng } from './rng';

type P = (g: CanvasRenderingContext2D) => void;
const line = (g: CanvasRenderingContext2D, ...p: number[]) => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
const arc = (g: CanvasRenderingContext2D, x: number, y: number, r: number, a = 0, b = Math.PI * 2, cc = false) => { g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.arc(x, y, r, a, b, cc); };
const PI = Math.PI;
/** glyphs in a box of ±1 */
const SIGNS: P[] = [
  (g) => { arc(g, -0.4, -0.35, 0.4, PI * 0.8, PI * 2); g.quadraticCurveTo(0, 0.2, 0, 0.9); arc(g, 0.4, -0.35, 0.4, PI * 0.2, PI, true); g.quadraticCurveTo(0, 0.2, 0, 0.9); },
  (g) => { arc(g, 0, 0.35, 0.5); arc(g, 0, -0.62, 0.5, 0.1 * PI, 0.9 * PI); },
  (g) => { arc(g, 0, -1.5, 0.95, 0.28 * PI, 0.72 * PI); arc(g, 0, 1.5, 0.95, 1.28 * PI, 1.72 * PI); line(g, -0.27, -0.58, -0.27, 0.58); line(g, 0.27, -0.58, 0.27, 0.58); },
  (g) => { arc(g, -0.45, -0.25, 0.22); arc(g, 0.45, 0.25, 0.22); arc(g, 0, 0.1, 0.75, 1.17 * PI, 1.85 * PI); arc(g, 0, -0.1, 0.75, 0.17 * PI, 0.85 * PI); },
  (g) => { arc(g, -0.45, 0.25, 0.25); g.moveTo(-0.25, 0.1); g.bezierCurveTo(-0.8, -0.9, 0.7, -1.1, 0.4, -0.1); g.bezierCurveTo(0.2, 0.5, 0.25, 0.9, 0.75, 0.65); },
  (g) => { line(g, -0.8, -0.6, -0.65, -0.4, -0.65, 0.5); arc(g, -0.4, -0.4, 0.25, PI, 0); g.lineTo(-0.15, 0.5); arc(g, 0.1, -0.4, 0.25, PI, 0); g.lineTo(0.35, 0.5); g.quadraticCurveTo(0.4, 0.8, 0.75, 0.9); arc(g, 0.5, 0, 0.28, 1.2 * PI, 0.6 * PI); },
  (g) => { line(g, -0.8, 0.6, 0.8, 0.6); line(g, -0.8, 0.25, -0.25, 0.25); line(g, 0.25, 0.25, 0.8, 0.25); arc(g, 0, -0.1, 0.43, 0.7 * PI, 0.3 * PI); },
  (g) => { line(g, -0.8, -0.6, -0.65, -0.4, -0.65, 0.5); arc(g, -0.4, -0.4, 0.25, PI, 0); g.lineTo(-0.15, 0.5); arc(g, 0.1, -0.4, 0.25, PI, 0); g.lineTo(0.35, 0.45); g.quadraticCurveTo(0.4, 0.75, 0.8, 0.6); line(g, 0.62, 0.42, 0.85, 0.58, 0.66, 0.8); },
  (g) => { line(g, -0.65, 0.7, 0.7, -0.7); line(g, 0.1, -0.7, 0.7, -0.7, 0.7, -0.1); line(g, -0.45, -0.05, 0.1, 0.5); },
  (g) => { line(g, -0.75, -0.6, -0.45, 0.4, -0.1, -0.5); g.quadraticCurveTo(0.15, 0, 0.1, 0.45); arc(g, 0.4, 0.3, 0.3); g.moveTo(0.1, 0.45); g.quadraticCurveTo(0.05, 0.85, -0.3, 0.85); },
  (g) => { for (const y of [-0.25, 0.3]) line(g, -0.8, y + 0.15, -0.45, y - 0.15, -0.2, y + 0.15, 0.15, y - 0.15, 0.4, y + 0.15, 0.8, y - 0.15); },
  (g) => { arc(g, -1.1, 0, 0.8, -0.32 * PI, 0.32 * PI); arc(g, 1.1, 0, 0.8, 0.68 * PI, 1.32 * PI); line(g, -0.6, 0, 0.6, 0); },
];
/** 6 × 2 coffers */
export function zodiac(): THREE.CanvasTexture {
  const S = 256, cv = document.createElement('canvas'); cv.width = S * 6; cv.height = S * 2; const g = cv.getContext('2d')!, r = rng();
  for (let k = 0; k < 12; k++) {
    g.save(); g.translate((k % 6) * S, Math.floor(k / 6) * S);
    g.fillStyle = '#b98a4e'; g.fillRect(0, 0, S, S); g.fillStyle = '#7d2f26'; g.fillRect(10, 10, S - 20, S - 20); g.fillStyle = '#d9b56c'; g.fillRect(17, 17, S - 34, S - 34);
    const sky = g.createRadialGradient(S / 2, S / 2, 20, S / 2, S / 2, S * 0.66); sky.addColorStop(0, '#3f6f9d'); sky.addColorStop(1, '#1f3f68'); g.fillStyle = sky; g.fillRect(24, 24, S - 48, S - 48);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,240,205,${0.03 + r() * 0.05})`; g.beginPath(); g.ellipse(30 + r() * (S - 60), 30 + r() * (S - 60), 6 + r() * 22, 2 + r() * 5, r() * 3, 0, 7); g.fill(); }
    g.fillStyle = '#ecd08a'; for (let i = 0; i < 46; i++) { const x = 32 + r() * (S - 64), y = 32 + r() * (S - 64), q = 1 + r() * 2.6; g.beginPath(); for (let j = 0; j < 8; j++) { const a = (j / 8) * PI * 2, R = j % 2 ? q * 0.45 : q * 1.5; g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); } g.fill(); }
    // corner palmettes
    for (const [x, y, a] of [[24, 24, 0], [S - 24, 24, PI / 2], [S - 24, S - 24, PI], [24, S - 24, -PI / 2]]) { g.save(); g.translate(x, y); g.rotate(a); for (let j = 0; j < 5; j++) { g.save(); g.rotate((j / 4) * PI / 2); g.fillStyle = j % 2 ? '#a4482f' : '#d7a24d'; g.beginPath(); g.ellipse(22, 0, 17, 5, 0, 0, 7); g.fill(); g.restore(); } g.restore(); }
    g.strokeStyle = '#d7a24d'; g.lineWidth = 5; g.beginPath(); g.arc(S / 2, S / 2, 74, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(S / 2, S / 2, 66, 0, 7); g.stroke(); g.fillStyle = 'rgba(24,46,82,0.55)'; g.fill();
    g.translate(S / 2, S / 2); g.scale(44, 44); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 0.2; g.strokeStyle = '#8a5a22'; g.save(); g.translate(0.05, 0.06); g.beginPath(); SIGNS[k](g); g.stroke(); g.restore(); g.lineWidth = 0.17; g.strokeStyle = '#f3dc9c'; g.beginPath(); SIGNS[k](g); g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
