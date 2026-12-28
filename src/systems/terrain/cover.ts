// Streams 1024 m cover tiles (2 m cells) into a 6×6 toroidal texture array around the focus.
import * as THREE from 'three';
import { fetchBin } from '@/core/net';

export const T_SIZE = 512, T_M = 1024, RING = 6;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export class CoverTiles {
  readonly data = new Uint8Array(T_SIZE * T_SIZE * RING * RING);
  readonly tex: THREE.DataArrayTexture;
  /** per layer: tile x, tile z (or 99999 = empty) */
  readonly slots: THREE.Vector2[] = Array.from({ length: RING * RING }, () => new THREE.Vector2(99999, 99999));
  private loading = new Set<string>();
  private missing = new Set<string>();
  private lx = NaN; private lz = NaN;
  private track: <T>(p: Promise<T>) => Promise<T>;
  constructor(track: <T>(p: Promise<T>) => Promise<T>) {
    this.track = track;
    const t = this.tex = new THREE.DataArrayTexture(this.data, T_SIZE, T_SIZE, RING * RING);
    t.format = THREE.RedIntegerFormat; t.type = THREE.UnsignedByteType; t.internalFormat = 'R8UI';
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
  }
  update(x: number, z: number) {
    const fx = x / T_M, fz = z / T_M;
    if (Math.abs(fx - this.lx) + Math.abs(fz - this.lz) < 0.05) return;
    this.lx = fx; this.lz = fz;
    // 5×5 tiles whose centre is nearest to the focus: always inside the 6×6 torus
    const cx = Math.floor(fx), cz = Math.floor(fz), want: [number, number, number][] = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) want.push([cx + i, cz + j, Math.hypot(cx + i + 0.5 - fx, cz + j + 0.5 - fz)]);
    want.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of want) {
      const k = this.layer(i, j), s = this.slots[k], key = i + '_' + j;
      if ((s.x === i && s.y === j) || this.loading.has(key) || this.missing.has(key)) continue;
      this.loading.add(key);
      this.track(fetchBin(`/data/terrain/cover/${key}.bin`).then((b) => {
        this.loading.delete(key);
        if (!b) { this.missing.add(key); return; }
        if (Math.abs(i + 0.5 - this.lx) > 3.5 || Math.abs(j + 0.5 - this.lz) > 3.5) return; // moved on
        const src = new Uint8Array(b), out = this.data; let p = 0, o = k * T_SIZE * T_SIZE; const end = o + T_SIZE * T_SIZE;
        while (p < src.length && o < end) {
          const v = src[p++]; let n = 0, sh = 0, c: number;
          do { c = src[p++]; n |= (c & 127) << sh; sh += 7; } while (c & 128);
          out.fill(v, o, Math.min(end, o + n)); o += n;
        }
        s.set(i, j); this.tex.addLayerUpdate(k); this.tex.needsUpdate = true;
      }, (e) => { this.loading.delete(key); console.warn('[terrain] cover tile', key, e); }));
    }
  }
  private layer(i: number, j: number) { return mod(j, RING) * RING + mod(i, RING); }
  /** class or -1 when that tile is not resident */
  at(x: number, z: number): number {
    const cx = Math.floor((x + 1) / 2), cz = Math.floor((z + 1) / 2), i = Math.floor(cx / T_SIZE), j = Math.floor(cz / T_SIZE), k = this.layer(i, j), s = this.slots[k];
    return s.x === i && s.y === j ? this.data[k * T_SIZE * T_SIZE + (cz - j * T_SIZE) * T_SIZE + (cx - i * T_SIZE)] : -1;
  }
}
