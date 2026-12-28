// The square above Lanzheron beach: what is mapped (lawns = OSM ways) and what stands between. Pure data: the landmark and tools/pipeline/beach read it.
/** raised lawns, OSM landuse=grass: 391118179 (the long bed in the middle), 633904280, 633904279, 633904286, 633904287 */
export const LAWNS: number[][] = [
  [1789.3, 1409.7, 1787.8, 1449.9, 1791.5, 1450, 1792.9, 1409.8],
  [1800.5, 1375.8, 1799.1, 1452.9, 1805.7, 1456.4, 1816.7, 1392.3],
  [1804.8, 1459.3, 1798.1, 1495.2, 1798, 1524.9, 1789, 1524.9, 1794.3, 1468.9, 1797.9, 1455.7],
  [1815.2, 1428.6, 1820.4, 1429.8, 1822.5, 1401.9, 1820.4, 1401.3],
  [1815, 1432, 1809.8, 1456.8, 1815.7, 1459.1, 1818.3, 1457.6, 1820.1, 1433],
];
/** the mapped walk (way 388589545, smoothed), north to south */
export const WALK: [number, number][] = [[1846, 1332], [1843, 1352], [1838, 1374], [1831, 1392], [1826.5, 1407], [1824.5, 1424], [1827, 1444], [1824.5, 1466], [1817.5, 1490], [1812, 1508], [1806, 1530], [1802, 1556]];
/** foot of the slope: west edge of the paving */
export const WEST: [number, number][] = [[1784, 1374], [1782, 1392], [1779, 1404], [1778.4, 1452], [1777.6, 1513], [1779, 1533]];
const E = Math.PI / 2;
/** [prop, x, z, yaw, colour] customers on the +Z side */
export const KIOSKS: [string, number, number, number, number][] = [
  ['kiCorn', 1820.6, 1389.4, -E - 0.35, 21], ['kiIce', 1797.6, 1384.5, Math.PI - 0.5, 20 + 1],
  ['kiKvas', 1781.2, 1397, E, 22], ['kiRaki', 1780.6, 1406, E, 20], ['kiIce', 1780.2, 1455.5, E, 27], ['kiCorn', 1780, 1490, E, 24],
];
/** café terraces under awnings along the slope, tables look over the lawns to the sea */
export const TERRACES: [number, number, number, number][] = [
  [1780.6, 1414.5, E, 20], [1780.5, 1421, E, 21], [1780.4, 1427.5, E, 20], [1780.3, 1438, E, 23], [1780.3, 1444.5, E, 23], [1780, 1464, E, 26], [1779.9, 1470.5, E, 26], [1779.8, 1499, E, 24], [1779.8, 1505.5, E, 24],
];
export const lerpX = (l: readonly (readonly [number, number])[], z: number) => { let i = 1; while (i < l.length - 1 && z > l[i][1]) i++; const [ax, az] = l[i - 1], [bx, bz] = l[i]; return ax + (bx - ax) * Math.max(0, Math.min(1, (z - az) / (bz - az))); };
/** where feet go from the stairs to the water: trodden in the sand (GLSL constants in src/systems/beach/sand.ts), kept free of towels */
export const PATH: [number, number][] = [[1838, 1420], [1848.5, 1431], [1857.5, 1444], [1867, 1446.2], [1881, 1444.5]];
/** the free sand between the steps and the first beds */
export const STRIP = [1850, 1417, 1869.5, 1421, 1868, 1452, 1858, 1456, 1851, 1470, 1845.5, 1470, 1849, 1452];
/** the general layout of the beach stays out of here; the pipeline fills STRIP by hand */
export const KEEP = [1835.03, 1425.97, 1850.0, 1415.97, 1874.03, 1443.98, 1855.99, 1453.98];
