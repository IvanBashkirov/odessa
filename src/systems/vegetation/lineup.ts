// ?vegdebug=1 — every species and variant in rows on a deck 500 m above the origin, with a 1.8 m reference post each.
// Rows run west→east by species; variants go south. Shoot e.g. --camw 20,512,60,0,-4 --query vegdebug=1
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { SPECIES } from './species';
import type { NearPlants } from './near';
import type { Planting } from './api';

export function lineup(ctx: GameContext, near: NearPlants, add: (g: string, p: Planting[]) => void) {
  const Y = 500; const deck = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0xa7a08f, roughness: 0.95 }))); deck.position.set(200, Y, 0); deck.receiveShadow = true; ctx.scene.add(deck);
  const postG = new THREE.BoxGeometry(0.12, 1.8, 0.12), postM = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0xc23b2a })); let x = 0; const where: Record<string, number> = {}; const far = Number(ctx.debug.params.get('vegfar') || 0);
  if (far) near.setRanges(far);
  for (const s of SPECIES) {
    x += s.r + 1; where[s.name] = Math.round(x * 10) / 10; const list: Planting[] = []; for (let v = 0; v < s.variants; v++) list.push({ x, z: -v * (s.r * 2 + 6), y: Y, species: s.name, scale: 1, rot: 0, whitewash: v === 0 && s.cls === 'tree', grate: v === 0 && s.id < 5, pit: v === 1 && s.id < 5, variant: v });
    add('lineup-' + s.name, list); near.dirty = true;
    const p = new THREE.Mesh(postG, postM); p.position.set(x + s.r * 0.6 + 0.6, Y + 0.9, 2); p.castShadow = true; ctx.scene.add(p); x += s.r + 1;
  }
  (window as any).__veglineup = where;
}
