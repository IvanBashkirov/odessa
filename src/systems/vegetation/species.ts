// Species catalogue. Shared by the browser runtime, the generator worker AND the node pipeline — keep dependency-free.
// Ids are baked into public/data/vegetation tiles: append only, never renumber (or re-run the pipeline).

export const SP = {
  plane: 0, acacia: 1, chestnut: 2, linden: 3, sophora: 4, maple: 5, poplar: 6, silverPoplar: 7,
  willow: 8, birch: 9, pine: 10, umbrellaPine: 11, thuja: 12, spruce: 13, apricot: 14, cherry: 15,
  walnut: 16, mulberry: 17, tamarisk: 18, oak: 19,
  lilac: 20, privet: 21, hedge: 22, scrub: 23, undergrowth: 24, reed: 25, rose: 26, ivy: 27, pergola: 28,
  canna: 29, petunia: 30, marigold: 31, salvia: 32, oleaster: 33,
  yardAcacia: 34, yardMulberry: 35, yardWalnut: 36, yardApricot: 37,
} as const;
export type SpeciesName = keyof typeof SP;

export interface SpeciesInfo {
  id: number; name: SpeciesName; uk: string; ru: string; en: string;
  /** nominal height / crown radius / trunk radius in metres at instance scale 1 */
  h: number; r: number; trunk: number;
  variants: number;
  /** tree = streams at every distance; shrub = to ~1.5 km; small = only near the camera */
  cls: 'tree' | 'shrub' | 'small';
}
const S = (name: SpeciesName, uk: string, ru: string, en: string, h: number, r: number, trunk: number, variants: number, cls: SpeciesInfo['cls']): SpeciesInfo =>
  ({ id: SP[name], name, uk, ru, en, h, r, trunk, variants, cls });

export const SPECIES: SpeciesInfo[] = [
  S('plane', 'Платан', 'Платан', 'London plane', 19, 7.6, 0.36, 4, 'tree'),
  S('acacia', 'Акація біла', 'Белая акация', 'White acacia (robinia)', 14, 4.9, 0.27, 4, 'tree'),
  S('chestnut', 'Гіркокаштан', 'Каштан', 'Horse chestnut', 14, 5.4, 0.33, 3, 'tree'),
  S('linden', 'Липа', 'Липа', 'Linden', 14, 4.5, 0.28, 3, 'tree'),
  S('sophora', 'Софора японська', 'Софора японская', 'Japanese sophora', 12, 5.6, 0.28, 3, 'tree'),
  S('maple', 'Клен гостролистий', 'Клён остролистный', 'Norway maple', 13, 4.9, 0.27, 3, 'tree'),
  S('poplar', 'Тополя пірамідальна', 'Пирамидальный тополь', 'Lombardy poplar', 23, 2.0, 0.36, 3, 'tree'),
  S('silverPoplar', 'Тополя біла', 'Серебристый тополь', 'Silver poplar', 19, 6.4, 0.42, 3, 'tree'),
  S('willow', 'Верба плакуча', 'Плакучая ива', 'Weeping willow', 11, 5.6, 0.36, 3, 'tree'),
  S('birch', 'Береза', 'Берёза', 'Silver birch', 14, 3.3, 0.16, 3, 'tree'),
  S('pine', 'Сосна кримська', 'Крымская сосна', 'Crimean pine', 13, 3.7, 0.25, 3, 'tree'),
  S('umbrellaPine', 'Сосна (парасолька)', 'Сосна-зонтик', 'Umbrella-shaped pine', 11, 5.0, 0.28, 3, 'tree'),
  S('thuja', 'Туя', 'Туя', 'Thuja / cypress', 6.5, 0.95, 0.1, 3, 'tree'),
  S('spruce', 'Ялина блакитна', 'Голубая ель', 'Blue spruce', 11, 2.7, 0.18, 2, 'tree'),
  S('apricot', 'Абрикос', 'Абрикос', 'Apricot', 5.6, 3.0, 0.14, 3, 'tree'),
  S('cherry', 'Вишня', 'Вишня', 'Cherry', 4.8, 2.3, 0.1, 3, 'tree'),
  S('walnut', 'Горіх', 'Орех', 'Walnut', 10.5, 5.6, 0.27, 3, 'tree'),
  S('mulberry', 'Шовковиця', 'Шелковица', 'Mulberry', 9, 4.8, 0.3, 3, 'tree'),
  S('tamarisk', 'Тамарикс', 'Тамариск', 'Tamarisk', 3.4, 2.1, 0.07, 3, 'shrub'),
  S('oak', 'Дуб', 'Дуб', 'Oak / mixed woodland', 14, 5.4, 0.32, 3, 'tree'),
  S('lilac', 'Бузок', 'Сирень', 'Lilac', 2.9, 1.5, 0.04, 2, 'shrub'),
  S('privet', 'Бирючина', 'Бирючина', 'Clipped privet', 1.1, 0.65, 0.03, 2, 'shrub'),
  S('hedge', 'Живопліт', 'Живая изгородь', 'Hedge (1.5 m module)', 1.05, 0.9, 0.03, 2, 'shrub'),
  S('scrub', 'Чагарник', 'Кустарник', 'Steppe scrub', 1.7, 1.4, 0.03, 3, 'shrub'),
  S('undergrowth', 'Підлісок', 'Подлесок', 'Undergrowth', 1.2, 1.2, 0.02, 2, 'shrub'),
  S('reed', 'Очерет', 'Камыш', 'Reeds', 2.7, 1.3, 0.02, 2, 'shrub'),
  S('rose', 'Троянда', 'Роза', 'Rose bush', 0.85, 0.42, 0.02, 3, 'small'),
  S('ivy', 'Дикий виноград', 'Дикий виноград', 'Virginia creeper wall (3 m)', 5.2, 1.9, 0.04, 2, 'shrub'),
  S('pergola', 'Виноградник', 'Виноградная беседка', 'Grapevine pergola', 2.7, 2.6, 0.04, 2, 'shrub'),
  S('canna', 'Канна', 'Канна', 'Canna', 1.3, 0.35, 0.02, 2, 'small'),
  S('petunia', 'Петунія', 'Петуния', 'Petunia patch', 0.32, 0.42, 0.01, 3, 'small'),
  S('marigold', 'Чорнобривці', 'Бархатцы', 'Marigold patch', 0.32, 0.42, 0.01, 2, 'small'),
  S('salvia', 'Сальвія', 'Сальвия', 'Salvia patch', 0.42, 0.42, 0.01, 2, 'small'),
  S('oleaster', 'Маслинка', 'Дикая маслина (лох)', 'Oleaster', 5.2, 3.0, 0.15, 3, 'tree'),
  // trees of enclosed yards: pruned high over the table and the washing lines, crown from about 3.4 m up. Never scale below 1.
  S('yardAcacia', 'Акація у дворі', 'Акация во дворе', 'Yard acacia', 9.5, 2.5, 0.17, 2, 'tree'),
  S('yardMulberry', 'Шовковиця у дворі', 'Шелковица во дворе', 'Yard mulberry', 7.6, 2.6, 0.18, 2, 'tree'),
  S('yardWalnut', 'Горіх у дворі', 'Орех во дворе', 'Yard walnut', 8.6, 2.8, 0.18, 2, 'tree'),
  S('yardApricot', 'Абрикос у дворі', 'Абрикос во дворе', 'Yard apricot', 6.9, 2.2, 0.12, 2, 'tree'),
];

