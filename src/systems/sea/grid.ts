// Nested, camera-centred grid (geometry clipmap) in one draw call. attributes: position.xy = integer cell coords, aLevel.
import * as THREE from 'three';

export const LEVELS = 10;
/** first index of every level: drawing from there skips the finer levels (and leaves a hole of 16 of its own cells) */
export const LEVEL_START: number[] = [];
export function makeClipmap(m = 64): THREE.BufferGeometry {
  const pos: number[] = [], lev: number[] = [], idx: number[] = [], h = m / 2, q = m / 4;
  for (let l = 0; l < LEVELS; l++) {
    const base = pos.length / 3; LEVEL_START[l] = idx.length;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) { pos.push(i - h, 0, j - h); lev.push(l); }
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      // the finer level (±q cells, snapped within ±1 cell) covers the middle; keep a 2 cell overlap, clipped in the fragment shader
      if (l > 0 && i >= h - q + 2 && i < h + q - 2 && j >= h - q + 2 && j < h + q - 2) continue;
      const a = base + j * (m + 1) + i, b = a + 1, c = a + m + 1, d = c + 1;
      if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
  }
  // far skirt out to the horizon: ring from the last level to 38 km
  const base = pos.length / 3, S = 14;
  for (const k of [1, 0]) for (let s = 0; s < 4; s++) for (let i = 0; i < S; i++) {
    const t = (i / S) * 2 - 1, p = [[t, -1], [1, t], [-t, 1], [-1, -t]][s];
    pos.push(p[0] * h, 0, p[1] * h); lev.push(k ? LEVELS - 1 : LEVELS);
  }
  const n = S * 4;
  for (let i = 0; i < n; i++) { const a = base + i, b = base + ((i + 1) % n), c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aLevel', new THREE.Float32BufferAttribute(lev, 1));
  g.setIndex(idx);
  return g;
}
