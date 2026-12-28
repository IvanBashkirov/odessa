// Mirrors every src/landmarks/*/manifest.json into public/data/landmarks/{zones,suppress}.json for pipelines.
//   pnpm exec tsx src/systems/landmarks/write-zones.ts
import fs from 'node:fs';
import path from 'node:path';
import { geoToWorld } from '../../shared/coords.ts';
import type { LandmarkManifest } from './api.ts';
import { collectZones, osmKey } from './zones.ts';

const root = path.resolve('src/landmarks');
const ms: LandmarkManifest[] = [];
for (const d of fs.readdirSync(root).sort()) {
  const f = path.join(root, d, 'manifest.json');
  if (d.startsWith('_') || !fs.existsSync(f)) continue;
  try {
    const m = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (m.id !== d) console.warn(`warning: ${f} id "${m.id}" != folder "${d}"`);
    ms.push(m);
  } catch (e) { console.error(`skipping ${f}: ${e}`); }
}
const byLandmark: Record<string, string[]> = {};
for (const m of ms) byLandmark[m.id] = (m.suppressOsm ?? []).map((o) => osmKey(o.type, o.id));
const r2 = (v: number) => Math.round(v * 100) / 100;
const clear = Object.fromEntries(Object.entries(collectZones(ms)).map(([l, zs]) => [l, zs.map((z) => ({ landmark: z.landmark, ring: z.ring.map(r2) }))]));
const landmarks = ms.map((m) => { const p = geoToWorld(m.lat, m.lon); return { id: m.id, name: m.name, nameEn: m.nameEn, x: r2(p.x), z: r2(p.z), radius: m.radius }; });

const out = path.resolve('public/data/landmarks');
fs.mkdirSync(out, { recursive: true });
const put = (n: string, v: unknown) => { const f = path.join(out, n), t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, f); };
put('zones.json', { landmarks, clear });
put('suppress.json', { suppressed: [...new Set(Object.values(byLandmark).flat())].sort(), byLandmark });
console.log(`${ms.length} landmarks, ${Object.values(byLandmark).flat().length} suppressed ids, zones: ${Object.entries(clear).map(([k, v]) => `${k}=${v.length}`).join(' ') || 'none'}`);
