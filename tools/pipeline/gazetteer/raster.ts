// Label raster + topology-preserving vectoriser used by the district builder.
import { WORLD_BOUNDS } from '../../../src/shared/coords.ts';
export const CELL = 6;
export const COLS = Math.ceil((WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX) / CELL);
export const ROWS = Math.ceil((WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ) / CELL);
export const N = COLS * ROWS;
export const colOf = (x: number) => Math.floor((x - WORLD_BOUNDS.minX) / CELL);
export const rowOf = (z: number) => Math.floor((z - WORLD_BOUNDS.minZ) / CELL);
export const cx = (c: number) => WORLD_BOUNDS.minX + (c + 0.5) * CELL;
export const cz = (r: number) => WORLD_BOUNDS.minZ + (r + 0.5) * CELL;

/** visit cells whose centre lies inside the rings (even-odd) */
export function fillRings(rings: ArrayLike<number>[], visit: (i: number) => void) {
  let minZ = Infinity, maxZ = -Infinity;
  for (const r of rings) for (let i = 1; i < r.length; i += 2) { minZ = Math.min(minZ, r[i]); maxZ = Math.max(maxZ, r[i]); }
  const r0 = Math.max(0, rowOf(minZ)), r1 = Math.min(ROWS - 1, rowOf(maxZ));
  const xs: number[] = [];
  for (let row = r0; row <= r1; row++) {
    const z = cz(row); xs.length = 0;
    for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if ((r[i + 1] > z) !== (r[j + 1] > z)) xs.push(((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]);
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(0, Math.ceil((xs[k] - WORLD_BOUNDS.minX) / CELL - 0.5));
      const b = Math.min(COLS - 1, Math.floor((xs[k + 1] - WORLD_BOUNDS.minX) / CELL - 0.5));
      for (let c = a; c <= b; c++) visit(row * COLS + c);
    }
  }
}
/** 4-connected line so a 4-neighbour flood fill cannot leak through */
export function drawLine(p: ArrayLike<number>, visit: (i: number) => void) {
  for (let i = 2; i < p.length; i += 2) {
    let c = colOf(p[i - 2]), r = rowOf(p[i - 1]);
    const c1 = colOf(p[i]), r1 = rowOf(p[i + 1]);
    const dx = Math.abs(c1 - c), dy = Math.abs(r1 - r), sx = c1 > c ? 1 : -1, sy = r1 > r ? 1 : -1;
    let ix = 0, iy = 0;
    const put = () => { if (c >= 0 && r >= 0 && c < COLS && r < ROWS) visit(r * COLS + c); };
    put();
    while (ix < dx || iy < dy) {
      if ((0.5 + ix) * dy < (0.5 + iy) * dx) { c += sx; ix++; } else { r += sy; iy++; }
      put();
    }
  }
}

export interface Region { label: number; cells: number; outer: number[]; holes: number[][] }

function simplify(pts: number[], tol: number): number[] {
  const n = pts.length / 2;
  if (n < 3) return pts;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = pts[a * 2], az = pts[a * 2 + 1], bx = pts[b * 2], bz = pts[b * 2 + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    let best = -1, bd = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i * 2] - ax, pz = pts[i * 2 + 1] - az;
      let t = l2 ? (px * dx + pz * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - dx * t, ez = pz - dz * t, d = ex * ex + ez * ez;
      if (d > bd) { bd = d; best = i; }
    }
    if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1]);
  return out;
}

/** connected components (4-neighbour) of a label raster */
export function components(label: Int16Array) {
  const comp = new Int32Array(N).fill(-1);
  const info: { label: number; cells: number; start: number }[] = [];
  const stack = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    if (comp[s] >= 0) continue;
    const id = info.length, L = label[s];
    let sp = 0, cells = 0; stack[sp++] = s; comp[s] = id;
    while (sp) {
      const i = stack[--sp]; cells++;
      const c = i % COLS;
      if (c > 0 && comp[i - 1] < 0 && label[i - 1] === L) { comp[i - 1] = id; stack[sp++] = i - 1; }
      if (c < COLS - 1 && comp[i + 1] < 0 && label[i + 1] === L) { comp[i + 1] = id; stack[sp++] = i + 1; }
      if (i >= COLS && comp[i - COLS] < 0 && label[i - COLS] === L) { comp[i - COLS] = id; stack[sp++] = i - COLS; }
      if (i < N - COLS && comp[i + COLS] < 0 && label[i + COLS] === L) { comp[i + COLS] = id; stack[sp++] = i + COLS; }
    }
    info.push({ label: L, cells, start: s });
  }
  return { comp, info };
}

