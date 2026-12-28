// Paints every species variant from 4 azimuths × 3 elevations into one atlas (albedo + tree-space normal) at start-up.
import * as THREE from 'three';
import { bakeMaterial, vegUniforms, TIERS, AZ, MAX_SLOTS } from './materials';
import { SPECIES } from './species';

export const FRAME = 128;
/** species id → first impostor slot, number of slots */
export const slotOf: { first: number; n: number }[] = [];
let total = 0;
for (const s of SPECIES) { const n = s.cls === 'small' ? 0 : s.cls === 'shrub' ? 1 : Math.min(2, s.variants); slotOf[s.id] = { first: total, n }; total += n; }
export const SLOT_COUNT = total;
if (SLOT_COUNT > MAX_SLOTS) console.error('[vegetation] too many impostor slots', SLOT_COUNT);

export async function bakeImpostors(renderer: THREE.WebGLRenderer, geoOf: (species: number, variant: number) => THREE.BufferGeometry | null, yieldFrame: () => Promise<void>) {
  const per = TIERS.length * AZ, cols = 32, rows = Math.ceil((SLOT_COUNT * per) / cols);
  const rt = new THREE.WebGLRenderTarget(cols * FRAME, rows * FRAME, { count: 2, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, anisotropy: 4 } as any);
  vegUniforms.uImpGrid.value.set(cols, rows, 1 / cols, 1 / rows);
  const scene = new THREE.Scene(), mat = bakeMaterial(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.frustumCulled = false; scene.add(mesh);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const clear = () => { const prev = renderer.getRenderTarget(), c = new THREE.Color(), a = renderer.getClearAlpha(); renderer.getClearColor(c); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false); renderer.setClearColor(c, a); renderer.setRenderTarget(prev); };
  clear();
  for (const s of SPECIES) for (let v = 0; v < slotOf[s.id].n; v++) {
    const geo = geoOf(s.id, v); if (!geo) continue; const slot = slotOf[s.id].first + v;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute; let R = 0, H = 0;
    for (let i = 0; i < pos.count; i++) { R = Math.max(R, Math.hypot(pos.getX(i), pos.getZ(i))); H = Math.max(H, pos.getY(i)); }
    R *= 1.02; H *= 1.02; vegUniforms.uSlots.value[slot].set(R, H, 0, s.cls === 'shrub' ? (H > 2 ? 900 : 600) : 0);
    mesh.geometry = geo;
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false;
    for (let t = 0; t < TIERS.length; t++) for (let a = 0; a < AZ; a++) {
      const el = (TIERS[t] * Math.PI) / 180, az = (a / AZ) * Math.PI * 2; const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      cam.left = -R; cam.right = R; const hh = 0.5 * H * Math.cos(el) + R * Math.sin(el); cam.top = hh; cam.bottom = -hh; cam.updateProjectionMatrix();
      cam.position.set(0, H / 2, 0).addScaledVector(d, 150); cam.up.set(0, 1, 0); cam.lookAt(0, H / 2, 0); cam.updateMatrixWorld();
      const i = slot * per + t * AZ + a, x = (i % cols) * FRAME, y = Math.floor(i / cols) * FRAME;
      rt.viewport.set(x, y, FRAME, FRAME); rt.scissor.set(x, y, FRAME, FRAME); rt.scissorTest = true; (rt.texture as any).generateMipmaps = false; for (const q of rt.textures) q.generateMipmaps = false;
      renderer.setRenderTarget(rt); renderer.render(scene, cam);
    }
    renderer.setRenderTarget(prev); renderer.autoClear = auto;
    await yieldFrame();
  }
  // one last empty pass with mipmaps on, so three generates the chain once
  mesh.visible = false; for (const q of rt.textures) q.generateMipmaps = true; const prev = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false;
  rt.viewport.set(0, 0, rt.width, rt.height); rt.scissor.set(0, 0, rt.width, rt.height); rt.scissorTest = false; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(prev); renderer.autoClear = auto;
  vegUniforms.uImpA.value = rt.textures[0]; vegUniforms.uImpN.value = rt.textures[1]; mat.dispose();
  return rt;
}
