// What tools/pipeline/people found out about every walking edge: how far left and right there is pavement, where one steps over a carriageway, where a wall stands.
import type { GameContext } from '@/core/api';
import { fetchBin, fetchJson } from '@/core/net';
import type { WalkEdge } from '@/systems/roads/api';
import { unzlibSync } from 'fflate';

export interface Range { lo: number; hi: number; /** on a carriageway here (driveway, corner link) */ road: boolean; shut: boolean }
export class Bake {
  private lo: Int8Array | null = null; private hi!: Int8Array; private fl!: Uint8Array; private off!: Uint32Array; private step = 2; private q = 8; private edges = 0; private prom = new Set<number>(); private blocked = new Set<number>();
  ready = false;
  constructor(ctx: GameContext) {
    void ctx.busy.track(Promise.all([fetchJson<{ step: number; q: number; edges: number; slices: number; prom: number[]; blocked: number[] }>('/data/people/walk.json'), fetchBin('/data/people/walk.bin')]).then(([h, z]) => {
      if (!h || !z) return; const b = unzlibSync(new Uint8Array(z)), T = h.slices, E = h.edges; if (b.length !== T * 3 + E * 2) return;
      const off = new Uint32Array(E + 1); for (let i = 0; i < E; i++) off[i + 1] = off[i] + b[3 * T + i] + b[3 * T + E + i] * 256; if (off[E] !== T) return;
      this.lo = new Int8Array(b.buffer, b.byteOffset, T); this.hi = new Int8Array(b.buffer, b.byteOffset + T, T); this.fl = b.subarray(2 * T, 3 * T); this.off = off; this.step = h.step; this.q = h.q; this.edges = E; this.prom = new Set(h.prom); this.blocked = new Set(h.blocked);
    }), 'walk ranges').catch((e) => console.warn('[people] walk ranges', e)).finally(() => { this.ready = true; });
  }
  /** the file belongs to the road graph in use */
  fits(edgeCount: number) { if (this.lo && this.edges !== edgeCount) { console.warn('[people] public/data/people/walk.* is older than the road graph: run tools/pipeline/people/build.ts'); this.lo = null; } }
  has(e: WalkEdge) { return !!this.lo && this.off[e.id + 1] - this.off[e.id] === Math.max(1, Math.ceil(e.length / this.step)) + 1; }
  isProm(id: number) { return !!this.lo && this.prom.has(id); }
  isBlocked(id: number) { return !!this.lo && this.blocked.has(id); }
  /** lateral range at s, metres to the right of a→b */
  at(e: WalkEdge, s: number, o: Range): Range | null {
    if (!this.has(e)) return null; const a = this.off[e.id], n = this.off[e.id + 1] - a, t = Math.max(0, Math.min(n - 1, s >= e.length ? n - 1 : s / this.step)), i = Math.floor(t), j = Math.min(n - 1, i + 1), k = t - i, L = this.lo!, H = this.hi, F = this.fl, si = F[a + i] === 2, sj = F[a + j] === 2;
    o.shut = k < 0.5 ? si : sj; const p = si && !sj ? j : i, r = sj && !si ? i : j; o.lo = (L[a + p] + (L[a + r] - L[a + p]) * k) / this.q; o.hi = (H[a + p] + (H[a + r] - H[a + p]) * k) / this.q; if (o.hi < o.lo) o.hi = o.lo = (o.lo + o.hi) / 2; o.road = F[a + (k < 0.5 ? i : j)] === 1; return o;
  }
  /** widest reach over the whole edge */
  span(e: WalkEdge): [number, number] | null { if (!this.has(e)) return null; let l = 99, h = -99; for (let i = this.off[e.id]; i < this.off[e.id + 1]; i++) { if (this.fl[i] === 2) continue; l = Math.min(l, this.lo![i]); h = Math.max(h, this.hi[i]); } return h < l ? null : [l / this.q, h / this.q]; }
}
