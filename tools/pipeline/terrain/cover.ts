// Ground-cover classes at 2 m (RLE tiles of 1024 m) + 8 m overview.
import { G, CELL, fillRings, nearLine, blur, smooth01 } from './grid.ts';
import { loadOsm, toPolygons, project, type OsmElement, type OsmWay } from '../../lib/osm.ts';
import { ringOf, type Edit } from './edits.ts';
import { COVER, COVER_NAMES as C } from '../../../src/systems/terrain/classes.ts';

export const TILE = 1024;
interface In {
  h: Float32Array; land: Uint8Array; inland: Int32Array; bodies: { kind: string; level: number }[]; dSea: Float32Array; dBeach: Float32Array; dKuy: Float32Array; dInl: Float32Array;
  quay: (i: number) => boolean; inPort: Uint8Array; wildAt: (x: number, z: number) => number; edits: Edit[]; write: (f: string, b: Uint8Array | string) => void; log: (s: string) => void;
}
const area = (r: number[]) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(a / 2); };
const hash2 = (x: number, y: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x: number, y: number) => { const a = Math.floor(x), b = Math.floor(y), u = smooth01(x - a), v = smooth01(y - b); return (hash2(a, b) * (1 - u) + hash2(a + 1, b) * u) * (1 - v) + (hash2(a, b + 1) * (1 - u) + hash2(a + 1, b + 1) * u) * v; };

