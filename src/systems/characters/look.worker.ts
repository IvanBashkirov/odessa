// Tailor's fitting room: merges body + garments + hair + props of one "look", removes hidden skin, applies build and age,
// then simplifies for the crowd. Runs off the main thread.
import { MeshoptSimplifier } from 'meshoptimizer';
import { B, fitFor, fitMatrices, NB, BONES, rigFor } from './rig';

export interface LookReq { sex: 'm' | 'f'; age: string; parts: string[]; shape: [number, number, number, number, number]; face: number[]; lods: boolean }
export interface LookMesh { pos: Int16Array; nor: Int8Array; uv: Int16Array; si: Uint8Array; sw: Uint8Array; col: Uint8Array; idx: Uint32Array; fl: Uint8Array; /** idx as 16 bit, made on first use */ short?: Uint16Array }
export interface LookRes { hero: LookMesh; lods: LookMesh[] }
export interface Meta { name: string; sex: string; slot: number; feature: number; n: number; tris: number; coverBytes: number; coverIndex: number; layer: number; pos: number; nor: number; uv: number; si: number; sw: number; col: number; misc: number; cover: number; idx: number }

let pack: Promise<{ bin: ArrayBuffer; map: Map<string, Meta> }> | null = null;
const load = (base: string) => (pack ??= (async () => {
  const j = await (await fetch(base + 'pack.json')).json();
  const bin = await (await fetch(base + 'pack.bin?v=' + j.version)).arrayBuffer();
  await MeshoptSimplifier.ready;
  return { bin, map: new Map((j.parts as Meta[]).map((p) => [p.sex + '_' + p.name, p])) };
})());

const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const ga = (v: number, c: number, w: number) => Math.exp(-(((v - c) / w) ** 2));
const TORSO = new Set<number>([B.hips, B.spine1, B.spine2, B.spine3, B.hipHL, B.hipHR, B.thighL, B.thighR]);

/** build + face as displacement fields over the canonical sculpt. `tw` = how much of the vertex belongs to the trunk */
function field(sex: string, shape: number[], face: number[], x: number, y: number, z: number, tw: number, hw: number, o: number[]) {
  const s = sex === 'm' ? 1 : 0.933, [fat, belly, mus, bust, hips] = shape, u = y / s, r = Math.hypot(x, z + 0.005) || 1e-4, nx = x / r, nz = (z + 0.005) / r, ax = Math.abs(x);
  let dx = 0, dy = 0, dz = 0;
  if (tw > 0) {
    const fr = ss(-0.25, 0.75, nz), sd = 1 - fr * 0.6, inner = ss(0, 0.05, ax); // keep the crotch closed
    const f = fat * (0.040 * ga(u, 1.10, 0.13) + 0.030 * ga(u, 0.93, 0.10) + 0.018 * ga(u, 1.30, 0.10));
    dx += nx * f * sd * (u < 0.86 ? inner : 1); dz += nz * f;
    const b = belly * 0.115 * ga(u, 1.085 - 0.02 * belly, u > 1.085 ? 0.135 : 0.105) * fr; dz += b * (1 - 0.55 * ss(0.05, 0.19, ax)); dx += nx * belly * 0.022 * ga(u, 1.08, 0.12); dy -= b * 0.10;
    dz += mus * 0.016 * ga(u, 1.30, 0.075) * fr; dx += nx * mus * 0.016 * ga(u, 1.32, 0.11);
    if (sex === 'f') {
      const bx = ax / s - 0.078; dz += bust * 0.042 * ga(u, 1.255, 0.062) * Math.exp(-((bx / 0.075) ** 2)) * fr; dy -= bust * 0.016 * ga(u, 1.25, 0.07) * fr;
      dx += nx * hips * 0.030 * ga(u, 0.90, 0.105); dz += (nz < 0 ? nz : nz * 0.2) * hips * 0.026 * ga(u, 0.90, 0.09);
    } else { dx += nx * hips * 0.012 * ga(u, 0.92, 0.10); dz += (nz < 0 ? nz : 0) * hips * 0.014 * ga(u, 0.90, 0.09); }
    dx *= tw; dy *= tw; dz *= tw;
  }
  if (hw > 0) { // face: [nose length, nose width, jaw, chin, cheeks, brow, head width, face length]
    const hs = s, X = x / hs, Y = y / s - 1.655, Z = z / hs, aX = Math.abs(X), fz = ss(0.04, 0.085, Z);
    const [nl, nw, jaw, chin, chk, brow, wd, fl] = face; let ex = 0, ey = 0, ez = 0;
    const nose = Math.exp(-((aX / 0.017) ** 2)) * ga(Y, -0.040, 0.020) * fz; ez += nl * 0.008 * nose; ey -= nl * 0.0035 * nose; ex += Math.sign(X) * nw * 0.0035 * Math.exp(-(((aX - 0.012) / 0.010) ** 2)) * ga(Y, -0.044, 0.012) * fz;
    ex += Math.sign(X) * (jaw * 0.005 + fat * 0.006) * ss(0.02, 0.05, aX) * ga(Y, -0.075, 0.035);
    ez += chin * 0.006 * Math.exp(-((aX / 0.025) ** 2)) * ga(Y, -0.108, 0.017) * fz; ey -= fl * 0.007 * ss(-0.01, -0.10, Y) * ss(-0.02, 0.05, Z);
    ex += Math.sign(X) * (chk * 0.0045 + fat * 0.004) * ss(0.02, 0.045, aX) * ga(Y, -0.038, 0.022) * ss(0.0, 0.05, Z); ez += (chk * 0.002 + fat * 0.004) * Math.exp(-(((aX - 0.042) / 0.02) ** 2)) * ga(Y, -0.05, 0.022) * fz;
    ez += brow * 0.0035 * ga(Y, 0.022, 0.011) * Math.exp(-(((aX - 0.028) / 0.028) ** 2)) * fz; ex += X * wd * 0.05; ez -= fat * 0.0 ; ez += fat * 0.010 * Math.exp(-((aX / 0.04) ** 2)) * ga(Y, -0.125, 0.018) * ss(0, 0.05, Z);
    ey += 0.0022 * ga(aX, 0.021, 0.007) * ga(Y, -0.0645, 0.009) * fz; // a mouth at ease, not a scowl
    dx += ex * hs * hw; dy += ey * hs * hw; dz += ez * hs * hw;
  }
  o[0] = dx; o[1] = dy; o[2] = dz;
}

