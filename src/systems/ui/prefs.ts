// UI-only preferences, kept in localStorage.
import type { GameContext, Quality } from '@/core/api';
export interface Prefs {
  mapRotate: boolean;
  sensitivity: number; invertY: boolean; fov: number;
  volumes: Record<'master' | 'music' | 'ambience' | 'sfx' | 'voice', number>;
  /** first-time hints already used */
  learned: string[];
  /** tier picked by hand (the core keeps its own copy), and whether the automatic choice has been mentioned */
  quality: Quality | null; toldQuality: boolean;
  frameMeter: boolean;
  /** gazetteer places already discovered */
  seen: string[];
  recent: { title: string; sub: string; x: number; z: number; h: number; tx?: number; tz?: number }[];
}
export const prefs: Prefs = { mapRotate: false, sensitivity: 1, invertY: false, fov: 60, volumes: { master: 0.8, music: 0.6, ambience: 0.8, sfx: 0.8, voice: 0.9 }, learned: [], quality: null, toldQuality: false, frameMeter: false, seen: [], recent: [] };
export function loadPrefs(ctx: GameContext) {
  try { const s = JSON.parse(localStorage.getItem('odessa.ui') || '{}'); Object.assign(prefs, s, { volumes: { ...prefs.volumes, ...(s.volumes ?? {}) } }); } catch { /* first run */ }
  queueMicrotask(() => { if (localStorage.getItem('odessa.ui')) broadcast(ctx); });
}
export function broadcast(ctx: GameContext) {
  for (const k in prefs.volumes) ctx.bus.emit('ui:volume', { bus: k as keyof Prefs['volumes'], value: prefs.volumes[k as keyof Prefs['volumes']] });
  const inp = ctx.input as any;
  if ('sensitivity' in inp) { inp.sensitivity = prefs.sensitivity; inp.invertY = prefs.invertY; }
  ctx.bus.emit('ui:camera', { sensitivity: prefs.sensitivity, invertY: prefs.invertY, fov: prefs.fov });
}
export function savePrefs() { try { localStorage.setItem('odessa.ui', JSON.stringify(prefs)); } catch { /* private mode */ } }
