// Аркадія: the alley with its fountains and garlands, the stairs to the sand, clubs that never sleep in July, slides of the aquapark behind the cafés.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { LandmarkModule } from '@/systems/landmarks/api';
import { Site, offset, resample, pairs, type P2 } from '@/systems/beach/site';
import { Geo, PAT, hex, mixc, type RGB } from '@/systems/beach/geo';
import { toMesh } from '@/systems/beach/material';
import { sign, chair, table } from '@/systems/beach/props';
import { uvOf, rect } from '@/systems/beach/atlas';
import { distToSegSq, pointInRing, ringCentroid } from '@/shared/geom';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';

const AXIS: P2[] = [[1600.6, 6394], [1608.9, 6404.3], [1703.8, 6462.7], [1825, 6538.5], [1947.4, 6615.1]];
const WHITE = hex('#F1EDE2'), CREAM = hex('#EAE0CB'), GRAN = hex('#B9ADA0'), GRAN2 = hex('#8E8580'), WARM = hex('#FFD08A'), STEEL = hex('#2A3338');
type F = { polygons: { outer: number[]; holes: number[][] }[] };
const feat = (osm as unknown as { features?: Record<string, F> }).features ?? (osm as unknown as Record<string, F>);
const outer = (id: string): number[] => feat[id]?.polygons[0]?.outer ?? [];

