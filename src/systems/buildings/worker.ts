// Geometry worker: turns building records + ground heights into vertex buffers.
import { makeBldg, type Bldg } from './bldg';
import { buildRoof } from './kit/roof';
import { styleOf } from './style';
import { FAMILIES, FAR_REC, ROOFS, type Apron, type TileBuilding } from './format';
import { buildAprons } from './apron';
import { massOf, WHOLE } from './mass';
import { FacBuf, buildFar, buildMid } from './lod';

export interface JobMid { kind: 'mid' | 'near'; lite?: boolean; recs: TileBuilding[]; ground: Float32Array; ox: number; oz: number; kinds: string[]; streets?: (string | undefined)[]; aprons?: Apron[]; aground?: Float32Array }
export interface JobFar { kind: 'far'; buf: ArrayBuffer; ground: Float32Array; skip: Uint8Array; kinds: string[]; cx: number; cz: number; chunk: number; c0x: number; c0z: number; /** horizon version: no sheds, houses as boxes, simple roofs */ coarse?: boolean }
export type Job = JobMid | JobFar;
// loaded apart from the mid / far code: a broken family module must never take the whole city down
let nearMod: Promise<typeof import('./near') | null> | null = null;
const loadNear = () => (nearMod ??= import('./near').catch((e) => { console.error('[buildings] near module failed, using mid meshes', e); return null; }));

function pack(b: FacBuf, far: boolean) {
  if (!b.nv) return null;
  const pos = far ? new Int16Array(b.nv * 4) : new Float32Array(b.pos); if (far) for (let i = 0; i < b.nv; i++) { pos[i * 4] = Math.round(b.pos[i * 3] * 16); pos[i * 4 + 1] = Math.round(b.pos[i * 3 + 1] * 16); pos[i * 4 + 2] = Math.round(b.pos[i * 3 + 2] * 16); }
  const uv = far ? new Int16Array(b.nv * 2) : new Float32Array(b.uv); if (far) for (let i = 0; i < b.nv * 2; i++) uv[i] = Math.max(-32767, Math.min(32767, Math.round(b.uv[i] * 64)));
  let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < b.pos.length; i += 3) { const x = b.pos[i], y = b.pos[i + 1], z = b.pos[i + 2]; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  return { nv: b.nv, pos, nor: new Int8Array(b.nor), uv, col: Uint8Array.from(b.col), fac: Uint8Array.from(b.fac), dim: Uint8Array.from(b.dim), chunk: far ? new Uint16Array(b.chunk) : null, idx: b.nv < 65536 ? new Uint16Array(b.idx) : new Uint32Array(b.idx), box: [x0, y0, z0, x1, y1, z1] };
}
export type FacData = NonNullable<ReturnType<typeof pack>> & { runs?: number[] };

