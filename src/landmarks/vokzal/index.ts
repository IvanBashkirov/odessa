// Одеса-Головна (1952): the П-shaped terminus on its OSM volumes, the walk-through hall under the dome, platforms and trains.
import * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import type { LandmarkInstance, LandmarkModule } from '@/systems/landmarks/api';
import type { LightsApi, Lamp } from '@/systems/atmosphere/api';
import { rngFor } from '@/shared/rng';
import { Builder, lin, pts, rectRing, type Col, type Open, type V2 } from '../privoz/builder';
import { disposeGroup, material, signsA, slicer, toGroupA, type Sign } from '../privoz/mats';
import { litCol } from '../privoz/market';
import citymap from './citymap.json';
import { forecourt, type Out } from './forecourt';
import { CAR, DECK, departures, LADIES, MAP, nextDeparture, PAVED, PLATFORMS, POSTCLOCK, RAMP, RISE, ROOM_SIGNS, span, TERRACE, TOTEM, TRACKS, trackAt, TRAINS, V } from './layout';
import { balustrade, bench, clock, coach, column, hand, pediment, trolley } from './parts';

const WALL: Col = [1.05, 0.76, 0.36], WHITE: Col = 0xf6f1e6, ROOF: Col = 0x7f948c, STONE: Col = 0xb9ae9a;
const HC = 16.8, HW = 11.4;
const plat = 0.66, DECKCOL: Col = [1.25, 1.2, 1.1];

export interface VokzalApi { trains: typeof TRAINS }

/** A run of station bays between x0 and x1 in a wall frame. tall = the four-level centre, giant = half columns between bays */
function* bays(b: Builder, x0: number, x1: number, H: number, n: number, seed: string, o: { order?: 'column' | 'pilaster'; tall?: boolean; door?: (i: number) => boolean } = {}): Generator<void, void> {
  const r = rngFor('vz', seed), bw = (x1 - x0) / n; const base = 1.15, top = H - 2.15;
  for (let i = 0; i < n; i++) {
    yield; const a = x0 + i * bw, c = a + bw / 2; const door = o.door?.(i) ?? false; const w = Math.min(2.7, bw * 0.55);
    const o1: Open = { x: c, y: door ? 0 : 1.35, w, h: door ? 5.2 : 3.85, arch: true, seg: 12 }, o2: Open = { x: c, y: 6.9, w: w * 0.78, h: o.tall ? 2.7 : 2.1 }, o3: Open = { x: c, y: 11.1, w: w * 0.78, h: 2.0, arch: true, seg: 8 };
    const l = o.tall ? [o1, o2, o3] : [o1, o2];
    b.panel('plaster', WALL, a, a + bw, 0, H, l, 0.45, lin(WALL, 0.72));
    for (const q of l) { b.window(q, 0.45, 0x5a4634, 'glass', litCol(r, 0.7), 2, q === o1 ? 4 : 3, 0.08); b.surround('stucco', WHITE, q, 0.24, 0.1, q !== o1 || !door); }
    if (b.detail) {
      b.box('stucco', WHITE, c, o1.y + o1.h - 0.12, 0.13, 0.42, 0.72, 0.22, 'k');
      b.extrudeXY('stucco', WHITE, i % 2 ? [[c - w * 0.6, o2.y + o2.h + 0.32], [c + w * 0.6, o2.y + o2.h + 0.32], [c, o2.y + o2.h + 0.82]] : [[c - w * 0.6, o2.y + o2.h + 0.32], [c + w * 0.6, o2.y + o2.h + 0.32], [c + w * 0.6, o2.y + o2.h + 0.5], [c - w * 0.6, o2.y + o2.h + 0.5]], 0, 0.3); b.box('stucco', WHITE, c, o2.y - 0.75, 0.05, w * 0.95, 0.5, 0.1, 'bk');
      for (const s of [-1, 1]) b.box('stucco', WHITE, c + s * w * 0.5, o2.y + o2.h, 0.1, 0.16, 0.32, 0.2, 'k');
    }
  }
  for (let i = 0; i <= n; i++) { yield; const x = x0 + i * bw; b.box('granite', 0xc9b8a8, x, 0, 0.2, 1.5, base, 0.7, 'bk'); if (o.order === 'column') column(b, x, base, 0.42, top - base, 0.98, WHITE, { rich: true }); else { b.box('stucco', WHITE, x, base, 0.09, 0.95, top - base - 0.7, 0.18, 'bk'); if (b.detail) { b.box('stucco', WHITE, x, base, 0.12, 1.15, 0.4, 0.24, 'bk'); b.box('stucco', WHITE, x, top - 0.7, 0.13, 1.1, 0.16, 0.26, 'k'); b.box('stucco', lin(WHITE, 0.93), x, top - 0.54, 0.11, 0.98, 0.4, 0.22, 'k'); b.box('stucco', WHITE, x, top - 0.14, 0.17, 1.25, 0.14, 0.34, 'k'); } } }
  if (b.detail) b.box('rust', 0xd9c79c, (x0 + x1) / 2, 0, 0.05, x1 - x0, 1.1, 0.1, 'bk');
  b.box('stucco', WHITE, (x0 + x1) / 2, 6.0, 0.1, x1 - x0, 0.22, 0.2, 'k');
}
function crown(b: Builder, path: V2[], y: number, H: number, big: boolean, out = 0) { // full entablature
  const k = big ? 1 : 0.85; const e = out; b.sweep('stucco', WHITE, path, [[e, -2.15 * k], [e + 0.1, -2.15 * k], [e + 0.1, -1.75 * k], [e + 0.18, -1.7 * k], [e + 0.18, -1.3 * k]], y + H, true); b.sweep('plaster', WALL, path, [[e + 0.08, -1.3 * k], [e + 0.08, -0.62 * k]], y + H, true);
  b.sweep('stucco', WHITE, path, [[e + 0.08, -0.62 * k], [e + 0.32, -0.5 * k], [e + 0.32, -0.32 * k], [e + 0.8, -0.16 * k], [e + 0.86, 0], [0, 0.12]], y + H, true);
  if (b.detail) for (let i = 0; i < path.length; i++) { const A = path[i], B = path[(i + 1) % path.length]; b.onWall(A, B, y + H, (L) => { const n = Math.round(L / 0.85); for (let q = 0; q < n; q++) b.box('stucco', WHITE, (q + 0.5) * L / n, -0.42 * k, e + 0.42, 0.3, 0.26, 0.6, 'k'); }); }
}

