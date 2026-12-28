// Road signs and street-name posts.
import { loadOsm } from '../../lib/osm.ts';
import { lonToX, latToZ, dirToHeading } from '../../../src/shared/coords.ts';
import { roadSeg, trackSeg, roads, validPole, zoneAt, occupied, MAJOR, PointGrid, trackDist, type Road } from './world.ts';
import { put, face, T } from './out.ts';
import { ART, ART_NAME } from '../../../src/systems/infra/art.ts';
import { arms, inbound, out, nodeWays, buildChains } from './net.ts';
import { onWay, offWay, inFront } from './levels.ts';
import { rngFor } from '../../../src/shared/rng.ts';

const nodes = (loadOsm('nodes') as any[]).filter((n) => n.tags);
const pos = (n: any) => ({ x: lonToX(n.lon), z: latToZ(n.lat) });
const sigSet = new Set(nodes.filter((n) => n.tags.highway === 'traffic_signals').map((n) => n.id));
const signGrid = new PointGrid<string>(16);
const S = 0.7; // sign size, m (typical Ukrainian type II)
/** stand a sign on the right-hand kerb for traffic travelling (tx,tz) past (x,z) */
export function roadside(x: number, z: number, tx: number, tz: number, hw: number, art: string | string[], o: { side?: 1 | -1; dedupe?: number; max?: number } = {}): boolean {
  const list = Array.isArray(art) ? art : [art]; const s = o.side ?? 1, hd = dirToHeading(-tx, -tz);
  if (o.dedupe && signGrid.near(x, z, o.dedupe).some((q) => q.d === list[0] + Math.round(hd / 45) % 8 + s)) return false;
  onWay(x, z, tx, tz);
  try { for (const back of [0, 1.2, -1.2, 2.5]) for (let d = hw * 0.55; d < (o.max ?? hw + 6); d += 0.25) {
    const px = x - tz * s * d - tx * back, pz = z + tx * s * d - tz * back;
    if (inFront(px, pz) || !validPole(px, pz, { road: 0.35, occ: 0.8, wall: 0.45 })) continue;
    signPost(px, pz, hd, list); if (o.dedupe) signGrid.add(x, z, list[0] + Math.round(hd / 45) % 8 + s); return true;
  } } finally { offWay(); }
  return false;
}
function signPost(x: number, z: number, hd: number, list: string[]) {
  const h = 2.25 + list.length * 0.76; put(T.SIGN_POST, x, z, hd, { p: h });
  list.forEach((a, i) => { const wide = a === 'oneway' ? 1.6 : 1; face(ART[a], x, z, h - 0.4 - i * 0.76, hd, S * wide * (a === 'railx' ? 1.5 : 1), a === 'railx' ? 0.75 : S); });
}
const roadAt = (x: number, z: number, r = 6): { r: Road; tx: number; tz: number; d: number } | null => { let b: any = null; roadSeg.near(x, z, r, (q, d, i) => { if (!b || d < b.d) { const dx = roadSeg.bx[i] - roadSeg.ax[i], dz = roadSeg.bz[i] - roadSeg.az[i], l = Math.hypot(dx, dz) || 1; b = { r: q, d, tx: dx / l, tz: dz / l }; } }); return b; };

