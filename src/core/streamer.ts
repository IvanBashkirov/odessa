// ChunkStreamer — shared helper for any layer that streams world content around ctx.focus with LODs.
// Using it is optional (a layer may roll its own), but it gives you: distance-sorted loading, LOD swaps
// without popping (old LOD stays until the new one is ready), hysteresis, abort on unload, busy tracking.
//
//   const streamer = new ChunkStreamer(ctx, {
//     name: 'buildings', chunkSize: 256, lods: [220, 900, 4000],
//     load: async (cx, cz, lod, signal) => ({ object: mesh, dispose() { geometry.dispose(); } }),
//   });
//   update(dt) { streamer.update(); }

import type * as THREE from 'three';
import { CHUNK, WORLD_BOUNDS } from '@/shared/coords';
import type { GameContext } from './api';

export interface ChunkHandle {
  /** Added to ctx.scene (or opts.parent) by the streamer; removed on dispose. */
  object?: THREE.Object3D | null;
  /** Free GPU resources, collision groups, etc. */
  dispose(): void;
}

export interface ChunkStreamOpts {
  name: string;
  /** metres; default CHUNK (256). */
  chunkSize?: number;
  /**
   * Max distance (m) at which each LOD is used, ascending: lods[0] is the most detailed.
   * Distance is from ctx.focus to the nearest point of the chunk's XZ box. Scaled by settings.viewScale
   * unless scaleWithQuality === false. Beyond the last value the chunk is unloaded.
   */
  lods: number[];
  scaleWithQuality?: boolean;
  /** concurrent load() calls; default 3 */
  maxConcurrent?: number;
  /** Return null for "nothing here" (remembered; not retried). */
  load(cx: number, cz: number, lod: number, signal: AbortSignal): Promise<ChunkHandle | null>;
  parent?: THREE.Object3D;
  /** restrict to the playable world box (default true) */
  clampToWorld?: boolean;
}

interface Slot {
  cx: number; cz: number;
  lod: number;            // lod currently shown (-1 none)
  handle: ChunkHandle | null;
  loadingLod: number;     // -1 = idle
  abort: AbortController | null;
  dist: number;
}

export class ChunkStreamer {
  readonly size: number;
  private slots = new Map<string, Slot>();
  private active = 0;
  private lastX = Infinity; private lastZ = Infinity; private lastScale = 0;
  private dirty = true;
  private ctx: GameContext;
  private opts: ChunkStreamOpts;

  constructor(ctx: GameContext, opts: ChunkStreamOpts) {
    this.ctx = ctx; this.opts = opts;
    this.size = opts.chunkSize ?? CHUNK;
  }

  /** Force re-evaluation (e.g. after data became available). */
  invalidate() { this.dirty = true; }

  /** Drop everything (e.g. data changed); chunks reload on next update. */
  reset() {
    for (const s of this.slots.values()) this.drop(s);
    this.slots.clear();
    this.dirty = true;
  }

  get loadedCount() { let n = 0; for (const s of this.slots.values()) if (s.handle) n++; return n; }
  get pending() { return this.active; }

  private scale() { return this.opts.scaleWithQuality === false ? 1 : this.ctx.settings.viewScale; }

  private desiredLod(dist: number, cur: number): number {
    const k = this.scale();
    const lods = this.opts.lods;
    const hyst = this.size * 0.12;
    let want = -1;
    for (let i = 0; i < lods.length; i++) if (dist <= lods[i] * k) { want = i; break; }
    if (cur >= 0 && want !== cur) {
      // moving to a coarser lod (or unloading): require being clearly beyond the boundary
      if ((want === -1 || want > cur) && dist <= lods[cur] * k + hyst) return cur;
    }
    return want;
  }

