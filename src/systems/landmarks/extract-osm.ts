// Pulls chosen OSM features out of data/raw/osm into src/landmarks/<id>/osm.json (world metres), so modules never load the raw dumps.
//   pnpm exec tsx src/systems/landmarks/extract-osm.ts <landmark-id> w123 r45 n67 ...
//   pnpm exec tsx src/systems/landmarks/extract-osm.ts --near 46.488,30.741,80 [--grep regex]    list what is around a point
import fs from 'node:fs';
import path from 'node:path';
import { loadOsm, project, toPolygons, isClosedWay, type OsmElement, type RawName } from '../../../tools/lib/osm.ts';
import { geoToWorld } from '../../shared/coords.ts';
import type { OsmFeature } from './footprint.ts';

const SOURCES: RawName[] = ['buildings', 'areas', 'highways', 'rail', 'nodes'];
const r2 = (v: number) => Math.round(v * 1000) / 1000;
const key = (e: OsmElement) => (e.type === 'relation' ? 'r' : e.type === 'node' ? 'n' : 'w') + e.id;

function convert(e: OsmElement): OsmFeature {
  const f: OsmFeature = { id: key(e), tags: e.tags ?? {} };
  if (e.type === 'node') { const p = geoToWorld(e.lat, e.lon); f.x = r2(p.x); f.z = r2(p.z); return f; }
  const polys = toPolygons(e);
  if (polys.length) f.polygons = polys.map((p) => ({ outer: p.outer.map(r2), holes: p.holes.map((h) => h.map(r2)) }));
  if (e.type === 'way' && !isClosedWay(e)) f.line = project(e.geometry).map(r2);
  return f;
}
const args = process.argv.slice(2);
if (args[0] === '--near') {
  const [lat, lon, r] = args[1].split(',').map(Number);
  const c = geoToWorld(lat, lon);
  const re = args[2] === '--grep' ? new RegExp(args[3], 'i') : null;
  const seen = new Set<string>();
  for (const s of SOURCES) for (const e of loadOsm(s)) {
    const k = key(e);
    if (seen.has(k)) continue;
    let d = Infinity;
    if (e.type === 'node') { const p = geoToWorld(e.lat, e.lon); d = Math.hypot(p.x - c.x, p.z - c.z); }
    else {
      const g = e.type === 'way' ? e.geometry : e.members.flatMap((m) => m.geometry ?? []);
      for (const q of g) { const p = geoToWorld(q.lat, q.lon); d = Math.min(d, Math.hypot(p.x - c.x, p.z - c.z)); }
    }
    if (d > r) continue;
    const t = Object.entries(e.tags ?? {}).filter(([k]) => !/^(name:(?!en)|addr:(city|postcode|country)|wiki|source)/.test(k)).map(([k, v]) => `${k}=${v}`).join(' ');
    if (re && !re.test(t)) continue;
    seen.add(k);
    console.log(`${k.padEnd(12)} ${s.padEnd(9)} ${d.toFixed(0).padStart(4)}m  ${t}`);
  }
} else {
  const id = args.shift()!;
  const want = new Set(args);
  const out: Record<string, OsmFeature> = {};
  for (const s of SOURCES) for (const e of loadOsm(s)) { const k = key(e); if (want.has(k) && !out[k]) out[k] = convert(e); }
  for (const k of want) if (!out[k]) console.warn('NOT FOUND', k);
  const dir = path.resolve('src/landmarks', id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'osm.json'), JSON.stringify(out, null, 1));
  console.log(`wrote ${Object.keys(out).length} features -> src/landmarks/${id}/osm.json`);
}
