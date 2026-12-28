// Collects everything the pipeline emits and bins it into tiles.
import fs from 'node:fs';
import { TILE, encodeTile, T, W, LAMP_INFO, type Inst, type Wire, type Face, type TileData } from '../../../src/systems/infra/format.ts';
import { hash3 } from '../../../src/shared/rng.ts';
import { occupied, PointGrid } from './world.ts';
import { baseAt, crossesDeck, crossesRing, crossesView, hitsGarland, level, why } from './levels.ts';
import { headingToDir, dirToHeading } from '../../../src/shared/coords.ts';
export { T, W, headingToDir, dirToHeading };

export const insts: Inst[] = [], wires: Wire[] = [], faces: (Face & { tx?: [string, string] })[] = [];
export const lampGrid = new PointGrid<{ hx: number; hz: number; type: number }>(24);
export const poleGrid = new PointGrid<{ i: Inst; top: number }>(24);
const POLES = new Set<number>([T.LAMP_CONC, T.LAMP_STEEL, T.LAMP_STEEL2, T.OHL_STEEL, T.OHL_STEEL_LAMP, T.OHL_CONC, T.OHL_CONC_LAMP, T.OHL_LATTICE, T.ORNATE1, T.ORNATE3, T.ORNATE5, T.LAMP_PARK, T.WOOD_LAMP, T.WOOD, T.UTIL_CONC, T.UTIL_CONC_LAMP, T.RAIL_MAST, T.SIG_POST, T.SIG_PED, T.SIGN_POST, T.NAME_POST, T.BIGBOARD, T.CITYLIGHT, T.TUMBA, T.POLE_TRAFO]);

export function put(type: number, x: number, z: number, hdg: number, o: Partial<Inst> = {}): Inst {
  const i: Inst = { type, v: 0, x, z, hdg, p: 0, y: 0, e: 0, seed: hash3(x, z, type) & 0xffff, b: baseAt(x, z), ...o };
  insts.push(i);
  if (POLES.has(type)) { occupied.add(x, z, type === T.SIG_POST ? 'sig' : 'p'); poleGrid.add(x, z, { i, top: 8 }); }
  if (LAMP_INFO[type]) { const d = headingToDir(hdg); lampGrid.add(x, z, { hx: d.x, hz: d.z, type }); }
  return i;
}
const LOOSE = new Set<number>([W.LV, W.SERVICE, W.CABLE, W.BUNDLE, W.STAY]);
/** may a cable hang between these two points? Not over a deck, a landmark's clear ring, the Opera view or the Deribasivska garlands. */
export function spanFree(ax: number, az: number, bx: number, bz: number): boolean {
  if (crossesDeck(ax, az, bx, bz, level())) { why.wireDeck++; return false; } if (crossesRing(ax, az, bx, bz)) { why.wireRing++; return false; }
  if (crossesView(ax, az, bx, bz)) { why.wireView++; return false; } if (hitsGarland(ax, az, bx, bz)) { why.garland++; return false; } return true;
}
/** ya / yb: absolute surface height under each end; left out = from the current level */
export function wire(kind: number, ax: number, az: number, ah: number, bx: number, bz: number, bh: number, sag = 0, col = 0, ends?: [number | undefined, number | undefined]) {
  const l = Math.hypot(bx - ax, bz - az, bh - ah); if (l < 0.05) return;
  if (l > 3 && LOOSE.has(kind) && !spanFree(ax, az, bx, bz)) return;
  const [ya, yb] = ends ?? [baseAt(ax, az), baseAt(bx, bz)]; wires.push({ kind, ax, az, ah, bx, bz, bh, sag, col, ya, yb });
}
export function face(art: number, x: number, z: number, y: number, hdg: number, w: number, h: number, tx?: [string, string], flags = 0) {
  faces.push({ art, x, z, y, hdg, w, h, flags, text: 0xffff, tx, b: baseAt(x, z) });
}
/** true if a lamp already lights this side here (facing roughly the same way) */
export function lampNear(x: number, z: number, r: number, hx = 0, hz = 0): boolean {
  for (const l of lampGrid.near(x, z, r)) if (l.dist < r * 0.45 || (hx === 0 && hz === 0) || l.d.hx * hx + l.d.hz * hz > 0.3) return true;
  return false;
}

/** other agents read these files while we write: replace in one step */
export function atomic(f: string, b: Uint8Array | string) { const t = f + '.tmp'; fs.writeFileSync(t, b); fs.renameSync(t, f); }
/** after the index is out */
export function dropOld(dir: string, keys: string[]) { const k = new Set(keys.map((q) => q + '.bin')); for (const f of fs.readdirSync(dir)) if (!k.has(f)) fs.rmSync(`${dir}/${f}`); }
export function writeTiles(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  const m = new Map<string, TileData>();
  const g = (x: number, z: number) => { const k = Math.floor(x / TILE) + '_' + Math.floor(z / TILE); let t = m.get(k); if (!t) m.set(k, (t = { inst: [], wires: [], faces: [], texts: [] })); return t; };
  for (const i of insts) g(i.x, i.z).inst.push(i);
  for (const w of wires) g((w.ax + w.bx) / 2, (w.az + w.bz) / 2).wires.push(w);
  for (const f of faces) { const t = g(f.x, f.z); if (f.tx) { let n = t.texts.findIndex((q) => q[0] === f.tx![0]); if (n < 0) n = t.texts.push(f.tx) - 1; f.text = n; } t.faces.push(f); }
  let bytes = 0; const keys: string[] = [];
  for (const [k, t] of m) { const [cx, cz] = k.split('_').map(Number); const b = encodeTile(cx, cz, t); bytes += b.length; keys.push(k); atomic(`${dir}/${k}.bin`, b); }
  return { tiles: keys, bytes };
}
