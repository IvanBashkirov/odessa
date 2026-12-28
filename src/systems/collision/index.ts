// Collision service + optional debug overlay (?coldebug=1).
import * as THREE from 'three';
import type { GameContext, System } from '@/core/api';
import { CollisionWorld } from './world';

export default function create(): System {
  let world: CollisionWorld;
  let overlay: THREE.LineSegments | null = null, next = 0;
  const col = { poly: 0xff5a3c, circle: 0xffc23c, segment: 0xff3cc8, surface: 0x3cd0ff, dyn: 0x6cff5a };

  const redraw = (ctx: GameContext) => {
    const f = ctx.focus, R = 60, d = world.dump(f.x, f.z, R);
    const pos: number[] = [], cs: number[] = [], c = new THREE.Color();
    const line = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => { pos.push(ax, ay, az, bx, by, bz); cs.push(c.r, c.g, c.b, c.r, c.g, c.b); };
    const prism = (r: ArrayLike<number>, y0: number, y1: number) => {
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { line(r[j], y0, r[j + 1], r[i], y0, r[i + 1]); line(r[j], y1, r[j + 1], r[i], y1, r[i + 1]); line(r[i], y0, r[i + 1], r[i], y1, r[i + 1]); }
    };
    const disc = (x: number, z: number, r: number) => { const o: number[] = []; for (let i = 0; i < 12; i++) o.push(x + Math.cos((i / 6) * Math.PI) * r, z + Math.sin((i / 6) * Math.PI) * r); return o; };
    for (const s of d.st) { c.set(col[s.s.kind]); if (s.s.kind === 'circle') prism(disc(s.s.x, s.s.z, s.s.r), s.y0, s.y1); else for (const r of s.rings) prism(r, s.y0, s.y1); }
    c.set(col.surface);
    for (const s of d.su) for (let i = 0, j = s.ring.length - 2; i < s.ring.length; j = i, i += 2) {
      const r = s.ring, n = Math.max(1, Math.ceil(Math.hypot(r[i] - r[j], r[i + 1] - r[j + 1])));
      for (let k = 0; k < n; k++) {
        const p = (t: number) => { const x = r[j] + (r[i] - r[j]) * t, z = r[j + 1] + (r[i + 1] - r[j + 1]) * t; return [x, s.p.heightAt(x, z) + 0.02, z] as const; };
        line(...p(k / n), ...p((k + 1) / n));
      }
    }
    c.set(col.dyn);
    for (const b of d.dy) prism(disc(b.x, b.z, b.r), b.y0, b.y1);
    if (!overlay) {
      overlay = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.85, fog: false }));
      overlay.frustumCulled = false; overlay.renderOrder = 9999; ctx.scene.add(overlay);
    }
    overlay.geometry.dispose();
    overlay.geometry = new THREE.BufferGeometry();
    overlay.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    overlay.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
  };

  return {
    name: 'collision',
    order: 25,
    init(ctx) {
      // Roads draw asphalt and raised sidewalks some cm above the heightfield; feet and wheels belong on top of them.
      // The mesh offsets (roads/format.ts ZL) are the truth; the service's `lift` is the fallback.
      const zones: Record<string, number> = { carriageway: 1, sidewalk: 2, path: 3, plaza: 4, tracks: 5 };
      let ZL: ArrayLike<number> | null = null;
      import('../roads/format').then((m) => { ZL = (m as { ZL?: number[] }).ZL ?? null; }).catch(() => {});
      const lift = (x: number, z: number) => {
        const s = ctx.use<{ surfaceAt?(x: number, z: number): { lift?: number; zone?: string } | null }>('roads')?.surfaceAt?.(x, z);
        if (!s) return 0;
        const i = zones[s.zone ?? ''];
        return (i !== undefined ? ZL?.[i] : undefined) ?? s.lift ?? 0;
      };
      world = new CollisionWorld(() => ctx.terrain, lift);
      ctx.provide('collision', world);
    },
    update(_dt, ctx) { world.tick(); },
    lateUpdate(_dt, ctx) {
      if (ctx.debug.params.get('coldebug') !== '1' || ctx.elapsed < next) return;
      next = ctx.elapsed + 0.4; redraw(ctx);
    },
  };
}
