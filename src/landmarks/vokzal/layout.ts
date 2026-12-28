// Pure station layout shared with export.ts. Frame V: origin under the dome, u ≈ east, v ≈ south (along the tracks).
import { Frame, type V2 } from '../privoz/builder';
import data from './data.json';
export const V = new Frame(-31, 2260.4, 6.0 * Math.PI / 180);
export const TRACKS = data.tracks as unknown as Record<string, number[]>;
export const PLATFORMS = data.platforms as { ref: number; ring: number[] }[];
export function trackAt(t: number[], v: number): { u: number; a: number } {
  for (let i = 2; i < t.length; i += 2) if (v <= t[i + 1] || i === t.length - 2) { const du = t[i] - t[i - 2], dv = t[i + 1] - t[i - 1]; const k = (v - t[i - 1]) / dv; return { u: t[i - 2] + du * k, a: Math.atan2(du, dv) }; }
  return { u: t[0], a: 0 };
}
/** [min u, max u] of a platform at v */
export function span(ring: number[], v: number): V2 | null {
  const x: number[] = []; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if ((ring[i + 1] > v) !== (ring[j + 1] > v)) x.push((ring[j] - ring[i]) * (v - ring[i + 1]) / (ring[j + 1] - ring[i + 1]) + ring[i]);
  if (x.length < 2) return null; return [Math.min(...x), Math.max(...x)];
}
export const CAR = 24.5;
export interface Train { track: number; from: number; cars: ('coach' | 'emu' | 'emuHead')[]; name: string }
export const TRAINS: Train[] = [
  { track: 2, from: 40, cars: Array(11).fill('coach'), name: '№ 148 Одеса — Київ' }, { track: 4, from: 42, cars: Array(9).fill('coach'), name: '№ 26 Одеса — Львів' }, { track: 7, from: 40, cars: Array(7).fill('coach'), name: '№ 8 Одеса — Чернівці' },
  { track: 5, from: 39, cars: ['emuHead', ...Array(6).fill('emu'), 'emuHead'], name: 'Одеса — Білгород-Дністровський' }, { track: 9, from: 160, cars: ['emuHead', ...Array(4).fill('emu'), 'emuHead'], name: 'Одеса — Роздільна' },
];
export const LADIES: V2[] = [[-20, -27], [-23.5, -26.2], [-17.2, -28.4], [20.5, -26.5]];
export const ROOM_SIGNS = ['Здам кімнату\nбіля моря', 'Квартира подобово\nАркадія', 'ЖИТЛО\nЛанжерон 5 хв', 'Сдам комнату\nу моря'];

// ── Pryvokzalna square in front of the steps. Kept clear: the mapped footways v = -30.1 and v = -51.1 (±1.1), u = 39.7 and u = -49.2, the axis |u| < 4.
/** paved rectangles [u0, v0, u1, v1]; the kerb runs along v = KERB, beyond it lies the mapped parking area with the taxi rank */
export const KERB = -53.2;
export const PAVED: [number, number, number, number][] = [[-52, KERB, 44.8, -13.9], [44.8, -46.4, 52, -13.2], [-64, -37, -52, -11], [52, -34, 66, -9.2], [-46, -55.3, -33.6, KERB]];
/** height of the paving over the terrain: the roads system draws the square itself (plaza) 0.19 m up and the slabs lie on it; the parking area beyond the kerb is carriageway, 0.05 m up */
export const LOT = 0.05, DECK = 0.25;
/** rise of the three steps from the square to the hall */
export const RISE = 0.42;
/** terrace in front of the portal and the foot of its broad steps (OSM way 1230499508) */
export const TERRACE = { hu: 13, v0: -26, foot: -28.9 };
/** ramp from the square to the terrace, 1:12, against its east side */
export const RAMP = { u0: 13.2, u1: 18.4, v0: -20.7, v1: -19 };
export interface Booth { id: string; u: number; uk: string; ru: string; title: string; col: number; menu: string[]; items: { name: string; price: number; unit: string }[] }
const I = (name: string, price: number, unit = 'шт') => ({ name, price, unit });
export const BOOTH_V = -47.9;
export const BOOTHS: Booth[] = [
  { id: 'vz-press', u: -32.2, uk: 'преса', ru: 'пресса', title: 'ПРЕСА', col: 0x2f5f8f, menu: [], items: [I('Газета', 12), I('Кросворди', 15), I('Мапа Одеси', 60), I('Листівка', 10)] },
  { id: 'vz-flowers', u: -27.6, uk: 'квіти', ru: 'цветы', title: 'КВІТИ', col: 0x4f8f62, menu: ['Троянда 45', 'Ромашки 60'], items: [I('Троянда', 45), I('Ромашки', 60, 'букет'), I('Айстри', 50, 'букет')] },
  { id: 'vz-coffee', u: -23, uk: 'кава', ru: 'кофе', title: 'КАВА', col: 0x6f4632, menu: ['Еспресо 25', 'Лате 40', 'По-східному 30', 'Чай 15'], items: [I('Еспресо', 25), I('Кава по-східному', 30), I('Лате', 40), I('Чай', 15)] },
  { id: 'vz-pies', u: 17.5, uk: 'пиріжки', ru: 'пирожки', title: 'ПИРІЖКИ', col: 0xd08a3a, menu: ['З капустою 18', 'З вишнею 22', 'Чебурек 45'], items: [I('З капустою', 18), I('З картоплею', 18), I('З вишнею', 22), I('Чебурек', 45)] },
  { id: 'vz-sim', u: 22, uk: 'SIM-карти', ru: 'SIM-карты', title: 'SIM-КАРТИ', col: 0xd9b23a, menu: ['Стартовий 75', 'Зарядка 120'], items: [I('Стартовий пакет', 75), I('Зарядка', 120), I('Навушники', 150)] },
  { id: 'vz-exchange', u: 26.5, uk: 'обмін валют', ru: 'обмен валют', title: 'ОБМІН ВАЛЮТ', col: 0x3f6f5a, menu: [], items: [] },
];
export const RATES = ['USD 26.80 27.05', 'EUR 31.60 32.00', 'PLN 6.85 7.10'];
/** women on stools facing the station: flowers in buckets, rooms by the sea */
export const FLOWER_SELLERS: V2[] = [[-11.6, -38.5], [-8.9, -38.8], [-6.3, -38.4]];
export const LADIES_FRONT: V2[] = [[6.9, -38.5], [9.6, -38.7]];
export const FRONT_SIGNS = ['Сдаю квартиру\nу моря', 'Житло біля моря\nнедорого'];
export const PLANTERS: V2[] = [[-13.5, -41.2], [13.5, -41.2]];
/** benches [u, v, facing]: 0 = towards the station */
export const BENCHES: [number, number, number][] = [[-13.5, -39.4, 0], [-13.5, -43, Math.PI], [13.5, -39.4, 0], [13.5, -43, Math.PI], [-30, -27, Math.PI], [-36, -27, Math.PI], [30, -27, Math.PI], [36, -27, Math.PI]];
export const FLAGS: V2[] = [5.6, 7.6, 9.6, 11.6, 13.6].map((u) => [u, -49.2]);
export const TOTEM: V2 = [-8.6, -34], MAP: V2 = [8.6, -34], POSTCLOCK: V2 = [-7.4, -46.2];
/** bays of the taxi rank (the cars stand in `taxiRank.cars` of vokzal.json) */
export const RANK = { u: -26, v: -60.5, step: 7, n: 6 };

