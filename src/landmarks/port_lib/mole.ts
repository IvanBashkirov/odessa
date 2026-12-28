// Frame of the New Mole (sea terminal). Local X runs along the mole towards its tip, Z to the south-east, Y = absolute height.
import * as THREE from 'three';
import type { StaticShape, SurfacePatch } from '@/core/api';
import type { Lamp } from '@/systems/atmosphere/api';
import { MB, type V3 } from './mesh';

export const MX = 429.3, MZ = -349.9, MRY = 0.9078, C = Math.cos(MRY), S = Math.sin(MRY);
export const DECK = 8.0, QUAY = 2.2;
export const w = (x: number, z: number): [number, number] => [MX + x * C + z * S, MZ - x * S + z * C];
export const ringW = (r: number[]): number[] => { const o: number[] = []; for (let i = 0; i < r.length; i += 2) o.push(...w(r[i], r[i + 1])); return o; };
export const toM = (x: number, z: number): [number, number] => { const a = x - MX, b = z - MZ; return [a * C - b * S, a * S + b * C]; };
/** upper deck outline (local) */
export const DECK_RING = [-223, -35, -201, -41, -190, -37.5, 175, -37.5, 175, 37.5, -187, 37.5, -196, 28.5, -204, 25, -213, 10, -223, -7];
/** where the paving meets the turning circle */
export const ARC = [-201, -36, -198.2, -31.3, -192.2, -31.2, -188.1, -24.6, -185.2, -17.2, -183.2, -8.2, -182.8, -0.7, -184.3, 9.6, -187.5, 18.4, -191.9, 27.2, -196, 28.5];

export class MoleKit {
  statics: StaticShape[] = []; surfaces: SurfacePatch[] = []; lamps: Lamp[] = [];
  group(): THREE.Group { const g = new THREE.Group(); g.position.set(MX, 0, MZ); g.rotation.y = MRY; return g; }
  rect(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, tag = 'building') { this.statics.push({ kind: 'poly', ring: ringW([x0, z0, x1, z0, x1, z1, x0, z1]), y0, y1, tag }); }
  poly(r: number[], y0: number, y1: number, tag = 'building') { this.statics.push({ kind: 'poly', ring: ringW(r), y0, y1, tag }); }
  circle(x: number, z: number, r: number, y0: number, y1: number, tag = 'pole') { const [a, b] = w(x, z); this.statics.push({ kind: 'circle', x: a, z: b, r, y0, y1, tag }); }
  wall(pl: number[], y0: number, y1: number, tag = 'fence', t = 0.15) { for (let i = 2; i < pl.length; i += 2) { const [ax, az] = w(pl[i - 2], pl[i - 1]), [bx, bz] = w(pl[i], pl[i + 1]); this.statics.push({ kind: 'segment', ax, az, bx, bz, thickness: t, y0, y1, tag }); } }
  floor(r: number[], y: number | ((x: number, z: number) => number), tag = 'granite', thickness = 0.5) { this.surfaces.push({ ring: ringW(r), heightAt: typeof y === 'number' ? () => y : (X, Z) => { const [a, b] = toM(X, Z); return y(a, b); }, thickness, tag }); }
  lamp(x: number, y: number, z: number, o: Partial<Lamp> = {}) { const [a, b] = w(x, z); this.lamps.push({ x: a, y, z: b, color: 0xffd2a0, range: 18, intensity: 1, kind: 'bulb', ...o }); }
}

/** stair flight along +X from (x0,y0) up to (x1,y1), z0..z1 */
export function flight(m: MB, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, col = 0xcfc8ba, key = 'granite') {
  const n = Math.max(1, Math.round(Math.abs(y1 - y0) / 0.165)), dx = (x1 - x0) / n, dy = (y1 - y0) / n; m.mat(key, col);
  for (let i = 0; i < n; i++) { const xa = x0 + dx * i, xb = xa + dx, y = y0 + dy * (i + 1), a = Math.min(xa, xb), b = Math.max(xa, xb), up = dx > 0; m.quad([a, y, z1], [b, y, z1], [b, y, z0], [a, y, z0]); if (up) m.quad([xa, y - dy, z0], [xa, y - dy, z1], [xa, y, z1], [xa, y, z0], 0.7, 0.95); else m.quad([xa, y - dy, z1], [xa, y - dy, z0], [xa, y, z0], [xa, y, z1], 0.7, 0.95); }
  m.color(col, 0.85); for (const [z, s] of [[z0, -1], [z1, 1]]) { const ya = Math.min(y0, y1); const p: V3[] = [[x0, ya, z], [x1, ya, z], [x1, y1, z], [x0, y0, z]]; (dx > 0) === (s > 0) ? m.quad(p[0], p[1], p[2], p[3]) : m.quad(p[1], p[0], p[3], p[2]); }
}

