// Lived-in edges: things against the house walls on the paved aprons of the old centre, benches and bins along ordinary avenues,
// and what every Soviet block has (notice boards, a transformer hut, a corner for the children, a place for the rubbish).
import fs from 'node:fs';
import { blds, counts, mode, placed, hwSegs, kindAt, log, put, R, rng, roads, seedOf, tryPut, wayS, yawTo } from './world.ts';
import { inYard, onStreet, Pts, YARD_LIFE } from './guard.ts';
import { F, HARD, Segs } from './raster.ts';
import { dumpSite, playgrounds, SOV_ENT } from './places.ts';
import { loadTerrain } from '../../lib/terrain.ts';
import { makeBldg } from '../../../src/systems/buildings/bldg.ts';
import { styleOf } from '../../../src/systems/buildings/style.ts';
import { bayX, GND, planOf } from '../../../src/systems/buildings/plan.ts';
import type { ApronFile, TileFile } from '../../../src/systems/buildings/format.ts';
import type { PropType } from '../../../src/systems/props/catalog.ts';
import { weighted } from '../../../src/shared/rng.ts';

/** aprons count as pavement in the raster */
const dep = new Segs<[number, number]>(16), apr: { f: string; ids: Set<string> }[] = [];
export function loadAprons() {
  let n = 0; try { for (const f of fs.readdirSync('public/data/buildings/a')) { if (!f.endsWith('.json')) continue; const [tx, tz] = f.split('.')[0].split('_').map(Number), j = JSON.parse(fs.readFileSync('public/data/buildings/a/' + f, 'utf8')) as ApronFile, ids = new Set<string>(); for (const a of j.a) { ids.add(a.i); n++; const nx = a.n[0] / 1000, nz = a.n[1] / 1000; for (let i = 0; i + 5 < a.p.length; i += 3) { const x0 = tx * 512 + a.p[i] / 100, z0 = tz * 512 + a.p[i + 1] / 100, d0 = a.p[i + 2] / 100, x1 = tx * 512 + a.p[i + 3] / 100, z1 = tz * 512 + a.p[i + 4] / 100, d1 = a.p[i + 5] / 100; dep.add([x0, z0, x1, z1], [d0, d1]); R.poly([[x0, z0, x1, z1, x1 + nx * d1, z1 + nz * d1, x0 + nx * d0, z0 + nz * d0]], F.WALK); } } apr.push({ f, ids }); } } catch { log('no aprons yet'); }
  log('aprons', n);
}
const FOOD = /^(cafe|restaurant|bar|pub|fast_food|ice_cream|coffee|bakery|confectionery|pastry)$/, GROCER = /^(convenience|supermarket|greengrocer|butcher|alcohol|farm|grocery|general|seafood)$/;
/** against the wall, within the apron only: the footway beside it stays clear for walking */
export function wallside() {
  const T = loadTerrain(), kinds = JSON.parse(fs.readFileSync('public/data/buildings/index.json', 'utf8')).districtKinds; let n = 0, walls = 0;
  for (const { f, ids } of apr) {
    let j: TileFile; try { j = JSON.parse(fs.readFileSync('public/data/buildings/t/' + f, 'utf8')); } catch { continue; } const ox = j.tx * 512, oz = j.tz * 512;
    for (const rec of j.b) {
      if (!ids.has(rec.i)) continue; let P; try { const g: number[] = []; for (const ring of [rec.r, ...(rec.h ?? [])]) for (let i = 0; i < ring.length; i += 2) g.push(T.heightAt(ring[i] / 100 + ox, ring[i + 1] / 100 + oz)); const b = makeBldg(rec, ox, oz, g, 0, kinds); P = planOf(b, styleOf(b), ox, oz); } catch { counts.wall_plan_failed = (counts.wall_plan_failed ?? 0) + 1; continue; }
      P.walls.forEach((p, wi) => {
        if (p.hidden || p.w.ring || !p.n) return; const r = rng(rec.i, 900 + wi), w = p.w.f, L = w.len, ax = w.ox, az = w.oz, tx = w.rx, tz = w.rz, nx = w.nx, nz = w.nz, out = yawTo(nx, nz);
        const depth = (s: number) => { const q = dep.nearest(ax + tx * s, az + tz * s, 0.5); return q && Math.abs(q.tx * tx + q.tz * tz) > 0.97 ? Math.min(...q.v) : 0; }, taken: [number, number][] = []; walls++;
        const at = (ty: PropType, s: number, hw: number, d: number, yaw = out, o: { off?: number; text?: string; v?: number } = {}) => { if (s < 0.75 + hw || s > L - 0.75 - hw || taken.some(([a, b]) => Math.abs(a - s) < b + hw + 0.05)) return false; if (Math.min(depth(s - hw), depth(s), depth(s + hw)) + 0.03 < (o.off ?? 0) + d) return false; const e = (o.off ?? 0) + d / 2 + 0.04, x = ax + tx * s + nx * e, z = az + tz * s + nz * e; if (inYard(x, z) || onStreet(x, z, 0, false)) return false; if (put(ty, x, z, yaw, o.v ?? Math.floor(r() * 997), { lift: 18, text: o.text }) === false) return false; if (ty !== 'doormat') taken.push([s, hw]); n++; return true; };
        const doorAt = new Set<number>(); for (let c = 0; c < p.n; c++) if (p.gnd[c] === GND.DOOR || p.gnd[c] === GND.SHOPDOOR || p.gnd[c] === GND.ARCH || p.gnd[c] === GND.GARAGE) { const m = bayX(p, c) + p.bw / 2; doorAt.add(c); taken.push([m, p.gnd[c] === GND.ARCH || p.gnd[c] === GND.GARAGE ? 1.9 : 0.62]); } for (const a of p.arches) taken.push([(a.x0 + a.x1) / 2, (a.x1 - a.x0) / 2 + 0.3]);
        const any = (ty: PropType, s: number, ds: number[], hw: number, d: number, yaw = out, o: { off?: number; v?: number } = {}) => ds.some((k) => at(ty, s + k, hw, d, yaw, o)); const shopN = p.shops.filter((q) => q.door >= 0 && depth(bayX(p, q.door) + p.bw / 2) > 0).length; counts.apron_shops = (counts.apron_shops ?? 0) + shopN;
        const mat = (s: number, pr: number) => { if (r() < pr) { const t = taken.splice(0); at('doormat', s, 0.45, 0.52); taken.push(...t); } };
        for (const sh of p.shops) { if (sh.door < 0) continue; const s = bayX(p, sh.door) + p.bw / 2, side = r() < 0.5 ? 1 : -1; mat(s, 0.75); if (FOOD.test(sh.kind)) { if (r() < 0.5) { at('flower_tub', s - 0.95, 0.27, 0.55); at('flower_tub', s + 0.95, 0.27, 0.55); } if (r() < 0.8) any('a_board', s, [side * 1.6, -side * 1.6, side * 2.3, -side * 2.3, side * 1.1, -side * 1.1], 0.24, 0.56, out + Math.PI / 2, { off: 0.1, v: /bakery|confect|pastry/.test(sh.kind) ? 2 : /restaurant|bar|pub/.test(sh.kind) ? (r() < 0.5 ? 1 : 4) : 0 }); } else if (GROCER.test(sh.kind)) { if (r() < 0.85) any('crates', s, [side * 1.4, -side * 1.4, side * 2.1, -side * 2.1], 0.6, 0.95); if (r() < 0.35) any('a_board', s, [-side * 1.5, side * 2.4], 0.24, 0.56, out + Math.PI / 2, { off: 0.1, v: 3 }); } else if (/florist/.test(sh.kind)) for (const k of [-1.5, -0.95, 0.95, 1.5]) at('flower_tub', s + k, 0.27, 0.55); else if (r() < 0.3) at('flower_tub', s + side * 1, 0.27, 0.55); }
        for (const c of doorAt) if (p.gnd[c] === GND.DOOR) { const s = bayX(p, c) + p.bw / 2; mat(s, 0.55); const side = r() < 0.5 ? 1 : -1; if (r() < 0.36) at('door_chair', s + side * 1.05, 0.24, 0.5); if (r() < 0.32) at('flower_tub', s - side * 0.95, 0.27, 0.55); }
        for (let c = 0; c < p.n; c++) if ((p.gnd[c] === GND.WIN || p.gnd[c] === GND.BLANK) && r() < 0.06) at('cellar_hatch', bayX(p, c) + p.bw / 2, 0.64, 0.86);
      });
    }
  }
  log('wallside', n, 'on', walls, 'walls');
}