export function* station(b: Builder, y: number, sg: (s: Sign) => void): Generator<void, void> {
  const C = rectRing(-28.1, -16.2, 28.1, 16.1), PC = pts(C); const S = (s: Sign) => { const v = new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(b.m), e = new THREE.Euler().setFromRotationMatrix(b.m, 'YXZ'); sg({ ...s, x: v.x, y: v.y, z: v.z, ry: s.ry + e.y }); };
  const skirt = (L: number) => b.quad('concrete', STONE, [0, -1, 0], [L, -1, 0], [L, 0, 0], [0, 0, 0]);
  // ── main front (north) and platform front (south)
  for (const side of [0, 2]) yield* b.onWallG(PC[side], PC[(side + 1) % 4], y, function* (L) {
    const cx = L / 2, hw = side ? 7.4 : 9.4, front = side === 0; skirt(L);
    yield* bays(b, 0.9, cx - hw, HC, 4, 'c' + side, { order: front ? 'column' : 'pilaster', tall: true, door: (i) => i === 2 }); yield* bays(b, cx + hw, L - 0.9, HC, 4, 'd' + side, { order: front ? 'column' : 'pilaster', tall: true, door: (i) => i === 1 });
    for (const [a, e] of [[0, 0.9], [L - 0.9, L]]) b.quad('plaster', WALL, [a, 0, 0], [e, 0, 0], [e, HC, 0], [a, HC, 0]);
    yield; const z = front ? 1.0 : 0.3; // the portal block steps forward
    const arch: Open = { x: cx, y: 0, w: front ? 8.0 : 7.2, h: front ? 11.6 : 10.4, arch: true, seg: 24 };
    b.at(0, 0, z, 0, () => {
      b.panel('plaster', WALL, cx - hw, cx + hw, 0, HC, [arch], z + 0.9, WHITE); b.surround('stucco', WHITE, arch, 0.55, 0.16);
      if (b.detail) { b.box('stucco', WHITE, cx, arch.h - 0.2, 0.2, 0.9, 1.35, 0.5, 'k'); const R = arch.w / 2 - 0.7, ys = arch.h - arch.w / 2; for (let q = 0; q <= 14; q++) { const t = q / 14 * Math.PI; b.atE(cx + Math.cos(t) * (R + 0.7), ys + Math.sin(t) * (R + 0.7), -0.5, 0, 0, t, () => b.box('stucco', lin(WHITE, 0.92), -0.06, -0.3, 0, 0.12, 0.6, 0.6, '')); } } });
    for (const s of [-1, 1]) { const x = cx + s * hw; const q = s > 0 ? [[x, 0, z], [x, 0, 0], [x, HC, 0], [x, HC, z]] : [[x, 0, 0], [x, 0, z], [x, HC, z], [x, HC, 0]]; b.quad('plaster', WALL, q[0], q[1], q[2], q[3]); }
    // glazed screen in the arch, open below
    const zg = -0.7, ys = arch.h - arch.w / 2, hw2 = arch.w / 2; const g = Builder.outline({ ...arch, y: 3.5, h: arch.h - 3.5 }); b.polyXY('glass', 0xffcf90, g, zg); b.at(cx, 0, zg - 0.02, Math.PI, () => b.polyXY('glass', 0x2a3040, g.map(([x, yy]) => [cx - x, yy] as V2).reverse(), 0));
    if (b.detail) { for (let q = 1; q < 8; q++) { const x = cx - hw2 + q * arch.w / 8, t = ys + Math.sqrt(hw2 * hw2 - (x - cx) ** 2); b.box('paint', 0x5a4634, x, q % 2 ? 3.5 : 0, zg, 0.12, t - (q % 2 ? 3.5 : 0), 0.18, 'b'); } for (const yy of [3.42, 5.4, ys]) b.box('paint', 0x5a4634, cx, yy, zg, arch.w, 0.16, 0.22, ''); for (let q = 1; q < 3; q++) for (let j = 0; j < 20; j++) { const R = hw2 * q / 3, a0 = j / 20 * Math.PI, a1 = (j + 1) / 20 * Math.PI; b.bar('paint', 0x5a4634, [cx + Math.cos(a0) * R, ys + Math.sin(a0) * R, zg], [cx + Math.cos(a1) * R, ys + Math.sin(a1) * R, zg], 0.09); } }
    yield; if (front) {
      // paired columns on pedestals, broken-forward entablature, pediment with the clock
      for (const s of [-1, 1]) { b.box('granite', 0xb9a898, cx + s * 6.75, 0, z + 1.25, 4.6, 1.5, 2.1, 'b'); b.box('stucco', WHITE, cx + s * 6.75, 1.5, z + 1.25, 4.8, 0.2, 2.25, 'b'); for (const d of [-1.15, 1.15]) { column(b, cx + s * 6.75 + d, 1.7, z + 1.3, 10.9, 1.25, WHITE, { rich: true, flutes: 20 }); b.box('stucco', lin(WHITE, 0.96), cx + s * 6.75 + d, 1.7, z + 0.1, 1.15, 10.9, 0.3, 'bk'); } }
      yield; b.box('stucco', WHITE, cx, 12.6, z + 1.1, 19.4, 0.75, 2.5, ''); b.box('plaster', WALL, cx, 13.35, z + 1.1, 19.2, 1.15, 2.35, 'bt'); b.box('stucco', WHITE, cx, 14.5, z + 1.15, 20.2, 0.32, 3.1, '');
      if (b.detail) for (let q = 0; q < 34; q++) b.box('stucco', WHITE, cx - 9.4 + q * 18.8 / 33, 14.22, z + 2.42, 0.3, 0.28, 0.34, 'k');
      b.box('paint', 0x23372f, cx, 13.36, z + 2.27, 7.0, 0.8, 0.06, '');
      pediment(b, cx, 15.15, 19.6, 3.9, z + 2.7, WALL, WHITE, 1.2); clock(b, cx, 16.7, z + 2.2, 0.98);
      // the terrace and the broad steps: forecourt.ts
    } else {
      for (const s of [-1, 1]) column(b, cx + s * 5.7, 1.2, 1.15, 9.6, 1.05, WHITE, { rich: true }); for (const s of [-1, 1]) b.box('granite', 0xb9a898, cx + s * 5.7, 0, 1.1, 1.8, 1.2, 1.7, 'b'); b.box('stucco', WHITE, cx, 10.8, 0.95, 14.4, 1.3, 1.9, ''); b.box('stucco', WHITE, cx, 12.1, 1.05, 15.2, 0.3, 2.3, ''); clock(b, cx, 13.75, 0.45, 1.05);
      S({ x: cx, y: 11.46, z: 1.93, ry: 0, h: 0.95, w: 11, text: 'ОДЕСА-ГОЛОВНА', style: 'shop_soviet' });
      for (const s of [-1, 1]) { const x0 = s < 0 ? 1.5 : cx + 8.4, x1 = s < 0 ? cx - 8.4 : L - 1.5; b.box('stucco', WHITE, (x0 + x1) / 2, 5.3, 2.4, x1 - x0, 0.4, 4.9, ''); for (let q = 0; q < 6; q++) column(b, x0 + 0.5 + q * (x1 - x0 - 1) / 5, 0, 4.3, 5.3, 0.5, WHITE, { flutes: 8 }); }
      S({ x: cx - 16, y: 5.55, z: 4.92, ry: 0, h: 0.42, text: 'ЗАЛ ОЧІКУВАННЯ', style: 'stop_name' }); S({ x: cx + 16, y: 5.55, z: 4.92, ry: 0, h: 0.42, text: 'ПРИМІСЬКІ КАСИ', style: 'stop_name' });
    }
  });
  for (const side of [1, 3]) yield* b.onWallG(PC[side], PC[(side + 1) % 4], y, function* (L) { yield* bays(b, 0.6, L - 0.6, HC, 5, 'e' + side, { order: 'pilaster', tall: true }); });
  yield; crown(b, PC, y, HC, true); yield; for (let i = 0; i < 4; i++) if (i !== 0) b.onWall(PC[i], PC[(i + 1) % 4], y + HC + 0.1, (L) => balustrade(b, 0.2, L - 0.2, 0, -0.4, WHITE)); else b.onWall(PC[0], PC[1], y + HC + 0.1, (L) => { balustrade(b, 0.2, L / 2 - 10.2, 0, -0.4, WHITE); balustrade(b, L / 2 + 10.2, L - 0.2, 0, -0.4, WHITE); });
  b.poly('roof', ROOF, C, y + HC + 0.12);
  yield;
  // ── attic, drum and ribbed dome with the spire
  const A = 12.7; const at = pts(rectRing(-A, -A, A, A)); const yA = y + HC + 0.1; for (let i = 0; i < 4; i++) b.onWall(at[i], at[(i + 1) % 4], yA, (L) => { b.quad('plaster', WALL, [0, 0, 0], [L, 0, 0], [L, 2.6, 0], [0, 2.6, 0]); for (const x of [1.2, 4.4, L - 4.4, L - 1.2]) b.box('stucco', WHITE, x, 0, 0.1, 0.8, 2.4, 0.2, 'bk'); });
  b.sweep('stucco', WHITE, at, [[0, 2.3], [0.3, 2.45], [0.5, 2.7], [0, 2.9]], yA, true); b.poly('roof', ROOF, rectRing(-A, -A, A, A), yA + 2.85);
  const yD = yA + 2.8, R = 10.3, seg = b.detail ? 64 : 24; b.lathe('stucco', WHITE, 0, yD, 0, [[R + 0.9, 0], [R + 0.9, 0.5], [R + 0.35, 0.75]], seg); b.lathe('plaster', WALL, 0, yD + 0.75, 0, [[R, 0], [R, 3.7]], seg);
  yield; const N = 16; for (let i = 0; i < N; i++) { yield; const a = i / N * Math.PI * 2; b.at(Math.cos(a) * R, yD + 0.75, Math.sin(a) * R, -a + Math.PI / 2, () => { const w: Open = { x: 0, y: 0.45, w: 1.5, h: 2.6, arch: true, seg: 8 }; b.polyXY('glass', i % 3 ? 0xffd9a0 : 0xffc98a, Builder.outline(w), 0.06); b.at(0, 0, 0.06, 0, () => { b.surround('stucco', WHITE, w, 0.2, 0.12, true); if (b.detail) { b.box('paint', 0x5a4634, 0, 0.45, 0.03, 0.08, 2.5, 0.05, 'b'); b.box('paint', 0x5a4634, 0, 1.6, 0.03, 1.5, 0.08, 0.05, ''); } }); }); const c = a + Math.PI / N; b.at(Math.cos(c) * (R + 0.12), yD + 0.75, Math.sin(c) * (R + 0.12), -c + Math.PI / 2, () => { b.box('stucco', WHITE, 0, 0, 0, 0.75, 3.7, 0.5, 'bt'); }); }
  yield; b.lathe('stucco', WHITE, 0, yD + 4.4, 0, [[R, 0], [R + 0.55, 0.12], [R + 0.55, 0.3], [R + 1.05, 0.5], [R + 1.05, 0.7], [R + 0.2, 0.95]], seg);
  const dp: V2[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * 1.42; dp.push([Math.cos(t) * (R + 0.15), Math.sin(t) * 8.9]); } b.lathe('dome', 0x8fa39c, 0, yD + 5.3, 0, dp, b.detail ? 96 : 24, { ribs: 24, ribH: b.detail ? 0.16 : 0, ribCol: 0xaebdb6 });
  yield; const yL = yD + 5.3 + 8.75; b.lathe('stucco', WHITE, 0, yL, 0, [[2.3, 0], [2.3, 0.4], [1.55, 0.6], [1.5, 3.0], [1.95, 3.2], [1.95, 3.45], [1.4, 3.6]], 16); if (b.detail) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b.at(Math.cos(a) * 1.54, yL + 0.8, Math.sin(a) * 1.54, -a + Math.PI / 2, () => b.polyXY('glass', 0xffd9a0, Builder.outline({ x: 0, y: 0, w: 0.62, h: 1.9, arch: true, seg: 6 }), 0.03)); }
  b.lathe('dome', 0x8fa39c, 0, yL + 3.6, 0, [[1.5, 0], [1.25, 0.8], [0.6, 1.4], [0.3, 1.8], [0.22, 3.4], [0.05, 8.2]], 12); b.lathe('gold', 0xe0b84a, 0, yL + 5.6, 0, [[0.05, 0], [0.42, 0.42], [0.05, 0.84]], 12); b.lathe('gold', 0xe0b84a, 0, yL + 11.5, 0, [[0, 0], [0.2, 0.25], [0, 0.5]], 8);
  // ── two-storey side blocks and the long street wing with its colonnade
  const low = function* (ring: number[], sides: [number, number, 'column' | 'pilaster', ((i: number) => boolean)?][], seed: string, roofH: number): Generator<void, void> { const P = pts(ring); for (let i = 0; i < P.length; i++) { const p = P[i]; const q = P[(i + 1) % P.length]; const s = sides.find((x) => x[0] === i); yield* b.onWallG(p, q, y, function* (L) { skirt(L); if (s) yield* bays(b, 0.6, L - 0.6, HW, s[1], seed + i, { order: s[2], door: s[3] }); else b.quad('plaster', WALL, [0, 0, 0], [L, 0, 0], [L, HW, 0], [0, HW, 0]); if (s) for (const [a, e] of [[0, 0.6], [L - 0.6, L]]) b.quad('plaster', WALL, [a, 0, 0], [e, 0, 0], [e, HW, 0], [a, HW, 0]); }); } yield; crown(b, P, y, HW, false); yield; const u0 = ring[0], v0 = ring[1], u1 = ring[2], v1 = ring[5]; const o = 0.7; const c = u1 - u0 > v1 - v0; const m = c ? (v0 + v1) / 2 : (u0 + u1) / 2; const Y = y + HW + 0.1, d = Math.min(u1 - u0, v1 - v0) / 2; const p0 = [u0 - o, Y, v0 - o], p1 = [u1 + o, Y, v0 - o], p2 = [u1 + o, Y, v1 + o], p3 = [u0 - o, Y, v1 + o]; const a = c ? [u0 + d, Y + roofH, m] : [m, Y + roofH, v0 + d], e = c ? [u1 - d, Y + roofH, m] : [m, Y + roofH, v1 - d]; if (c) { b.quad('roof', ROOF, p1, p0, a, e); b.quad('roof', ROOF, p3, p2, e, a); b.tri('roof', ROOF, p0, p3, a); b.tri('roof', ROOF, p2, p1, e); } else { b.quad('roof', ROOF, p0, p3, e, a); b.quad('roof', ROOF, p2, p1, a, e); b.tri('roof', ROOF, p1, p0, a); b.tri('roof', ROOF, p3, p2, e); } };
  yield* low(rectRing(-52.8, -13.8, -28.1, 10.7), [[0, 5, 'column', (i) => i === 2], [3, 5, 'pilaster'], [2, 3, 'pilaster']], 'wl', 3.6); yield* low(rectRing(28.1, -13.1, 56.4, 15), [[0, 6, 'column', (i) => i === 2], [1, 6, 'column'], [2, 6, 'pilaster', (i) => i === 3]], 'el', 3.6);
  yield* low(rectRing(-52.8, 10.7, -35.7, 86.2), [[1, 16, 'pilaster', (i) => i % 4 === 2], [3, 16, 'column', (i) => i % 5 === 2]], 'wg', 3.0); yield* low(rectRing(-56.5, 86.2, -35.9, 98.9), [[1, 3, 'pilaster'], [2, 4, 'pilaster'], [3, 3, 'column']], 'wp', 3.4);
}
/** the hall you walk through from the square to the trains */
export function* hall(b: Builder, y: number, sg: (s: Sign) => void): Generator<void, void> {
  const X = 13.2, Z0 = -15.5, Z1 = 15.4, H = 13.6; const T = 1.5; for (let i = 0; i < X * 2 / T; i++, yield) for (let j = 0; j < (Z1 - Z0) / T; j++) { const u0 = -X + i * T, v0 = Z0 + j * T, u1 = Math.min(X, u0 + T), v1 = Math.min(Z1, v0 + T); const d = Math.hypot(u0 + T / 2, v0 + T / 2); const c: Col = Math.abs(d - 6) < 0.8 ? 0x9a6a58 : (i + j) % 2 ? 0xf0dfc0 : 0xb9a07c; b.quad('marble', c, [u0, y + 0.02, v1], [u1, y + 0.02, v1], [u1, y + 0.02, v0], [u0, y + 0.02, v0]); }
  const R = pts(rectRing(-X, Z0, X, Z1)).reverse(); const W2: Col = [1.12, 0.92, 0.6];
  for (let i = 0; i < 4; i++, yield) b.onWall(R[i], R[(i + 1) % 4], y, (L) => { const end = L < 28; const ops: Open[] = end ? [{ x: L / 2, y: 0, w: 7.4, h: 10.4, arch: true, seg: 20 }] : [-9, 0, 9].map((d) => ({ x: L / 2 + d, y: 0, w: 3.6, h: 5.6, arch: true, seg: 12 })); b.panel('plaster', W2, 0, L, 0, H, ops, end ? 0.02 : 0.5, WHITE); for (const o of ops) b.surround('stucco', WHITE, o, 0.35, 0.1);
    if (!end) ops.forEach((o, k) => { b.polyXY('glass', 0xffd9a0, Builder.outline(o), -0.5); for (let q = 0; q < 4; q++) b.box('wood', 0x7a4a34, o.x - 1.35 + q * 0.9, 0, -0.45, 0.8, 3.4, 0.08, 'k'); const t = [['КАСИ', 'ДОВІДКОВЕ БЮРО', 'БУФЕТ'], ['ЗАЛ ОЧІКУВАННЯ', 'КІМНАТА МАТЕРІ Й ДИТИНИ', 'КАМЕРА СХОВУ']][i === 0 || i === 3 ? 0 : 1][k]; const v = new THREE.Vector3(o.x, 4.05, -0.38).applyMatrix4(b.m), e = new THREE.Euler().setFromRotationMatrix(b.m, 'YXZ'); sg({ x: v.x, y: v.y, z: v.z, ry: e.y, h: 0.42, w: 3.1, text: t, style: 'stop_name' }); });
    const n = end ? 0 : 7; for (let q = 0; q < n; q++) { const x = 1 + q * (L - 2) / (n - 1); if (ops.some((o) => Math.abs(o.x - x) < 2.4)) continue; b.box('marble', 0xd9b8a0, x, 1, 0.14, 0.9, H - 3.2, 0.28, 'bk'); b.box('marble', 0xa08a78, x, 0, 0.18, 1.1, 1, 0.36, 'bk'); b.box('stucco', WHITE, x, H - 2.2, 0.2, 1.2, 0.5, 0.4, 'k'); } b.box('stucco', WHITE, L / 2, H - 1.7, 0.25, L, 1.0, 0.5, 'k'); b.box('stucco', WHITE, L / 2, H - 0.7, 0.45, L, 0.25, 0.9, 'k'); });
  yield;
  // ceiling with the open eye of the dome
  const hole: V2[] = []; for (let i = 0; i < 40; i++) { const a = -i / 40 * Math.PI * 2; hole.push([Math.cos(a) * 8.6, Math.sin(a) * 8.6]); } b.atE(0, y + H, 0, Math.PI / 2, 0, 0, () => b.polyXY('stucco', 0xf0e8d6, [[-X, Z0], [X, Z0], [X, Z1], [-X, Z1]], 0, [hole]));
  b.lathe('plaster', 0xe6d6b0, 0, y + H, 0, [[8.6, 6.4], [8.6, 0]], 48); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; b.at(Math.cos(a) * 8.56, y + H + 2.4, Math.sin(a) * 8.56, -a - Math.PI / 2, () => { b.polyXY('lit', [0.5, 0.52, 0.5], Builder.outline({ x: 0, y: 0, w: 1.3, h: 2.6, arch: true, seg: 6 }), 0.02); b.surround('stucco', WHITE, { x: 0, y: 0, w: 1.3, h: 2.6, arch: true, seg: 6 }, 0.18, 0.08, true); }); }
  const dp: V2[] = []; for (let i = 12; i >= 0; i--) { const t = i / 12 * 1.5707; dp.push([Math.cos(t) * 8.6, Math.sin(t) * 7]); } b.lathe('plaster', 0xb9ccd6, 0, y + H + 6.4, 0, dp, 48); b.lathe('stucco', WHITE, 0, y + H + 6.2, 0, [[8.6, 0.6], [8.1, 0.4], [8.6, 0]], 48);
  yield;
  // chandelier
  b.bar('gold', 0xc9a24a, [0, y + H + 12, 0], [0, y + 9.4, 0], 0.07); for (const [r, h, n] of [[2.2, 9.4, 18], [1.4, 10.3, 12], [0.7, 11.1, 6]]) { b.lathe('gold', 0xc9a24a, 0, y + h, 0, [[r - 0.06, 0], [r + 0.06, 0.06], [r - 0.06, 0.14], [r - 0.1, 0.05], [r - 0.06, 0]], 28); for (let i = 0; i < n; i++) { const a = i / n * 6.283; b.lathe('lit', 0xffd9a0, Math.cos(a) * r, y + h + 0.16, Math.sin(a) * r, [[0.02, 0], [0.09, 0.1], [0.07, 0.2], [0, 0.26]], 6); } }
  yield; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (const d of [-1, 1]) b.at(s * (6.6 + (i % 2) * 3), y + 0.02, d * (4 + Math.floor(i / 2) * 5), s > 0 ? -Math.PI / 2 : Math.PI / 2, () => bench(b));
  // departures board above the way to the trains
  b.box('paint', 0x15181a, 0, y + 6.3, 14.6, 9.2, 3.5, 0.3, ''); for (const x of [-4.3, 4.3]) b.bar('paint', 0x55585a, [x, y + 9.8, 14.6], [x, y + H, 14.6], 0.06);
}

