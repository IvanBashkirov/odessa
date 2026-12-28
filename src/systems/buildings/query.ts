// Facade facts for other layers (cats on sills, yard furniture), derived on demand from the same plan the facades are built from.
import type { YardPassage, YardWall, Sill } from './api';
import { gAt, makeBldg, type Bldg } from './bldg';
import type { TileBuilding } from './format';
import { winSize } from './lod';
import { bayX, foreignCuts, GND, planOf, type Plan } from './plan';
import { styleOf, type Style } from './style';

export interface Facts { sills: Sill[]; walls: YardWall[]; passages: YardPassage[] }
/** families that draw a projecting sill, and how deep it is (m) */
const SILL: Record<string, number> = { historic: 0.09, moldavanka: 0.08, stalinka: 0.09, khrushchyovka: 0.09, panel9: 0.07, panel16: 0.07, brick_block: 0.08, private_house: 0.08, dacha: 0.08, public_soviet: 0.08, office: 0.07, sanatorium: 0.08 };
const compass = (nx: number, nz: number) => ((Math.atan2(nx, -nz) * 180) / Math.PI + 360) % 360;

/** ox, oz: world position of the tile origin; heightAt: terrain */
export function factsOf(rec: TileBuilding, ox: number, oz: number, heightAt: (x: number, z: number) => number, kinds: readonly string[]): Facts {
  const g: number[] = []; for (const r of [rec.r, ...(rec.h ?? [])]) for (let i = 0; i < r.length; i += 2) g.push(heightAt(r[i] / 100 + ox, r[i + 1] / 100 + oz));
  const b: Bldg = makeBldg(rec, ox, oz, g, 0, kinds), s: Style = styleOf(b), P: Plan = planOf(b, s, ox, oz); const id = rec.o ?? rec.i; const out: Facts = { sills: [], walls: [], passages: [] };
  const raised = b.yMin !== null && rec.m! > 25; const d = SILL[b.fam];
  P.walls.forEach((p) => {
    const w = p.w, f = w.f; if (w.nh >= 0 || f.len < 0.5 || raised) return; const heading = compass(f.nx, f.nz);
    const fc = P.arched ? foreignCuts(P, p, 0.02, 0.2) : [];
    if (d) p.gnd.forEach((q, c) => { if (q !== GND.WIN) return; const z = winSize(p, s, s.h0), x = bayX(p, c + 0.5), a = x - z.w / 2, e = x + z.w / 2; if (p.arches.some((v) => e > v.x0 - 0.1 && a < v.x1 + 0.1) || fc.some(([u, v]) => e + 0.3 > u && a - 0.3 < v)) return; out.sills.push({ x: f.X(x, d / 2), y: P.yF + z.sill, z: f.Z(x, d / 2), heading }); });
    if (w.cls === 'S') return; // yard side: everything that does not face a street
    const at = (x: number) => ({ x: f.X(x, 0), z: f.Z(x, 0), y: gAt(w, x) }); const doors: YardWall['doors'] = []; p.gnd.forEach((q, c) => { if (q === GND.DOOR || q === GND.SHOPDOOR || q === GND.GARAGE) doors.push({ ...at(bayX(p, c + 0.5)), kind: q === GND.DOOR ? 'door' : q === GND.GARAGE ? 'garage' : 'shop' }); });
    const storeys: number[] = []; for (let k = 0; k < P.L; k++) storeys.push(P.fy(k));
    out.walls.push({ id, wall: w.ring * 1000 + w.e, a: at(0), b: at(f.len), heading, storeys, eave: b.top, doors, arches: p.arches.map((v) => ({ ...at((v.x0 + v.x1) / 2), width: v.x1 - v.x0, height: v.h })) });
  });
  for (const q of rec.P ?? []) out.passages.push({ id, line: [q.p[0] / 100 + ox, q.p[1] / 100 + oz, q.p[2] / 100 + ox, q.p[3] / 100 + oz], width: q.w, ends: q.e.map((c) => (P.walls.find((p) => p.w.ring * 1000 + p.w.e === c)?.w.cls === 'S' ? 'street' : 'yard')) as ['street' | 'yard', 'street' | 'yard'] });
  return out;
}