for (const n of nodes) {
  const h = n.tags.highway, rw = n.tags.railway, { x, z } = pos(n);
  if (h === 'crossing' && !/no|traffic_signals|unmarked/.test(n.tags.crossing || '')) {
    const q = roadAt(x, z, 2); if (!q || q.r.cls === 'service') continue;
    for (const s of [1, -1]) { if (q.r.oneway && s !== q.r.oneway) continue; roadside(x - q.tx * s * 1.9, z - q.tz * s * 1.9, q.tx * s, q.tz * s, q.r.hw, 'ped'); if (q.r.oneway && q.r.lanes > 1) roadside(x - q.tx * s * 1.9, z - q.tz * s * 1.9, q.tx * s, q.tz * s, q.r.hw, 'ped', { side: -1 }); }
  } else if (h === 'give_way' || h === 'stop') {
    // the approach leads to the nearer junction
    const A = arms(n.id); if (!A.length) continue; const dir = n.tags.direction;
    let pick = A.filter(inbound).map((a) => ({ a, o: out(a, 3), junction: A.filter((b) => b !== a).some((b) => out(b, 14).nodes.slice(1).some((k) => arms(k).length >= 3)) })).filter((p) => p.junction);
    if (/forward|backward/.test(dir || '')) pick = A.filter((a) => (dir === 'forward' ? 1 : -1) === -a.step).map((a) => ({ a, o: out(a, 3), junction: true }));
    if (pick[0] && (pick[0].o.tx || pick[0].o.tz)) roadside(x, z, pick[0].o.tx, pick[0].o.tz, pick[0].a.r.hw, h === 'stop' ? 'stop' : 'giveway', { dedupe: 14 });
  } else if (h === 'bus_stop' || rw === 'tram_stop') {
    const tram = rw === 'tram_stop'; let tx = 0, tz = 1, hw = 1.5;
    if (tram) { let b = 9; trackSeg.near(x, z, 3, (_t, d, i) => { if (d < b) { b = d; const dx = trackSeg.bx[i] - trackSeg.ax[i], dz = trackSeg.bz[i] - trackSeg.az[i], l = Math.hypot(dx, dz) || 1; tx = dx / l; tz = dz / l; } }); if (b === 9) continue; roadside(x, z, tx, tz, hw, 'tram', { max: 14, dedupe: 10 }); }
    else { const q = roadAt(x, z, 14); if (!q) continue; const sd = (x * 1 - 0); void sd; let rx = q.tx, rz = q.tz; /* travel so that the stop is on the right */ let ax = 0, az = 0, bd = 1e9; roadSeg.near(x, z, 14, (r, d, i) => { if (r === q.r && d < bd) { bd = d; ax = roadSeg.ax[i]; az = roadSeg.az[i]; } }); if ((x - ax) * -rz + (z - az) * rx < 0) { rx = -rx; rz = -rz; }
      const kind = n.tags.trolleybus === 'yes' ? 'trolley' : 'bus'; if (validPole(x, z, { road: 0.3, occ: 0.8 })) signPost(x, z, dirToHeading(-rx, -rz), [kind]); else roadside(x + rz * q.d, z - rx * q.d, rx, rz, q.r.hw, kind, { max: 14, dedupe: 8 }); hw = 0; }
  } else if (rw === 'level_crossing') {
    const q = roadAt(x, z, 3); if (!q || q.r.cls === 'service') continue; let tram = false; trackSeg.near(x, z, 2, (t) => { if (t.kind === 'tram') tram = true; }); if (tram) continue;
    for (const s of [1, -1]) { if (q.r.oneway && s !== q.r.oneway) continue; roadside(x - q.tx * s * 6, z - q.tz * s * 6, q.tx * s, q.tz * s, q.r.hw, ['railx'], { dedupe: 40 }); }
    for (const a of arms(n.id)) { if (!inbound(a)) continue; const o = out(a, 55); if (Math.hypot(o.x - x, o.z - z) > 30) roadside(o.x, o.z, o.tx, o.tz, a.r.hw, 'railwarn2', { dedupe: 60 }); }
  } else if (h === 'traffic_mirror' || h === 'turning_circle') { /* rare */ }
}
// junction-derived signs
let nm = 0;
const nameGrid = new PointGrid<string>(64);
const translit = (s: string) => { const M: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', "'": '', '’': '' }; return [...s].map((c) => { const l = c.toLowerCase(), t = M[l]; return t === undefined ? c : c === l ? t : t.charAt(0).toUpperCase() + t.slice(1); }).join(''); };
export function plate(uk: string): [string, string] {
  const kinds: [RegExp, string, string][] = [[/вулиця/i, 'вул.', 'St'], [/провулок/i, 'пров.', 'Ln'], [/проспект/i, 'просп.', 'Ave'], [/площа/i, 'пл.', 'Sq'], [/бульвар/i, 'бульв.', 'Blvd'], [/дорога/i, 'дор.', 'Rd'], [/узвіз/i, 'узвіз', 'Descent'], [/шосе/i, 'шосе', 'Hwy'], [/набережна/i, 'наб.', 'Emb'], [/проїзд/i, 'пр-д', 'Drive']];
  for (const [re, a, b] of kinds) if (re.test(uk)) { const core = uk.replace(re, '').replace(/\s+/g, ' ').trim(); return [`${a} ${core}`, `${translit(core)} ${b}`]; }
  return [uk, translit(uk)];
}
const rank = (c: string) => (/trunk|motorway/.test(c) ? 5 : /primary/.test(c) ? 4 : /secondary/.test(c) ? 3 : /tertiary/.test(c) ? 2 : /residential|unclassified/.test(c) ? 1 : 0);
for (const n of nodeWays.keys()) {
  const A = arms(n); if (A.length < 3) continue;
  const p0 = A[0], x = p0.r.pts[p0.i * 2], z = p0.r.pts[p0.i * 2 + 1]; const top = Math.max(...A.map((a) => rank(a.r.cls))); const zone = zoneAt(x, z);
  if (top >= 2 && !sigSet.has(n)) for (const a of A) {
    const rk = rank(a.r.cls); if (rk === 0 || a.r.cls.endsWith('_link')) continue;
    if (rk < top && rk <= 2 && inbound(a)) { const w = Math.max(...A.filter((b) => rank(b.r.cls) === top).map((b) => b.r.hw)); const o = out(a, w + 5); if ((o.tx || o.tz) && Math.hypot(o.x - x, o.z - z) > w) roadside(o.x, o.z, o.tx, o.tz, a.r.hw, 'giveway', { dedupe: 16 }); }
    else if (rk === top && rk >= 3 && inbound(a) && rngFor('main', n, a.r.id)() < 0.35) { const o = out(a, 16); if (o.tx || o.tz) roadside(o.x, o.z, o.tx, o.tz, a.r.hw, 'main', { dedupe: 120 }); }
  }
  // street names
  const byName = new Map<string, (typeof A)[0]>(); for (const a of A) if (a.r.name && !byName.has(a.r.name)) byName.set(a.r.name, a);
  if (byName.size >= 2 && (top >= 3 || (top >= 2 && zone === 'center') || (zone === 'center' && rngFor('nm', n)() < 0.6))) {
    const L = [...byName.values()].sort((a, b) => rank(b.r.cls) - rank(a.r.cls)).slice(0, 2); const key = L.map((a) => a.r.name).sort().join('|');
    if (nameGrid.near(x, z, 70).some((q) => q.d === key)) continue;
    const d1 = out(L[0], 12), d2 = out(L[1], 12); let ok = false;
    for (const [s1, s2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { let bx = d1.tx * s1 + d2.tx * s2, bz = d1.tz * s1 + d2.tz * s2; const l = Math.hypot(bx, bz); if (l < 0.3) continue; bx /= l; bz /= l;
      for (let d = 4; d < 26 && !ok; d += 0.4) { const px = x + bx * d, pz = z + bz * d; if (inFront(px, pz) || !validPole(px, pz, { road: 0.6, occ: 1.4, wall: 0.8 }) || occupied.near(px, pz, 4.2).some((o) => o.d === 'sig')) continue; /* no traffic light in front of the plates */ ok = true;
        put(T.NAME_POST, px, pz, dirToHeading(d1.tx, d1.tz), { p: 3.3 }); L.forEach((a, i) => { const t = plate(a.r.name!), o = i ? d2 : d1, hd = dirToHeading(-o.tz, o.tx), w = Math.min(2.2, Math.max(1.1, 0.35 + Math.max(t[0].length * 0.082, t[1].length * 0.062))); for (const f of [0, 180]) face(ART_NAME, px, pz, 3.02 - i * 0.42, hd + f, w, 0.36, t, 1); }); nm++; }
      if (ok) break; }
    if (ok) nameGrid.add(x, z, key);
  }
}
// one-way streets, speed limits
for (const c of buildChains(roads.filter((r) => /residential|tertiary$|secondary$|unclassified/.test(r.cls) && r.oneway && !/_link/.test(r.cls) && r.tags.junction !== 'roundabout'))) {
  if (c.len < 60) continue; const p = c.pts, n = p.length; const u = (i: number, j: number) => { const dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  let dual = false; { const m = Math.floor(n / 4) * 2, [tx, tz] = u(Math.max(0, m - 2), Math.max(2, m)); roadSeg.near(p[m], p[m + 1], 32, (r, d, i) => { if (d > 3 && r.oneway && r.name === c.name) { const dx = (roadSeg.bx[i] - roadSeg.ax[i]) * r.oneway, dz = (roadSeg.bz[i] - roadSeg.az[i]) * r.oneway; if (dx * tx + dz * tz < 0) dual = true; } }); }
  if (dual) continue; const [ax, az] = u(0, 2), [bx, bz] = u(n - 4, n - 2); const back = Math.min(14, c.len * 0.2);
  roadside(p[0] + ax * back, p[1] + az * back, ax, az, c.hw, 'oneway', { dedupe: 30 });
  roadside(p[n - 2] - bx * back, p[n - 1] - bz * back, -bx, -bz, c.hw, 'noentry', { dedupe: 30 }); roadside(p[n - 2] - bx * back, p[n - 1] - bz * back, -bx, -bz, c.hw, 'noentry', { side: -1, dedupe: 30 });
}
for (const r of roads) { const v = r.tags.maxspeed; if (!v || !MAJOR.test(r.cls) && !/residential|living/.test(r.cls) || !(('sp' + v) in ART) || r.len < 50 || v === '50' && rngFor('sp', r.id)() > 0.3) continue; const p = r.pts; const dx = p[2] - p[0], dz = p[3] - p[1], l = Math.hypot(dx, dz) || 1; const s = r.oneway || 1; if (s > 0) roadside(p[0] + dx / l * 12, p[1] + dz / l * 12, dx / l, dz / l, r.hw, 'sp' + v, { dedupe: 150 }); }
// parking restrictions sprinkled along central streets
for (const r of roads) { if (!r.name || r.len < 70 || !/tertiary|secondary|residential/.test(r.cls)) continue; const rg = rngFor('pk', r.id), z0 = zoneAt(r.pts[0], r.pts[1]); if (z0 !== 'center' || rg() > 0.45) continue; const o = r.pts.length >> 2 << 1, a = Math.max(2, o); const dx = r.pts[a] - r.pts[a - 2], dz = r.pts[a + 1] - r.pts[a - 1], l = Math.hypot(dx, dz) || 1, m = 0.5; const x = r.pts[a - 2] + dx * m, z = r.pts[a - 1] + dz * m, s = r.oneway || 1; roadside(x, z, dx / l * s, dz / l * s, r.hw, rg() < 0.4 ? 'nostop' : rg() < 0.5 ? 'nopark' : 'parking', { dedupe: 60 }); }
for (const n of nodes) if (/school|kindergarten/.test(n.tags.amenity || '')) { const p = pos(n), q = roadAt(p.x, p.z, 60); if (q) { /* children sign on the nearest street */ let s = q.r.oneway || 1; roadside(q.r.pts[0], q.r.pts[1], q.tx * s, q.tz * s, q.r.hw, 'children', { dedupe: 80 }); } }
void occupied; void trackDist;
console.log(`[signs] name posts ${nm}`);
