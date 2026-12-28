// Куликове поле: the 1950s neoclassical Trade Unions building on its OSM footprint, and the forecourt in front of it. Plain and sober.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { LandmarkInstance, LandmarkModule } from '@/systems/landmarks/api';
import type { LightsApi, Lamp } from '@/systems/atmosphere/api';
import { rngFor } from '@/shared/rng';
import { Builder, lin, pts, type Col, type Open, type V2 } from '../privoz/builder';
import { disposeGroup, tick, toGroup } from '../privoz/mats';
import { litCol } from '../privoz/market';
import { V } from '../vokzal/layout';
import { column } from '../vokzal/parts';

export const RING = [174.7, 183, 164.5, 171.7, 190.4, 148.7, 197, 156.1, 205.2, 148.7, 225.8, 171.7, 230.9, 167.2, 237.6, 174.6, 244, 181.8, 238.8, 186.4, 258.7, 208.6, 250.6, 215.8, 257.4, 223.4, 231.8, 246.2, 220.7, 233.8, 242.4, 214.5, 223.5, 193.4, 221.7, 195, 214.7, 187.2, 216.6, 185.5, 197.4, 164.1, 182.8, 177, 184.1, 178.4, 177.9, 183.9, 176, 181.9];
const WALL: Col = [0.86, 0.76, 0.58], TRIM: Col = 0xeee6d6, STONE: Col = 0xb3a48e, H = 20.4; const Y = [1.6, 5.7, 9.5, 13.2, 16.7];
const PA: V2 = [230.9, 167.2], PB: V2 = [244, 181.8]; const near = (p: V2, q: V2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.2;

function body(b: Builder, y: number) {
  let P = pts(RING); let ar = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; ar += p[0] * q[1] - q[0] * p[1]; }); if (ar < 0) P = P.reverse(); P = P.filter((p, i) => { const a = P[(i + P.length - 1) % P.length], c = P[(i + 1) % P.length]; return Math.abs((p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0])) > 3; });
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; b.onWall(p, q, y, (L) => {
    const r = rngFor('kul', i), n = L < 3 ? 0 : Math.max(1, Math.round(L / 3.4)), bw = L / Math.max(1, n); const main = near(p, PA) && near(q, PB); b.quad('concrete', STONE, [0, -1.2, 0], [L, -1.2, 0], [L, 0, 0], [0, 0, 0]);
    const lo: Open[] = [], up: Open[] = []; for (let k = 0; k < n; k++) for (let f = 0; f < 5; f++) { const c = (k + 0.5) * bw; const door = main && f === 0 && k > 0 && k < n - 1; const o: Open = { x: c, y: door ? 0.3 : Y[f], w: 1.55, h: door ? 3.9 : f === 0 ? 2.4 : f === 1 ? 2.45 : 2.1, arch: f === 0, seg: 8 }; (f ? up : lo).push(o); }
    b.panel('rust', STONE, 0, L, 0, 5.0, lo, 0.4); b.panel('plaster', WALL, 0, L, 5.0, H, up, 0.35, TRIM); for (const o of [...lo, ...up]) { b.window(o, 0.35, 0xd9d2c4, 'glass', litCol(r, 0.35), 2, 2, 0.07); if (o.y > 5) b.surround('stucco', TRIM, o, 0.18, 0.08, true); }
    b.box('stucco', TRIM, L / 2, 4.9, 0.12, L, 0.35, 0.24, 'k'); if (n && !main) for (let k = 0; k <= n; k++) { const x = Math.min(L - 0.35, Math.max(0.35, k * bw)); b.box('stucco', TRIM, x, 5.25, 0.08, 0.7, H - 7.0, 0.16, 'bk'); b.box('stucco', TRIM, x, H - 1.9, 0.12, 0.9, 0.35, 0.24, 'k'); }
    if (main) { for (let k = 0; k <= n; k++) { const x = 0.7 + k * (L - 1.4) / n; b.box('rust', STONE, x, 0, 1.4, 1.35, 5.0, 1.35, 'b'); column(b, x, 5.3, 1.4, H - 7.2, 1.15, TRIM, { rich: true }); } b.box('stucco', TRIM, L / 2, 5.0, 1.0, L + 0.4, 0.32, 2.3, ''); b.box('stucco', TRIM, L / 2, H - 1.9, 1.0, L + 0.4, 1.9, 2.3, ''); b.box('stucco', TRIM, L / 2, H, 1.1, L + 1.2, 0.35, 3.0, ''); b.box('plaster', WALL, L / 2, H + 0.35, 0.4, L * 0.72, 2.0, 1.6); b.box('stucco', TRIM, L / 2, H + 2.35, 0.4, L * 0.76, 0.3, 2.0, ''); for (let s = 0; s < 3; s++) b.box('granite', 0xa89a8a, L / 2, -0.5 + 0, 3.6 - s * 0.36, L + 1 - s * 0.6, 0.6 + s * 0.1, 3.0); }
  }); });
  b.sweep('stucco', TRIM, P, [[0.02, -1.7], [0.14, -1.6], [0.14, -0.75], [0.4, -0.55], [0.85, -0.2], [0.9, 0], [0, 0.1]], y + H, true); if (b.detail) P.forEach((p, i) => b.onWall(p, P[(i + 1) % P.length], y + H, (L) => { const n = Math.floor(L / 0.9); for (let k = 0; k < n; k++) b.box('stucco', TRIM, (k + 0.5) * L / n, -0.55, 0.42, 0.3, 0.28, 0.6, 'k'); }));
  P.forEach((p, i) => b.onWall(p, P[(i + 1) % P.length], y + H, (L) => { b.box('stucco', lin(TRIM, 0.95), L / 2, 0, -0.25, L, 0.8, 0.35, 'b'); })); b.poly('roof', 0x8a5a48, P.flat(), y + H + 0.1);
}
const mod: LandmarkModule = {
  async build(ctx: GameContext): Promise<LandmarkInstance> {
    const c = V.toWorld(237, 175); const y = ctx.terrain.heightAt(c[0], c[1]) + 0.15; const object = new THREE.Group(), low = new THREE.Group(); for (const o of [object, low]) { o.position.set(V.ox, 0, V.oz); o.rotation.y = V.ry; }
    const b = new Builder(); body(b, y); object.add(toGroup(ctx, b, 'kulikove')); await tick(); const l = new Builder(); l.detail = 0; body(l, y); low.add(toGroup(ctx, l, 'kulikove-low', { cast: false }));
    const statics: StaticShape[] = [{ kind: 'poly', ring: V.ringW(RING), y0: y - 1, y1: y + H, tag: 'building' }]; const lamps: Lamp[] = []; const dx = (PB[0] - PA[0]) / 19.6, dz = (PB[1] - PA[1]) / 19.6; for (let i = 0; i < 4; i++) { const t = 2 + i * 5.2, p = V.toWorld(PA[0] + dx * t + dz * 1.4, PA[1] + dz * t - dx * 1.4); lamps.push({ x: p[0], y: y + 4.5, z: p[1], color: 0xffd9a8, range: 11, intensity: 0.6, kind: 'bulb', size: 0.4 }); }
    let gone = false; void ctx.when<LightsApi>('lights').then((s) => { if (!gone) s.addGroup('landmark:kulikove', lamps); });
    return { object, low, collision: { statics, surfaces: [] }, dispose() { gone = true; ctx.use<LightsApi>('lights')?.removeGroup('landmark:kulikove'); disposeGroup(object); disposeGroup(low); } };
  },
};
export default mod;
