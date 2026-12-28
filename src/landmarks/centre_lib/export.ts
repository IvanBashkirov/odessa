// pnpm exec tsx src/landmarks/centre_lib/export.ts  -> public/data/landmarks/centre.json (docs/contracts/landmarks-centre.md)
import fs from 'node:fs';
import { G, S, EASELS, STALLS, CHESS, BENCHES, off } from './layout.ts';
const r = (o: any): any => Array.isArray(o) ? o.map(r) : typeof o === 'number' ? Math.round(o * 100) / 100 : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r(v)])) : o;
const face = (h: number) => (h + 180) % 360, cir = (c: { x: number; z: number }, rad: number, n: number, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * 360, t = (a * Math.PI) / 180; return { x: c.x + Math.sin(t) * rad, z: c.z - Math.cos(t) * rad, heading: face(a) }; });
fs.writeFileSync('public/data/landmarks/centre.json', JSON.stringify(r({
  bandstand: { ...G.rotunda, musicians: [...cir(G.rotunda, 2.6, 7, 6)].map((p) => ({ ...p, heading: G.rotunda.heading })), conductor: { ...off({ ...G.rotunda }, 0, 3.4), heading: face(G.rotunda.heading) }, audience: Array.from({ length: 14 }, (_, i) => ({ ...off(G.rotunda, (i % 7 - 3) * 1.3, 8.4 + Math.floor(i / 7) * 1.2), heading: face(G.rotunda.heading) })) },
  photo: [{ id: 'chair', ...G.chair, queue: [0, 1, 2, 3].map((i) => ({ ...off(G.chair, 2.6 + i * 0.8, 1.2), heading: face(G.chair.heading) + 60 })), photographer: { ...off(G.chair, 0, 3.6), heading: face(G.chair.heading) } }, { id: 'utyosov', ...G.utyosov, seat: { ...off(G.utyosov, 0.55, 0.05), heading: G.utyosov.heading, height: 0.47 }, photographer: { ...off(G.utyosov, 0, 3.8), heading: face(G.utyosov.heading) } }, { id: 'lion', ...G.lion }, { id: 'lioness', ...G.lioness }, { id: 'utochkin', ...G.utochkin }],
  artists: EASELS.map((e, i) => ({ ...e, seller: i % 4 === 1 ? { ...off(e, 1.25, -0.5), heading: e.heading } : null, viewer: { ...off(e, 0.2, 1.9), heading: face(e.heading) } })),
  buskers: [{ id: 'piano', ...G.piano, player: { ...off(G.piano, 0, -0.75), heading: G.piano.heading } }], kvass: { ...G.kvass, seller: { ...off(G.kvass, 1.9, 0.2), heading: G.kvass.heading } },
  flowerMarket: STALLS.map((s, i) => ({ id: 'fl' + i, ...s, seller: { ...off(s, 0.9, -0.55), heading: s.heading }, customers: [-0.8, 0.2, 1].map((k) => ({ ...off(s, k, 2.0), heading: face(s.heading) })) })),
  chess: CHESS.map((t, i) => ({ id: 'cb' + i, ...t, game: i === 3 ? 'domino' : 'chess', seats: [{ ...off(t, 0, 0.78), heading: face(t.heading) }, { ...off(t, 0, -0.78), heading: t.heading }], seatHeight: 0.45, watchers: [{ ...off(t, 1.35, 0.2), heading: t.heading + 270 }, { ...off(t, -1.35, 0), heading: t.heading + 90 }] })),
  debate: { ...S.debate, spots: cir(S.debate, 1.3, 7) }, benches: BENCHES.map((b) => ({ ...b, seatHeight: 0.46 })),
  catPerches: [{ ...off(G.rotunda, 1.6, 5.75), y: 'ground' }, { ...off(G.rotunda, -1.9, 5.5), y: 'ground' }],
})));
console.log('centre.json', fs.statSync('public/data/landmarks/centre.json').size);
