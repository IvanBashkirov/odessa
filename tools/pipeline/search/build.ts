// Address book:  pnpm exec tsx tools/pipeline/search/build.ts   →  public/data/search/index.json (format: src/systems/map/book.ts)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import Flatbush from 'flatbush';
import { loadOsm, project, toPolygons, names as osmNames, type OsmWay, type OsmNode, type Tags } from '../../lib/osm.ts';
import { distToSegSq, pointInRing, ringArea, ringBounds, ringCentroid, dirHeading } from './util.ts';
import { nameKey } from '../../../src/systems/map/text.ts';
import { chain } from '../map/geo.ts';
import { OLD, SOVIET } from '../map/oldnames.ts';

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/^В(?=улиця)/, 'в').replace(/^вул\.\s*/i, 'вулиця ').replace(/^ул\.\s*/i, 'улица ').replace(/^пров\.\s*/i, 'провулок ').trim();
interface Street { uk: string; ru?: string; en?: string; old: string[]; alias: Set<string>; segs: number[][]; cx: number; cz: number; len: number; nums: Addr[]; cls: number }
interface Addr { no: string; x: number; z: number; h: number; tx: number; tz: number; guess: boolean; area: number }

// ── streets: one entry per name and settlement (the same name 700 m away is another street)
const byName = new Map<string, OsmWay[]>();
for (const w of loadOsm('highways') as OsmWay[]) {
  const t = w.tags;
  if (w.type !== 'way' || !t?.name || !w.geometry || w.geometry.length < 2 || /bus_stop|platform|proposed|construction|raceway/.test(t.highway ?? 'platform')) continue;
  const k = clean(t.name); let a = byName.get(k); if (!a) byName.set(k, (a = [])); a.push(w);
}
const streets: Street[] = [];
const RANK: Record<string, number> = { trunk: 0, primary: 0, secondary: 1, tertiary: 2, residential: 3, unclassified: 3, pedestrian: 2, living_street: 3 };
for (const [uk, ways] of byName) {
  const P = ways.map((w) => project(w.geometry)), id = ways.map((_, i) => i);
  const find = (i: number): number => (id[i] === i ? i : (id[i] = find(id[i])));
  const near = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i += 2) for (let j = 0; j < b.length; j += 2) if ((a[i] - b[j]) ** 2 + (a[i + 1] - b[j + 1]) ** 2 < 700 * 700) return true; return false; };
  for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) if (find(i) !== find(j) && near(P[i], P[j])) id[find(i)] = find(j);
  const gs = new Map<number, number[]>();
  id.forEach((_, i) => { const r = find(i); let g = gs.get(r); if (!g) gs.set(r, (g = [])); g.push(i); });
  for (const g of gs.values()) {
    const s: Street = { uk, old: [], alias: new Set(), segs: [], cx: 0, cz: 0, len: 0, nums: [], cls: 9 };
    for (const i of g) {
      const t = ways[i].tags!;
      s.cls = Math.min(s.cls, RANK[t.highway] ?? 5);
      s.ru ??= t['name:ru']; s.en ??= t['name:en'] ?? t.int_name;
      for (const k in t) if (/^(old_name|alt_name|loc_name|official_name|short_name|name:(uk|ru|en|uk-Latn))/.test(k) && !/:(pl|ro|ko|de|fr|be|bg|he|yi)\b/.test(k)) for (const v of t[k].split(/;/)) {
        const q = clean(v); if (!q || q === uk) continue;
        if (/^old_name/.test(k) && !/:en/.test(k)) s.old.push(q); else s.alias.add(q);
      }
      for (let j = 2; j < P[i].length; j += 2) { const l = Math.hypot(P[i][j] - P[i][j - 2], P[i][j + 1] - P[i][j - 1]); s.len += l; s.cx += l * (P[i][j] + P[i][j - 2]) / 2; s.cz += l * (P[i][j + 1] + P[i][j - 1]) / 2; }
    }
    s.cx /= s.len || 1; s.cz /= s.len || 1;
    s.segs = chain(g.map((i) => ({ nodes: ways[i].nodes, pts: P[i] })));
    // drop repeats of the same former name in other spellings from the display list, keep them as aliases
    const seen = new Set([nameKey(uk).joined]), show: string[] = [];
    for (const o of s.old) { s.alias.add(o); const j = nameKey(o).joined; if (!seen.has(j)) { seen.add(j); show.push(o); } }
    s.old = show;
    streets.push(s);
  }
}
// curated former names belong to the city's own street, not to a namesake in a suburb: the longest one within the city
for (const uk of new Set([...Object.keys(OLD), ...Object.keys(SOVIET)])) {
  const s = streets.filter((q) => q.uk === uk && q.cx > -5500).sort((a, b) => b.len - a.len)[0]; if (!s) { console.log('old-name table: no street', uk); continue; }
  for (const o of SOVIET[uk] ?? []) s.alias.add(o);
  if (!OLD[uk]) { s.old = []; continue; }
  const all = [...OLD[uk], ...s.old], seen = new Set([nameKey(uk).joined]); s.old = [];
  for (const o of all) { s.alias.add(o); const j = nameKey(o).joined; if (!seen.has(j)) { seen.add(j); s.old.push(o); } }
}
const nStreets = streets.length;
const byKey = new Map<string, Street[]>();
const addKey = (k: string, s: Street) => { let a = byKey.get(k); if (!a) byKey.set(k, (a = [])); if (!a.includes(s)) a.push(s); };
const linkKey = (n: string) => { const k = nameKey(n); return k.stems.slice().sort().join(' ') + '|' + (k.type ?? 'street'); };
for (const s of streets) { addKey(linkKey(s.uk), s); for (const a of [...s.alias, s.ru, s.en]) if (a) addKey(linkKey(a), s); }

