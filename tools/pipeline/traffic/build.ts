// pnpm exec tsx tools/pipeline/traffic/build.ts → public/data/traffic/transit.json
import fs from 'node:fs';
import { loadRoads } from '../roads/lib.ts';
import { deriveTransit } from '../../../src/systems/transit/derive.ts';
const t0 = Date.now(); const D = deriveTransit(loadRoads() as any);
for (const l of D.trams) { let ma = 0; const p = l.pts; for (let i = 2; i + 3 < p.length; i += 2) { const a = Math.atan2(p[i] - p[i - 2], p[i + 1] - p[i - 1]), b = Math.atan2(p[i + 2] - p[i], p[i + 3] - p[i + 1]); ma = Math.max(ma, Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))); }
  console.log(`tram ${l.ref} ${(l.length / 1000).toFixed(1)} km closed=${l.closed} stops=${l.stops.length} maxAngle=${(ma * 57.3).toFixed(0)}° ${l.legs.map((g) => g.dest.uk).join(' ⇄ ')} single=${l.single.map((s) => (s[1] - s[0]).toFixed(0) + '@' + s[0].toFixed(0) + '#' + s[2]).join(',')} startgap=${Math.hypot(p[0] - p[p.length - 2], p[1] - p[p.length - 1]).toFixed(1)}`); }
for (const l of D.road) { console.log(`${l.mode} ${l.ref} → ${l.dest.uk} edges=${l.edges.length} stops=${l.stops.length}`, JSON.stringify((l as any)._dbg)); delete (l as any)._dbg; }
for (const l of D.rail) console.log(`rail pl.${l.platform} → ${l.dest.uk} ${(l.length / 1000).toFixed(1)} km`);
for (const l of D.shunt) console.log(`shunt ${l.length.toFixed(0)} m at ${l.pts[0].toFixed(0)},${l.pts[1].toFixed(0)}`);
console.log('crossings', D.cross.length / 3);
fs.mkdirSync('public/data/traffic', { recursive: true }); const s = JSON.stringify(D); fs.writeFileSync('public/data/traffic/transit.json', s);
console.log(`transit.json ${(s.length / 1024).toFixed(0)} KB in ${Date.now() - t0} ms`);
