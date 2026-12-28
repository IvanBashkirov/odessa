// Looks: shared geometry (body + clothes) keyed by what is worn and how the person is built. Colours live in the palette.
import { hash3, hashStr, mulberry32 } from '@/shared/rng';
import { WorkerPool } from '@/core/workers';
import type { CharacterSpec } from './api';
import { PATTERNS, type Palette } from './material';
import { rigFor, type Rig } from './rig';
import type { LookReq, LookRes } from './look.worker';
import { DEFAULT_COLOR, roughOf } from './wardrobe';

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'assets/models/characters/';
const q = (v: number, n = 5) => Math.round(Math.min(1, Math.max(0, v)) * n) / n;
/** rig class: broad bodies carry their arms and feet wider */
export const rigClass = (s: CharacterSpec): string => ((s.age === 'adult' || s.age === 'elder') && s.shape.fat + s.shape.belly * 0.35 > 0.55 ? s.age + 'H' : s.age);
export const rigOf = (s: CharacterSpec): Rig => rigFor(s.sex, rigClass(s));
export const scaleOf = (s: CharacterSpec) => s.height / rigOf(s).height;

export function requestOf(s: CharacterSpec): { key: string; req: LookReq } {
  const parts = [...s.wear, ...s.props].map((w) => w.part).slice(0, 16), sh = s.shape, shape: LookReq['shape'] = [q(sh.fat), q(sh.belly), q(sh.muscle), q(sh.bust), q(sh.hips)], age = rigClass(s);
  const base = [s.sex, age, parts.join(','), shape.join(',')].join('|'), r = mulberry32(hashStr(base)), n = () => (r() + r() - 1) * 1.25; // everyone in one look shares a face; looks differ
  const face = Array.from({ length: 8 }, n); if (s.sex === 'm') { face[2] += 0.25; face[5] += 0.3; } if (s.age === 'child') for (let i = 0; i < 8; i++) face[i] *= 0.35; if (s.age === 'child') { face[0] -= 0.7; face[7] -= 0.6; } if (s.age === 'elder') { face[0] += 0.5; face[4] += 0.2; }
  return { key: base, req: { sex: s.sex, age, parts, shape, face, lods: false } };
}
export interface Look { key: string; heroP?: Promise<LookRes>; lodP?: Promise<LookRes> }

export class Looks {
  private cache = new Map<string, Look>();
  private pool = new WorkerPool<{ base: string; req: LookReq }, LookRes>(() => new Worker(new URL('./look.worker.ts', import.meta.url), { type: 'module' }), 3);
  get size() { return this.cache.size; }
  get(s: CharacterSpec, lods: boolean): Promise<LookRes> {
    const { key, req } = requestOf(s); let l = this.cache.get(key); if (!l) this.cache.set(key, (l = { key }));
    if (lods) return (l.lodP ??= this.pool.run({ base: BASE, req: { ...req, lods: true } }));
    return l.lodP ?? (l.heroP ??= this.pool.run({ base: BASE, req }));
  }
}

const shade = (h: number, k: number) => { const f = (s: number) => Math.min(255, Math.round(((h >> s) & 255) * k)); return (f(16) << 16) | (f(8) << 8) | f(0); };
const mixHex = (a: number, b: number, t: number) => { const f = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t); return (f(16) << 16) | (f(8) << 8) | f(0); };
export function paint(pal: Palette, row: number, s: CharacterSpec) {
  const p = (e: number, a: number, r: number) => pal.set(row, e, a, a, 0, r);
  // faces stay those of a sculpted figure: eyes are plain dark almonds set back in the lids, brows and lips deeper tones of the skin
  p(0, s.skin, 0.62); p(1, s.hair, 0.55); p(2, mixHex(0x4a372e, shade(s.skin, 0.45), 0.4), 0.42); p(11, 0xb8a888, 0.32); p(13, mixHex(shade(s.skin, 0.62), s.hair, 0.62), 0.75);
  p(14, mixHex(shade(s.skin, 0.90), 0xa8504a, s.sex === 'f' && s.age !== 'child' ? 0.30 : 0.14), 0.55); p(15, 0xffffff, 0.55);
  [...s.wear, ...s.props].slice(0, 16).forEach((w, i) => {
    const hair = w.part.startsWith('hair_'), d = DEFAULT_COLOR[w.part] ?? [0xcfc6b4, 0x8a8478], a = hair ? s.hair : w.color ?? d[0], b = w.color2 ?? (w.color === undefined ? d[1] : shade(a, 0.72));
    pal.set(row, 16 + i, a, b, PATTERNS.indexOf(w.pattern ?? 'plain'), hair ? 0.55 : roughOf(w.part));
  });
}
export const seedOf = (s: CharacterSpec) => hash3(hashStr(s.archetype), s.skin, s.height * 1000) / 4294967296;