// segment index for "which named street is this house on"
const S: { s: Street; a: number[] }[] = [];
for (const s of streets) for (const p of s.segs) for (let i = 2; i < p.length; i += 2) S.push({ s, a: [p[i - 2], p[i - 1], p[i], p[i + 1]] });
const segIx = new Flatbush(S.length);
for (const { a } of S) segIx.add(Math.min(a[0], a[2]), Math.min(a[1], a[3]), Math.max(a[0], a[2]), Math.max(a[1], a[3]));
segIx.finish();
const nearSeg = (x: number, z: number, r: number, ok?: (s: Street) => boolean) => {
  let best: { s: Street; d: number; x: number; z: number } | null = null;
  for (const i of segIx.search(x - r, z - r, x + r, z + r)) {
    const { s, a } = S[i]; if (ok && !ok(s)) continue;
    const { d2, t } = distToSegSq(x, z, a[0], a[1], a[2], a[3]); const d = Math.sqrt(d2);
    if (d <= r && (!best || d < best.d)) best = { s, d, x: a[0] + (a[2] - a[0]) * t, z: a[1] + (a[3] - a[1]) * t };
  }
  return best;
};
const distTo = (s: Street, x: number, z: number) => { let b = { d: 1e9, x: s.cx, z: s.cz }; for (const p of s.segs) for (let i = 2; i < p.length; i += 2) { const { d2, t } = distToSegSq(x, z, p[i - 2], p[i - 1], p[i], p[i + 1]); const d = Math.sqrt(d2); if (d < b.d) b = { d, x: p[i - 2] + (p[i] - p[i - 2]) * t, z: p[i - 1] + (p[i + 1] - p[i - 1]) * t }; } return b; };