/** Lowest leaf above the ground (m) at instance scale 1. Street trees are pruned high; the generator keeps every leaf above this. */
export const CROWN_BASE: Partial<Record<SpeciesName, number>> = {
  plane: 5.3, acacia: 4.7, chestnut: 4.6, linden: 4.5, sophora: 4.5, maple: 4.4, silverPoplar: 4.6, oak: 4.0, walnut: 3.4, mulberry: 3.2, birch: 2.7,
  yardAcacia: 3.45, yardMulberry: 3.3, yardWalnut: 3.4, yardApricot: 3.25,
};
/** crown base for species the generator does not clamp (approximate, for neighbours that ask) */
const OPEN_BASE: Partial<Record<SpeciesName, number>> = { poplar: 1.3, willow: 1.2, pine: 4.0, umbrellaPine: 6.4, thuja: 0.1, spruce: 0.3, apricot: 1.1, cherry: 1.0, oleaster: 0.7 };
export const crownBaseOf = (id: number): number => CROWN_BASE[SPECIES[id].name] ?? OPEN_BASE[SPECIES[id].name] ?? 0;

/** the yard form of a street or garden tree (null: leave it as it is) */
export function yardForm(sp: number): number | null {
  const s = SPECIES[sp]; if (!s || s.cls !== 'tree' || sp >= SP.yardAcacia) return null;
  if (sp === SP.apricot || sp === SP.cherry || sp === SP.oleaster) return SP.yardApricot;
  if (sp === SP.acacia || sp === SP.sophora || sp === SP.birch || sp === SP.poplar || sp === SP.silverPoplar) return SP.yardAcacia;
  if (sp === SP.walnut || sp === SP.oak || sp === SP.chestnut || sp === SP.plane) return SP.yardWalnut;
  return sp === SP.thuja ? null : SP.yardMulberry;
}
/** Fit a yard tree between walls: free = metres from the stem to the nearest wall, gallery included. null = no room. */
export function fitYard(free: number, r: number): 0 | 8 | null { return free >= r + 0.25 ? 0 : free >= r * SLIM + 0.15 ? 8 : null; }
/** crown width of an instance with FLAG.slim */
export const SLIM = 0.68;
/** authored story spots kept free of plants [x, z, radius]: the platform where the game opens; grandma's yard and the way in from its arch */
export const STORY: [number, number, number][] = [[-27.7, 2369.6, 12], [-1631, 2471, 5], [-1641.6, 2456.6, 3], [-1636.3, 2463.8, 3]];

/** instance flag bits */
export const FLAG = {
  /** trunk base painted white */
  whitewash: 1,
  /** bare-soil square pit with kerb stones */
  pit: 2,
  /** cast-iron grate around the trunk */
  grate: 4,
  /** narrow crown, for a tree between walls */
  slim: 8,
} as const;

// ── tile format (see docs/contracts/vegetation.md)
export const TILE = 512;
export const FAR_TILE = 2048;
export const REC = 10; // bytes per instance
/** local coordinate quantum: 512 m / 65536 (near tiles), 2048 m / 65536 (far tiles) */
export const SCALE_MIN = 0.35, SCALE_MAX = 1.65;
