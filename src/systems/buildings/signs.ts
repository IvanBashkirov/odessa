// World text on facades: shop names, house numbers, street plates. Quads merged per chunk and per atlas page.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { SignTex, TexturesApi } from '@/systems/textures/api';
import type { Sign } from './near';

export class SignLayer {
  private ctx: GameContext;
  constructor(ctx: GameContext) { this.ctx = ctx; }
  /** adds meshes to grp, returns the disposer */
  add(grp: THREE.Group, list: Sign[]): () => void {
    const T = this.ctx.use<TexturesApi>('textures'); if (!T?.text) return () => {};
    const by = new Map<THREE.Texture, { t: SignTex; s: Sign }[]>();
    for (const s of list) { const t = T.text(s.text, s.style as any); const l = by.get(t.texture); if (l) l.push({ t, s }); else by.set(t.texture, [{ t, s }]); }
    const geos: THREE.BufferGeometry[] = [];
    for (const l of by.values()) {
      const n = l.length; const pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = new Uint16Array(n * 6);
      l.forEach(({ t, s }, i) => {
        let h = s.h, w = h * t.aspect; if (w > s.maxW) { h *= s.maxW / w; w = s.maxW; } const q = [[-1, -1, t.u0, t.v0], [1, -1, t.u1, t.v0], [1, 1, t.u1, t.v1], [-1, 1, t.u0, t.v1]];
        q.forEach(([a, b, u, v], k) => { const o = i * 4 + k; pos[o * 3] = s.x + s.rx * a * w * 0.5; pos[o * 3 + 1] = s.y + b * h * 0.5; pos[o * 3 + 2] = s.z + s.rz * a * w * 0.5; nor[o * 3] = s.nx; nor[o * 3 + 2] = s.nz; uv[o * 2] = u; uv[o * 2 + 1] = v; col[o * 3] = col[o * 3 + 1] = col[o * 3 + 2] = s.glow; }); idx.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
      const m = new THREE.Mesh(g, T.signMaterial(l[0].t)); m.receiveShadow = true; m.matrixAutoUpdate = false; grp.add(m); geos.push(g);
    }
    return () => geos.forEach((g) => g.dispose());
  }
}
