// Where the cars parked along the kerb leave room to drive. The parked tiles are read once each; every lane gets, for each 3 m, the free strip
// between the parked cars on its right and on its left, and drivers keep inside it.
import { overlap } from './box';
import { segAt, type P, type Seg } from './lanes';
export interface ParkedBox { x: number; z: number; s: number; c: number; hl: number; hw: number }
export const TILE = 256;
/** half length, half width of the bodies (fleet.json meta) */
export type Dims = Record<string, [number, number]>;
const p: P = { x: 0, z: 0, tx: 0, tz: 0 };
/** sideways metres per metre driven */
export const LEAN = 0.1;
export const FREE = 99; const B = { x: 0, z: 0, h: 0, len: 0, wid: 0 };
export class ParkedGrid {
  private g = new Map<number, ParkedBox[]>(); count = 0;
  constructor(readonly types: string[], readonly dims: Dims, readonly size = TILE) {}
  add(cx: number, cz: number, b: ArrayBuffer, skip?: (x: number, z: number) => boolean) {
    const v = new DataView(b), n = Math.floor(b.byteLength / 12);
    for (let i = 0; i < n; i++) { const o = i * 12, f = v.getUint8(o + 7), D = this.dims[this.types[v.getUint8(o + 6)]]; if (!D) continue; const x = (cx + v.getUint16(o, true) / 65536) * this.size, z = (cz + v.getUint16(o + 2, true) / 65536) * this.size, h = (v.getUint16(o + 4, true) / 65536) * Math.PI * 2; if ((f & 3) !== 3 && skip?.(x, z)) continue;
      const k = Math.floor(x / 12) * 65536 + Math.floor(z / 12); let l = this.g.get(k); if (!l) this.g.set(k, (l = [])); l.push({ x, z, s: Math.sin(h), c: -Math.cos(h), hl: D[0], hw: D[1] }); this.count++; }
  }
  /** how deep a moving body stands in a parked one */
  hit(v: { x: number; z: number; h: number; len: number; wid: number }): number { let d = 0; this.near(v.x, v.z, (b) => { B.x = b.x; B.z = b.z; B.h = Math.atan2(b.s, -b.c); B.len = b.hl * 2; B.wid = b.hw * 2; d = Math.max(d, overlap(v, B)); }); return d; }
  near(x: number, z: number, fn: (b: ParkedBox) => void) { const cx = Math.floor(x / 12), cz = Math.floor(z / 12); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of this.g.get((cx + i) * 65536 + cz + j) ?? []) fn(b); }
  /** pairs [left edge, right edge] of the free strip, metres from the lane centre, every 3 m; null = nothing stands near this lane */
  strip(g: Seg): Float32Array | null {
    const n = Math.max(1, Math.round(g.len / 3)), raw = new Float32Array((n + 1) * 2); let any = false;
    for (let i = 0; i <= n; i++) {
      segAt(g, (i * g.len) / n, p); let lo = -FREE, hi = FREE;
      this.near(p.x, p.z, (b) => {
        const dx = b.x - p.x, dz = b.z - p.z, al = dx * p.tx + dz * p.tz, la = -dx * p.tz + dz * p.tx, co = Math.abs(b.s * p.tx + b.c * p.tz), si = Math.abs(-b.s * p.tz + b.c * p.tx); if (Math.abs(al) > b.hl * co + b.hw * si + 1.6) return;
        const w = b.hl * si + b.hw * co; if (Math.abs(la) - w > 2.6) return; any = true; const right = Math.abs(la) < 0.3 ? g.off >= 0 : la > 0; if (right) hi = Math.min(hi, la - w); else lo = Math.max(lo, la + w);
      }); raw[i * 2] = lo; raw[i * 2 + 1] = hi;
    }
    if (!any) return null; const o = new Float32Array(raw.length), step = g.len / n, reach = Math.ceil(30 / step); // steer aside in time: the strip narrows gently before a car and widens again behind it
    for (let i = 0; i <= n; i++) { let lo = -FREE, hi = FREE; for (let j = Math.max(0, i - reach); j <= Math.min(n, i + reach); j++) { const r = LEAN * Math.max(0, Math.abs(i - j) * step - 3); if (raw[j * 2] > -FREE) lo = Math.max(lo, raw[j * 2] - r); if (raw[j * 2 + 1] < FREE) hi = Math.min(hi, raw[j * 2 + 1] + r); } o[i * 2] = lo; o[i * 2 + 1] = hi; }
    return o;
  }
}
/** the shift a body of this width needs from `want`; with cars on both sides it takes the middle */
export function keepIn(lo: number, hi: number, wid: number, want: number, air = 0.25): number {
  const a = lo + wid / 2 + air, b = hi - wid / 2 - air; if (a > b) return (Math.max(lo, -FREE) + Math.min(hi, FREE)) / 2; return Math.max(a, Math.min(b, want));
}
