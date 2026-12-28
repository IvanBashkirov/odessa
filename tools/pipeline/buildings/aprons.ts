// The pavement of an old street reaches the wall. Where the mapped footway stops short of a facade, a strip in the
// footway's own paving closes the gap. -> public/data/buildings/a/<tx>_<tz>.json (see ApronFile in format.ts)
import fs from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { expand, MATS, unpackTile, Z } from '../../../src/systems/roads/format.ts';
import { TILE, FAMILIES, type ApronFile, type TileFile } from '../../../src/systems/buildings/format.ts';
import { pointInRing } from '../../../src/shared/geom.ts';
import { Grid } from './spatial.ts';

const C = 256, S = 0.4, N = Math.ceil(C / S);
/** road tiles as drawn, rasterised: 0 nothing, else 1 + material + 16 x zone */
const cache = new Map<string, Uint8Array | null>();
function raster(cx: number, cz: number): Uint8Array | null {
  const k = cx + '_' + cz; let r = cache.get(k); if (r !== undefined) return r; const f = `public/data/roads/n/${k}.bin`; if (!fs.existsSync(f)) { cache.set(k, null); return null; }
  const { a, meta } = unpackTile(new Uint8Array(inflateRawSync(fs.readFileSync(f))).slice().buffer as ArrayBuffer); expand(a); r = new Uint8Array(N * N); const vx = a.vx, vz = a.vz, idx = a.idx;
  for (const [mat, i0, n] of meta.groups as number[][]) for (let i = i0; i < i0 + n; i += 3) { const [A, B, D] = [idx[i], idx[i + 1], idx[i + 2]]; const v = 1 + mat + 16 * vz[A]; const ax = vx[A * 2] / 255, az = vx[A * 2 + 1] / 255, bx = vx[B * 2] / 255, bz = vx[B * 2 + 1] / 255, cx_ = vx[D * 2] / 255, cz_ = vx[D * 2 + 1] / 255; const den = (bx - ax) * (cz_ - az) - (cx_ - ax) * (bz - az); if (Math.abs(den) < 1e-9) continue;
    for (let gz = Math.max(0, Math.floor(Math.min(az, bz, cz_) / S)); gz <= Math.min(N - 1, Math.max(az, bz, cz_) / S); gz++) for (let gx = Math.max(0, Math.floor(Math.min(ax, bx, cx_) / S)); gx <= Math.min(N - 1, Math.max(ax, bx, cx_) / S); gx++) { const x = (gx + 0.5) * S, z = (gz + 0.5) * S, u = ((x - ax) * (cz_ - az) - (cx_ - ax) * (z - az)) / den, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / den; if (u >= -0.02 && w >= -0.02 && u + w <= 1.02) r[gz * N + gx] = v; } }
  cache.set(k, r); return r;
}
export function drawnAt(x: number, z: number): { mat: string; zone: number } | null { const cx = Math.floor(x / C), cz = Math.floor(z / C); const r = raster(cx, cz); if (!r) return null; const v = r[Math.min(N - 1, Math.floor((z - cz * C) / S)) * N + Math.min(N - 1, Math.floor((x - cx * C) / S))]; return v ? { mat: MATS[(v - 1) & 15], zone: (v - 1) >> 4 } : null; }

