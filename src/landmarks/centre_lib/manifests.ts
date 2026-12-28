// pnpm exec tsx src/landmarks/centre_lib/manifests.ts  -> manifest.json of gorsad, soborna, cathedral, deribasivska. Then run write-zones.
import fs from 'node:fs';
import { worldToGeo } from '../../shared/coords.ts';
import { G, S, STALLS, CHESS, EASELS, BENCHES, off, type Spot } from './layout.ts';
type R = [number, number][];
const geo = (p: { x: number; z: number }): [number, number] => { const g = worldToGeo(p.x, p.z); return [+g.lat.toFixed(7), +g.lon.toFixed(7)]; };
const disc = (x: number, z: number, r: number, n = 12): R => Array.from({ length: n }, (_, i) => geo({ x: x + Math.cos((i / n) * 6.2832) * r, z: z + Math.sin((i / n) * 6.2832) * r }));
const box = (s: Spot, x0: number, x1: number, f0: number, f1: number): R => [off(s, x0, f0), off(s, x1, f0), off(s, x1, f1), off(s, x0, f1)].map(geo);
const n = (id: number) => ({ type: 'node', id }), w = (id: number) => ({ type: 'way', id });
const put = (id: string, name: string, nameEn: string, x: number, z: number, radius: number, low: number, suppressOsm: object[], clear: Record<string, R[]>, load = 1200) => { if (process.argv.length > 2 && !process.argv.includes(id)) return; const [lat, lon] = geo({ x, z }); fs.writeFileSync(`src/landmarks/${id}/manifest.json`, JSON.stringify({ id, name, nameEn, lat, lon, radius, loadDistance: load, lowDistance: low, suppressOsm, clear })); };
const zone = (r: number, ...s: { x: number; z: number }[]) => s.map((p) => disc(p.x, p.z, r));
const easelRows = [box({ ...EASELS[5], heading: 186 }, -14, 14, -0.8, 1.0), box({ ...EASELS[17], heading: 186 }, -17, 17, -0.8, 1.0)];
put('gorsad', 'Міський сад', 'City Garden', -505, 350, 60, 150, [n(2115557494), n(2115557499), n(3902355419), n(3902355420), n(2374069150), n(3902355418), w(386878746), w(386878725)], {
  buildings: [disc(G.rotunda.x, G.rotunda.z, 7)], people: [disc(G.rotunda.x, G.rotunda.z, 6.4), disc(G.fountain.x, G.fountain.z, 6)],
  vegetation: [disc(G.rotunda.x, G.rotunda.z, 8), disc(G.fountain.x, G.fountain.z, 11.5), ...zone(2.4, G.lion, G.lioness), ...zone(2.6, G.chair, G.utyosov), ...zone(1.6, G.utochkin, G.clock, G.pear, G.piano), disc(G.kvass.x, G.kvass.z, 2.2), ...easelRows],
  props: [disc(G.rotunda.x, G.rotunda.z, 8), disc(G.fountain.x, G.fountain.z, 7), ...zone(1.8, G.lion, G.lioness, G.chair, G.utyosov, G.utochkin, G.piano, G.pear), disc(G.kvass.x, G.kvass.z, 2.4), ...easelRows] });
const mk = (s: Spot[], k: number) => box({ ...s[k * 5 + 2] }, -9.6, 9.6, -1.4, 1.5), stalls = [0, 1, 2].map((k) => mk(STALLS, k)), chess = [box(CHESS[1], -8.5, 13.5, -1.9, 1.9)], ben = BENCHES.map((b) => disc(b.x, b.z, 1.3, 8));
put('soborna', 'Соборна площа', 'Soborna Square', -712, 480, 110, 130, [n(5974376085), w(488404144), w(1191716617)], {
  vegetation: [disc(S.vorontsov.x, S.vorontsov.z, 5), disc(S.fountain.x, S.fountain.z, 5.4), ...stalls, ...chess, ...ben], props: [disc(S.vorontsov.x, S.vorontsov.z, 5), disc(S.fountain.x, S.fountain.z, 5.4), ...stalls, ...chess, ...ben], people: [disc(S.fountain.x, S.fountain.z, 4), disc(S.vorontsov.x, S.vorontsov.z, 4), ...stalls.map((_, k) => box(STALLS[k * 5 + 2], -9, 9, -0.6, 0.6))] });
// cathedral footprint grown by 3 m
const U = { x: 0.99334, z: 0.11526 }, C = (u: number, v: number) => geo({ x: -770.355 + u * U.x - v * U.z, z: 539.73 + u * U.z + v * U.x });
const foot: R = [C(-54, -13), C(-54, 9), C(-33, 9), C(-33, 18.5), C(-15, 20), C(32.8, 24.6), C(45.5, 18.4), C(50, 9), C(50, -14), C(45.5, -23), C(32.8, -29.6), C(10.4, -29.6), C(-15, -25), C(-33, -23), C(-33, -13)];
const keys = Object.keys(JSON.parse(fs.readFileSync('src/landmarks/cathedral/osm.json', 'utf8')));
put('cathedral', 'Спасо-Преображенський собор', 'Transfiguration Cathedral', -770.4, 539.7, 55, 260, keys.map((k) => ({ type: k[0] === 'w' ? 'way' : k[0] === 'n' ? 'node' : 'relation', id: +k.slice(1) })), { buildings: [foot], vegetation: [foot], props: [foot], people: [foot] }, 3500);
put('deribasivska', 'Дерибасівська вулиця', 'Deribasivska Street', -400, 411, 235, 60, [w(38427777)], {}, 1300);
for (const id of ['gorsad', 'soborna', 'cathedral', 'deribasivska'].filter((k) => fs.existsSync(`src/landmarks/${k}/manifest.json`))) { const m = JSON.parse(fs.readFileSync(`src/landmarks/${id}/manifest.json`, 'utf8')); console.log(id, m.lat, m.lon, m.suppressOsm.length, Object.entries(m.clear).map(([k, v]: any) => k + ':' + v.length).join(' ')); }