// ── buildings and entrances
const rings: number[][] = [];
interface Src { t: Tags; ring: number[] | null; x: number; z: number; nodes: number[] }
const srcs: Src[] = [];
for (const e of loadOsm('buildings')) {
  if (e.type === 'node' || !e.tags) continue;
  const g = toPolygons(e); if (!g.length) continue;
  g.sort((a, b) => Math.abs(ringArea(b.outer)) - Math.abs(ringArea(a.outer)));
  if (e.tags.building) for (const q of g) rings.push(q.outer);
  if (e.tags['addr:housenumber']) { const c = ringCentroid(g[0].outer); srcs.push({ t: e.tags, ring: g[0].outer, x: c.x, z: c.z, nodes: e.type === 'way' ? e.nodes : [] }); }
}
const entr = new Map<number, OsmNode>();
for (const n of loadOsm('nodes') as OsmNode[]) {
  if (n.tags?.entrance) entr.set(n.id, n);
  if (n.tags?.['addr:housenumber']) { const [x, z] = project([n]); srcs.push({ t: n.tags, ring: null, x, z, nodes: [] }); }
}
const bIx = new Flatbush(rings.length);
for (const r of rings) { const b = ringBounds(r); bIx.add(b.minX, b.minZ, b.maxX, b.maxZ); }
bIx.finish();
const inBuilding = (x: number, z: number) => bIx.search(x, z, x, z).some((i) => pointInRing(x, z, rings[i]));
// a bare address node inside a building borrows its outline
for (const s of srcs) if (!s.ring) { const i = bIx.search(s.x, s.z, s.x, s.z).find((i) => pointInRing(s.x, s.z, rings[i])); if (i !== undefined) s.ring = rings[i]; }

/** nothing built between two points (walls count from 0.5 m off either end) */
const openLine = (x0: number, z0: number, x1: number, z1: number) => {
  const l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / 1.5);
  for (let i = 1; i < n; i++) if (inBuilding(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false;
  return true;
};
let yardDoors = 0, facing = 0, hidden = 0, gate = 0;
/** where to stand and which way to look: outside the door (or the wall nearest the street), facing the house */
function door(s: Src, sx: number, sz: number, st?: Street) {
  const r = s.ring;
  if (!r) return { x: s.x, z: s.z, h: 0, tx: s.x, tz: s.z };
  let bx = s.x, bz = s.z, bd = 1e18, nx = 0, nz = 0;
  const use = (px: number, pz: number, i: number) => {
    const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], l = Math.hypot(dx, dz) || 1;
    nx = dz / l; nz = -dx / l; if (pointInRing(px + nx * 0.4, pz + nz * 0.4, r)) { nx = -nx; nz = -nz; }
    bx = px; bz = pz;
  };
  let doors = s.nodes.map((n) => entr.get(n)).filter(Boolean) as OsmNode[];
  if (st) {
    // the wall that looks at the street: nearest to it with nothing built between
    let best = 1e9, seen = false;
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, l = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]); if (l < 1.5) continue;
      use((r[i] + r[j]) / 2, (r[i + 1] + r[j + 1]) / 2, i);
      const q = distTo(st, bx, bz), out = (q.x - bx) * nx + (q.z - bz) * nz; if (out <= 0) continue;
      const clear = openLine(bx + nx * 0.6, bz + nz * 0.6, q.x, q.z), k = q.d + (clear ? 0 : 200) + (1 - out / Math.max(0.1, q.d)) * 12 - Math.min(l, 20) * 0.2;
      if (k < best) { best = k; seen = clear; sx = bx; sz = bz; }
    }
    if (seen) facing++; else {
      hidden++;
      // a wing in the yard: arrive on the pavement, in front of the house that hides it
      const q = distTo(st, s.x, s.z), l = q.d, ux = (s.x - q.x) / (l || 1), uz = (s.z - q.z) / (l || 1);
      if (l < 75 && !inBuilding(q.x, q.z)) for (let d = 0.5; d < l; d += 0.5) if (inBuilding(q.x + ux * d, q.z + uz * d)) {
        const k = Math.max(0, d - 4.5); gate++;
        return { x: q.x + ux * k, z: q.z + uz * k, h: dirHeading(ux, uz), tx: s.x, tz: s.z };
      }
    }
    // entrances from the yard are no use to somebody arriving by the street
    const all = doors.length;
    if (seen) doors = doors.filter((n) => { const [x, z] = project([n]), q = distTo(st, x, z), l = q.d || 1; return q.d < 60 && openLine(x + (q.x - x) / l * 0.8, z + (q.z - z) / l * 0.8, q.x, q.z); });
    if (all && !doors.length) yardDoors++;
    bx = s.x; bz = s.z; nx = nz = 0;
  }
  const rankD = (n: OsmNode) => (n.tags!.entrance === 'main' ? 0 : /staircase|yes|home/.test(n.tags!.entrance) ? 1 : 2);
  const cand = doors.map((n) => { const [x, z] = project([n]); return { x, z, k: rankD(n) * 25 + Math.hypot(x - sx, z - sz) }; }).filter((d) => d.k < 1e6).sort((a, b) => a.k - b.k)[0];
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length, px = cand ? cand.x : sx, pz = cand ? cand.z : sz;
    const { d2, t } = distToSegSq(px, pz, r[i], r[i + 1], r[j], r[j + 1]);
    if (d2 < bd - 1e-6) { bd = d2; const tt = cand ? t : Math.max(0.12, Math.min(0.88, t)); use(r[i] + (r[j] - r[i]) * tt, r[i + 1] + (r[j + 1] - r[i + 1]) * tt, i); }
  }
  // step back as far as is free, up to 7 m, so the whole front is in view
  let off = 1.6;
  for (let d = 2.2; d <= 7; d += 0.6) { if (inBuilding(bx + nx * d, bz + nz * d)) break; off = d; }
  if (off > 3) off = Math.max(2.4, Math.min(off - 1, 6));
  return { x: bx + nx * off, z: bz + nz * off, h: dirHeading(-nx, -nz), tx: s.x, tz: s.z };
}

