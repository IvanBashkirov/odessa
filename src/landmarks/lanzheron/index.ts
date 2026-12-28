// Ланжерон: the arch of the count's dacha, the white spheres and the stairs to the sand, terraces, Nemo, the fountain square, and the obelisk above.
import type { GameContext } from '@/core/api';
import * as K from '@/systems/landmarks/kit';
import { Site, offset, resample, type P2 } from '@/systems/beach/site';
import { PAT, hex, mixc, type Geo, type RGB } from '@/systems/beach/geo';
import { sign, lantern, palm } from '@/systems/beach/props';
import { uvOf, rect } from '@/systems/beach/atlas';
import { rngFor } from '@/shared/rng';
import { WALK } from './plan';
import { square } from './square';

const OX = 1800, OZ = 1290;
const HOTEL = [1830.5, 1125.1, 1833.7, 1148.0, 1832.2, 1150.1, 1831.5, 1153.0, 1832.4, 1156.9, 1830.1, 1160.5, 1832.6, 1177.2, 1829.8, 1177.6, 1833.1, 1200.0, 1841.6, 1198.8, 1845.9, 1207.4, 1850.3, 1207.0, 1853.0, 1203.8, 1862.0, 1202.0, 1865.4, 1204.7, 1872.1, 1203.7, 1870.4, 1191.6, 1845.2, 1195.1, 1842.1, 1172.7, 1845.6, 1172.2, 1844.2, 1161.8, 1846.2, 1161.6, 1843.1, 1139.4, 1851.6, 1138.2, 1849.4, 1122.5];
const DOLPH = [1841.6, 1198.8, 1846.6, 1231.1, 1848.5, 1235.2, 1852.3, 1239.0, 1856.8, 1240.8, 1862.2, 1241.3, 1867.0, 1240.1, 1871.1, 1237.2, 1873.8, 1233.6, 1875.1, 1229.3, 1875.3, 1224.7, 1872.1, 1203.7, 1865.4, 1204.7, 1862.0, 1202.0, 1853.0, 1203.8, 1850.3, 1207.0, 1845.9, 1207.4];
const POOL1 = [1859.0, 1141.2, 1858.5, 1147.3, 1859.5, 1150.3, 1861.2, 1152.4, 1862.9, 1151.0, 1866.1, 1154.9, 1865.2, 1156.1, 1864.8, 1157.5, 1865.4, 1159.2, 1866.7, 1160.5, 1871.4, 1162.2, 1871.9, 1163.3, 1866.1, 1165.4, 1863.2, 1165.8, 1859.4, 1165.0, 1851.4, 1160.0, 1849.1, 1157.3, 1848.4, 1155.7, 1849.2, 1154.8, 1850.8, 1155.1, 1850.3, 1148.4, 1851.3, 1144.8, 1855.1, 1138.4, 1854.3, 1135.0, 1854.3, 1132.6, 1855.2, 1131.2, 1856.2, 1130.7, 1856.6, 1134.2, 1857.8, 1136.2, 1860.9, 1138.6, 1864.0, 1139.5, 1864.3, 1140.5, 1863.5, 1141.4, 1861.6, 1141.3];
const POOL2 = [1864.4, 1169.1, 1865.5, 1177.3, 1850.2, 1179.4, 1849.0, 1171.2];
const JETS = [1863, 1269, 1856, 1269, 1870, 1269, 1863, 1276, 1856, 1276, 1855, 1283, 1863, 1283, 1870, 1284, 1870, 1277, 1856, 1261, 1863, 1261, 1870, 1262];
/** back edge of the sand, north → south: the promenade wall stands on it */
const WALL: P2[] = [[1886.6, 1338.5], [1882.3, 1359.6], [1877.5, 1376.7], [1874.1, 1384.7], [1862.5, 1405.4], [1851.1, 1416.6], [1843.2, 1422.6]];
const DECK: P2[] = [[1839.2, 1430], [1843, 1444], [1840.3, 1466.7], [1833.4, 1491], [1829.3, 1506], [1824.5, 1521.5]];
const CREAM = hex('#EFE9DA'), WHITE = hex('#F1EDE2'), LIME = hex('#D8C9A3'), BLUE = hex('#4E8FB8'), DEEP = hex('#2F6E96'), GLASS = hex('#33505E'), WOOD = hex('#B08E66');

function ringOut(r: number[], d: number): number[] { // closed offset outwards
  let A = 0; const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) A += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1]; const s = A > 0 ? 1 : -1, o: number[] = [];
  for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; const N = (p: number, q: number) => { const x = r[q * 2] - r[p * 2], z = r[q * 2 + 1] - r[p * 2 + 1], l = Math.hypot(x, z) || 1; return [z / l * s, -x / l * s]; }; const u = N(a, i), v = N(i, b); let x = u[0] + v[0], z = u[1] + v[1]; const l2 = x * x + z * z; const k = l2 > 0.3 ? 2 / l2 : 1; x *= k; z *= k; o.push(r[i * 2] + x * d, r[i * 2 + 1] + z * d); }
  return o;
}
/** points along a closed ring with outward yaw */
function along(r: number[], step: number, fn: (x: number, z: number, yaw: number, len: number) => void, min = 1.2) {
  let A = 0; const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) A += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1]; const s = A > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dz = r[j * 2 + 1] - r[i * 2 + 1], L = Math.hypot(dx, dz); if (L < min) continue; const k = Math.max(1, Math.round(L / step)), yaw = Math.atan2(dz * s, -dx * s); for (let q = 0; q < k; q++) { const t = (q + 0.5) / k; fn(r[i * 2] + dx * t, r[i * 2 + 1] + dz * t, yaw, L / k); } }
}
function dolphin(g: Geo, c: RGB) {
  g.brush(c, { gloss: 0.45 }); const p: number[][] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; p.push([0, 2.1 * Math.sin(t * 2.5 + 0.35), -1.7 + t * 3.5]); }
  g.tube(p, (t) => 0.02 + 0.4 * Math.pow(Math.sin(Math.PI * Math.min(0.98, 0.05 + Math.pow(t, 0.8) * 0.95)), 0.8), 12); const e = p[12]; g.tube([[0, e[1] + 0.06, e[2] - 0.12], [0, e[1] - 0.22, e[2] + 0.42]], (t) => 0.13 - 0.07 * t, 8);
  const T = p[7]; g.quad([0.05, T[1] + 0.25, T[2] + 0.1], [0.05, T[1] + 0.95, T[2] - 0.35], [0, T[1] + 0.85, T[2] - 0.4], [0, T[1] + 0.3, T[2] - 0.45], true); const t0 = p[0]; for (const s of [-1, 1]) { g.quad([0, t0[1] + 0.1, t0[2] + 0.15], [s * 0.7, t0[1] - 0.05, t0[2] - 0.4], [s * 0.45, t0[1] - 0.05, t0[2] - 0.45], [0, t0[1], t0[2] - 0.1], true); const f = p[9]; g.quad([s * 0.3, f[1] - 0.1, f[2] + 0.1], [s * 0.95, f[1] - 0.6, f[2] - 0.25], [s * 0.85, f[1] - 0.62, f[2] - 0.35], [s * 0.3, f[1] - 0.15, f[2] - 0.35], true); }
}

