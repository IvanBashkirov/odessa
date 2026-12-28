// Shared between the tile pipeline and the runtime workers.
/** surface materials (texture names of the `textures` service) */
export const MATS = ['asphalt', 'asphalt_patched', 'sett_basalt', 'sett_fan', 'sett_granite', 'lava_slabs', 'paving_tiles', 'paving_old_square', 'concrete_slabs', 'dirt', 'gravel_ballast', 'grass'] as const;
export type Mat = (typeof MATS)[number];
/** index into SURFACES (api.ts) for each material */
export const MAT_SURFACE = [0, 0, 1, 1, 1, 2, 3, 3, 4, 5, 7, 8];
/** zones: must match service.ts ZONES */
export const Z = { none: 0, road: 1, walk: 2, path: 3, plaza: 4, tracks: 5, low: 6, low1: 7, low2: 8 } as const;
/** height above terrain (m) per zone; `low` = dropped kerb */
export const ZL = [0, 0.05, 0.19, 0.065, 0.19, 0.1, 0.075, 0.113, 0.152];
export const Q = 255; // tile coordinate quantum: metres * Q in Uint16 (0..256 m)
/** kerb line kinds */
export const KERB = { kerb: 0, low: 1, skirt: 2, free: 3 } as const;
/** marks: 7 floats each: cx, cz, dirx, dirz, halfWidth, halfLength, kind */
export const MARK = { line: 0, zebra: 1, zebraY: 2, stop: 3, arrowS: 4, arrowL: 5, arrowR: 6, arrowSL: 7, arrowSR: 8, zigzag: 9, manhole: 10, manhole2: 11, manhole3: 12, manholeOld: 13, drain: 14, oil: 15, crack: 16, puddle: 17, patchD: 18, patchL: 19, yellow: 20, dirt: 21, leaves: 22 } as const;

/** order-1 delta per component + byte planes: makes index / position streams deflate ~2× better */
export function delta16(a: Uint16Array, stride: number): Uint8Array {
  const n = a.length, o = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { let d = (a[i] - (i >= stride ? a[i - stride] : 0)) << 16 >> 16; d = ((d << 1) ^ (d >> 31)) & 65535; o[i] = d & 255; o[n + i] = d >> 8; } return o;
}
export function undelta16(o: Uint8Array, stride: number): Uint16Array {
  const n = o.length / 2, a = new Uint16Array(n); for (let i = 0; i < n; i++) { const z = o[i] | (o[n + i] << 8), d = (z >> 1) ^ -(z & 1); a[i] = (i >= stride ? a[i - stride] : 0) + d; } return a;
}
/** decode the quantised line/mark arrays back to metres */
export function expand(a: Record<string, any>) {
  const f = (q: Uint16Array | undefined) => { if (!q) return undefined; const o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) o[i] = q[i] / Q; return o; };
  const u = (k: string, st: number) => { if (a[k + 'D']) a[k] = undelta16(a[k + 'D'], st); };
  u('vx', 2); u('idx', 1); u('kp', 2); u('rp', 2);
  a.kp = f(a.kp); a.rp = f(a.rp);
  if (a.mp) { const n = a.mk.length, o = new Float32Array(n * 7); for (let i = 0; i < n; i++) { const t = (a.mp[i * 5 + 2] / 65536) * Math.PI * 2; o[i * 7] = a.mp[i * 5] / Q; o[i * 7 + 1] = a.mp[i * 5 + 1] / Q; o[i * 7 + 2] = Math.cos(t); o[i * 7 + 3] = Math.sin(t); o[i * 7 + 4] = a.mp[i * 5 + 3] / 1000; o[i * 7 + 5] = a.mp[i * 5 + 4] / 1000; o[i * 7 + 6] = a.mk[i]; } a.marks = o; }
}

export interface TileHeader { arrays: { n: string; t: 'u8' | 'u16' | 'u32' | 'f32' | 'i32'; o: number; l: number }[]; meta: any }
const T: Record<string, any> = { u8: Uint8Array, u16: Uint16Array, u32: Uint32Array, f32: Float32Array, i32: Int32Array };
export function packTile(arrays: Record<string, ArrayBufferView & { length: number }>, meta: any): Uint8Array {
  const H: TileHeader = { arrays: [], meta }; let o = 0; const list: [any, number][] = [];
  for (const [n, a] of Object.entries(arrays)) { const t = Object.keys(T).find((k) => a instanceof T[k])! as any; H.arrays.push({ n, t, o, l: a.length }); list.push([a, o]); o += (a.byteLength + 3) & ~3; }
  let j = new TextEncoder().encode(JSON.stringify(H)); const pad = (4 - ((j.length + 4) % 4)) % 4; if (pad) { const k = new Uint8Array(j.length + pad).fill(32); k.set(j); j = k; }
  const out = new Uint8Array(4 + j.length + o); new DataView(out.buffer).setUint32(0, j.length, true); out.set(j, 4);
  for (const [a, p] of list) out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 4 + j.length + p);
  return out;
}
export function unpackTile(b: ArrayBuffer): { a: Record<string, any>; meta: any } {
  const n = new DataView(b).getUint32(0, true); const H: TileHeader = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const a: Record<string, any> = {}; for (const x of H.arrays) a[x.n] = new T[x.t](b, 4 + n + x.o, x.l);
  return { a, meta: H.meta };
}