// ── stroke letters (unit cell 0..w × 0..1)
const L: Record<string, [number, number[][]]> = {
  'О': [0.8, [[0.18, 0, 0.62, 0, 0.8, 0.2, 0.8, 0.8, 0.62, 1, 0.18, 1, 0, 0.8, 0, 0.2, 0.18, 0]]], 'Д': [0.9, [[0.12, 0.16, 0.26, 1, 0.76, 1, 0.76, 0.16], [0, -0.1, 0, 0.16, 0.9, 0.16, 0.9, -0.1]]], 'Е': [0.62, [[0.62, 0, 0, 0, 0, 1, 0.62, 1], [0, 0.52, 0.52, 0.52]]],
  'С': [0.74, [[0.74, 0.2, 0.56, 0, 0.18, 0, 0, 0.2, 0, 0.8, 0.18, 1, 0.56, 1, 0.74, 0.8]]], 'А': [0.84, [[0, 0, 0.42, 1, 0.84, 0], [0.15, 0.32, 0.69, 0.32]]], 'У': [0.78, [[0.08, 0, 0.25, 0, 0.78, 1], [0, 1, 0.42, 0.36]]], 'М': [0.92, [[0, 0, 0, 1, 0.46, 0.35, 0.92, 1, 0.92, 0]]], 'Р': [0.66, [[0, 0, 0, 1, 0.48, 1, 0.66, 0.86, 0.66, 0.58, 0.48, 0.44, 0, 0.44]]],
  'Ь': [0.64, [[0, 1, 0, 0, 0.46, 0, 0.64, 0.14, 0.64, 0.4, 0.46, 0.54, 0, 0.54]]], 'К': [0.7, [[0, 0, 0, 1], [0.68, 1, 0, 0.45], [0.22, 0.63, 0.7, 0]]], 'И': [0.76, [[0, 1, 0, 0, 0.76, 1, 0.76, 0]]], 'Й': [0.76, [[0, 1, 0, 0, 0.76, 1, 0.76, 0], [0.22, 1.24, 0.38, 1.14, 0.54, 1.24]]], 'В': [0.68, [[0, 0, 0, 1, 0.48, 1, 0.62, 0.86, 0.62, 0.66, 0.48, 0.54, 0, 0.54], [0.48, 0.54, 0.68, 0.38, 0.68, 0.14, 0.5, 0, 0, 0]]],
  'З': [0.66, [[0, 0.84, 0.16, 1, 0.48, 1, 0.62, 0.86, 0.62, 0.66, 0.46, 0.53, 0.22, 0.53], [0.46, 0.53, 0.66, 0.38, 0.66, 0.14, 0.48, 0, 0.16, 0, 0, 0.16]]], 'Л': [0.8, [[0, 0, 0.12, 0.06, 0.24, 1, 0.8, 1, 0.8, 0]]], 'Т': [0.76, [[0, 1, 0.76, 1], [0.38, 1, 0.38, 0]]], 'Ь_': [0, []], 'Я': [0.68, [[0.68, 0, 0.68, 1, 0.2, 1, 0, 0.86, 0, 0.6, 0.2, 0.46, 0.68, 0.46], [0.3, 0.46, 0, 0]]], 'І': [0.2, [[0.1, 0, 0.1, 1]]], 'П': [0.74, [[0, 0, 0, 1, 0.74, 1, 0.74, 0]]], 'Н': [0.74, [[0, 0, 0, 1], [0.74, 0, 0.74, 1], [0, 0.52, 0.74, 0.52]]], 'Г': [0.6, [[0, 0, 0, 1, 0.6, 1]]], ' ': [0.45, []],
};
export function textWidth(t: string, h: number) { let s = 0; for (const c of t) s += (L[c]?.[0] ?? 0.6) * h + 0.24 * h; return s - 0.24 * h; }
/** block letters standing on local z = 0 plane, reading along +X, centred */
export function letters(m: MB, t: string, h: number, stroke: number, depth: number, key: string, col: number, mul = 1) {
  let x = -textWidth(t, h) / 2; m.mat(key, col, mul);
  for (const c of t) { const g = L[c] ?? L[' ']; for (const p of g[1]) for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2], ay = p[i - 1], bx = p[i], by = p[i + 1], l = Math.hypot(bx - ax, by - ay) || 1, e = stroke / h * 0.42, ux = (bx - ax) / l * e, uy = (by - ay) / l * e; m.beam([x + (ax - ux) * h, (ay - uy) * h, 0], [x + (bx + ux) * h, (by + uy) * h, 0], Math.abs(by - ay) > 0.95 * l ? stroke : depth, Math.abs(by - ay) > 0.95 * l ? depth : stroke, true); } x += g[0] * h + 0.24 * h; }
}