const LIVE = new Set(['khrushchyovka', 'panel', 'stalinist', 'village', 'private', 'moldavanka', 'old_suburb', 'modern', 'industrial']);
/** a bench and a bin now and then along ordinary streets with a footway, on the side of the houses, facing the street */
export function avenues() {
  const W = roads.walk, G = roads.graph, seen = new Pts<[number, number]>(); let nb = 0, nn = 0;
  for (const b of blds.length ? HAVE() : []) seen.add(b);
  for (let i = 0; i < W.edgeCount; i++) {
    const e = W.edge(i); if (e.kind !== 'sidewalk' || e.length < 14 || e.width < 1.3) continue; const P = e.pts, h = (P.length >> 2) * 2, kd = kindAt(P[h], P[h + 1]); if (!LIVE.has(kd)) continue; const rd = e.road >= 0 ? G.edge(e.road) : null; if (!rd || /service|track|trunk/.test(String(rd.cls))) continue; const big = /primary|secondary|tertiary/.test(String(rd.cls)), gap = kd === 'private' || kd === 'industrial' ? 150 : big ? 48 : 70; const r = rng('ave' + Math.round(P[0] * 3) + '_' + Math.round(P[1] * 3)); let acc = 0, s = r() * gap;
    for (let k = 0; k + 3 < P.length; k += 2) { const dx = P[k + 2] - P[k], dz = P[k + 3] - P[k + 1], l = Math.hypot(dx, dz) || 1e-6, tx = dx / l, tz = dz / l; for (; s < acc + l; s += gap * (0.7 + r() * 0.6)) { const x0 = P[k] + tx * (s - acc), z0 = P[k + 1] + tz * (s - acc), q = hwSegs.nearest(x0, z0, 22, (v) => !v.foot && v.c !== 'service'); if (!q) continue; const sd = (x0 - q.x) * -tz + (z0 - q.z) * tx > 0 ? 1 : -1, ox = -tz * sd, oz = tx * sd; let ok = false; for (const o of [e.width / 2 + 0.6, e.width / 2 + 1.1]) { const x = x0 + ox * o, z = z0 + oz * o; if (inYard(x, z)) break; let near = false; for (const _ of seen.near(x, z, 26)) { near = true; break; } if (near) break; const ty = weighted(r, kd === 'modern' ? [['bench_modern', 1]] : [['bench_soviet', 5], ['bench_plain', 2], ['bench_modern', 1]]) as PropType; if (!tryPut(ty, x, z, yawTo(-ox, -oz), seedOf(i, Math.round(s)), [2.1, 0.8], HARD)) continue; seen.add([x, z]); nb++; ok = true; if (r() < 0.75 && tryPut(kd === 'modern' ? 'bin_modern' : 'bin_tip', x + tx * 2.1, z + tz * 2.1, yawTo(-ox, -oz), seedOf(i, 7), [0.5, 0.5], HARD)) nn++; break; } void ok; } acc += l; }
  } log('avenue benches', nb, 'bins', nn);
}
const HAVE = () => placed.filter((p) => /^bench/.test(p[2])).map((p) => [p[0], p[1]] as [number, number]);

