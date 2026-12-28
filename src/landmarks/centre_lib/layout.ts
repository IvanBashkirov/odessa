// Where everything stands in the Garden, on Soborna Square and on Deribasivska. Pure data in world metres (+x east, +z south),
// shared by the landmark modules and by export.ts (-> public/data/landmarks/centre.json). Headings are compass degrees.
export interface Spot { x: number; z: number; heading: number }
export const STREET_S = 186.2; // facing Deribasivska from the Garden
export const G = {
  rotunda: { x: -499.75, z: 322.75, r: 5.2, floor: 0.95, heading: 186 },
  fountain: { x: -501.7, z: 341.3, r: 5.6, plaza: 12.4 },
  lion: { x: -514.93, z: 361.5, heading: 176 }, lioness: { x: -495.45, z: 363.27, heading: 196 },
  chair: { x: -546.8, z: 374.87, heading: STREET_S }, utyosov: { x: -513.05, z: 378.9, heading: STREET_S },
  utochkin: { x: -443.4, z: 390.2, heading: 215 }, clock: { x: -464.42, z: 336.7, heading: 240 },
  pear: { x: -504.5, z: 389.8 }, kvass: { x: -599.2, z: 381.6, heading: STREET_S }, piano: { x: -562, z: 385.8, heading: STREET_S },
};
/** the painters' row: panels stand with their backs to the lawns, facing the street */
export const EASELS: Spot[] = [...Array.from({ length: 11 }, (_, i) => [-546 + i * 2.5, 549, 380.4]), ...Array.from({ length: 13 }, (_, i) => [-498 + i * 2.6, 500, 385.8])].map(([x, x0, z0], i) => ({ x, z: z0 + (x + x0) * 0.088 + (i % 3) * 0.12, heading: STREET_S + ((i * 37) % 11) - 5 }));
export const S = {
  vorontsov: { x: -721.28, z: 432.63, heading: 4 }, fountain: { x: -697.3, z: 544.4, r: 3.8 }, debate: { x: -728, z: 462, r: 4 },
};
const row = (z0: number, n: number) => Array.from({ length: n }, (_, i) => { const z = z0 + i * 3.7; return { x: -664.7 - 0.105 * (z - 443), z, heading: 96 }; });
/** flower stalls along Преображенська, backs to the lawns */
export const STALLS: Spot[] = [...row(441.5, 5), ...row(463, 5), ...row(491, 5)];
export const CHESS: Spot[] = [-763, -757.5, -752, -746.5].map((x, i) => ({ x, z: 500.4 + i * 0.6, heading: 6 }));
export const off = (s: Spot, right: number, fwd: number) => { const h = (s.heading * Math.PI) / 180; return { x: s.x + Math.sin(h) * fwd + Math.cos(h) * right, z: s.z - Math.cos(h) * fwd + Math.sin(h) * right }; };
/** benches of the square: round the monument and the fountain, along the walks */
export const BENCHES: Spot[] = [
  ...[0, 1, 2, 3].flatMap((k) => [-1, 1].map((s) => { const a = (k * 90 + 49) * Math.PI / 180; const x = S.vorontsov.x + Math.sin(a + s * 0.16) * 11.2, z = S.vorontsov.z - Math.cos(a + s * 0.16) * 11.2; return { x, z, heading: (k * 90 + 49 + 180) % 360 }; })),
  ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i * 60 + 30) * Math.PI / 180; return { x: S.fountain.x + Math.sin(a) * 7.4, z: S.fountain.z - Math.cos(a) * 7.4, heading: (i * 60 + 210) % 360 }; }),
];
