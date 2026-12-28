// Terrain edits: data/terrain-edits/*.json (format documented in docs/contracts/terrain.md).
import fs from 'node:fs';
import path from 'node:path';
import { lonToX, latToZ } from '../../../src/shared/coords.ts';
import { G, fillRings, nearLine, smooth01 } from './grid.ts';

export interface Edit {
  id?: string; op: 'flatten' | 'ramp' | 'raise' | 'cut' | 'cover'; order?: number; space?: 'geo' | 'world';
  ring?: [number, number][]; line?: [number, number][]; height?: number | 'auto'; delta?: number;
  from?: { at: [number, number]; height: number }; to?: { at: [number, number]; height: number };
  heights?: number[]; width?: number; feather?: number; mode?: 'set' | 'both' | 'min' | 'max'; land?: boolean; cover?: string;
  file?: string;
}
export function loadEdits(): Edit[] {
  const dir = path.resolve('data/terrain-edits'), out: Edit[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      for (const e of (Array.isArray(j) ? j : j.edits ?? []) as Edit[]) out.push({ ...e, file: f });
    } catch (e) { console.warn(`[edits] ${f} skipped:`, (e as Error).message); }
  }
  return out.map((e, i) => ({ e, i })).sort((a, b) => (a.e.order ?? 0) - (b.e.order ?? 0) || a.i - b.i).map((x) => x.e);
}
export const pt = (e: Edit, p: [number, number]): [number, number] => (e.space === 'world' ? p : [lonToX(p[1]), latToZ(p[0])]);
export const ringOf = (e: Edit) => (e.ring ?? []).flatMap((p) => pt(e, p));

export function applyEdit(e: Edit, h: Float32Array) {
  if (e.op === 'cover') return;
  const feather = e.feather ?? 8, put = (i: number, y: number, w: number) => {
    if (e.mode === 'min') y = Math.min(y, h[i]); else if (e.mode === 'max') y = Math.max(y, h[i]);
    h[i] += (y - h[i]) * w;
  };
  if (e.op === 'cut') {
    const line = (e.line ?? []).flatMap((p) => pt(e, p)); if (line.length < 4) throw new Error('cut needs line');
    const L = [0]; for (let k = 2; k < line.length; k += 2) L.push(L[L.length - 1] + Math.hypot(line[k] - line[k - 2], line[k + 1] - line[k - 1]));
    let hs = e.heights;
    if (!hs || hs.length !== L.length) { if (hs) throw new Error('cut: heights must match line'); hs = L.map((_, k) => sample(h, line[2 * k], line[2 * k + 1])); for (let n = 0; n < 4; n++) hs = hs.map((v, k, a) => (k && k < a.length - 1 ? (a[k - 1] + 2 * v + a[k + 1]) / 4 : v)); }
    const half = (e.width ?? 10) / 2, best = new Map<number, [number, number]>();
    nearLine(line, half + Math.max(feather, 0.01), (i, d, s) => { const b = best.get(i); if (!b || d < b[0]) best.set(i, [d, s]); });
    for (const [i, [d, s]] of best) {
      let k = 0; while (k < L.length - 2 && s > L[k + 1]) k++;
      const t = Math.min(1, Math.max(0, (s - L[k]) / (L[k + 1] - L[k] || 1)));
      put(i, hs[k] + (hs[k + 1] - hs[k]) * t, d <= half ? 1 : smooth01(1 - (d - half) / feather));
    }
    return;
  }
  const ring = ringOf(e); if (ring.length < 6) throw new Error(`${e.op} needs ring`);
  const w = new Map<number, number>();
  if (feather > 0) nearLine([...ring, ring[0], ring[1]], feather, (i, d) => { const v = smooth01(1 - d / feather); if (v > (w.get(i) ?? 0)) w.set(i, v); });
  const inside: number[] = [];
  fillRings([ring], (i) => { w.set(i, 1); inside.push(i); });
  let f: (i: number) => number;
  if (e.op === 'raise') f = (i) => h[i] + (e.delta ?? 0);
  else if (e.op === 'flatten') {
    let y = e.height; if (y === undefined || y === 'auto') { const v = inside.map((i) => h[i]).sort((a, b) => a - b); y = v[v.length >> 1] ?? 0; }
    const m = inside.reduce((a, i) => a + h[i], 0) / (inside.length || 1);
    if (m - y > 25) throw new Error(`skipped: would lower the ground by ${(m - y).toFixed(0)} m (misplaced ring?)`);
    f = () => y as number;
  } else if (e.op === 'ramp') {
    if (!e.from || !e.to) throw new Error('ramp needs from/to');
    const [ax, az] = pt(e, e.from.at), [bx, bz] = pt(e, e.to.at), dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, a = e.from.height, b = e.to.height;
    f = (i) => { const x = G.minX + (i % G.cols) * 8, z = G.minZ + Math.floor(i / G.cols) * 8; const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)); return a + (b - a) * t; };
  } else throw new Error('unknown op ' + (e as Edit).op);
  for (const [i, k] of w) put(i, f(i), k);
}
export function sample(h: Float32Array, x: number, z: number): number {
  let c = (x - G.minX) / 8, r = (z - G.minZ) / 8;
  c = Math.min(G.cols - 1.001, Math.max(0, c)); r = Math.min(G.rows - 1.001, Math.max(0, r));
  const c0 = c | 0, r0 = r | 0, u = c - c0, v = r - r0, i = r0 * G.cols + c0;
  return (h[i] * (1 - u) + h[i + 1] * u) * (1 - v) + (h[i + G.cols] * (1 - u) + h[i + G.cols + 1] * u) * v;
}