const LOOSE = /hair_|cap$|hat$|panama|beret|scarf|veil|bow|eyes|brows|head|trainers|^shoes|boots|slides|flipflops|sandals|heels|chain|feet|hands/;
type Span = { layer: number; name: string; i0: number; i1: number; vs: Int32Array };
/** Dressing: outer cloth is lifted clear of what is worn beneath, then whatever still shows through is pressed in under it. */
function layering(pos: Float32Array, nor: Float32Array, idx: Uint32Array, spans: Span[], own: Uint8Array, si: Uint8Array, sw: Uint8Array, gone: Uint8Array) {
  let hit = -1;
  const CELL = 0.03, H = (x: number, y: number, z: number) => (Math.floor(x / CELL) + 64) | ((Math.floor(y / CELL) + 32) << 8) | ((Math.floor(z / CELL) + 64) << 16);
  type Grid = Map<number, number[]>;
  const insert = (grid: Grid, s: Span) => { for (let i = s.i0; i < s.i1; i += 3) { if (own[idx[i]] || own[idx[i + 1]] || own[idx[i + 2]]) continue; const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, lo = [0, 1, 2].map((k) => Math.floor(Math.min(pos[a + k], pos[b + k], pos[c + k]) / CELL)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(pos[a + k], pos[b + k], pos[c + k]) / CELL));
    for (let X = lo[0]; X <= hi[0]; X++) for (let Y = lo[1]; Y <= hi[1]; Y++) for (let Z = lo[2]; Z <= hi[2]; Z++) { const k = (X + 64) | ((Y + 32) << 8) | ((Z + 64) << 16); let g = grid.get(k); if (!g) grid.set(k, (g = [])); g.push(i); } } };
  /** furthest (far = true) or nearest hit along o + n·h, h in 0..max, on surfaces that face the way `n·face` does */
  const cast = (grid: Grid, ox: number, oy: number, oz: number, nx: number, ny: number, nz: number, max: number, face: number, far: boolean, slack: number): number => {
    let best = far ? -1 : 1e9, last = -1;
    for (let st = 0; st <= max + 0.012; st += 0.012) { const k = H(ox + nx * st, oy + ny * st, oz + nz * st); if (k === last) continue; last = k; const g = grid.get(k); if (!g) continue;
      for (const i of g) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2], e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
        const px = ny * e2z - nz * e2y, py = nz * e2x - nx * e2z, pz = nx * e2y - ny * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue; const inv = 1 / det, tx = ox - pos[a], ty = oy - pos[a + 1], tz = oz - pos[a + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < -slack || u > 1 + slack) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, w = (nx * qx + ny * qy + nz * qz) * inv; if (w < -slack || u + w > 1 + slack) continue; const h = (e2x * qx + e2y * qy + e2z * qz) * inv; if (h < 0 || h > max || (far ? h <= best : h >= best)) continue;
        const gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x; if ((gx * nx + gy * ny + gz * nz) * face <= (far ? 0.2 : 0.05) * Math.hypot(gx, gy, gz)) continue; best = h; hit = i; } }
    return best;
  };
  const S = spans.filter((s) => s.layer < 9 && !LOOSE.test(s.name)).sort((a, b) => a.layer - b.layer);
  const press = (inner: Span[], outer: Grid, max: number) => { for (const s of inner) {
    const D = new Map<number, number[]>();
    for (const v of s.vs) { if (own[v]) continue; const o = v * 3; for (const flat of [1, 0.25]) { let nx = nor[o], ny = nor[o + 1] * flat, nz = nor[o + 2]; const l = Math.hypot(nx, ny, nz); if (l < 0.3) continue; nx /= l; ny /= l; nz /= l; const h = cast(outer, pos[o] + nx * 0.0025, pos[o + 1] + ny * 0.0025, pos[o + 2] + nz * 0.0025, -nx, -ny, -nz, max, -1, false, 0.03); if (h < 1) { const d = h + 0.0025; D.set(v, [-nx * d, -ny * d, -nz * d]); break; } } }
    if (!D.size) continue;
    // neighbours give way too, and the turned-in hem goes with its cloth
    const E = new Map<number, number[]>(); for (let i = s.i0; i < s.i1; i += 3) for (let k = 0; k < 3; k++) { const a = idx[i + k]; if (D.has(a)) continue; for (const b of [idx[i + (k + 1) % 3], idx[i + (k + 2) % 3]]) { const d = D.get(b); if (!d) continue; const f = own[a] === 1 ? 1 : 0.5, e = E.get(a); if (!e || Math.hypot(e[0], e[1], e[2]) < f * Math.hypot(d[0], d[1], d[2])) E.set(a, d.map((q) => q * f)); } }
    for (let i = s.i0; i < s.i1; i += 3) for (let k = 0; k < 3; k++) { const a = idx[i + k]; if (own[a] !== 1 || E.has(a)) continue; for (const b of [idx[i + (k + 1) % 3], idx[i + (k + 2) % 3]]) { const d = own[b] === 1 ? E.get(b) : undefined; if (d) { E.set(a, d); break; } } }
    for (const M of [D, E]) for (const [v, d] of M) if (own[v] !== 2) for (let c = 0; c < 3; c++) pos[v * 3 + c] += d[c];
  } };
  const below: Grid = new Map(); let li = 0;
  for (let q = 0; q < S.length; q++) {
    const s = S[q]; while (li < q && S[li].layer < s.layer) insert(below, S[li++]); if (s.layer < 1 || !below.size) continue;
    const back = 0.02, reach = 0.10, gap = s.layer >= 4 ? 0.0045 : 0.003, need = new Float32Array(s.vs.length); let any = false;
    s.vs.forEach((v, i) => { if (own[v]) return; const o = v * 3, nx = nor[o], ny = nor[o + 1], nz = nor[o + 2], h = cast(below, pos[o] - nx * back, pos[o + 1] - ny * back, pos[o + 2] - nz * back, nx, ny, nz, back + reach, 1, true, 0.04); if (h >= 0) { const d = h - back + gap; if (d > 0) { need[i] = d; any = true; } } });
    if (any) {
      // displacement vectors spread over the cloth (uv twins and hem facings move together)
      const key = (v: number) => Math.round(pos[v * 3] * 4000) * 73856093 ^ Math.round(pos[v * 3 + 1] * 4000) * 19349663 ^ Math.round(pos[v * 3 + 2] * 4000) * 83492791, id = new Map<number, number>(), node = new Int32Array(s.vs.length); s.vs.forEach((v, i) => { const k = key(v); let n = id.get(k); if (n === undefined) id.set(k, (n = id.size)); node[i] = n; });
      const N = id.size, of = new Map<number, number>(); s.vs.forEach((v, i) => of.set(v, node[i])); let cur = new Float32Array(N * 3); const pin = new Float32Array(N * 3), pl = new Float32Array(N), nb: Set<number>[] = Array.from({ length: N }, () => new Set());
      s.vs.forEach((v, i) => { const n = node[i]; if (need[i] > pl[n]) { pl[n] = need[i]; for (let c = 0; c < 3; c++) pin[n * 3 + c] = nor[v * 3 + c] * need[i]; } }); cur.set(pin);
      for (let i = s.i0; i < s.i1; i += 3) { const k = [of.get(idx[i])!, of.get(idx[i + 1])!, of.get(idx[i + 2])!]; for (let a = 0; a < 3; a++) { nb[k[a]].add(k[(a + 1) % 3]); nb[k[a]].add(k[(a + 2) % 3]); } }
      for (let it = 0; it < 8; it++) { const nx = new Float32Array(N * 3); for (let n = 0; n < N; n++) { let x = 0, y = 0, z = 0; for (const j of nb[n]) { x += cur[j * 3]; y += cur[j * 3 + 1]; z += cur[j * 3 + 2]; } const m = 0.96 / (nb[n].size || 1); x *= m; y *= m; z *= m; const l = Math.hypot(x, y, z); if (l < pl[n]) { const f = 0.35; x += (pin[n * 3] - x) * (1 - f); y += (pin[n * 3 + 1] - y) * (1 - f); z += (pin[n * 3 + 2] - z) * (1 - f); } nx.set([x, y, z], n * 3); } cur = nx; }
      // collars and straps ride on the nearest bit of cloth
      const cloth = Array.from(s.vs).map((v, i) => [v, node[i]]).filter(([v]) => own[v] === 0); if (cloth.length) s.vs.forEach((v, i) => { if (own[v] !== 2) return; let bd = 1e9, bn = 0; for (const [w, n] of cloth) { const dx = pos[w * 3] - pos[v * 3], dy = pos[w * 3 + 1] - pos[v * 3 + 1], dz = pos[w * 3 + 2] - pos[v * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bn = n; } } const n = node[i]; for (let c = 0; c < 3; c++) cur[n * 3 + c] = cur[bn * 3 + c]; });
      s.vs.forEach((v, i) => { const n = node[i], l = Math.hypot(cur[n * 3], cur[n * 3 + 1], cur[n * 3 + 2]), k = l > 0.11 ? 0.11 / l : 1; for (let c = 0; c < 3; c++) pos[v * 3 + c] += cur[n * 3 + c] * k; });
    }
    const mine: Grid = new Map(); insert(mine, s); press(S.filter((o) => o.layer < s.layer), mine, 0.05); if (s.layer === 3) press(spans.filter((o) => /^(trainers|shoes|boots)$/.test(o.name)), mine, 0.03);
    // what is worn beneath moves with what lies over it, so bending never brings it back out
    if (s.layer > 2) for (const o of S) { if (o.layer < 1 || o.layer >= s.layer || o.name.startsWith('sock')) continue; for (const v of o.vs) { const p = v * 3, sg = own[v] === 1 ? -1 : 1; if (cast(mine, pos[p], pos[p + 1], pos[p + 2], nor[p] * sg, nor[p + 1] * sg, nor[p + 2] * sg, 0.045, 1, false, 0.03) < 1) { gone[v] = 1; if (pos[p + 1] < 0.72) continue; let bd = 1e9, bv = 0; for (let k = 0; k < 3; k++) { const w = idx[hit + k], d = Math.hypot(pos[w * 3] - pos[p], pos[w * 3 + 1] - pos[p + 1], pos[w * 3 + 2] - pos[p + 2]); if (d < bd) { bd = d; bv = w; } } for (let k = 0; k < 4; k++) { si[v * 4 + k] = si[bv * 4 + k]; sw[v * 4 + k] = sw[bv * 4 + k]; } } }
      // a hand's breadth of skirt below the hem still goes with the hem
      if (/skirt/.test(o.name)) for (const v of o.vs) { const p = v * 3; if (gone[v] || pos[p + 1] < 0.72) continue; let bd = 0.05, bv = -1; for (const w of s.vs) { if (own[w]) continue; const d = Math.hypot(pos[w * 3] - pos[p], pos[w * 3 + 1] - pos[p + 1], pos[w * 3 + 2] - pos[p + 2]); if (d < bd) { bd = d; bv = w; } } if (bv < 0) continue; for (let k = 0; k < 4; k++) { si[v * 4 + k] = si[bv * 4 + k]; sw[v * 4 + k] = sw[bv * 4 + k]; } const w = bv * 3, out = (pos[p] - pos[w]) * nor[w] + (pos[p + 1] - pos[w + 1]) * nor[w + 1] + (pos[p + 2] - pos[w + 2]) * nor[w + 2] + 0.008; if (out > 0) { const f = Math.min(out, 0.03) * Math.min(1, 1.6 - bd / 0.05); for (let c = 0; c < 3; c++) pos[p + c] -= nor[w + c] * f; } /* behind the hem, so none of its edges rides out over it */ }
    }
  }
}