const mod: K.LandmarkModule = {
  async build(ctx: GameContext) {
    const s = new Site(ctx, 'lanzheron', OX, OZ); await s.breathe(); const r = rngFor('lanzheron'), H = s.H;

    // ───────────────────────── the spheres and the stairs
    await s.breathe();
    const dir = [10, 16.5].map((v) => v / Math.hypot(10, 16.5)), per = [dir[1], -dir[0]], yaw = Math.atan2(dir[0], dir[1]); const cx = 1834.5, cz = 1415.5;
    const P = (a: number, b: number): P2 => [cx + per[0] * a + dir[0] * b, cz + per[1] * a + dir[1] * b];
    const top = 4.35, n = 14, tread = 0.62, y1 = 2.2, rise = (top - y1) / n, z0 = -4.2;
    s.world((g) => g.at(cx, 0, cz, yaw, () => {
      g.brush(hex('#CFC8B8'), { pat: PAT.stone }); for (let i = 0; i < n; i++) g.box(0, top - (i + 1) * rise - 0.8, z0 + (i + 0.5) * tread, 11, 0.8 + 0.001, tread + 0.02, { skip: 'b' });
      g.brush(hex('#DED7C6')); for (let i = 0; i < n; i++) g.box(0, top - (i + 1) * rise, z0 + (i + 1) * tread - 0.02, 11, 0.012, 0.05);
      g.brush(hex('#CCC2B0'), { pat: PAT.pave }); g.box(0, top - 0.9, z0 - 4.5, 18, 0.9 + 0.02, 9.2, { skip: 'b' });
      for (const q of [-1, 1]) { // cheek walls, plinths, the balls themselves
        g.brush(CREAM, { pat: PAT.plaster }); g.box(q * 6.75, 0.8, z0 + n * tread / 2 - 0.4, 2.5, top - 0.8 + 0.15, n * tread + 1.4, { ao: 0.2 }); g.box(q * 6.75, top + 0.15, z0 + n * tread / 2 - 0.4, 2.7, 0.12, n * tread + 1.6);
        g.brush(hex('#E4DDCB'), { pat: PAT.plaster }); g.box(q * 6.75, top + 0.27, 0, 1.9, 0.42, 1.9, { ao: 0.25 }); g.lathe(q * 6.75, top + 0.69, 0, [0.8, 0, 0.8, 0.06, 0.62, 0.16, 0.6, 0.2], 28);
        g.brush(hex('#F0ECE0'), { gloss: 0.18, pat: PAT.plaster }); const f = g.n; g.sphere(q * 6.75, top + 0.8 + 1.16, 0, 1.18, 48, 30); void f;
        g.brush(hex('#E4DDCB'), { pat: PAT.plaster }); g.box(q * 6.75, top + 0.27, 5.0, 1.0, 0.3, 1.0); lanternAt(g, q * 6.75, top + 0.57, 5.0);
        g.brush(hex('#7f8a8c'), { pat: PAT.metal, gloss: 0.5 }); g.tube([[q * 2.6, top + 0.9, z0 - 0.2], [q * 2.6, top + 0.9, z0 + 0.2], [q * 2.6, y1 + 0.95, z0 + n * tread], [q * 2.6, y1 + 0.95, z0 + n * tread + 0.4]], 0.028, 8); for (let k = 0; k <= 5; k++) { const t = k / 5; g.bar(q * 2.6, top - (top - y1) * t, z0 + n * tread * t, q * 2.6, top + 0.9 - (top - y1 - 0.05) * t, z0 + n * tread * t, 0.022, 6); }
      }
    }));
    function lanternAt(g: Geo, x: number, y: number, z: number) { g.at(x, y, z, 0, () => lantern(g, 2.6)); const w = P(x, z); s.lamps.push({ x: w[0], y: y + 2.45, z: w[1], kind: 'bulb', range: 18, color: 0xffcf96, intensity: 0.9 }); }
    for (const q of [-1, 1]) { const w = P(q * 6.75, 0); s.statics.push({ kind: 'circle', x: w[0], z: w[1], r: 1.15, y0: 0, y1: top + 3.1, tag: 'landmark' }); const c = P(q * 6.75, z0 + n * tread / 2 - 0.4); s.rect(c[0], c[1], yaw, 2.6, n * tread + 1.4, 0, top + 0.27); }
    s.floor([...P(-5.5, z0 - 0.1), ...P(5.5, z0 - 0.1), ...P(5.5, z0 + n * tread), ...P(-5.5, z0 + n * tread)], (x, z) => { const b = (x - cx) * dir[0] + (z - cz) * dir[1]; return top - Math.max(0, Math.min(n, Math.ceil((b - z0) / tread))) * rise; }, 0.8);
    s.floor([...P(-9, z0 - 9), ...P(9, z0 - 9), ...P(9, z0 + 0.05), ...P(-9, z0 + 0.05)], top + 0.02, 0.9);

    // ───────────────────────── promenade wall with the balustrade (north of the stairs)
    await s.breathe();
    const wy = 3.55; const line = resample(WALL, 2.6);
    s.world((g) => {
      for (let i = 0; i < line.length - 1; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az), a = Math.atan2(-(bz - az), bx - ax), mx = (ax + bx) / 2, mz = (az + bz) / 2;
        g.brush(LIME, { pat: PAT.stone }); g.box(mx, 0.6, mz, L + 0.12, wy - 0.6, 0.7, { yaw: a, ao: 0.2 });
        g.brush(CREAM, { pat: PAT.plaster }); g.box(mx, wy, mz, L + 0.12, 0.14, 0.82, { yaw: a }); g.box(mx, wy + 0.86, mz, L + 0.08, 0.13, 0.36, { yaw: a }); g.box(ax, wy + 0.14, az, 0.42, 0.95, 0.42, { yaw: a }); g.box(ax, wy + 1.09, az, 0.52, 0.08, 0.52, { yaw: a });
        for (let k = 1; k <= 7; k++) { const t = k / 8; s.prop('baluster', ax + (bx - ax) * t, az + (bz - az) * t, a, 0, 0, wy + 0.14); }
        s.statics.push({ kind: 'segment', ax, az, bx, bz, thickness: 0.5, y0: 0.5, y1: wy + 1.1, tag: 'landmark' });
        if (i % 7 === 3) { const o = offset([[ax, az], [bx, bz]], -1.3)[0]; s.prop('lantern', o[0], o[1], 0, 0, 0, H(o[0], o[1])); }
        else if (i % 7 === 5) { const o = offset([[ax, az], [bx, bz]], -1.6)[0]; s.prop('tBench', o[0], o[1], a + Math.PI, 0, 0, H(o[0], o[1])); } }
      // paving strip behind it
      g.brush(hex('#BDB4A4'), { pat: PAT.pave }); s.band(resample(WALL, 6), -4.6, -0.3, (p) => Math.max(wy + 0.02, H(p[0], p[1]) + 0.06), wy + 0.04, g);
    });
    s.floor(s.bandRing(resample(WALL, 6), -4.6, 0.3), wy + 0.04, 1.5);

    // ───────────────────────── the new terraces: wooden deck, seat steps, pergolas, palms
    await s.breathe();
    const D = resample(DECK, 4), dy = 4.05, steps = 5, w = 0.92, dh = 0.36;
    s.world((g) => {
      g.brush(hex('#8b8273')); s.band(D, -7, 0, dy - 0.05, dy - 0.05, g);
      for (let k = 0; k < 44; k++) { const c = mixc(WOOD, hex('#9A7A56'), (k * 7 % 5) / 5); g.brush(c, { pat: PAT.wood }); s.band(D, -7 + k * 0.16, -7 + k * 0.16 + 0.145, dy, dy, g); }
      for (let i = 0; i < steps; i++) { const y = dy - (i + 1) * dh, a = i * w, b = a + w; const l0 = offset(D, a), l1 = offset(D, b);
        g.brush(hex('#D9D1BF'), { pat: PAT.stone }); for (let q = 0; q < D.length - 1; q++) { const A = l0[q], B = l0[q + 1]; g.quad([B[0], y, B[1]], [A[0], y, A[1]], [A[0], y + dh, A[1]], [B[0], y + dh, B[1]]); } s.band(D, a, b, y, y, g);
        if (i < 4) { g.brush(WOOD, { pat: PAT.wood }); for (let q = 0; q < D.length - 1; q++) if (q % 4 !== 3) for (let m = 0; m < 4; m++) s.band([l0[q], l0[q + 1]], 0.08 + m * 0.15, 0.08 + m * 0.15 + 0.13, y + 0.05, y + 0.05, g); }
        if (i === steps - 1) { g.brush(hex('#C9C0AE'), { pat: PAT.stone }); for (let q = 0; q < D.length - 1; q++) { const A = l1[q], B = l1[q + 1]; g.quad([B[0], y - 1.4, B[1]], [A[0], y - 1.4, A[1]], [A[0], y, A[1]], [B[0], y, B[1]]); } } }
    }); await s.breathe(); s.world((g) => {
      // back wall toward the cafés
      g.brush(LIME, { pat: PAT.stone }); const bk = offset(D, -7); for (let q = 0; q < D.length - 1; q++) { const A = bk[q], B = bk[q + 1]; g.quad([A[0], dy - 1.5, A[1]], [B[0], dy - 1.5, B[1]], [B[0], dy, B[1]], [A[0], dy, A[1]]); }
      const mid = resample(offset(D, -3.4), 8.6);
      mid.forEach((p, i) => { const q = mid[Math.min(mid.length - 1, i + 1)], o = mid[Math.max(0, i - 1)], a = Math.atan2(-(q[1] - o[1]), q[0] - o[0]); g.at(p[0], dy, p[1], a, () => {
        if (i % 3 === 1) { // pergola with sofas
          g.brush(WHITE, { pat: PAT.wood }); for (const x of [-2, 2]) for (const z of [-1.4, 1.4]) g.box(x, 0, z, 0.13, 2.7, 0.13); for (const z of [-1.4, 1.4]) g.box(0, 2.7, z, 4.8, 0.18, 0.1); for (let k = 0; k < 13; k++) g.box(-2.2 + k * 0.367, 2.88, 0, 0.06, 0.14, 3.6);
          g.brush(hex('#DCE4E0'), { flut: 0.4 }); for (let k = 0; k < 3; k++) g.quad([-2 + k * 1.35, 2.83, 1.35], [-1 + k * 1.35, 2.83, 1.35], [-1 + k * 1.35, 2.83, -1.35], [-2 + k * 1.35, 2.83, -1.35], true);
          for (const z of [-1, 1]) { g.brush(WOOD, { pat: PAT.wood }); g.box(0, 0, z * 1.0, 2.6, 0.36, 0.8); g.brush(z < 0 ? hex('#7FA9BF') : hex('#E3D3AE')); g.box(0, 0.36, z * 1.0, 2.5, 0.13, 0.74); g.box(0, 0.49, z * 1.33, 2.5, 0.38, 0.14); }
          g.brush(hex('#FFE0AE'), { glow: 1, pat: PAT.bulbs }); for (let k = 0; k < 9; k++) g.sphere(-2 + k * 0.5, 2.62 - 0.12 * Math.sin(k / 8 * Math.PI), 1.42, 0.045, 6, 4);
        } else if (i % 3 === 2) palm(g, 2.4 + (i % 2) * 0.7, true, i + 2); else lantern(g, 3.6); });
        s.statics.push({ kind: 'circle', x: p[0], z: p[1], r: i % 3 === 1 ? 1.6 : i % 3 === 2 ? 0.55 : 0.15, y0: dy, y1: dy + (i % 3 === 1 ? 0.5 : 2), tag: 'prop' }); if (i % 3 !== 2) s.lamps.push({ x: p[0], y: dy + (i % 3 === 1 ? 2.6 : 3.4), z: p[1], kind: 'bulb', color: 0xffcf96, range: i % 3 === 1 ? 9 : 16, intensity: 0.7 }); });
    });
    s.floor(s.bandRing(D, -7, 0.02), dy, 1.4, 'wood');
    for (let i = 0; i < steps; i++) s.floor(s.bandRing(D, i * w, (i + 1) * w + 0.03), dy - (i + 1) * dh, 1.4);

    // ───────────────────────── the walk itself: paving with a border, flower beds, palms, benches, ice cream
    await s.breathe();
    await square(s);
    const wl = resample(WALK, 4), ht = (p: P2) => H(p[0], p[1]) + 0.1;
    s.world((g) => {
      for (const [a, b, c] of [[-4.6, -4.2, '#A08F79'], [-4.2, -2.1, '#CCC2B0'], [-2.1, 0, '#D6CDBD'], [0, 2.1, '#D6CDBD'], [2.1, 4.2, '#CCC2B0'], [4.2, 4.6, '#A08F79']] as const) { g.brush(hex(c), { pat: PAT.pave }); s.band(wl, a, b, ht, ht, g); }
      const row = resample(offset(WALK, 6), 7.5); row.forEach((p, i) => { const q = row[Math.min(row.length - 1, i + 1)], o = row[Math.max(0, i - 1)], a = Math.atan2(-(q[1] - o[1]), q[0] - o[0]), y = H(p[0], p[1]); if (Math.hypot(p[0] - cx, p[1] - cz) < 17) return;
        if (i % 2) { g.at(p[0], y, p[1], a, () => { g.brush(hex('#D9D1C0'), { pat: PAT.stone }); g.box(0, -0.3, 0, 4.6, 0.72, 1.7); g.brush(hex('#5d7d43'), { pat: PAT.thatch }); g.box(0, 0.42, 0, 4.2, 0.1, 1.3); }); for (let k = 0; k < 6; k++) { const u = (k % 3 - 1) * 1.38, v = k < 3 ? 0.32 : -0.32; s.prop('flowers', p[0] + u * Math.cos(a) + v * Math.sin(a), p[1] - u * Math.sin(a) + v * Math.cos(a), a, [50, 51, 53, 54][(i + (k % 3 === 1 ? 1 : 0)) % 4], 0, y + 0.5); } s.rect(p[0], p[1], a, 4.6, 1.7, y - 0.3, y + 0.5, 'prop'); }
        else { s.palm(p[0], y, p[1], 3.4 + (i % 4) * 0.5, i + 40); s.statics.push({ kind: 'circle', x: p[0], z: p[1], r: 0.55, y0: y, y1: y + 2, tag: 'prop' }); } });
      const inn = resample(offset(WALK, -5.4), 11); inn.forEach((p, i) => { if (Math.hypot(p[0] - cx, p[1] - cz) < 13) return; const q = inn[Math.min(inn.length - 1, i + 1)], o = inn[Math.max(0, i - 1)], a = Math.atan2(-(q[1] - o[1]), q[0] - o[0]); s.prop(i % 2 ? 'tBench' : 'lantern', p[0], p[1], a + Math.PI, 0, 0); if (i % 4 === 1) { const u = offset([p, q], -0.1)[0]; s.prop('urn', u[0] + 1.6, u[1], a); } });
    });

    // ───────────────────────── fountain square by the cape
    await s.breathe();
    const fy = 3.25;
    s.world((g) => {
      g.brush(hex('#C4BBAB'), { pat: PAT.pave }); g.box(1870, fy - 0.7, 1272, 44, 0.7, 52); g.brush(hex('#8F9AA0'), { pat: PAT.pave }); g.box(1863, fy, 1273, 25, 0.02, 33, { skip: 'b' }); g.brush(hex('#D9D1C0'), { pat: PAT.pave }); g.box(1863, fy + 0.02, 1273, 22.5, 0.012, 30.5, { skip: 'b' });
      for (let i = 0; i < JETS.length; i += 2) { const x = JETS[i], z = JETS[i + 1]; g.brush(hex('#6f7678'), { gloss: 0.5 }); g.lathe(x, fy + 0.03, z, [0.45, 0, 0.45, 0.02, 0, 0.02], 18); g.brush(hex('#BFE3FF'), { glow: 1.6 }); g.lathe(x, fy + 0.05, z, [0.3, 0, 0.3, 0.012, 0.2, 0.012], 16); s.jets.jet(x, fy + 0.05, z, 2.6 + ((i / 2) % 3) * 0.7, 0.13, (i / 2) / 12, i / 40); }
      // the cape globe-bench ring, palms and lamps round the square
      for (let k = 0; k < 6; k++) { const z = 1251 + k * 8.6; s.palm(1889, fy, z, 2.6 + (k % 3) * 0.4, k + 11); s.statics.push({ kind: 'circle', x: 1889, z, r: 0.55, y0: fy, y1: fy + 1, tag: 'prop' }); if (k < 5) s.prop('tBench', 1888.6, z + 4.3, Math.PI / 2, 0, 0, fy); s.prop('lantern', 1849.5, z, 0, 0, 0, fy); }
    });
    s.floor([1848, 1246, 1892, 1246, 1892, 1298, 1848, 1298], fy + 0.02, 0.9);

    // ───────────────────────── Немо: hotel and dolphinarium
    await s.breathe();
    const by = 3.0, fl = 3.05, LV = 6;
    const inner = ringOut(HOTEL, -0.75); const wave = (x: number, z: number, k: number) => 0.45 * Math.sin(z * 0.16 + k * 0.7) + 0.2 * Math.sin(x * 0.35 + k);
    s.world((g) => { g.brush(CREAM, { pat: PAT.plaster }); g.prism(HOTEL, by - 2.5, by + 0.5); });
    for (let k = 0; k < LV; k++) { await s.breathe(); s.world((g) => { const y = by + 0.5 + k * fl; g.brush(GLASS, { gloss: 0.85 }); g.prism(inner, y, y + fl, { top: false });
        const out = ringOut(HOTEL, 0.12), top = (x: number, z: number) => y + 0.85 + wave(x, z, k) * 0.45; // flowing white balcony fronts
        const c = k % 2 ? WHITE : mixc(WHITE, BLUE, 0.32); g.brush(c, { pat: PAT.plaster, gloss: 0.1 }); const dense: number[] = []; for (let i = 0; i < out.length; i += 2) { const j = (i + 2) % out.length, L = Math.hypot(out[j] - out[i], out[j + 1] - out[i + 1]), m = Math.max(1, Math.round(L / 1.4)); for (let q = 0; q < m; q++) dense.push(out[i] + (out[j] - out[i]) * q / m, out[i + 1] + (out[j + 1] - out[i + 1]) * q / m); }
        g.prism(dense, y - 0.12, top, { top: false }); g.brush(hex('#D9D4C8')); g.prism(ringOut(dense, -0.12), y - 0.12, y, {}); g.brush(shadeC(c), {}); // slab underside
        along(HOTEL, 3.4, (x, z, a, L) => { const pane = (u: number, d: number, w: number) => g.quad([u - w / 2, 0.1, d], [u + w / 2, 0.1, d], [u + w / 2, 2.4, d], [u - w / 2, 2.4, d]); const nx = Math.sin(a), nz = Math.cos(a); g.at(x - nx * 0.72, y, z - nz * 0.72, a, () => { g.brush(WHITE, { pat: PAT.plaster }); g.box(-L / 2, 0, 0.3, 0.16, fl, 0.75, { skip: 'tb' }); const lit = r() < 0.5; g.brush(lit ? ([hex('#FFD9A0'), hex('#FFE6C0'), hex('#FFC98A')] as RGB[])[Math.floor(r() * 3)] : hex('#48626D'), { gloss: 0.8, glow: lit ? 0.35 : 0 }); pane(0, 0.045, L * 0.62); g.brush(WHITE); pane(0, 0.075, 0.07); if (r() < 0.4) { g.brush(hex('#E8E2D2')); pane(L * 0.2, 0.06, L * 0.2); } }); }); }); }
    await s.breathe(); s.world((g) => {
      const ry = by + 0.5 + LV * fl, dense = ringOut(HOTEL, 0.2); g.brush(WHITE, { pat: PAT.plaster }); g.prism(dense, ry - 0.15, ry + 0.25); // roof with a wave crest rising to the south
      const crest: P2[] = []; for (let i = 0; i <= 26; i++) crest.push([1831 + i * 0.09 + (i > 20 ? (i - 20) * 1.8 : 0), 1126 + i * 2.8]); for (let q = 0; q < 26; q++) { const h = (i: number) => 1.1 + 2.1 * Math.pow(i / 26, 2) + 0.7 * Math.sin(i * 0.8); const [ax, az] = crest[q], [bx, bz] = crest[q + 1]; g.brush(mixc(BLUE, DEEP, q / 26), { gloss: 0.3 }); for (const o of [0, 0.5]) g.quad([ax + o, ry, az], [bx + o, ry, bz], [bx + o, ry + h(q + 1) - o, bz], [ax + o, ry + h(q) - o, az], true); g.quad([ax, ry + h(q), az], [bx, ry + h(q + 1), bz], [bx + 0.5, ry + h(q + 1) - 0.5, bz], [ax + 0.5, ry + h(q) - 0.5, az], true); }
    }); await s.breathe(); s.world((g) => {
      // dolphinarium: a round white hall wrapped in rising wave bands
      const dh2 = 11.5; g.brush(WHITE, { pat: PAT.plaster }); g.prism(DOLPH, by - 2.5, by + dh2, { smooth: true }); const pts: P2[] = resample([...Array(16)].map((_, i) => [DOLPH[i * 2], DOLPH[i * 2 + 1]] as P2), 0.9);
      for (let b = 0; b < 5; b++) { g.brush(mixc(hex('#9CCADC'), DEEP, b / 4), { gloss: 0.35 }); const o = offset(pts, -0.16 - b * 0.05).map((p, i) => [p[0], by + 4.2 + b * 1.15 + (1.1 + b * 0.1) * Math.sin(i * 0.19 + b * 0.75), p[1]]); for (let i = 0; i < o.length - 1; i++) { const A = o[i], B = o[i + 1], h = 0.62 + 0.25 * Math.sin(i * 0.3 + b); g.quad([A[0], A[1], A[2]], [B[0], B[1], B[2]], [B[0], B[1] + h, B[2]], [A[0], A[1] + h, A[2]], true); } }
      along(DOLPH, 2.3, (x, z, a) => { if (z < 1215) return; g.at(x, by, z, a, () => { g.brush(GLASS, { gloss: 0.85, glow: 0 }); g.box(0, 0.2, 0.06, 1.75, 2.9, 0.06); g.brush(hex('#FFDCA8'), { glow: 0.4, gloss: 0.6 }); g.box(0, 0.35, 0.1, 1.45, 2.5, 0.02); g.brush(WHITE); g.box(0, 0.2, 0.13, 0.07, 2.9, 0.05); g.box(0, 2.2, 0.13, 1.7, 0.07, 0.05); }); });
      g.brush(DEEP, { gloss: 0.3 }); g.prism(ringOut(DOLPH, 0.35), by + dh2, by + dh2 + 0.35, { smooth: true }); g.brush(hex('#DDE4E2')); g.lathe(1859.5, by + dh2 + 0.3, 1222, [15, 0, 13, 1.1, 8, 2.1, 0, 2.6], 32);
      g.at(1852.5, by, 1248.2, 2.5, () => { g.brush(hex('#7FB6C9'), { pat: PAT.plaster }); g.lathe(0, 0, 0, [1.7, 0, 1.6, 0.35, 0.9, 0.7, 0.35, 1.1, 0, 1.2], 20); g.at(0, 0.5, 0, 0, () => dolphin(g, hex('#6F8FA3'))); g.at(1.0, 0.0, 0.5, 0.5, () => dolphin(g, hex('#88A4B4')), 0, 0, 0.75); });
      // hotel garden: loungers round the pools
      for (let i = 0; i < 16; i++) { const z = 1127 + i * 3.6; if (z > 1168 && z < 1181) continue; s.prop('lounger', 1876, z, Math.PI / 2, 25, 12); if (i % 2) s.prop('parasol', 1875.8, z + 1.8, 0, 25, 11); }
    });
    s.letters((g) => { g.at(1861.5, by + 13.35, 1240.2, 0.0, () => { const q = (k: string, y: number, w2: number) => { const h = w2 / rect(k).ar; g.brush(k === 'cut:nemo' ? hex('#1F6FA8') : hex('#2F86B8'), { glow: 0.9 }); g.quad([-w2 / 2, y, 0], [w2 / 2, y, 0], [w2 / 2, y + h, 0], [-w2 / 2, y + h, 0], false, uvOf(k)); }; g.brush(DEEP); q('cut:nemo', 0.1, 8.5); q('cut:delf', -1.3, 8); }); g.at(1829.4, by + 19.6, 1140, -Math.PI / 2 - 0.12, () => { g.brush(hex('#1F6FA8'), { glow: 1 }); const w2 = 11, h = w2 / rect('cut:nemo').ar; g.quad([-w2 / 2, 0, 0], [w2 / 2, 0, 0], [w2 / 2, h, 0], [-w2 / 2, h, 0], false, uvOf('cut:nemo')); }); });
    s.pool(POOL1, by + 0.25); s.pool(POOL2, by + 0.25);
    s.statics.push({ kind: 'poly', ring: HOTEL, y0: 0, y1: by + 20, tag: 'building' }, { kind: 'poly', ring: DOLPH, y0: 0, y1: by + 13, tag: 'building' });
    s.lamps.push({ x: 1861, y: by + 4, z: 1246, kind: 'sign', color: 0xbfe3ff, range: 22, intensity: 1 }, { x: 1859, y: by + 1.2, z: 1156, kind: 'sign', color: 0x7fd8ff, range: 14, intensity: 0.8 }, { x: 1857, y: by + 1.2, z: 1174, kind: 'sign', color: 0x7fd8ff, range: 14, intensity: 0.8 });

    // ───────────────────────── small yachts on the lee of the breakwater
    await s.breathe();
    for (let i = 0; i < 4; i++) { const t = 0.25 + i * 0.2, x = 1905 + 54 * t - 3.4, z = 1410 + 34 * t + 5.4; s.world((g) => g.at(x, -0.12, z, 0.56 + (i % 2) * 0.05, () => yacht(g, [hex('#F1EDE2'), hex('#DDE4E6'), hex('#EFE4C8'), hex('#C7D6DE')][i], i))); }

    // ───────────────────────── at the top: name of the beach, cats
    await s.breathe();
    s.world((g) => { const p = P(-9.6, -5); g.at(p[0], top, p[1], yaw + Math.PI, () => { for (const q of [-1.6, 1.6]) { g.brush(hex('#22302B')); g.cyl(q, 0, 0, 0.05, 3, 8); } sign(g, 'name:lanz', 0, 2.2, 0.04, 3.4); }); });
    s.prop('chalk1', ...P(3.8, z0 - 3), yaw + Math.PI, 0, 0, top); s.prop('corn', ...P(6.4, z0 - 3.4), yaw + Math.PI, 0, 0, top);

    // ───────────────────────── the arch of the Lanzheron dacha (stucco, Tuscan order)
    await s.breathe();
    const ax = 1617.35, az = 1166, ay = H(ax, az) - 0.05, f = new K.Frame(ax, ay, az, 90), stucco = 0xf0ebdf;
    const m = new K.Mason('stone', stucco), hw = 10.95, d2 = 0.95;
    m.grounded(0, 1.4, 0.62, () => { m.box(-hw - 0.15, -0.6, -d2 - 0.15, -2.45, 0.32, d2 + 0.15); m.box(2.45, -0.6, -d2 - 0.15, hw + 0.15, 0.32, d2 + 0.15); });
    const op = [{ x: 0, y: 0.0, w: 4.1, h: 6.15, arch: true }] as unknown as K.Opening[]; for (const z of [1, -1]) m.at({ z: 0, ry: z > 0 ? 0 : Math.PI }, () => m.wall(-3.55, 3.55, 0, 7.2, 0.78, op, 0.78)); for (const q of [-1, 1]) m.box(q > 0 ? 3.5 : -3.55, 0, -0.78, q > 0 ? 3.55 : -3.5, 7.2, 0.78);
    K.entablature(m, [-3.55, -0.78, 3.55, -0.78, 3.55, 0.78, -3.55, 0.78], 7.2, { h: 1.0, closed: true, proj: 0.4 }); m.block(0, 8.2, 0, 6.6, 0.85, 1.4, 0.04); m.block(0, 9.05, 0, 6.9, 0.16, 1.6, 0.04);
    for (const z of [-1, 1]) { const N = 13; for (let i = 0; i < N; i++) { const a0 = Math.PI * i / N, a1 = Math.PI * (i + 1) / N, R0 = 2.05, R1 = i === 6 ? 3.0 : 2.5, yk = 4.1, zz = z * (i === 6 ? 0.95 : 0.88); const p = (a: number, R: number): K.V3 => [Math.cos(a) * R, yk + Math.sin(a) * R, zz]; if (z > 0) m.quad(p(a0, R0), p(a0, R1), p(a1, R1), p(a1, R0)); else m.quad(p(a0, R1), p(a0, R0), p(a1, R0), p(a1, R1)); } }
    for (const q of [-1, 1]) { const x0 = q * 3.55, x1 = q * hw, e = Math.min(x0, x1), w1 = Math.max(x0, x1); K.entablature(m, [e, -0.62, w1, -0.62, w1, 0.62, e, 0.62], 4.35, { h: 0.85, closed: true, proj: 0.3 }); m.block((e + w1) / 2, 5.2, 0, w1 - e, 0.42, 1.0, 0.03); m.block(q * (hw - 0.45), 0.32, 0, 0.95, 4.05, 1.3, 0.03); m.block(q * (hw - 0.45), 5.62, 0, 0.9, 0.5, 0.9, 0.03); m.ellipsoid(q * (hw - 0.45), 6.45, 0, 0.4, 0.4, 0.4, 20, 12); }
    await s.breathe(); s.group.add(m.build(ctx, { frame: f, name: 'lanz-arch' })); await s.breathe(); const c = new K.Mason('stone', stucco); K.column(c, 'tuscan', { H: 4.03, D: 0.56, segs: 24 } as K.ColumnOpts); const mats = []; for (const q of [-1, 1]) for (const x of [4.55, 6.3, 8.05]) for (const z of [-0.34, 0.34]) mats.push(K.placement({ x: q * x, y: 0.32, z })); s.group.add(c.buildInstanced(ctx, mats, { frame: f, name: 'lanz-arch-columns' }));
    for (const q of [-1, 1]) { s.statics.push(f.rect(q > 0 ? 2.05 : -3.6, -0.9, q > 0 ? 3.6 : -2.05, 0.9, -1, 8)); for (const x of [4.55, 6.3, 8.05]) s.statics.push(f.circle(q * x, 0, 0.5, -1, 5)); s.statics.push(f.rect(q > 0 ? 9.9 : -hw, -0.8, q > 0 ? hw : -9.9, 0.8, -1, 5)); }

    // ───────────────────────── obelisk to the Unknown Sailor, 21 m of red granite, and the eternal flame
    await s.breathe();
    const qx = 1561.6, qz = 983.7, qy = H(qx, qz), of = new K.Frame(qx, qy, qz, 222), o = new K.Mason('granite', 0x8a4a40);
    o.color(0x6b6460); for (let i = 0; i < 4; i++) o.lathe([[13.5 - i * 1.1, -1.2], [13.5 - i * 1.1, 0.16 + i * 0.16], [13.4 - i * 1.1 - 1.2, 0.165 + i * 0.16]], 48); o.lathe([[9.1, 0.64], [0, 0.645]], 48);
    o.color(0x8a4a40); o.block(0, 0.6, 0, 5.4, 0.9, 5.4, 0.06); o.block(0, 1.5, 0, 4.2, 1.5, 4.2, 0.06); const N4 = 4, sec = (h: number, y: number): K.V3[] => [[-h, y, h], [h, y, h], [h, y, -h], [-h, y, -h]]; const lv: [number, number][] = [[1.5, 3], [1.36, 6.5], [0.92, 20.2], [0, 21.8]]; for (let k = 0; k < 3; k++) { const A = sec(lv[k][0], lv[k][1]), B = sec(Math.max(0.001, lv[k + 1][0]), lv[k + 1][1]); for (let i = 0; i < N4; i++) o.quad(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]); }
    o.mat('bronze', 0x7a5a34); o.block(0, 0.65, 6.4, 1.9, 0.18, 1.9, 0.03); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.314, p = (b: number, R: number): K.V3 => [Math.sin(b) * R, 0.86, 6.4 + Math.cos(b) * R]; o.quad(p(a - 0.628, 0.36), p(a, 0.85), p(a + 0.628, 0.36), [0, 0.98, 6.4]); }
    await s.breathe(); s.group.add(o.build(ctx, { frame: of, name: 'obelisk' })); const fp = of.toWorld(0, 6.4), qyaw = Math.atan2(fp.x - qx, fp.z - qz);
    s.world((g) => { g.at(qx, qy, qz, qyaw, () => { sign(g, 'menu:matros', 0, 1.75, 2.12, 3.6, 0.8, { back: false }); g.brush(hex('#B8322A')); for (let i = 0; i < 26; i++) { const x = -1.6 + (i % 13) * 0.27, z = 2.95 + (i > 12 ? 0.24 : 0); g.sphere(x, 1.56, z, 0.055, 6, 4); } g.brush(hex('#4f7a45')); g.box(0, 1.5, 3.05, 3.5, 0.05, 0.55); }); });
    for (const [h, rr, ph] of [[0.95, 0.12, 0.1], [0.7, 0.17, 0.6]] as const) flames.push([fp.x, qy + 0.95, fp.z, h, rr, ph]);
    s.world((g) => { for (const [x, y, z, h, rr] of flames) { g.brush(hex('#FF9A3A'), { glow: 1.6, flut: 1 }); g.lathe(x, y, z, [rr * 0.4, 0, rr, h * 0.25, rr * 0.55, h * 0.6, 0, h], 9); } }); flames.length = 0;
    s.lamps.push({ x: fp.x, y: qy + 1.6, z: fp.z, kind: 'bulb', color: 0xff9a3a, range: 13, intensity: 0.8 }, { x: qx + 4, y: qy + 1.5, z: qz + 4, kind: 'sign', color: 0xffe0b0, range: 22, intensity: 0.8 });
    s.statics.push({ kind: 'circle', x: qx, z: qz, r: 2.8, y0: qy - 1, y1: qy + 22, tag: 'landmark' }); s.floor(circle(qx, qz, 9.1), qy + 0.64, 1.5); for (let i = 0; i < 3; i++) s.floor(circle(qx, qz, 13.5 - i * 1.1), qy + 0.16 + i * 0.16, 1.5);

    // ───────────────────────── far version
    await s.breathe();
    s.world((g) => { g.brush(WHITE); g.prism(HOTEL, 0, by + 19); g.prism(DOLPH, 0, by + 11.5); g.brush(DEEP); g.prism(DOLPH, by + 11.5, by + 12); g.brush(hex('#5d7d8c')); for (let k = 0; k < 6; k++) g.prism(ringOut(HOTEL, 0.05), by + 1.6 + k * fl, by + 3 + k * fl, { top: false }); g.brush(CREAM); for (const q of [-1, 1]) { const w3 = P(q * 6.75, 0); g.sphere(w3[0], top + 1.96, w3[1], 1.18, 10, 6); } g.at(ax, ay, az, Math.PI / 2, () => { g.box(0, 6, 0, 7.1, 3.2, 1.6); for (const q of [-1, 1]) { g.box(q * 2.8, 0, 0, 1.5, 6, 1.6); g.box(q * 7.2, 4.35, 0, 7.3, 1.2, 1.2); for (const x of [4.5, 6.3, 8, 10.4]) g.box(q * x, 0, 0, 0.6, 4.4, 0.6); } }); g.brush(hex('#8a4a40')); g.at(qx, qy, qz, 0.6, () => { g.box(0, 0, 0, 4.2, 3, 4.2); g.lathe(0, 3, 0, [1.95, 0, 1.3, 17.2, 0, 18.8], 4); }); g.brush(WOOD); s.band(D, -7, 0, dy, dy, g); g.brush(hex('#D9D1BF')); s.band(D, 0, 4.6, dy, 2.25, g); g.brush(LIME); for (let i = 0; i < line.length - 1; i += 1) { const A = line[i], B = line[i + 1]; g.quad([A[0], 0.6, A[1]], [B[0], 0.6, B[1]], [B[0], wy + 1, B[1]], [A[0], wy + 1, A[1]], true); } }, s.low);
    return await s.finish();
  },
};
const flames: [number, number, number, number, number, number][] = [];
const shadeC = (c: RGB): RGB => [c[0] * 0.8, c[1] * 0.8, c[2] * 0.85];
const circle = (x: number, z: number, r: number) => { const o: number[] = []; for (let i = 0; i < 28; i++) o.push(x + Math.cos(i * 0.2244) * r, z + Math.sin(i * 0.2244) * r); return o; };
export function yacht(g: Geo, c: RGB, seed = 0) {
  g.brush(c, { gloss: 0.5 }); const L = 3.6, st = (t: number) => ({ w: 1.15 * Math.pow(Math.sin(Math.PI * Math.min(0.999, 0.16 + (1 - (t + 1) / 2) * 0.84)), 0.8), y: 0.95 + 0.25 * t * t }), n = 12;
  for (let i = 0; i < n; i++) { const a = -1 + 2 * i / n, b = a + 2 / n, A = st(a), B = st(b); if (i === n - 1) B.w = 0.02; for (const q of [-1, 1]) { const pa = [q * A.w, A.y, a * L], pb = [q * B.w, B.y, b * L], ka = [q * A.w * 0.5, -0.3, a * L * 0.94], kb = [q * B.w * 0.5, -0.3, b * L * 0.94]; if (q > 0) g.quad(ka, pa, pb, kb); else g.quad(kb, pb, pa, ka); } g.brush(hex('#B99A6E'), { pat: PAT.wood }); g.quad([-A.w, A.y, a * L], [-B.w, B.y, b * L], [B.w, B.y, b * L], [A.w, A.y, a * L]); g.brush(c, { gloss: 0.5 }); }
  { const A = st(-1); g.quad([-A.w * 0.5, -0.3, -L * 0.94], [-A.w, A.y, -L], [A.w, A.y, -L], [A.w * 0.5, -0.3, -L * 0.94]); }
  g.brush(hex('#F7F3EA'), { gloss: 0.4 }); g.box(0, 1.0, 0.2, 1.2, 0.5, 2.6); g.brush(hex('#2b3d47'), { gloss: 0.8 }); g.box(0, 1.15, 0.2, 1.24, 0.2, 2.0); g.brush(hex('#D9DCDA'), { gloss: 0.5 }); g.cyl(0, 1.2, 0.6, 0.055, 9.2, 6, 0.035); g.bar(0, 2.3, 0.55, 0, 2.15, -2.9, 0.05, 6); g.brush([hex('#2F6E96'), hex('#EFE9DA'), hex('#8E4B3A')][seed % 3]); g.tube([[0, 2.42, 0.4], [0, 2.4, -1.2], [0, 2.25, -2.8]], 0.12, 7); g.brush(hex('#9AA0A3')); for (const [x, z] of [[0, 3.6], [0, -3.4], [1.1, 0.3], [-1.1, 0.3]]) g.bar(0, 10.2, 0.6, x, 1.05, z, 0.01, 3);
}
export default mod;
