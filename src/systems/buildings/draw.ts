// Decides, per render pass, which of a chunk's meshes is drawn, and counts what was drawn.
//   main view      facades (near or mid), never the proxies
//   sun, near me   real geometry: balconies and cornices throw their own shadows
//   sun, farther   a proxy (footprint prism + roof), one small mesh per chunk
// three asks every culled mesh `intersectsFrustum(frustum)` once per pass; a sun cascade has an orthographic frustum.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';

export type Role = 'plain' | 'detail' | 'mid' | 'proxyNear' | 'proxyMid';
const DETAIL_R = 80; // cascades up to this radius (m) may use real geometry …
const DETAIL_D = 60; // … of chunks at most this far from the focus

export class DrawTracker {
  passes: Record<string, { calls: number; tris: number }> = {};
  private seen: Record<string, number> = {};
  readonly shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  private full: boolean; private ctx: GameContext;
  constructor(ctx: GameContext) { this.ctx = ctx; this.full = ctx.debug.params.get('bldshadow') === 'full'; }

  mesh(m: THREE.Mesh, role: Role, box: THREE.Box3 | null, tris: number | { n: number }) {
    m.userData.role = role; m.castShadow = role !== 'plain'; const ctx = this.ctx;
    m.intersectsFrustum = (f) => {
      const p = (f as THREE.Frustum).planes; let r = 0;
      if (p && p[0].normal.dot(p[1].normal) < -0.9999) r = (p[0].constant + p[1].constant) / 2;
      if (!r) { if (role === 'proxyNear' || role === 'proxyMid') return false; }
      else if (role === 'proxyMid') { if (this.full) return false; }
      else if (role === 'mid') { if (!this.full) return false; }
      else { const det = this.full || (r <= DETAIL_R && !!box && box.distanceToPoint(ctx.focus) < DETAIL_D); if (det !== (role === 'detail')) return false; }
      if (!f.intersectsObject(m)) return false;
      const key = r ? 'shadow' + Math.round(r) : 'main'; let c = this.passes[key];
      if (!c || this.seen[key] !== ctx.frame) { this.seen[key] = ctx.frame; c = this.passes[key] = { calls: 0, tris: 0 }; }
      c.calls++; c.tris += typeof tris === 'number' ? tris : tris.n; return true;
    };
  }
}
