// Builds the district partition. Street blocks (faces of the road + railway + coast network) are assigned to the rough
// outline in specs.ts that covers most of them; parks/cemeteries/beaches come straight from OSM polygons; water is flood-filled.
import { loadOsm, project, toPolygons, type OsmElement } from '../../lib/osm.ts';
import { lonToX, latToZ } from '../../../src/shared/coords.ts';
import { pointInRing, ringArea, ringCentroid } from '../../../src/shared/geom.ts';
import { CELL, COLS, N, colOf, rowOf, components, drawLine, fillRings, vectorise, type Region } from './raster.ts';
import { SPECS, WATER, type Kind } from './specs.ts';

export interface RawDistrict { id: string; kind: Kind; name: string; nameRu: string; nameEn: string; area: number; ring: number[]; holes: number[][] }

export function parseOutline(o: string): number[] {
  const r: number[] = [];
  for (const p of o.trim().split(/\s+/)) { const [a, b] = p.split(',').map(Number); r.push(lonToX(30 + a / 1000), latToZ(46 + b / 1000)); }
  return r;
}

export function buildDistricts(log = console.log): RawDistrict[] {
  const defs = [...SPECS.map((s) => ({ ...s })), WATER.sea, ...WATER.liman];
  const SEA = SPECS.length, LIMAN = SEA + 1;
  const label = new Int16Array(N).fill(-1);
  const barrier = new Uint8Array(N);

  // 1. sea: coastline as wall, flood from a point off Lanzheron
  const coast = new Uint8Array(N);
  for (const w of loadOsm('coastline') as any[]) if (w.geometry) drawLine(project(w.geometry), (i) => { coast[i] = 1; });
  const stack = new Int32Array(N);
  const flood = (start: number, ok: (i: number) => boolean, set: (i: number) => void) => {
    let sp = 0, n = 0; if (!ok(start)) return 0; stack[sp++] = start; set(start);
    while (sp) { const i = stack[--sp], c = i % COLS; n++;
      if (c > 0 && ok(i - 1)) { set(i - 1); stack[sp++] = i - 1; } if (c < COLS - 1 && ok(i + 1)) { set(i + 1); stack[sp++] = i + 1; }
      if (i >= COLS && ok(i - COLS)) { set(i - COLS); stack[sp++] = i - COLS; } if (i < N - COLS && ok(i + COLS)) { set(i + COLS); stack[sp++] = i + COLS; } }
    return n;
  };
  const sea = new Uint8Array(N);
  const idx = (lon: number, lat: number) => rowOf(latToZ(lat)) * COLS + colOf(lonToX(lon));
  const seaCells = flood(idx(30.82, 46.45), (i) => !sea[i] && !coast[i], (i) => { sea[i] = 1; });
  log(`sea ${(seaCells * CELL * CELL / 1e6).toFixed(1)} km²`);
  if (seaCells * CELL * CELL > 330e6) log('WARNING: sea flood leaked inland');

  // 2. rough outlines (first wins)
  const rough = new Int16Array(N).fill(-1);
  SPECS.forEach((s, k) => { if (s.o && !s.overlayTags) fillRings([parseOutline(s.o)], (i) => { if (rough[i] < 0) rough[i] = k; }); });
  for (let i = 0; i < N; i++) if (sea[i]) label[i] = rough[i] >= 0 && SPECS[rough[i]].kind === 'port' ? rough[i] : SEA;

  // 3. exact overlays: limans, parks, cemeteries, beaches
  const areas = loadOsm('areas');
  const exact = new Uint8Array(N);
  const paint = (el: OsmElement, k: number, box: number[], test = true) => {
    for (const p of toPolygons(el)) {
      const c = ringCentroid(p.outer); if (test && !pointInRing(c.x, c.z, box)) continue;
      fillRings([p.outer, ...p.holes], (i) => { if (!sea[i] && !exact[i]) { label[i] = k; exact[i] = 1; } });
    }
  };
  WATER.liman.forEach((l, j) => {
    const box = parseOutline(l.o);
    for (const a of areas) if (a.tags?.natural === 'water') for (const p of toPolygons(a)) {
      if (Math.abs(ringArea(p.outer)) < 60000) continue;
      fillRings([p.outer, ...p.holes], (i) => { if (sea[i] || exact[i]) return; exact[i] = 1; label[i] = LIMAN + j; });
      // several limans can match one box test per cell; re-label cells outside this box
      if (!box) continue;
    }
  });
  // assign liman cells to the right liman by outline
  WATER.liman.forEach((l, j) => fillRings([parseOutline(l.o)], (i) => { if (label[i] >= LIMAN) label[i] = LIMAN + j; }));
  SPECS.forEach((s, k) => {
    if (!s.overlayTags) return;
    const box = parseOutline(s.o!);
    for (const a of areas) for (const [key, vals] of Object.entries(s.overlayTags)) if (a.tags && vals.includes(a.tags[key])) { paint(a, k, box); break; }
  });

  // 4. faces of the street / railway network
  const RD = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian']);
  for (const h of loadOsm('highways') as any[]) if (h.geometry && RD.has(h.tags?.highway)) drawLine(project(h.geometry), (i) => { barrier[i] = 1; });
  for (const h of loadOsm('rail') as any[]) if (h.geometry && h.tags?.railway === 'rail' && !h.tags.service) drawLine(project(h.geometry), (i) => { barrier[i] = 1; });
  // built footprint per cell (m²): all buildings / 5+ storey housing — for specs with `tall`
  const built = new Float32Array(N), tall = new Float32Array(N);
  for (const b of loadOsm('buildings')) if (b.tags?.building) for (const p of toPolygons(b)) {
    const c = ringCentroid(p.outer), i = rowOf(c.z) * COLS + colOf(c.x); if (i < 0 || i >= N) continue;
    const a = Math.abs(ringArea(p.outer)); built[i] += a; if (parseFloat(b.tags['building:levels'] ?? '0') >= 5) tall[i] += a;
  }
  const seen = new Uint8Array(N); let faces = 0, split = 0;
  const cells = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    if (seen[s] || barrier[s] || label[s] >= 0) continue;
    let n = 0; const count = new Map<number, number>();
    flood(s, (i) => !seen[i] && !barrier[i] && label[i] < 0, (i) => { seen[i] = 1; cells[n++] = i; count.set(rough[i], (count.get(rough[i]) ?? 0) + 1); });
    let best = -1, bc = 0; for (const [k, c] of count) if (k >= 0 && c > bc) { bc = c; best = k; }
    const alt = best >= 0 && SPECS[best].tall;
    if (alt) { let B = 0, T = 0; for (let j = 0; j < n; j++) { B += built[cells[j]]; T += tall[cells[j]]; }
      if (T > 0.4 * B) { bc = n; best = SPECS.findIndex((q) => q.id === alt); } }
    const ha = n * CELL * CELL / 1e4, f = bc / n;
    faces++;
    if (best >= 0 && (f >= 0.55 && (ha < 45 || f > 0.92))) for (let j = 0; j < n; j++) label[cells[j]] = best;
    else { split++; for (let j = 0; j < n; j++) label[cells[j]] = rough[cells[j]]; }
  }
  log(`faces ${faces}, split by outline ${split}`);

  // 5. grow labels over the unlabelled street cells
  const grow = () => {
    let q: number[] = []; for (let i = 0; i < N; i++) if (label[i] < 0) q.push(i);
    let guard = 0;
    while (q.length && guard++ < 4000) {
      const set: number[] = [], rest: number[] = [];
      for (const i of q) { const c = i % COLS; let L = -1;
        for (const j of [c > 0 ? i - 1 : -1, c < COLS - 1 ? i + 1 : -1, i - COLS, i + COLS]) if (j >= 0 && j < N && label[j] >= 0 && label[j] < SEA) { L = label[j]; break; }
        if (L >= 0) set.push(i, L); else rest.push(i); }
      if (!set.length) break;
      for (let k = 0; k < set.length; k += 2) label[set[k]] = set[k + 1];
      q = rest;
    }
  };
  grow();
  for (let i = 0; i < N; i++) if (label[i] < 0) label[i] = SEA;

  // 6. drop crumbs: anything that is not the main piece of its district and is small joins its longest neighbour
  for (let pass = 0; pass < 6; pass++) {
    const { comp, info } = components(label);
    const main = new Map<number, number>();
    info.forEach((c, k) => { const m = main.get(c.label); if (m === undefined || info[m].cells < c.cells) main.set(c.label, k); });
    const limit = (k: number) => { const L = info[k].label, isExact = L >= SEA || !!SPECS[L]?.overlayTags;
      return isExact ? (4000 / (CELL * CELL)) : main.get(L) === k ? 0 : (L < SEA ? 250000 : 30000) / (CELL * CELL); };
    const drop = info.map((c, k) => c.cells < limit(k));
    if (!drop.some(Boolean)) break;
    const border = new Map<number, Map<number, number>>();
    const add = (a: number, b: number) => { if (!drop[a] || comp[0] < 0) return; let m = border.get(a); if (!m) border.set(a, (m = new Map())); const L = info[b].label; if (L === info[a].label) return; const w = L >= SEA ? 0.05 : SPECS[L].overlayTags ? 0.3 : 1; m.set(L, (m.get(L) ?? 0) + w); };
    for (let i = 0; i < N; i++) { if ((i + 1) % COLS && comp[i] !== comp[i + 1]) { add(comp[i], comp[i + 1]); add(comp[i + 1], comp[i]); } if (i + COLS < N && comp[i] !== comp[i + COLS]) { add(comp[i], comp[i + COLS]); add(comp[i + COLS], comp[i]); } }
    const to = info.map((c, k) => { if (!drop[k]) return c.label; let b = c.label, w = 0; for (const [L, n] of border.get(k) ?? []) if (n > w) { w = n; b = L; } return b; });
    for (let i = 0; i < N; i++) label[i] = to[comp[i]];
  }

  const regs: Region[] = vectorise(label, 5);
  const byLabel = new Map<number, Region[]>(); for (const r of regs) { const a = byLabel.get(r.label) ?? []; a.push(r); byLabel.set(r.label, a); }
  const out: RawDistrict[] = [];
  const r1 = (a: number[]) => a.map((v) => Math.round(v * 10) / 10);
  for (const [L, list] of byLabel) {
    list.sort((a, b) => b.cells - a.cells);
    list.forEach((r, k) => { const d = defs[L]; out.push({ id: k ? `${d.id}~${k + 1}` : d.id, kind: d.kind, name: d.name, nameRu: d.nameRu, nameEn: d.nameEn, area: Math.round(r.cells * CELL * CELL), ring: r1(r.outer), holes: r.holes.map(r1) }); });
  }
  const missing = defs.filter((_, k) => !byLabel.has(k)); if (missing.length) log('MISSING districts:', missing.map((m) => m.id).join(', '));
  return out.sort((a, b) => a.area - b.area);
}
