// ?animdebug=1 line-up of everything · ?animdebug=cats every cat pose · ?animdebug=<species>&clip=<name> close-up. The stage stands 300 m above the origin.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { CAT_COATS, DOG_COATS, PLUMAGE } from './coats';
import type { Body, Herd } from './herd';
export function debugStage(ctx: GameContext, herd: Herd, mode: string): Body[] {
  const Y = 300, out: Body[] = []; const g = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0xb7ad9c, roughness: 0.95 }))); g.position.set(0, Y - 0.002, 0); g.receiveShadow = true; ctx.scene.add(g);
  const clipQ = ctx.debug.params.get('clip'), coatQ = ctx.debug.params.get('coat'); let cam: [number, number, number, number, number, number];
  const put = (sp: string, clip: string, x: number, z: number, coat: number, o: Partial<Body> = {}) => { const b = herd.make(sp, clip, { x, y: Y, z, coat: coat + ((out.length * 0.37) % 1) * 0.98, cast: sp === 'cat' || sp === 'dog', far: 999, ...o }); b.ph = (out.length * 0.61) % 1; out.push(b); return b; };
  if (mode === 'cats') { const c = Object.keys(herd.clips.cat); c.forEach((n, i) => { const r = Math.floor(i / 6), k = i % 6; put('cat', n, (k - 2.5) * 0.72, -r * 0.8, [1, 0, 3, 4, 7, 8, 6, 9, 2, 10, 5, 11][i % 12], { yaw: 0.75 }); }); cam = [0, Y + 1.55, 2.0, 180, -29, 50]; }
  else if (mode === '1') {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.8, 0.06), ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0xc8322a }))); post.position.set(-2.9, Y + 0.9, -0.4); post.castShadow = true; ctx.scene.add(post);
    CAT_COATS.forEach((_, i) => put('cat', i % 3 ? 'stand' : 'sit', (i - 5.5) * 0.46, 0.7, i, { yaw: 0.9 })); put('cat', 'sit', 2.9, 0.75, 0, { scale: 0.52, big: 1.28, yaw: 0.4 }); DOG_COATS.forEach((_, i) => put('dog', ['stand', 'sit', 'walk', 'lie', 'stand', 'wag', 'sit'][i], (i - 3) * 0.85, -0.6, 20 + i, { yaw: 0.9 }));
    const gr = ['gull', 'gull', 'pigeon', 'pigeon', 'pigeon', 'cormorant', 'crow', 'sparrow', 'duck', 'duck', 'swan']; gr.forEach((s, i) => { const p = PLUMAGE[s]; put(s, s === 'cormorant' ? 'dry' : i % 4 === 3 ? 'peck' : 'stand', (i - 5) * 0.5, 1.35, p[[0, 3, 0, 3, 5, 0, 0, 0, 0, 1, 0][i]], { yaw: 0.8, x: (i - 5) * 0.5 + (s === 'swan' ? 0.4 : 0) }); });
    ['gull_f', 'pigeon_f', 'cormorant_f', 'crow_f', 'sparrow_f', 'swift_f', 'butterfly_f'].forEach((s, i) => put(s, i % 2 ? 'flap' : 'glide', (i - 3.5) * 0.85, -0.2, 100 + PLUMAGE[s.slice(0, -2)][0], { y: Y + 1.5 + (i % 2) * 0.3, yaw: 0.6, pitch: 0.15, roll: 0.5 })); ['lizard', 'dolphin'].forEach((s, i) => put(s, i ? 'swim' : 'stand', i * 1.5 - 0.25, i ? -2 : 1.75, PLUMAGE[s][0], { y: Y + i * 0.6, yaw: 1.2 })); cam = [0, Y + 1.55, 4.3, 180, -12, 52];
  } else { const c = coatQ ? +coatQ : mode === 'cat' ? 1 : mode === 'dog' ? 20 : PLUMAGE[mode.replace('_f', '')]?.[0] ?? 0; const s = mode === 'dog' || mode === 'swan' ? 2 : mode === 'dolphin' ? 5 : 1; [2.6, 0.75, 0].forEach((yaw, i) => put(mode, clipQ ?? 'stand', (i - 1) * 0.62 * s, 0, c + (mode.endsWith('_f') ? 100 : 0), { yaw, y: Y + (mode.endsWith('_f') ? 0.25 : 0) })); cam = [0, Y + 0.42 * s, 1.35 * s, 180, -12, 48]; }
  const q = ctx.debug.params.get('camw'); if (!q || q === '0,0,0,0,0') { const p = () => { ctx.camera.position.set(cam[0], cam[1], cam[2]); ctx.camera.rotation.set((cam[4] * Math.PI) / 180, 0, 0, 'YXZ'); ctx.camera.fov = cam[5]; ctx.camera.updateProjectionMatrix(); ctx.focus.copy(ctx.camera.position); }; (out as any).cam = p; }
  return out;
}
