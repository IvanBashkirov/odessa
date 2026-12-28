// District kind at a point: public/data/districts.json when the gazetteer has published it, otherwise rough hand-drawn rings.
import fs from 'node:fs';
import { geoToWorld } from '../../../src/shared/coords.ts';
import { pointInRing, ringBounds, ringArea } from '../../../src/shared/geom.ts';

export const KINDS = ['historic_center', 'moldavanka', 'old_suburb', 'stalinist', 'khrushchyovka', 'panel', 'private', 'resort', 'port', 'industrial', 'modern', 'park', 'village', 'beach', 'none'] as const;
export type Kind = (typeof KINDS)[number];

const ll = (pts: [number, number][]) => pts.flatMap(([a, o]) => { const w = geoToWorld(a, o); return [w.x, w.z]; });
const CENTER = ll([[46.4965, 30.7225], [46.4925, 30.7435], [46.4865, 30.7520], [46.4780, 30.7640], [46.4690, 30.7600], [46.4630, 30.7430], [46.4660, 30.7285], [46.4760, 30.7215], [46.4865, 30.7165]]);
const MOLD = ll([[46.4865, 30.7165], [46.4760, 30.7215], [46.4660, 30.7285], [46.4600, 30.7200], [46.4610, 30.7000], [46.4740, 30.6900], [46.4880, 30.7000]]);

interface D { kind: Kind; ring: number[]; b: ReturnType<typeof ringBounds>; a: number }
export function loadDistricts() {
  let list: D[] = [];
  const f = 'public/data/districts.json';
  let src = 'fallback';
  if (fs.existsSync(f)) {
    try {
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      list = j.districts.map((d: any) => ({ kind: KINDS.includes(d.kind) ? d.kind : 'none', ring: d.ring, b: ringBounds(d.ring), a: Math.abs(ringArea(d.ring)) }));
      src = f;
    } catch (e) { console.warn('districts.json unreadable, using fallback', e); }
  }
  if (!list.length) {
    list = ([['historic_center', CENTER], ['moldavanka', MOLD]] as [Kind, number[]][]).map(([kind, ring]) => ({ kind, ring, b: ringBounds(ring), a: Math.abs(ringArea(ring)) }));
  }
  list.sort((a, b) => a.a - b.a); // smallest wins
  console.log(`[districts] ${list.length} from ${src}`);
  return {
    real: src !== 'fallback',
    at(x: number, z: number): Kind {
      for (const d of list) if (x >= d.b.minX && x <= d.b.maxX && z >= d.b.minZ && z <= d.b.maxZ && pointInRing(x, z, d.ring)) return d.kind;
      return 'none';
    },
  };
}
export const inOldCity = (x: number, z: number) => pointInRing(x, z, CENTER) ? 'historic_center' : pointInRing(x, z, MOLD) ? 'moldavanka' : null;
