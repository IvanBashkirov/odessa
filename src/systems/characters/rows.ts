// Data textures that change a few rows at a time: only those rows travel to the GPU.
import * as THREE from 'three';

/** call once after creating the texture: its first upload is the whole of it */
export function whole(t: THREE.DataTexture): THREE.DataTexture { t.userData.whole = true; t.onUpdate = () => { t.userData.whole = false; }; t.needsUpdate = true; return t; }
/** row `y` has changed (RGBA textures only) */
export function touch(t: THREE.DataTexture, y: number) {
  if (!t.userData.whole) { const n = t.image.width * 4, s = y * n, R = t.updateRanges; for (let i = 0; i < R.length; i++) if (R[i].start === s) { t.needsUpdate = true; return; } t.addUpdateRange(s, n); }
  t.needsUpdate = true;
}