export function build(p: { bin: ArrayBuffer; map: Map<string, Meta> }, q: LookReq): LookRes {
  /** tag: 0 everything, 1 a carried bag with its coarse stand-ins (2 = with a handle, 3 = up in the fingers) */
  const metas: { m: Meta; entry: number; tag?: number }[] = [], full = new Set<Meta>();
  for (const name of ['head', 'body', 'hands']) { const m = p.map.get(q.sex + '_' + name); if (m) metas.push({ m, entry: -1 }); }
  const heel = q.parts.includes('heels'), closed = q.parts.some((n) => n === 'trainers' || n === 'shoes' || n === 'boots'); if (!closed && !q.parts.some((n) => n.startsWith('socks'))) { const m = p.map.get(q.sex + '_' + (heel ? 'feet_heel' : 'feet')); if (m) metas.push({ m, entry: -1 }); }
  q.parts.forEach((name, i) => { const m = p.map.get(q.sex + '_' + name) ?? (console.warn('[characters] no part', q.sex, name), undefined); if (m) metas.push({ m, entry: 16 + i }); if (m && q.lods) for (const [k, t] of [['_lo1', 2], ['_lo2', 3]] as const) { const o = p.map.get(q.sex + '_' + name + k); if (o) { metas.push({ m: o, entry: 16 + i, tag: t }); full.add(m); } } });
  const mask = new Uint8Array(64); for (const { m } of metas) if (m.coverIndex >= 0) mask[m.coverIndex >> 3] |= 1 << (m.coverIndex & 7);
  const bare = mask.slice(); if (metas.some(({ m }) => m.slot === 6)) for (const { m } of metas) if (m.name.startsWith('hair_') && m.coverIndex >= 0) bare[m.coverIndex >> 3] &= ~(1 << (m.coverIndex & 7)); // hair is thinned under hats, so the scalp stays
  // count, compact
  const keep: { m: Meta; entry: number; tag: number; map: Int32Array; idx: Uint16Array; hid: Uint8Array }[] = []; let nv = 0, ni = 0;
  for (const { m, entry, tag } of metas) {
    const idx = new Uint16Array(p.bin, m.idx, m.tris * 3), cov = new Uint8Array(p.bin, m.cover, m.n * m.coverBytes), hid = new Uint8Array(m.n);
    if (m.coverIndex >= 0) for (let v = 0; v < m.n; v++) for (let b = 0; b < m.coverBytes; b++) if (cov[v * m.coverBytes + b] & (m.name === 'head' ? bare : mask)[b]) { hid[v] = 1; break; }
    const sock = closed && m.name.startsWith('socks'), Py = new Int16Array(p.bin, m.pos, m.n * 3);
    const map = new Int32Array(m.n).fill(-1), out = new Uint16Array(idx.length); let k = 0;
    for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (hid[a] && hid[b] && hid[c]) continue; if (sock && Py[a * 3 + 1] < 480 && Py[b * 3 + 1] < 480 && Py[c * 3 + 1] < 480) continue; for (const v of [a, b, c]) if (map[v] < 0) map[v] = nv++; out[k++] = a; out[k++] = b; out[k++] = c; }
    keep.push({ m, entry, tag: tag ?? (full.has(m) ? 1 : 0), map, idx: out.subarray(0, k), hid }); ni += k;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Int16Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), col = new Uint8Array(nv * 4), fl = new Uint8Array(nv * 4), own = new Uint8Array(nv), gone = new Uint8Array(nv), /** skin with cloth over it */ under = new Uint8Array(nv); let idx = new Uint32Array(ni);
  // fit matrices with the build folded into the limb radii
  const fit = fitMatrices(q.sex, q.age), ff = fitFor(q.age), rig = rigFor(q.sex, 'adult'), rr = rigFor(q.sex, q.age), [fat, , mus] = q.shape;
  const G: Record<string, number> = { upArm: 1 + fat * 0.22 + mus * 0.16, shoulderH: 1 + fat * 0.12 + mus * 0.16, foreArm: 1 + fat * 0.12 + mus * 0.12, foreTwist: 1 + fat * 0.07 + mus * 0.08, elbowH: 1 + fat * 0.16 + mus * 0.12, thigh: 1 + fat * 0.13 + mus * 0.06, hipH: 1 + fat * 0.10, shin: 1 + fat * 0.09 + mus * 0.06, kneeH: 1 + fat * 0.12, neck: 1 + fat * 0.12 + mus * 0.10 };
  const limb = new Float64Array(NB * 12); limb.set(fit);
  for (let b = 0; b < NB; b++) { const g = G[BONES[b].replace(/[LR]$/, '')]; if (!g) continue; const [l, r0] = ff(BONES[b]), rad = r0 * g, a = rig.bindRot[b], ca = Math.cos(a), sa = Math.sin(a), a00 = ca * ca * rad + sa * sa * l, a01 = ca * sa * (rad - l), a11 = sa * sa * rad + ca * ca * l, J = rig.joint, R = rr.joint; limb.set([a00, a01, 0, R[b * 3] - (a00 * J[b * 3] + a01 * J[b * 3 + 1]), a01, a11, 0, R[b * 3 + 1] - (a01 * J[b * 3] + a11 * J[b * 3 + 1]), 0, 0, rad, R[b * 3 + 2] - rad * J[b * 3 + 2]], b * 12); }
  const rig0 = q.sex === 'm' ? 1 : 0.933, kind = 20 + (q.sex === 'm' ? 1 : 0) + 2 * (q.age === 'child' ? 0 : q.age.startsWith('elder') ? 3 : q.age === 'adultH' ? 2 : 1);
  const d0 = [0, 0, 0], d1 = [0, 0, 0]; let io = 0; const spans: { layer: number; name: string; i0: number; i1: number; vs: Int32Array }[] = [];
  // pass 1: canonical sculpt + build + face
  for (const { m, entry, map, idx: ix, hid } of keep) {
    const P = new Int16Array(p.bin, m.pos, m.n * 3), N = new Int8Array(p.bin, m.nor, m.n * 4), U = new Int16Array(p.bin, m.uv, m.n * 2), SI = new Uint8Array(p.bin, m.si, m.n * 4), SW = new Uint8Array(p.bin, m.sw, m.n * 4), C = new Uint8Array(p.bin, m.col, m.n * 4), X = new Uint8Array(p.bin, m.misc, m.n * 4), used: number[] = [];
    for (let v = 0; v < m.n; v++) {
      const o = map[v]; if (o < 0) continue; used.push(o);
      let x = P[v * 3] / 8000, y = P[v * 3 + 1] / 8000, z = P[v * 3 + 2] / 8000; if (hid[v] && m.name.startsWith('hair_')) { x *= 0.77; z = -0.004 + (z + 0.004) * 0.80; }
      let nx = N[v * 4] / 127, ny = N[v * 4 + 1] / 127, nz = N[v * 4 + 2] / 127;
      let tw = 0, hw = 0; for (let k = 0; k < 4; k++) { const w = SW[v * 4 + k] / 255; if (TORSO.has(SI[v * 4 + k])) tw += w; else if (SI[v * 4 + k] === B.head) hw += w; }
      if (tw > 0 || hw > 0) {
        field(q.sex, q.shape, q.face, x, y, z, tw, hw, d0); const e = 0.004, J = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (let a = 0; a < 3; a++) { field(q.sex, q.shape, q.face, x + (a === 0 ? e : 0), y + (a === 1 ? e : 0), z + (a === 2 ? e : 0), tw, hw, d1); for (let c = 0; c < 3; c++) J[a * 3 + c] = (d1[c] - d0[c]) / e; }
        // n' ≈ (I − Jᵀ) n for small displacements
        const ax = nx - (J[0] * nx + J[1] * ny + J[2] * nz), ay = ny - (J[3] * nx + J[4] * ny + J[5] * nz), az = nz - (J[6] * nx + J[7] * ny + J[8] * nz), l = Math.hypot(ax, ay, az) || 1; nx = ax / l; ny = ay / l; nz = az / l;
        x += d0[0]; y += d0[1]; z += d0[2];
      }
      pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z; nor[o * 3] = nx; nor[o * 3 + 1] = ny; nor[o * 3 + 2] = nz;
      const slot = X[v * 4]; let e = slot; // fixed: skin 0, hair 1, eye 2, metal 11, brow 13, lips 14, direct 15
      if (entry >= 0 && ![0, 1, 2, 11, 13, 14, 15].includes(slot)) e = slot === 8 && m.slot !== 8 ? entry + 32 : entry;
      uv[o * 4] = U[v * 2]; uv[o * 4 + 1] = U[v * 2 + 1]; uv[o * 4 + 2] = e; uv[o * 4 + 3] = X[v * 4 + 1];
      if (m.name === 'head' && (e === 0 || e === 2 || e === 13 || e === 14)) { // the face is drawn by the shader, in the sculptor's own head coordinates
        const X0 = P[v * 3] / 8000 / rig0, Y0 = P[v * 3 + 1] / 8000 / rig0 - 1.655, Z0 = P[v * 3 + 2] / 8000 / rig0; uv[o * 4] = Math.round(X0 * 8000); uv[o * 4 + 1] = Math.round(Y0 * 8000); uv[o * 4 + 2] = 0; uv[o * 4 + 3] = Z0 > 0.028 ? kind : 0; }
      const drawn = uv[o * 4 + 3] >= 20; for (let k = 0; k < 4; k++) { si[o * 4 + k] = SI[v * 4 + k]; sw[o * 4 + k] = SW[v * 4 + k]; col[o * 4 + k] = drawn && k < 3 ? 64 : C[v * 4 + k]; } // (or blush, lips and sockets would come twice)
      if (hid[v] && m.layer === 0) under[o] = 1;
      fl[o * 4] = X[v * 4 + 2]; own[o] = X[v * 4 + 3];
    }
    const i0 = io; for (let i = 0; i < ix.length; i++) idx[io++] = map[ix[i]]; spans.push({ layer: m.layer, name: m.name, i0, i1: io, vs: Int32Array.from(used) });
  }
  layering(pos, nor, idx, spans, own, si, sw, gone);
  { let k = 0; for (let i = 0; i < idx.length; i += 3) if (!(gone[idx[i]] && gone[idx[i + 1]] && gone[idx[i + 2]])) { idx[k++] = idx[i]; idx[k++] = idx[i + 1]; idx[k++] = idx[i + 2]; } idx = idx.slice(0, k); } // cloth nobody can see
  // pass 2: onto the skeleton of this age and build
  for (const { m, map } of keep) {
    const prop = m.layer === 9, F = prop ? fit : limb;
    for (let v = 0; v < m.n; v++) {
      const o = map[v]; if (o < 0) continue; const x = pos[o * 3], y = pos[o * 3 + 1], z = pos[o * 3 + 2], nx = nor[o * 3], ny = nor[o * 3 + 1], nz = nor[o * 3 + 2];
      let tx = 0, ty = 0, tz = 0, mx = 0, my = 0, mz = 0;
      for (let k = 0; k < 4; k++) { const w = sw[o * 4 + k] / 255; if (!w) continue; const bi = si[o * 4 + k], b = bi * 12;
        if (prop) { const j = bi * 3; if (bi === B.prop) { tx += w * x; ty += w * y; tz += w * z; } else { const ca = rr.bindRot[bi] - rig.bindRot[bi], c1 = Math.cos(ca), s1 = Math.sin(ca), qx = x - rig.joint[j], qy = y - rig.joint[j + 1]; tx += w * (c1 * qx - s1 * qy + rr.joint[j]); ty += w * (s1 * qx + c1 * qy + rr.joint[j + 1]); tz += w * (z - rig.joint[j + 2] + rr.joint[j + 2]); } continue; }
        tx += w * (F[b] * x + F[b + 1] * y + F[b + 3]); ty += w * (F[b + 4] * x + F[b + 5] * y + F[b + 7]); tz += w * (F[b + 10] * z + F[b + 11]);
        const det = F[b] * F[b + 5] - F[b + 1] * F[b + 4] || 1; mx += w * (F[b + 5] * nx - F[b + 4] * ny) / det; my += w * (F[b] * ny - F[b + 1] * nx) / det; mz += w * nz / F[b + 10]; }
      if (prop) { mx = nx; my = ny; mz = nz; }
      const l = Math.hypot(mx, my, mz) || 1;
      pos[o * 3] = tx; pos[o * 3 + 1] = ty; pos[o * 3 + 2] = tz; nor[o * 3] = mx / l; nor[o * 3 + 1] = my / l; nor[o * 3 + 2] = mz / l;
    }
  }
  const emit = (ind: Uint32Array): LookMesh => {
    const mp = new Int32Array(nv).fill(-1), order: number[] = [], id = new Uint32Array(ind.length);
    for (let i = 0; i < ind.length; i++) { const v = ind[i]; if (mp[v] < 0) { mp[v] = order.length; order.push(v); } id[i] = mp[v]; }
    const n = order.length, r: LookMesh = { pos: new Int16Array(n * 4), nor: new Int8Array(n * 4), uv: new Int16Array(n * 4), si: new Uint8Array(n * 4), sw: new Uint8Array(n * 4), col: new Uint8Array(n * 4), idx: id, fl: new Uint8Array(n * 4) };
    order.forEach((v, i) => { for (let c = 0; c < 3; c++) { r.pos[i * 4 + c] = Math.max(-32767, Math.min(32767, Math.round(pos[v * 3 + c] * 8000))); r.nor[i * 4 + c] = Math.round(nor[v * 3 + c] * 127); } for (let c = 0; c < 4; c++) { r.uv[i * 4 + c] = uv[v * 4 + c]; r.si[i * 4 + c] = si[v * 4 + c]; r.sw[i * 4 + c] = sw[v * 4 + c]; r.col[i * 4 + c] = col[v * 4 + c]; } r.fl[i * 4] = fl[v * 4]; });
    return r;
  };
  const tags = new Uint8Array(nv); for (const k of keep) if (k.tag) for (let v = 0; v < k.m.n; v++) if (k.map[v] >= 0) tags[k.map[v]] = k.tag;
  const tagged = (t: number) => idx.filter((_, i) => tags[idx[i - (i % 3)]] === t), join = (a: Uint32Array, b: Uint32Array) => { if (!b.length) return a; const o = new Uint32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  /** which bone a vertex mostly follows */
  const main = (v: number) => { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (sw[v * 4 + k] > w) { w = sw[v * 4 + k]; b = si[v * 4 + k]; } return b; };
  /** A figure up to forty pixels tall: head, trunk, arms and legs (or skirt) as prisms spanned between vertices of the full body, so it moves and is coloured the same.
   *  (A simplifier spends so few triangles on the clothes and loses the head.) */
  const tiny = (hat = false, dot = false): Uint32Array => { // hat: only the head, with its brim; dot: three-sided and without arms, for people under 25 pixels
    const all = Array.from(new Set(full.size ? tagged(0) : idx)), out: number[] = [], J = (b: number) => rr.joint[b * 3 + 1], bone = new Uint8Array(nv); for (const v of all) bone[v] = main(v);
    const far = (set: number[], y0: number, y1: number, dx: number, dz: number, cloth = -1): number => { let best = -1, bd = -1e9; for (let grow = 0; grow < 6 && best < 0; grow++) for (const v of all) { if (!set.includes(bone[v]) || (cloth >= 0 && grow < 3 && uv[v * 4 + 2] !== cloth)) continue; const y = pos[v * 3 + 1]; if (y < y0 - grow * 0.03 || y > y1 + grow * 0.03) continue; const d = pos[v * 3] * dx + pos[v * 3 + 2] * dz; if (d > bd) { bd = d; best = v; } } return best; };
    const R4 = dot ? [[0, 1], [-0.87, -0.5], [0.87, -0.5]] : [[1, 0], [0, 1], [-1, 0], [0, -1]], ring = (set: number[], y0: number, y1: number, cloth = -1) => R4.map(([x, z]) => far(set, y0, y1, x, z, cloth)), tri = (a: number, b: number, c: number) => { if (a >= 0 && b >= 0 && c >= 0) out.push(a, b, c); };
    const often = (r: number[]) => { const e = r.filter((v) => v >= 0).map((v) => uv[v * 4 + 2]); return e.sort((a, b) => e.filter((q) => q === b).length - e.filter((q) => q === a).length)[0] ?? -1; };
    const tube = (a: number[], b: number[]) => { const n = a.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(b[i], a[i], a[j]); tri(b[i], a[j], b[j]); } };
    const H = [B.head], hy = J(B.head); let top = hy; for (const v of all) if (bone[v] === B.head) top = Math.max(top, pos[v * 3 + 1]);
    const crown = ring(H, top - 0.055, top - 0.02), low = dot ? ring([B.neck, B.head], hy - 0.10, hy - 0.04, 0) : ring([B.head, B.neck], hy - 0.03, hy + 0.02, 0); tri(crown[0], crown[2], crown[1]); if (!dot) tri(crown[0], crown[3], crown[2]);
    if (hat) { const brim = ring(H, top - 0.15, top - 0.05), face = ring(H, hy + 0.03, hy + 0.075, 0); tube(crown, brim); tube(brim, face); tube(face, low); return Uint32Array.from(out); }
    tube(crown, low);
    const T = [B.spine1, B.spine2, B.spine3, B.clavL, B.clavR, B.shoulderHL, B.shoulderHR, B.upArmL, B.upArmR, B.hips, B.hipHL, B.hipHR, B.thighL, B.thighR], sh = J(B.upArmL), up = ring(T.slice(0, 9), sh - 0.06, sh + 0.02), cloth = often(up), hp = ring(T, J(0) - 0.07, J(0), cloth); if (dot) tri(up[0], up[2], up[1]); else tube(low, up); tube(up, hp);
    if (!dot) for (const [s, a, f, h] of [[1, B.upArmL, B.foreArmL, B.handL], [-1, B.upArmR, B.foreArmR, B.handR]]) { const S = s > 0 ? [B.upArmL, B.shoulderHL, B.elbowHL] : [B.upArmR, B.shoulderHR, B.elbowHR], F = s > 0 ? [B.foreArmL, B.elbowHL, B.foreTwistL] : [B.foreArmR, B.elbowHR, B.foreTwistR], wide = (set: number[], b: number) => [[0.7 * s, 0.7], [-0.7 * s, -0.7]].map(([x, z]) => far(set, J(b) - 0.05, J(b) + 0.02, x, z));
      const p0 = wide(S, a), p1 = wide([...S, ...F], f), p2 = wide([...F, h], h); for (const [u, w] of [[p0, p1], [p1, p2]]) { tri(u[0], u[1], w[0]); tri(u[1], w[1], w[0]); } }
    const LG = [[B.thighL, B.shinL, B.footL, B.kneeHL, B.hipHL], [B.thighR, B.shinR, B.footR, B.kneeHR, B.hipHR]], ay = rr.ankleH, dirs = [[[1, 0.1], [-0.6, 0.8], [-0.5, -0.9]], [[0.6, 0.8], [-1, 0.1], [0.5, -0.9]]], skirt = q.parts.some((n) => /skirt_(knee|long|pencil)|dress|robe|pareo|wedding/.test(n));
    if (skirt) { const hem = ring([...LG[0], ...LG[1], B.hips], J(B.shinL) - 0.05, J(B.shinL) + 0.05); tube(hp, hem); if (!dot) for (const s of [0, 1]) { const f = [far(LG[s], ay, ay + 0.06, 1, 0.3), far(LG[s], ay, ay + 0.06, -1, -0.3)], k = hem[s * 2]; tri(k, hem[1], f[0]); tri(k, f[1], hem[3]); tri(hem[1], f[1], f[0]); } }
    else for (const s of [0, 1]) { if (dot) dirs[s] = [[0.7, 0.7], [-0.7, 0.7]]; const wear = often(dirs[s].map(([x, z]) => far(LG[s], J(0) - 0.24, J(0) - 0.16, x, z))); tube(dirs[s].map(([x, z]) => far(LG[s], J(0) - 0.10, J(0), x, z, wear)), dirs[s].map(([x, z]) => far(LG[s], ay - 0.01, ay + 0.06, x, z, dot && /shorts|skirt|trunks|briefs|swim|bikini/.test(q.parts.join()) ? 0 : wear))); }
    return Uint32Array.from(out);
  };
  const lods: LookMesh[] = [], hero = emit(q.lods && full.size ? join(tagged(0), tagged(1)) : idx);
  if (q.lods) {
    const A = 5, at = new Float32Array(nv * A); for (let v = 0; v < nv; v++) { at[v * A] = nor[v * 3]; at[v * A + 1] = nor[v * 3 + 1]; at[v * A + 2] = nor[v * 3 + 2]; const e = uv[v * 4 + 2]; at[v * A + 3] = ((e * 7) % 13) / 13; at[v * A + 4] = e === 2 || e === 13 ? 2 : 0; }
    let cur = full.size ? tagged(0) : idx; const none = new Uint32Array(0), lo1 = full.size ? tagged(2) : none, lo2 = full.size ? tagged(3) : none; let bag = full.size ? tagged(1) : none; if (bag.length > 1500) bag = lo1; // the string bag
    // the head has its own allowance: it is what people look at, and it is small, so a common budget would go to the clothes
    const head = (x: Uint32Array, yes: boolean) => x.filter((_, i) => { const o = i - (i % 3); return (main(x[o]) === B.head && main(x[o + 1]) === B.head && main(x[o + 2]) === B.head) === yes; });
    /** Never throws: the target is whole triangles and never above what there is (meshopt asserts on both); a mesh it still refuses is passed on as it was, the finer level standing in. */
    const simp = (x: Uint32Array, t: number, err: number, w: number, flags: ('Permissive' | 'Prune')[] = ['Permissive', 'Prune']): Uint32Array => {
      if (x.length <= t * 3) return x;
      try { return MeshoptSimplifier.simplifyWithAttributes(x, pos, 3, at, A, [w, w, w, 0.25, 0.25], null, Math.round(t) * 3, err, flags)[0].slice(); } catch (e) { console.warn('[characters] kept the finer body:', q.sex, q.age, q.parts.join(' '), String(e)); return x; }
    };
    /** Coarser bodies cut the corners of the cloth, so skin well under it goes, and what is left at the hems draws in by 7 mm. */
    const shy = (x: Uint32Array): Uint32Array => { const out = x.filter((_, i) => { const o = i - (i % 3); return under[x[o]] + under[x[o + 1]] + under[x[o + 2]] < 2; }); for (const v of new Set(out)) if (under[v]) for (let c = 0; c < 3; c++) pos[v * 3 + c] -= nor[v * 3 + c] * 0.007; return out; };
    let h: Uint32Array = head(cur, true), body: Uint32Array = head(cur, false);
    for (const [t, th, err, w] of [[1600, 900, 0.05, 0.3], [295, 125, 0.14, 0.2], [88, 34, 0.5, 0.1]] as const) { if (lods.length === 1) body = shy(head(cur, false)); // from the full body: on big triangles this would open the neckline
      { const crown = (x: Uint32Array) => x.reduce((m, v) => Math.max(m, pos[v * 3 + 1]), -9), was = crown(h), q1 = simp(h, th, err, w); h = th < 50 && metas.some(({ m }) => m.slot === 6 && !/scarf|veil/.test(m.name)) ? tiny(true) : q1.length > 36 && crown(q1) > was - 0.05 ? q1 : simp(h, th, err, w, ['Permissive']); } body = simp(body, t, err, w); lods.push(emit(join(join(body, h), lods.length === 0 ? bag : lods.length === 1 ? lo1 : lo2))); }
    lods.push(emit(tiny())); lods.push(emit(tiny(false, true)));
  }
  return { hero, lods };
}

if (typeof self !== 'undefined' && typeof document === 'undefined' && 'postMessage' in self) self.onmessage = async (e: MessageEvent) => {
  const { id, payload } = e.data as { id: number; payload: { base: string; req: LookReq } };
  try {
    const p = await load(payload.base), r = build(p, payload.req), tr: Transferable[] = [];
    for (const m of [r.hero, ...r.lods]) for (const a of Object.values(m)) tr.push((a as Uint8Array).buffer as ArrayBuffer);
    (self as any).postMessage({ id, result: r }, tr);
  } catch (err) { (self as any).postMessage({ id, error: String((err as Error)?.stack ?? err) }); }
};