function letters(g: Geo, key: string, w: number, y: number, c: RGB, glow: number, depth = 0.14) { const h = w / rect(key).ar, uv = uvOf(key); for (let i = 0; i < 3; i++) { g.brush(i === 2 ? c : mixc(c, [0, 0, 0], 0.55), { glow: i === 2 ? glow : 0, gloss: 0.3, pat: i === 2 ? PAT.neon : 0 }); const z = (i - 2) * depth / 2; g.quad([-w / 2, y, z], [w / 2, y, z], [w / 2, y + h, z], [-w / 2, y + h, z], false, uv); } return h; }
/** string of bulbs between two points */
function garland(g: Geo, a: number[], b: number[], sag = 0.7, step = 0.62) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(3, Math.round(L / step)), p = (t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t]; const pts: number[][] = []; for (let i = 0; i <= 8; i++) pts.push(p(i / 8));
  g.brush(STEEL); g.tube(pts, 0.012, 3); g.brush(WARM, { glow: 1.5, pat: PAT.bulbs, gloss: 0.4 }); for (let i = 0; i < n; i++) { const q = p((i + 0.5) / n); g.sphere(q[0], q[1] - 0.09, q[2], 0.058, 4, 3); }
}
interface Club { key: string; x: number; z: number; yaw: number; y: number; c: RGB; c2: RGB; hue: number; w: number }
async function club(s: Site, o: Club, seed: number) {
  const r = rngFor('club', seed), w = o.w, D = 9; const loc = (a: number, b: number): P2 => [o.x + a * Math.cos(o.yaw) + b * Math.sin(o.yaw), o.z - a * Math.sin(o.yaw) + b * Math.cos(o.yaw)];
  s.world((g) => g.at(o.x, o.y, o.z, o.yaw, () => { // stage at the origin, dance floor in front (+z)
    g.brush(hex('#A98A66'), { pat: PAT.wood }); g.box(0, -1.2, 9, w + 8, 1.25, 26, { skip: 'b' }); g.brush(hex('#2A2F33'), { pat: PAT.metal }); g.box(0, 0.05, 0, w, 1.0, D);
    g.brush(hex('#1d2226'), { gloss: 0.5 }); g.box(0, 0.06, 9.5, w * 0.8, 0.03, 9, { skip: 'b' }); for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { if ((i + j) % 2) continue; g.brush(mixc(o.c, o.c2, (i * 7 + j * 3) % 5 / 4), { glow: 0.45, pat: PAT.neon }); g.box((i - 2.5) * w * 0.128, 0.09, 6.1 + j * 1.7, w * 0.12, 0.012, 1.6, { skip: 'b' }); } // glowing floor
    // truss arch
    g.brush(hex('#9aa2a6'), { pat: PAT.metal, gloss: 0.4 }); const tr = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => { const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(2, Math.round(L / 0.9)); const O = Math.abs(by - ay) > Math.abs(bx - ax) ? [[0.18, 0], [-0.18, 0], [0, 0.18], [0, -0.18]] : [[0, 0.18], [0, -0.18], [0.18, 0], [-0.18, 0]]; const vert = Math.abs(by - ay) > Math.abs(bx - ax); const P = (t: number, k: number) => vert ? [ax + (bx - ax) * t + O[k][0], ay + (by - ay) * t, az + (bz - az) * t + O[k][1]] : [ax + (bx - ax) * t, ay + (by - ay) * t + O[k][0], az + (bz - az) * t + O[k][1]]; for (let k = 0; k < 4; k++) { const p = P(0, k), q = P(1, k); g.bar(p[0], p[1], p[2], q[0], q[1], q[2], 0.028, 4); } for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const p = P(i / n, k), q = P((i + 1) / n, (k + 2) % 4 === 0 ? 2 : (k + 1) % 4); g.bar(p[0], p[1], p[2], q[0], q[1], q[2], 0.014, 3); } };
    const hT = 7.2; for (const z of [3.8, -3.8]) { tr(-w / 2, 0.05, z, -w / 2, hT, z); tr(w / 2, 0.05, z, w / 2, hT, z); tr(-w / 2, hT, z, w / 2, hT, z); } tr(-w / 2, hT, -3.8, -w / 2, hT, 3.8); tr(w / 2, hT, -3.8, w / 2, hT, 3.8);
    g.brush(WHITE, { flut: 0.3 }); { const n = 10; for (let i = 0; i < n; i++) { const a = -w / 2 - 0.6 + (w + 1.2) * i / n, b = a + (w + 1.2) / n, y = (x: number) => hT + 0.35 + 1.5 * Math.cos(x / (w + 1.2) * Math.PI); g.quad([a, y(a), 4.3], [b, y(b), 4.3], [b, y(b) - 0.5, -4.3], [a, y(a) - 0.5, -4.3], true); } }
    // LED wall: bars of light, the sound made visible
    g.brush(hex('#14181b'), { gloss: 0.6 }); g.box(0, 1.6, -3.4, w * 0.82, 4.9, 0.2); for (let i = 0; i < 26; i++) { const h = 0.5 + 3.7 * Math.pow(Math.abs(Math.sin(i * 0.62 + seed) * Math.cos(i * 0.23)), 0.8); g.brush(mixc(o.c, o.c2, i / 25), { glow: 1.1, pat: PAT.neon }); g.box((i - 12.5) * w * 0.0305, 4.05 - h / 2, -3.27, w * 0.021, h, 0.03); }
    // DJ desk, stacks of speakers, moving heads
    g.brush(hex('#20262a'), { gloss: 0.4 }); g.box(0, 1.05, 0.2, 3.4, 1.0, 0.9); g.brush(o.c, { glow: 1.4, pat: PAT.neon }); g.box(0, 1.15, 0.67, 3.3, 0.07, 0.03); g.box(0, 1.88, 0.67, 3.3, 0.07, 0.03); g.brush(hex('#c9cdd0'), { gloss: 0.7 }); for (const x of [-0.75, 0.75]) g.cyl(x, 2.05, 0.2, 0.24, 0.05, 16); g.box(0, 2.05, 0.2, 0.6, 0.1, 0.5);
    for (const q of [-1, 1]) for (let k = 0; k < 3; k++) { g.brush(hex('#16191b'), { gloss: 0.2 }); g.box(q * (w / 2 + 1.1), 0.05 + k * 1.35, 2.6, 1.5, 1.3, 1.1); g.brush(hex('#3a4145'), { gloss: 0.5 }); for (const u of [-0.36, 0.36]) g.at(q * (w / 2 + 1.1) + u, 0.68 + k * 1.35, 3.16, 0, () => g.lathe(0, 0, 0, [0.3, 0, 0.26, 0.03, 0.08, -0.06, 0, -0.04], 14), Math.PI / 2); }
    g.brush(o.c2, { glow: 1.5, pat: PAT.neon }); g.box(0, hT - 0.32, 4.02, w * 0.96, 0.08, 0.05); for (const q of [-1, 1]) g.box(q * w / 2, 0.2, 4.05, 0.07, hT - 0.6, 0.05); g.box(0, 0.93, D / 2 + 0.02, w * 0.98, 0.07, 0.03);
    // the bar
    const bx = w / 2 + 2.2; g.brush(hex('#6b4a32'), { pat: PAT.wood }); g.box(bx, 0.05, 12, 0.9, 1.1, 6); g.brush(hex('#EDE6D8'), { gloss: 0.6 }); g.box(bx, 1.15, 12, 1.2, 0.07, 6.3); g.brush(o.c, { glow: 1.2, pat: PAT.neon }); g.box(bx - 0.47, 0.95, 12, 0.03, 0.07, 6); g.brush(hex('#D9B878'), { pat: PAT.thatch }); g.quad([bx - 1.7, 3.0, 15.6], [bx + 1.3, 3.5, 15.6], [bx + 1.3, 3.5, 8.4], [bx - 1.7, 3.0, 8.4], true); g.brush(hex('#6b4a32'), { pat: PAT.wood }); for (const z of [8.8, 15.2]) for (const x of [bx - 1.4, bx + 1.1]) g.box(x, 0, z, 0.13, 3.3, 0.13); g.box(bx + 1.1, 1.1, 12, 0.3, 0.05, 5.8); g.box(bx + 1.1, 1.65, 12, 0.3, 0.05, 5.8);
    for (let i = 0; i < 44; i++) { g.brush(([hex('#6FA86A'), hex('#C98A3A'), hex('#BFD8DE'), hex('#B8483A')] as RGB[])[i % 4], { gloss: 0.9, glow: 0.25 }); g.lathe(bx + 1.1, 1.15 + (i > 21 ? 0.55 : 0), 9.4 + (i % 22) * 0.245, [0.04, 0, 0.04, 0.2, 0.015, 0.26, 0.015, 0.34], 6); }
    for (let i = 0; i < 6; i++) { g.brush(STEEL, { gloss: 0.4 }); g.cyl(bx - 1.15, 0.05, 9.6 + i * 0.95, 0.03, 0.75, 6); g.brush(WHITE, { gloss: 0.4 }); g.cyl(bx - 1.15, 0.8, 9.6 + i * 0.95, 0.19, 0.06, 12); }
    for (let i = 0; i < 5; i++) { const x = -w / 2 - 2 + i * (w + 3) / 5, z = 17.6; g.brush(WHITE, { gloss: 0.3 }); g.box(x, 0.05, z, 2.0, 0.4, 0.8); g.box(x, 0.45, z + 0.38, 2.0, 0.42, 0.16); g.brush(mixc(o.c, WHITE, 0.35)); for (const q of [-0.6, 0.6]) g.box(x + q, 0.47, z + 0.2, 0.42, 0.34, 0.14); g.brush(hex('#E9E4D8'), { glow: 0.7 }); g.box(x, 0.05, z - 0.95, 0.5, 0.42, 0.5); }
    for (let k = 0; k < 5; k++) garland(g, [-w / 2 - 2.4, 4.6, 6 + k * 3], [w / 2 + 2.4, 4.6, 7.5 + k * 3], 0.8, 0.8); g.brush(STEEL); for (const q of [-1, 1]) for (let k = 0; k < 3; k++) g.cyl(q * (w / 2 + 2.4), 0, 6 + k * 6.6, 0.05, 4.8, 6);
    // white stretch tents either side
    for (const q of [-1, 1]) for (let k = 0; k < 2; k++) { const x = q * (w / 2 + 6.6), z = 4 + k * 7; g.brush(hex('#F5F1E7'), { flut: 0.35 }); const C = [[-2.7, 2.3, -2.7], [2.7, 2.3, -2.7], [2.7, 2.3, 2.7], [-2.7, 2.3, 2.7]]; g.at(x, 0, z, 0, () => { for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], m = [(a[0] + b[0]) / 2 * 0.86, 2.62, (a[2] + b[2]) / 2 * 0.86]; for (const [p, t] of [[a, m], [m, b]]) { const u = [p[0] * 0.42, 3.1, p[2] * 0.42], v = [t[0] * 0.42, 3.1, t[2] * 0.42]; g.quad(p, t, v, u, true); g.quad(u, v, [0, 4.4, 0], [0, 4.4, 0], true); } } g.brush(hex('#B99A6E'), { pat: PAT.wood }); g.cyl(0, 0, 0, 0.06, 4.4, 6); for (const c of C) g.bar(c[0], 0, c[2], c[0], 2.35, c[2], 0.045, 6); g.brush(WHITE); g.box(0, 0.1, -1.6, 3.6, 0.45, 0.9); g.brush(mixc(o.c, WHITE, 0.4)); g.box(0, 0.5, -2.0, 3.6, 0.4, 0.2); }); }
  }));
  s.letters((g) => g.at(o.x, o.y, o.z, o.yaw, () => g.at(0, 8.55, 4.5, 0, () => letters(g, o.key, Math.min(w * 0.9, 11), 0, o.c, 1.7))));
  for (let i = 0; i < 6; i++) { const a = (i - 2.5) * w * 0.17, p = loc(a, 3.8); s.jets.beam(p[0], o.y + 7.0, p[1], Math.sin(o.yaw) * 0.6 + a * 0.05 * Math.cos(o.yaw), i % 2 ? 0.9 : -0.35, Math.cos(o.yaw) * 0.6 - a * 0.05 * Math.sin(o.yaw), 26, r(), o.hue + i * 0.09); }
  const st = loc(0, 0); s.rect(st[0], st[1], o.yaw, w, D, o.y - 1, o.y + 1.05); s.surfaces.push({ ring: s.corners(...loc(0, 9), o.yaw, w + 8, 26), heightAt: () => o.y + 0.06, thickness: 1.3, tag: 'wood' }, { ring: s.corners(st[0], st[1], o.yaw, w, D), heightAt: () => o.y + 1.05, thickness: 1, tag: 'metal' });
  { const b = loc(w / 2 + 2.2, 12); s.rect(b[0], b[1], o.yaw, 1.1, 6.2, o.y, o.y + 1.2); }
  const col = (c: RGB) => (c[0] << 16) | (c[1] << 8) | c[2]; const l1 = loc(-w * 0.25, 7), l2 = loc(w * 0.25, 7), l3 = loc(0, 15), l4 = loc(w / 2 + 1.4, 12); s.lamps.push({ x: l1[0], y: o.y + 4.5, z: l1[1], kind: 'glow', color: col(o.c), range: 17, intensity: 1.3 }, { x: l2[0], y: o.y + 4.5, z: l2[1], kind: 'glow', color: col(o.c2), range: 17, intensity: 1.3 }, { x: l3[0], y: o.y + 4, z: l3[1], kind: 'bulb', color: 0xffcf96, range: 15, intensity: 0.8 }, { x: l4[0], y: o.y + 2.8, z: l4[1], kind: 'bulb', color: 0xffb870, range: 9, intensity: 0.9 });
  s.world((g) => g.at(o.x, o.y, o.z, o.yaw, () => { g.brush(WHITE); g.box(0, 7, 0, w, 1.6, 8); g.brush(hex('#A98A66')); g.box(0, -1, 9, w + 8, 1, 26); g.brush(o.c, { glow: 1.3, pat: PAT.neon }); g.box(0, 2, -3, w * 0.8, 4, 0.3); g.box(0, 8.8, 4.4, w * 0.7, 1.6, 0.2); for (const q of [-1, 1]) { g.brush(WHITE); g.lathe(q * (w / 2 + 6.6), 2.3, 7, [3.6, 0, 0, 2.2], 4); } }), s.low);
}

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const s = new Site(ctx, 'arcadia', 1850, 6540), ground = s.H; // the carpet lies one kerb above the road layer's paving
    s.H = (x, z) => { let on = false; for (let i = 1; i < AXIS.length && !on; i++) on = distToSegSq(x, z, AXIS[i - 1][0], AXIS[i - 1][1], AXIS[i][0], AXIS[i][1]).d2 < 8.41 ** 2; return ground(x, z) + (on ? 0.17 : 0); };
    const H = s.H, r = rngFor('arcadia'); const L1 = resample(AXIS, 4), h7 = (p: P2) => H(p[0], p[1]) + 0.07;
    let len = 0; const cum = AXIS.map((p, i) => (i ? (len += Math.hypot(p[0] - AXIS[i - 1][0], p[1] - AXIS[i - 1][1])) : 0));
    /** point at distance d, lateral o (left/+ = north-east) and yaw with +Z along the alley */
    const A = (d: number, o = 0) => { let i = 0; while (i < AXIS.length - 2 && d > cum[i + 1]) i++; const [ax, az] = AXIS[i], [bx, bz] = AXIS[i + 1], L = cum[i + 1] - cum[i], ux = (bx - ax) / L, uz = (bz - az) / L, t = d - cum[i]; return { x: ax + ux * t + uz * o, z: az + uz * t - ux * o, yaw: Math.atan2(ux, uz) }; };
    const Y = (d: number, o = 0) => { const p = A(d, o); return H(p.x, p.z); };

    // ── granite carpet
    await s.breathe();
    s.world((g) => { for (const [a, b, c] of [[-8.4, -7.2, GRAN2], [-7.2, -4.6, GRAN], [-4.6, -4.2, hex('#7A4E44')], [-4.2, 4.2, mixc(GRAN, WHITE, 0.25)], [4.2, 4.6, hex('#7A4E44')], [4.6, 7.2, GRAN], [7.2, 8.4, GRAN2]] as const) { g.brush(c, { pat: PAT.pave, gloss: 0.12 }); s.band(L1, a, b, h7, h7, g); } g.brush(hex('#A79D92'), { pat: PAT.stone, gloss: 0.1 }); for (const e of [-1, 1]) { const l = offset(L1, e * 8.4); for (let i = 0; i < l.length - 1; i++) { const p = l[i], q = l[i + 1], P = [p[0], h7(p), p[1]], Q = [q[0], h7(q), q[1]]; g.quad([P[0], P[1] - 0.5, P[2]], [Q[0], Q[1] - 0.5, Q[2]], Q, P, true); } } });
    s.floor(s.bandRing(L1, -8.4, 8.4), (x, z) => ground(x, z) + 0.24, 0.5);

    // ── entrance: the white arch with the name
    await s.breathe();
    { const p = A(3), y = H(p.x, p.z) - 0.05, yaw = p.yaw + Math.PI, hw = 6.6;
      s.world((g) => g.at(p.x, y, p.z, yaw, () => {
        for (const q of [-1, 1]) { g.brush(CREAM, { pat: PAT.stone }); g.box(q * hw, -0.5, 0, 3.4, 1.4, 2.6, { ao: 0.25 }); g.brush(WHITE, { pat: PAT.plaster }); g.box(q * hw, 0.9, 0, 3.6, 0.14, 2.8); g.box(q * hw, 1.04, 0, 1.3, 5.6, 1.3); for (const x of [-1.15, 1.15]) for (const z of [-0.8, 0.8]) g.lathe(q * hw + x, 1.04, z, [0.36, 0, 0.36, 0.1, 0.4, 0.16, 0.36, 0.24, 0.29, 0.3, 0.3, 2.2, 0.25, 5.0, 0.3, 5.08, 0.27, 5.14, 0.38, 5.36, 0.42, 5.38, 0.42, 5.6], 20); g.box(q * hw, 6.64, 0, 3.7, 0.5, 2.8); g.box(q * hw, 7.14, 0, 3.4, 0.6, 2.5); g.box(q * hw, 7.74, 0, 4.0, 0.2, 3.1); g.lathe(q * hw, 7.94, 0, [0.5, 0, 0.35, 0.15, 0.2, 0.4, 0.62, 0.9, 0.72, 1.05, 0.6, 1.05, 0, 0.95], 18); g.brush(hex('#567a42'), { pat: PAT.thatch }); g.sphere(q * hw, 9.15, 0, 0.55, 9, 6, 0.7); }
        g.brush(WHITE, { pat: PAT.plaster }); const n = 18, R = hw - 1.6; for (let i = 0; i < n; i++) { const a0 = Math.PI * i / n, a1 = Math.PI * (i + 1) / n, P = (a: number, k: number, z: number) => [Math.cos(a) * (R + k), 6.7 + Math.sin(a) * (R + k) * 0.52, z]; g.quad(P(a0, 0, 0.55), P(a0, 0.85, 0.55), P(a1, 0.85, 0.55), P(a1, 0, 0.55)); g.quad(P(a1, 0, -0.55), P(a1, 0.85, -0.55), P(a0, 0.85, -0.55), P(a0, 0, -0.55)); g.quad(P(a0, 0.85, 0.55), P(a0, 0.85, -0.55), P(a1, 0.85, -0.55), P(a1, 0.85, 0.55)); g.quad(P(a1, 0, 0.55), P(a1, 0, -0.55), P(a0, 0, -0.55), P(a0, 0, 0.55)); }
        g.brush(WARM, { glow: 1.6, pat: PAT.bulbs }); for (let i = 0; i <= 40; i++) { const a = Math.PI * i / 40; for (const z of [0.58, -0.58]) g.sphere(Math.cos(a) * (R + 0.42), 6.7 + Math.sin(a) * (R + 0.42) * 0.52, z, 0.07, 5, 3); }
      }));
      s.letters((g) => { for (const q of [0, Math.PI]) g.at(p.x, y, p.z, yaw + q, () => g.at(0, 0, 0.4, 0, () => letters(g, 'cut:arkadia', 9.6, 9.95, hex('#FFE2A8'), 1.4))); });
      const c = (a: number): P2 => [p.x + a * Math.cos(yaw), p.z - a * Math.sin(yaw)]; for (const q of [-1, 1]) { const k = c(q * hw); s.rect(k[0], k[1], yaw, 3.4, 2.6, y - 1, y + 8); s.lamps.push({ x: k[0], y: y + 5.5, z: k[1], kind: 'bulb', color: 0xffcf96, range: 17, intensity: 1 }); }
      s.world((g) => g.at(p.x, y, p.z, yaw, () => { g.brush(WHITE); for (const q of [-1, 1]) g.box(q * hw, 0, 0, 3.4, 8, 2.6); g.box(0, 8.2, 0, 10, 1, 1.1); g.brush(hex('#FFE2A8'), { glow: 1.2 }); g.box(0, 10, 0.4, 9, 1.4, 0.2); }), s.low); }

    // ── the two big basins of the upper square
    await s.breathe();
    ([['w387836791', 9, 0.05], ['w387836790', 16, 0.5]] as const).forEach(([id, n, hue], bi) => { const ring = outer(id); if (!ring.length) return; let y = -1e9; for (let i = 0; i < ring.length; i += 2) y = Math.max(y, H(ring[i], ring[i + 1])); y += 0.22; const c = ringCentroid(ring);
      s.pool(ring, y, { rim: hex('#E3D9C6'), rimW: 0.55, h: 1.7 }); s.statics.push({ kind: 'poly', ring, y0: y - 2, y1: y + 0.15, tag: 'landmark' });
      for (let i = 0; i < n; i++) { const a = i / n * 6.2832, k = bi ? 6.5 : 3.6, x = c.x + Math.cos(a) * k, z = c.z + Math.sin(a) * k; if (pointInRing(x, z, ring)) s.jets.arc(x, y, z, (c.x - x) * 0.82, (c.z - z) * 0.82, 2.2, 0.06, i / n, hue + i * 0.02); } for (let i = 0; i < 7; i++) { const a = i * 0.8976, k = i ? 1.5 : 0; s.jets.jet(c.x + Math.cos(a) * k, y, c.z + Math.sin(a) * k, i ? 3.2 : 6.5, i ? 0.12 : 0.22, i / 7, hue + 0.2); }
      s.world((g) => { g.at(c.x, y - 0.3, c.z, 0, () => { g.brush(hex('#E3D9C6'), { pat: PAT.plaster }); g.lathe(0, 0, 0, [0.9, 0, 0.8, 0.3, 0.35, 0.45, 0.3, 0.9, 1.3, 1.25, 1.4, 1.35, 1.2, 1.35, 0, 1.15], 24); }); });
      s.lamps.push({ x: c.x, y: y + 1.4, z: c.z, kind: 'glow', color: bi ? 0x7fd0ff : 0xff9fd0, range: 16, intensity: 1.3 }); });

    // ── down the middle: chains of stepped basins, dancing water
    await s.breathe();
    const secs: number[] = []; for (let d = 128; d < len - 26; d += 25) secs.push(d);
    for (const [si, d0] of secs.entries()) { await s.breathe(); for (let k = 0; k < 3; k++) { const a = d0 + k * 5.7, b = a + 5.45, w = 1.55, y = Math.max(Y(a), Y(b)) + 0.4; const q = [A(a, w), A(b, w), A(b, -w), A(a, -w)], ring = q.flatMap((p) => [p.x, p.z]); s.pool(ring, y, { rim: k % 2 ? hex('#DDD2BF') : hex('#E6DCCA'), rimW: 0.36, h: 1.0 }); s.statics.push({ kind: 'poly', ring, y0: y - 1.2, y1: y + 0.15, tag: 'landmark' });
        const hue = si * 0.11 + k * 0.04; for (let j = 0; j < 3; j++) { const p = A(a + 0.95 + j * 1.75); s.jets.jet(p.x, y, p.z, 2.1 + (j === 1 ? 0.9 : 0), 0.1, si * 0.13 + k * 0.33 + j * 0.11, hue); for (const e of [-1, 1]) { const f = A(a + 0.95 + j * 1.75, e * 1.35); s.jets.arc(f.x, y, f.z, (p.x - f.x) * 0.95, (p.z - f.z) * 0.95, 0.8, 0.035, j * 0.2, hue + 0.1); } } }
      const m = A(d0 + 8.5); s.lamps.push({ x: m.x, y: H(m.x, m.z) + 1.6, z: m.z, kind: 'glow', color: [0x7fd0ff, 0xff9fd8, 0x9fffd0, 0xc6a0ff, 0xffd08a][si % 5], range: 11, intensity: 1.1 });
      const p = A(d0 + 20.8); s.palm(p.x, H(p.x, p.z), p.z, 4.4 + (si % 3) * 0.6, si + 3); s.statics.push({ kind: 'circle', x: p.x, z: p.z, r: 0.55, y0: H(p.x, p.z), y1: H(p.x, p.z) + 3, tag: 'prop' }); }

    // ── palms, lamps, benches, light arches, zigzag garlands
    await s.breathe();
    const mast = (d: number, o: number) => { const p = A(d, o); return [p.x, H(p.x, p.z) + 5.2, p.z]; };
    for (let i = 0, d = 30; d < len - 8; d += 12.5, i++) { await s.breathe(); s.world((g) => { for (const e of [-1, 1]) { const o = e * 6.6, p = A(d, o), y = H(p.x, p.z);
          g.brush(hex('#26332F'), { gloss: 0.35 }); g.lathe(p.x, y, p.z, [0.24, 0, 0.24, 0.12, 0.14, 0.24, 0.1, 0.7, 0.07, 0.8, 0.05, 5.3, 0.08, 5.36, 0, 5.44], 9); g.at(p.x, y, p.z, p.yaw + (e > 0 ? -Math.PI / 2 : Math.PI / 2), () => { g.tube([[0, 4.2, 0], [0, 4.55, 0.35], [0, 4.4, 0.75]], 0.026, 5); g.brush(hex('#FFDDA6'), { glow: 1.5, gloss: 0.3 }); g.sphere(0, 4.22, 0.76, 0.19, 10, 7); }); s.statics.push({ kind: 'circle', x: p.x, z: p.z, r: 0.14, y0: y, y1: y + 5, tag: 'prop' }); const w = A(d, e * 5.8); if (i % 2 === (e > 0 ? 0 : 1)) s.lamps.push({ x: w.x, y: y + 4.1, z: w.z, kind: 'bulb', color: 0xffc98a, range: 15, intensity: 0.9 });
          const q = A(d + 6.2, e * 4.1), qy = H(q.x, q.z); if (i % 2) { s.palm(q.x, qy, q.z, 3 + ((i + (e > 0 ? 1 : 0)) % 3) * 0.5, i * 2 + e); s.statics.push({ kind: 'circle', x: q.x, z: q.z, r: 0.55, y0: qy, y1: qy + 2, tag: 'prop' }); } else s.prop('tBench', q.x, q.z, q.yaw + e * Math.PI / 2 + Math.PI, 0, 0, qy); if (i % 4 === 1) { const u = A(d + 8.3, e * 4.2); s.prop('urn', u.x, u.z); } }
        if (d + 12.5 < len - 8) { const e = i % 2 ? 1 : -1; garland(g, mast(d, e * 6.6), mast(d + 12.5, -e * 6.6), 0.75); garland(g, mast(d, 6.6), mast(d + 12.5, 6.6), 0.5, 0.8); garland(g, mast(d, -6.6), mast(d + 12.5, -6.6), 0.5, 0.8); }
        if (i % 4 === 2) { const p2 = A(d + 6.2), y = H(p2.x, p2.z); g.at(p2.x, y, p2.z, p2.yaw, () => { const pts: number[][] = []; for (let k = 0; k <= 20; k++) { const t = Math.PI * k / 20; pts.push([Math.cos(t) * 7.1, 0.2 + Math.pow(Math.sin(t), 0.62) * 7.6, 0]); } g.brush(WHITE, { gloss: 0.4 }); for (const z of [-0.2, 0.2]) g.tube(pts.map((q) => [q[0], q[1], z]), 0.045, 6); for (let k = 0; k <= 20; k++) g.bar(pts[k][0], pts[k][1], -0.2, pts[k][0], pts[k][1], 0.2, 0.02, 4); g.brush(i % 8 === 2 ? hex('#FFE3AE') : hex('#A9D8FF'), { glow: 1.7, pat: PAT.bulbs }); for (let k = 1; k < 60; k++) { const f = k / 60 * 20, a = Math.floor(f), t = f - a, P = pts[a], Q = pts[Math.min(20, a + 1)]; g.sphere(P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t, k % 2 ? 0.25 : -0.25, 0.065, 5, 3); } }); }
      }); }
    await s.breathe(); s.world((g) => {
      // café tables outside the rows
      for (let d = 72; d < 300; d += 15.5) { const p = A(d, d < 205 ? 7.6 : -7.6), y = H(p.x, p.z); g.at(p.x, y + 0.05, p.z, r() * 3, () => { table(g, hex('#EDE6D8'), true, true); const c = ([hex('#E9E4DA'), hex('#7FA9BF'), hex('#C96A4A')] as RGB[])[Math.floor(r() * 3)]; for (const a of [0.3, 2.4, 4.4]) g.at(Math.sin(a) * 0.75, 0, Math.cos(a) * 0.75, a + Math.PI, () => chair(g, c)); }); if (r() < 0.6) s.prop('parasol', p.x + 0.7, p.z, 0, 20 + Math.floor(r() * 8), 25, y); }
    });
    await s.breathe(); for (const [n, d, o] of [['corn', 47, 5], ['barrel', 60, -5.4], ['corn', 214, 5.4], ['chalk1', 66, 5.6], ['chalk2', 150, -5.6], ['fridge', 232, 6.6], ['chalk4', 330, 5.4], ['barrel', 345, 5.6]] as const) { const p = A(d, o); s.prop(n, p.x, p.z, p.yaw + (o > 0 ? -1 : 1) * Math.PI / 2, 60, 61); }

    // ── carousel on the free side of the alley (turns)
    await s.breathe();
    const cp = A(262, 15.5); let cy = -1e9; for (let i = 0; i < 8; i++) cy = Math.max(cy, H(cp.x + Math.cos(i * 0.785) * 5, cp.z + Math.sin(i * 0.785) * 5)); cy += 0.1; const spin = new Geo();
    s.world((g) => { g.brush(hex('#C9BFAE'), { pat: PAT.stone }); g.cyl(cp.x, cy - 3.2, cp.z, 5.4, 3.2, 36); }); s.floor(Array.from({ length: 20 }, (_, i) => [cp.x + Math.cos(i * 0.314) * 5.4, cp.z + Math.sin(i * 0.314) * 5.4]).flat(), cy, 3); s.statics.push({ kind: 'circle', x: cp.x, z: cp.z, r: 4.6, y0: cy, y1: cy + 5, tag: 'landmark' });
    { const g = spin; g.brush(hex('#B08E66'), { pat: PAT.wood }); g.cyl(0, 0.15, 0, 4.5, 0.2, 36); g.brush(hex('#F1E6C8'), { gloss: 0.3 }); g.cyl(0, 0.35, 0, 0.9, 3.7, 16); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832, b = (i + 1) / 16 * 6.2832; g.brush(i % 2 ? hex('#C2392E') : hex('#F3EAD2'), { gloss: 0.3 }); g.quad([Math.cos(b) * 4.7, 3.9, Math.sin(b) * 4.7], [Math.cos(a) * 4.7, 3.9, Math.sin(a) * 4.7], [0, 5.6, 0], [0, 5.6, 0], true); g.quad([Math.cos(b) * 4.7, 3.45, Math.sin(b) * 4.7], [Math.cos(a) * 4.7, 3.45, Math.sin(a) * 4.7], [Math.cos(a) * 4.7, 3.95, Math.sin(a) * 4.7], [Math.cos(b) * 4.7, 3.95, Math.sin(b) * 4.7], true); g.brush(WARM, { glow: 1.6, pat: PAT.bulbs }); for (const t of [0, 0.5]) g.sphere(Math.cos(a + t * 0.39) * 4.76, 3.5, Math.sin(a + t * 0.39) * 4.76, 0.08, 6, 4); }
      const HC = [hex('#F1EDE2'), hex('#7A4E34'), hex('#3A3634'), hex('#D9A66A')]; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, R = i % 2 ? 3.6 : 2.4, up = 0.95 + 0.25 * Math.sin(i * 2.1); g.brush(hex('#D9B23A'), { gloss: 0.7 }); g.cyl(Math.cos(a) * R, 0.35, Math.sin(a) * R, 0.028, 3.5, 6); g.at(Math.cos(a) * R, up, Math.sin(a) * R, -a, () => { g.brush(HC[i % 4], { gloss: 0.4 }); g.tube([[0, 0.25, -0.5], [0, 0.3, -0.2], [0, 0.27, 0.15], [0, 0.32, 0.42]], (t) => 0.17 + 0.05 * Math.sin(t * 6.28), 10); g.tube([[0, 0.35, 0.4], [0, 0.7, 0.62], [0, 0.86, 0.7]], (t) => 0.13 - 0.04 * t, 8); g.tube([[0, 0.9, 0.64], [0, 0.8, 0.86], [0, 0.72, 0.98]], (t) => 0.1 - 0.04 * t, 8); for (const [x, z, f] of [[-0.1, 0.4, 0.35], [0.1, 0.4, 0.1], [-0.1, -0.42, -0.3], [0.1, -0.42, -0.05]]) g.tube([[x, 0.2, z], [x, -0.15, z + f * 0.6], [x, -0.42, z + f * 0.2]], 0.045, 6); g.brush(hex('#C2392E'), { gloss: 0.4 }); g.box(0, 0.44, -0.05, 0.3, 0.08, 0.4); g.brush(hex('#EDE0C0')); g.tube([[0, 0.35, -0.5], [0, 0.15, -0.72], [0, -0.15, -0.74]], (t) => 0.07 - 0.05 * t, 6); }); } }
    await s.breathe(); const car = toMesh(ctx, spin, { x: cp.x, y: cy, z: cp.z }); car.castShadow = false; car.userData.moving = true; s.group.add(car);
    { const g = new Geo(); g.brush(WHITE); g.lathe(0, 0, 0, [4.6, 3.85, 0, 5.2], 12); g.cyl(0, 0, 0, 0.9, 3.9, 8); const sh = toMesh(ctx, g, { x: cp.x, y: cy, z: cp.z }); sh.userData.shadow = 'proxy'; s.group.add(sh); } s.lamps.push({ x: cp.x, y: cy + 3.2, z: cp.z, kind: 'bulb', color: 0xffcf96, range: 14, intensity: 1.2 });

    // ── bottom: round terrace over the beach and the wide stairs
    await s.breathe();
    const E = A(len + 6), dx = 0.848, dz = 0.53, yaw = Math.atan2(dx, dz), ty = 5.42, R0 = 9.5, W0 = 13, n = 18, t = 0.43, y1 = 2.42, rise = (ty - y1) / n; const o0 = { x: E.x, z: E.z }, K = (a: number, b: number): P2 => [o0.x + a * Math.cos(yaw) + b * Math.sin(yaw), o0.z - a * Math.sin(yaw) + b * Math.cos(yaw)];
    s.world((g) => g.at(o0.x, 0, o0.z, yaw, () => {
      g.brush(hex('#D9CFBC'), { pat: PAT.stone }); g.cyl(0, 1.2, 0, R0, ty - 1.2, 48); g.brush(hex('#8E8580'), { pat: PAT.pave }); g.lathe(0, ty + 0.006, 0, [R0 * 0.62, 0, R0 * 0.5, 0.004], 48); g.brush(hex('#7A4E44'), { pat: PAT.pave }); g.lathe(0, ty + 0.006, 0, [R0 * 0.3, 0, 0, 0.004], 32);
      const z0 = Math.sqrt(R0 * R0 - W0 * W0 / 4); g.brush(hex('#D9CFBC'), { pat: PAT.stone }); g.box(0, 1.2, z0 / 2 + 0.2, W0, ty - 1.2, z0 + 0.4); for (let i = 0; i < n; i++) g.box(0, ty - (i + 1) * rise - 1.2, z0 + 0.4 + (i + 0.5) * t, W0, 1.2, t + 0.02, { skip: 'b' }); g.brush(hex('#F0E8D8')); for (let i = 0; i < n; i++) g.box(0, ty - (i + 1) * rise, z0 + 0.4 + (i + 1) * t - 0.04, W0, 0.01, 0.05, { skip: 'b' });
      for (const q of [-1, 1]) { g.brush(CREAM, { pat: PAT.plaster }); g.box(q * (W0 / 2 + 0.5), 1, z0 + 0.4 + n * t / 2, 1.0, ty - 1 + 0.25, n * t + 0.9); g.lathe(q * (W0 / 2 + 0.5), ty + 0.25, z0 + n * t, [0.42, 0, 0.35, 0.1, 0.2, 0.3, 0.55, 0.75, 0.62, 0.9, 0.5, 0.9, 0, 0.8], 16); }
      for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832, x = Math.sin(a) * (R0 - 0.3), z = Math.cos(a) * (R0 - 0.3); if ((z > 0 && Math.abs(x) < W0 / 2 + 0.4) || (z < 0 && Math.abs(x) < 6.2)) continue; g.at(x, ty, z, a, () => { g.brush(CREAM, { pat: PAT.plaster }); g.box(0, 0, 0, 1.5, 0.14, 0.4); g.box(0, 0.86, 0, 1.52, 0.13, 0.36); for (const u of [-0.55, -0.18, 0.18, 0.55]) g.lathe(u, 0.14, 0, [0.085, 0, 0.05, 0.1, 0.095, 0.28, 0.05, 0.52, 0.075, 0.66, 0.075, 0.72], 8); if (i % 5 === 0) g.box(0, 0, 0, 0.45, 1.1, 0.45); }); }
    }));
    { const z0 = Math.sqrt(R0 * R0 - W0 * W0 / 4) + 0.4, ring: number[] = []; for (let i = 0; i < 32; i++) ring.push(o0.x + Math.cos(i * 0.19635) * R0, o0.z + Math.sin(i * 0.19635) * R0); s.floor(ring, ty, 3); s.floor([...K(-W0 / 2, 2), ...K(W0 / 2, 2), ...K(W0 / 2, z0 + n * t), ...K(-W0 / 2, z0 + n * t)], (x, z) => { const b = (x - o0.x) * Math.sin(yaw) + (z - o0.z) * Math.cos(yaw); return ty - Math.min(n, Math.max(0, Math.ceil((b - z0) / t))) * rise; }, 1.2); for (const q of [-7.4, 7.4]) { const p = K(q, 2.8); s.prop('lantern', p[0], p[1], 0, 0, 0, ty); } s.jets.jet(o0.x, ty + 0.02, o0.z, 4.2, 0.2, 0.3, 0.55); for (let i = 0; i < 10; i++) { const a = i * 0.6283; s.jets.jet(o0.x + Math.cos(a) * 2.2, ty + 0.02, o0.z + Math.sin(a) * 2.2, 1.7, 0.09, i / 10, 0.5 + i * 0.05); } s.lamps.push({ x: o0.x, y: ty + 1.5, z: o0.z, kind: 'glow', color: 0x8fd6ff, range: 14, intensity: 1.2 }); }

    // ── clubs (names invented)
    await s.breathe();
    const clubs: Club[] = [
      { key: 'cut:hvylya', x: 1973, z: 6652, yaw: 0.75, y: 2.75, c: hex('#FF4FA0'), c2: hex('#4FB8FF'), hue: 0.85, w: 13 },
      { key: 'cut:meduza', x: 2046, z: 6572, yaw: 1.15, y: 3.1, c: hex('#7A5CFF'), c2: hex('#3FF0D0'), hue: 0.5, w: 12 },
      { key: 'cut:bryz', x: 2084, z: 6437, yaw: 1.75, y: 3.0, c: hex('#FF5A3C'), c2: hex('#FFC23C'), hue: 0.05, w: 12 },
      { key: 'cut:mayak', x: 1949, z: 6708, yaw: 1.0, y: 3.2, c: hex('#3FD0FF'), c2: hex('#B8FF6A'), hue: 0.35, w: 9 },
    ]; for (const [i, c] of clubs.entries()) { await s.breathe(); await club(s, c, i + 1); }
    for (const id of ['w505747168', 'w505747169', 'w505747171', 'w532547332', 'w532547330', 'w532547334', 'w532547333', 'w524675103', 'w524675099', 'r21416844']) { const ring = outer(id); if (ring.length < 6) continue; let y = -1e9; for (let i = 0; i < ring.length; i += 2) y = Math.max(y, H(ring[i], ring[i + 1])); const aqua = /524675|21416/.test(id); if (aqua) { const v = pairs(ring).map((p) => H(p[0], p[1])).sort((a, b) => a - b); y = v[Math.floor(v.length * 0.8)]; } y += 0.3; s.pool(ring, y, { rimW: 0.5, h: aqua ? 4 : 1.6 }); if (!aqua) { const c = ringCentroid(ring); s.lamps.push({ x: c.x, y: y + 1, z: c.z, kind: 'glow', color: 0x6fd8ff, range: 13, intensity: 1 }); s.surfaces.push({ ring, heightAt: () => y - 0.05, thickness: 1.5, tag: 'water' }); let L = 0; const P = pairs([...ring, ring[0], ring[1]]); for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 3.2) { L = 0; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, k = Math.hypot(mx - c.x, mz - c.z), x = mx + (mx - c.x) / k * 1.9, z = mz + (mz - c.z) / k * 1.9; if (clubs.some((q) => Math.hypot(q.x + Math.sin(q.yaw) * 8 - x, q.z + Math.cos(q.yaw) * 8 - z) < 15)) continue; s.prop('lounger', x, z, Math.atan2(x - c.x, z - c.z), 25, 25); } } } }

    // ── aquapark: towers and coloured slides over the roofs of the cafés
    await s.breathe();
    s.world((g) => {
      const tower = (x: number, z: number, h: number, c: RGB) => { const y = H(x, z); g.brush(hex('#C9CFCE'), { pat: PAT.metal, gloss: 0.3 }); for (const p of [-1, 1]) for (const q of [-1, 1]) g.cyl(x + p * 1.9, y - 1, z + q * 1.9, 0.14, h + 4, 8); for (let k = 1; k * 3 <= h + 0.1; k++) { g.brush(hex('#8c9a9c'), { pat: PAT.metal }); g.box(x, y + k * 3 - 0.15, z, 4.6, 0.15, 4.6); g.brush(c, { gloss: 0.4 }); for (const e of [-1, 1]) { g.box(x + e * 2.25, y + k * 3 + 0.5, z, 0.05, 0.5, 4.5); g.box(x, y + k * 3 + 0.5, z + e * 2.25, 4.5, 0.5, 0.05); } } for (let k = 0; k * 3 < h; k++) { g.brush(hex('#aab3b4'), { pat: PAT.metal }); for (let i = 0; i < 14; i++) g.box(x + (k % 2 ? 1 : -1) * 3, y + k * 3 + i * 0.214, z - 1.7 + (k % 2 ? 13 - i : i) * 0.26, 1.1, 0.05, 0.28); } g.brush(c, { gloss: 0.4 }); g.lathe(x, y + h + 2.8, z, [3.6, 0, 3.5, 0.12, 1.6, 1.0, 0, 2.2], 4); return y + h; };
      const slide = (x: number, y: number, z: number, ex: number, ez: number, turns: number, R: number, c: RGB, a0: number, open: boolean) => { const ey = H(ex, ez) + 0.8, pts: number[][] = [], N = Math.round(26 + turns * 26); for (let i = 0; i <= N; i++) { const q = i / N, a = a0 + q * turns * 6.2832, k = R * Math.sin(Math.PI * q); pts.push([x + (ex - x) * q + Math.cos(a) * k, y + (ey - y) * Math.pow(q, 0.92), z + (ez - z) * q + Math.sin(a) * k]); } g.brush(c, { gloss: 0.65 }); g.tube(pts, open ? 0.55 : 0.68, 9); g.brush(mixc(c, WHITE, 0.6), { gloss: 0.5 }); for (let i = 4; i < N; i += 7) { const p = pts[i]; g.brush(hex('#C9CFCE'), { gloss: 0.3 }); const yy = H(p[0], p[2]); if (p[1] - yy > 1.6) g.cyl(p[0], yy, p[2], 0.08, p[1] - yy - 0.5, 6); } };
      const t1 = tower(1808, 6574, 12, hex('#2F7FB8')), t2 = tower(1768, 6563, 9, hex('#D9702E'));
      const C6 = ['#E2B32F', '#C2392E', '#2C8FB8', '#58A64A', '#D9702E', '#7A5AA8'].map(hex); slide(1808, t1 + 0.6, 6571, 1836, 6585, 2.2, 5.5, C6[0], 0, false); slide(1810, t1 + 0.6, 6574, 1846, 6603, 1.4, 7, C6[1], 2, false); slide(1808, t1 - 2.4, 6577, 1838, 6598, 2.6, 4.2, C6[2], 4, true); slide(1766, t2 + 0.6, 6563, 1742, 6548, 1.6, 5, C6[3], 1, false); slide(1768, t2 + 0.6, 6560, 1748, 6541, 0.8, 4, C6[4], 3, true); slide(1770, t2 - 2.4, 6562, 1778, 6549, 1.8, 4, C6[5], 5, true);
    });
    s.lamps.push({ x: 1808, y: H(1808, 6574) + 13, z: 6574, kind: 'sign', color: 0xbfe6ff, range: 22, intensity: 1 });
    s.letters((g) => { const y = H(1830, 6552); g.at(1826, y + 5.4, 6566, -2.58 + Math.PI, () => { letters(g, 'cut:akva', 9, 0, hex('#5FD0FF'), 1.4); }); g.at(1826, y + 5.4, 6566, -2.58, () => { letters(g, 'cut:akva', 9, 0, hex('#5FD0FF'), 1.4); }); });

    // ── far version of the alley: a ribbon of light
    await s.breathe();
    s.world((g) => { g.brush(GRAN, { pat: PAT.pave }); s.band(resample(AXIS, 16), -8, 8, h7, h7, g); g.brush(hex('#59bfc9'), { glow: 0.6 }); secs.forEach((d) => { const p = A(d + 8.5); g.box(p.x, H(p.x, p.z) - 0.2, p.z, 3, 0.8, 16, { yaw: p.yaw }); }); g.brush(WARM, { glow: 1.6, pat: PAT.bulbs }); for (let d = 30; d < len - 8; d += 6.2) for (const e of [-6.6, 0, 6.6]) { const p = A(d, e); g.sphere(p.x, H(p.x, p.z) + 4.7, p.z, 0.16, 4, 3); } g.brush(hex('#5f7f48')); for (let d = 36; d < len; d += 12.5) for (const e of [-4, 4]) { const p = A(d, e); g.sphere(p.x, H(p.x, p.z) + 4, p.z, 1.1, 5, 3, 0.6); } const c = [['#E2B32F', 1822, 6578], ['#C2392E', 1828, 6590], ['#58A64A', 1754, 6555]] as const; for (const [k, x, z] of c) { g.brush(hex(k)); g.cyl(x, H(x, z), z, 4, 7, 7, 2.5); } }, s.low);
    void sign; void THREE;
    let a = 0; return await s.finish((dt) => { a += dt * 0.55; car.rotation.y = -a; });
  },
};
export default mod;
