// The port's gate on Customs square (OSM lift gates n528589661 / n3906848318, Devolanivska st.): name gantry, two booms, flags.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { Lamp } from '@/systems/atmosphere/api';
import type { LandmarkModule } from '@/systems/landmarks/api';
import { MB } from '../port_lib/mesh';
import { bake, disposeGroup, registerLamps } from '../port_lib/mats';
import { flagpole, letters } from '../port_lib/mole';

const X = 496.4, Z = 303.6, RY = -1.287, HALF = 8.7, F = 3.4; // local +x runs south along the gate line, +z faces the square
const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const c = Math.cos(RY), s = Math.sin(RY), wp = (x: number, z: number): [number, number] => [X + x * c + z * s, Z - x * s + z * c], y0 = ctx.terrain.heightAt(X, Z), g = (x: number, z: number) => ctx.terrain.heightAt(...wp(x, z)) - y0;
    const make = (low: boolean) => {
      const m = new MB(), top = 6.4;
      for (const x of [-HALF, HALF]) { const y = g(x, F); m.mat('concrete', 0xcfc8ba).box(x, y - 0.4, F, 1.1, 1.3, 1.1, { ao: 0.7 }); m.mat('paint', 0x2d5f86).truss([x, y + 0.9, F], [x, top + 1.5, F], 0.7, 0.7, 0.55, 0.55, low ? 3 : 8, 0.09, 0.05); m.mat('gold', 0xe8b84a).sphere(x, top + 1.65, F, 0.16, 8, 6); }
      m.mat('paint', 0x2d5f86).truss([-HALF, top + 0.1, F], [HALF, top + 0.1, F], 0.5, 0.5, 0.5, 0.5, low ? 5 : 16, 0.08, 0.045);
      m.mat('paint', 0xeceae2).box(0, top + 0.5, F, 15.6, 1.1, 0.14, { bottom: true }); m.color(0x2d5f86).box(0, top + 0.44, F, 15.8, 0.08, 0.2, { bottom: true }); m.box(0, top + 1.58, F, 15.8, 0.08, 0.2, { bottom: true });
      if (!low) for (const q of [1, -1]) { m.push(0, top + 0.78, F + q * 0.1, q > 0 ? 0 : Math.PI); letters(m, 'ОДЕСЬКИЙ МОРСЬКИЙ ПОРТ', 0.52, 0.1, 0.05, 'paint', 0x24487c); m.pop(); }
      for (const [x, up] of [[-7.2, 0], [2.2, 1.25]]) { const y = g(x, 2); m.mat('paint', 0xe8b02e).box(x, y, 2, 0.42, 1.05, 0.42, { ao: 0.8 }); const L = 4.6, n = low ? 1 : 8; for (let k = 0; k < n; k++) { m.color(k % 2 ? 0xc8322c : 0xf2efe6); const a = k / n * L, b = (k + 1) / n * L; m.beam([x + Math.cos(up) * a, y + 0.95 + Math.sin(up) * a, 2.28], [x + Math.cos(up) * b, y + 0.95 + Math.sin(up) * b, 2.28], 0.12, 0.08, true); } m.mat('glow', up ? 0x50e080 : 0xff3a20, 0.7).sphere(x, y + 1.2, 2, 0.1, 6, 4); }
      const grp = bake(ctx, m, { name: 'gate', cast: !low }); if (!low) [[0x2f6fc4, 0xf0cc3c], [0xf2efe6, 0x2a5f9a, 0xf2efe6]].forEach((b, i) => { const f = bake(ctx, flagpole(8.5, b, i * 1.7), { name: 'flag' }), x = i ? 10.6 : -10.6; f.position.set(x, g(x, F + 1), F + 1); f.rotation.y = Math.PI / 2 - RY; grp.add(f); });
      const root = new THREE.Group(); root.position.set(X, y0, Z); root.rotation.y = RY; root.add(grp); return root;
    };
    const object = make(false), low = make(true), statics: StaticShape[] = [], lamps: Lamp[] = [];
    for (const [x, z, r] of [[-HALF, F, 0.62], [HALF, F, 0.62], [-7.2, 2, 0.3], [2.2, 2, 0.3]]) { const [a, b] = wp(x, z), y = ctx.terrain.heightAt(a, b); statics.push({ kind: 'circle', x: a, z: b, r, y0: y - 1, y1: y + (r > 0.5 ? 8 : 1.1), tag: 'pole' }); }
    for (const x of [-5, 0, 5]) { const [a, b] = wp(x, F + 1); lamps.push({ x: a, y: y0 + 8.1, z: b, color: 0xffe2b8, range: 13, intensity: 0.9, kind: 'bulb', size: 0.4 }); }
    const off = registerLamps(ctx, 'lm:port_gate', lamps); return { object, low, collision: { statics }, dispose() { off(); disposeGroup(object); disposeGroup(low); } };
  },
};
export default mod;
