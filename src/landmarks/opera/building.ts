import * as THREE from 'three';
import { Mason, PROFILES, entablature, pediment, placement, rustication, windowFill, column, baluster, alongPath, type Opening } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { ARC_BAYS, BACK_Z, CORN, FLANK_X, FRONT, HALL, L1, L2, L3, P2, PARA, PORCH_PIERS, PORCH_PW, PORCH_X, PORT, RIS_X, RIS_Z, S1, S2, S3, TOWER_X, TOWER_Z0, TOWER_Z1, UP, WING_X, WING_Z0, WING_Z1, arcPt, hallRing, halfOutline, offsetRing, outline } from './plan';
import { BayOpts, C, Spots, archivolt, balusterRow, facet, loggiaBay, put, strip, voussoirs, wallBay } from './facade';
import { portico } from './portico';

const mirrorX = (m: THREE.Matrix4) => m; void mirrorX;
/** Written as a generator: it yields between parts so that index.ts can spread the work over frames. */
export function* buildOpera(b: Mason, sp: Spots): Generator<void> {
  const rng = rngFor('opera');
  // both sides are laid out explicitly (no mirrored matrices): a facet a->c is left->right seen from outside
  const facets = (fn: (a: P2, c: P2, tag: string, i: number) => void) => {
    const seg = (a: P2, c: P2, tag: string, i = 0) => { fn(a, c, tag, i); fn([-c[0], c[1]], [-a[0], a[1]], tag, i); };
    for (let k = 0; k < ARC_BAYS; k++) seg(arcPt(k), arcPt(k + 1), 'arc', k);
    const P = PORCH_PIERS; seg([arcPt(ARC_BAYS)[0], WING_Z0], [WING_X, WING_Z0], 'strip');
    seg([WING_X, WING_Z0], [WING_X, P[0]], 'strip'); for (let i = 0; i < 3; i++) seg([WING_X, P[i]], [WING_X, P[i + 1]], 'wing', i); seg([WING_X, P[3]], [WING_X, WING_Z1], 'strip');
    seg([WING_X, WING_Z1], [FLANK_X, WING_Z1], 'corner');
    const n = 7, dz = (BACK_Z - WING_Z1) / n; for (let i = 0; i < n; i++) seg([FLANK_X, WING_Z1 + dz * i], [FLANK_X, WING_Z1 + dz * (i + 1)], 'flank', i);
    const bn = 3, bw = (FLANK_X - RIS_X) / bn; for (let i = 0; i < bn; i++) seg([FLANK_X - bw * i, BACK_Z], [FLANK_X - bw * (i + 1), BACK_Z], 'back', i);
  };
  const all: [P2, P2, string, number][] = []; facets((a, c, tag, i) => all.push([a, c, tag, i]));
  for (const [a, c, tag, i] of all) { yield; b.grounded(0, 1.6, 0.72, () => {
    const f = facet(a, c), o: BayOpts = { rng };
    if (tag === 'arc') loggiaBay(b, sp, f.m, f.w, { ...o, doors: i % 3 === 1 });
    else if (tag === 'wing') loggiaBay(b, sp, f.m, f.w, { ...o, doors: true, pair: 0.55 });
    else if (tag === 'strip') strip(b, f.m, f.w);
    else if (tag === 'corner') wallBay(b, sp, f.m, f.w, { ...o });
    else wallBay(b, sp, f.m, f.w, { ...o, doors: tag === 'flank' && i === 3 });
  }); }
  // back risalit: scenery doors and three tall arched windows
  for (let i = -1; i <= 1; i++) { yield; wallBay(b, sp, facet([-(i * 6.17 - 3.085), RIS_Z], [-(i * 6.17 + 3.085), RIS_Z]).m, 6.17, { rng, doors: i === 0 }); }
  for (const s of [-1, 1]) { const a: P2 = s > 0 ? [RIS_X, BACK_Z] : [-RIS_X, RIS_Z], c: P2 = s > 0 ? [RIS_X, RIS_Z] : [-RIS_X, BACK_Z]; strip(b, facet(a, c).m, 0.75); }

  // ── horizontal mouldings round the whole body
  const O = outline(); // closed ring for the parapet zone; mouldings below it stop at the portico
  const op: number[] = []; { const r = halfOutline(); for (const p of r.slice().reverse()) op.push(p[0], p[1]); const right = op.slice(); op.length = 0; op.push(-PORT, 0); for (const p of r) op.push(-p[0], p[1]); for (let i = 0; i < right.length; i += 2) op.push(right[i], right[i + 1]); op.push(PORT, 0); }
  b.mat('granite', C.granite); b.sweep([[0.16, -3.8], [0.16, 0], [0.02, 0.12], [0, 0.12]], op, L1 - 0.12);
  // doorway cuts in the plinth are covered by steps
  b.mat('stone', C.trim); b.sweep(PROFILES.string(L2 - S1, 0.2), op, S1);
  yield; yield* belt(b, op, S2, { h: L3 - S2, proj: 0.38 });
  yield* belt(b, op, S3, { h: CORN - S3, proj: 0.72, dentils: true, modillions: true });
  // end walls of the loggias
  for (const s of [-1, 1]) { b.mat('stone', C.base); b.box(s * 9.3, L1 - 0.2, -3.2, s * (FRONT - 0.001), S2, 0, 'bs'); b.mat('plaster', C.wall); b.box(s * 9.3, L3, -3.2, s * (FRONT - 0.001), S3, 0, 'bs');
    for (const [y0, y1, mt, c] of [[L1, S2, 'stone', C.base], [L3, S3, 'plaster', C.wall]] as const) { b.mat(mt, c); b.box(s * 27.0, y0, WING_Z0 - 0.4, s * 30.4, y1, WING_Z0 + 0.02, 'b'); b.box(s * 30.2, y0, PORCH_PIERS[0] - 0.05, s * (WING_X - 0.01), y1, PORCH_PIERS[0] + 0.25, 'b'); b.box(s * 30.2, y0, PORCH_PIERS[3] - 0.25, s * (WING_X - 0.01), y1, PORCH_PIERS[3] + 0.05, 'b'); } }
  // parapet balustrade with urns and putti
  b.mat('stone', C.trim); const half = halfOutline(); const inner = offsetRing(O, -0.18);
  const para = (a: P2, c: P2, ends: 'urn' | 'putto' | 'none') => { const f = facet(a, c), h = f.w / 2, m = f.m.clone().multiply(placement({ z: -0.2 }));
    b.at(m, () => { for (const s of [-1, 1]) { b.box(s * h, CORN, -0.25, s * (h - 0.34), PARA, 0.25, 'b'); b.box(s * (h + 0.04), PARA, -0.3, s * (h - 0.38), PARA + 0.12, 0.3, ''); } balusterRow(b, sp, m, -h + 0.34, h - 0.34, CORN, 0, PARA - CORN + 0.02, 0.29); });
    const e = f.m.clone().multiply(placement({ x: -h, y: PARA + 0.12, z: -0.2 })); if (ends === 'urn') sp.urn.push(e); else if (ends === 'putto') put(sp, 'putto', e.multiply(placement({ s: 1.2 }))); };
  let np = 0; for (const [a, c, tag, i] of all) { if (!(np++ % 6)) yield; if (tag === 'strip') { b.at(facet(a, c).m, () => { const h = facet(a, c).w / 2; b.box(-h, CORN, -0.45, h, PARA, 0.05, 'b'); b.box(-h - 0.05, PARA, -0.5, h + 0.05, PARA + 0.12, 0.1, ''); }); continue; } para(a, c, tag === 'arc' ? (i % 2 ? 'putto' : 'urn') : tag === 'wing' || tag === 'corner' ? 'urn' : 'none'); }
  for (const s of [-1, 1]) { for (const z of [WING_Z0 - 0.7, WING_Z1 + 0.7]) put(sp, 'muse', placement({ x: s * (WING_X - 0.25), y: PARA + 0.12, z, ry: s * Math.PI / 2, s: 1.25 })); }
  void half; void inner;

  yield;
  // ── roofs: low zinc slopes from the parapet up to the drum and the stage tower
  const drum = hallRing(6), outerRoof = offsetRing(O, -0.45);
  const hole = [...clipHall(drum), TOWER_X, TOWER_Z0, TOWER_X, TOWER_Z1, -TOWER_X, TOWER_Z1, -TOWER_X, TOWER_Z0];
  b.mat('tin', C.zinc); b.cap([outerRoof, hole], (x, z) => (onRing(x, z, outerRoof) ? CORN + 0.35 : UP), 1);
  b.mat('plaster', C.wall); b.box(-RIS_X, CORN, RIS_Z + 0.3, RIS_X, 19.2, TOWER_Z1, 'b'); b.mat('stone', C.trim); b.sweep(PROFILES.cornice(0.6, 0.45), [-RIS_X, TOWER_Z1, -RIS_X, RIS_Z + 0.3, RIS_X, RIS_Z + 0.3, RIS_X, TOWER_Z1], 18.7);
  b.mat('tin', C.zinc); b.quad([-RIS_X - 0.4, 19.3, TOWER_Z1], [RIS_X + 0.4, 19.3, TOWER_Z1], [RIS_X + 0.4, 19.3, RIS_Z - 0.15], [-RIS_X - 0.4, 19.3, RIS_Z - 0.15]); b.quad([RIS_X + 0.4, 19.3, RIS_Z - 0.15], [RIS_X + 0.4, 20.6, TOWER_Z1], [-RIS_X - 0.4, 20.6, TOWER_Z1], [-RIS_X - 0.4, 19.3, RIS_Z - 0.15]);

  yield;
  // ── drum of the auditorium
  const D = clipHall(drum); const closedD = [...D];
  b.mat('plaster', C.wall); b.prism(closedD, UP - 1.2, 20, { top: false });
  b.mat('stone', C.trim); const dr = closedD.slice(); b.sweep(PROFILES.base(0.35, 0.14), dr, UP, { flip: ringNeg(dr) }); entablature(b, dr, 19.35, { h: 0.95, proj: 0.5, dentils: true, flip: ringNeg(dr) });
  let di = 0; alongPath(dr, 2.55, false, ringNeg(dr), (x, z, ry) => b.at({ x, y: 0, z, ry }, () => { if (di++ % 2) { b.mat('stone', C.trim); b.box(-0.24, UP + 0.3, 0, 0.24, 19.35, 0.1, 'bn'); } else { b.mat('stone', C.trim); b.at({ y: 18.55, rx: Math.PI / 2 }, () => b.lathe([[0.42, 0], [0.42, 0.06], [0.56, 0.1], [0.6, 0]], 18)); b.mat('glass').color(C.night, 0.5); b.at({ y: 18.55, z: 0.03, rx: Math.PI / 2 }, () => b.lathe([[0, 0.0], [0.42, 0.0]], 18)); } }));
  yield;
  // shallow ellipsoid dome
  const N = 14, rows: [number, number, number][][] = []; const ringD = offsetRing([...D], ringNeg(D) ? 0.35 : 0.35); const n = ringD.length / 2, cz = -28;
  for (let j = 0; j <= N; j++) { const t = j / N, th = t * Math.PI / 2 * 0.86, k = Math.cos(th), y = 20.28 + 5.3 * Math.sin(th) / Math.sin(Math.PI / 2 * 0.86); const r: [number, number, number][] = []; for (let i = 0; i < n; i++) r.push([ringD[i * 2] * k, y, cz + (ringD[i * 2 + 1] - cz) * k]); rows.push(r); }
  const up = ringNeg(D) ? rows : rows.map((r) => r.slice().reverse());
  b.mat('tin', C.zinc); const testUp = up; b.grid(flipIfDown(testUp));
  b.color(0x7d848a); for (let i = 0; i < n; i += 2) b.tube(rows.map((r) => [r[i][0], r[i][1] + 0.05, r[i][2]]), 0.06, 4, false);
  b.mat('stone', C.trim);
  yield;
  // lantern with its own little dome, spirelet and gilded ball
  b.at({ z: cz, y: 24.6 }, () => {
    b.mat('tin', 0x828a90); b.lathe([[4.15, -0.2], [4.1, 0.55], [3.75, 0.75], [3.7, 0.9]], 40); b.mat('plaster', C.wall); b.lathe([[3.35, 0.8], [3.35, 3.2]], 40);
    for (let i = 0; i < 12; i++) b.at({ ry: (i / 12) * Math.PI * 2 }, () => { b.mat('glass').color(C.night, 0.9); b.quad([-0.5, 1.15, 3.39], [0.5, 1.15, 3.39], [0.5, 2.85, 3.39], [-0.5, 2.85, 3.39]); b.mat('paint', C.trim); b.box(-0.04, 1.15, 3.38, 0.04, 2.85, 3.43, 'n'); b.box(-0.5, 2.1, 3.38, 0.5, 2.18, 3.43, 'n'); b.mat('stone', C.trim); });
    for (let i = 0; i < 12; i++) b.at({ ry: ((i + 0.5) / 12) * Math.PI * 2 }, () => { b.mat('stone', C.trim); b.box(-0.2, 0.9, 3.3, 0.2, 3.2, 3.6, 'n'); });
    b.lathe([[3.4, 3.15], [3.66, 3.2], [3.66, 3.35], [3.95, 3.5], [3.98, 3.68], [3.6, 3.72]], 40);
    b.mat('tin', C.zinc); b.lathe(Array.from({ length: 12 }, (_, i) => { const a = (i / 11) * Math.PI / 2; return [3.62 * Math.cos(a) + (i === 11 ? 0.3 : 0), 3.7 + 2.5 * Math.sin(a)] as [number, number]; }), 40);
    for (let i = 0; i < 12; i++) b.at({ ry: (i / 12) * Math.PI * 2 }, () => { b.color(0x7d848a); b.tube(Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * Math.PI / 2 * 0.95; return [0, 3.74 + 2.5 * Math.sin(a), 3.66 * Math.cos(a)] as [number, number, number]; }), 0.06, 4, false); });
    b.mat('bronze', C.bronze); b.lathe([[0.55, 6.1], [0.6, 6.35], [0.32, 6.6], [0.22, 7.0], [0.3, 7.1], [0.12, 7.3], [0.07, 7.9]], 14); b.mat('gold', C.gold); b.ellipsoid(0, 8.1, 0, 0.27, 0.27, 0.27, 16, 10); b.lathe([[0.05, 8.3], [0.03, 9.0], [0, 9.3]], 8);
  });

  yield;
  // ── stage tower
  const tw = TOWER_X, z0 = TOWER_Z0, z1 = TOWER_Z1, eave = 32, tc = (z0 + z1) / 2, td = (z0 - z1) / 2;
  const T = [tw, z1, tw, z0, -tw, z0, -tw, z1]; const pos = !ringNeg(T);
  b.mat('plaster', C.wall); b.prism(T, UP - 2.2, eave, { top: false });
  b.mat('stone', C.trim); b.sweep(PROFILES.string(0.5, 0.25), T, 26.3, { closed: true, flip: !pos }); entablature(b, T, 30.6, { h: 1.7, proj: 0.8, closed: true, flip: !pos, modillions: true }); b.sweep(PROFILES.base(0.6, 0.2), T, UP, { closed: true, flip: !pos });
  const face = (m: THREE.Matrix4, W: number, k: number, front: boolean) => b.at(m, () => { for (let i = 0; i <= k; i++) { const x = -W + (2 * W * i) / k, hw = i === 0 || i === k ? 0.68 : 0.36, xx = i === 0 ? x + hw : i === k ? x - hw : x; b.mat('stone', C.trim); b.box(xx - hw, UP + 0.6, 0, xx + hw, 26.3, 0.16, 'bn'); b.box(xx - hw, 26.8, 0, xx + hw, 30.6, 0.16, 'bn'); }
    for (let i = 0; i < k; i++) { const x = -W + (2 * W * (i + 0.5)) / k, ww = (2 * W) / k - 1.6; b.mat('plaster', C.inner); b.box(x - ww / 2, 27.4, 0, x + ww / 2, 30.0, 0.03, 'n'); b.mat('stone', C.trim); for (const [a, c, d, e] of [[-ww / 2, 27.3, ww / 2, 27.42], [-ww / 2, 30.0, ww / 2, 30.12], [-ww / 2, 27.3, -ww / 2 + 0.12, 30.1], [ww / 2 - 0.12, 27.3, ww / 2, 30.1]]) b.box(x + a, c, 0, x + d, e, 0.1, 'n');
      if (!front) { const o: Opening = { x, y: 19.6, w: 1.6, h: 4.4, arch: true }; b.mat('glass').color(0xffc070, i % 3 === 1 ? 0.35 : 0); b.quad([x - 0.8, 19.6, 0.03], [x + 0.8, 19.6, 0.03], [x + 0.8, 23.2, 0.03], [x - 0.8, 23.2, 0.03]); b.mat('paint', C.frame); b.box(x - 0.04, 19.6, 0, x + 0.04, 23.9, 0.08, 'n'); for (const y of [20.9, 22.2]) b.box(x - 0.8, y, 0, x + 0.8, y + 0.07, 0.08, 'n'); b.mat('glass').color(0, 0); b.at({ x, y: 23.2, z: 0.03, rx: Math.PI / 2 }, () => b.lathe([[0, 0], [0.8, 0]], 12, { phi0: Math.PI / 2, phi1: Math.PI * 1.5 })); b.mat('stone', C.trim); archivolt(b, o, 0, 0.22, 0.12, 12, 3.6); b.box(x - 1.1, 19.4, 0, x + 1.1, 19.6, 0.2, ''); } }
  });
  yield; face(placement({ x: tw, z: tc, ry: Math.PI / 2 }), td, 4, false); face(placement({ x: -tw, z: tc, ry: -Math.PI / 2 }), td, 4, false); yield; face(placement({ z: z0 }), tw, 6, true); face(placement({ z: z1, ry: Math.PI }), tw, 6, false);
  yield;
  // gable roof: ridge runs front to back, pediments front and rear
  const gh = 4.4; b.mat('plaster', C.wall); b.at({ z: tc }, () => { pediment(b, eave + 0.3, td, 2 * tw, gh, 2 * td - 0.5, { t: 0.7, proj: 0.7, roof: 'tin', roofColor: C.zinc, dentils: true }); }); b.mat('plaster', C.wall); b.at({ z: tc, ry: Math.PI }, () => { pediment(b, eave + 0.3, td, 2 * tw, gh, 0.6, { t: 0.7, proj: 0.7, roof: 'tin', roofColor: C.zinc, dentils: true }); });
  b.mat('stone', C.trim); for (const s of [-1, 1]) b.box(s * (tw - 0.5), eave, z1 + 0.05, s * (tw + 0.12), eave + 0.94, z0 - 0.05, 'b'); // blocking course: closes the wall up to the slope of the roof
  put(sp, 'cartouche', placement({ y: eave + 2.0, z: z0 - 0.35, s: 1.75 })); for (const s of [-1, 1]) for (const q of [5.6, 9.2]) put(sp, 'festoon', placement({ x: s * q, y: eave + 1.9 - (q - 5.6) * 0.23, z: z0 - 0.38, s: 1.6 - (q - 5.6) * 0.14 }));
  b.color(0x7d848a);
  for (const sx of [-1, 1]) for (const z of [z0 - 0.68, z1 + 0.68]) b.at({ x: sx * (tw - 0.66), z }, () => { b.mat('stone', C.trim); b.block(0, eave, 0, 1.5, 3.3, 1.5, 0.05); b.box(-0.9, eave + 3.3, -0.9, 0.9, eave + 3.55, 0.9, ''); b.mat('tin', C.zinc); b.quad([-0.85, eave + 3.55, 0.85], [0.85, eave + 3.55, 0.85], [0, eave + 4.5, 0], [0, eave + 4.5, 0]); b.quad([0.85, eave + 3.55, 0.85], [0.85, eave + 3.55, -0.85], [0, eave + 4.5, 0], [0, eave + 4.5, 0]); b.quad([0.85, eave + 3.55, -0.85], [-0.85, eave + 3.55, -0.85], [0, eave + 4.5, 0], [0, eave + 4.5, 0]); b.quad([-0.85, eave + 3.55, -0.85], [-0.85, eave + 3.55, 0.85], [0, eave + 4.5, 0], [0, eave + 4.5, 0]); b.mat('bronze', C.bronze); b.lathe([[0.12, eave + 4.4], [0.2, eave + 4.65], [0.05, eave + 4.95], [0, eave + 5.3]], 8); });
  yield;
  // ventilation lantern on the ridge
  b.at({ x: 0, z: -56.8 }, () => { b.mat('tin', 0x828a90); b.box(-3.4, 34.5, -3.85, 3.4, 39.7, 3.85, 'b'); b.color(0x5e656a); for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) { b.box(-3.0, 37.4 + i * 0.32, s * 3.85, 3.0, 37.6 + i * 0.32, s * 3.95, ''); b.box(s * 3.4, 37.4 + i * 0.32, -3.4, s * 3.5, 37.6 + i * 0.32, 3.4, ''); } } b.color(C.zinc); b.box(-3.75, 39.7, -4.2, 3.75, 39.95, 4.2, ''); const e = 39.95; b.quad([-3.75, e, 4.2], [3.75, e, 4.2], [0, 40.8, 0.6], [0, 40.8, 0.6]); b.quad([3.75, e, -4.2], [-3.75, e, -4.2], [0, 40.8, -0.6], [0, 40.8, -0.6]); b.quad([3.75, e, 4.2], [3.75, e, -4.2], [0, 40.8, -0.6], [0, 40.8, 0.6]); b.quad([-3.75, e, -4.2], [-3.75, e, 4.2], [0, 40.8, 0.6], [0, 40.8, -0.6]); b.mat('iron', 0x33393b); b.lathe([[0.07, 40.6], [0.045, 47.5]], 8); b.mat('gold', C.gold); b.ellipsoid(0, 47.6, 0, 0.13, 0.13, 0.13, 8, 6); });

  // ── porte-cochères of the side entrances
  for (const s of [-1, 1]) { yield; porch(b, sp, s, rng); }
  yield* portico(b, sp, rng); yield;
  // small street-level things: kiosk of the boiler room behind (OSM w1249731464), plain annexe is left to the generic layer
  b.at({ x: 32.4 - 0.7, z: -55 }, () => { b.mat('stone', C.base); b.lathe([[2.2, -2], [2.2, 3], [2.35, 3.05], [2.35, 3.2]], 6); b.mat('tin', C.zinc); b.lathe([[2.5, 3.2], [2.2, 3.9], [1.4, 4.7], [0.2, 5.1], [0, 5.3]], 6); });
  // facade floodlights standing on the terrace, washing the arcade from below
  for (const s of [-1, 1]) for (let k = 0; k <= ARC_BAYS; k += 1) { const p = arcPt(k, 31.6); sp.lamps.push({ x: s * p[0], y: 0.5, z: p[1], color: 0xffa851, range: 9.5, intensity: 0.75, kind: 'facade', size: 0.01 }); const q = arcPt(k, 29.6); sp.lamps.push({ x: s * q[0], y: 9.2, z: q[1], color: 0xffb25c, range: 8, intensity: 0.75, kind: 'facade', size: 0.01 }); }
  for (const s of [-1, 1]) { for (const z of [-24, -31, -38]) sp.lamps.push({ x: s * 17.6, y: 18.3, z, color: 0xffb25c, range: 8, intensity: 0.7, kind: 'facade', size: 0.01 }); for (const z of [-50, -57, -64]) sp.lamps.push({ x: s * 19.4, y: 18.6, z, color: 0xffa851, range: 15, intensity: 0.8, kind: 'facade', size: 0.01 }); for (const x of [4, 11]) sp.lamps.push({ x: s * x, y: 27.5, z: -42.5, color: 0xffb25c, range: 13, intensity: 0.7, kind: 'facade', size: 0.01 }); }
  sp.lamps.push({ x: 0, y: 25.8, z: -22.5, color: 0xffd9a8, range: 9, intensity: 0.8, kind: 'facade', size: 0.01 });
  // side porches, flanks and stage door
  for (const s of [-1, 1]) { for (const z of [-28.8, -36.7, -44.6]) { sp.lamps.push({ x: s * 41.6, y: 0.5, z, color: 0xffa851, range: 9.5, intensity: 0.75, kind: 'facade', size: 0.01 }, { x: s * 35.4, y: 6.6, z, color: 0xffb25c, range: 11, intensity: 0.75, kind: 'facade', size: 0.01 }); } for (const z of [-52, -61, -70]) sp.lamps.push({ x: s * 29, y: 0.6, z, color: 0xffa851, range: 12, intensity: 0.7, kind: 'facade', size: 0.01 }); for (const x of [6, 18]) sp.lamps.push({ x: s * x, y: 0.6, z: -82.6, color: 0xffa851, range: 12, intensity: 0.7, kind: 'facade', size: 0.01 }); }
}

