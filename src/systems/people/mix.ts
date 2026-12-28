// Who is out, where, at what hour. Numbers per 100 m of street come from the gazetteer's hints; the mix is ours.
import type { District, GazetteerApi } from '@/systems/gazetteer/api';
import type { Rng } from '@/shared/rng';
import { weighted } from '@/shared/rng';
import { clamp, within } from './util';

type W = readonly (readonly [string, number])[];
const DAY: Record<string, W> = {
  historic_center: [['woman', 17], ['man', 14], ['tourist', 9], ['office_woman', 6], ['businessman', 4], ['student', 9], ['teen', 5], ['matron', 6], ['uncle', 5], ['babushka', 4], ['dedushka', 3], ['mother', 4], ['shopper', 5], ['intellectual', 2.5], ['sailor', 1], ['dogwalker', 2], ['worker', 2], ['schoolchild', 1.5], ['cyclist', 0.6], ['police', 0.4], ['telnyashka', 0.4]],
  moldavanka: [['babushka', 8], ['uncle', 9], ['man', 12], ['woman', 12], ['shopper', 8], ['matron', 8], ['dedushka', 5], ['gopnik', 3], ['mother', 4], ['schoolchild', 3], ['teen', 4], ['worker', 4], ['telnyashka', 0.8], ['dogwalker', 1.5], ['intellectual', 0.6]],
  soviet: [['woman', 13], ['man', 12], ['mother', 7], ['babushka', 8], ['matron', 7], ['uncle', 7], ['shopper', 7], ['dedushka', 5], ['schoolchild', 5], ['teen', 6], ['student', 4], ['gopnik', 2.5], ['dogwalker', 3], ['worker', 3], ['office_woman', 2], ['jogger', 0.6], ['cyclist', 0.8]],
  private: [['babushka', 7], ['uncle', 9], ['man', 9], ['woman', 9], ['matron', 7], ['dedushka', 5], ['schoolchild', 4], ['dogwalker', 3], ['cyclist', 2], ['mother', 3]],
  resort: [['beachgoer', 9], ['tourist', 12], ['woman', 12], ['man', 9], ['teen', 8], ['mother', 7], ['matron', 5], ['uncle', 5], ['jogger', 3], ['cyclist', 2], ['student', 4], ['dogwalker', 1.5]],
  beach: [['beachgoer', 24], ['tourist', 5], ['teen', 4], ['mother', 5], ['jogger', 1.5], ['matron', 2]],
  port: [['worker', 12], ['sailor', 3], ['telnyashka', 2], ['man', 5], ['businessman', 1]],
  industrial: [['worker', 12], ['man', 8], ['uncle', 4], ['woman', 4]],
  park: [['mother', 8], ['jogger', 4], ['dogwalker', 5], ['dedushka', 5], ['babushka', 5], ['woman', 10], ['man', 8], ['teen', 6], ['student', 5], ['cyclist', 1.5], ['tourist', 3], ['intellectual', 2]],
  market: [['shopper', 26], ['babushka', 10], ['matron', 12], ['uncle', 7], ['man', 7], ['woman', 10], ['dedushka', 4], ['tourist', 3], ['worker', 3]],
};
const KIND: Record<string, string> = { historic_center: 'historic_center', moldavanka: 'moldavanka', old_suburb: 'moldavanka', stalinist: 'soviet', khrushchyovka: 'soviet', panel: 'soviet', modern: 'soviet', private: 'private', village: 'private', resort: 'resort', beach: 'beach', port: 'port', industrial: 'industrial', park: 'park' };
/** hours at which a type is about at all; missing = 6–24 */
const HOURS: Record<string, [number, number]> = { babushka: [6.5, 21.5], dedushka: [6.5, 22], office_woman: [7.5, 20], businessman: [7.5, 21], schoolchild: [8, 21], mother: [8, 21], shopper: [6, 21], worker: [5.5, 19.5], jogger: [5.5, 10.5], beachgoer: [7.5, 21], tourist: [8.5, 25], intellectual: [9, 21.5], gopnik: [15, 27], matron: [6, 22.5], sailor: [9, 23], man: [0, 24], woman: [6, 25.5], teen: [10, 26], student: [8, 27], police: [0, 24], dogwalker: [5.5, 23.5], cyclist: [6, 22], uncle: [5.5, 24], telnyashka: [6, 24] };

