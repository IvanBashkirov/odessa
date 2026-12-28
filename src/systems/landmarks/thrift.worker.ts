// Off-thread half of thrift.ts: welds meshes that share a material, cuts them into cells, makes far versions by vertex clustering, bakes shadow casters.
export interface Attr { a: ArrayLike<number>; stride: number; off: number; k: number }
export interface Src {
  pos: Attr; nor?: Attr; uv?: Attr; col?: Attr; index: ArrayLike<number> | null; count: number;
  /** 16 numbers per copy, local → world */
  m: Float32Array; tint?: Float32Array;
  /** batch it is drawn with (−1 = stays as built) and whether its copies stay copies */
  group: number; item: boolean; sizes: number[];
  cast?: { levels: number; two: boolean };
}
/** keep: long thin triangles survive from size × keep metres of length, if wider than `thin` */
export interface Level { size: number; cell: number; keep: number; thin: number }
export interface Group { cell: number; sizes: number[] }
export interface JobIn { src: Src[]; groups: Group[]; levels: Level[] }
/** One multi-draw: `n` entries, each with a box, `q` index ranges (start, count), a matrix id and the size of the thing (∞ = a cell). */
export interface Batch { pos: Float32Array; nor?: Float32Array; uv?: Float32Array; col?: Float32Array; index: Uint32Array; n: number; q: number; ranges: Int32Array; box: Float32Array; mat: Int32Array; size: Float32Array; mats: Float32Array; tints?: Float32Array; /** set by the main thread: lights are drawn however small */ lit?: boolean }
export interface Cast { two: boolean; pos: Float32Array; index: Uint32Array; n: number; ranges: Int32Array; box: Float32Array; level: Uint8Array; at: Int32Array }
export interface JobOut { groups: (Batch | null)[]; cast: Cast[]; before: number }
interface Piece { ranges: [start: number, count: number][]; box: number[]; at: [number, number] }
/** plain vertex arrays; the far versions append to them */
interface Verts { P: number[] | Float32Array; N?: number[] | Float32Array; U?: number[] | Float32Array; C?: number[] | Float32Array; n: number }

/** hash of K-int keys → dense cluster id per vertex */
function cluster(keys: Int32Array, n: number, K: number): { id: Uint32Array; count: number } {
  let cap = 1024; while (cap < n * 2) cap *= 2;
  const table = new Int32Array(cap).fill(-1), id = new Uint32Array(n), mask = cap - 1; let count = 0;
  for (let i = 0; i < n; i++) {
    let h = 0; const o = i * K; for (let k = 0; k < K; k++) h = Math.imul(h ^ keys[o + k], 0x9e3779b1) ^ (h >>> 15);
    h = (h ^ (h >>> 16)) & mask;
    for (;;) { const j = table[h]; if (j < 0) { table[h] = i; id[i] = count++; break; } const p = j * K; let same = true; for (let k = 0; k < K; k++) if (keys[p + k] !== keys[o + k]) { same = false; break; } if (same) { id[i] = id[j]; break; } h = (h + 1) & mask; }
  }
  return { id, count };
}
const read = (t: Attr, i: number, c: number) => t.a[t.off + i * t.stride + c] * t.k;