export function blocks() {
  const n0 = { ...counts };
  let boards = 0, huts = 0, plays = 0, dumps = 0; const YARD = HARD | F.WALK | F.PATH | F.SPORT; const pg = new Pts<[number, number]>(), hut = new Pts<[number, number]>(), du = new Pts<[number, number]>(); for (const p of playgrounds) pg.add([p.x, p.z]); for (const p of placed) { if (/^(swing|slide|sandbox|playset|carousel)$/.test(p[2])) pg.add([p[0], p[1]]); if (p[2] === 'dumpster') du.add([p[0], p[1]]); } for (const b of blds) if (b.fam === 'service' && b.area < 80) hut.add([b.cx, b.cz]);
  const none = (g: Pts<[number, number]>, x: number, z: number, d: number) => { for (const _ of g.near(x, z, d)) return false; return true; };
  for (const { b, L, ts, P, out, tx, tz } of SOV_ENT) {
    const r = rng(b.id, 31); void tx; void tz;
    mode.yardLife = false; // courtyards has no boards at Soviet entrances; everything below is theirs inside their yards
    ts.forEach((t, i) => { if (i % 2 && r() < 0.6) return; for (const [s, o] of [[-2.5, 1.5], [2.6, 1.5], [-2.6, 3.4], [2.7, 3.4], [-3.4, 4.6]]) { const w = P(t + s, o); if (tryPut('notice_board', w[0], w[1], out, seedOf(b.id, i), [1.4, 0.5], HARD)) { boards++; return; } } });
    mode.yardLife = true; const c = P(L / 2, 14); if (b.kind !== 'historic_center' && none(hut, c[0], c[1], 125) && r() < 0.75) for (let k = 0; k < 30; k++) { const w = P(r() * L, 15 + r() * 22); if (!tryPut('transformer', w[0], w[1], out + (r() < 0.5 ? 0 : Math.PI), seedOf(b.id, 2), [5, 4.6], YARD, { text: 'ТП-' + (100 + (seedOf(b.id, 4) % 880)) })) continue; hut.add(w); huts++; break; }
    if (none(pg, c[0], c[1], 85)) { const got: [number, number][] = []; for (const [ty, bx] of [['sandbox', [3.2, 3.2]], ['swing', [4.4, 3.4]], ['slide', [2.2, 5]], ['carousel', [3, 3]], ['bench_soviet', [2.4, 1.4]]] as [PropType, [number, number]][]) for (let k = 0; k < 14; k++) { const g = got[0], w = g ? [g[0] + (r() - 0.5) * 17, g[1] + (r() - 0.5) * 17] as [number, number] : P(4 + r() * Math.max(1, L - 8), 11 + r() * 14); if (tryPut(ty, w[0], w[1], out + (ty === 'bench_soviet' ? Math.PI : Math.floor(r() * 4) * 1.5708), Math.floor(r() * 997), bx, YARD)) { got.push(w); break; } } if (got.length) { plays++; pg.add(got[0]); } }
    if (none(du, c[0], c[1], 115)) for (let k = 0; k < 24; k++) { const w = P(r() * L, 12 + r() * 20); if (!R.freeBox(w[0], w[1], out, 5.6, 3.4, HARD | F.WALK | F.SPORT)) continue; const q = wayS.nearest(w[0], w[1], 12, (v) => v.road); if (!q) continue; dumpSite(w[0], w[1], r, undefined, false); du.add(w); dumps++; break; }
  } void [boards, huts, plays, dumps]; mode.yardLife = false; log('blocks, written: ' + ['notice_board', 'transformer', 'swing', 'slide', 'sandbox', 'carousel', 'bench_soviet', 'dumpster'].map((k) => k + ' ' + ((counts[k] ?? 0) - (n0[k] ?? 0))).join(', '));
}
void YARD_LIFE;
