// Tiny software renderer for fast looks at sculpts: writes a PNG contact sheet.
import { PNG } from 'pngjs';
import fs from 'node:fs';
import type { Raw } from './sdf';
export interface View { yaw: number; pitch?: number; cx: number; cy: number; cz: number; span: number; only?: number }
export function render(meshes: (Raw & { col?: (i: number) => [number, number, number] })[], views: View[], W: number, H: number, file: string) {
  const png = new PNG({ width: W * views.length, height: H });
  views.forEach((v, vi) => {
    const zb = new Float32Array(W * H).fill(-1e9), im = new Float32Array(W * H * 3).fill(0.55);
    const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch ?? 0), sp = Math.sin(v.pitch ?? 0), k = H / v.span;
    const tr = (x: number, y: number, z: number) => { const a = x * cy - z * sy, b = x * sy + z * cy; return [a, y * cp - b * sp, y * sp + b * cp]; };
    const L = [-0.45, 0.6, 0.66];
    for (const m of v.only === undefined ? meshes : [meshes[v.only]]) {
      const n = m.pos.length / 3, P = new Float32Array(n * 3), S = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const p = tr(m.pos[i * 3] - v.cx, m.pos[i * 3 + 1] - v.cy, m.pos[i * 3 + 2] - v.cz), q = tr(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]);
        P[i * 3] = W / 2 + p[0] * k; P[i * 3 + 1] = H / 2 - p[1] * k; P[i * 3 + 2] = p[2];
        S[i] = 0.25 + 0.75 * Math.max(0, q[0] * L[0] + q[1] * L[1] + q[2] * L[2]) + 0.12 * q[1];
      }
      for (let t = 0; t < m.idx.length; t += 3) {
        const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2];
        const ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], cx = P[c * 3], cY = P[c * 3 + 1];
        const ar = (bx - ax) * (cY - ay) - (by - ay) * (cx - ax); if (ar === 0 || (ar > 0 && v.only === undefined)) continue; const dark = ar > 0 ? 0.35 : 1;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cY))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cY)));
        const col = m.col ? m.col(a) : [0.85, 0.72, 0.62];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5;
          const u = ((bx - px) * (cY - py) - (by - py) * (cx - px)) / ar, w = ((cx - px) * (ay - py) - (cY - py) * (ax - px)) / ar, r = 1 - u - w;
          if (u < 0 || w < 0 || r < 0) continue;
          const z = u * P[a * 3 + 2] + w * P[b * 3 + 2] + r * P[c * 3 + 2], q = x + y * W;
          if (z <= zb[q]) continue; zb[q] = z;
          const s = (u * S[a] + w * S[b] + r * S[c]) * dark;
          im[q * 3] = col[0] * s; im[q * 3 + 1] = col[1] * s; im[q * 3 + 2] = col[2] * s;
        }
      }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = (x + y * W) * 3, o = (x + vi * W + y * png.width) * 4; for (let c = 0; c < 3; c++) png.data[o + c] = 255 * Math.pow(Math.min(1, im[q + c]), 1 / 1.6); png.data[o + 3] = 255; }
  });
  fs.writeFileSync(file, PNG.sync.write(png));
}
