// Self-check: builds the real geometry of every tile (worker code, LOD 0 and 1) and looks for NaN / Infinity.
//   pnpm exec tsx tools/pipeline/props/check.ts [dir]      exit code 1 when anything is wrong
import fs from 'node:fs';
import { TYPES, CATALOG, type PropDef } from '../../../src/systems/props/catalog.ts';
import { SUB, type TileFile } from '../../../src/systems/props/format.ts';
import { arches, archAt, cleared, hung, inCrown, poleClash, Pts, inYard, isTaken, onStreet, onTram, roads, solidR, spanInStreet, suppressed, YARD_LIFE } from './guard.ts';
import { Segs } from './raster.ts';
let out: any; (globalThis as any).self = globalThis; (globalThis as any).postMessage = (m: any) => { out = m; };
await import('../../../src/systems/props/worker.ts'); const run = (p: any) => { (globalThis as any).onmessage({ data: { id: 0, payload: p } }); if (out.error) throw new Error(out.error); return out.result; };
/** Rules every tile must keep, counted on the finished files. */
export function audit(dir: string, types: readonly string[]) {
  const o = { rows: { n: 0, bad: 0 }, gates: 0, gatesInStreet: 0, barrierInStreet: 0, walkCrossed: 0, roadCrossed: 0, arches: arches.length, archesBlocked: 0, inZones: 0, suppressed: 0, onOthersFurniture: 0, yardLifeInYards: 0, nearPole: 0, twins: 0, inCrown: 0, yardKinds: {} as Record<string, number>, ex: [] as string[] }, kinds = o.yardKinds, blocked = new Set<any>(), own = new Pts<[number, number, string]>(), bars = new Segs<number>(32); const ex = (k: string, x: number, z: number) => { if (o.ex.length < 24) o.ex.push(`${k}@${x.toFixed(1)},${z.toFixed(1)}`); };
  const ok = (a: any): boolean => a === undefined || (typeof a === 'number' ? Number.isFinite(a) : typeof a === 'string' ? true : Array.isArray(a) && a.every(ok));
  for (const f of fs.readdirSync(dir)) for (const [k, d] of Object.entries((JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')) as TileFile).c)) {
    const [cx, cz] = k.split('_').map(Number), ox = cx * SUB, oz = cz * SUB; for (const l of [d.p, d.b, d.g, d.f]) for (const r of (l ?? []) as any[]) { o.rows.n++; if (!ok(r)) o.rows.bad++; if (suppressed(r[l === d.p ? 6 : l === d.b ? 4 : l === d.g ? 8 : 5])) o.suppressed++; }
    for (const q of d.p ?? []) { const t = types[q[0]] as any, x = ox + q[2] / 100, z = oz + q[3] / 100, r = CATALOG[t as keyof typeof CATALOG] ? solidR(t) : 0, y = q[4] * D; if (cleared(x, z)) o.inZones++; if (isTaken(x, z)) o.onOthersFurniture++; if (!q[6] && YARD_LIFE.has(t) && inYard(x, z)) { o.yardLifeInYards++; kinds[t] = (kinds[t] ?? 0) + 1; } if (!hung(t, q[1])) { if (poleClash(t, x, z, y)) o.nearPole++; for (const u of own.near(x, z, 0.6)) if (u[2] !== 'lift_gate' && t !== 'lift_gate') { o.twins++; break; } own.add([x, z, t]); if (inCrown(t, x, z)) o.inCrown++; } const a = r ? archAt(x, z, r) : null; if (a) { blocked.add(a); ex('arch:' + t, x, z); } if (t === 'lift_gate') { o.gates++; if (spanInStreet(x + Math.cos(y) * 2, z - Math.sin(y) * 2, y, 4)) o.gatesInStreet++; } }
    for (const q of d.g ?? []) { const x = ox + q[1] / 100, z = oz + q[2] / 100; o.gates++; if (cleared(x, z)) o.inZones++; if (spanInStreet(x, z, q[3] * D, q[4] / 100 - 0.1)) { o.gatesInStreet++; ex('gate', x, z); } const a = archAt(x, z, 0); if (a && (q[7] < 80 || q[4] / 100 < a.h * 2 - 0.3)) { blocked.add(a); ex('archgate', x, z); } }
    for (const q of d.b ?? []) { const p = q[5].map((v, i) => v / 100 + (i % 2 ? oz : ox)); const n = p.length; const own = p.slice(q[3] & 1 ? 2 : 0, q[3] & 2 ? n - 2 : n); if (own.length >= 4) bars.add(own, 0); for (let i = 0; i + 3 < own.length; i += 2) { const l = Math.hypot(own[i + 2] - own[i], own[i + 3] - own[i + 1]), m = Math.max(1, Math.ceil(l / 0.5)); let st = false; for (let j = 0; j < m; j++) { const u = (j + 0.5) / m, x = own[i] + (own[i + 2] - own[i]) * u, z = own[i + 1] + (own[i + 3] - own[i + 1]) * u; if (cleared(x, z)) o.inZones++; const a = archAt(x, z, 0); if (a && !blocked.has(a)) { blocked.add(a); ex('archbar', x, z); } if (onStreet(x, z, 0.5, false) || onTram(x, z, 1)) st = true; } if (st) o.barrierInStreet++; } }
  }
  o.archesBlocked = blocked.size; const hit = (x0: number, z0: number, x1: number, z1: number) => { const ax = x1 - x0, az = z1 - z0; for (const s of bars.near(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1))) { const bx = s[2] - s[0], bz = s[3] - s[1], Q = ax * bz - az * bx; if (Math.abs(Q) < 1e-9) continue; const t = ((s[0] - x0) * bz - (s[1] - z0) * bx) / Q, u = ((s[0] - x0) * az - (s[1] - z0) * ax) / Q; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true; } return false; };
  for (const [n, at, key] of [[roads.graph.edgeCount, (i: number) => roads.graph.edge(i) as any, 'roadCrossed'], [roads.walk.edgeCount, (i: number) => roads.walk.edge(i) as any, 'walkCrossed']] as const) for (let i = 0; i < n; i++) { const e = at(i); if (e.bridge || e.tunnel || e.passage || e.restricted) continue; for (let k = 0; k + 3 < e.pts.length; k += 2) if (hit(e.pts[k], e.pts[k + 1], e.pts[k + 2], e.pts[k + 3])) { o[key]++; ex(key, e.pts[k], e.pts[k + 1]); } }
  return o;
}
const H = (x: number, z: number) => 30 + Math.sin(x / 37) * 1.2 + Math.cos(z / 23) * 0.9, D = Math.PI / 180;
const finite = (a: ArrayLike<number>) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; };
export function checkGeometry(dir = 'public/data/props/t', max = 12, only?: string[]) {
  let chunks = 0, badChunks = 0, badItems = 0; const seen: string[] = [];
  const meshBad = (r: any) => ['solid', 'cut', 'glass'].some((k) => r[k] && !(finite(r[k].pos) && finite(r[k].uv)));
  for (const f of fs.readdirSync(dir)) if (!only || only.includes(f.replace('.json', ''))) for (const [k, d] of Object.entries((JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')) as TileFile).c)) {
    const [cx, cz] = k.split('_').map(Number), ox = cx * SUB, oz = cz * SUB; chunks++;
    const props = (d.p ?? []).map((q) => ({ t: q[0], v: q[1], x: q[2] / 100, y: H(ox + q[2] / 100, oz + q[3] / 100), z: q[3] / 100, r: q[4] * D, sx: (CATALOG[TYPES[q[0]]] as PropDef).slope === false ? 0.02 : 0, sz: 0, b: 1, text: q[7] }));
    const barriers = (d.b ?? []).map((q) => { const p = q[5].map((v) => v / 100), y: number[] = []; for (let i = 0; i < p.length; i += 2) y.push(H(ox + p[i], oz + p[i + 1])); return { k: q[0], h: q[1] / 100, s: q[2], p, y, g0: !!(q[3] & 1), g1: !!(q[3] & 2), e1: !!(q[3] & 8) }; });
    const gates = (d.g ?? []).map((q) => { const y = H(ox + q[1] / 100, oz + q[2] / 100); return { k: q[0], x: q[1] / 100, z: q[2] / 100, rot: q[3] * D, w: q[4] / 100, h: q[5] / 100, s: q[6], open: q[7] / 100, y, ya: y - 0.05, yb: y + 0.05, num: q[9] || undefined, note: q[10] || undefined }; });
    const fountains = (d.f ?? []).map((q) => ({ x: q[0] / 100, y: 30, z: q[1] / 100, r: q[2] / 100, s: q[3] }));
    for (const lod of [0, 1]) { const base = { kind: 'chunk', lod, props: [], barriers: [], gates: [], fountains: [] }; if (!meshBad(run({ ...base, props, barriers, gates, fountains }))) continue; if (lod === 0) badChunks++;
      for (const [name, list] of [['props', props], ['barriers', barriers], ['gates', gates], ['fountains', fountains]] as const) list.forEach((it: any, i: number) => { if (meshBad(run({ ...base, [name]: [it] }))) { if (lod === 0) badItems++; if (seen.length < max) seen.push(`${k} lod${lod} ${name}[${i}] ${name === 'props' ? TYPES[it.t] : 'kind ' + it.k} ${JSON.stringify((d as any)[name[0]][i])}`.slice(0, 260)); } }); }
  }
  return { chunks, badChunks, badItems, seen };
}
if (process.argv[1]?.endsWith('check.ts')) { const dir = process.argv[2] ?? 'public/data/props/t'; console.log(JSON.stringify(audit(dir, JSON.parse(fs.readFileSync(dir + '/../index.json', 'utf8')).types))); if (process.argv[3] === 'audit') process.exit(0); const r = checkGeometry(dir); console.log(JSON.stringify(r, null, 1)); process.exit(r.badItems ? 1 : 0); }
