// Stage 1 (slow, cached): DEM → bare-earth. The source (SRTM, ~30 m) is a surface model with radar speckle; buildings and
// trees add bumps. We predict the bump from OSM footprints/woods, remove it, then smooth edge-preservingly.
import { Dem } from './dem.ts';
import { G, CELL, xOf, zOf, fillRings, blur, clamp, erode, smooth01 } from './grid.ts';
import { loadOsm, toPolygons } from '../../lib/osm.ts';

/** Guided filter (self-guided): flat areas → mean over `sigma`, strong relief (variance ≫ eps) kept. */
export function guided(p: Float32Array, sigma: number, eps: number, w?: Float32Array): Float32Array {
  const n = p.length, mean = blur(p, sigma, w), sq = new Float32Array(n);
  for (let i = 0; i < n; i++) sq[i] = p[i] * p[i];
  const m2 = blur(sq, sigma, w), a = sq, b = m2;
  for (let i = 0; i < n; i++) { const v = Math.max(0, m2[i] - mean[i] * mean[i]); a[i] = v / (v + eps); b[i] = mean[i] * (1 - a[i]); }
  const A = blur(a, sigma, w), B = blur(b, sigma, w);
  for (let i = 0; i < n; i++) A[i] = A[i] * p[i] + B[i];
  return A;
}

export async function cleanDem(land: Uint8Array, inland: Uint8Array, landWater: { ids: Int32Array; levels: number[] }): Promise<Float32Array> {
  const dem = await Dem.load(13, G.minX, G.minZ, G.maxX, G.maxZ);
  const h = new Float32Array(G.n);
  for (let r = 0, i = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++, i++) h[i] = dem.at(xOf(c), zOf(r));

  // predicted surface bump
  const bump = new Float32Array(G.n), wood = new Float32Array(G.n);
  for (const e of loadOsm('buildings')) {
    const t = e.tags ?? {}; if (!t.building) continue;
    const lv = parseFloat(t['building:levels']) || (/apartments|dormitory/.test(t.building) ? 5 : /house|detached|garage|shed|hut/.test(t.building) ? 1.2 : 2);
    if (lv > 16) continue; // built after the 2000 radar survey
    for (const p of toPolygons(e)) fillRings([p.outer, ...p.holes], (i) => { bump[i] = Math.max(bump[i], lv * 3.2 + 1); });
  }
  for (const e of loadOsm('areas')) {
    const t = e.tags ?? {};
    if (t.natural === 'wood' || t.landuse === 'forest') for (const p of toPolygons(e)) fillRings([p.outer, ...p.holes], (i) => { wood[i] = 1; });
  }
  const psf = 32, B = blur(bump, psf), W = blur(wood, psf);
  // regression of high-passed relief on the predicted bumps, flat land only
  const hs = blur(h, psf / 2), lo = blur(hs, 220), Bl = blur(B, 220), Wl = blur(W, 220);
  let s = [0, 0, 0, 0, 0];
  for (let i = 0; i < G.n; i += 3) {
    if (!land[i] || inland[i]) continue;
    const y = hs[i] - lo[i]; if (Math.abs(y) > 6) continue;
    const a = B[i] - Bl[i], b = W[i] - Wl[i];
    s[0] += a * a; s[1] += a * b; s[2] += b * b; s[3] += a * y; s[4] += b * y;
  }
  const det = s[0] * s[2] - s[1] * s[1];
  const kb = clamp((s[3] * s[2] - s[4] * s[1]) / det, 0, 1), kw = clamp((s[4] * s[0] - s[3] * s[1]) / det, 0, 10);
  console.log(`[clean] regression: building gain ${kb.toFixed(3)}, woods ${kw.toFixed(2)} m`);
  const w = new Float32Array(G.n);
  for (let i = 0; i < G.n; i++) { h[i] -= kb * B[i] + kw * W[i]; w[i] = land[i] && !inland[i] ? 1 : 0.0001; if (landWater.ids[i] >= 0) h[i] = landWater.levels[landWater.ids[i]]; }

  // asymmetric de-spiking on top of the guided filter
  let g = guided(h, 56, 5, w);
  const wk = new Float32Array(G.n);
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < G.n; i++) { const d = h[i] - g[i]; wk[i] = w[i] * (d > 1 ? 1 / (1 + (d - 1) * 1.2) : d < -4 ? 0.35 : 1); }
    g = guided(h, 56, 5, wk);
  }
  g = blur(g, 18, w);
  // second pass: very flat ground (streets of the plateau, Peresyp) gets a long-wavelength surface, keyed on large-scale relief
  const far = blur(g, 110, w), sl = new Float32Array(G.n);
  for (let r = 2; r < G.rows - 2; r++) for (let c = 2; c < G.cols - 2; c++) {
    const i = r * G.cols + c, d = Math.hypot(far[i + 2] - far[i - 2], far[i + 2 * G.cols] - far[i - 2 * G.cols]) / (4 * CELL);
    sl[i] = smooth01((d - 0.025) / 0.05);
  }
  const E = blur(sl, 40);
  for (let i = 0; i < G.n; i++) g[i] = far[i] + (g[i] - far[i]) * Math.min(1, E[i] * 1.15);
  return sharpenSlopes(g, E);
}

/** On slopes: average ALONG the contour (removes radar lumps from the escarpment edge), then steepen the smeared profile without overshoot. */
function sharpenSlopes(g: Float32Array, E: Float32Array): Float32Array {
  const { cols, rows } = G, dir = blur(g, 48), out = new Float32Array(g);
  const samp = (a: Float32Array, c: number, r: number) => {
    c = clamp(c, 0, cols - 1.001); r = clamp(r, 0, rows - 1.001);
    const c0 = c | 0, r0 = r | 0, u = c - c0, v = r - r0, i = r0 * cols + c0;
    return (a[i] * (1 - u) + a[i + 1] * u) * (1 - v) + (a[i + cols] * (1 - u) + a[i + cols + 1] * u) * v;
  };
  const N = 8, step = 1.8;
  for (let r = 2; r < rows - 2; r++) for (let c = 2; c < cols - 2; c++) {
    const i = r * cols + c; if (E[i] < 0.03) continue;
    let sum = g[i], ws = 1;
    for (const sgn of [-1, 1]) {
      let x = c, y = r;
      for (let k = 1; k <= N; k++) {
        const gx = samp(dir, x + 1, y) - samp(dir, x - 1, y), gy = samp(dir, x, y + 1) - samp(dir, x, y - 1), l = Math.hypot(gx, gy);
        if (l < 0.05) break;
        x += (sgn * -gy / l) * step; y += (sgn * gx / l) * step;
        const w = Math.exp(-2 * (k / N) ** 2); sum += samp(g, x, y) * w; ws += w;
      }
    }
    out[i] = g[i] + (sum / ws - g[i]) * Math.min(1, E[i] * 2);
  }
  const soft = blur(out, 40), lo = erode(out, 4), hi = erode(out, 4, -1), res = new Float32Array(out);
  for (let i = 0; i < res.length; i++) res[i] = out[i] + (clamp(out[i] + 1.1 * (out[i] - soft[i]), lo[i], hi[i]) - out[i]) * Math.min(1, E[i] * 1.3);
  return blur(res, 9);
}
