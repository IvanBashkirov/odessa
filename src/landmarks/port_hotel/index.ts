// Готель «Одеса» on the New Mole: a 19-storey blue-glass chevron on a low podium. Shown intact, but empty: only a watchman's window or two.
import type { GameContext } from '@/core/api';
import type { LandmarkModule } from '@/systems/landmarks/api';
import { rngFor } from '@/shared/rng';
import { ccw, inset, MB } from '../port_lib/mesh';
import { bake, disposeGroup, registerLamps } from '../port_lib/mats';
import { curtain, DECK, MoleKit } from '../port_lib/mole';

// chevron plan (OSM w233875703), mole-frame metres; edges flagged solid = white end walls
const PLAN = [67.7, -8.5, 68, 6.6, 58.2, 6.7, 32.1, 16.8, 28.8, 16.9, 28.7, 7.8, 32.5, 7.8, 42.5, 4.2, 50.9, 1.1, 50.9, -2.4, 42.3, -5.2, 32.2, -8.5, 28.3, -8.4, 28.2, -17.4, 31.4, -17.5, 57.9, -8.3];
const POD = [82.9, -22.3, 83.3, 18.9, 24.2, 19.2, 23.9, 7.6, 20.7, 7.6, 20.5, -9, 24.5, -9, 24.3, -22.1];
const Y0 = DECK, YP = Y0 + 8, FLOORS = 19, FH = 2.72, YT = YP + FLOORS * FH, WHITE = 0xe6e6e0;

