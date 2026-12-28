// The square above the beach: bands of pale tiles, walled lawns with flower borders, kiosks and awnings against the slope, benches that look at the sea.
import type { Site, P2 } from '@/systems/beach/site';
import { PAT, hex, mixc } from '@/systems/beach/geo';
import { KIOSKS, LAWNS, TERRACES, WALK, WEST, lerpX } from './plan';
import { pointInRing } from '@/shared/geom';

const TILE = [hex('#D6CDBD'), hex('#CCC2B0')], BAND = hex('#A08F79'), STONE = hex('#CBC2AF'), CAP = hex('#E2DBCA');
export async function square(s: Site) {
  const H = s.H, E = Math.PI / 2;
  // ── paving: 6 m bays between darker cross bands, 10 cm over the ground (it covers the narrow footways of the road layer), cut out exactly along the lawns
  const right = (z: number) => (z < 1386 ? Math.min(1798 + (z - 1373) * 1.36, lerpX(WALK, z) - 4.3) : lerpX(WALK, z) - 4.3), y = (x: number, z: number) => H(x, z) + 0.1;
  const strip = (z0: number, z1: number, a: (z: number) => number, b: (z: number) => number, key: number) => s.world((g) => {
    const w = Math.max(b(z0) - a(z0), b(z1) - a(z1)); if (w < 0.3) return; const n = Math.max(1, Math.round(w / 3.4));
    for (let i = 0; i < n; i++) { const X = (f: (z: number) => number, h: (z: number) => number, z: number, t: number) => f(z) + (h(z) - f(z)) * t, q = [[X(a, b, z0, i / n), z0], [X(a, b, z0, (i + 1) / n), z0], [X(a, b, z1, (i + 1) / n), z1], [X(a, b, z1, i / n), z1]];
      g.brush(key < 0 ? BAND : i % 4 === 2 ? mixc(TILE[key], BAND, 0.35) : TILE[(key + (i >> 2)) % 2], { pat: PAT.pave }); g.quad([q[3][0], y(q[3][0], q[3][1]), q[3][1]], [q[2][0], y(q[2][0], q[2][1]), q[2][1]], [q[1][0], y(q[1][0], q[1][1]), q[1][1]], [q[0][0], y(q[0][0], q[0][1]), q[0][1]]); } });
  const west = (z: number) => lerpX(WEST, z), e0 = (z: number) => lerpX(WALK, z) + 4.3, e1 = (z: number) => lerpX(WALK, z) + 8.6;
  /** x where the two sides of a lawn cross the row z (just inside the slab towards zm) */
  const cross = (r: number[], z: number, zm: number): [number, number] | null => { const xs: number[] = []; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const az = r[j + 1], bz = r[i + 1]; if ((az > zm) !== (bz > zm)) xs.push(r[j] + (r[i] - r[j]) * (z - az) / (bz - az)); } return xs.length < 2 ? null : [Math.min(...xs), Math.max(...xs)]; };
  const cutZ = LAWNS.flatMap((r) => r.filter((_, i) => i % 2)).sort((a, b) => a - b);
  const row = (z0: number, z1: number, key: number) => { const zs = [z0, ...cutZ.filter((z) => z > z0 + 0.02 && z < z1 - 0.02), z1];
    for (let i = 0; i < zs.length - 1; i++) { const a = zs[i], b = zs[i + 1], m = (a + b) / 2, lin = (p: number, q: number) => (z: number) => p + (q - p) * (z - a) / (b - a); let left = west;
      const gaps = LAWNS.map((r) => [cross(r, a, m), cross(r, b, m)]).filter((q) => q[0] && q[1]).sort((p, q) => p[0]![0] - q[0]![0]); for (const [p, q] of gaps as [number, number][][]) { strip(a, b, left, lin(p[0], q[0]), key); left = lin(p[1], q[1]); } strip(a, b, left, right, key); } };
  for (let z = 1374, k = 0; z < 1532; z += 6, k++) { await s.breathe(); row(z, z + 0.6, -1); row(z + 0.6, z + 3.3, k % 2); row(z + 3.3, z + 6, k % 2); if (z >= 1380 && z < 1406) { strip(z, z + 0.6, e0, e1, -1); strip(z + 0.6, z + 6, e0, e1, k % 2); } }

  // ── lawns: a low stone wall all round (OSM barrier=wall), bedding plants inside it, one colour for a few metres at a time
  let run = 0;
  for (const ring of LAWNS) { const n = ring.length / 2; await s.breathe();
    for (let i = 0; i < n; i++) { const ax = ring[i * 2], az = ring[i * 2 + 1], j = (i + 1) % n, bx = ring[j * 2], bz = ring[j * 2 + 1], L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(L / 5)), a = Math.atan2(-(bz - az), bx - ax);
      s.world((g) => { for (let q = 0; q < m; q++) { const t = (q + 0.5) / m, x = ax + (bx - ax) * t, z = az + (bz - az) * t, top = Math.max(H(ax + (bx - ax) * q / m, az + (bz - az) * q / m), H(ax + (bx - ax) * (q + 1) / m, az + (bz - az) * (q + 1) / m)) + 0.34;
        g.brush(STONE, { pat: PAT.stone }); g.box(x, top - 0.75, z, L / m + 0.02, 0.75, 0.26, { yaw: a, ao: 0.15 }); g.brush(CAP, { pat: PAT.plaster }); g.box(x, top, z, L / m + 0.3, 0.07, 0.38, { yaw: a }); } });
      s.statics.push({ kind: 'segment', ax, az, bx, bz, thickness: 0.34, y0: Math.min(H(ax, az), H(bx, bz)) - 0.5, y1: Math.max(H(ax, az), H(bx, bz)) + 0.41, tag: 'prop' });
      const c = Math.floor(L / 1.4), ux = (bx - ax) / L, uz = (bz - az) / L; let nx = -uz, nz = ux; if (!pointInRing((ax + bx) / 2 + nx * 0.6, (az + bz) / 2 + nz * 0.6, ring)) { nx = -nx; nz = -nz; }
      for (let q = 0; q < c; q++, run++) { const t = (q + 0.5) * L / c, x = ax + ux * t + nx * 0.55, z = az + uz * t + nz * 0.55; if (run % 23 > 18) continue; s.prop('flowers', x, z, a, [50, 53, 54, 51, 56][Math.floor(run / 23) % 5], 0, H(x, z) + 0.1); } } }

  // ── benches face the sea, lamps between them, an urn at every second bench
  await s.breathe();
  const seat = (x: number, z: number, yaw: number, urn: boolean) => { s.prop('tBench', x, z, yaw, 0, 0, H(x, z) + 0.1); if (urn) s.prop('urn', x + Math.cos(yaw) * 1.35, z - Math.sin(yaw) * 1.35, 0, 0, 0, H(x, z) + 0.1); };
  for (let k = 0; k < 3; k++) seat(1793.1 - k * 0.45, 1415 + k * 14, E, k % 2 === 0); for (let k = 0; k < 5; k++) { const z = 1464 + k * 13; seat(lerpX([[1789, 1525], [1794.3, 1469]].reverse() as P2[], z) - 0.75, z, -E, k % 2 === 1); }
  for (const z of [1408, 1422, 1436, 1450]) s.prop('lantern', 1793.6 - (z - 1408) * 0.033, z, 0, 0, 0, H(1793.5, z) + 0.08); for (const z of [1386, 1401, 1433, 1458, 1476, 1494, 1512, 1528]) s.prop('lantern', 1784.6 - Math.max(0, z - 1433) * 0.016, z, 0, 0, 0, H(1784, z) + 0.08);
  s.prop('bikeRack', 1789.5, 1379.5, 0, 0, 0, H(1789.5, 1379.5) + 0.1); s.prop('bikeRack', 1792.6, 1379.5, 0, 0, 0, H(1792.6, 1379.5) + 0.1); s.prop('rules', 1823.6, 1398.6, -E, 0, 0, H(1823.6, 1398.6) + 0.1);

  // ── trade along the slope
  await s.breathe();
  for (const [t, x, z, a, c] of KIOSKS) { const h = H(x, z) + 0.1; s.prop(t, x, z, a, c, 0, h); const fx = x + Math.sin(a) * 1.9, fz = z + Math.cos(a) * 1.9; s.lamps.push({ x: fx, y: h + 2.3, z: fz, kind: 'bulb', color: 0xffd79a, range: 8, intensity: 0.7 }); s.prop('chalk' + (1 + Math.abs(Math.round(z)) % 4), x + Math.sin(a) * 2 + Math.cos(a) * 1.7, z + Math.cos(a) * 2 - Math.sin(a) * 1.7, a + 0.3, 0, 0, h); }
  for (const [x, z, a, c] of TERRACES) { await s.breathe(); const h = H(x, z) + 0.1; s.prop('terrace', x, z, a, c, 25, h); s.lamps.push({ x, y: h + 2.3, z, kind: 'bulb', color: 0xffcf96, range: 9, intensity: 0.6 }); }
  for (const [x, z, k] of [[1785.6, 1410, 0], [1785.4, 1433.4, 1], [1785, 1450.5, 2], [1784.2, 1484, 3], [1784, 1516, 4]] as const) { s.palm(x, H(x, z) + 0.05, z, 3 + (k % 3) * 0.5, k + 3); s.statics.push({ kind: 'circle', x, z, r: 0.55, y0: H(x, z), y1: H(x, z) + 2, tag: 'prop' }); }
}
