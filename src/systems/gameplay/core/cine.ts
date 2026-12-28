// Short borrowed-camera moments: a slow push in on something worth looking at, and pictures for the album.
import * as THREE from 'three';
import type { Game } from './game';
const ease = (u: number) => u * u * (3 - 2 * u);
export interface Move { from: THREE.Vector3; to: THREE.Vector3; look: THREE.Vector3; look1?: THREE.Vector3; fov?: number; fov1?: number; secs: number; hold?: number }
export class Cine {
  private m: (Move & { t: number; done: (v: boolean) => void }) | null = null; private fov0 = 0; private bars: HTMLElement | null = null;
  private look = new THREE.Vector3(); private mine = false; readonly live = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40, on: false };
  constructor(private g: Game) {}
  get on() { return this.mine; }
  private claim(bars = true) {
    const { ctx } = this.g; if (ctx.debug.freeCam) return false;
    if (!this.mine) { this.fov0 = ctx.camera.fov; this.mine = true; ctx.claimCamera('gameplay'); this.g.player.freeze('gp-cine', true); if (bars) { this.bars = document.createElement('div'); this.bars.className = 'gp-bars'; this.g.layer.append(this.bars); } }
    return true;
  }
  /** resolves true when it played to the end, false when skipped or impossible */
  play(m: Move): Promise<boolean> {
    if (!this.claim()) return Promise.resolve(false);
    this.m?.done(false); return new Promise((done) => { this.m = { ...m, t: 0, done }; });
  }
  /** hold the camera and drive `live` yourself (the window view) */
  hold(bars = true) { if (!this.claim(bars)) return false; this.live.on = true; return true; }
  end() {
    this.live.on = false; const m = this.m; this.m = null;
    if (this.mine) {
      this.mine = false; this.bars?.classList.add('out'); const b = this.bars; setTimeout(() => b?.remove(), 500); this.bars = null; this.g.player.freeze('gp-cine', false);
      const c = this.g.ctx.camera; c.fov = this.fov0; c.updateProjectionMatrix(); if (this.g.ctx.cameraOwner === 'gameplay') this.g.player.returnCamera();
    }
    m?.done(false);
  }
  late(dt: number) {
    if (!this.mine) return;
    const { ctx } = this.g, c = ctx.camera;
    if (ctx.cameraOwner !== 'gameplay') { this.end(); return; } // photo mode or a teleport took over
    if (this.live.on) { c.position.copy(this.live.pos); this.look.copy(this.live.look); this.setFov(this.live.fov); c.lookAt(this.look); return; }
    const m = this.m; if (!m) return;
    m.t += dt; const u = Math.min(1, m.t / m.secs), e = ease(u);
    c.position.lerpVectors(m.from, m.to, e); this.look.lerpVectors(m.look, m.look1 ?? m.look, e); c.lookAt(this.look);
    this.setFov((m.fov ?? 42) + ((m.fov1 ?? m.fov ?? 42) - (m.fov ?? 42)) * e);
    if (m.t >= m.secs + (m.hold ?? 0)) { this.m = null; m.done(true); }
  }
  private setFov(f: number) { const c = this.g.ctx.camera; if (Math.abs(c.fov - f) > 0.01) { c.fov = f; c.updateProjectionMatrix(); } }
  /** what the camera sees now, as a small jpeg. Renders once more, because the drawing buffer is not kept. */
  snap(w = 420, hgt = 280, q = 0.78): string | null {
    const { ctx } = this.g;
    try {
      if (ctx.gfx.render) ctx.gfx.render(0); else ctx.renderer.render(ctx.scene, ctx.camera);
      const s = ctx.renderer.domElement, k = Math.max(w / s.width, hgt / s.height), c = document.createElement('canvas'); c.width = w; c.height = hgt;
      const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(s, (w - s.width * k) / 2, (hgt - s.height * k) / 2, s.width * k, s.height * k);
      return c.toDataURL('image/jpeg', q);
    } catch (e) { console.warn('[gameplay] snapshot', e); return null; }
  }
}
