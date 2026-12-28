// ?traffictest=1 : minutes of city traffic simulated at full speed inside the page, then the verdict in the console (and window.__soak).
import type { GameContext } from '@/core/api';
import type { TrafficCore } from './core';
import { Soak } from './soak';
/** who faces whom when a car stands for a tram in the middle of a crossing */
const FACE = new Map<number, string>();
function faces(S: TrafficCore['sim'], T: any) { for (const v of S.veh) if (v.still > 30 && !FACE.has(v.id) && v.cause.startsWith('tram') && FACE.size < 12) FACE.set(v.id, `${v.type}#${v.id} ${v.seg.conn ? 'J' + v.seg.from!.edge + '-' + v.seg.to!.edge : 'L' + v.seg.edge} s${v.s.toFixed(1)}/${v.seg.len.toFixed(1)} @${v.x.toFixed(1)},${v.z.toFixed(1)} h${(v.h * 57.3) | 0} ${v.cause} ob ${v.why} | ` + (T?.near?.(v.x, v.z, 45) ?? []).filter((t: any) => t.mode === 'tram').map((t: any) => `${t.ref}#${t.id} v${t.speed.toFixed(1)} ${t.at ? 'at stop' : t.why} gap${t.gap > 1e8 ? '-' : t.gap.toFixed(1)} still${t.still | 0} len${t.total | 0} @${t.x.toFixed(1)},${t.z.toFixed(1)}`).join(' / ')); }
export async function runSoak(ctx: GameContext, core: TrafficCore) {
  const min = Number(ctx.debug.params.get('minutes') ?? 5); await new Promise((r) => setTimeout(r, 6000)); const K = new Soak(); K.hit = (v) => core.parked?.hit(v) ?? 0; const S = core.sim, T = ctx.use<any>('transit'); let n = 0, ms = 0; const dt = 1 / 30, total = min * 60 * 30;
  core.jamLog.removedStuck = core.jamLog.thinning = 0; core.gone = {}; for (const k in S.log) (S.log as any)[k] = 0; const nose: string[] = []; const q = (v: any) => `${v.type}#${v.id} ${v.seg.conn ? 'J' + v.seg.from.edge + '.' + v.seg.from.lane + '-' + v.seg.to.edge + '.' + v.seg.to.lane : 'L' + v.seg.edge + '.' + v.seg.lane} s${v.s.toFixed(0)}/${v.seg.len.toFixed(0)} res ${v.res.map((r: any) => r.c.from.edge + '.' + r.c.from.lane + '-' + r.c.to.edge + '.' + r.c.to.lane).join(',')} from ${v.bSeg[1]?.edge ?? '-'}.${v.bSeg[1]?.lane ?? ''} ${v.why}`; S.trace = (v, o) => { if (nose.length < 10) nose.push(`@${v.x | 0},${v.z | 0} ${q(v)} <> ${q(o)}`); };
  const live = ctx.debug.params.get('live') === '1', e0 = S.time;
  // live=1: nothing is sped up, the running game is only watched
  if (live) while (S.time - e0 < min * 60) { await new Promise((r) => setTimeout(r, 330)); K.check(S); faces(S, T); }
  else while (n < total) { const t0 = performance.now(); while (performance.now() - t0 < 24 && n < total) { const a = performance.now(); core.soakStep(dt, n); T?.soakStep?.(dt); ms += performance.now() - a; S.events.length = 0; if (++n % 10 === 0) K.check(S); if (n % 60 === 0) faces(S, T); if (n % 150 === 0) for (const v of [...S.veh]) if (v.off) core.drop(v); } await new Promise((r) => setTimeout(r, 0)); }
  const out = { live, ...K.report(S), jam: core.jamLog, gone: core.gone, msPerStep: +(ms / n).toFixed(3), transit: T?.soakReport?.() ?? null, worst: [...K.overlaps.values()].sort((a, b) => b.d - a.d).slice(0, 6), nose, faces: [...FACE.values()], causes: K.causes(8), stuckList: [...K.stuck.values()].slice(0, 6) }; (window as any).__soak = out; console.log('[traffictest] ' + JSON.stringify(out));
}