let linked = 0, guessed = 0, own = 0, lost = 0;
const orphan = new Map<string, { s: Src; no: string }[]>();
const add = (st: Street, s: Src, no: string, guess: boolean) => {
  const q = distTo(st, s.x, s.z), d = door(s, q.x, q.z, st);
  st.nums.push({ no, ...d, guess, area: s.ring ? Math.abs(ringArea(s.ring)) : 0 });
};
let corners = 0;
/** nearest named street measured from the walls, not the centre: deep houses front the street with their short side */
const nearWall = (s: Src, ok: (q: Street) => boolean) => {
  let b = nearSeg(s.x, s.z, 110, ok); if (b && s.ring) b = { ...b, d: 1e9 }; else return b;
  for (let i = 0; i < s.ring!.length; i += 2) { const q = nearSeg(s.ring![i], s.ring![i + 1], 90, ok); if (q && q.d < b.d) b = q; }
  return b.d < 1e9 ? b : null;
};
const later: { s: Src; no: string }[] = [];
for (const s of srcs) for (const no of s.t['addr:housenumber'].split(/[;,]/).map((v) => v.trim()).filter((v) => v && v.length < 14)) {
  const name = s.t['addr:street'] ? clean(s.t['addr:street']) : '';
  if (!name) { later.push({ s, no }); continue; }
  const c = (byKey.get(linkKey(name)) ?? []).map((q) => ({ q, d: distTo(q, s.x, s.z).d, same: q.uk === name ? 0 : 1 })).filter((v) => v.d < 900).sort((a, b) => a.d + a.same * 60 - b.d - b.same * 60)[0];
  if (c) { add(c.q, s, no, false); linked++; if (name !== c.q.uk) c.q.alias.add(name); } else { let o = orphan.get(name); if (!o) orphan.set(name, (o = [])); o.push({ s, no }); }
}
// streets known only from house plates (renamed since): the former name of the street they stand on, else a street of their own
for (const [name, list] of orphan) {
  const vote = new Map<Street, number>();
  for (const { s } of list) { const n = nearSeg(s.x, s.z, 90); if (n) vote.set(n.s, (vote.get(n.s) ?? 0) + 1); }
  const top = [...vote].sort((a, b) => b[1] - a[1])[0];
  if (top && list.length >= 3 && top[1] / list.length > 0.6) {
    const st = top[0]; for (const o of list) { if (distTo(st, o.s.x, o.s.z).d < 900) { add(st, o.s, o.no, false); linked++; } }
    st.alias.add(name); if (!st.old.some((o) => nameKey(o).joined === nameKey(name).joined) && nameKey(st.uk).joined !== nameKey(name).joined) st.old.push(name);
    continue;
  }
  const st: Street = { uk: name, old: [], alias: new Set(), segs: [], cx: 0, cz: 0, len: 0, nums: [], cls: 6 };
  for (const o of list) { st.cx += o.s.x / list.length; st.cz += o.s.z / list.length; }
  for (const o of list) { const q = nearSeg(o.s.x, o.s.z, 120), d = door(o.s, q?.x ?? o.s.x, q?.z ?? o.s.z + 1); st.nums.push({ no: o.no, ...d, guess: false, area: 0 }); own++; }
  streets.push(st);
}
// a number without a street: it belongs to the nearest named street, unless that street already has this number
for (const { s, no } of later) {
  // a corner house may be counted along either street, so it is listed on both when the second is about as near
  const tried = new Set<Street>(); let done = false, first = 0;
  for (let k = 0; k < 4; k++) {
    const n = nearWall(s, (q) => !tried.has(q) && q.cls <= 5); if (!n || (done && n.d > first + 9)) break;
    tried.add(n.s);
    if (n.s.nums.some((a) => a.no === no && !a.guess)) continue;
    add(n.s, s, no, true); if (!done) { guessed++; first = n.d; done = true; } else corners++;
  }
  const c = nearSeg(s.x, s.z, 70, (q) => q.cls <= 5); if (c && !tried.has(c.s) && !c.s.nums.some((a) => a.no === no && !a.guess)) { add(c.s, s, no, true); if (done) corners++; else guessed++; done = true; }
  if (!done) lost++;
}
// one entry per number: tagged beats guessed, then the biggest building
for (const st of streets) {
  const m = new Map<string, Addr>();
  for (const a of st.nums) { const k = a.no.toLowerCase(), o = m.get(k); if (!o || Number(o.guess) > Number(a.guess) || (o.guess === a.guess && a.area > o.area)) m.set(k, a); }
  st.nums = [...m.values()].sort((a, b) => parseInt(a.no) - parseInt(b.no) || a.no.localeCompare(b.no, 'uk'));
}

