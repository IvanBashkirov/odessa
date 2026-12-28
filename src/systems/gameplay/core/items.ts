import type { ItemDef } from '../api';
import { tx } from './text';
/** Things that fit in a pocket or a string bag. Goods bought at Pryvoz get ids 'f:<name>' on the fly. */
export const ITEMS: Record<string, ItemDef> = {
  bychok: { name: tx('Goby', 'Бичок', 'Бычок'), note: tx('Fry it, sell it, or give it to a cat', 'Посмажити, продати або віддати коту', 'Пожарить, продать или отдать коту'), glyph: '🐟' },
  stavrida: { name: tx('Horse mackerel', 'Ставрида', 'Ставрида'), note: tx('Comes at sunset', 'Йде на заході сонця', 'Идёт на закате'), glyph: '🐟' },
  glos: { name: tx('Flounder', 'Глоса', 'Глось'), note: tx('Flat, and offended by it', 'Пласка і з цього ображена', 'Плоская и на это обижена'), glyph: '🐟' },
  bait: { name: tx('Shrimp for bait', 'Креветка на наживку', 'Креветка на наживку'), glyph: '🦐' },
  corn: { name: tx('Boiled corn', 'Кукурудза', 'Пшёнка'), note: tx('With salt, along the grain', 'Із сіллю', 'С солью, по рядочкам'), use: 'eat', glyph: '🌽' },
  rachki: { name: tx('Tiny shrimps in a paper cone', 'Рачки в кульку', 'Рачки в кулёчке'), use: 'eat', glyph: '🦐' },
  icecream: { name: tx('Ice cream in a wafer cup', 'Морозиво в стаканчику', 'Мороженое в стаканчике'), use: 'eat', glyph: '🍦' },
  semki: { name: tx('Sunflower seeds', 'Насіння', 'Семечки'), use: 'eat', glyph: '🌻' },
  ticket: { name: tx('Tram ticket', 'Трамвайний квиток', 'Трамвайный билет'), note: tx('Keep it to the end of the trip, and of life', 'Зберігати до кінця поїздки й життя', 'Сохранять до конца поездки и жизни'), glyph: '🎫' },
  cap: { name: tx('Flat cap', 'Кепка', 'Кепка'), note: tx('A present from the lads', 'Подарунок від пацанів', 'Подарок от пацанов'), glyph: '🧢' },
  watermelon: { name: tx('Watermelon, 9 kg', 'Кавун, 9 кг', 'Арбуз, 9 кг'), glyph: '🍉' },
  glasses: { name: tx('Grandpa’s glasses', 'Дідусеві окуляри', 'Дедушкины очки'), glyph: '👓' },
};
