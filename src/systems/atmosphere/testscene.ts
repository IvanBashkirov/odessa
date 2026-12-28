// ?atmodebug=1 — a private street to judge light by: plastered boxes with balconies, wires, spheres, lamps.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { LightsApi } from './api';

export function buildTestScene(ctx: GameContext) {
  const root = new THREE.Group(); root.name = 'atmo-test';
  const base = ctx.terrain.heightAt(0, 0);
  root.position.set(0, ctx.terrain.ready ? base + 40 : 0, 0);
  const std = (c: number, r = 0.9, o: any = {}) => ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o }));
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, cast = true) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; root.add(o); return o;
  };
  const ground = add(new THREE.PlaneGeometry(9000, 9000), std(0x8b8674), 0, 0, 0, false); ground.rotation.x = -Math.PI / 2;
  const road = add(new THREE.BoxGeometry(400, 0.1, 9), std(0x4a4b4e, 0.85), 0, -0.03, 0, false); road.castShadow = false;
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(400, 0.3, 5), std(0x5b5e63, 0.75), 0, 0.0, s * 7, false);
  const cols = [0xd9b26a, 0xe6cf8e, 0xefe4c8, 0xd9a08b, 0xc98f86, 0xb9c9a3, 0xa9bbc9, 0xa8cfc7, 0xf3eee2].map((c) => std(c));
  const glass = std(0x1b2228, 0.08), trim = std(0xf3eee2), iron = std(0x22302b, 0.6), roof = std(0x8e4b3a, 0.7);
  const lit = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0x15100a, roughness: 0.2, emissive: 0xffb56a }));
  const lights = ctx.use<LightsApi>('lights'); lights?.nightEmissive(lit, 0.9);
  const win = new THREE.BoxGeometry(1.1, 2.2, 0.1), frame = new THREE.BoxGeometry(1.5, 2.6, 0.06), bal = new THREE.BoxGeometry(2.6, 0.15, 1.1), rail = new THREE.BoxGeometry(0.025, 1, 0.025), top = new THREE.BoxGeometry(2.6, 0.05, 0.05);
  let k = 0;
  for (const s of [-1, 1]) for (let i = -9; i < 9; i++) {
    k++; const w = 21, h = 9 + ((k * 7) % 4) * 3.2, x = i * 22 + 11, z = s * 16.5; if (s === 1 && i === 2) continue;
    add(new THREE.BoxGeometry(w, h, 14), cols[k % cols.length], x, h / 2, z);
    add(new THREE.BoxGeometry(w + 0.8, 0.5, 14.8), trim, x, h, z); add(new THREE.BoxGeometry(w - 1, 0.6, 13), roof, x, h + 0.5, z);
    for (let f = 0; f * 4 + 5 < h + 1; f++) for (let c = 0; c < 6; c++) {
      const wx = x - 8.75 + c * 3.5, wy = 2.4 + f * 4, wz = z - s * 7;
      add(frame, trim, wx, wy, wz, false); add(win, (k * 3 + f * 5 + c * 7) % 5 < 2 ? lit : glass, wx, wy, wz - s * 0.03, false);
      if (f > 0 && (c + k) % 3 === 0) { add(bal, trim, wx, wy - 1.2, wz - s * 0.55); add(top, iron, wx, wy - 0.15, wz - s * 1.08);
        for (let b = 0; b < 14; b++) add(rail, iron, wx - 1.25 + b * 0.19, wy - 0.65, wz - s * 1.08); }
    }
  }
  const lamps = [];
  for (let i = -8; i < 8; i++) for (const s of [-1, 1]) {
    const x = i * 24 + (s > 0 ? 12 : 0); add(new THREE.CylinderGeometry(0.06, 0.1, 7, 8), iron, x, 3.5, s * 5.2);
    lamps.push({ x, y: root.position.y + 6.9, z: s * 5.0, color: 0xffb46b, range: 24, intensity: 1 });
    const cr = add(new THREE.IcosahedronGeometry(2.4, 2), std(0x6e8b4e, 0.95), x + 9, 6.5, s * 6.4); cr.scale.y = 1.2; add(new THREE.CylinderGeometry(0.16, 0.22, 5, 8), std(0xb8b39a), x + 9, 2.5, s * 6.4);
  }
  for (let r = 0; r < 14; r++) for (let j = -60; j < 60; j++) lamps.push({ x: j * 34, y: root.position.y + 8, z: 260 + r * 150, color: r % 4 === 0 ? 0xe4eeff : 0xffb46b, range: 24, intensity: 1 });
  lights?.addGroup('atmotest', lamps);
  for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.7, 32, 20), std(i < 3 ? 0xffffff : 0xb8322a, [0.05, 0.3, 0.8][i % 3], { metalness: i === 0 ? 1 : 0 }), 45 + i * 2, 0.9, 1.5);
  const wire = std(0x1d1f21); for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.012, 0.012, 400, 5), wire, 0, 6 + i * 0.35, -1.5 + i).rotation.z = Math.PI / 2;
  // skyline
  const box = new THREE.BoxGeometry(1, 1, 1), im = new THREE.InstancedMesh(box, ctx.gfx.prepMaterial(new THREE.MeshLambertMaterial()), 2600), m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < 2600; i++) { const a = Math.sin(i * 127.1) * 43758.5, b = Math.sin(i * 311.7) * 24634.6; const fx = a - Math.floor(a), fz = b - Math.floor(b), h = 8 + ((i * 13) % 5) * 5 + (i % 37 === 0 ? 40 : 0);
    const z = 180 + fz * 4200; m.makeScale(18, h, 16).setPosition((fx - 0.5) * 7000, h / 2, i % 2 ? z : -z); im.setMatrixAt(i, m); im.setColorAt(i, c.set([0xe8dcc0, 0xd6cdb6, 0xbebbb2, 0xd9b26a][i % 4])); }
  im.castShadow = im.receiveShadow = true; root.add(im);
  ctx.scene.add(root);
}