/** Vectorise; shared borders are simplified once, so neighbours stay gap- and overlap-free. */
export function vectorise(label: Int16Array, tol: number): Region[] {
  const { comp, info } = components(label);
  const W1 = COLS + 1;
  const at = (c: number, r: number) => (c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : comp[r * COLS + c]);
  const degree = (v: number) => {
    const c = v % W1, r = (v / W1) | 0;
    const a = at(c - 1, r - 1), b = at(c, r - 1), d = at(c, r), e = at(c - 1, r);
    return (a !== b ? 1 : 0) + (b !== d ? 1 : 0) + (d !== e ? 1 : 0) + (e !== a ? 1 : 0);
  };
  const px = (v: number) => WORLD_BOUNDS.minX + (v % W1) * CELL, pz = (v: number) => WORLD_BOUNDS.minZ + ((v / W1) | 0) * CELL;
  const cache = new Map<string, number[]>();
  const chain = (vs: number[]): number[] => { // open chain of corners -> simplified xy, orientation independent
    const a = vs[0], b = vs[vs.length - 1];
    const rev = a > b || (a === b && vs[1] > vs[vs.length - 2]);
    const v = rev ? vs.slice().reverse() : vs;
    const key = v[0] + '_' + v[1] + '_' + v[v.length - 1];
    let s = cache.get(key);
    if (!s) { const p: number[] = []; for (const q of v) p.push(px(q), pz(q)); s = simplify(p, tol); cache.set(key, s); }
    if (!rev) return s;
    const o: number[] = []; for (let i = s.length - 2; i >= 0; i -= 2) o.push(s[i], s[i + 1]); return o;
  };
  // directed edges with the region on the right-hand side (clockwise on screen): dir 0=E 1=S 2=W 3=N
  const regions: Region[] = info.map((k) => ({ label: k.label, cells: k.cells, outer: [], holes: [] }));
  const seenTop = new Uint8Array(N); // top edge of a cell already traced
  const dc = [1, 0, -1, 0], dr = [0, 1, 0, -1];
  for (let i0 = 0; i0 < N; i0++) {
    const c0 = i0 % COLS, r0 = (i0 / COLS) | 0, id = comp[i0];
    if (seenTop[i0] || at(c0, r0 - 1) === id) continue;
    // trace from the top-left corner of the cell heading east
    let c = c0, r = r0, d = 0; const vs: number[] = [];
    do {
      vs.push(r * W1 + c);
      if (d === 0) seenTop[r * COLS + c] = 1;
      c += dc[d]; r += dr[d];
      // cells ahead-right and ahead-left of the travel direction
      const [rc, rr, lc, lr] = d === 0 ? [c, r, c, r - 1] : d === 1 ? [c - 1, r, c, r] : d === 2 ? [c - 1, r - 1, c - 1, r] : [c, r - 1, c - 1, r - 1];
      if (at(rc, rr) !== id) d = (d + 1) % 4; else if (at(lc, lr) === id) d = (d + 3) % 4;
    } while (!(c === c0 && r === r0 && d === 0));
    // split at junctions
    const n = vs.length, nodes: number[] = [];
    for (let k = 0; k < n; k++) if (degree(vs[k]) !== 2) nodes.push(k);
    if (!nodes.length) { let m = 0; for (let k = 1; k < n; k++) if (vs[k] < vs[m]) m = k; nodes.push(m, (m + (n >> 1)) % n); nodes.sort((a, b) => a - b);
      // canonical second anchor: farthest corner from the first
      const base = m; let far = m, fd = -1; for (let k = 0; k < n; k++) { const q = (px(vs[k]) - px(vs[base])) ** 2 + (pz(vs[k]) - pz(vs[base])) ** 2; if (q > fd || (q === fd && vs[k] < vs[far])) { fd = q; far = k; } }
      nodes.length = 0; nodes.push(...[base, far].sort((a, b) => a - b)); }
    const ring: number[] = [];
    for (let k = 0; k < nodes.length; k++) {
      const a = nodes[k], b = nodes[(k + 1) % nodes.length], seg: number[] = [vs[a]];
      for (let j = a; ; ) { j = (j + 1) % n; seg.push(vs[j]); if (j === b) break; }
      const s = chain(seg); for (let q = 0; q < s.length - 2; q++) ring.push(s[q]);
    }
    if (ring.length < 6) continue;
    let A = 0; for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) A += px(vs[j]) * pz(vs[i]) - px(vs[i]) * pz(vs[j]);
    if (A > 0) regions[id].outer = ring; else regions[id].holes.push(ring);
  }
  return regions.filter((q) => q.outer.length);
}