export function pickArchetype(r: Rng, kind: string, hour: number, market = false): string {
  const w = DAY[market ? 'market' : KIND[kind] ?? 'soviet'], l: [string, number][] = [];
  for (const [a, k] of w) { const h = HOURS[a] ?? [6, 24]; if (!within(hour, h[0], h[1])) continue; let m = k; if (a === 'jogger' && hour > 9 && hour < 17) m *= 0.2; if ((a === 'dogwalker' || a === 'worker') && hour < 8.5) m *= 3; if ((a === 'teen' || a === 'student') && hour > 19) m *= 1.8; if (a === 'gopnik' && hour > 19) m *= 1.6; l.push([a, m]); }
  return l.length ? weighted(r, l) : 'man';
}
/** 0..1 through the day out of [08, 14, 19, 23] samples */
export function atHour(p: readonly number[], h: number): number {
  const K: [number, number][] = [[-1, p[3]], [2.5, p[3] * 0.12], [4.5, p[3] * 0.05 + p[0] * 0.05], [6.3, p[0] * 0.32], [8, p[0]], [14, p[1]], [19, p[2]], [21.3, p[2] * 0.72 + p[3] * 0.28], [23, p[3]], [26.5, p[3] * 0.12]];
  for (let i = 1; i < K.length; i++) if (h <= K[i][0]) { const [a, u] = K[i - 1], [b, v] = K[i]; return u + ((v - u) * (h - a)) / (b - a); }
  return 0;
}
/** streets and corners that pull people: [x, z, r, factor, from, to] */
const PULL: [number, number, number, number, number, number][] = [
  [-420, 385, 130, 3.2, 9, 25], [-600, 400, 90, 3.0, 9, 25], [-250, 395, 110, 2.6, 10, 25], [-60, 400, 110, 1.9, 10, 24], [-731, 488, 90, 2.0, 9, 23], [-420, 385, 130, 4.6, 17, 24], [-600, 400, 90, 4.6, 17, 24], [10, -10, 90, 4.0, 17.5, 24], [-90, -120, 110, 3.4, 17.5, 24], // Deribasivska and the Boulevard in the evening, Deribasivska, Soborka
  [10, -10, 70, 3.0, 8, 25], [130, 90, 110, 2.4, 9, 25], [-90, -120, 110, 2.4, 9, 25], [16, 280, 75, 2.0, 10, 24], [78, -64, 70, 1.6, 8, 23], [-285, -277, 60, 1.8, 10, 24], // the Boulevard, Opera, Stairs, bridge
  [-526, 2141, 190, 3.4, 5.5, 17], [-600, 2060, 130, 2.6, 6, 18], [-344, 2287, 80, 2.4, 6, 21], [-20, 2170, 120, 2.6, 5, 25], [-415, 2023, 130, 3.4, 16, 22.5], // Pryvoz, station
  [2000, 6560, 260, 2.6, 10, 28], [1830, 6541, 150, 9, 18.5, 25], [2000, 6600, 200, 3.4, 18.5, 26], [1780, 1400, 160, 2.6, 9, 23], [1800, 1660, 190, 4.2, 16, 21.5], [1700, 2130, 170, 3.4, 16, 21.5], [1694, 2306, 150, 1.6, 9, 22], [-1268, 24, 110, 2.4, 6, 18], [-2212, 1039, 120, 1.8, 6, 15], [-2173, 6213, 150, 2.4, 7, 19], [-469, 1139, 80, 1.7, 9, 18], [-1233, 10324, 150, 2.4, 7, 19],
];
export function pull(x: number, z: number, h: number): number { let k = 1; for (const [a, b, r, f, t0, t1] of PULL) { const d = Math.hypot(x - a, z - b); if (d < r * 1.6 && within(h, t0, t1)) k = Math.max(k, 1 + (f - 1) * clamp((r * 1.6 - d) / (r * 0.6), 0, 1)); } return k; }
export const MARKETS: [number, number, number][] = [[-526, 2141, 200], [-640, 2070, 130], [-1268, 24, 120], [-2212, 1039, 120], [-2173, 6213, 180], [-1233, 10324, 160], [-7657, 5173, 500]];
export const isMarket = (x: number, z: number) => MARKETS.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
/** pedestrians per 100 m of street (both pavements) */
export function density(g: GazetteerApi | undefined, x: number, z: number, h: number): { n: number; d: District | undefined } { const d = g?.districtAt(x, z), p = d?.hints.people ?? [4, 4, 5, 1]; return { n: atHour(p, h) * pull(x, z, h), d }; }
export const SOMBRE = /cemeter|memorial|holocaust|battery|unknown|victim|plague|hospital|morgue/i;
