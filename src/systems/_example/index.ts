// Template system. Folders starting with "_" are ignored by the loader. Copy this folder to start a new system.
import * as THREE from 'three';
import type { GameContext, System } from '@/core/api';

export default function create(): System {
  let mesh: THREE.Mesh;
  return {
    name: '_example',
    order: 150,
    init(ctx: GameContext) {
      const mat = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0xd9b26a, roughness: 0.9 }));
      mesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat);
      mesh.position.set(0, ctx.terrain.heightAt(0, 0) + 5, 0);
      ctx.scene.add(mesh);
    },
    update(dt) { mesh.rotation.y += dt * 0.2; },
  };
}