// ── small furniture (instanced templates, y = 0 at their base)
export function globeLamp(low = false): MB { const m = new MB(); m.mat('paint', 0x3a4246).cyl(0, 0, 0, 0.16, 0.12, 0.5, 8, { top: false }); m.cyl(0, 0.5, 0, 0.07, 0.055, 4.1, 6, { top: false }); for (let k = 0; k < 3; k++) { const a = k * 2.094, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62; if (!low) m.tube([[0, 4.1, 0], [x * 0.6, 4.05, z * 0.6], [x, 4.35, z]], 0.035, 5); m.mat('glow', 0xfff0d8, 0.85).sphere(x, 4.62, z, 0.25, low ? 6 : 10, low ? 4 : 7); m.mat('paint', 0x3a4246); } return m; }
export function bench(): MB { const m = new MB(); m.mat('paint', 0x8a6a48); for (let k = 0; k < 4; k++) m.box(0, 0.42, -0.2 + k * 0.13, 1.8, 0.045, 0.1, { bottom: true }); for (let k = 0; k < 3; k++) m.box(0, 0.55 + k * 0.13, 0.28 + k * 0.03, 1.8, 0.1, 0.04, { bottom: true }); m.color(0x2a2f30); for (const x of [-0.75, 0.75]) { m.box(x, 0, 0, 0.07, 0.42, 0.5); m.beam([x, 0.42, 0.26], [x, 0.95, 0.38], 0.06); } return m; }
/** palm / oleander tub is vegetation's job; this is the concrete flower bowl with petunias */
export function flowerBowl(part: 'bowl' | 'flowers'): MB { const m = new MB(); if (part === 'bowl') { m.mat('matte', 0xd8d2c4).lathe(0, 0, [[0.45, 0], [0.5, 0.1], [0.75, 0.45], [0.95, 0.62], [0.95, 0.7], [0.85, 0.7], [0.8, 0.62]], 14); return m; } m.mat('matte', 0x55713c).lathe(0, 0, [[0.86, 0.62], [0.7, 0.85], [0.35, 0.98], [0, 1.02]], 9); for (let k = 0; k < 34; k++) { const a = k * 2.4, r = 0.82 * Math.sqrt((k + 0.5) / 34); m.color([0xc8385a, 0xe9e4ec, 0x8f4a9c, 0xd86a86][k % 4]).box(Math.cos(a) * r, 0.98 - r * r * 0.42, Math.sin(a) * r, 0.12, 0.07, 0.12); } return m; }
export function flagpole(h: number, bands: number[], phase = 0, vertical = false): MB { const m = new MB(); m.mat('metal', 0xd8dcde).cyl(0, 0, 0, 0.09, 0.045, h, 7); m.mat('gold', 0xe8b84a).sphere(0, h + 0.08, 0, 0.1, 8, 6); const W = 2.7, H = 1.8, n = 9, f = (t: number, y: number): V3 => [t * W * 0.93, h - 0.25 - y * H - t * 0.28, Math.sin(t * 6 + phase + y) * 0.2 * t]; bands.forEach((c, b) => { m.mat('paint', c); const y0 = vertical ? 0 : b / bands.length, y1 = vertical ? 1 : (b + 1) / bands.length; for (let i = 0; i < n; i++) { if (vertical && Math.floor(i / 3) !== b) continue; const a = i / n, e = (i + 1) / n, k = 0.88 + 0.16 * Math.cos(a * 6 + phase); m.color(c, k); m.quad(f(a, y1), f(e, y1), f(e, y0), f(a, y0)); m.quad(f(e, y1), f(a, y1), f(a, y0), f(e, y0)); } }); return m; }

/** glazed wall from a to b (seen from outside a is left), one pane per bay and row, white frame */
export function curtain(m: MB, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, o: { bay: number; rows?: number; lit: (i: number, r: number) => [number, number]; key?: string; frame?: number; fw?: number; low?: boolean }) {
  const Ln = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(Ln / (o.low ? Math.max(o.bay, 6) : o.bay))), rows = o.low ? 1 : o.rows ?? 1, ux = (bx - ax) / Ln, uz = (bz - az) / Ln, nx = -uz, nz = ux, h = (y1 - y0) / rows;
  for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) { const a = i / n, b = (i + 1) / n, [c, k] = o.lit(i, r); m.mat(o.key ?? 'glass', c, k); m.quad([ax + (bx - ax) * a, y0 + r * h, az + (bz - az) * a], [ax + (bx - ax) * b, y0 + r * h, az + (bz - az) * b], [ax + (bx - ax) * b, y0 + (r + 1) * h, az + (bz - az) * b], [ax + (bx - ax) * a, y0 + (r + 1) * h, az + (bz - az) * a]); }
  if (o.low) return; const fw = o.fw ?? 0.09; m.mat('paint', o.frame ?? 0xe8e9e6);
  for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n + nx * 0.05, z = az + (bz - az) * i / n + nz * 0.05; m.beam([x, y0, z], [x, y1, z], fw, fw + 0.08); }
  for (let r = 0; r <= rows; r++) m.beam([ax + nx * 0.05, y0 + r * h, az + nz * 0.05], [bx + nx * 0.05, y0 + r * h, bz + nz * 0.05], fw + 0.05, fw);
}
