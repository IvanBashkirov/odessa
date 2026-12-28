// Bakes one clip for one rig into rows of half-float bone matrices.
import { CLIP_INFO, samplePose } from './clips';
import { POSE_LEN, Skinner } from './pose';
import { NB, rigFor } from './rig';

export interface BakeReq { rig: string; clip: string }
const COLS = 8, F = new Float32Array(1), I = new Uint32Array(F.buffer), skinners = new Map<string, Skinner>();
function half(v: number): number {
  F[0] = v; const x = I[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = x & 0x7fffff;
  if (e >= 31) return s | 0x7bff; if (e <= 0) { if (e < -10) return s; const f = m | 0x800000, k = 14 - e; return s | ((f + (1 << (k - 1))) >> k); }
  return (s | (e << 10) | (m >> 13)) + ((m >> 12) & 1);
}
export function bakeClip({ rig: id, clip }: BakeReq): { n: number; data: Uint16Array } {
  const i = id.indexOf('_'), rig = rigFor(id.slice(0, i) as 'm' | 'f', id.slice(i + 1)); let sk = skinners.get(id); if (!sk) skinners.set(id, (sk = new Skinner(rig)));
  const c = CLIP_INFO[clip.split('~')[0]], loco = c.tags.includes('locomotion'), n = Math.max(loco ? 26 : 10, Math.ceil(c.duration * (c.tags.includes('gesture') ? 13 : 9)));
  const L = NB * 12, data = new Uint16Array(L * COLS * Math.ceil(n / COLS)), pose = new Float32Array(POSE_LEN), m = new Float32Array(L);
  for (let k = 0; k < n; k++) { samplePose(rig, clip, c.loop ? k / n : k / (n - 1), pose); sk.matrices(pose, m); for (let j = 0; j < L; j++) data[k * L + j] = half(m[j]); }
  return { n, data };
}
if (typeof self !== 'undefined' && typeof document === 'undefined' && 'postMessage' in self) self.onmessage = (e: MessageEvent) => {
  const { id, payload } = e.data as { id: number; payload: BakeReq };
  try { const r = bakeClip(payload); (self as any).postMessage({ id, result: r }, [r.data.buffer]); } catch (err) { (self as any).postMessage({ id, error: String((err as Error)?.stack ?? err) }); }
};
