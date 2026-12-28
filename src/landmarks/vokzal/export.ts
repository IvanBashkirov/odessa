// pnpm -s exec tsx src/landmarks/vokzal/export.ts   → public/data/landmarks/vokzal.json (spots for people, vehicles and audio)
import fs from 'node:fs';
import { rngFor } from '../../shared/rng';
import { BOOTH_V, BOOTHS, CAR, FLOWER_SELLERS, FRONT_SIGNS, LADIES, LADIES_FRONT, MAP, TIMETABLE, TOTEM, PLATFORMS, ROOM_SIGNS, span, TRACKS, trackAt, TRAINS, V } from './layout';
const R = (n: number) => Math.round(n * 100) / 100; const W = (u: number, v: number) => V.toWorld(u, v).map(R);
/** compass heading of a local direction */
const H = (du: number, dv: number) => { const a = V.toWorld(0, 0), b = V.toWorld(du, dv); return R((Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180 / Math.PI + 360) % 360); };
const TR: Record<number, [number, number]> = { 2: [2, 3], 3: [4, 5], 4: [6, 7], 5: [8, 9] };
const platforms = PLATFORMS.map((p) => {
  const west: number[][] = [], east: number[][] = [], centre: number[][] = [], waiting: { pos: number[]; heading: number }[] = []; const r = rngFor('vz-wait', p.ref); const v1 = p.ref === 6 ? 440 : 430, v0 = p.ref === 6 ? 230 : p.ref === 1 ? 125 : 36;
  for (let v = v0; v <= v1; v += 12) { const s = span(p.ring, v); if (!s) continue; west.push(W(s[0], v)); east.push(W(s[1], v)); centre.push(W((s[0] + s[1]) / 2, v)); }
  for (let v = v0 + 10; v < Math.min(v1, 260); v += 3.7) { const s = span(p.ring, v + 0.5); if (!s) continue; const side = p.ref === 1 ? 1 : r() < 0.5 ? -1 : 1, half = (s[1] - s[0]) / 2; if (half < 1.6) continue; const x = side > 0 ? s[1] - 1.1 - r() * 0.7 : s[0] + 1.1 + r() * 0.7; waiting.push({ pos: W(x, v + 0.5), heading: H(side, 0) }); }
  return { ref: p.ref, tracks: TR[p.ref] ?? (p.ref === 1 ? [1] : []), deck: 0.66, west, east, centre, waiting };
});
const trains = TRAINS.map((t) => ({ track: t.track, name: t.name, kind: t.cars[0] === 'coach' ? 'long-distance' : 'suburban', cars: t.cars.map((c, i) => { const v = t.from + CAR * (i + 0.5), q = trackAt(TRACKS[t.track], v), d = c === 'coach' ? 10.7 : 9.4; return { kind: c, pos: W(q.u, v), doors: [-1, 1].map((s) => W(q.u, v + s * d)) }; }) }));
const out = {
  version: 1, note: 'world metres [x,z]; headings compass degrees; platforms stand `deck` metres above ground (registered as walkable surfaces, use ctx.collision.groundAt)',
  hall: { name: 'Центральний зал', path: [W(0, -24), W(1, -12), W(1, 12), W(1, 25)], loiter: [W(-6, -5), W(6, -6), W(-4, 6), W(5, 8), W(-10, 0), W(10, 1)], boardViewing: [W(-2, 2), W(0, 1), W(2.4, 2.6)], boardHeading: H(0, 1) },
  concourse: [W(-32, 26), W(58, 26)], platforms, trains,
  roomLadies: LADIES.map(([u, v], i) => ({ pos: W(u, v - 0.1), heading: H(0, -1), sign: ROOM_SIGNS[i].replace('\n', ' '), stool: true })).concat(LADIES_FRONT.map(([u, v], i) => ({ pos: W(u, v - 0.05), heading: H(0, 1), sign: FRONT_SIGNS[i].replace('\n', ' '), stool: true })), FLOWER_SELLERS.map(([u, v]) => ({ pos: W(u, v - 0.05), heading: H(0, 1), sign: 'Квіти', stool: true }))),
  taxiRank: { road: 'north kerb lane of the forecourt', cars: Array.from({ length: 6 }, (_, i) => ({ pos: W(-26 + i * 7, -60.5), heading: H(1, 0) })), drivers: [W(-20, -56), W(-18.6, -55.2), W(-6, -56), W(6, -55.6)].map((pos) => ({ pos, heading: H(0, 1) })), cry: ['Таксі! Аркадія, Лузанівка, Чорноморськ!', 'Девушка, куда едем?', 'Недорого, с ветерком!'] },
  forecourt: { ring: [W(-60, -52), W(48, -52), W(48, -20), W(-60, -20)], flow: [[W(0, -52), W(0, -21)], [W(-48, -40), W(-2, -22)], [W(44, -44), W(4, -22)]], waiting: [...BOOTHS.flatMap((k, i) => (i % 3 === 1 ? [W(k.u + 0.2, BOOTH_V + 2.75)] : [W(k.u - 0.2, BOOTH_V + 2.7), W(k.u + 0.35, BOOTH_V + 3.6)])), W(12.2, -32.8), W(27, -28.2), W(-36, -32.6), W(36, -34)] },
  // the same shape as privoz-stalls.json (seller / customers / browse); headings: a customer faces the window
  stalls: BOOTHS.map((k) => ({ id: k.id, area: 'station', kind: k.id.slice(3), uk: k.uk, ru: k.ru, items: k.items, pos: W(k.u, BOOTH_V), heading: H(0, 1), width: 3, cover: 'kiosk', seller: W(k.u, BOOTH_V + 0.1), helper: null, customers: [W(k.u - 0.2, BOOTH_V + 2.7), W(k.u + 0.35, BOOTH_V + 3.6)], from: 7, until: k.id === 'vz-coffee' || k.id === 'vz-press' ? 22.5 : 20.5 })),
  browse: [[...W(TOTEM[0] - 0.5, TOTEM[1] + 1.6), H(0, -1)], [...W(TOTEM[0] + 0.6, TOTEM[1] + 1.9), H(0, -1)], [...W(MAP[0], MAP[1] + 1.5), H(0, -1)], ...FLOWER_SELLERS.map(([u, v], i) => [...W(u + 0.2 * i, v + 2.15), H(0, -1)])],
  timetable: TIMETABLE.map(([n, to, at, track]) => ({ n, to, at, track })),
  porters: { stand: [W(15.6, -23.2), W(-8, 28)], routes: [[W(3, 27), W(1, 14), W(1, -14), W(1, -24), W(-6, -54)]], cries: ['Носильник!', 'Поберегись!'] },
};
fs.mkdirSync('public/data/landmarks', { recursive: true }); fs.writeFileSync('public/data/landmarks/vokzal.json', JSON.stringify(out)); console.log(out.platforms.map((p) => `${p.ref}:${p.west.length}/${p.waiting.length}`).join(' '));
