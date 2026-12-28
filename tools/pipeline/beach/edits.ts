// Writes data/terrain-edits/beach.json: sand that is flat enough to lie on, promenades at promenade height. Then run the terrain build.
import fs from 'node:fs';
import { loadOsm, toPolygons, round } from '../../lib/osm.ts';
import { loadTerrain } from '../../lib/terrain.ts';
import { ringArea, ringCentroid } from '../../../src/shared/geom.ts';
import { LAWNS } from '../../../src/landmarks/lanzheron/plan.ts';
const T = loadTerrain();
/** sand polygons beside a pool or a pond inland are not the seaside: some corner must be within 40 m of the sea and the median ground low */
const coastal = (r: number[]) => { let near = false; const h: number[] = []; for (let i = 0; i < r.length; i += 2) { h.push(T.heightAt(r[i], r[i + 1])); for (let q = 0; q <= 40 && !near; q += 8) for (let a = 0; a < 16; a++) if (T.waterAt(r[i] + Math.cos(a * 0.3927) * q, r[i + 1] + Math.sin(a * 0.3927) * q) === 1) { near = true; break; } } h.sort((a, b) => a - b); return near && h[h.length >> 1] < 12; };
const E: any[] = []; const R = (a: number[]) => { const r: number[][] = []; for (let i = 0; i < a.length; i += 2) r.push([round(a[i]), round(a[i + 1])]); return r; };
const add = (o: any) => E.push({ space: 'world', ...o });
// promenades first, sand last (it only lowers)
add({ id: 'lanz-nemo', op: 'ramp', ring: R([1780, 1112, 1892, 1112, 1896, 1345, 1862, 1372, 1784, 1372]), from: { at: [1782, 1230], height: 8 }, to: { at: [1850, 1230], height: 3.1 }, feather: 18 });
add({ id: 'lanz-prom', op: 'ramp', ring: R([1778, 1340, 1862, 1340, 1860, 1400, 1836, 1420, 1832, 1470, 1820, 1520, 1804, 1590, 1800, 1640, 1778, 1640]), from: { at: [1780, 1450], height: 6 }, to: { at: [1826, 1450], height: 4.3 }, feather: 18 });
add({ id: 'lanz-arch', op: 'flatten', ring: R([1606, 1150, 1628, 1150, 1628, 1182, 1606, 1182]), height: 'auto', feather: 8 });
{ const c: number[] = []; for (let i = 0; i < 20; i++) c.push(1561.6 + Math.cos(i * 0.31416) * 24, 983.7 + Math.sin(i * 0.31416) * 24); add({ id: 'obelisk', op: 'flatten', ring: R(c), height: 37.2, feather: 20 }); }
add({ id: 'otrada-prom', op: 'cut', line: R([1700.6, 2138.6, 1698.7, 2168.6, 1693.8, 2188.1, 1673.8, 2246.1, 1655.9, 2298.2, 1648.8, 2324.3, 1643.4, 2368.5, 1636.9, 2402.9, 1634.7, 2414.3, 1647.8, 2537, 1652, 2549, 1640, 2700, 1634, 2810]), heights: [3.8, 3.8, 3.8, 3.8, 3.8, 3.8, 3.8, 3.8, 3.8, 3.9, 4, 4.2, 5], width: 12, feather: 16 });
add({ id: 'arc-alley', op: 'cut', line: R([1585, 6374.2, 1596.5, 6388.9, 1608.9, 6404.3, 1703.8, 6462.7, 1825, 6538.5, 1947.4, 6615.1, 1962, 6624]), heights: [27, 26.7, 26.3, 21.4, 14, 6.6, 6], width: 44, feather: 16 });
add({ id: 'arc-trasa', op: 'cut', line: R([2142.4, 6313.6, 2136.1, 6322.4, 2086.7, 6361.6, 2072.6, 6377.8, 2057.7, 6409.7, 2042.1, 6461.7, 2029.5, 6505.2, 2024.8, 6544.9, 2016.5, 6577.5, 2007.4, 6594.9, 1976.1, 6606.2, 1952.9, 6618.7, 1937.3, 6641.3, 1911.7, 6701.5, 1912, 6730, 1912, 6800, 1922, 6860]), heights: [7, 7, 6, 5.6, 5.2, 5, 5, 5, 5, 5, 5.4, 5.8, 5.4, 5, 5, 5, 5.5], width: 18, feather: 16 });
add({ id: 'arc-clubs', op: 'ramp', ring: R([2062, 6400, 2120, 6400, 2110, 6560, 2060, 6620, 1986, 6724, 1930, 6724, 1940, 6660, 1965, 6625, 2020, 6592, 2036, 6550, 2050, 6480]), from: { at: [1950, 6640], height: 4.4 }, to: { at: [1985, 6665], height: 2.6 }, feather: 12, mode: 'min' });
for (const e of loadOsm('areas')) if (e.type !== 'node' && (e.tags?.natural === 'beach' || e.tags?.leisure === 'beach_resort')) for (const p of toPolygons(e)) {
  const c = ringCentroid(p.outer), A = Math.abs(ringArea(p.outer)); if (c.z < -8000 || (c.x < 1500 && c.z < -5000 && !/Лузан/.test(e.tags?.name ?? '')) || c.z < -5000 && c.x < 1300 || A > 1e5) continue;
  if (!coastal(p.outer)) { console.log('skip inland sand', e.id); continue; }
  add({ id: 'sand-' + e.id, op: 'flatten', ring: R(p.outer), height: 2.3, mode: 'min', feather: 12, order: 10 });
}
// foundations of the stairs and the seat-steps at Lanzheron: my own geometry stands here, the ground must stay under it
add({ id: 'lanz-steps', op: 'flatten', ring: R([1829, 1413, 1836, 1411, 1846, 1420, 1850, 1444, 1847, 1470, 1840, 1494, 1834, 1512, 1829, 1526, 1818, 1524, 1823, 1504, 1828, 1488, 1834, 1464, 1836, 1446, 1833, 1430]), height: 1.9, mode: 'min', feather: 5, order: 11 });
add({ id: 'lanz-wallfoot', op: 'cut', line: R([1890, 1339.3, 1885.9, 1360.5, 1881, 1378, 1877.4, 1386.6, 1865.3, 1408, 1853.4, 1419.8, 1846, 1425.5]), heights: Array(7).fill(2.3), width: 5, mode: 'min', feather: 3, order: 11 });
add({ id: 'otr-station-bed', op: 'cut', line: R([1562, 2739.2, 1580, 2741.5, 1595, 2743.4, 1623, 2746.9]), heights: [18, 13, 9.55, 9.55], width: 14, feather: 9, mode: 'min', order: 11 });
const C = (id: string, cover: string, a: number[]) => add({ id, op: 'cover', cover, ring: R(a), order: 12 });
C('lanz-pave', 'concrete', [1784, 1330, 1890, 1330, 1880, 1372, 1864, 1403, 1846, 1420, 1838, 1430, 1840, 1444, 1836, 1468, 1829, 1492, 1820, 1522, 1812, 1560, 1784, 1560]);
C('lanz-square', 'concrete', [1786, 1236, 1846, 1244, 1896, 1244, 1896, 1332, 1786, 1332]); C('nemo-yard', 'concrete', [1800, 1110, 1884, 1110, 1884, 1246, 1800, 1240]);
C('lanz-lawn1', 'lawn', [1800, 1345, 1850, 1345, 1838, 1385, 1802, 1385]); C('lanz-lawn2', 'lawn', [1798, 1255, 1836, 1255, 1836, 1318, 1798, 1318]);
C('arc-pave', 'concrete', [1572, 6352, 1600, 6352, 1616, 6394, 1712, 6450, 1960, 6604, 1966, 6630, 1940, 6640, 1690, 6484, 1596, 6424, 1570, 6384]);
C('ibiza-sand', 'sand', [1966, 6630, 2026, 6622, 2046, 6650, 2008, 6690, 1980, 6722, 1944, 6722, 1946, 6690, 1950, 6655]); C('itaka-sand', 'sand', [2030, 6575, 2062, 6545, 2110, 6552, 2110, 6600, 2064, 6622, 2042, 6610]);
C('otr-emb', 'concrete', [1636, 2594, 1646, 2546, 1656, 2546, 1659, 2735, 1650, 2790, 1636, 2790, 1631, 2735]);
C('otr-pave', 'concrete', [1606, 2736, 1642, 2736, 1642, 2758, 1606, 2758]); C('otr-top', 'concrete', [1180, 2682, 1204, 2682, 1204, 2704, 1180, 2704]);
// the mapped lawns of the square, grown 0.6 m so the 2 m cells reach the wall on every side
LAWNS.forEach((r, i) => { const c = ringCentroid(r), o: number[] = []; for (let k = 0; k < r.length; k += 2) { const dx = r[k] - c.x, dz = r[k + 1] - c.z; o.push(r[k] + Math.sign(dx) * 0.6, r[k + 1] + Math.sign(dz) * 0.6); } add({ id: 'lanz-bed' + i, op: 'cover', cover: 'lawn', ring: R(o), order: 13 }); });
fs.writeFileSync('data/terrain-edits/beach.json', JSON.stringify({ edits: E }));
console.log(E.length, 'edits');
