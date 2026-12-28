// The lower level of the Sea Terminal: the hall under the landward end of the deck, its soffit, beams and columns, the two stairs up to the plaza and the passage through the mole. Mole frame.
import { rngFor } from '@/shared/rng';
import type { MB, V3 } from './mesh';
import { winColor } from './models';
import { DECK, DECK_RING, flight, letters, type MoleKit, QUAY } from './mole';

/** underside of the slab, underside of the beams, back wall of the hall, floor of the hall */
export const SOFF = 7.2, BEAM = 6.66, BACK = -118, HALL = QUAY + 0.05;
/** stair wells [x0,z0,x1,z1]: top of the flight at x0, foot at x1 */
export const WELLS: [number, number, number, number][] = [[-171.2, -35.2, -161.4, -31.4], [-171.2, 32.25, -161.4, 36.05]];
/** service passage through the mole (OSM w613530901) */
export const PASS: [number, number] = [12.6, 18.8];

/** part of a ring on one side of an axis-parallel line */
export function cut(r: number[], axis: 0 | 1, at: number, keepLess: boolean): number[] {
  const o: number[] = [], n = r.length / 2, inside = (i: number) => (keepLess ? r[i * 2 + axis] <= at : r[i * 2 + axis] >= at);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = inside(i), b = inside(j); if (a) o.push(r[i * 2], r[i * 2 + 1]); if (a !== b) { const t = (at - r[i * 2 + axis]) / (r[j * 2 + axis] - r[i * 2 + axis]); o.push(r[i * 2] + (r[j * 2] - r[i * 2]) * t, r[i * 2 + 1] + (r[j * 2 + 1] - r[i * 2 + 1]) * t); } }
  return o;
}
export const HALL_RING = cut(DECK_RING, 0, BACK, true);
export const wellRing = (w: number[]) => [w[0], w[1], w[2], w[1], w[2], w[3], w[0], w[3]];

/** z-extent of the hall at x, minus the stair wells */
function spans(x: number, pad: number): [number, number][] {
  let lo = 1e9, hi = -1e9; const r = HALL_RING; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, a = r[i], b = r[j]; if (a === b || (x - a) * (x - b) > 0) continue; const z = r[i + 1] + (r[j + 1] - r[i + 1]) * (x - a) / (b - a); lo = Math.min(lo, z); hi = Math.max(hi, z); }
  let s: [number, number][] = [[lo + pad, hi - pad]];
  for (const w of WELLS) if (x > w[0] - 0.05 && x < w[2] + 0.05) s = s.flatMap(([a, b]) => [[a, Math.min(b, w[1])], [Math.max(a, w[3]), b]] as [number, number][]).filter(([a, b]) => b - a > 0.3);
  return s;
}
/** everything facing down gets the warm bounce of the ground: tinted cool so that it reads as whitewash */
const CEIL = 0xa0bcdc;
const COLX = [-216, -207, -198, -189, -180, -171.7, -160.9, -152, -143, -134, -125], COLZ = [-28, -20, -12, -4, 4, 12, 20, 28];

/** four walls of a shaft or room seen from inside */
export function insideWalls(m: MB, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, along: 'both' | 'z' = 'both') {
  const q = (a: V3, b: V3) => m.quad(a, b, [b[0], y1, b[2]], [a[0], y1, a[2]], 0.75, 0.6);
  if (along === 'both') { q([x0, y0, z0], [x1, y0, z0]); q([x1, y0, z1], [x0, y0, z1]); } q([x0, y0, z1], [x0, y0, z0]); q([x1, y0, z0], [x1, y0, z1]);
}

