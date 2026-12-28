// Species registry shared by the runtime baker and the offline sculptor: skeleton size, clips, pose solver.
import { CAT, DOG, solveQuad } from './quad';
import { CAT_CLIPS, DOG_CLIPS, type ClipDef } from './quadclips';
import type { M, V3 } from './math';
import { BIRDS, flyClips, groundClips } from './bird';
import { CHAIN } from './small';
export interface SpeciesDef { name: string; clips: ClipDef[]; solve(clip: string, t: number): { m: M[]; pivot: V3 } }
const quad = (name: string, spec: typeof CAT, clips: typeof CAT_CLIPS): SpeciesDef => { const by = new Map(clips.map((c) => [c.name, c])); return { name, clips, solve: (c, t) => solveQuad(spec, by.get(c)!.fn(t)) }; };
export const SPECIES: Record<string, SpeciesDef> = { cat: quad('cat', CAT, CAT_CLIPS), dog: quad('dog', DOG, DOG_CLIPS) };
for (const s of Object.values(BIRDS)) {
  const reg = (name: string, clips: ReturnType<typeof flyClips>) => { const by = new Map(clips.map((c) => [c.name, c])); SPECIES[name] = { name, clips, solve: (c, t) => by.get(c)!.m(t) }; };
  if (s.ground) reg(s.name, groundClips(s)); reg(s.name + '_f', flyClips(s));
}
for (const [name, s] of Object.entries(CHAIN)) { const by = new Map(s.clips.map((q) => [q.name, q])); SPECIES[name] = { name, clips: s.clips, solve: (c, t) => by.get(c)!.m(t) }; }