// ── districts
const D = JSON.parse(fs.existsSync('public/data/districts.json') ? fs.readFileSync('public/data/districts.json', 'utf8') : '{"districts":[]}').districts as { name: string; nameRu: string; nameEn: string; kind: string; ring: number[]; b?: any }[];
for (const d of D) d.b = ringBounds(d.ring);
const locNames: string[][] = [], locIx = new Map<string, number>();
const loc = (x: number, z: number): number => {
  const d = D.find((q) => q.kind !== 'beach' && q.kind !== 'water' && x >= q.b.minX && x <= q.b.maxX && z >= q.b.minZ && z <= q.b.maxZ && pointInRing(x, z, q.ring)); if (!d) return -1;
  let i = locIx.get(d.name); if (i === undefined) { i = locNames.length; locNames.push([d.name, d.nameRu, d.nameEn]); locIx.set(d.name, i); } return i;
};

// ── places
const CATS: [RegExp, string, number][] = [
  [/marketplace/, 'shop', 1], [/train_station|station$/, 'tram', 1], [/theatre|museum|gallery|arts_centre|cinema|library/, 'culture', 1], [/attraction|viewpoint|theme_park|zoo/, 'place', 1], [/monument|memorial|artwork|fountain/, 'monument', 2],
  [/university|college/, 'school', 1], [/school|kindergarten/, 'school', 2], [/hospital|clinic/, 'health', 2], [/pharmacy|doctors|dentist/, 'health', 4], [/place_of_worship/, 'culture', 2], [/beach/, 'beach', 1], [/park$|garden|stadium|sports_centre|cemetery/, 'park', 1],
  [/tram_stop|bus_stop|platform|stop_position/, 'tram', 3], [/cafe|restaurant|bar|pub|fast_food|bakery/, 'food', 3], [/hotel|hostel|guest_house|townhall|post_office|police|bank|community_centre/, 'place', 3], [/shop/, 'shop', 4], [/suburb|neighbourhood|village|town|square|hamlet/, 'place', 1],
];
type Place = { n: string[]; alias: string[]; cat: string; rank: number; x: number; z: number; h: number; key?: string };
const places: Place[] = [], seenP = new Map<string, Place[]>();
for (const src of ['nodes', 'buildings', 'areas'] as const) for (const e of loadOsm(src)) {
  const t = e.tags; if (!t?.name || t.name.length > 70) continue;
  const tag = [t.amenity, t.tourism, t.historic, t.natural, t.leisure, t.railway, t.highway === 'bus_stop' ? 'bus_stop' : '', t.landuse === 'cemetery' ? 'cemetery' : '', t.place, t.building === 'train_station' ? 'train_station' : '', t.shop ? 'shop' : ''].filter(Boolean).join(' ');
  let c: typeof CATS[number] | undefined; for (const w of tag.split(' ')) { const f = CATS.find(([re]) => re.test(w)); if (f && (!c || f[2] < c[2])) c = f; }
  if (!c) continue;
  let x: number, z: number, h = 0;
  if (e.type === 'node') [x, z] = project([e as OsmNode]);
  else { const g = toPolygons(e)[0]; if (!g) continue; ({ x, z } = ringCentroid(g.outer));
    if (src === 'buildings') { const q = nearSeg(x, z, 200), d = door({ t, ring: g.outer, x, z, nodes: e.type === 'way' ? e.nodes : [] }, q?.x ?? x, q?.z ?? z + 50); x = d.x; z = d.z; h = d.h; } }
  if (inBuilding(x, z)) { const i = bIx.search(x, z, x, z).find((i) => pointInRing(x, z, rings[i]))!, q = nearSeg(x, z, 200), d = door({ t, ring: rings[i], x, z, nodes: [] }, q?.x ?? x, q?.z ?? z + 50); x = d.x; z = d.z; h = d.h; }
  const n = osmNames(t), k = t.name.toLowerCase(), prev = seenP.get(k) ?? [];
  if (prev.some((p) => p.cat === c![1] && Math.hypot(p.x - x, p.z - z) < (c![1] === 'tram' ? 250 : 120))) continue;
  const alias = ['alt_name', 'alt_name:ru', 'alt_name:uk', 'short_name', 'old_name', 'old_name:ru', 'loc_name', 'official_name', 'brand:en', 'operator:en'].flatMap((q) => t[q]?.split(';') ?? []).map((s) => s.trim()).filter((s) => s && s !== t.name);
  const p: Place = { n: [n.uk ?? '', n.ru ?? '', n.en ?? ''], alias: [...new Set(alias)], cat: c[1], rank: t.wikidata || t.wikipedia ? c[2] - 1 : c[2], x, z, h, key: e.type[0] + e.id };
  places.push(p); seenP.set(k, [...prev, p]);
}
// the gazetteer's own places (nicknames, verified names) come first
if (fs.existsSync('public/data/places.json')) {
  const g = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8')); const list: any[] = Array.isArray(g) ? g : g.places ?? [];
  let n = 0;
  for (const p of list) {
    const x = p.x, z = p.z; if (typeof x !== 'number' || typeof z !== 'number') continue;
    const { uk, ru, en } = p; if (!uk || p.gone) continue;
    const alias: string[] = p.nick ? String(p.nick).split(/[;,/]/).map((v: string) => v.trim()).filter(Boolean) : [];
    const o = places.find((q) => q.key && (q.key === p.osm || q.key === p.building && nameKey(q.n[1]).joined === nameKey(ru ?? '').joined)) ?? places.find((q) => Math.hypot(q.x - x, q.z - z) < 150 && nameKey(q.n[0]).joined === nameKey(uk).joined);
    if (o) { o.rank = Math.min(o.rank, p.auto ? 2 : p.rank <= 2 ? 0 : 1); if (!p.auto) for (const v of [uk, ru, en]) if (v && !o.n.includes(v)) alias.push(v); o.n[1] ||= ru ?? ''; o.n[2] ||= en ?? ''; o.alias = [...new Set([...o.alias, ...alias])]; }
    else { const kind = String(p.type).replace(/^station_tram$|^tram_shelter$/, 'tram_stop').replace('station_rail', 'train_station'); const c = CATS.find(([re]) => re.test(kind)); let hh = 0, px = x, pz = z; const i = bIx.search(x, z, x, z).find((i) => pointInRing(x, z, rings[i])); if (i !== undefined) { const q = nearSeg(x, z, 200), d = door({ t: {}, ring: rings[i], x, z, nodes: [] }, q?.x ?? x, q?.z ?? z + 50); px = d.x; pz = d.z; hh = d.h; } places.push({ n: [uk, ru ?? '', en ?? ''], alias, cat: c?.[1] ?? 'place', rank: /stop|shop/.test(kind) ? 3 : p.auto ? 2 : p.rank <= 2 ? 0 : 1, x: px, z: pz, h: hh }); n++; }
  }
  console.log(`gazetteer places merged: ${list.length} (${n} new)`);
}
// the stations of Bolshoi Fontan: everybody counts them "N-я станция Большого Фонтана", OSM has "N-а ст. Фонтанської дороги"
for (const p of places) {
  const m = [...p.n, ...p.alias].map((v) => /^(\d{1,2})\s*-?\s*(?:а|я|th|st|nd|rd)\.?\s.*(?:Фонтан|Fontan)/i.exec(v)).find(Boolean); if (!m || +m[1] > 16) continue;
  p.alias = [...new Set([...p.alias, `${m[1]} станція Великого Фонтану`, `${m[1]} станция Большого Фонтана`, `${m[1]} station Velykyi Fontan`, `${m[1]} stantsiya Bolshogo Fontana`])];
}
places.sort((a, b) => a.rank - b.rank);