export function buildCover(I: In) {
  const { h, land, inland, log } = I, K = 2, cols = (G.maxX - G.minX) / K, rows = (G.maxZ - G.minZ) / K, F = CELL / K;
  // ── urban default from building density
  const dens = new Float32Array(G.n), small = new Float32Array(G.n), footprints: number[][] = [];
  for (const e of loadOsm('buildings')) {
    const t = e.tags ?? {}; if (!t.building) continue;
    const lv = parseFloat(t['building:levels']) || 0;
    for (const p of toPolygons(e)) {
      const a = area(p.outer); if (a > 400) footprints.push(p.outer);
      const c = Math.round((p.outer[0] - G.minX) / CELL), r = Math.round((p.outer[1] - G.minZ) / CELL);
      if (c < 0 || r < 0 || c >= G.cols || r >= G.rows) continue;
      const i = r * G.cols + c; dens[i] += a / 64;
      if (a < 260 && lv <= 2 && !/garage|industrial|commercial|retail|service/.test(t.building)) small[i] += a / 64;
    }
  }
  const D = blur(dens, 60), S = blur(small, 60);
  const base = new Uint8Array(G.n), old = new Uint8Array(G.n); // old = the historic centre: its enclosed yards belong to the courtyards layer
  const centreX = 0, centreZ = 1200;
  for (let i = 0; i < G.n; i++) {
    const x = G.minX + (i % G.cols) * CELL, z = G.minZ + Math.floor(i / G.cols) * CELL;
    const historic = Math.hypot(x - centreX, z - centreZ) < 2300;
    old[i] = historic ? 1 : 0;
    base[i] = D[i] > 0.05 ? (historic ? C.earth : S[i] > D[i] * 0.45 ? C.garden : C.yard) : C.steppe;
  }
  // ── 2 m raster
  const R = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) R[r * cols + c] = base[Math.min(G.rows - 1, (r / F + 0.5) | 0) * G.cols + Math.min(G.cols - 1, (c / F + 0.5) | 0)];
  const paint = (els: OsmElement[], pick: (t: Record<string, string>) => number | undefined, when?: (cur: number) => boolean) => {
    for (const e of els) {
      const t = e.tags; if (!t) continue; const v = pick(t); if (v === undefined) continue;
      for (const p of toPolygons(e)) fillRings([p.outer, ...p.holes], when ? (i) => { if (when(R[i])) R[i] = v; } : (i) => { R[i] = v; }, K, cols, rows);
    }
  };
  const A = loadOsm('areas');
  const green = new Uint8Array(cols * rows); // mapped parks, grass, gardens
  for (const e of A) { const t = e.tags; if (t && (t.landuse === 'grass' || /^(park|garden)$/.test(t.leisure ?? ''))) for (const p of toPolygons(e)) fillRings([p.outer, ...p.holes], (i) => { green[i] = 1; }, K, cols, rows); }
  // biggest-to-smallest groups
  paint(A, (t) => (t.landuse === 'farmland' || t.landuse === 'vineyard' || t.landuse === 'orchard' || t.landuse === 'greenhouse_horticulture' ? C.farmland : undefined));
  paint(A, (t) => (t.landuse === 'residential' ? C.yard : undefined), (c) => c === C.steppe);
  paint(A, (t) => (t.landuse === 'allotments' ? C.garden : undefined));
  paint(A, (t) => (/^(industrial|port|harbour|depot)$/.test(t.landuse ?? '') || t.industrial === 'port' ? C.concrete : undefined));
  paint(A, (t) => (/^(commercial|retail|garages|education|religious)$/.test(t.landuse ?? '') ? C.earth : undefined));
  paint(A, (t) => (t.landuse === 'railway' ? C.ballast : t.landuse === 'construction' || t.landuse === 'brownfield' || t.landuse === 'landfill' || t.landuse === 'quarry' ? C.construction : t.landuse === 'military' ? C.steppe : undefined));
  paint(A, (t) => (/^(meadow|recreation_ground)$/.test(t.landuse ?? '') || /^(heath|grassland)$/.test(t.natural ?? '') ? C.steppe : undefined));
  paint(A, (t) => (/^(kindergarten|school|hospital|university|college)$/.test(t.amenity ?? '') || t.leisure === 'resort' || t.tourism === 'camp_site' ? C.meadow : undefined));
  paint(A, (t) => (/^(park|nature_reserve|golf_course)$/.test(t.leisure ?? '') || t.landuse === 'village_green' ? C.meadow : undefined));
  paint(A, (t) => (t.landuse === 'cemetery' || t.amenity === 'grave_yard' ? C.cemetery : undefined));
  paint(A, (t) => (/^(wood|scrub)$/.test(t.natural ?? '') || t.landuse === 'forest' ? C.forest : undefined));
  paint(A, (t) => (t.landuse === 'grass' || t.leisure === 'garden' || t.landuse === 'flowerbed' || t.landuse === 'greenery' ? C.lawn : undefined));
  paint(A, (t) => (t.natural === 'wetland' ? (/reed/.test(t.wetland ?? '') ? C.meadow : C.salt_mud) : t.natural === 'mud' ? C.salt_mud : undefined));
  paint(A, (t) => {
    if (t.leisure === 'pitch') return /grass/.test(t.surface ?? '') && t.surface !== 'artificial_turf' ? C.lawn : /sand/.test(t.surface ?? '') || t.sport === 'beachvolleyball' ? C.sand : t.surface === 'asphalt' || t.surface === 'concrete' ? C.concrete : t.sport === 'soccer' ? C.lawn : undefined;
    if (t.leisure === 'playground') return C.earth;
    if (t.amenity === 'parking') return C.concrete;
    return undefined;
  });
  // industrial yards are only paved where things stand; far from buildings they go to weeds
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c; if (R[i] !== C.concrete) continue;
    const g = ((r / F) | 0) * G.cols + ((c / F) | 0);
    if (!I.inPort[g] && vnoise(c / 14, r / 14) * 0.6 + vnoise(c / 5, r / 5) * 0.4 > 0.42 + Math.min(0.5, D[g] * 2.2)) R[i] = vnoise(c / 9 + 50, r / 9) > 0.5 ? C.steppe : C.earth;
  }
  // courtyards of parks/schools: worn earth patches; private yards: grass + paths
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, v = R[i];
    if (v === C.earth) { if (vnoise(c / 8, r / 8) * 0.55 + vnoise(c / 3, r / 3) * 0.45 > 0.64) R[i] = C.meadow; }
    else if (v === C.meadow) { const n = vnoise(c / 13 + 9, r / 13) * 0.7 + vnoise(c / 4, r / 4) * 0.3; if (n > 0.68) R[i] = C.earth; else if (n < 0.3) R[i] = C.lawn; }
  }
  for (const e of loadOsm('rail') as OsmWay[]) {
    const t = e.tags ?? {}; if (e.type !== 'way' || !e.geometry || !/^(rail|disused|narrow_gauge)$/.test(t.railway ?? '') || t.tunnel || t.bridge) continue;
    nearLine(project(e.geometry), 3.4, (i) => { R[i] = C.ballast; }, K, cols, rows);
  }
  // beaches
  paint(A, (t) => (t.natural === 'beach' || t.natural === 'sand' ? (/^(pebbles|shingle|gravel)/.test(t.surface ?? '') ? C.rock : C.sand) : undefined));
  // ── shore, slope and water, from the 8 m fields (bilinear)
  const { cols: gc, rows: gr } = G;
  const paved = (c: number, r: number) => (vnoise(c / 26 + 7, r / 26) * 0.7 + vnoise(c / 7, r / 7) * 0.3 > 0.62 ? C.concrete : C.yard_paved);
  const bil = (a: Float32Array, c: number, r: number) => { const x = Math.min(gc - 1.001, c / F), y = Math.min(gr - 1.001, r / F), c0 = x | 0, r0 = y | 0, u = x - c0, v = y - r0, i = r0 * gc + c0; return (a[i] * (1 - u) + a[i + 1] * u) * (1 - v) + (a[i + gc] * (1 - u) + a[i + gc + 1] * u) * v; };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, gi = Math.min(gr - 1, (r / F + 0.5) | 0) * gc + Math.min(gc - 1, (c / F + 0.5) | 0);
    if (inland[gi] >= 0) { R[i] = I.bodies[inland[gi]].kind === 'liman' ? C.salt_mud : C.seabed; continue; }
    if (!land[gi]) { R[i] = C.seabed; continue; }
    const q = I.quay(gi);
    if (q && I.dSea[gi] < 60 && R[i] !== C.ballast) { R[i] = paved(c, r); continue; }
    if (I.dKuy[gi] < 260) { const d = I.dKuy[gi] / 260 + (vnoise(c / 30, r / 30) - 0.5) * 0.8; if (d < 0.55 && R[i] !== C.earth) R[i] = C.salt_mud; }
    else if (I.dInl[gi] < 14 && R[i] === C.steppe) R[i] = C.meadow;
    const y = bil(h, c, r), n = vnoise(c / 6, r / 6) * 0.65 + vnoise(c / 2.3, r / 2.3) * 0.35;
    if (!q && I.dSea[gi] < 30) {
      if (y < 0.62 + n * 0.35) { R[i] = I.dBeach[gi] < 30 ? C.sand_wet : I.dSea[gi] < 10 ? C.rock : C.sand_wet; continue; }
      if (I.dBeach[gi] < 16 && y < 2.4 && R[i] !== C.concrete) { R[i] = C.sand; continue; }
      if (y < 1.6 + n) { R[i] = n > 0.5 ? C.sand : C.rock; continue; }
    }
    const sx = (bil(h, c + F, r) - bil(h, c - F < 0 ? 0 : c - F, r)) / (2 * CELL), sz = (bil(h, c, r + F) - bil(h, c, r - F < 0 ? 0 : r - F)) / (2 * CELL), s = Math.hypot(sx, sz);
    if (I.inPort[gi]) {
      // terminals and yards are paved: asphalt with concrete aprons; only banks and mapped greens stay green
      const v = R[i];
      if (s > 0.35 && v !== C.concrete) R[i] = C.meadow;
      else if (y < 9 && (v === C.concrete || v === C.earth || v === C.yard || v === C.steppe || v === C.garden || v === C.construction || (v === C.meadow && !green[i])))
        R[i] = paved(c, r);
    }
    else if (I.dSea[gi] < 420) {
      const w = I.wildAt(G.minX + c * K, G.minZ + r * K);
      if (s > 0.42 - 0.17 * w + n * 0.3 && R[i] !== C.concrete) R[i] = C.clay_cliff;
      else if (s > 0.17 && (R[i] === C.earth || R[i] === C.yard || R[i] === C.garden || R[i] === C.concrete)) R[i] = n > 0.55 ? C.steppe : C.meadow;
    } else if (s > 0.5 + n * 0.3) R[i] = C.clay_cliff;
    else if (s > 0.2 && (R[i] === C.earth || R[i] === C.yard || R[i] === C.concrete)) R[i] = C.steppe;
  }
  const edited = new Set<number>(), lawnEdit = (i: number) => edited.has(i);
  for (const e of I.edits) if (e.op === 'cover' && e.ring && e.cover) { const v = COVER.findIndex((k) => k.name === e.cover); if (v < 0) console.warn(`[edits] unknown cover ${e.cover}`); else fillRings([ringOf(e)], (i) => { R[i] = v; if (v === C.lawn) edited.add(i); }, K, cols, rows); }

  // formal lawns: flat grass in the centre is mown short (the squares, the boulevard, the Opera); elsewhere `lawn` stays rougher
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c; if (R[i] !== C.lawn || !green[i] && !lawnEdit(i)) continue;
    const g = Math.min(gr - 1, (r / F + 0.5) | 0) * gc + Math.min(gc - 1, (c / F + 0.5) | 0); if (!old[g]) continue;
    const s = Math.hypot(h[Math.min(G.n - 1, g + 1)] - h[Math.max(0, g - 1)], h[Math.min(G.n - 1, g + gc)] - h[Math.max(0, g - gc)]) / 16; if (s < 0.12) R[i] = C.lawn_mown;
  }
  { // the lawn runs one cell under its kerb, so no strip of the neighbouring ground shows inside it (the paving lies on top)
    const add: number[] = [];
    for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) { const i = r * cols + c, v = R[i]; if ((v === C.concrete || v === C.earth) && (R[i - 1] === C.lawn_mown || R[i + 1] === C.lawn_mown || R[i - cols] === C.lawn_mown || R[i + cols] === C.lawn_mown)) add.push(i); }
    for (const i of add) R[i] = C.lawn_mown;
  }

  // ── write
  const o8 = new Uint8Array(G.n), hist = new Float64Array(32);
  for (let r = 0; r < gr; r++) for (let c = 0; c < gc; c++) { const v = R[Math.min(rows - 1, r * F) * cols + Math.min(cols - 1, c * F)]; o8[r * gc + c] = v; hist[v]++; }
  I.write('cover8.bin', o8);
  const n = TILE / K, tx0 = Math.floor(G.minX / TILE), tx1 = Math.ceil(G.maxX / TILE) - 1, tz0 = Math.floor(G.minZ / TILE), tz1 = Math.ceil(G.maxZ / TILE) - 1;
  let bytes = 0, count = 0; const buf = new Uint8Array(n * n * 3);
  for (let tz = tz0; tz <= tz1; tz++) for (let tx = tx0; tx <= tx1; tx++) {
    const oc = (tx * TILE - G.minX) / K, or = (tz * TILE - G.minZ) / K; let p = 0, cur = -1, run = 0;
    const flush = () => { if (cur < 0) return; buf[p++] = cur; let k = run; while (k > 127) { buf[p++] = (k & 127) | 128; k >>>= 7; } buf[p++] = k; };
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const R0 = Math.min(rows - 1, Math.max(0, or + r)), C0 = Math.min(cols - 1, Math.max(0, oc + c)), v = R[R0 * cols + C0];
      if (v === cur) run++; else { flush(); cur = v; run = 1; }
    }
    flush(); I.write(`cover/${tx}_${tz}.bin`, buf.slice(0, p)); bytes += p; count++;
  }
  I.write('cover.json', JSON.stringify({ version: 1, tile: TILE, cell: K, size: n, range: [tx0, tz0, tx1, tz1], classes: COVER.map((k) => k.name) }));
  log(`cover: ${count} tiles, ${(bytes / 1e6).toFixed(1)} MB; ` + COVER.map((k, i) => `${k.name} ${((hist[i] / G.n) * 100).toFixed(1)}%`).join(', '));
}