const DROP = new Set(['garage', 'shed', 'service', 'roof', 'kiosk', 'greenhouse', 'ruin']);
/** drawn by mass.ts from the true footprint, also on the horizon */
const MASSY = new Set(['stadium', 'church', 'mosque']);
function simplify(b: TileBuilding): boolean {
  if (MASSY.has(FAMILIES[b.f])) return true; const n = b.r.length / 2; let a2 = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += b.r[i * 2] * b.r[j * 2 + 1] - b.r[j * 2] * b.r[i * 2 + 1]; } const area = Math.abs(a2) / 2e4;
  if (DROP.has(FAMILIES[b.f]) || (b.L <= 1 && area < 55)) return false; if (n > 4) { if (area < 420 && b.L <= 3) { let best = Infinity, box: number[] | null = null; for (let i = 0; i < n; i++) { const j = (i + 1) % n; let dx = b.r[j * 2] - b.r[i * 2], dz = b.r[j * 2 + 1] - b.r[i * 2 + 1]; const l = Math.hypot(dx, dz); if (l < 100) continue; dx /= l; dz /= l; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (let k = 0; k < n; k++) { const u = b.r[k * 2] * dx + b.r[k * 2 + 1] * dz, v = -b.r[k * 2] * dz + b.r[k * 2 + 1] * dx; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const A = (u1 - u0) * (v1 - v0); if (A < best) { best = A; box = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => [u * dx - v * dz, u * dz + v * dx]); } } if (box && best / 1e4 < area * 1.5) { b.r = box; b.c = 'YCYC'; return true; } } b.s = 0; b.H += b.R >> 1; b.R = 0; }
  return true;
}
/** closed prism + roof, positions only: what a block looks like to the sun from afar */
export interface ShadowData { pos: Float32Array; idx: Uint16Array | Uint32Array }
function shadowProxy(bl: Bldg[]): ShadowData | null {
  const pos: number[] = []; const tri = (a: ArrayLike<number>, b: ArrayLike<number>, c: ArrayLike<number>) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
  for (const b of bl) try { const s = styleOf(b); const y0 = b.fam === 'roof' ? b.top - 0.3 : b.yMin ?? b.gMin - 0.5;
    const sink = { tri: (a: any, c: any, d: any) => tri(a, c, d) } as any; massOf(b, s, sink, 2); if (WHOLE.has(b.fam)) continue;
    for (const w of b.walls) { const f = w.f; if (f.len < 0.05) continue; const x0 = f.X(0, 0), z0 = f.Z(0, 0), x1 = f.X(f.len, 0), z1 = f.Z(f.len, 0); tri([x0, y0, z0], [x1, y0, z1], [x1, b.top, z1]); tri([x0, y0, z0], [x1, b.top, z1], [x0, b.top, z0]); }
    buildRoof(b, s, sink, b.fam === 'historic' || b.fam === 'stalinka' ? 0.42 : b.roof === 'flat' ? 0 : s.eave); } catch { /* no shadow from one broken footprint */ }
  if (!pos.length) return null; const map = new Map<string, number>(), out: number[] = [], idx: number[] = []; for (let i = 0; i < pos.length; i += 3) { const k = Math.round(pos[i] * 50) + ',' + Math.round(pos[i + 1] * 50) + ',' + Math.round(pos[i + 2] * 50); let v = map.get(k); if (v === undefined) { v = out.length / 3; map.set(k, v); out.push(pos[i], pos[i + 1], pos[i + 2]); } idx.push(v); }
  return { pos: new Float32Array(out), idx: out.length / 3 < 65536 ? new Uint16Array(idx) : new Uint32Array(idx) };
}
export interface ChunkOut { near: import('./near').NearOut | null; mid: FacData | null; shadow: ShadowData | null }
async function run(j: Job): Promise<{ out: any; tr: Transferable[] }> {
  if (j.kind === 'far') {
    const dv = new DataView(j.buf); const n = dv.getUint32(4, true), nc = dv.getUint32(8, true); let o = 16 + n * 4; const start = new Uint32Array(j.buf, o, n + 1); o += (n + 1) * 4; const xz = new Int16Array(j.buf, o, nc * 2); o += nc * 4; const cls = new Uint8Array(j.buf, o, nc); o += (nc + 3) & ~3; const rec = new Uint8Array(j.buf, o, n * FAR_REC); const ids = new Uint32Array(j.buf, 16, n);
    const out = new FacBuf();
    for (let i = 0; i < n; i++) {
      if (j.skip[i]) continue; const a = start[i], e = start[i + 1], q = i * FAR_REC; const r: number[] = []; let c = ''; let sx = 0, sz = 0;
      for (let k = a; k < e; k++) { const x = xz[k * 2] / 16, z = xz[k * 2 + 1] / 16; sx += x; sz += z; r.push(x * 100, z * 100); c += 'SYCPP'[cls[k]]; }
      const tb: TileBuilding = { i: (ids[i] & 1 ? 'r' : 'w') + (ids[i] >>> 1), f: rec[q], s: rec[q + 1], L: rec[q + 2], R: rec[q + 3] * 2, H: rec[q + 4] | (rec[q + 5] << 8), r, c, d: rec[q + 7] }; if (rec[q + 6]) tb.m = rec[q + 6] * 5; for (let k = a; k < e; k++) if (cls[k] === 3) (tb.n ??= {})[k - a] = tb.H;
      if (j.coarse && !simplify(tb)) continue;
      out.ck = 0; const b = makeBldg(tb, 0, 0, j.ground, a, j.kinds); const m = e - a; const boxed = tb.r !== r; const gx = Math.floor((sx / m + j.cx) / j.chunk) - j.c0x, gz = Math.floor((sz / m + j.cz) / j.chunk) - j.c0z; const c0 = out.nv;
      try { buildFar(b, out, (ed) => !boxed && cls[a + ed] === 3); } catch { /* skip one broken footprint */ }
      out.chunk.length = c0; for (let k = c0; k < out.nv; k++) out.chunk.push(0); (out as any).cx ??= []; for (let k = c0; k < out.nv; k++) (out as any).cx.push(gx, gz);
    }
    const p = pack(out, true); if (!p) return { out: null, tr: [] }; p.chunk = Uint16Array.from((out as any).cx);
    // triangles sorted by streaming chunk, so chunks that are shown closer can be left out of the index (runs: gx, gz, start, count, cell)
    const by = new Map<number, number[]>(); for (let t = 0; t < p.idx.length; t += 3) { const v = p.idx[t], k = p.chunk[v * 2] * 4096 + p.chunk[v * 2 + 1]; const l = by.get(k); if (l) l.push(t); else by.set(k, [t]); }
    const src = p.idx.slice(); const runs: number[] = []; let w = 0; const cell = (k: number) => j.coarse ? 0 : (((Math.floor(k / 4096) + j.c0x) >> 2) + 4096) * 8192 + (((k % 4096) + j.c0z) >> 2) + 4096; /* 4 x 4 chunks = one draw; the horizon version stays one per tile */ for (const [k, l] of [...by].sort((a, b) => cell(a[0]) - cell(b[0]))) { runs.push(Math.floor(k / 4096), k % 4096, w, l.length * 3, cell(k)); for (const t of l) { p.idx[w++] = src[t]; p.idx[w++] = src[t + 1]; p.idx[w++] = src[t + 2]; } } (p as any).runs = runs;
    return { out: p, tr: [p.pos.buffer, p.nor.buffer, p.uv.buffer, p.col.buffer, p.fac.buffer, p.dim.buffer, p.chunk.buffer, p.idx.buffer] as Transferable[] };
  }
  let g = 0; const bl = j.recs.map((r) => { const b = makeBldg(r, j.ox, j.oz, j.ground, g, j.kinds); g += r.r.length / 2 + (r.h ?? []).reduce((s, h) => s + h.length / 2, 0); return b; });
  const shadow = shadowProxy(bl); const st: Transferable[] = shadow ? [shadow.pos.buffer, shadow.idx.buffer] as Transferable[] : [];
  const nm = j.kind === 'near' ? await loadNear() : null; if (nm) { const out = nm.buildNear(bl, j.ox, j.oz, j.streets, j.lite, j.aprons, j.aground); const tr: Transferable[] = []; for (const k of ['solid', 'glass', 'iron'] as const) { const d = out[k]; if (d) tr.push(d.pos.buffer, d.nor.buffer, d.uv.buffer, d.col.buffer, d.aux.buffer, d.idx.buffer); if (d?.ext) tr.push(d.ext.buffer); if (d?.zon) tr.push(d.zon.buffer); } return { out: { near: out, mid: null, shadow }, tr: [...tr, ...st] }; }
  const out = new FacBuf(); for (const b of bl) try { buildMid(b, out, j.ox, j.oz); } catch (e) { console.warn('[buildings] mid', b.key, b.fam, e); }
  if (j.aprons?.length) buildAprons(j.aprons, j.aground!, j.ox, j.oz, (a, b, c, d, m, uv) => { out.tri(a, b, c, m, [uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]]); out.tri(a, c, d, m, [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]]); });
  const p = pack(out, false); return { out: { near: null, mid: p, shadow }, tr: p ? [p.pos.buffer, p.nor.buffer, p.uv.buffer, p.col.buffer, p.fac.buffer, p.dim.buffer, p.idx.buffer, ...st] as Transferable[] : st };
}
void FAMILIES; void ROOFS;
self.onmessage = async (e: MessageEvent) => { const { id, payload } = e.data; try { const { out, tr } = await run(payload as Job); (self as any).postMessage({ id, result: out }, tr); } catch (err: any) { (self as any).postMessage({ id, error: String(err?.stack || err) }); } };