// ── write (integers: half metres; heading in 5° steps)
const h2 = (v: number) => Math.round(v * 2);
const cut = (a: (string | number)[]) => { while (a.length && (a[a.length - 1] === '' || a[a.length - 1] === -1)) a.pop(); return a; };
const catIx = [...new Set(places.map((p) => p.cat))];
const out = {
  v: 1, loc: locNames, cats: catIx,
  // [uk, ru, en, formerly, aliases "a;b", locality, x, z, class, numbers "1|2а|~3" (~ = street inferred), [dx,dz,h, dtx,dtz …]]
  s: streets.map((s) => {
    const know = new Set([s.uk, s.ru, s.en, s.old[0]].filter(Boolean).map((v) => nameKey(v!).joined));
    const al = [...s.alias, ...s.old].filter((a) => { const j = nameKey(a).joined; if (know.has(j)) return false; know.add(j); return true; });
    // the street's own point is the vertex nearest its middle
    let bx = s.cx, bz = s.cz, bd = 1e18; for (const p of s.segs) for (let i = 0; i < p.length; i += 2) { const d = (p[i] - s.cx) ** 2 + (p[i + 1] - s.cz) ** 2; if (d < bd) { bd = d; bx = p[i]; bz = p[i + 1]; } }
    let px = h2(bx), pz = h2(bz); const co: number[] = [];
    for (const a of s.nums) { const x = h2(a.x), z = h2(a.z); co.push(x - px, z - pz, Math.round(a.h / 5) % 72, h2(a.tx) - x, h2(a.tz) - z); px = x; pz = z; }
    return [s.uk, s.ru ?? '', s.en ?? '', s.old[0] ?? '', al.join(';'), loc(bx, bz), h2(bx), h2(bz), s.cls, s.nums.map((a) => (a.guess ? '~' : '') + a.no.replace(/[|~]/g, '')).join('|'), co];
  }),
  p: places.map((p) => cut([catIx.indexOf(p.cat), p.rank, h2(p.x), h2(p.z), Math.round(p.h / 5) % 72, loc(p.x, p.z), p.n[0], p.n[1] === p.n[0] ? '' : p.n[1], p.n[2], p.alias.join(';')])),
};
fs.mkdirSync('public/data/search', { recursive: true });
const js = JSON.stringify(out);
fs.writeFileSync('public/data/search/index.json', js);
console.log(`arrivals: ${facing} on the street side, ${hidden} houses with no wall open to their street (${gate} of them reached from the pavement in front), ${yardDoors} yard-only entrances ignored`);
console.log(`streets ${streets.length} (${nStreets} drawn), houses ${streets.reduce((a, s) => a + s.nums.length, 0)} — linked ${linked}, on plate-only streets ${own}, street inferred ${guessed} (+${corners} corner houses listed twice), no street near ${lost}; places ${places.length}; ${(js.length / 1024) | 0} KB, gz ${(zlib.gzipSync(js).length / 1024) | 0} KB`);
