// Dolphin and wall lizard.
import { cone, decimate, ellip, meshSDF, smin, type F } from '../characters/sdf';
import { CHAIN } from '../../src/systems/animals/small';
import type { V3 } from '../../src/systems/animals/math';
import { addRaw, MAT, newGeo, type Geo } from './common';
const u = (f: F[], k: number): F => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
const chainW = (z: number[]) => (_x: number, _y: number, zz: number): [number, number][] => { let i = 0; while (i < z.length - 1 && zz < z[i + 1]) i++; if (zz >= z[0]) return [[0, 1]]; if (i === z.length - 1) return [[i, 1]]; const t = Math.min(1, Math.max(0, (z[i] - zz) / (z[i] - z[i + 1]))); return [[i, 1 - t], [i + 1, t]]; };
const flat = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, a = 0, b = 0, c = 0) => ellip(cx, cy, cz, rx, ry, rz, a, b, c);
export function buildSmall(): Geo[] {
  const out: Geo[] = []; const mk = (name: string, f: F, lo: V3, hi: V3, h: number, tris: number[], paint: (x: number, y: number, z: number, n: V3) => V3, ao: number) => { const raw = meshSDF(f, lo, hi, h); tris.forEach((t, lod) => { const g = newGeo(name, 'main', lod); addRaw(g, decimate(raw, t), { f, weights: chainW(CHAIN[name].z), ao, paint: (x: number, y: number, z: number, n: V3) => ({ mat: MAT.plain, col: paint(x, y, z, n) }) } as any); out.push(g); }); console.log(name, out.at(-1)!.idx.length / 3); };
  const D = 0.115; mk('dolphin', u([ellip(0, 0, 0.2, 0.17, 0.185, 0.62), ellip(0, 0, -0.5, 0.075, 0.095, 0.55), cone(0, -0.03, 0.72, 0, -0.045, 0.95, 0.055, 0.032), ellip(0, 0.03, 0.66, 0.1, 0.1, 0.15), flat(0, 0.23, -0.06, 0.013, 0.12, 0.085, -0.75), flat(0.2, -0.13, 0.32, 0.15, 0.014, 0.06, 0, 0.6, -0.45), flat(-0.2, -0.13, 0.32, 0.15, 0.014, 0.06, 0, -0.6, 0.45), flat(0.12, 0, -1.02, 0.15, 0.014, 0.065, 0, 0.5), flat(-0.12, 0, -1.02, 0.15, 0.014, 0.065, 0, -0.5)], 0.06), [-0.4, -0.3, -1.2], [0.4, 0.42, 1.05], 0.019, [800, 220], (_x, y, z, n) => { void z; const b = Math.min(1, Math.max(0, (y + n[1] * 0.06 + 0.06) / D)); return [0.72 - 0.44 * b, 0.74 - 0.42 * b, 0.75 - 0.36 * b]; }, 0.1);
  const leg = (x: number, z: number, dz: number): F => u([cone(x * 0.006, 0.008, z, x * 0.018, 0.009, z + dz * 0.6, 0.0026, 0.002), cone(x * 0.018, 0.009, z + dz * 0.6, x * 0.021, 0.0015, z + dz, 0.002, 0.0016)], 0.002);
  mk('lizard', u([ellip(0, 0.0095, 0.012, 0.0075, 0.0062, 0.032), ellip(0, 0.0105, 0.05, 0.0056, 0.0048, 0.0115), cone(0, 0.0085, -0.012, 0, 0.004, -0.125, 0.0054, 0.0008), leg(1, 0.03, 0.012), leg(-1, 0.03, 0.012), leg(1, -0.008, -0.012), leg(-1, -0.008, -0.012)], 0.004), [-0.026, -0.002, -0.13], [0.026, 0.02, 0.066], 0.0011, [360, 90], (x, y) => { const s = Math.abs(Math.abs(x) - 0.0042) < 0.0013 && y > 0.009; return s ? [0.86, 0.86, 0.62] : y < 0.006 ? [0.78, 0.8, 0.62] : [0.36, 0.44, 0.22]; }, 0.004);
  return out;
}
