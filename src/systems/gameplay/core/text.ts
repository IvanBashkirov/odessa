import type { GameContext } from '@/core/api';
import type { Tx } from '../api';
let ctx: GameContext;
export const bindText = (c: GameContext) => { ctx = c; };
/** pick the interface language */
export const L = (t: Tx | string): string => (typeof t === 'string' ? t : t[ctx.settings.lang] ?? t.en);
export const tx = (en: string, uk: string, ru: string): Tx => ({ en, uk, ru });
export const uah = (n: number) => `${Math.round(n)} ₴`;
/** plural for the current language: n + word */
export function plural(n: number, en: [string, string], uk: [string, string, string], ru: [string, string, string]): string {
  const l = ctx.settings.lang; if (l === 'en') return `${n} ${en[n === 1 ? 0 : 1]}`;
  const f = l === 'uk' ? uk : ru, a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? f[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? f[1] : f[2]}`;
}
/** whom the city is talking to: set from the player's look */
let sex: 'm' | 'f' = 'm';
export const setSex = (s: 'm' | 'f') => { sex = s; };
/** «ты приехал{|а}»: the half before the bar for a man, after it for a woman */
export const toMe = (s: string) => s.replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m: string, f: string) => (sex === 'f' ? f : m));
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
