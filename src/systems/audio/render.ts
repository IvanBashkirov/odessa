import { PIECES } from './music/pieces';
import { renderSection } from './music/score';
import { renderTalk } from './music/talk';
import { renderRecipe } from './recipes/index';

export type Job = { t: 'sound'; name: string; v: number } | { t: 'music'; piece: string; n: number; seed: number };
export type Done = { sr: number; ch: Float32Array[]; sec?: number } | null;
const MUSIC_SR = 32000;
export function run(j: Job): Done {
  if (j.t === 'sound') return renderRecipe(j.name, j.v);
  if (j.piece === 'talk') { const r = renderTalk(j.n, j.seed, MUSIC_SR); return { sr: MUSIC_SR, ...r }; }
  const p = PIECES[j.piece]; if (!p) throw new Error('unknown piece ' + j.piece);
  const r = renderSection(p, j.n, j.seed, MUSIC_SR); return r && { sr: MUSIC_SR, ch: r.ch, sec: r.sec };
}