/** `d` = everything indoors that need not cast a shadow */
export function undercroft(m: MB, low: boolean, kit?: MoleKit, d: MB = m) {
  const r = rngFor('undercroft');
  // floor, soffit with the two wells, well sides
  m.mat('concrete', 0xc4beb2, 0.86).poly(HALL_RING, HALL);
  m.mat('plaster', CEIL, 0.75).poly(HALL_RING, SOFF, true, WELLS.map(wellRing)); m.poly(HALL_RING, DECK - 0.12, true, WELLS.map(wellRing)); // the second sheet, inside the slab, only stops the sun leaking along the beams
  m.mat('paint', 0xe6e3da); for (const w of WELLS) insideWalls(m, w[0], w[1], w[2], w[3], SOFF - 0.02, DECK);
  // beams across on every column line, two spine beams, shallow ribs between
  const beam = (m: MB, x: number, z: number, W: number, D: number, y: number) => { m.mat('plaster', 0xe0dbcf, 0.8).box(x, y, z, W, SOFF - y, D, { top: false }); m.mat('plaster', CEIL, 0.85).quad([x - W / 2, y, z - D / 2], [x + W / 2, y, z - D / 2], [x + W / 2, y, z + D / 2], [x - W / 2, y, z + D / 2]); };
  for (const x of COLX) for (const [a, b] of spans(x, 0.3)) beam(m, x, (a + b) / 2, 0.55, b - a, BEAM);
  if (!low) {
    for (const z of [-28, -12, 12, 28]) { const x0 = z < -30 ? -215 : z > 20 ? -196 : z > 10 ? -211 : -222; beam(d, (x0 + BACK) / 2, z, BACK - x0, 0.4, BEAM + 0.1); }
    for (let i = 1; i < COLX.length; i++) for (const t of [1 / 3, 2 / 3]) { const x = COLX[i - 1] + (COLX[i] - COLX[i - 1]) * t; for (const [a, b] of spans(x, 0.3)) beam(d, x, (a + b) / 2, 0.22, b - a, SOFF - 0.24); }
  }
  // columns: concrete drum, flared head, blue band at bumper height
  for (const x of COLX) for (const z of COLZ) { const s = spans(x, 1.2); if (!s.some(([a, b]) => z > a && z < b)) continue;
    m.mat('plaster', 0xe4dfd3).cyl(x, HALL - 0.05, z, 0.4, 0.4, BEAM - 0.55 - HALL + 0.05, low ? 6 : 12, { top: false, ao: 0.72 }); m.cyl(x, BEAM - 0.55, z, 0.4, 0.78, 0.55, low ? 6 : 12, { top: false });
    if (!low) { d.mat('paint', 0x2d5f86).cyl(x, HALL + 0.12, z, 0.425, 0.425, 0.95, 12, { top: false, ao: 0.8 }); d.color(0xe9e6dc).cyl(x, HALL + 1.07, z, 0.425, 0.425, 0.14, 12, { top: false }); }
    kit?.circle(x, z, 0.43, QUAY - 0.5, SOFF, 'pole'); }
  // tube lights along the ribs
  for (const x of [-211.5, -202.5, -193.5, -184.5, -175.8, -156.4, -147.5, -138.5, -129.5]) for (const z of [-24, -8, 8, 24]) { const s = spans(x, 2); if (!s.some(([a, b]) => z > a && z < b)) continue; d.mat('glow', 0xffe6bf, 0.55).box(x, SOFF - 0.36, z, 0.16, 0.08, 1.6, { bottom: true, top: false }); if (kit && (Math.round((x + 211.5) / 9) + Math.round(z / 16)) % 2 === 0) kit.lamp(x, SOFF - 0.5, z, { color: 0xffdfb4, range: 17, intensity: 1, size: 0.35, nightOnly: false }); }
  // car park bays between the columns, a yellow walkway from the arcade to the doors
  if (!low) { d.mat('matte', 0xe8e4d6, 0.8); for (const z of [-24, 24]) for (let x = -196; x <= -128; x += 2.6) if (!(z > 0 ? x < -190 : x < -200)) d.box(x, HALL, z, 0.1, 0.012, 5); d.mat('matte', 0xd9ad38, 0.85); for (const z of [-1.5, 1.5]) d.box(-169, HALL, z, 100, 0.012, 0.14); for (let x = -214; x < -122; x += 3) d.box(x, HALL, 0, 0.5, 0.012, 2.6); }
  // back wall: tiled dado, glazed doors, ticket windows, a coffee hatch
  d.push(BACK, 0, 0, -Math.PI / 2); // local x runs along +z, local z looks west into the hall
  d.mat('plaster', 0xe8e2d3).quad([-37.4, QUAY - 0.2, 0], [37.4, QUAY - 0.2, 0], [37.4, SOFF, 0], [-37.4, SOFF, 0], 0.75, 0.85);
  d.mat('granite', 0x9a918a).box(0, QUAY - 0.1, 0.04, 74.6, 1.15, 0.08);
  const sign = (x: number, t: string, W: number) => { d.mat('paint', 0x2d5f86).box(x, HALL + 2.95, 0.12, W, 0.62, 0.14, { bottom: true }); d.push(x, HALL + 3.08, 0.23); letters(d, t, 0.36, 0.07, 0.05, 'glow', 0xf4efe0, 0.4); d.mat('paint', 0xf2efe6); d.pop(); };
  for (const [x, n, t, W] of [[-20, 4, 'КАСИ', 3.2], [0, 3, 'МОРСЬКИЙ ВОКЗАЛ', 7.4], [19, 3, 'КАВА', 3]] as [number, number, string, number][]) {
    for (let k = 0; k < n; k++) { const X = x + (k - (n - 1) / 2) * 2.1, door = t[0] === 'М'; d.mat('win', ...winColor(r, 0.9, 0.9)).box(X, HALL + (door ? 0.05 : 1.05), 0.06, 1.9, door ? 2.7 : 1.5, 0.08); if (!low) { d.mat('paint', 0xeceae2); for (const s of [-1, 1]) d.box(X + s * 0.98, HALL + (door ? 0 : 1), 0.1, 0.09, door ? 2.8 : 1.62, 0.12); d.box(X, HALL + (door ? 2.72 : 2.55), 0.1, 2.05, 0.09, 0.12); if (!door) d.mat('granite', 0xb0a79e).box(X, HALL + 0.98, 0.2, 2, 0.07, 0.42, { bottom: true }); } }
    sign(x, t, W); }
  if (!low) for (const x of [-32, -10, 9.5, 31]) { d.mat('corr', x < 0 ? 0x4f6d84 : 0x6d7a72).box(x, HALL, 0.05, 3.2, 3.2, 0.1); d.mat('paint', 0x8b9296).box(x, HALL + 3.2, 0.1, 3.4, 0.14, 0.2, { bottom: true }); }
  d.pop();
  // stairs to the plaza
  for (const w of WELLS) {
    flight(m, w[2], HALL, w[0], DECK, w[1], w[3], 0xd2cbbd, 'concrete');
    m.mat('concrete', 0xc9c2b4, 0.7).quad([w[0], QUAY, w[1]], [w[0], QUAY, w[3]], [w[0], DECK, w[3]], [w[0], DECK, w[1]], 0.7, 0.8); // back of the flight
    m.mat('metal', 0xd4d8da); const y = (x: number) => HALL + (w[2] - x) / (w[2] - w[0]) * (DECK - HALL); for (const z of [w[1] + 0.05, w[3] - 0.05]) m.railing([w[2], z, w[0], z], y, 1, low ? 5 : 1.4, 3, 0.05);
    for (const z of [w[1], w[3]]) m.railing([w[0], z, w[2], z], DECK, 1.05, low ? 5 : 1.5, 3, 0.05); m.railing([w[2], w[1], w[2], w[3]], DECK, 1.05, low ? 4 : 1.2, 3, 0.05);
    if (!low) { m.mat('paint', 0xe0b53c); for (const x of [w[2] - 0.14, w[0] + 0.14]) m.box(x, y(x) + 0.09, (w[1] + w[3]) / 2, 0.06, 0.012, w[3] - w[1] - 0.2); }
    if (kit) { kit.floor([w[0] - 0.05, w[1], w[2], w[1], w[2], w[3], w[0] - 0.05, w[3]], (x) => HALL + Math.max(0, Math.min(1, (w[2] - x) / (w[2] - w[0]))) * (DECK - HALL), 'granite', 5.7);
      for (const z of [w[1], w[3]]) kit.wall([w[0], z, w[2], z], QUAY, DECK + 1.05, 'fence', 0.12); kit.wall([w[2], w[1], w[2], w[3]], SOFF, DECK + 1.05, 'fence', 0.12); kit.lamp((w[0] + w[2]) / 2, DECK + 2.9, (w[1] + w[3]) / 2, { color: 0xffe2b8, range: 11, intensity: 0.8, size: 0.4 }); }
  }
  // the passage through the mole
  m.mat('plaster', 0xd9d2c2, 0.8); insideWalls(m, PASS[0], -37.3, PASS[1], 37.3, QUAY - 0.2, SOFF, 'z'); m.mat('plaster', 0xd2cdc2, 0.55).poly([PASS[0], -37.4, PASS[1], -37.4, PASS[1], 37.4, PASS[0], 37.4], SOFF, true); m.mat('concrete', 0xb5afa4, 0.8).poly([PASS[0], -37.6, PASS[1], -37.6, PASS[1], 37.6, PASS[0], 37.6], QUAY + 0.035);
  for (let z = -30; z <= 30; z += 12) { m.mat('glow', 0xffe0b0, 0.55).box(PASS[0] + 0.1, SOFF - 1.2, z, 0.12, 0.16, 0.9, { bottom: true }); kit?.lamp(PASS[0] + 0.4, SOFF - 1.2, z, { color: 0xffd9a8, range: 11, intensity: 0.7, size: 0.35 }); if (!low) m.mat('plaster', 0xddd7c9, 0.7).box((PASS[0] + PASS[1]) / 2, SOFF - 0.35, z + 6, PASS[1] - PASS[0], 0.35, 0.4, { bottom: true, top: false }); }
  if (!kit) return;
  // solids: service rooms either side of the passage, and thin deck slabs round the wells
  kit.rect(BACK, -37.4, PASS[0], 37.4, QUAY - 0.5, SOFF); kit.rect(PASS[1], -37.4, 174.9, 37.4, QUAY - 0.5, SOFF);
  kit.floor(HALL_RING, HALL, 'granite', 0.3);
  const slab = (ring: number[]) => { if (ring.length >= 6) kit.floor(ring, DECK, 'granite', DECK - SOFF); }, [n, s] = WELLS;
  slab(cut(DECK_RING, 0, n[0], true)); slab(cut(DECK_RING, 0, n[2], false)); const strip = cut(cut(DECK_RING, 0, n[0] - 0.05, false), 0, n[2] + 0.05, true); slab(cut(strip, 1, n[1], true)); slab(cut(cut(strip, 1, n[3], false), 1, s[1], true)); slab(cut(strip, 1, s[3], false));
}