/** far index list: every position cell shrinks to one corner, all variants included, so the surface stays closed; long thin pieces survive */
function farIndex(V: Verts, idx: Uint32Array, size: number, keep: number, level: number, extra: number[]): Uint32Array {
  const nq = level ? 0.9 : 1.4, cq = [6, 4, 3, 2, 2][level], uq = level > 1 ? 1.5 : 3, P = V.P as Float32Array, { N, U, C } = V;
  const n = V.n, K = 9, key = new Int32Array(n * K), col = (x: number) => Math.round(Math.sqrt(Math.max(0, x)) * cq);
  for (let i = 0; i < n; i++) {
    const o = i * K, t = i * 3; for (let c = 0; c < 3; c++) key[o + c] = Math.floor(P[t + c] / size + 0.31);
    if (N) { const x = N[t], y = N[t + 1], z = N[t + 2];
      if (level > 1) { const X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z); key[o + 3] = X >= Y && X >= Z ? (x > 0 ? 1 : 2) : Y >= Z ? (y > 0 ? 3 : 4) : z > 0 ? 5 : 6; } // six facings are enough far away
      else { key[o + 3] = Math.round(x * nq); key[o + 4] = Math.round(y * nq); key[o + 5] = Math.round(z * nq); } }
    if (U) { key[o + 6] = Math.floor(U[i * 2] * uq); key[o + 7] = Math.floor(U[i * 2 + 1] * uq); }
    if (C) key[o + 8] = col(C[t]) * 4096 + col(C[t + 1]) * 64 + col(C[t + 2]);
  }
  const { id, count } = cluster(key, n, K), best = new Float32Array(count).fill(1e9), rep = new Uint32Array(count);
  // One anchor point per position cell — the corner most faces share — and every variant (normal, uv, colour) is drawn there: with its own
  // vertex if it has one at that corner, else with an appended copy. Faces that met before still meet.
  const pk = new Int32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) pk[i * 3 + c] = key[i * K + c];
  const cell = cluster(pk, n, 3); for (let i = 0; i < n * 3; i++) pk[i] = Math.round(P[i] * 2000); const pt = cluster(pk, n, 3);
  const shared = new Uint32Array(pt.count), seen = new Int32Array(pt.count).fill(-1); for (let i = 0; i < n; i++) if (seen[pt.id[i]] !== id[i]) { seen[pt.id[i]] = id[i]; shared[pt.id[i]]++; }
  const sum = new Float32Array(cell.count * 4), anchor = new Uint32Array(cell.count), rank = new Float32Array(cell.count).fill(-1e9);
  for (let i = 0; i < n; i++) { const o = cell.id[i] * 4; sum[o] += P[i * 3]; sum[o + 1] += P[i * 3 + 1]; sum[o + 2] += P[i * 3 + 2]; sum[o + 3]++; }
  for (let i = 0; i < n; i++) { const c = cell.id[i], o = c * 4, w = sum[o + 3], d = Math.hypot(P[i * 3] - sum[o] / w, P[i * 3 + 1] - sum[o + 1] / w, P[i * 3 + 2] - sum[o + 2] / w), r = shared[pt.id[i]] - d / (size * 2); if (r > rank[c]) { rank[c] = r; anchor[c] = i; } }
  for (let i = 0; i < n; i++) { const c = id[i], d = d2(P, i, anchor[cell.id[i]]); if (d < best[c]) { best[c] = d; rep[c] = i; } }
  for (let i = 0; i < n; i++) if (rep[id[i]] === i && best[id[i]] > 1e-8) { extra.push(anchor[cell.id[i]], i); rep[id[i]] = n + extra.length / 2 - 1; }
  const out = new Uint32Array(idx.length), L = (size * keep) ** 2; // a dropped triangle leaves 0,0,0
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], A = id[a], B = id[b], C = id[c];
    if (A !== B && B !== C && A !== C) { out[t] = rep[A]; out[t + 1] = rep[B]; out[t + 2] = rep[C]; }
    else if (longest(P, a, b, c) > L && width(P, a, b, c) > size * 0.2) { out[t] = a; out[t + 1] = b; out[t + 2] = c; }
  }
  return out;
}
const d2 = (P: Float32Array, a: number, b: number) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
const longest = (P: Float32Array, a: number, b: number, c: number) => Math.max(d2(P, a, b), d2(P, b, c), d2(P, c, a));

const width = (P: Float32Array, a: number, b: number, c: number) => {
  a *= 3; b *= 3; c *= 3; const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2];
  return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) / Math.sqrt(longest(P, a / 3, b / 3, c / 3));
};

