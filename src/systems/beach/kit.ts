// The beach kit as data: every prop template with its versions by distance, merged into one buffer. Runs in kit.worker.ts.
import { Geo, coarse, transferables, type GeoArrays } from './geo';
import { keys, rect, uvOf } from './atlas';
import { library, type Prop } from './props';

/** versions of one template: index range of each, distance (m) up to which it is drawn; caster range and how far from the eye it casts */
export interface Tpl { start: number[]; count: number[]; to: number[]; r: number; cy: number; cast: [start: number, count: number] | null; castTo: number }
export interface KitData { main: GeoArrays; shade: GeoArrays; tpl: Record<string, Tpl> }

/** things that throw a shadow worth drawing (all from stand-ins); what lies on the sand throws none */
const FLAT = new Set(['towel', 'mat', 'toys', 'flops', 'castleHalf', 'baluster', 'flowers', 'duck', 'buoy', 'ball', 'ladder', 'waterSteps', 'nameSign']);
const BEDS = new Set(['topchan', 'topchanR', 'lounger', 'loungerF', 'loungerP']);
export interface Part { lods: [Geo, number][]; shade?: Geo; castTo?: number }

/** all at once (worker) */
export function pack(parts: Record<string, Part>): KitData { const it = packing(parts); for (;;) { const q = it.next(); if (q.done) return q.value; } }
/** the same, one template per step (main thread, between frames) */
export function* packing(parts: Record<string, Part>): Generator<void, KitData> {
  const M = new Geo(), S = new Geo(), tpl: Record<string, Tpl> = {};
  for (const [name, p] of Object.entries(parts)) {
    const near = p.lods[0][0]; let r = 0, y0 = 1e9, y1 = -1e9; for (let i = 0; i < near.n; i++) { y0 = Math.min(y0, near.pos[i * 3 + 1]); y1 = Math.max(y1, near.pos[i * 3 + 1]); }
    const cy = (y0 + y1) / 2; for (let i = 0; i < near.n; i++) r = Math.max(r, Math.hypot(near.pos[i * 3], near.pos[i * 3 + 1] - cy, near.pos[i * 3 + 2]));
    const t: Tpl = { start: [], count: [], to: [], r, cy, cast: null, castTo: p.castTo ?? 0 };
    for (const [g, to] of p.lods) { t.start.push(M.ni); t.count.push(g.ni); t.to.push(to); const b = M.n; M.add(g, 0, 0, 0); M.slot.set(g.slot.subarray(0, g.n), b); }
    if (p.shade) { t.cast = [S.ni, p.shade.ni]; S.add(p.shade, 0, 0, 0); }
    tpl[name] = t; yield;
  }
  return { main: M.arrays(), shade: S.arrays(), tpl };
}
const radius = (g: Geo) => { let r = 0; for (let i = 0; i < g.n; i++) r = Math.max(r, Math.hypot(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2])); return r; };
export function part(name: string, p: Prop): Part {
  const r = radius(p.near), end = name === 'towel' || name === 'mat' ? 170 : name === 'flops' ? 35 : name === 'toys' ? 60 : name === 'baluster' ? 400 : name === 'buoy' ? 260 : BEDS.has(name) ? 220 : Math.min(480, Math.max(45, r * 170)), lods: [Geo, number][] = [];
  if (p.hero) lods.push([p.hero, 13]);
  const nearTo = Math.min(end, name === 'baluster' || name === 'flowers' ? 24 : BEDS.has(name) ? 26 : Math.max(42, r * 16)); lods.push([p.near, nearTo]);
  if (end > nearTo) lods.push([p.far ?? coarse(p.near, Math.max(0.07, r * 0.07)), Math.min(end, p.dot ? (BEDS.has(name) ? 90 : 150) : end)]);
  if (p.dot && end > 90) lods.push([p.dot, end]);
  const small = r < 0.95 || BEDS.has(name), shade = FLAT.has(name) || r < 0.3 ? undefined : p.shade ?? coarse(p.near, small ? 0.1 : 0.22, true);
  return { lods, shade, castTo: small ? (BEDS.has(name) ? 42 : 26) : 125 };
}
export function buildKit(): KitData {
  const parts: Record<string, Part> = {}; for (const [k, p] of Object.entries(library())) parts[k] = part(k, p);
  for (const k of keys) { const g = new Geo(), h = 1 / rect(k).ar; g.brush([255, 255, 255], { glow: 1, gloss: 0.1 }); g.quad([-0.5, 0, 0], [0.5, 0, 0], [0.5, h, 0], [-0.5, h, 0], false, uvOf(k)); parts['pic:' + k] = { lods: [[g, 300]] }; }
  return pack(parts);
}
export const buffers = (k: KitData) => [...transferables(k.main), ...transferables(k.shade)];
