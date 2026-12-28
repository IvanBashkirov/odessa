// Дерибасівська: evening garlands from facade to facade, and the Velyka Moskovska hotel. Paving, lanterns and terraces belong to other systems.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { Lamp } from '@/systems/atmosphere/api';
import { Mason, Frame, disposeTree, type LandmarkModule, type V3 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { castBy, noCast, text, condense, lampGroup, terr } from '../centre_lib/parts';
import { hotel, hotelFrame, RING, EAVE } from './hotel';
import spans from './spans.json';

const F_SIGN = 4.95;
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const H = terr(ctx), object = new THREE.Group(), low = new THREE.Group(), statics: StaticShape[] = [], lamps: Lamp[] = [], rng = rngFor('deribasivska-garlands');
    const wire = new Mason('iron', 0x23282a), post = new Mason('iron', 0x22302b), bulbs: THREE.Matrix4[] = [];
    (spans as number[][]).forEach(([x, z, tx, tz, n, s], k) => {
      if (s < 0 || s > 21) return; const pole = n < 0 || n > 18, dn = pole ? 9.2 : n, gy = H(x, z), a: V3 = [x + tz * (dn - 0.05), gy + (pole ? 4.6 : 4.8), z - tx * (dn - 0.05)], b: V3 = [x - tz * (s - 0.05), gy + 4.8, z + tx * (s - 0.05)], L = Math.hypot(b[0] - a[0], b[2] - a[2]), sag = 0.65 + rng() * 0.3, P = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], m = 14;
      for (let i = 0; i < m; i++) wire.bar(P(i / m), P((i + 1) / m), 0.022); const c = Math.round(L / 0.62); for (let i = 1; i < c; i++) { const p = P(i / c); bulbs.push(new THREE.Matrix4().makeTranslation(p[0], p[1] - 0.09, p[2])); }
      for (const t of [0.28, 0.72]) { const p = P(t); lamps.push({ x: p[0], y: p[1] - 0.1, z: p[2], color: 0xffc27a, range: 13, intensity: 0.9, kind: 'bulb', size: 0.01 }); }
      if (pole) { const py = H(a[0], a[2]); post.lathe([[0.17, -0.3], [0.17, 0.3], [0.09, 0.42], [0.06, 0.9], [0.05, a[1] - py], [0.09, a[1] - py + 0.03], [0.05, a[1] - py + 0.16], [0, a[1] - py + 0.18]], 10, { cx: a[0], cz: a[2], y: py }); statics.push({ kind: 'circle', x: a[0], z: a[2], r: 0.16, y0: py - 0.3, y1: a[1], tag: 'lamp' } as StaticShape); } void k;
    });
    object.add(noCast(wire.build(ctx, { name: 'garland-wire' })), noCast(post.build(ctx, { name: 'garland-posts' }))); const g = new Mason('lampglass', 0xffd290); g.ellipsoid(0, 0, 0, 0.062, 0.078, 0.062, 6, 3); object.add(noCast(g.buildInstanced(ctx, bulbs, { name: 'garland-bulbs' })));
    // hotel
    const c = RING.reduce((o, v, i) => (i % 2 ? o : Math.min(o, H(v, RING[i + 1]))), Infinity), f = hotelFrame(c + 0.18), fr = new Frame(f.x, f.y, f.z, f.heading), h = hotel(), l = hotel(true), vis = new THREE.Group(); vis.add(h.b.build(ctx, { frame: fr, name: 'moskovska' }), h.m.buildInstanced(ctx, h.masc, { frame: fr, name: 'moskovska-mascarons' }));
    object.add(castBy(ctx, vis, hotel(true).b.build(ctx, { frame: fr })), vis); low.add(l.b.build(ctx, { frame: fr, name: 'moskovska-low' })); text(ctx, object, fr, 'ВЕЛИКА МОСКОВСЬКА', 'shop_soviet', 0, F_SIGN, 1.32, 0.7); text(ctx, object, fr, '29', 'house_number', 18.2, 3.2, 0.46, 0.28);
    statics.push(fr.poly(fr.ringLocal(RING), -2, EAVE)); for (let i = 0; i < 5; i++) { const p = fr.toWorld(-17 + i * 8.5, 2.2); lamps.push({ x: p.x, y: fr.y + 5.4, z: p.z, color: 0xffd6a0, range: 15, intensity: 0.9, kind: 'sign', size: 0.1 }); }
    const off = lampGroup(ctx, 'deribasivska', lamps);
    condense(object); condense(low);
    return { object, low, collision: { statics }, dispose() { off(); disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
