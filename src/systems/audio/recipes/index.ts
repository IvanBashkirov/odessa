import { D, loudest, peakOf, rms, db } from '../dsp/core';
import { hash3, hashStr } from '@/shared/rng';
import { bells } from './bells';
import { city } from './city';
import { events } from './events';
import { memory } from './memory';
import { places } from './places';
import { nature } from './nature';
import { sea } from './sea';
import type { Recipe, Recipes, Wave } from './types';

export const RECIPES: Recipes = { ...sea, ...nature, ...city, ...bells, ...memory, ...places, ...events };
/** other names the same sounds answer to */
export const ALIASES: Record<string, string> = { announcement: 'platform_call', foghorn: 'fog_horn', port_horn: 'ship_horn', horn_ship: 'ship_horn', bark: 'dog', meow: 'cat', gull: 'gull_cry', pigeon_wings: 'wings', pigeon_coo: 'pigeon', coo: 'pigeon', duma_chime: 'city_chime', cathedral_bell: 'bell_hour', funicular: 'funicular_hum', crunch: 'impact', horn: 'horn_modern', camera: 'shutter', whistle: 'whistle_call', semechki: 'seeds', firecracker: 'firework', hooves: 'hoof', money: 'coins' };
export const soundName = (k: string) => (RECIPES[k] ? k : ALIASES[k] ?? k);
export const DEFAULT_SR = 32000;

/** Render one variant, DC-free and balanced to the recipe's level. `sr` overrides are for tests only. */
export function renderRecipe(name: string, variant = 0): { sr: number; ch: Float32Array[] } {
  const r: Recipe | undefined = RECIPES[name]; if (!r) throw new Error(`unknown sound "${name}"`);
  const sr = r.sr ?? DEFAULT_SR, d = new D(sr, hash3(hashStr(name), variant)), w: Wave = r.make(d, variant);
  const ch = Array.isArray(w) ? w : [w];
  for (const c of ch) { let m = 0; for (let i = 0; i < c.length; i++) { if (!Number.isFinite(c[i])) c[i] = 0; m += c[i]; } m /= c.length; if (r.loop) for (let i = 0; i < c.length; i++) c[i] -= m; else d.filt(c, 'hp', 25); }
  const now = r.loop ? Math.max(...ch.map((c) => rms(c))) : Math.max(...ch.map((c) => loudest(c, sr)));
  let g = db(r.level) / (now || 1); const pk = Math.max(...ch.map(peakOf)) * g;
  if (pk > 0.9) { const k = pk > 1.8 ? 1.8 / pk : 1; g *= k; for (const c of ch) for (let i = 0; i < c.length; i++) { const x = c[i] * g, a = Math.abs(x); c[i] = a < 0.6 ? x : Math.sign(x) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); } }
  else for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= g;
  return { sr, ch };
}