const PAVE = ['paving_tiles', 'lava_slabs', 'asphalt_patched'];
const matOf = (m: string) => (m === 'lava_slabs' ? 1 : m === 'paving_tiles' || m === 'paving_old_square' ? 0 : 2);
const SKIP = new Set(['roof', 'shed', 'garage', 'tank', 'chimney', 'ruin', 'greenhouse', 'stadium', 'grandstand']);
export function aprons(tiles: TileFile[], kinds: readonly string[]): Map<string, ApronFile> {
  interface R { ring: number[]; x0: number; z0: number; x1: number; z1: number } const G = new Grid<R>(16);
  for (const t of tiles) for (const b of t.b) { if (FAMILIES[b.f] === 'roof' || (b.m ?? 0) > 24) continue; const ring = b.r.map((v, i) => v / 100 + (i & 1 ? t.tz : t.tx) * TILE); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); } G.add({ ring, x0, z0, x1, z1 }, x0, z0, x1, z1); }
  const inside = (x: number, z: number) => { for (const r of G.at(x, z)) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && pointInRing(x, z, r.ring)) return true; return false; };
  const out = new Map<string, ApronFile>(); let n = 0, len = 0, m2 = 0; const by: Record<string, number> = {}, mats = [0, 0, 0];
  for (const t of tiles) for (const b of t.b) { if (SKIP.has(FAMILIES[b.f]) || (b.m ?? 0) > 5) continue; const kind = kinds[b.d], old = kind === 'historic_center' || kind === 'moldavanka'; const shops = new Set((b.B ?? []).map((s) => s.e)); const m = b.r.length / 2;
    for (let e = 0; e < m; e++) { if (b.c[e] === 'P') continue; const shop = shops.has(e) && b.c[e] === 'S'; if (!old && !shop) continue; const max = shop && !old ? 6 : 4; const j = (e + 1) % m; const ax = b.r[e * 2] / 100 + t.tx * TILE, az = b.r[e * 2 + 1] / 100 + t.tz * TILE, dx = b.r[j * 2] / 100 + t.tx * TILE - ax, dz = b.r[j * 2 + 1] / 100 + t.tz * TILE - az, l = Math.hypot(dx, dz); if (l < 0.8) continue; const ux = dx / l, uz = dz / l, nx = uz, nz = -ux;
      const k = Math.max(1, Math.ceil(l / 1.5)); const gap: number[] = [], vote = [0, 0, 0];
      for (let i = 0; i <= k; i++) { const s = Math.max(0.05, Math.min(l - 0.05, (l * i) / k)), x = ax + ux * s, z = az + uz * s; let g = -1; for (let d = 0.2; d <= max; d += 0.2) { const px = x + nx * d, pz = z + nz * d; if (inside(px, pz)) break; const q = drawnAt(px, pz); if (!q) continue; if (q.zone === Z.walk || q.zone === Z.plaza) { g = d; vote[matOf(q.mat)]++; } else if (q.zone === Z.path && (q.mat === 'paving_tiles' || q.mat.startsWith('asphalt') || q.mat === 'lava_slabs') && old) { g = d; vote[matOf(q.mat)]++; } break; } gap.push(g); }
      const mat = vote.indexOf(Math.max(...vote)); if (!vote[mat]) continue;
      // stretches of wall with a pavement in front; one missing sample inside a stretch is bridged
      for (let i = 1; i < k; i++) if (gap[i] < 0 && gap[i - 1] >= 0 && gap[i + 1] >= 0) gap[i] = (gap[i - 1] + gap[i + 1]) / 2;
      for (let i = 0; i <= k; ) { if (gap[i] < 0) { i++; continue; } let q = i; while (q < k && gap[q + 1] >= 0) q++; const s = gap.slice(i, q + 1); if (q > i && Math.max(...s) > 0.35) { const cm = (v: number, o: number) => Math.round((v - o) * 100), ox = t.tx * TILE, oz = t.tz * TILE; const p: number[] = []; let a2 = 0; for (let u = i; u <= q; u++) { const d = (l * u) / k; p.push(cm(ax + ux * d, ox), cm(az + uz * d, oz), Math.round((gap[u] + 0.35) * 100)); a2 += (gap[u] * l) / k; }
          const key = t.tx + '_' + t.tz; let f = out.get(key); if (!f) out.set(key, (f = { v: 1, a: [] })); f.a.push({ i: b.i, m: mat, n: [Math.round(nx * 1000), Math.round(nz * 1000)], p }); n++; len += (l * (q - i)) / k; m2 += a2; mats[mat]++; by[kind] = (by[kind] ?? 0) + 1; } i = q + 1; }
    } }
  console.log(`aprons ${n} strips, ${len.toFixed(0)} m of facade, ${m2.toFixed(0)} m2, ${PAVE.map((p, i) => p + ' ' + mats[i]).join(', ')}`, by); return out;
}
