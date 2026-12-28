// High-voltage lines and tall industrial things → hv.json (global list, streamed by distance at runtime).
import fs from 'node:fs';
import { loadOsm, project, parseLength, toPolygons } from '../../lib/osm.ts';
import { lonToX, latToZ, dirToHeading } from '../../../src/shared/coords.ts';
import { ringCentroid, ringArea } from '../../../src/shared/geom.ts';
import { hash3 } from '../../../src/shared/rng.ts';
import { T } from './out.ts';
const nodes = new Map((loadOsm('nodes') as any[]).map((n) => [n.id, n]));
const r1 = (v: number) => Math.round(v * 10) / 10;
type Tw = { x: number; z: number; type: number; dir: number[][]; id: number }; const tw = new Map<number, Tw>(); const lines: { t: number; ids: number[] }[] = [];
for (const w of loadOsm('areas') as any[]) { if (w.type !== 'way' || w.tags?.power !== 'line' || !w.geometry) continue; const v = parseInt(w.tags.voltage || '110000'), c = parseInt(w.tags.cables || '3'); const type = v >= 220000 ? T.HV330 : c >= 6 ? T.HV110_2 : T.HV110_1; const p = project(w.geometry); const ids: number[] = [];
  w.nodes.forEach((id: number, i: number) => { const n = nodes.get(id) as any; const end = i === 0 || i === w.nodes.length - 1; if (!end && !n?.tags?.power) return; ids.push(id); let t = tw.get(id); if (!t) tw.set(id, (t = { x: p[i * 2], z: p[i * 2 + 1], type, dir: [], id })); if (type > t.type) t.type = type; for (const k of [i - 1, i + 1]) if (p[k * 2] !== undefined) { const dx = p[k * 2] - p[i * 2], dz = p[k * 2 + 1] - p[i * 2 + 1], l = Math.hypot(dx, dz) || 1; t.dir.push(k < i ? [-dx / l, -dz / l] : [dx / l, dz / l]); } }); lines.push({ t: type, ids }); }
const list = [...tw.values()], idx = new Map(list.map((t, i) => [t.id, i]));
const towers = list.map((t) => { let x = 0, z = 0; for (const d of t.dir) { const s = x * d[0] + z * d[1] < 0 ? -1 : 1; x += d[0] * s; z += d[1] * s; } return [r1(t.x), r1(t.z), t.type, Math.round(dirToHeading(x, z)), hash3(t.id % 1e6) % 100]; });
const spans: number[] = []; for (const l of lines) for (let i = 1; i < l.ids.length; i++) spans.push(idx.get(l.ids[i - 1])!, idx.get(l.ids[i])!);
// tall structures
const tall: any[] = []; const near = (x: number, z: number, r: number) => tall.some((q) => Math.hypot(q.x - x, q.z - z) < r);
const addTall = (e: any, x: number, z: number, area = 0) => { const m = e.tags.man_made, c = e.tags['tower:construction'] || '', ty = e.tags['tower:type'] || ''; const h0 = parseLength(e.tags.height); const s = hash3(e.id % 1e6) / 2 ** 32; if (near(x, z, 6)) return; let type = 0, h = 30;
  if (m === 'chimney') { type = T.CHIMNEY; h = h0 ?? 32 + s * 40 + (area > 40 ? 50 : 0); } else if (m === 'water_tower') { type = T.WATER_TOWER; h = h0 ?? 24; } else if (ty === 'watchtower' || ty === 'transition') { type = T.WATCHTOWER; h = h0 ?? 7; } else if (ty === 'bell_tower' || ty === 'cooling' || ty === 'lighting') return; else if (m === 'mast' || m === 'tower') { type = /monopole/.test(c) || (h0 && h0 <= 25 && !/lattice/.test(c)) ? T.MAST_MONO : /lattice|guyed/.test(c) || s < 0.6 ? T.MAST_LATTICE : T.MAST_MONO; h = h0 ?? (type === T.MAST_MONO ? 28 : 38 + s * 20); } else return;
  tall.push({ id: (e.type === 'node' ? 'n' : 'w') + e.id, x: r1(x), z: r1(z), type, h: r1(h), s: +s.toFixed(3) }); };
for (const n of nodes.values() as any) if (n.tags?.man_made) addTall(n, lonToX(n.lon), latToZ(n.lat));
for (const a of loadOsm('areas') as any[]) if (/^(chimney|water_tower|mast|tower)$/.test(a.tags?.man_made || '')) for (const p of toPolygons(a)) { const c = ringCentroid(p.outer); addTall(a, c.x, c.z, Math.abs(ringArea(p.outer))); }
(await import('./out.ts')).atomic('public/data/infra/hv.json', JSON.stringify({ towers, spans, tall }));
const c: any = {}; for (const t of tall) c[t.type] = (c[t.type] || 0) + 1; console.log(`[towers] pylons ${towers.length} spans ${spans.length / 2} tall`, c);