// ── departures: a day's timetable. Trains standing at a platform leave first from it (2 Київ, 4 Львів, 5 Білгород, 7 Чернівці, 9 Роздільна at the hour the game opens).
export const TIMETABLE: [string, string, string, number][] = [
  ['6221', 'БІЛГОРОД-ДНІСТРОВСЬКИЙ', '05:48', 5], ['764', 'КИЇВ-ПАСАЖИРСЬКИЙ', '06:05', 2], ['6501', 'ПОДІЛЬСЬК', '06:32', 9], ['146', 'ІЗМАЇЛ', '07:20', 3], ['6231', 'ВАПНЯРКА', '08:05', 9], ['36', 'ЛЬВІВ', '08:30', 4], ['6223', 'БІЛГОРОД-ДНІСТРОВСЬКИЙ', '09:25', 5], ['7', 'ХАРКІВ-ПАСАЖИРСЬКИЙ', '10:15', 6], ['6111', 'РОЗДІЛЬНА', '10:40', 9], ['54', 'ДНІПРО-ГОЛОВНИЙ', '11:34', 3], ['6503', 'ПОДІЛЬСЬК', '12:20', 9],
  ['6113', 'РОЗДІЛЬНА', '13:48', 9], ['6225', 'БІЛГОРОД-ДНІСТРОВСЬКИЙ', '14:10', 5], ['148', 'КИЇВ-ПАСАЖИРСЬКИЙ', '15:05', 2], ['6233', 'ВАПНЯРКА', '15:24', 9], ['108', 'УЖГОРОД', '16:40', 3], ['6505', 'ПОДІЛЬСЬК', '17:05', 9], ['21', 'ХАРКІВ-ПАСАЖИРСЬКИЙ', '17:48', 6], ['6251', 'БІЛГОРОД-ДНІСТРОВСЬКИЙ', '18:52', 5], ['6115', 'РОЗДІЛЬНА', '19:10', 9], ['8', 'ЧЕРНІВЦІ', '19:46', 7], ['26', 'ЛЬВІВ', '20:05', 4], ['6235', 'ВАПНЯРКА', '20:36', 9], ['106', 'КИЇВ-ПАСАЖИРСЬКИЙ', '21:20', 2], ['56', 'ДНІПРО-ГОЛОВНИЙ', '22:10', 6], ['150', 'ІЗМАЇЛ', '23:35', 3],
];
const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
/** index of the next departure after `h` (hours) */
export function nextDeparture(h: number): number { const m = h * 60; const i = TIMETABLE.findIndex((r) => mins(r[2]) > m); return i < 0 ? 0 : i; }
export const departures = (from: number, n: number) => Array.from({ length: n }, (_, i) => TIMETABLE[(from + i) % TIMETABLE.length]);
