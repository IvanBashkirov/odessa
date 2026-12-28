// Animation frames of all (rig, clip) pairs in use, as half-float bone matrices in one texture that is allocated once.
// Clips are baked in a worker; a finished clip is copied into its own rows, at most one per frame.
import * as THREE from 'three';
import { WorkerPool } from '@/core/workers';
import type { ClipName } from './api';
import { CLIP_INFO } from './clips';
import type { BakeReq } from './bank.worker';
import { FRAME_COLS } from './material';
import { NB, type Rig } from './rig';

export interface Baked { row: number; n: number; loop: boolean; dur: number; key: string; /** bank time of the last use */ used: number }
interface Span { y: number; h: number; key: string; b: Baked | null }
const W = NB * 3 * FRAME_COLS, ROWS = 4096, STALE = 600;

export class ClipBank {
  readonly tex: THREE.DataTexture; readonly uniform: { value: THREE.Texture }; readonly stats = { clips: 0, rows: 0, evicted: 0, refused: 0, waiting: 0 };
  private map = new Map<string, Baked>(); private want = new Map<string, { rig: Rig; clip: ClipName }>(); private flying = new Set<string>(); private done: { key: string; clip: ClipName; n: number; data: Uint16Array }[] = [];
  private spans: Span[] = []; private top = 0; private idle: (() => void)[] = []; private full = false; private loading = true;
  private pool = new WorkerPool<BakeReq, { n: number; data: Uint16Array }>(() => new Worker(new URL('./bank.worker.ts', import.meta.url), { type: 'module' }), 2);
  now = 0;
  constructor(private ctx: { renderer: THREE.WebGLRenderer }) { const t = (this.tex = new THREE.DataTexture(null, W, ROWS, THREE.RGBAFormat, THREE.HalfFloatType)); t.source.dataReady = false; t.needsUpdate = true; this.uniform = { value: t }; }
  get frames() { return this.top * FRAME_COLS; } get pending() { return this.want.size + this.flying.size + this.done.length; }
  get(rig: Rig, clip: ClipName, urgent = false): Baked | null {
    const key = rig.id + ':' + clip, b = this.map.get(key); if (b) { b.used = this.now; return b; }
    if (this.flying.has(key) || (this.refused.get(key) ?? 0) > this.now) return null; const q = this.want.get(key);
    if (!q) this.want.set(key, { rig, clip }); if (urgent && this.want.size > 1) this.first = key; return null;
  }
  /** any resident clip of the same build, best one that stands or walks: nobody waits undrawn for his own */
  instead(rig: Rig): Baked | null { for (const c of ['idle', 'idleLook', 'walk']) { const b = this.map.get(rig.id + ':' + c); if (b) { b.used = this.now; return b; } } return null; }
  private first = ''; /** no room: not asked for again before this time */ private refused = new Map<string, number>();
  /** resolves when nothing is waiting to be baked or uploaded */
  settled(): Promise<void> { return this.pending ? new Promise((r) => this.idle.push(r)) : Promise.resolve(); }
  /** once a frame, outside rendering */
  work() {
    this.now++;
    while (this.flying.size < 2 && this.want.size) {
      const key = this.first && this.want.has(this.first) ? this.first : (this.want.keys().next().value as string), { rig, clip } = this.want.get(key)!; this.first = ''; this.want.delete(key); this.flying.add(key);
      this.pool.run({ rig: rig.id, clip }).then((r) => { this.done.push({ key, clip, ...r }); }).catch((e) => { this.flying.delete(key); console.error('[characters] bake', key, e); });
    }
    for (let n = this.loading ? 4 : 1; n > 0 && this.done.length; n--) { const d = this.done.shift()!; this.flying.delete(d.key); this.store(d); }
    this.stats.waiting = this.pending; if (!this.pending) this.loading = false; if (!this.pending && this.idle.length) for (const r of this.idle.splice(0)) r();
  }
  private store(d: { key: string; clip: ClipName; n: number; data: Uint16Array }) {
    const h = d.data.length / (W * 4), s = this.room(h); if (!s) { this.stats.refused++; if (!this.full) console.warn('[characters] animation bank is full'); this.full = true; this.refused.set(d.key, this.now + 60); return; }
    const src = new THREE.DataTexture(d.data, W, h, THREE.RGBAFormat, THREE.HalfFloatType); this.ctx.renderer.copyTextureToTexture(src, this.tex, null, new THREE.Vector2(0, s.y)); src.dispose();
    const c = CLIP_INFO[d.clip.split('~')[0]]; s.key = d.key; s.b = { row: s.y * FRAME_COLS, n: d.n, loop: c.loop, dur: c.duration, key: d.key, used: this.now }; this.map.set(d.key, s.b); this.stats.clips = this.map.size; this.stats.rows = this.top;
  }
  /** rows for a new clip: fresh ones first, then those of neighbouring clips that nobody has played for a while */
  private room(h: number): Span | null {
    if (this.top + h <= ROWS) { const s = { y: this.top, h, key: '', b: null }; this.top += h; this.spans.push(s); return s; }
    return this.clear(h, STALE) ?? this.clear(h, 1); // when all have been played lately: the least recently used that nobody is playing now
  }
  private clear(h: number, stale: number): Span | null {
    let bi = -1, bj = -1, best = Infinity; const S = this.spans;
    for (let i = 0; i < S.length; i++) { let sum = 0, last = 0; for (let j = i; j < S.length; j++) { const b = S[j].b; if (b && this.now - b.used <= stale) break; sum += S[j].h; last = Math.max(last, b ? b.used : 0); if (sum >= h) { if (last < best) { best = last; bi = i; bj = j; } break; } } }
    if (bi < 0) return null;
    let sum = 0; for (let k = bi; k <= bj; k++) { sum += S[k].h; if (S[k].b) { this.map.delete(S[k].key); this.stats.evicted++; } }
    const s: Span = { y: S[bi].y, h, key: '', b: null }, rest: Span[] = sum > h ? [{ y: s.y + h, h: sum - h, key: '', b: null }] : []; S.splice(bi, bj - bi + 1, s, ...rest); return s;
  }
}
