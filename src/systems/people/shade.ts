// Shadows of the good bodies: a twelve-thousand-triangle figure throws the shadow of a coarse one, and only into the nearest sun cascade.
import * as THREE from 'three';

const cache = new WeakMap<ArrayLike<number>, { index: Uint32Array | Uint16Array; full: number }>();
/** the body's own index followed by a coarse one: corners snapped to one vertex per 4.5 cm cell. Vertices stay the body's own, so it moves the same. */
function withCoarse(g: THREE.BufferGeometry) {
  const src = g.index!.array, hit = cache.get(src); if (hit) return hit; const P = g.getAttribute('position'), n = P.count; let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < n; i++) { const y = P.getY(i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const c = (y1 - y0) / 38 || 1, cell = new Map<number, number>(), rep = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = (Math.floor(P.getX(i) / c) + 512) * 1048576 + (Math.floor((P.getY(i) - y0) / c) + 512) * 1024 + Math.floor(P.getZ(i) / c) + 512; let r = cell.get(k); if (r === undefined) cell.set(k, (r = i)); rep[i] = r; }
  const out: number[] = [], seen = new Set<string>(); for (let i = 0; i < src.length; i += 3) { const a = rep[src[i]], b = rep[src[i + 1]], d = rep[src[i + 2]]; if (a === b || b === d || a === d) continue; const k = a < b && a < d ? `${a},${b},${d}` : b < d ? `${b},${d},${a}` : `${d},${a},${b}`; if (seen.has(k)) continue; seen.add(k); out.push(a, b, d); }
  const index = new (n > 65535 ? Uint32Array : Uint16Array)(src.length + out.length); index.set(src as Uint16Array); index.set(out, src.length); const r = { index, full: src.length }; cache.set(src, r); cache.set(index, r); return r;
}
export const wide = (c: THREE.Camera) => { const o = c as THREE.OrthographicCamera; return o.right - o.left; };
export function coarseShadow(root: THREE.Object3D) {
  root.userData.system = 'people'; root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry.index || !m.castShadow) return; const g = m.geometry, r = withCoarse(g); if (g.index!.array !== r.index) g.setIndex(new THREE.BufferAttribute(r.index, 1)); g.setDrawRange(0, r.full);
    m.onBeforeShadow = (_r, _o, _c, sc) => { if (wide(sc) > 70) g.setDrawRange(r.full, 0); else g.setDrawRange(r.full, r.index.length - r.full); }; m.onAfterShadow = () => { g.setDrawRange(0, r.full); }; });
}
