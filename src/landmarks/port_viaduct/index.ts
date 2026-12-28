// The viaduct that carries Prymorska street over the port railway to the Sea Terminal plaza (OSM w329087642) and its two ramps (w810209120, w810209333). World coordinates.
import * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import type { Lamp } from '@/systems/atmosphere/api';
import type { LandmarkModule } from '@/systems/landmarks/api';
import { MB, type V3 } from '../port_lib/mesh';
import { bake, disposeGroup, instanced, registerLamps, type Inst } from '../port_lib/mats';
import { DECK, globeLamp, w } from '../port_lib/mole';

interface St { l: [number, number]; r: [number, number]; y: number }
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** centre line → stations with mitred edges, resampled about every `step` metres */
function path(c: number[], width: number, step: number): { l: [number, number]; r: [number, number]; s: number }[] {
  const p: [number, number, number][] = []; let s = 0; for (let i = 0; i < c.length; i += 2) { if (i) { const ax = c[i - 2], az = c[i - 1], L = Math.hypot(c[i] - ax, c[i + 1] - az), n = Math.max(1, Math.round(L / step)); for (let k = 1; k <= n; k++) p.push([mix(ax, c[i], k / n), mix(az, c[i + 1], k / n), s + L * k / n]); s += L; } else p.push([c[0], c[1], 0]); }
  return p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L * width / 2, nz = -(b[0] - a[0]) / L * width / 2; return { l: [q[0] + nx, q[1] + nz], r: [q[0] - nx, q[1] - nz], s: q[2] }; });
}
/** u-bands across the deck: [u0,u1,key,colour,lift] */
type Band = [number, number, string, number, number];
function ribbon(m: MB, st: St[], bands: Band[], depth: number, low: boolean) {
  const at = (s: St, u: number, dy = 0): V3 => [mix(s.l[0], s.r[0], u), s.y + dy, mix(s.l[1], s.r[1], u)];
  for (let i = 1; i < st.length; i++) { const a = st[i - 1], b = st[i];
    for (const [u0, u1, k, col, up] of bands) { m.mat(k, col).quad(at(a, u1, up), at(b, u1, up), at(b, u0, up), at(a, u0, up)); if (up > 0.02 && !low) { m.mat('matte', 0xb7b0a2); if (u0 > 0) m.quad(at(b, u0), at(a, u0), at(a, u0, up), at(b, u0, up)); if (u1 < 1) m.quad(at(a, u1), at(b, u1), at(b, u1, up), at(a, u1, up)); } }
    m.mat('concrete', 0xd6d0c4).quad(at(a, 1, -depth), at(b, 1, -depth), at(b, 1, 0.16), at(a, 1, 0.16), 0.8, 1).quad(at(b, 0, -depth), at(a, 0, -depth), at(a, 0, 0.16), at(b, 0, 0.16), 0.8, 1).quad(at(a, 0, -depth), at(b, 0, -depth), at(b, 1, -depth), at(a, 1, -depth), 0.5); }
  // parapet railing on both edges
  for (const e of ['l', 'r'] as const) { const pl: number[] = []; for (const s of st) pl.push(...s[e]); const yAt = (x: number, z: number) => heightOn(st, x, z) + 0.14; m.mat('paint', 0xdfe2de).railing(pl, yAt, 1.05, low ? 8 : 1.8, low ? 1 : 3, 0.055); }
}
function heightOn(st: St[], x: number, z: number): number {
  let best = 1e9, y = st[0].y; for (let i = 1; i < st.length; i++) { const a = st[i - 1], b = st[i], ax = (a.l[0] + a.r[0]) / 2, az = (a.l[1] + a.r[1]) / 2, bx = (b.l[0] + b.r[0]) / 2, bz = (b.l[1] + b.r[1]) / 2, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < best) { best = d; y = mix(a.y, b.y, t); } } return y;
}
const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const gnd = (x: number, z: number) => ctx.terrain.heightAt(x, z), statics: StaticShape[] = [], surfaces: SurfacePatch[] = [], lamps: Lamp[] = [], globes: Inst[] = [];
    // main deck between the surveyed edges
    const E0 = w(-222.9, -35.4), E1 = w(-222.9, -6.8), Lk: [number, number][] = [[161, -133], [193, -152.5], [225, -172], [258, -192], E0], Rk: [number, number][] = [[171, -119], [203, -139], [235, -158.8], [253.5, -169.2], E1], yW = 13.3 /* roads' ramps from Prymorska arrive here at 13.28–13.35 */;
    const main: St[] = []; let run = 0; for (let i = 1; i < Lk.length; i++) { const n = i < 4 ? 4 : 3; for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n; main.push({ l: [mix(Lk[i - 1][0], Lk[i][0], t), mix(Lk[i - 1][1], Lk[i][1], t)], r: [mix(Rk[i - 1][0], Rk[i][0], t), mix(Rk[i - 1][1], Rk[i][1], t)], y: 0 }); } } main.forEach((s, i) => { run = i / (main.length - 1); const e = Math.min(1, run / 0.94); s.y = mix(yW, DECK, 0.7 * e + 0.3 * e * e * (3 - 2 * e)); });
    const ramp = (c: number[], width: number, y0: number, y1: number): St[] => { const p = path(c, width, 7), T = p[p.length - 1].s; return p.map((q) => { const t = q.s / T, e = t * 0.75 + 0.25 * t * t * (3 - 2 * t); return { l: q.l, r: q.r, y: mix(y0, y1, e) }; }); };
    const nw = ramp([269.4, -206.8, 262, -206.6, 251, -207.4, 242, -207.5, 234, -210.4, 228, -214.2, 204, -232.4, 179, -251], 7, DECK, 7.07);
    const se = ramp([327.4, -176.2, 327.4, -168, 325, -161, 319.5, -155.8, 311, -153.2, 296, -156, 278, -161, 256, -167], 6.6, DECK, 7.23);
    const M_BANDS: Band[] = [[0, 0.14, 'paving', 0xcfc7b8, 0.14], [0.14, 0.4, 'tar', 0x9a9a9c, 0.02], [0.4, 0.6, 'grass', 0xffffff, 0.18], [0.6, 0.86, 'tar', 0x9a9a9c, 0.02], [0.86, 1, 'paving', 0xcfc7b8, 0.14]], R_BANDS: Band[] = [[0, 0.56, 'tar', 0x9a9a9c, 0.02], [0.56, 1, 'paving', 0xcfc7b8, 0.14]];
    const make = (low: boolean) => {
      const m = new MB(); ribbon(m, main, M_BANDS, 1.1, low); ribbon(m, nw, R_BANDS, 0.75, low); ribbon(m, se, R_BANDS, 0.75, low);
      const pier = (s: St, cols: number, depth: number) => { const dx = s.r[0] - s.l[0], dz = s.r[1] - s.l[1], L = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), cx = (s.l[0] + s.r[0]) / 2, cz = (s.l[1] + s.r[1]) / 2, top = s.y - depth, g = gnd(cx, cz); if (top - g < 1.6) return; m.mat('concrete', 0xcfc8ba); m.push(cx, 0, cz, ry); m.box(0, top - 0.7, 0, L * 0.86, 0.7, 1.1, { bottom: true, ao: 0.8 }); for (let k = 0; k < cols; k++) m.box(cols > 1 ? (k / (cols - 1) - 0.5) * L * 0.66 : 0, g - 0.8, 0, 0.9, top - g + 0.2, 0.9, { ao: 0.7 }); m.pop(); };
      main.forEach((s, i) => { if (i % 3 === 2) pier(s, 3, 1.1); }); nw.forEach((s, i) => { if (i % 2 === 1) pier(s, 1, 0.75); }); se.forEach((s, i) => { if (i % 2 === 1) pier(s, 1, 0.75); });
      const g = bake(ctx, m, { name: 'viaduct', cast: !low }); return g;
    };
    const object = new THREE.Group(), low = make(true); object.add(make(false));
    main.forEach((s, i) => { if (i % 2 === 1 && i < main.length - 2) { const x = (s.l[0] + s.r[0]) / 2, z = (s.l[1] + s.r[1]) / 2; globes.push({ x, y: s.y + 0.16, z, ry: i }); lamps.push({ x, y: s.y + 4.8, z, color: 0xffe2b8, range: 18, intensity: 1.2, kind: 'bulb', size: 1.6 }); statics.push({ kind: 'circle', x, z, r: 0.16, y0: s.y, y1: s.y + 4.8, tag: 'lamp' }); } }); object.add(...instanced(ctx, globeLamp(), globes, { name: 'globe' }));
    for (const [st, th] of [[main, 1.1], [nw, 0.75], [se, 0.75]] as [St[], number][]) for (let i = 1; i < st.length; i++) { const a = st[i - 1], b = st[i]; surfaces.push({ ring: [...a.l, ...b.l, ...b.r, ...a.r], heightAt: (x, z) => heightOn(st, x, z) + 0.05, thickness: th, tag: 'bridge' }); for (const e of ['l', 'r'] as const) statics.push({ kind: 'segment', ax: a[e][0], az: a[e][1], bx: b[e][0], bz: b[e][1], thickness: 0.15, y0: Math.min(a.y, b.y) - th, y1: Math.max(a.y, b.y) + 1.2, tag: 'fence' }); }
    const off = registerLamps(ctx, 'lm:port_viaduct', lamps); return { object, low, collision: { statics, surfaces }, dispose() { off(); disposeGroup(object); disposeGroup(low); } };
  },
};
export default mod;