/** entablature in stretches of the path: the dentils of the whole ring take longer than a frame's share */
function* belt(b: Mason, path: number[], y: number, o: Parameters<typeof entablature>[3]): Generator<void> {
  const n = path.length / 2, dir = (i: number) => { const x = path[i * 2 + 2] - path[i * 2], z = path[i * 2 + 3] - path[i * 2 + 1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  // cut only inside straight runs (halfway along a segment), so every mitre stays inside one stretch
  let part = [path[0], path[1]]; for (let i = 0; i < n - 1; i++) { const len = Math.hypot(path[i * 2 + 2] - path[i * 2], path[i * 2 + 3] - path[i * 2 + 1]), last = i === n - 2;
    if (!last && part.length >= 12 && len > 3) { const u = dir(i), mx = path[i * 2] + u[0] * len / 2, mz = path[i * 2 + 1] + u[1] * len / 2; part.push(mx, mz); entablature(b, part, y, { ...o, caps: false }); yield; part = [mx, mz]; }
    part.push(path[i * 2 + 2], path[i * 2 + 3]); }
  entablature(b, part, y, { ...o, caps: false }); yield;
}

function porch(b: Mason, sp: Spots, s: number, rng: ReturnType<typeof rngFor>) {
  const zc = (WING_Z0 + WING_Z1) / 2, W = 9.2, m = placement({ x: s * PORCH_X, z: zc, ry: s * Math.PI / 2 }), dep = PORCH_X - WING_X;
  b.at(m, () => {
    const cs = PORCH_PIERS.map((z) => -(z - zc) * 1); const ops: Opening[] = []; for (let i = 0; i < 3; i++) ops.push({ x: (cs[i] + cs[i + 1]) / 2, y: 0.02, w: 5.257 - PORCH_PW, h: 4.35, arch: true });
    b.mat('stone', C.base); b.wall(-W, W, -1.5, 5, 0, ops, 0.7); rustication(b, -W, W, 0.9, 4.95, 0, ops.map((o) => ({ ...o, w: o.w + 0.7, h: o.h + 0.35 })), { course: 0.45, out: 0.06 }); for (const o of ops) voussoirs(b, o, 0, 0.42, 0.11, 9);
    b.at({ z: -0.7, ry: Math.PI }, () => b.wall(-W + 0.6, W - 0.6, 0, 5, 0, ops.map((o) => ({ ...o, x: -o.x })), 0));
    for (const q of [-1, 1]) { const o: Opening = { x: 0, y: 0.02, w: 3.3, h: 4.4, arch: true }; b.at({ x: q * W, z: -dep / 2, ry: q * Math.PI / 2 }, () => { b.wall(-dep / 2, dep / 2, -1.5, 5, 0, [o], 0.6); voussoirs(b, o, 0, 0.4, 0.11, 9); }); b.at({ x: q * (W - 0.6), z: -dep / 2, ry: -q * Math.PI / 2 }, () => b.wall(-dep / 2, dep / 2, 0, 5, 0, [o], 0)); }
    b.mat('plaster', C.inner); b.quad([-W, 4.95, -dep], [W, 4.95, -dep], [W, 4.95, 0], [-W, 4.95, 0], 0.8);
    for (const c of cs) { b.mat('granite', C.granite); b.block(c, -1.5, 0.3, 2.0, 2.4, 0.75, 0.04); for (const q of [-0.5, 0.5]) sp.tuscan.push(m.clone().multiply(placement({ x: c + q, y: 0.9, z: 0.3, sy: 4.1 / 2.8, sx: 1.05, sz: 1.05 }))); }
    b.mat('stone', C.trim); const path = [W, -dep, W, 0]; for (const c of cs) path.push(c + 0.95, 0, c + 0.95, 0.62, c - 0.95, 0.62, c - 0.95, 0); path.push(-W, 0, -W, -dep);
    const clean: number[] = []; for (let i = 0; i < path.length; i += 2) clean.push(Math.max(-W, Math.min(W, path[i])), path[i + 1]);
    entablature(b, clean, 5, { h: 1.1, proj: 0.42, dentils: true }); b.prism(clean, 5, 6.1, { sides: false, bottom: true });
    for (let i = 0; i < 3; i++) balusterRow(b, sp, m, ops[i].x - 1.5, ops[i].x + 1.5, 6.1, -0.15, 0.95, 0.28);
    for (const c of cs) { b.box(c - 1.12, 6.1, -0.4, c + 1.12, 7.05, 0.3, 'b'); b.box(c - 1.17, 7.05, -0.45, c + 1.17, 7.17, 0.36, ''); sp.urn.push(m.clone().multiply(placement({ x: c, y: 7.17, z: -0.02, s: 1.25 }))); }
    for (const q of [-1, 1]) { b.box(q * W, 6.1, -dep, q * (W - 0.35), 7.05, -0.4, 'b'); b.box(q * (W + 0.05), 7.05, -dep, q * (W - 0.4), 7.17, -0.4, ''); }
    b.mat('bronze', C.bronze); for (const o of ops) { b.tube([[o.x, 4.95, -dep / 2], [o.x, 4.1, -dep / 2]], 0.02, 5); b.mat('lampglass', 0xffe2b0); b.ellipsoid(o.x, 3.9, -dep / 2, 0.2, 0.26, 0.2, 10, 7); b.mat('bronze', C.bronze); }
    b.mat('granite', C.granite); b.box(-W, -1.5, -dep, W, 0.03, 0.2, 'b');
  });
  const p = new THREE.Vector3(0, 3.9, -dep / 2).applyMatrix4(m); sp.lamps.push({ x: p.x, y: p.y, z: p.z + 5, color: 0xffc98a, range: 9, intensity: 0.8, kind: 'bulb', role: 'heritage', size: 0.7 }, { x: p.x, y: p.y, z: p.z - 5, color: 0xffc98a, range: 9, intensity: 0.8, kind: 'bulb', role: 'heritage', size: 0.7 });
  void rng;
}

function ringNeg(r: number[]) { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a < 0; }
/** drum ring starting/ending at the stage tower */
export function clipHall(r: number[]): number[] { const o: number[] = []; for (let i = 0; i < r.length; i += 2) o.push(r[i], Math.min(r[i + 1], 1e9)); o[1] = TOWER_Z0; o[o.length - 1] = TOWER_Z0; const q: number[] = []; for (let i = 0; i < o.length; i += 2) if (o[i + 1] >= TOWER_Z0 - 1e-6) q.push(o[i], o[i + 1]); if (q[0] !== o[0]) q.unshift(HALL[0][0], TOWER_Z0); return q; }
function onRing(x: number, z: number, r: number[]) { for (let i = 0; i < r.length; i += 2) if (Math.abs(r[i] - x) < 1e-6 && Math.abs(r[i + 1] - z) < 1e-6) return true; return false; }
function flipIfDown(rows: [number, number, number][][]) { const a = rows[0][0], b = rows[0][1], c = rows[1][1]; const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); return ny < 0 ? rows.map((r) => r.slice().reverse()) : rows; }
void L1; void column; void baluster; void windowFill; void BACK_Z; void FRONT;
