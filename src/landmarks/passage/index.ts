// Одеський Пасаж (Л. Влодек, 1898–1900): a four-storey block with an L-shaped glass-roofed arcade you can walk through,
// Дерибасівська 33 → Преображенська 34. The plan (outline, gallery, courtyard, both entrances) is the OSM relation r2181453.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { LightsApi } from '@/systems/atmosphere/api';
import type { TexturesApi, SignTex } from '@/systems/textures/api';
import { Frame, Mason, PROFILES, defineMaterial, disposeTree, placement, stats, type LandmarkModule } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { loadSculptures, sculptMaterial } from '../opera/index';
import { newSpots, put } from '../opera/facade';
import { bench } from '../opera/garden';
import { front, type FrontStyle } from './facade';

defineMaterial('mosaic', { tex: ['marble', 'paving_tiles'], roughness: 0.34, normalScale: 0.3 });
// local frame: +z = Дерибасівська (north), +x = Преображенська (west), origin = the street corner
const OUT = [0, 0, -62.69, 0, -62.75, -19.53, -58.03, -19.53, -58.09, -67.25, -63.96, -67.25, -63.99, -79.9, 0.03, -80];
const YARD = [-23.86, -44.38, -23.81, -15.58, -29.61, -15.56, -29.6, -13.02, -12.08, -13.06, -12.13, -41.82, -15.5, -41.81, -15.5, -44.41];
const X0 = -44.3, X1 = -33.62, Z0 = -13.03, Z1 = -56.45, Z2 = -67.3, XW = -14.05, CX = (X0 + X1) / 2, CZ = (Z1 + Z2) / 2, PW = 5.2, ROOF = 19;
const GAL = [X0, Z0, X1, Z0, X1, Z1, XW, Z1, XW, Z2, X0, Z2];
const STREET: FrontStyle = { base: 0xd8c39b, wall: 0xe9d6a8, trim: 0xf3ead6, frame: 0x6a4a33, shop: 0x4a2f20, lv: [5.5, 10, 14.2, 17.8], cornice: ROOF };
const INNER: FrontStyle = { base: 0xeadfc6, wall: 0xf0e2bd, trim: 0xfbf5e8, frame: 0x7a5a40, shop: 0x5a2f22, lv: [5.5, 10, 14.2, 17.8], cornice: ROOF, inner: true };

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const f0 = new Frame(-626.682, 0, 404.259, 5.84), Tl = (x: number, z: number) => { const p = f0.toWorld(x, z); return ctx.terrain.heightAt(p.x, p.z); };
    let y0 = -1e9; for (const z of [2, Z0, -30, Z1, Z2]) y0 = Math.max(y0, Tl(X1, z), Tl(CX, z)); y0 += 0.2;
    const f = new Frame(f0.x, y0, f0.z, 5.84), rise = Tl(0.6, CZ) + 0.12 - y0, FL = (x: number) => (x <= X1 ? 0 : (rise * (x - X1)) / -X1), rng = rngFor('passage'), sp = newSpots(), object = new THREE.Group();
    const b = new Mason('stone', INNER.trim), S = (x: number, z: number, ry: number) => placement({ x, z, ry }), H = Math.PI / 2;
    // street fronts and gallery fronts
    front(b, sp, S(-31.35, 0, 0), STREET, { L: 62.7, bays: 15, portal: { x: CX + 31.35, w: PW, h: 8.6 }, ground: (x) => Tl(x - 31.35, 1) - y0, balconies: (i) => i % 4 === 1 || i === 14 }, rng);
    await new Promise((r) => setTimeout(r));
    front(b, sp, S(0, -40, H), STREET, { L: 80, bays: 19, portal: { x: -40 - CZ, w: PW, h: 8.6 + rise }, ground: () => Tl(1, -40) - y0, balconies: (i) => i % 4 === 2 || i === 0 }, rng);
    await new Promise((r) => setTimeout(r));
    front(b, sp, S(X1, (Z0 + Z1) / 2, -H), INNER, { L: Z0 - Z1, bays: 10, balconies: (i) => i % 3 === 1 }, rng);
    await new Promise((r) => setTimeout(r));
    front(b, sp, S(X0, (Z0 + Z2) / 2, H), INNER, { L: Z0 - Z2, bays: 13, balconies: (i) => i % 3 === 1 }, rng);
    await new Promise((r) => setTimeout(r));
    front(b, sp, S((X0 + XW) / 2, Z2, 0), INNER, { L: XW - X0, bays: 7, ground: (x) => FL(x + (X0 + XW) / 2), balconies: (i) => i % 3 === 1 }, rng);
    front(b, sp, S((X1 + XW) / 2, Z1, Math.PI), INNER, { L: XW - X1, bays: 5, ground: (x) => FL((X1 + XW) / 2 - x), balconies: (i) => i === 2 }, rng);
    front(b, sp, S(CX, Z0, Math.PI), INNER, { L: X1 - X0, bays: 3, portal: { x: 0, w: PW, h: 8.6 } }, rng);
    front(b, sp, S(XW, CZ, -H), INNER, { L: Z1 - Z2, bays: 3, portal: { x: 0, w: PW, h: 8.6 + rise } }, rng);
    await new Promise((r) => setTimeout(r));
    object.add(b.build(ctx, { frame: f, name: 'passage' }));
    await new Promise((r) => setTimeout(r));
    // blind party walls and the service yard
    b.mat('plaster', 0xd9c7a0); const wallTo = (a: number, c: number, d: number, e: number) => b.quad([a, -3, c], [d, -3, e], [d, ROOF, e], [a, ROOF, c]);
    for (let i = 1; i < OUT.length / 2 - 1; i++) wallTo(OUT[i * 2 + 2], OUT[i * 2 + 3], OUT[i * 2], OUT[i * 2 + 1]), wallTo(OUT[i * 2], OUT[i * 2 + 1], OUT[i * 2 + 2], OUT[i * 2 + 3]);
    for (let i = 0; i < YARD.length / 2; i++) { const j = (i + 1) % (YARD.length / 2); wallTo(YARD[i * 2], YARD[i * 2 + 1], YARD[j * 2], YARD[j * 2 + 1]); wallTo(YARD[j * 2], YARD[j * 2 + 1], YARD[i * 2], YARD[i * 2 + 1]); }
    await new Promise((r) => setTimeout(r));
    // entrance vaults: panelled walls, coffered barrel
    const vault = (m: THREE.Matrix4, len: number, base: (t: number) => number, hh: number) => b.at(m, () => { const r = PW / 2, ys = hh - r, n = 14, N = Math.round(len / 1.3); b.mat('plaster', INNER.wall);
      for (const s of [-1, 1]) { const A: [number, number, number] = [s * r, -2, 0], B: [number, number, number] = [s * r, -2, -len], C: [number, number, number] = [s * r, ys, -len], D: [number, number, number] = [s * r, ys, 0]; if (s < 0) b.quad(A, B, C, D); else b.quad(B, A, D, C); }
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, d = ((i + 1) / n) * Math.PI; b.quad([Math.cos(a) * r, ys + Math.sin(a) * r, 0], [Math.cos(d) * r, ys + Math.sin(d) * r, 0], [Math.cos(d) * r, ys + Math.sin(d) * r, -len], [Math.cos(a) * r, ys + Math.sin(a) * r, -len], 0.92); }
      b.mat('stone', INNER.trim); for (let k = 0; k <= N; k++) { const z = -0.65 - (k * (len - 1.3)) / N, q = r - 0.09, pts: [number, number, number][] = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pts.push([Math.cos(a) * q, ys + Math.sin(a) * q, z]); } b.tube(pts, 0.1, 5, false); for (const s of [-1, 1]) if (k % 2 === 0) b.box(s > 0 ? r - 0.12 : -r, -1, z - 0.22, s > 0 ? r : -r + 0.12, ys, z + 0.22); }
      for (const s of [-1, 1]) b.box(s > 0 ? r - 0.16 : -r, ys - 0.12, -len, s > 0 ? r : -r + 0.16, ys + 0.12, 0, ''); void base;
      sp.lamps.push(); });
    vault(S(CX, 0, 0), -Z0, () => 0, 8.6); vault(S(0, CZ, H), -XW, () => 0, 8.6 + rise);
    await new Promise((r) => setTimeout(r));
    // floor: chequered metlakh tiles with a darker border, following the slope up to Преображенська
    const tile = (xa: number, xb: number, za: number, zb: number) => { const nx = Math.round((xb - xa) / 1.05), nz = Math.round((za - zb) / 1.05); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = xa + ((xb - xa) * i) / nx, X = xa + ((xb - xa) * (i + 1)) / nx, z = za + ((zb - za) * j) / nz, Z = za + ((zb - za) * (j + 1)) / nz; const e = i === 0 || j === 0 || i === nx - 1 || j === nz - 1; b.mat('mosaic', e ? 0x7a4a38 : (i + j) % 2 ? 0xe6d9bf : 0xb58a62); b.quad([x, FL(x), Z], [x, FL(x), z], [X, FL(X), z], [X, FL(X), Z]); } };
    b.shade(() => 1, () => { tile(X0, X1, Z0, Z2); tile(X1, XW, Z1, Z2); tile(CX - PW / 2, CX + PW / 2, 0.35, Z0); tile(XW, 0.35, CZ + PW / 2, CZ - PW / 2); });
    b.mat('granite', 0x9a9288); b.box(CX - PW / 2, -0.8, 0, CX + PW / 2, 0.012, 0.75, 'b'); b.box(0, rise - 0.8, CZ - PW / 2, 0.75, rise + 0.012, CZ + PW / 2, 'b');
    // roof, parapet
    b.mat('tin', 0x8b9298); b.cap([OUT, GAL, YARD], ROOF - 0.02, 1); b.mat('stone', STREET.trim); b.box(-62.6, ROOF, -0.45, 0, ROOF + 0.9, -0.15); b.box(-0.45, ROOF, -79.9, -0.15, ROOF + 0.9, -0.15);
    for (let x = -60; x < -4; x += 8.36) put(sp, 'putto', placement({ x, y: ROOF + 0.9, z: -0.3, s: 1.15 })); for (let z = -10; z > -78; z -= 8.4) put(sp, 'putto', placement({ x: -0.3, y: ROOF + 0.9, z, ry: H, s: 1.15 }));
    await new Promise((r) => setTimeout(r));
    // attics over the two portals, with the sculpture that everyone looks up at
    for (const [m, dy] of [[S(CX, 0, 0), 0], [S(0, CZ, H), 0]] as const) b.at(m, () => { b.mat('plaster', STREET.wall); b.box(-4.6, ROOF, -1.2, 4.6, ROOF + 2.6, 0.12); b.mat('stone', STREET.trim); b.sweep(PROFILES.cornice(0.4, 0.35), [4.6, -1.2, 4.6, 0.12, -4.6, 0.12, -4.6, -1.2], ROOF + 2.5); b.box(-2.2, ROOF + 2.9, -1.1, 2.2, ROOF + 3.5, 0.05); for (const s of [-1, 1]) { put(sp, 'muse', m.clone().multiply(placement({ x: s * 3.4, y: ROOF + 2.9, z: -0.5, s: 1.25 }))); } put(sp, 'cartouche', m.clone().multiply(placement({ y: ROOF + 1.35, z: 0.12, s: 1.4 }))); void dy; });
    await new Promise((r) => setTimeout(r));
    object.add(b.build(ctx, { frame: f, name: 'passage' }));
    await new Promise((r) => setTimeout(r));
    // corner tower
    const TX = -2.3, TZ = -2.3, R = 3.5; b.at({ x: TX, z: TZ }, () => { b.mat('stone', STREET.base); b.lathe([[R, -2], [R, 5.05]], 28); b.mat('plaster', STREET.wall); b.lathe([[R - 0.12, 5.4], [R - 0.12, 22.4]], 28); b.mat('stone', STREET.trim); for (const [y, h, p] of [[5.05, 0.45, 0.26], [10.05, 0.26, 0.16], [14.15, 0.4, 0.3], [17.8, 1.2, 0.8], [22.2, 0.7, 0.5]]) b.lathe([[R - 0.14, y], [R + p * 0.4, y + h * 0.3], [R + p * 0.6, y + h * 0.6], [R + p, y + h * 0.75], [R + p, y + h], [R - 0.14, y + h + 0.03]], 28);
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 4 + (i * Math.PI) / 4 - Math.PI / 4 + Math.PI / 4; b.at({ ry: a + Math.PI / 8 - Math.PI / 8 + 0 }, () => { for (const [y, h, w] of [[1.6, 2.9, 1.7], [6.4, 2.9, 1.35], [11, 2.7, 1.35], [15, 2.2, 1.25], [19.6, 2.1, 1.25]]) { const z = Math.sqrt(R * R - (w * w) / 4) - 0.02; b.mat('glass').color(y < 5 || rng() < 0.6 ? 0xffc46b : 0, 0.7); b.quad([-w / 2, y, z + 0.03], [w / 2, y, z + 0.03], [w / 2, y + h, z + 0.03], [-w / 2, y + h, z + 0.03]); b.mat('paint', STREET.frame); b.box(-0.04, y, z + 0.03, 0.04, y + h, z + 0.09); b.box(-w / 2, y + h * 0.66, z + 0.03, w / 2, y + h * 0.66 + 0.07, z + 0.09); b.mat('stone', STREET.trim); for (const s of [-1, 1]) b.box(s * w / 2 - 0.1, y - 0.1, z - 0.1, s * w / 2 + 0.1, y + h, z + 0.16); b.box(-w / 2 - 0.2, y + h, z - 0.1, w / 2 + 0.2, y + h + 0.24, z + 0.26, ''); b.box(-w / 2 - 0.2, y - 0.16, z - 0.1, w / 2 + 0.2, y, z + 0.24, ''); } }); }
      b.mat('tin', 0x7f8b90); b.lathe([[R + 0.3, 22.9], [R - 0.05, 23.6], [R - 0.5, 24.6], [R - 1.35, 25.5], [1.5, 25.9], [1.5, 26.1]], 28); b.mat('stone', STREET.trim); b.lathe([[1.75, 26.0], [1.75, 26.25], [1.55, 26.35], [1.55, 26.8], [1.8, 26.95], [1.8, 27.05], [0, 27.05]], 24); });
    put(sp, 'mercury', placement({ x: TX, y: 27.03, z: TZ, ry: Math.PI / 4, s: 1.35 }));
    await new Promise((r) => setTimeout(r));
    // gallery sculpture: muses on consoles between the first-floor windows, Mercury over both inner arches
    const led = (m: THREE.Matrix4, L: number, n: number, every: number, o = 1) => { for (let i = o; i < n; i += every) { const x = -L / 2 + (i * L) / n; b.at(m, () => { b.mat('stone', INNER.trim); b.box(x - 0.42, 9.95, 0, x + 0.42, 10.32, 0.72, ''); }); put(sp, 'console', m.clone().multiply(placement({ x, y: 9.75, z: 0.05, s: 2.1 }))); put(sp, i % 4 === o ? 'muse' : 'mercuryfig', m.clone().multiply(placement({ x, y: 10.32, z: 0.4, s: 1.22 }))); } };
    led(S(X1, (Z0 + Z1) / 2, -H), Z0 - Z1, 10, 2); led(S(X0, (Z0 + Z2) / 2, H), Z0 - Z2, 13, 2); led(S((X0 + XW) / 2, Z2, 0), XW - X0, 7, 2, 2); led(S((X1 + XW) / 2, Z1, Math.PI), XW - X1, 5, 2, 1);
    await new Promise((r) => setTimeout(r));
    object.add(b.build(ctx, { frame: f, name: 'passage' }));
    await new Promise((r) => setTimeout(r));
    // glass roof: iron arches every bay, purlins, a cloister vault with lantern over the crossing
    const RR = 3.4, W2 = (X1 - X0) / 2, NA = 8; const arc = (t: number): [number, number] => [-Math.cos(t * Math.PI) * W2, ROOF + 0.15 + Math.sin(t * Math.PI) * RR];
    const barrel = (m: THREE.Matrix4, len: number) => b.at(m, () => { b.mat('clearglass', 0xdfeef0); for (let i = 0; i < NA; i++) { const p = arc(i / NA), q = arc((i + 1) / NA); b.quad([p[0], p[1], 0], [p[0], p[1], -len], [q[0], q[1], -len], [q[0], q[1], 0]); b.quad([q[0], q[1], 0], [q[0], q[1], -len], [p[0], p[1], -len], [p[0], p[1], 0]); }
      b.mat('iron', 0xd8dccf); const n = Math.round(len / 1.45); for (let k = 0; k <= n; k++) { const z = -(k * len) / n; b.tube(Array.from({ length: NA + 1 }, (_, i) => { const p = arc(i / NA); return [p[0], p[1], z] as [number, number, number]; }), k % 3 ? 0.035 : 0.08, 4, false); if (k % 3 === 0) b.tube([[-W2, ROOF + 0.2, z], [W2, ROOF + 0.2, z]], 0.025, 4, false); } for (let i = 1; i < NA; i++) { const p = arc(i / NA); b.tube([[p[0], p[1], 0], [p[0], p[1], -len]], i === NA / 2 ? 0.09 : 0.03, 4, false); }
      for (const z of [0, -len]) { b.mat('clearglass', 0xdfeef0); for (let i = 0; i < NA; i++) { const p = arc(i / NA), q = arc((i + 1) / NA); b.quad([0, ROOF + 0.15, z], [q[0], q[1], z], [p[0], p[1], z], [p[0], p[1], z]); b.quad([0, ROOF + 0.15, z], [p[0], p[1], z], [q[0], q[1], z], [q[0], q[1], z]); } } });
    barrel(S(CX, Z0, 0), Z0 - Z1); barrel(S(XW, CZ, H), XW - X1);
    b.at({ x: CX, z: CZ }, () => { const n = 7, Q = (j: number): [number, number] => { const t = j / n; return [W2 * (1 - 0.72 * t) * Math.sqrt(1 - 0.35 * t * t), ROOF + 0.15 + Math.sin(t * H) * 4.6]; }; for (let s = 0; s < 4; s++) b.at({ ry: s * H }, () => { for (let j = 0; j < n; j++) { const [r0, ya] = Q(j), [r1, yb] = Q(j + 1); b.mat('clearglass', 0xdfeef0); b.quad([-r0, ya, r0], [r0, ya, r0], [r1, yb, r1], [-r1, yb, r1]); b.quad([r0, ya, r0], [-r0, ya, r0], [-r1, yb, r1], [r1, yb, r1]); } b.mat('iron', 0xd8dccf); for (let k = 0; k <= 6; k++) { const u = (k / 6) * 2 - 1; b.tube(Array.from({ length: n + 1 }, (_, j) => { const [r, y] = Q(j); return [u * r, y, r] as [number, number, number]; }), k % 6 ? 0.035 : 0.09, 4, false); } for (const j of [0, 2, 4, 7]) { const [r, y] = Q(j); b.tube([[-r, y, r], [r, y, r]], j === 7 || !j ? 0.09 : 0.035, 4, false); } }); const [r, y] = Q(n); b.mat('tin', 0x7f8b90); b.block(0, y + 0.75, 0, r * 2.3, 0.18, r * 2.3, 0.05, true); b.lathe([[r * 1.1, y + 0.93], [r * 0.5, y + 1.5], [0.05, y + 1.8], [0.04, y + 2.8], [0, y + 2.8]], 12); b.mat('iron', 0xd8dccf); for (const u of [-1, 1]) for (const v of [-1, 1]) b.box(u * r - 0.06, y, v * r - 0.06, u * r + 0.06, y + 0.8, v * r + 0.06); });
    await new Promise((r) => setTimeout(r));
    // wall lamps down the arcade
    const lampAt = (m: THREE.Matrix4, L: number, n: number, gy: (x: number) => number) => { for (let i = 1; i < n; i += 1) { const x = -L / 2 + (i * L) / n, y = gy(x) + 3.7; b.at(m, () => { b.mat('brass', 0xb08d4a); b.tube([[x, y - 0.35, 0.13], [x, y - 0.4, 0.4], [x, y - 0.12, 0.5]], 0.025, 5); b.mat('lampglass', 0xffe2b0); b.ellipsoid(x, y + 0.05, 0.5, 0.16, 0.18, 0.16, 10, 7); }); if (i % 3 === 1) { const p = new THREE.Vector3(x, y + 0.6, 1.4).applyMatrix4(m), w = f.toWorld(p.x, p.z); sp.lamps.push({ x: w.x, y: f.y + p.y, z: w.z, color: 0xffcf90, range: 11, intensity: 0.75, kind: 'bulb', role: 'heritage', size: 0.5 }); } } };
    lampAt(S(X1, (Z0 + Z1) / 2, -H), Z0 - Z1, 10, () => 0); lampAt(S(X0, (Z0 + Z2) / 2, H), Z0 - Z2, 13, () => 0); lampAt(S((X0 + XW) / 2, Z2, 0), XW - X0, 7, (x) => FL(x + (X0 + XW) / 2)); lampAt(S((X1 + XW) / 2, Z1, Math.PI), XW - X1, 5, (x) => FL((X1 + XW) / 2 - x));
    const add = (x: number, y: number, z: number, range: number, intensity: number) => { const w = f.toWorld(x, z); sp.lamps.push({ x: w.x, y: f.y + y, z: w.z, color: 0xffb866, range, intensity, kind: 'facade', size: 0.01 }); };
    for (const z of [-20, -34, -48]) add(CX, 11.5, z, 12, 0.7); add(CX, 13, CZ, 13, 0.8); add(-24, 11.5, CZ, 12, 0.7); add(CX, 5, -6, 8, 0.7); add(-7, 5.5, CZ, 8, 0.7); for (const x of [-10, -24, CX, -54]) add(x, 6.5, 3, 11, 0.6); for (const z of [-10, -26, -42, CZ, -75]) add(3, 6.5, z, 11, 0.6); add(3.4, 20, 3.4, 11, 0.8);
    await new Promise((r) => setTimeout(r));
    object.add(b.build(ctx, { frame: f, name: 'passage' })); await new Promise((r) => setTimeout(r));
    const inst = (n: string, ms: THREE.Matrix4[], fn: (m: Mason) => void) => { if (!ms.length) return; const m = new Mason('stone', INNER.trim); fn(m); object.add(m.buildInstanced(ctx, ms, { frame: f, name: 'passage:' + n })); };
    inst('baluster', sp.baluster, (m) => m.lathe([[0.075, 0], [0.075, 0.06], [0.045, 0.1], [0.08, 0.28], [0.036, 0.57], [0.072, 0.66], [0.072, 0.7]], 5));
    await new Promise((r) => setTimeout(r));
    const bs: THREE.Matrix4[] = []; for (const z of [-21, -30, -39, -48]) for (const s of [-1, 1]) bs.push(placement({ x: CX + s * 0.42, z, ry: s * H })); inst('bench', bs, bench);
    const geos = await loadSculptures(), mat = sculptMaterial(ctx, 0xf3ead6), bron = sculptMaterial(ctx, 0x8f9a86, 'bronze', 0.55), grp = new THREE.Group(); f.matrix.decompose(grp.position, grp.quaternion, grp.scale); object.add(grp);
    for (const [name, ms] of sp.sculpt) { const g = geos.get(name); if (!g) continue; const im = new THREE.InstancedMesh(g, name === 'mercury' ? bron : mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.name = 'passage:' + name; if (name !== 'mercury') im.userData.shadow = 'near'; im.castShadow = name !== 'festoon' && name !== 'keymask'; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im); }
    await new Promise((r) => setTimeout(r));
    // signs (names as mapped in OSM), merged per atlas page
    const TX2 = ctx.use<TexturesApi>('textures'); if (TX2?.text) { const pages = new Map<THREE.Texture, { t: SignTex; g: THREE.BufferGeometry[] }>(); const sign = (txt: string, style: any, h: number, m: THREE.Matrix4) => { try { const t = TX2.text(txt, style), g = TX2.signGeometry(t, h).applyMatrix4(m); const p = pages.get(t.texture); if (p) p.g.push(g); else pages.set(t.texture, { t, g: [g] }); } catch { /* sign styles are optional */ } };
      const N = S(0, 0, 0), W = S(0, 0, H); sign('ПАСАЖ', 'shop_soviet', 1.15, placement({ x: CX, y: 10.0, z: 0.5 }).premultiply(N)); sign('ПАСАЖ', 'shop_soviet', 1.15, W.clone().multiply(placement({ x: -CZ, y: 10.4 + rise * 0.3, z: 0.5 })));
      const row = (names: string[], m: THREE.Matrix4, L: number, n: number, gy: (x: number) => number, skip = (_i: number) => false) => { let k = 0; for (let i = 0; i < n && k < names.length; i++) { if (skip(i)) continue; sign(names[k++], 'shop_modern', 0.42, m.clone().multiply(placement({ x: -L / 2 + ((i + 0.5) * L) / n, y: gy(0) + 5.28, z: 0.46 }))); } };
      row(['Золотий Вік', 'Обручалка', 'Обмін валют', 'Кактус'], S(-31.35, 0, 0), 62.7, 15, () => 0, (i) => i % 3 !== 2 || i === 14 || i === 5); row(['Zarina', 'Dominant', 'Діадема', 'Готель «Пасаж»', 'Watsons'].reverse(), S(0, -40, H), 80, 19, () => 0, (i) => i % 3 !== 1);
      row(['Кактус', 'Кава', 'Книги', 'Сувеніри', 'Годинники'], S(X1, (Z0 + Z1) / 2, -H), Z0 - Z1, 10, () => 0, (i) => i % 2 === 1); row(['П\'єр', 'Милан', 'SSUR', 'Cocoa Bar', 'Подарунки', 'Капелюхи'], S(X0, (Z0 + Z2) / 2, H), Z0 - Z2, 13, () => 0, (i) => i % 2 === 0);
      for (const { t, g } of pages.values()) { const P: number[] = [], NN: number[] = [], U: number[] = [], C: number[] = [], I: number[] = []; for (const q of g) { const o = P.length / 3; P.push(...q.attributes.position.array); NN.push(...q.attributes.normal.array); U.push(...q.attributes.uv.array); const n = q.attributes.position.count; for (let i = 0; i < n; i++) C.push(1, 1, 1); if (q.index) for (const i of q.index.array) I.push(i + o); else for (let i = 0; i < n; i++) I.push(i + o); q.dispose(); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.setIndex(I); const me = new THREE.Mesh(G, TX2.signMaterial(t)); me.name = 'passage:signs'; grp.add(me); } }
    await new Promise((r) => setTimeout(r));
    // low
    const l = new Mason('plaster', STREET.wall); l.prism(OUT, -3, ROOF, { top: false }); l.mat('tin', 0x8b9298).cap([OUT], ROOF, 1); l.mat('clearglass', 0xcfe0e2); l.mat('tin', 0xa9bcc2); l.quad([X0, ROOF, Z2], [X0, ROOF, Z0], [CX, ROOF + 3.4, Z0], [CX, ROOF + 3.4, Z2]); l.quad([X1, ROOF, Z0], [X1, ROOF, Z2], [CX, ROOF + 3.4, Z2], [CX, ROOF + 3.4, Z0]); l.quad([X1, ROOF, Z1], [CX, ROOF + 3.4, CZ], [XW, ROOF + 3.4, CZ], [XW, ROOF, Z1]); l.quad([CX, ROOF + 3.4, CZ], [X1, ROOF, Z2], [XW, ROOF, Z2], [XW, ROOF + 3.4, CZ]);
    l.mat('plaster', STREET.wall).lathe([[3.4, -2], [3.4, 22.6]], 10, { cx: TX, cz: TZ }); l.mat('tin', 0x7f8b90).lathe([[3.9, 22.6], [3, 24.8], [1.5, 26], [1, 27], [0.6, 30], [0, 30]], 10, { cx: TX, cz: TZ });
    for (const [m, L, n, rr] of [[S(-31.35, 0, 0), 62.7, 15, 0], [S(0, -40, H), 80, 19, rise]] as const) l.at(m, () => { for (let i = 0; i < n; i++) { const x = -L / 2 + ((i + 0.5) * L) / n; l.mat('glass').color(0xffc46b, i % 3 ? 0.4 : 0); for (const [y, h, w] of [[0.6 + rr, 4 - rr, 3], [6.5, 2.7, 1.45], [10.9, 2.8, 1.45], [15, 2.3, 1.8]]) l.quad([x - w / 2, y, 0.05], [x + w / 2, y, 0.05], [x + w / 2, y + h, 0.05], [x - w / 2, y + h, 0.05]); } l.mat('stone', STREET.trim); for (const [y, h, p] of [[5.05, 0.45, 0.25], [17.8, 1.2, 0.8]]) l.box(-L / 2, y, 0, L / 2, y + h, p, ''); });
    const low = l.build(ctx, { frame: f, name: 'passage:low' });
    // collision: the block without its arcade
    const q = PW / 2, R2 = (a: number, c: number, d: number, e: number) => f.rect(a, c, d, e, -3, ROOF, 'building');
    const statics = [R2(CX + q, Z0, 0, 0), R2(-62.7, Z0, CX - q, 0), R2(X1, Z1, 0, Z0), R2(-58.05, Z2, X0, Z0), R2(-62.7, -19.5, -58, Z0), R2(XW, CZ + q, 0, Z1), R2(XW, Z2, 0, CZ - q), R2(-63.96, -80, 0, Z2), f.circle(TX, TZ, 3.5, -3, 22, 'building'), ...[-21, -30, -39, -48].map((z) => ({ ...f.circle(CX, z, 0.7, -0.5, 0.5, 'bench'), ref: { heading: 5.84 + 90, seatY: f.y + 0.47 } }))];
    const surfaces = [f.surface([X0 - 0.1, Z2 - 0.1, X1 + 0.05, Z2 - 0.1, X1 + 0.05, Z0, X0 - 0.1, Z0], 0), f.surface([CX - q, Z0 - 0.05, CX + q, Z0 - 0.05, CX + q, 0.75, CX - q, 0.75], 0), f.surface([X1, Z2 - 0.1, XW + 0.05, Z2 - 0.1, XW + 0.05, Z1 + 0.1, X1, Z1 + 0.1], (x) => FL(x)), f.surface([XW, CZ - q, 0.75, CZ - q, 0.75, CZ + q, XW, CZ + q], (x) => FL(Math.min(0, x)))];
    console.log('[passage]', JSON.stringify(stats(object)), 'low', stats(low).tris); let lit = false;
    return { object, low, collision: { statics, surfaces }, update(_d, c) { const L = c.use<LightsApi>('lights'); if (!lit && L?.addGroup) { L.addGroup('landmark:passage', sp.lamps); lit = true; } },
      dispose() { disposeTree(object); disposeTree(low); mat.dispose(); bron.dispose(); if (lit) ctx.use<LightsApi>('lights')?.removeGroup('landmark:passage'); } };
  },
};
export default mod;