/** sort triangles of several index lists into square cells of the XZ plane; cell membership comes from the first list */
function split(P: Float32Array, lists: Uint32Array[], cell: number): { index: Uint32Array; pieces: Piece[] } {
  const L0 = lists[0], nt = L0.length / 3, of = new Uint32Array(nt), ids = new Map<number, number>(), box: number[][] = [], at: [number, number][] = [];
  for (let t = 0; t < nt; t++) {
    const a = L0[t * 3] * 3, b = L0[t * 3 + 1] * 3, c = L0[t * 3 + 2] * 3;
    const cx = cell ? Math.floor((P[a] + P[b] + P[c]) / 3 / cell) : 0, cz = cell ? Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / cell) : 0, k = cx * 65536 + cz;
    let q = ids.get(k); if (q === undefined) { ids.set(k, (q = box.length)); at.push([cx, cz]); box.push([1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); }
    of[t] = q; const x = box[q]; for (const v of [a, b, c]) for (let i = 0; i < 3; i++) { if (P[v + i] < x[i]) x[i] = P[v + i]; if (P[v + i] > x[i + 3]) x[i + 3] = P[v + i]; }
  }
  const pieces: Piece[] = box.map((b, i) => ({ box: b, at: at[i], ranges: [] })), cnt = lists.map(() => new Uint32Array(box.length)); let total = 0;
  const live = (l: Uint32Array, t: number) => l[t * 3] !== l[t * 3 + 1] || l[t * 3] !== l[t * 3 + 2];
  lists.forEach((l, i) => { for (let t = 0; t < nt; t++) if (live(l, t)) cnt[i][of[t]]++; for (let q = 0; q < box.length; q++) { pieces[q].ranges.push([total, cnt[i][q] * 3]); total += cnt[i][q] * 3; } });
  const index = new Uint32Array(total);
  lists.forEach((l, i) => { const at = pieces.map((p) => p.ranges[i][0]); for (let t = 0; t < nt; t++) if (live(l, t)) { const q = of[t]; index[at[q]++] = l[t * 3]; index[at[q]++] = l[t * 3 + 1]; index[at[q]++] = l[t * 3 + 2]; } });
  return { index, pieces };
}

const invDet = (e: ArrayLike<number>, q: number) => e[q] * (e[q + 5] * e[q + 10] - e[q + 6] * e[q + 9]) - e[q + 4] * (e[q + 1] * e[q + 10] - e[q + 2] * e[q + 9]) + e[q + 8] * (e[q + 1] * e[q + 6] - e[q + 2] * e[q + 5]) < 0;
const KEEP = [8, 8, 10, 12, 14];
/** far versions of one block of vertices: returns the grown block and one index list per size, all relative to the block */
function grow(V: Verts, idx: Uint32Array, sizes: number[]): { V: Verts; lists: Uint32Array[] } {
  const extra: number[] = [], lists = [idx, ...sizes.map((s, q) => farIndex(V, idx, s, KEEP[q], q, extra))], e = extra.length / 2; if (!e) return { V, lists };
  const more = (a: any, w: number, from: number) => { if (!a) return undefined; const o = new Float32Array((V.n + e) * w); o.set(a); for (let i = 0; i < e; i++) for (let c = 0; c < w; c++) o[(V.n + i) * w + c] = a[extra[i * 2 + from] * w + c]; return o; };
  return { V: { P: more(V.P, 3, 0)!, N: more(V.N, 3, 1), U: more(V.U, 2, 1), C: more(V.C, 3, 1), n: V.n + e }, lists };
}

