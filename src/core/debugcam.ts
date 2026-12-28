// Free-fly debug camera. Active when ?cam= / ?camw= is in the URL, or while no system has claimed the camera.
//   ?cam=lat,lon,alt,heading,pitch[,fov]   alt = metres ABOVE GROUND at that point; heading compass deg; pitch deg (negative looks down)
//   ?camw=x,y,z,heading,pitch[,fov]        raw world coordinates (y absolute)
// Controls (when not pinned by a screenshot): WASD/QE move, drag to look, Shift = fast, wheel = speed.

import * as THREE from 'three';
import { geoToWorld } from '@/shared/coords';
import type { GameContext } from './api';

export function setupDebugCam(ctx: GameContext) {
  const p = ctx.debug.params;
  const cam = ctx.camera;
  let heading = 200, pitch = -12; // degrees
  let groundRel: { x: number; z: number; alt: number } | null = null;
  const keys = new Set<string>();
  let speed = 40;

  const apply = () => {
    const h = (heading * Math.PI) / 180, pt = (pitch * Math.PI) / 180;
    const dir = new THREE.Vector3(Math.sin(h) * Math.cos(pt), Math.sin(pt), -Math.cos(h) * Math.cos(pt));
    cam.lookAt(cam.position.clone().add(dir));
  };

  if (p.has('cam')) {
    const [lat, lon, alt = 30, hd = 0, pi = -10, fov] = p.get('cam')!.split(',').map(Number);
    const w = geoToWorld(lat, lon);
    groundRel = { x: w.x, z: w.z, alt };
    cam.position.set(w.x, ctx.collision.groundAt(w.x, w.z) + alt, w.z);
    heading = hd; pitch = pi;
    if (fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  } else if (p.has('camw')) {
    const [x, y, z, hd = 0, pi = -10, fov] = p.get('camw')!.split(',').map(Number);
    cam.position.set(x, y, z);
    heading = hd; pitch = pi;
    if (fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  } else {
    cam.position.set(60, 75, -140);
    heading = 200; pitch = -18;
  }
  apply();

  // when terrain arrives, re-seat a ground-relative camera
  ctx.bus.on('terrain:ready', () => {
    if (groundRel) cam.position.y = ctx.terrain.heightAt(groundRel.x, groundRel.z) + groundRel.alt;
  });

  const active = () => ctx.debug.freeCam || ctx.cameraOwner === null;

  window.addEventListener('keydown', (e: KeyboardEvent) => { if (active() && !(e.target instanceof HTMLInputElement)) keys.add(e.code); });
  window.addEventListener('keyup', (e: KeyboardEvent) => { keys.delete(e.code); });
  let dragging = false;
  ctx.canvas.addEventListener('pointerdown', (e) => { if (active()) { dragging = true; groundRel = null; ctx.canvas.setPointerCapture(e.pointerId); } });
  ctx.canvas.addEventListener('pointerup', () => { dragging = false; });
  ctx.canvas.addEventListener('pointermove', (e) => {
    if (!dragging || !active()) return;
    heading = (heading + e.movementX * 0.18 + 360) % 360;
    pitch = Math.max(-89, Math.min(89, pitch - e.movementY * 0.18));
  });
  ctx.canvas.addEventListener('wheel', (e) => { if (active()) speed = Math.max(2, Math.min(2000, speed * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); }, { passive: true });

  return {
    update(dt: number) {
      if (!active()) return;
      const h = (heading * Math.PI) / 180;
      const fwd = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
      const right = new THREE.Vector3(Math.cos(h), 0, Math.sin(h));
      const v = new THREE.Vector3();
      if (keys.has('KeyW')) v.add(fwd); if (keys.has('KeyS')) v.sub(fwd);
      if (keys.has('KeyD')) v.add(right); if (keys.has('KeyA')) v.sub(right);
      if (keys.has('KeyE')) v.y += 1; if (keys.has('KeyQ')) v.y -= 1;
      if (v.lengthSq() > 0) {
        groundRel = null;
        v.normalize().multiplyScalar(speed * (keys.has('ShiftLeft') ? 5 : 1) * dt);
        cam.position.add(v);
      }
      apply();
    },
    /** current pose as a ?camw= string (handy to copy from the console: __odessa.debugCam.pose()) */
    pose() { return `camw=${cam.position.x.toFixed(1)},${cam.position.y.toFixed(1)},${cam.position.z.toFixed(1)},${heading.toFixed(0)},${pitch.toFixed(0)}`; },
    set(x: number, y: number, z: number, hd: number, pi: number) { cam.position.set(x, y, z); heading = hd; pitch = pi; groundRel = null; apply(); },
  };
}