function tower(m: MB, low: boolean) {
  const r = ccw(PLAN), n = r.length, rnd = rngFor('hotel');
  // glass skin, edge by edge; the pane tone varies a little from flat to flat (drawn curtains, dust)
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, ax = r[j], az = r[j + 1], bx = r[i], bz = r[i + 1], L = Math.hypot(bx - ax, bz - az), solid = Math.abs(bz - az) > 8 && Math.abs(bx - ax) < 1 && ax < 40;
    if (solid) { m.mat('plaster', WHITE).quad([ax, YP, az], [bx, YP, bz], [bx, YT + 1.4, bz], [ax, YT + 1.4, az]); const nx = -(bz - az) / L, mx = (ax + bx) / 2 + nx * 0.06, mz = (az + bz) / 2; for (let f = 0; f < FLOORS; f++) { m.mat('win', 0).box(mx, YP + f * FH + 0.7, mz, 0.1, 1.5, 1.5); } continue; }
    const bays = Math.max(1, Math.round(L / (low ? 7 : 3.2))); // full-height skin per bay
    for (let b = 0; b < bays; b++) for (let f = 0; f < FLOORS; f++) {
      const t0 = b / bays, t1 = (b + 1) / bays, y = YP + f * FH, lit = !low && (f === 0 ? rnd() < 0.3 : rnd() < 0.004); if (low && f % 3) continue; const h = low ? FH * 3 : FH;
      m.mat('glass', lit ? 0xffd9a0 : 0x000000, 0.6); if (rnd() < 0.12 && !lit) m.mat('win', 0); // some panes darker
      m.quad([ax + (bx - ax) * t0, y, az + (bz - az) * t0], [ax + (bx - ax) * t1, y, az + (bz - az) * t1], [ax + (bx - ax) * t1, Math.min(YT, y + h), az + (bz - az) * t1], [ax + (bx - ax) * t0, Math.min(YT, y + h), az + (bz - az) * t0]);
    }
    if (!low) { const mull = Math.round(L / 1.6); m.mat('paint', 0xb9c4ca); for (let k = 0; k <= mull; k++) { const x = ax + (bx - ax) * k / mull, z = az + (bz - az) * k / mull; m.beam([x, YP, z], [x, YT, z], 0.1); } }
  }
  // floor bands
  const o = inset(PLAN, -0.14); m.mat('paint', 0xdfe4e6);
  for (let f = 0; f <= FLOORS; f++) { if (low && f % 2) continue; m.color(0xdfe4e6, 0.96).prism(o, YP + f * FH - 0.32, YP + f * FH + 0.34, { top: true, bottom: true }); }
  // crown and core (67 / 73 m tiers, 82 m mast)
  m.mat('paint', WHITE).prism(inset(PLAN, -0.5), YT + 0.3, YT + 1.6, { bottom: true });
  const c1 = [51.4, -3.4, 51.4, 2.2, 42.2, 5.4, 39, 4.4, 39, -5, 42.2, -6.2], c2 = [47.6, -2.6, 47.6, 1.4, 42.2, 3.2, 40, 2.8, 40, -3.6, 42.2, -4.2];
  m.mat('plaster', 0xd8dcdc).prism(c1, YP, YT + 7.4, { ao: 0.9 }); m.mat('glass', 0).prism(inset(c1, -0.06), YT + 2.4, YT + 6.2, { top: false }); m.mat('paint', WHITE).prism(inset(c1, -0.4), YT + 6.8, YT + 7.7, { bottom: true }); m.mat('glass', 0).prism(c2, YT + 7.7, YT + 12.4, { top: false }); m.mat('paint', WHITE).prism(inset(c2, -0.4), YT + 12.2, YT + 13.1, { bottom: true });
  m.mat('paint', 0xd2d6d8).cyl(45, YT + 13, -0.6, 0.35, 0.1, 9.6, 6); m.box(45, YT + 17, -0.6, 0.1, 0.1, 3, { bottom: true }); m.mat('glow', 0xff2a18).sphere(45, YT + 22.8, -0.6, 0.35, 6, 4); for (const [x, z] of [[67.5, -8], [67.6, 6.2], [29, 16.4], [29, -17]]) m.sphere(x, YT + 1.9, z, 0.3, 6, 4);
}
function podium(m: MB, low: boolean) {
  const r = ccw(POD), n = r.length;
  for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; curtain(m, r[j], r[j + 1], r[i], r[i + 1], Y0 + 0.5, YP - 1, { bay: 2.2, rows: 3, low, lit: () => [0, 1], frame: 0xdfe2e0 }); }
  m.mat('matte', 0xb5ada0).prism(inset(POD, -0.12), Y0, Y0 + 0.5, { top: true }); m.mat('paint', WHITE).prism(inset(POD, -1.1), YP - 1, YP + 0.2, { bottom: true, top: false }); m.color(0x2d5f86).prism(inset(POD, -1.15), YP - 0.62, YP - 0.36, { top: false }); m.mat('tar', 0xb4b4b0).poly(inset(POD, -1.1), YP + 0.05);
  // entrance canopy on the sea side
  m.mat('paint', WHITE).box(87.8, Y0 + 4.2, -0.7, 9.4, 0.5, 13.4, { bottom: true }); m.color(0x2d5f86).box(87.8, Y0 + 4.36, -0.7, 9.5, 0.2, 13.5, { top: false }); m.color(WHITE); for (const z of [-6.4, 5]) m.cyl(91.6, Y0, z, 0.28, 0.28, 4.2, 14); m.mat('metal', 0xc8ced2).box(83.3, Y0 + 0.4, -0.7, 0.2, 3, 5.4);
  if (!low) { m.mat('paint', 0xc9ccca); for (const [x, z, a, b] of [[74, -14, 5, 3], [74, 12, 6, 3.4], [30, -19.5, 3, 2]]) m.box(x, YP, z, a, 1.5, b); }
}
const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const kit = new MoleKit(), mk = (low: boolean) => { const g = kit.group(), m = new MB(); tower(m, low); podium(m, low); g.add(...bake(ctx, m, { name: 'hotel', cast: !low }).children); return g; };
    const object = mk(false), low = mk(true); kit.poly(POD, Y0, YP + 0.2); kit.poly(PLAN, YP, YT + 1.6); kit.lamp(88, Y0 + 4, -0.7, { color: 0xffdcae, range: 14, intensity: 0.8, size: 0.6 });
    kit.lamp(45, YT + 22.8, -0.6, { color: 0xff3020, range: 6, intensity: 0.6, kind: 'glow', size: 3.5 });
    const off = registerLamps(ctx, 'lm:port_hotel', kit.lamps); return { object, low, collision: { statics: kit.statics }, dispose() { off(); disposeGroup(object); disposeGroup(low); } };
  },
};
export default mod;