  update() {
    const f = this.ctx.focus;
    const moved = Math.hypot(f.x - this.lastX, f.z - this.lastZ);
    const k = this.scale();
    if (!this.dirty && moved < this.size * 0.06 && k === this.lastScale) { this.pump(); return; }
    this.lastX = f.x; this.lastZ = f.z; this.lastScale = k; this.dirty = false;

    const size = this.size;
    const maxD = this.opts.lods[this.opts.lods.length - 1] * k;
    const clamp = this.opts.clampToWorld !== false;
    let c0 = Math.floor((f.x - maxD) / size), c1 = Math.floor((f.x + maxD) / size);
    let r0 = Math.floor((f.z - maxD) / size), r1 = Math.floor((f.z + maxD) / size);
    if (clamp) {
      c0 = Math.max(c0, Math.floor(WORLD_BOUNDS.minX / size)); c1 = Math.min(c1, Math.floor(WORLD_BOUNDS.maxX / size));
      r0 = Math.max(r0, Math.floor(WORLD_BOUNDS.minZ / size)); r1 = Math.min(r1, Math.floor(WORLD_BOUNDS.maxZ / size));
    }
    const seen = new Set<string>();
    for (let cz = r0; cz <= r1; cz++) {
      for (let cx = c0; cx <= c1; cx++) {
        const dx = Math.max(cx * size - f.x, 0, f.x - (cx + 1) * size);
        const dz = Math.max(cz * size - f.z, 0, f.z - (cz + 1) * size);
        const dist = Math.hypot(dx, dz);
        const key = cx + '_' + cz;
        let s = this.slots.get(key);
        if (!s) {
          if (dist > maxD) continue;
          s = { cx, cz, lod: -1, handle: null, loadingLod: -1, abort: null, dist };
          this.slots.set(key, s);
        }
        s.dist = dist;
        seen.add(key);
      }
    }
    // unload what is out of range
    for (const [key, s] of this.slots) {
      if (!seen.has(key)) s.dist = Infinity;
      const want = this.desiredLod(s.dist, s.lod);
      if (want === -1) {
        this.drop(s);
        this.slots.delete(key);
      }
    }
    this.pump();
  }

  private drop(s: Slot) {
    if (s.abort) { s.abort.abort(); s.abort = null; s.loadingLod = -1; this.active--; this.ctx.busy.end(); }
    if (s.handle) {
      if (s.handle.object) s.handle.object.removeFromParent();
      try { s.handle.dispose(); } catch (e) { console.error(`[${this.opts.name}] dispose failed`, e); }
      s.handle = null;
    }
    s.lod = -1;
  }

  private pump() {
    const max = this.opts.maxConcurrent ?? 3;
    if (this.active >= max) return;
    // candidates: slots whose desired lod differs from shown lod and are not already loading that lod
    const cands: { s: Slot; want: number }[] = [];
    for (const s of this.slots.values()) {
      const want = this.desiredLod(s.dist, s.lod);
      if (want === -1 || want === s.lod) continue;
      if (s.loadingLod === want) continue;
      if (s.loadingLod !== -1 && s.abort) { s.abort.abort(); s.abort = null; s.loadingLod = -1; this.active--; this.ctx.busy.end(); }
      cands.push({ s, want });
    }
    if (!cands.length) return;
    // nearest first; a chunk with nothing on screen yet beats an LOD upgrade at equal distance
    cands.sort((a, b) => (a.s.dist - (a.s.lod === -1 ? 40 : 0)) - (b.s.dist - (b.s.lod === -1 ? 40 : 0)));
    for (const { s, want } of cands) {
      if (this.active >= max) break;
      this.start(s, want);
    }
  }

  private start(s: Slot, lod: number) {
    const ac = new AbortController();
    s.abort = ac; s.loadingLod = lod;
    this.active++;
    this.ctx.busy.begin();
    let p: Promise<ChunkHandle | null>;
    try { p = this.opts.load(s.cx, s.cz, lod, ac.signal); } catch (e) { p = Promise.reject(e); }
    p.then(
      (h) => {
        if (ac.signal.aborted) { if (h) { try { h.dispose(); } catch {} } return; }
        this.active--; this.ctx.busy.end();
        s.abort = null; s.loadingLod = -1;
        const old = s.handle;
        s.handle = h ?? { dispose() {} };
        s.lod = lod;
        if (h?.object) (this.opts.parent ?? this.ctx.scene).add(h.object);
        if (old) {
          if (old.object) old.object.removeFromParent();
          try { old.dispose(); } catch (e) { console.error(`[${this.opts.name}] dispose failed`, e); }
        }
        this.pump();
      },
      (e) => {
        if (ac.signal.aborted) return;
        this.active--; this.ctx.busy.end();
        s.abort = null; s.loadingLod = -1;
        s.lod = lod; // do not retry forever
        if (!s.handle) s.handle = { dispose() {} };
        console.error(`[${this.opts.name}] chunk ${s.cx},${s.cz} lod ${lod} failed`, e);
        this.pump();
      },
    );
  }
}