/** a lit panel drawn on its own canvas: the departures board and the ОДЕСА letters */
function panel(ctx: GameContext, w: number, h: number, px: number, glow: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void): THREE.Mesh {
  const cv = document.createElement('canvas'); cv.width = Math.round(w * px); cv.height = Math.round(h * px); draw(cv.getContext('2d')!, cv.width, cv.height); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: glow, roughness: 0.6 }); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), ctx.gfx.prepMaterial(m));
}
/** the next departures after the timetable row `from` */
function drawBoard(c: CanvasRenderingContext2D, W: number, H: number, from: number) {
  c.fillStyle = '#0c0f10'; c.fillRect(0, 0, W, H); c.textBaseline = 'middle'; const f = (n: number, col: string) => { c.font = `600 ${n}px Menlo, Consolas, monospace`; c.fillStyle = col; }; f(H * 0.115, '#f4efe0'); c.fillText('ВІДПРАВЛЕННЯ', W * 0.03, H * 0.09); f(H * 0.05, '#8fa0a0'); for (const [t, x] of [['ПОТЯГ', 0.03], ['НАПРЯМОК', 0.15], ['ЧАС', 0.76], ['КОЛІЯ', 0.9]] as [string, number][]) c.fillText(t, W * x, H * 0.2);
  departures(from, 7).forEach((r, i) => { const y = H * (0.295 + i * 0.104); c.fillStyle = i % 2 ? '#111516' : '#191f21'; c.fillRect(W * 0.02, y - H * 0.048, W * 0.96, H * 0.096); f(H * 0.078, i ? '#ffb63a' : '#ffe08a'); r.forEach((t, k) => c.fillText(String(t), W * [0.03, 0.15, 0.76, 0.92][k], y)); });
}
/** the map of the city on the square: coast, streets and parks from the map data, the sights numbered */
function drawMap(c: CanvasRenderingContext2D, W: number, H: number) {
  const X0 = -2250, Z0 = -1150, S = H / 4300, X = (x: number) => (x - X0) * S, Y = (z: number) => (z - Z0) * S, M = citymap as unknown as { box: number[]; coast: number[][]; parks: number[][]; roads: number[][] };
  c.fillStyle = '#efe6cf'; c.fillRect(0, 0, W, H); c.save(); c.beginPath(); c.rect(0, 0, H, H); c.clip(); c.fillStyle = '#9fc3cf'; c.fillRect(0, 0, H, H);
  const path = (p: number[], o = 0) => { c.beginPath(); for (let i = o; i < p.length; i += 2) (i === o ? c.moveTo(X(p[i]), Y(p[i + 1])) : c.lineTo(X(p[i]), Y(p[i + 1]))); };
  for (const p of M.coast) { path(p); c.lineTo(X(-9000), Y(p[p.length - 1])); c.lineTo(X(-9000), Y(p[1])); c.closePath(); c.fillStyle = '#f3ead2'; c.fill(); c.strokeStyle = '#6d8f98'; c.lineWidth = H * 0.004; c.stroke(); }
  c.fillStyle = '#c3cf9a'; for (const p of M.parks) { path(p); c.fill(); } c.lineJoin = c.lineCap = 'round'; for (const k of [0, 1]) { c.strokeStyle = k ? '#c98a4a' : '#cfc2a2'; c.lineWidth = H * (k ? 0.0062 : 0.0026); for (const p of M.roads) if (p[0] === k) { path(p, 1); c.stroke(); } }
  const P: [number, number, string][] = [[0, 0, 'Дюк і Потьомкінські сходи'], [40, 270, 'Оперний театр'], [-330, 330, 'Дерибасівська, Міськсад'], [-740, 495, 'Соборна площа'], [-560, 2130, 'Привоз'], [1000, 850, 'Парк Шевченка'], [1880, 1400, 'Ланжерон']];
  const dot = (x: number, y: number, t: string, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, H * 0.026, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = `bold ${H * 0.036}px "PT Sans", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y + H * 0.002); };
  P.forEach(([x, z], i) => dot(X(x), Y(z), String(i + 1), '#1f4e8c')); dot(X(-31), Y(2235), '', '#c62f33'); c.restore(); c.fillStyle = '#1f4e8c'; c.fillRect(H, 0, W - H, H * 0.2); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `bold ${H * 0.13}px "PT Serif", Georgia, serif`; c.fillText('ОДЕСА', H * 1.06, H * 0.105);
  dot(H * 1.1, H * 0.275, '', '#c62f33'); c.textAlign = 'left'; c.fillStyle = '#8a2a24'; c.font = `bold ${H * 0.058}px "PT Sans", Arial, sans-serif`; c.fillText('Ви тут', H * 1.16, H * 0.278); P.forEach(([, , t], i) => { const y = H * (0.37 + i * 0.077); dot(H * 1.1, y, String(i + 1), '#1f4e8c'); c.textAlign = 'left'; c.fillStyle = '#23302c'; c.font = `${H * 0.05}px "PT Sans", Arial, sans-serif`; c.fillText(t, H * 1.16, y); }); c.fillStyle = '#5f6b64'; c.font = `italic ${H * 0.045}px "PT Serif", Georgia, serif`; c.fillText('До моря — трамвай № 5', H * 1.06, H * 0.945);
}

/** decks, canopies and buffer stops of the platforms, the ladies with rooms at the portal */
export function* platforms(b: Builder, g: (u: number, v: number) => number, y0: number, sg: (s: Sign) => void, lamp: Out['lamp']): Generator<void, void> {
    // ── platforms with stone copings, line, canopies, benches, boards
    const top = (u: number, v: number) => g(u, v) + plat; const deck = DECKCOL;
    for (const p of PLATFORMS) {
      yield;
      const P = pts(p.ring); // fill in steps along v so that the deck follows the ground
      for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length]; const n = Math.max(1, Math.round(Math.hypot(A[0] - B[0], A[1] - B[1]) / 12)); for (let k = 0; k < n; k++) { if (k % 8 === 0) yield; const q = (t: number): V2 => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; const a = q(k / n), c = q((k + 1) / n), ya = top(...a), yc = top(...c); const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L; const ar = p.ring.reduce((s, _, j) => (j % 2 ? s : s + p.ring[j] * p.ring[(j + 3) % p.ring.length] - p.ring[(j + 2) % p.ring.length] * p.ring[j + 1]), 0); const s = ar > 0 ? 1 : -1; const f = (A2: V2, o: number, y: number) => [A2[0] + nx * s * o, y, A2[1] + nz * s * o]; const qd = (m: string, col: Col, w: number[], x: number[], y: number[], z: number[]) => (s > 0 ? b.quad(m, col, x, w, z, y) : b.quad(m, col, w, x, y, z)); qd('concrete', 0xb9b2a4, f(a, 0, ya - 1.1), f(c, 0, yc - 1.1), f(c, 0, yc), f(a, 0, ya)); qd('stone', 0xd9cfb8, f(a, 0.04, ya + 0.015), f(c, 0.04, yc + 0.015), f(c, -0.42, yc + 0.015), f(a, -0.42, ya + 0.015)); qd('paint', 0xf0ece0, f(a, -0.62, ya + 0.02), f(c, -0.62, yc + 0.02), f(c, -0.74, yc + 0.02), f(a, -0.74, ya + 0.02)); } }
      b.poly('paving', deck, p.ring, (u, v) => top(u, v));
      if (p.ref > 1 && p.ref < 6) for (let v = 44; v < 158; v += 9) { yield; const s = span(p.ring, v), s2 = span(p.ring, v + 9); if (!s || !s2) continue; const c = (s[0] + s[1]) / 2, c2 = (s2[0] + s2[1]) / 2, w = Math.min(3.4, (s[1] - s[0]) / 2 + 0.2), y = top(c, v), y2 = top(c2, v + 9); b.box('paint', 0x5f7f6a, c, y, v, 0.24, 3.5, 0.24, 'bt', 0.7); b.box('concrete', 0xa39c90, c, y, v, 0.5, 0.35, 0.5); for (const q of [-1, 1]) { b.bar('paint', 0x5f7f6a, [c, y + 2.7, v], [c + q * w * 0.92, y + 3.95, v], 0.14); const o = [[c, y + 3.55, v - 0.1], [c2, y2 + 3.55, v + 9], [c2 + q * w, y2 + 4.05, v + 9], [c + q * w, y + 4.05, v - 0.1]]; if (q < 0) o.reverse(); b.quad('corr', 0xb9c9c0, o[0], o[1], o[2], o[3]); b.box('paint', 0xe6e0d2, (c + c2) / 2 + q * w, (y + y2) / 2 + 3.92, v + 4.45, 0.07, 0.26, 9.1, ''); }
        lamp(c, y + 3.3, v + 4.5, 0xffd9a8, 13, 0.7); b.box('lit', 0xffe6c0, (c + c2) / 2, (y + y2) / 2 + 3.34, v + 4.5, 0.18, 0.08, 1.4, ''); const m = Math.round((v - 44) / 9); if (m % 2 === 0) b.at(c, y, v + 2.2, m % 4 ? Math.PI / 2 : -Math.PI / 2, () => bench(b)); if (m % 5 === 1) b.at(c + 0.7, y, v + 5.2, 1.3 + m, () => trolley(b));
        if (m % 4 === 0) for (const q of [-1, 1]) { const t = [[0, 0], [2, 3], [4, 5], [6, 7], [8, 9]][p.ref - 1][q < 0 ? 0 : 1]; b.box('paint', 0x1f4e8c, c + q * w * 0.62, y + 2.55, v, 0.95, 0.75, 0.09, ''); for (const [ry, dz] of [[Math.PI, -0.06], [0, 0.06]]) sg({ x: c + q * w * 0.62, y: y + 2.92, z: v + dz, ry, h: 0.55, w: 0.9, text: `${t} колія`, style: 'stop_name' }); }
        if (m % 6 === 3) for (const q of [-1, 1]) sg({ x: c + q * 0.14, y: y + 2.2, z: v, ry: q * Math.PI / 2, h: 0.42, text: 'ОДЕСА-ГОЛОВНА', style: 'stop_name' }); }
      else if (p.ref > 0) for (let v = 60; v < 400; v += 24) { yield; const s = span(p.ring, v); if (!s) continue; const c = p.ref === 1 ? s[1] - 5 : (s[0] + s[1]) / 2, y = top(c, v); b.box('paint', 0x22302b, c, y, v, 0.14, 5.4, 0.14, 'b'); b.box('paint', 0x22302b, c, y + 5.4, v, 1.8, 0.08, 0.1, ''); for (const q of [-1, 1]) { b.box('lit', 0xffe6c0, c + q * 0.85, y + 5.2, v, 0.3, 0.16, 0.3, ''); } lamp(c, y + 5.1, v, 0xffd9a8, 20, 0.9, { kind: 'street' }); if (Math.round(v / 24) % 2) b.at(c - 1.4, y, v + 3, Math.PI / 2, () => bench(b)); }
      if (p.ref > 1 && p.ref < 6) for (let v = 180; v < 400; v += 26) { const s = span(p.ring, v); if (!s) continue; const c = (s[0] + s[1]) / 2, y = top(c, v); b.box('paint', 0x22302b, c, y, v, 0.14, 5.4, 0.14, 'b'); for (const q of [-1, 1]) b.box('lit', 0xffe6c0, c + q * 0.4, y + 5.3, v, 0.3, 0.14, 0.3, ''); lamp(c, y + 5.2, v, 0xffd9a8, 20, 0.9, { kind: 'street' }); }
    }
    for (let i = 0; i < 3; i++) { const v = 14 + i * 0.62, r3 = (g(0, 18) + plat - y0) / 3; b.box('granite', 0xc9b8a8, 0, y0 + i * r3, (v + 16.2) / 2, 7.2, r3, 16.2 - v, 'b'); }
    yield;
    // concourse at the platform heads, buffer stops
    for (let u = -35.4; u < 60; u += 5.3) for (let v = 16.1; v < 35; v += 3.15) { const q = (a: number, c: number) => [a, top(a, c) - 0.02, c]; b.quad('slabs', [1.15, 1.1, 1.0], q(u, v + 3.15), q(u + 5.3, v + 3.15), q(u + 5.3, v), q(u, v)); } b.quad('concrete', 0xb9b2a4, [60, g(60, 35) - 0.6, 35.0], [-35.4, g(-35, 35) - 0.6, 35.0], [-35.4, top(-35, 35), 35.0], [60, top(60, 35), 35.0].slice()); b.quad('concrete', 0xb9b2a4, [-35.4, g(-35, 35) - 0.6, 35.0], [60, g(60, 35) - 0.6, 35.0], [60, top(60, 35) - 0.02, 35.0], [-35.4, top(-35, 35) - 0.02, 35.0]);
    for (const k of Object.keys(TRACKS)) { yield; const t = trackAt(TRACKS[k], 37), y = g(t.u, 37) + 0.2; for (const s of [-1, 1]) { b.bar('paint', 0x9a2f26, [t.u + s * 0.76, y, 38.6], [t.u + s * 0.76, y + 1.15, 36.4], 0.16); b.bar('paint', 0x9a2f26, [t.u + s * 0.76, y, 36.4], [t.u + s * 0.76, y + 1.15, 36.4], 0.16); b.atE(t.u + s * 0.9, y + 1.05, 36.5, Math.PI / 2, 0, 0, () => b.cyl('metal', 0x2a2c2e, 0, 0, 0, 0.18, 0.24, 0.42, 12)); } b.box('wood', 0xe6e2d6, t.u, y + 0.86, 36.45, 2.5, 0.36, 0.2, ''); for (let i = 0; i < 4; i++) b.box('paint', 0xb0281f, t.u - 1.05 + i * 0.7, y + 0.87, 36.46, 0.3, 0.34, 0.22, ''); }
    // the ladies with rooms to let: stools and cardboard signs outside the main portal
    LADIES.forEach(([u, v], i) => { const y = g(u, v) + DECK; b.box('wood', 0x7a5a34, u, y + 0.4, v, 0.42, 0.05, 0.36, ''); for (const s of [-1, 1]) for (const t of [-1, 1]) b.bar('wood', 0x7a5a34, [u + s * 0.17, y, v + t * 0.14], [u + s * 0.15, y + 0.4, v + t * 0.12], 0.035); b.box('paint', 0xa67f50, u + 0.65, y + 0.02, v - 0.1, 0.72, 0.5, 0.03, ''); sg({ x: u + 0.65, y: y + 0.28, z: v - 0.13, ry: Math.PI, h: 0.46, w: 0.7, text: ROOM_SIGNS[i], style: 'cardboard_sign' }); });
}


const mod: LandmarkModule = {
  async build(ctx: GameContext): Promise<LandmarkInstance> {
    const g = (u: number, v: number) => { const p = V.toWorld(u, v); return ctx.terrain.heightAt(p[0], p[1]); }; const y0 = g(0, TERRACE.foot) + DECK + RISE; const object = new THREE.Group(), low = new THREE.Group(); for (const o of [object, low]) { o.position.set(V.ox, 0, V.oz); o.rotation.y = V.ry; }
    const sl: Sign[] = [], sg = (s: Sign) => { sl.push(s); }; const lamps: Lamp[] = []; const lamp = (u: number, y: number, v: number, color: number, range: number, intensity: number, o: Partial<Lamp> = {}) => { const p = V.toWorld(u, v); lamps.push({ x: p[0], y, z: p[1], color, range, intensity, kind: 'bulb', size: 0.6, ...o }); };
    const z = slicer(4), statics: StaticShape[] = [], surfaces: SurfacePatch[] = [];
    const b = new Builder(); await z.run(station(b, y0, sg)); await z.run(hall(b, y0, sg)); await z.run(platforms(b, g, y0, sg, lamp)); const fc = new Builder(); await z.run(forecourt(fc, g, y0, { sign: sg, lamp, statics }));
    object.add(await toGroupA(ctx, b, 'vokzal', z)); object.add(await toGroupA(ctx, fc, 'vokzal-square', z)); object.add(await signsA(ctx, sl, 'vokzal', z));
    const lo = new Builder(); lo.detail = 0; await z.run(station(lo, y0, () => {})); await z.run(forecourt(lo, g, y0, { sign() {}, lamp() {}, statics: [] })); for (const p of PLATFORMS) { await z.step(); lo.poly('paving', DECKCOL, p.ring, (u, v) => g(u, v) + plat); } low.add(await toGroupA(ctx, lo, 'vokzal-low', z, { cast: false }));

    // ── rolling stock, instanced per carriage type
    for (const kind of ['coach', 'emu', 'emuHead'] as const) {
      await z.step();
      const list: THREE.Matrix4[] = []; const r = rngFor('coach', kind); for (const t of TRAINS) t.cars.forEach((c, i) => { if (c !== kind) return; const v = t.from + CAR * (i + 0.5); const q = trackAt(TRACKS[t.track], v), y = g(q.u, v) + 0.2; const flip = c === 'emuHead' && i === 0; list.push(new THREE.Matrix4().makeRotationY(q.a + (flip ? Math.PI : 0)).setPosition(q.u, y, v)); const hx = 1.55, hz = CAR / 2; const ring: number[] = []; for (const [a, c2] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) ring.push(...V.toWorld(q.u + a * Math.cos(q.a) + c2 * Math.sin(q.a), v - a * Math.sin(q.a) + c2 * Math.cos(q.a))); statics.push({ kind: 'poly', ring, y0: y, y1: y + 4.2, tag: 'train' }); });
      for (const [tg, d] of [[object, 1], [low, 0]] as [THREE.Group, number][]) { await z.step(); const cb = new Builder(); cb.detail = d; coach(cb, kind, () => litCol(r, 0.75)); for (const key of cb.bufs.keys()) { const e = material(ctx, key); const im = new THREE.InstancedMesh(cb.geometry(key, e.repeat), e.mat, list.length); list.forEach((x, i) => im.setMatrixAt(i, x)); im.castShadow = !!d && key === 'train'; im.receiveShadow = true; im.name = `train:${kind}:${key}`; im.computeBoundingSphere(); tg.add(im); await z.step(); } }
    }

    const word = panel(ctx, 6.9, 0.74, 150, 0.35, (c, W, H) => { c.fillStyle = '#23372f'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffe9b8'; c.font = `bold ${H * 0.86}px Georgia, "Times New Roman", serif`; c.textBaseline = 'middle'; c.textAlign = 'center'; [...'ОДЕСА'].forEach((l, i) => c.fillText(l, W * (0.14 + i * 0.18), H * 0.54)); }); word.position.set(0, y0 + 13.76, -16.2 - 1.0 - 2.31); word.rotation.y = Math.PI; object.add(word);
    await z.step(); let row = nextDeparture(ctx.time.hours); const brd = panel(ctx, 8.8, 3.2, 150, 0.9, (c, W, H) => drawBoard(c, W, H, row)); brd.position.set(0, y0 + 8.05, 14.43); brd.rotation.y = Math.PI; brd.userData.moving = true; object.add(brd);
    const brdT = (brd.material as THREE.MeshStandardMaterial).map as THREE.CanvasTexture, brdC = (brdT.image as HTMLCanvasElement).getContext('2d')!; await z.step();
    const small = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 1.11), brd.material); small.position.set(TOTEM[0], g(...TOTEM) + DECK + 1.72, TOTEM[1] + 0.06); small.userData.moving = true; object.add(small); const smallB = small.clone(); smallB.position.z = TOTEM[1] - 0.06; smallB.rotation.y = Math.PI; object.add(smallB);
    const map = panel(ctx, 3.0, 1.26, 340, 0.12, drawMap); map.position.set(MAP[0], g(...MAP) + DECK + 1.65, MAP[1] + 0.06); object.add(map); const mapB = new THREE.Mesh(map.geometry, map.material); mapB.position.copy(map.position); mapB.position.z = MAP[1] - 0.06; mapB.rotation.y = Math.PI; object.add(mapB); await z.step();

    // ── clock hands
    const hands: THREE.Mesh[] = []; const pc = g(...POSTCLOCK) + DECK + 4.05; for (const [x, z, y, ry, r] of [[0, -16.2 - 1.0 - 2.34, y0 + 16.7, Math.PI, 0.98], [0, 16.1 + 0.6, y0 + 13.75, 0, 1.05], [POSTCLOCK[0], POSTCLOCK[1] - 0.28, pc, Math.PI, 0.4], [POSTCLOCK[0], POSTCLOCK[1] + 0.28, pc, 0, 0.4]]) for (const [len, w, h] of [[0.52, 0.1, 1], [0.8, 0.06, 0]]) { const hb = new Builder(); hand(hb, len * r, w * r); const me = new THREE.Mesh(hb.geometry('paint'), material(ctx, 'paint').mat); me.position.set(x, y, z + (ry ? -0.02 : 0.02) * (h ? 1 : 2)); me.rotation.order = 'YXZ'; me.rotation.y = ry; me.userData.h = h; me.userData.moving = true; object.add(me); hands.push(me); }

    // ── collision: solid blocks with the hall left open
    const solid = (r: number[], h: number) => statics.push({ kind: 'poly', ring: V.ringW(r), y0: y0 - 1, y1: y0 + h, tag: 'building' }); solid(rectRing(-28.1, -16.2, -13.2, 16.1), HC); solid(rectRing(13.2, -16.2, 28.1, 16.1), HC); for (const [v0, v1] of [[-19.4, -15.5], [15.4, 17.3]]) for (const s of [-1, 1]) solid(s < 0 ? rectRing(-13.2, v0 < 0 ? -16.2 : v0, -4, v1) : rectRing(4, v0 < 0 ? -16.2 : v0, 13.2, v1), HC); for (const s of [-1, 1]) solid(rectRing(s * 6.75 - 2.3, -19.6, s * 6.75 + 2.3, -17), 12);
    solid(rectRing(-52.8, -13.8, -28.1, 10.7), HW); solid(rectRing(28.1, -13.1, 56.4, 15), HW); solid(rectRing(-52.8, 10.7, -35.7, 98.9), HW);
    const patch = (r: number[], h: (x: number, z: number) => number, tag: string) => surfaces.push({ ring: V.ringW(r), heightAt: h, thickness: 1.2, tag }); patch(rectRing(-13.2, -18.2, 13.2, 16.3), () => y0 + 0.02, 'tiles'); const rise = Math.max(0.05, g(0, 18) + plat - y0); patch(rectRing(-3.6, 13.8, 3.6, 16.35), (x, z) => y0 + 0.02 + rise * Math.min(1, Math.max(0, (V.toLocal(x, z)[1] - 13.8) / 2.2)), 'stairs'); { const { hu, v0, foot } = TERRACE, yf = g(0, foot) + DECK; patch(rectRing(-hu, v0, hu, -15.5), () => y0 + 0.02, 'slabs'); patch(rectRing(-hu, foot, hu, v0), (x, z) => yf + (y0 + 0.02 - yf) * Math.min(1, (Math.floor((V.toLocal(x, z)[1] - foot) / ((v0 - foot) / 3)) + 1) / 3), 'stairs'); { const a = RAMP, e = g(a.u1, (a.v0 + a.v1) / 2) + DECK; patch(rectRing(a.u0 - 0.3, a.v0, a.u1, a.v1), (x, z) => { const t = Math.min(1, Math.max(0, (V.toLocal(x, z)[0] - a.u0) / (a.u1 - a.u0))); return y0 + 0.03 + (e - y0 - 0.03) * t; }, 'stairs'); } for (const q of PAVED) patch(rectRing(q[0], q[1], q[2], q[3]), (x, z) => ctx.terrain.heightAt(x, z) + DECK, 'slabs'); } const th = (x: number, z: number) => ctx.terrain.heightAt(x, z) + plat; patch(rectRing(-35.4, 16.1, 60, 35.05), th, 'paving'); for (const p of PLATFORMS) patch(p.ring, th, 'paving');
    // ── lamps
    lamp(0, y0 + 9.2, 0, 0xffd09a, 32, 2.6, { nightOnly: false, size: 0.4 }); for (const s of [-1, 1]) lamp(s * 9, y0 + 6.5, 0, 0xffd09a, 20, 1.2, { nightOnly: false, size: 0.2 }); for (const s of [-1, 1]) { for (const u of [6.75, 13, 23]) lamp(s * u, y0 + 1.6, -21.5, 0xffd2a0, 17, 0.8, { size: 0.35 }); lamp(s * 9, y0 + 22, -13, 0xffe0b8, 22, 1, { size: 0.3 }); lamp(s * 9, y0 + 22, 13, 0xffe0b8, 22, 1, { size: 0.3 }); for (const u of [12, 17.5, 23]) lamp(s * u, y0 + 4.9, 18.6, 0xffd9a8, 10, 0.7, { size: 0.4 }); } for (let i = 0; i < 6; i++) { lamp(-55, y0 + 4.6, 16 + i * 14, 0xffd2a0, 15, 0.7); lamp(-33.5, y0 + 4.6, 22 + i * 13, 0xffd9a8, 15, 0.7); } for (const u of [-46, -34, 34, 44, 53]) lamp(u, y0 + 1.4, -18, 0xffd2a0, 14, 0.7, { size: 0.3 });
    let gone = false; void ctx.when<LightsApi>('lights').then((l) => { if (!gone) l.addGroup('landmark:vokzal', lamps); }); ctx.provide('vokzal', { trains: TRAINS } satisfies VokzalApi);
    await z.step(); performance.mark('vokzal:built', { detail: z.stat });
    return { object, low, collision: { statics, surfaces }, update() { const h = ctx.time.hours, n = nextDeparture(h); if (n !== row) { row = n; drawBoard(brdC, brdT.image.width, brdT.image.height, n); brdT.needsUpdate = true; } for (const x of hands) x.rotation.z = -(x.userData.h ? (h % 12) / 12 : h % 1) * Math.PI * 2; }, dispose() { gone = true; for (const x of [word, brd, map]) { const q = x.material as THREE.MeshStandardMaterial; q.map?.dispose(); q.dispose(); } ctx.use<LightsApi>('lights')?.removeGroup('landmark:vokzal'); disposeGroup(object); disposeGroup(low); } };
  },
};
export default mod;
