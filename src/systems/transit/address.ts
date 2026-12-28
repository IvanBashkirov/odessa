// How a conductor calls the person in front of her: by the look the player has chosen (title screen or notebook).
import type { CharacterSpec } from '@/systems/characters/api';
/** [as said, in the gloss] */
export function address(): [string, string] {
  let s: Partial<CharacterSpec> | null = null; try { s = JSON.parse(localStorage.getItem('odessa.avatar') || 'null'); } catch { /* the default look */ }
  const older = s?.age === 'elder' || s?.archetype === 'uncle' || (s?.shape?.belly ?? 0) >= 0.3;
  return s?.sex === 'f' ? (older ? ['Мадам', 'Madam'] : ['Девушка', 'Miss']) : older ? ['Мужчина', 'Mister'] : ['Молодой человек', 'Young man'];
}
/** a line of the phrase book, turned to this passenger */
export function toYou(text: string, gloss: string): [string, string] { if (!/^Молодой человек/.test(text)) return [text, gloss]; const [a, b] = address(); return [text.replace(/^Молодой человек/, a), gloss.replace(/^Young man/, b)]; }