function run(job: JobIn): JobOut {
  let before = 0;
  const local = job.src.map((m) => { const P = new Float32Array(m.count * 3); for (let i = 0; i < m.count; i++) for (let c = 0; c < 3; c++) P[i * 3 + c] = read(m.pos, i, c); return P; });
  const index = job.src.map((m) => { if (m.index) return Uint32Array.from(m.index); const a = new Uint32Array(m.count - (m.count % 3)); for (let i = 0; i < a.length; i++) a[i] = i; return a; });
  const raw = (m: Src, i: number): Verts => { const f = (t: Attr | undefined, w: number) => { if (!t) return undefined; const o = new Float32Array(m.count * w); for (let v = 0; v < m.count; v++) for (let c = 0; c < w; c++) o[v * w + c] = read(t, v, c); return o; }; return { P: local[i], N: f(m.nor, 3), U: f(m.uv, 2), C: f(m.col, 3), n: m.count }; };
  // ── main view
  const groups = job.groups.map((g, gi): Batch | null => {
    const mine = job.src.map((_, i) => i).filter((i) => job.src[i].group === gi); if (!mine.length) return null;
    const blocks: Verts[] = [], idx: Uint32Array[] = [], ent: { r: [number, number][]; box: number[]; mat: number; size: number }[] = [], mats: number[] = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], tints: number[] = [1, 1, 1]; let nv = 0, ni = 0, tinted = false;
    const put = (V: Verts, list: Uint32Array) => { const o = new Uint32Array(list.length); for (let i = 0; i < o.length; i++) o[i] = list[i] + nv; blocks.push(V); idx.push(o); const at = ni; nv += V.n; ni += o.length; return at; };
    const flat = mine.filter((i) => !job.src[i].item);
    if (flat.length) {
      let n = 0, k = 0; for (const i of flat) { const c = job.src[i].m.length / 16; n += job.src[i].count * c; k += index[i].length * c; }
      const f = job.src[flat[0]], P = new Float32Array(n * 3), N = f.nor && new Float32Array(n * 3), U = f.uv && new Float32Array(n * 2), C = f.col && new Float32Array(n * 3), I = new Uint32Array(k); let v = 0, w = 0;
      for (const i of flat) { const m = job.src[i], V = raw(m, i), e = m.m; for (let q = 0, z = 0; q < e.length; q += 16, z += 3) {
        const base = v, flip = invDet(e, q), sg = flip ? -1 : 1;
        // cofactors: normals stay right under uneven scale
        const c0 = [e[q + 5] * e[q + 10] - e[q + 6] * e[q + 9], e[q + 6] * e[q + 8] - e[q + 4] * e[q + 10], e[q + 4] * e[q + 9] - e[q + 5] * e[q + 8]], c1 = [e[q + 9] * e[q + 2] - e[q + 10] * e[q + 1], e[q + 10] * e[q] - e[q + 8] * e[q + 2], e[q + 8] * e[q + 1] - e[q + 9] * e[q]], c2 = [e[q + 1] * e[q + 6] - e[q + 2] * e[q + 5], e[q + 2] * e[q + 4] - e[q] * e[q + 6], e[q] * e[q + 5] - e[q + 1] * e[q + 4]];
        for (let t = 0; t < V.n; t++, v++) { const o = t * 3, d = v * 3, x = V.P[o], y = V.P[o + 1], zz = V.P[o + 2];
          for (let c = 0; c < 3; c++) P[d + c] = e[q + c] * x + e[q + 4 + c] * y + e[q + 8 + c] * zz + e[q + 12 + c];
          if (N) { const a = V.N![o], b = V.N![o + 1], g2 = V.N![o + 2], X = (c0[0] * a + c1[0] * b + c2[0] * g2) * sg, Y = (c0[1] * a + c1[1] * b + c2[1] * g2) * sg, Z = (c0[2] * a + c1[2] * b + c2[2] * g2) * sg, l = Math.hypot(X, Y, Z) || 1; N[d] = X / l; N[d + 1] = Y / l; N[d + 2] = Z / l; }
          if (U) { U[v * 2] = V.U![t * 2]; U[v * 2 + 1] = V.U![t * 2 + 1]; }
          if (C) for (let c = 0; c < 3; c++) C[d + c] = V.C![o + c] * (m.tint ? m.tint[z + c] : 1); }
        const ix = index[i]; for (let t = 0; t < ix.length; t += 3) { I[w++] = base + ix[t]; I[w++] = base + ix[t + (flip ? 2 : 1)]; I[w++] = base + ix[t + (flip ? 1 : 2)]; }
      } }
      const G = grow({ P, N, U, C, n }, I, g.sizes), s = split(G.V.P as Float32Array, G.lists, g.cell), at = put(G.V, s.index);
      for (const p of s.pieces) ent.push({ r: p.ranges.map(([a, b]) => [a + at, b]), box: p.box, mat: 0, size: 1e9 });
    }
    for (const i of mine) { const m = job.src[i]; if (!m.item) continue;
      const make = (flip: boolean) => { let ix = index[i]; if (flip) { ix = ix.slice(); for (let t = 0; t < ix.length; t += 3) { const x = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = x; } } const G = grow(raw(m, i), ix, m.sizes), s = split(G.V.P as Float32Array, G.lists, 0), at = put(G.V, s.index); return { r: s.pieces[0].ranges.map(([a, b]) => [a + at, b] as [number, number]), box: s.pieces[0].box }; };
      const kinds: (ReturnType<typeof make> | null)[] = [null, null];
      for (let q = 0; q < m.m.length; q += 16) { const e = m.m, fl = invDet(e, q) ? 1 : 0, kd = (kinds[fl] ??= make(!!fl)), b = kd.box, box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        for (let c = 0; c < 8; c++) { const x = b[c & 1 ? 3 : 0], y = b[c & 2 ? 4 : 1], z = b[c & 4 ? 5 : 2]; for (let a = 0; a < 3; a++) { const v = e[q + a] * x + e[q + 4 + a] * y + e[q + 8 + a] * z + e[q + 12 + a]; if (v < box[a]) box[a] = v; if (v > box[a + 3]) box[a + 3] = v; } }
        ent.push({ r: kd.r, box, mat: mats.length / 16, size: Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) }); for (let a = 0; a < 16; a++) mats.push(e[q + a]);
        if (m.tint) { tinted = true; tints.push(m.tint[q / 16 * 3], m.tint[q / 16 * 3 + 1], m.tint[q / 16 * 3 + 2]); } else tints.push(1, 1, 1); } }
    const cat = (k: 'P' | 'N' | 'U' | 'C', w: number) => { if (!blocks[0][k]) return undefined; const o = new Float32Array(nv * w); let at = 0; for (const b of blocks) { o.set(b[k] as Float32Array, at); at += b.n * w; } return o; };
    const all = new Uint32Array(ni); { let at = 0; for (const x of idx) { all.set(x, at); at += x.length; } }
    const Q = Math.max(...ent.map((x) => x.r.length)), ranges = new Int32Array(ent.length * Q * 2), box = new Float32Array(ent.length * 6);
    ent.forEach((x, i) => { box.set(x.box, i * 6); for (let q = 0; q < Q; q++) ranges.set(x.r[Math.min(q, x.r.length - 1)], (i * Q + q) * 2); });
    return { pos: cat('P', 3)!, nor: cat('N', 3), uv: cat('U', 2), col: cat('C', 3), index: all, n: ent.length, q: Q, ranges, box, mat: Int32Array.from(ent, (x) => x.mat), size: Float32Array.from(ent, (x) => x.size), mats: Float32Array.from(mats), tints: tinted ? Float32Array.from(tints) : undefined };
  });
  // ── casters: all materials of one sidedness together, all levels in one buffer, in world space
  job.src.forEach((m, i) => { if (m.cast) before += (index[i].length / 3) * (m.m.length / 16); });
  const cast: Cast[] = [];
  for (const two of [false, true]) { const parts: { pos: Float32Array; index: Uint32Array; pieces: Piece[]; level: number }[] = []; job.levels.forEach((lv, level) => {
    const src = job.src.map((_, i) => i).filter((i) => { const c = job.src[i].cast; return c && c.two === two && c.levels & (1 << level); }); if (!src.length) return;
    let nv = 0, ni = 0; for (const i of src) { const c = job.src[i].m.length / 16; nv += job.src[i].count * c; ni += index[i].length * c; }
    const P = new Float32Array(nv * 3), I = new Uint32Array(ni); let v = 0, w = 0;
    for (const i of src) { const p = local[i], ix = index[i], e = job.src[i].m; for (let q = 0; q < e.length; q += 16) {
      const flip = invDet(e, q), base = v;
      for (let k = 0; k < p.length; k += 3, v++) for (let c = 0; c < 3; c++) P[v * 3 + c] = e[q + c] * p[k] + e[q + 4 + c] * p[k + 1] + e[q + 8 + c] * p[k + 2] + e[q + 12 + c];
      for (let k = 0; k < ix.length; k += 3) { I[w++] = base + ix[k]; I[w++] = base + ix[k + (flip ? 2 : 1)]; I[w++] = base + ix[k + (flip ? 1 : 2)]; }
    } }
    const key = new Int32Array(nv * 3); for (let i = 0; i < nv * 3; i++) key[i] = Math.floor(P[i] / lv.size + 0.31);
    const { id, count } = cluster(key, nv, 3), sum = new Float64Array(count * 4); for (let i = 0; i < nv; i++) { const o = id[i] * 4; sum[o] += P[i * 3]; sum[o + 1] += P[i * 3 + 1]; sum[o + 2] += P[i * 3 + 2]; sum[o + 3]++; }
    // clusters first, then the few original vertices that long thin triangles still need
    const extra = new Map<number, number>(), pos: number[] = [], used = new Int32Array(count).fill(-1), out: number[] = [], L = (lv.size * lv.keep) ** 2;
    const cl = (c: number) => { if (used[c] < 0) { used[c] = pos.length / 3; const o = c * 4; pos.push(sum[o] / sum[o + 3], sum[o + 1] / sum[o + 3], sum[o + 2] / sum[o + 3]); } return used[c]; };
    const own = (i: number) => { let q = extra.get(i); if (q === undefined) { extra.set(i, (q = pos.length / 3)); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } return q; };
    for (let t = 0; t < ni; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], A = id[a], B = id[b], C = id[c]; if (A !== B && B !== C && A !== C) out.push(cl(A), cl(B), cl(C)); else if (longest(P, a, b, c) > L && width(P, a, b, c) > lv.thin) out.push(own(a), own(b), own(c)); }
    if (!out.length) return;
    const fp = Float32Array.from(pos), s = split(fp, [Uint32Array.from(out)], lv.cell); parts.push({ level, pos: fp, ...s });
  });
    if (!parts.length) continue;
    let nv = 0, ni = 0, n = 0; for (const p of parts) { nv += p.pos.length; ni += p.index.length; n += p.pieces.length; }
    const c: Cast = { two, pos: new Float32Array(nv), index: new Uint32Array(ni), n, ranges: new Int32Array(n * 2), box: new Float32Array(n * 6), level: new Uint8Array(n), at: new Int32Array(n * 2) }; let a = 0, b = 0, k = 0;
    for (const p of parts) { c.pos.set(p.pos, a); for (let i = 0; i < p.index.length; i++) c.index[b + i] = p.index[i] + a / 3; for (const x of p.pieces) { c.ranges[k * 2] = x.ranges[0][0] + b; c.ranges[k * 2 + 1] = x.ranges[0][1]; c.box.set(x.box, k * 6); c.level[k] = p.level; c.at.set(x.at, k * 2); k++; } a += p.pos.length; b += p.index.length; }
    cast.push(c);
  }
  return { groups, cast, before };
}

self.onmessage = (e: MessageEvent) => {
  const { id, payload } = e.data;
  try { const r = run(payload as JobIn), t: Transferable[] = []; for (const o of [...r.groups, ...r.cast]) if (o) for (const v of Object.values(o)) if (ArrayBuffer.isView(v)) t.push(v.buffer as ArrayBuffer); (self as any).postMessage({ id, result: r }, t); } catch (err) { (self as any).postMessage({ id, error: String((err as Error)?.stack || err) }); }
};
