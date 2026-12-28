import type { Rng } from '@/shared/rng';
import { weighted } from '@/shared/rng';
const L = 'АВЕІКМНОРСТХ';
export function odessaPlate(rng: Rng): string {
  const d = () => Math.floor(rng() * 10), l = () => L[Math.floor(rng() * L.length)];
  // Odessa oblast codes, plus a few guests
  const reg = rng() < 0.9 ? (rng() < 0.82 ? 'ВН' : 'НН') : ['АА', 'ВЕ', 'ВТ', 'КА', 'АВ', 'ВХ', 'АЕ', 'ВС'][Math.floor(rng() * 8)];
  return `${reg} ${d()}${d()}${d()}${d()} ${l()}${l()}`;
}
export function sovietPlate(rng: Rng): string { const d = () => Math.floor(rng() * 10); return `${'АВЕКМНОРСТ'[Math.floor(rng() * 10)]} ${d()}${d()}${d()}${d()} ОД`; }
export function pickColor(c: [string, number][] | undefined, rng: Rng): string { return c && c.length ? weighted(rng, c) : '#c9c9c4'; }
