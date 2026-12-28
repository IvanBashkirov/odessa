// Where the street musicians play. Published as `audio.spots` so the people layer can stand somebody there with an instrument.
import type { GameContext } from '@/core/api';
import { geoToWorld } from '@/shared/coords';
import type { EmitterImpl, Emitters } from './emitters';

export interface Spot { id: string; piece: 'accordion' | 'klezmer' | 'violin' | 'guitar'; x: number; z: number; from: number; to: number; gain: number; note: string }
const at = (lat: number, lon: number) => geoToWorld(lat, lon);
export const SPOTS: Spot[] = [
  { id: 'klezmer-deribasivska', piece: 'klezmer', ...at(46.48385, 30.7356), from: 12, to: 22, gain: 1, note: 'clarinet and accordion, Deribasivska at the City Garden' },
  { id: 'violin-opera', piece: 'violin', ...at(46.48505, 30.7409), from: 16.5, to: 23, gain: 1, note: 'solo violin beside the Opera' },
  { id: 'accordion-moldavanka', piece: 'accordion', ...at(46.476, 30.717), from: 10, to: 21, gain: 0.9, note: 'accordion in a Moldavanka courtyard' },
  { id: 'accordion-boulevard', piece: 'accordion', ...at(46.4873, 30.7424), from: 10, to: 20, gain: 0.85, note: 'accordion on Prymorskyi Boulevard, under the planes' },
  { id: 'guitar-lanzheron', piece: 'guitar', ...at(46.476, 30.7646), from: 20, to: 2, gain: 1, note: 'guitar and whistling on Lanzheron beach at night' },
];
export const isOpen = (s: Spot, h: number) => (s.from < s.to ? h >= s.from && h < s.to : h >= s.from || h < s.to);
export function emitMusician(ctx: GameContext, em: Emitters): EmitterImpl[] {
  return SPOTS.map((s) => { const q = { x: s.x, y: 0, z: s.z }; let t = 0, y = 0; return em.add('musician', () => { if (t-- <= 0) { t = 40; const g = ctx.collision.groundAt(s.x, s.z); y = Number.isFinite(g) ? g : 0; } q.y = y + 1.2 + (isOpen(s, ctx.time.hours) ? 0 : 5000); return q; }, { piece: s.piece, gain: s.gain }); });
}
