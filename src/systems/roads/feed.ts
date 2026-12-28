// Feeds finished tiles to the scene a little per frame, nearest first, so that no arrival makes a slow frame.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';

/** per frame while playing: meshes, triangles, bytes of buffers, ms of main-thread work (one item always passes) */
const PLAY = { meshes: 3, tris: 150e3, bytes: 2e6, ms: 2.5 }, BOOT = { meshes: 48, tris: 4e6, bytes: 48e6, ms: 14 };
/** look this far ahead along the way travelled: seconds, at most metres */
const AHEAD = 3, REACH = 90;
interface Item { x: number; z: number; seq: number; signal?: AbortSignal; bytes: number; tris: number; make: () => THREE.Mesh | void; done: (m: THREE.Mesh | null) => void; fail: (e: unknown) => void }

export class Feed {
  /** the player's place, moved ahead by the speed: what the streamers load around */
  readonly focus = new THREE.Vector3(); readonly stats = { items: 0, worstMs: 0, worst: '' };
  /** ctx for streamers: the same, with `focus` ahead of the player */
  readonly ctx: GameContext;
  private q: Item[] = []; private primed: { m: THREE.Mesh; count: number; item: Item }[] = []; private seq = 0; private real: GameContext;
  private last = new THREE.Vector3(NaN, 0, 0); private vx = 0; private vz = 0; private boot = true; private calm = 0; private t = 0;
  /** loads still under way (set by the layer) */
  pending: () => number = () => 1;
  constructor(ctx: GameContext) { this.real = ctx; this.focus.copy(ctx.focus); this.ctx = Object.create(ctx, { focus: { value: this.focus } }); if (ctx.debug.params.has('trace')) (ctx.debug as any).roadsLoad = this.stats; }
  /** true at the start and after a jump: nobody is driving, load as fast as possible */
  get fast() { return this.boot; }

  /** a piece of main-thread work for the place (x, z); false = given up */
  step(x: number, z: number, make: () => void, signal?: AbortSignal): Promise<boolean> { return this.put(x, z, 0, 0, make, signal).then(() => !signal?.aborted); }
  /** make a mesh (inside a parent that is in the scene) and send its buffers to the GPU in one frame of the budget; it comes back hidden */
  mesh(x: number, z: number, bytes: number, tris: number, make: () => THREE.Mesh | void, signal?: AbortSignal) { return this.put(x, z, Math.max(1, bytes), tris, make, signal); }
  private put(x: number, z: number, bytes: number, tris: number, make: () => THREE.Mesh | void, signal?: AbortSignal) { return new Promise<THREE.Mesh | null>((done, fail) => { this.q.push({ x, z, seq: this.seq++, signal, bytes, tris, make, done, fail }); }); }

  update() {
    const f = this.real.focus, now = performance.now(), dt = Math.min(0.25, (now - this.t) / 1000); this.t = now;
    // speed, smoothed over half a second; a jump is not a speed
    const dx = f.x - this.last.x, dz = f.z - this.last.z, d = Math.hypot(dx, dz); this.last.copy(f);
    if (!(d < 40)) { this.vx = this.vz = 0; this.boot = true; this.calm = 0; } else if (dt > 0) { const k = 1 - Math.exp(-dt / 0.5); this.vx += (dx / dt - this.vx) * k; this.vz += (dz / dt - this.vz) * k; }
    const v = Math.hypot(this.vx, this.vz), l = v < 2 ? 0 : Math.min(AHEAD, REACH / v); this.focus.set(f.x + this.vx * l, f.y, f.z + this.vz * l);
    if (this.boot) { this.calm = !this.pending() && !this.q.length ? this.calm + 1 : 0; if (this.calm > 30) this.boot = false; }
    // what was drawn empty in the last frame is on the GPU now
    for (const { m, count, item } of this.primed) { m.geometry.setDrawRange(0, count); m.frustumCulled = true; m.visible = false; item.done(m); } this.primed.length = 0;
    if (!this.q.length) return;
    const B = this.boot ? BOOT : PLAY, F = this.focus, far = (i: Item) => Math.hypot(i.x - F.x, i.z - F.z);
    if (this.q.length > 1) this.q.sort((a, b) => far(a) - far(b) || a.seq - b.seq);
    let n = 0, bytes = 0, tris = 0, k = 0;
    for (; k < this.q.length; k++) {
      const i = this.q[k]; if (i.signal?.aborted) { i.done(null); continue; }
      if (n + bytes + tris > 0 && i.bytes && (n >= B.meshes || bytes + i.bytes > B.bytes || tris + i.tris > B.tris)) break; const t0 = performance.now(); if (k && t0 - now > B.ms) break;
      try {
        const m = i.make();
        if (m) { n++; bytes += i.bytes; tris += i.tris; const c = m.geometry.drawRange.count; m.geometry.setDrawRange(0, 0); m.frustumCulled = false; m.visible = true; this.primed.push({ m, count: c, item: i }); } else i.done(null);
      } catch (e) { i.fail(e); }
      this.stats.items++; const ms = performance.now() - t0; if (!this.boot && ms > this.stats.worstMs) { this.stats.worstMs = ms; this.stats.worst = `${i.bytes ? 'mesh' : 'step'} ${(i.bytes / 1e6).toFixed(2)} MB at ${i.x | 0},${i.z | 0}`; }
    }
    if (k) this.q.splice(0, k);
  }
}
export const weight = (g: { pos: ArrayLike<number>; uv: ArrayLike<number>; idx: ArrayLike<number> }) => { const v = g.pos.length / 3; return v * 18 + g.uv.length * 4 + g.idx.length * (v > 65535 ? 4 : 2); };
