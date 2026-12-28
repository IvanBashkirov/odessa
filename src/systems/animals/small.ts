// Swimmers and crawlers: a chain of five bones along the body (dolphin, lizard).
import { mm, mix, rot, sub, tr, wave, type M, type V3 } from './math';
import type { BClip } from './bird';
/** joints z from nose to tail in metres */
export const CHAIN: Record<string, { z: number[]; clips: BClip[] }> = {};
const solve = (z: number[], y: number, a: V3[], p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]) => { const J: V3[] = z.map((q) => [0, y, q]); const W: M[] = [mm(tr([J[0][0] + p[0], J[0][1] + p[1], J[0][2] + p[2]]), rot(...r))]; for (let i = 1; i < z.length; i++) W[i] = mm(mm(W[i - 1], tr(sub(J[i], J[i - 1]))), rot(...a[i])); return { m: W.map((w, i) => mm(w, tr([0, -J[i][1], -J[i][2]]))), pivot: [0, y, z[0]] as V3 }; };
const Z = { dolphin: [0.45, 0.1, -0.3, -0.65, -0.95], lizard: [0.045, 0.02, -0.015, -0.055, -0.1] };
const c = (name: string, dur: number, n: number, m: BClip['m'], loop = true): BClip => ({ name, dur, n, loop, look: 0, m });
CHAIN.dolphin = { z: Z.dolphin, clips: [c('swim', 1.2, 20, (t) => solve(Z.dolphin, 0, [0, 1, 2, 3, 4].map((i) => [6 * i * 0.8 * wave(t, -i * 0.12), 0, 0] as V3), [0, 0.03 * wave(t), 0], [4 * wave(t, 0.1), 0, 0])), c('leap', 1, 16, (t) => solve(Z.dolphin, 0, [0, 1, 2, 3, 4].map((i) => [i * mix(4, 7, t), 0, 0] as V3)))] };
CHAIN.lizard = { z: Z.lizard, clips: [c('stand', 2, 8, (t) => solve(Z.lizard, 0.008, [[0, 0, 0], [0, 6, 0], [0, -10, 0], [0, -16, 0], [0, 18, 0]], [0, 0, 0], [6 + 1.5 * wave(t), 0, 0])), { ...c('walk', 0.28, 14, (t) => solve(Z.lizard, 0.008, [0, 1, 2, 3, 4].map((i) => [0, 17 * wave(t, -i * 0.2), 0] as V3), [0.002 * wave(t), 0, 0], [0, 12 * wave(t, 0.2), 0])), stride: 0.09 }] };
