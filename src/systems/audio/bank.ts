// Sounds are rendered once, in a worker, the first time they are needed, and kept as AudioBuffers (LRU above a memory cap).
import { WorkerPool } from '@/core/workers';
import { RECIPES } from './recipes/index';
import type { Done, Job } from './render';

const CAP = 110e6; // bytes of float samples
export class Bank {
  private sfx = new WorkerPool<Job, Done>(() => new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' }), 2);
  private mus = new WorkerPool<Job, Done>(() => new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' }), 1);
  private have = new Map<string, { buf: AudioBuffer; used: number; bytes: number }>();
  private wait = new Map<string, Promise<AudioBuffer | null>>();
  private last = new Map<string, number>();
  bytes = 0;
  constructor(private ac: BaseAudioContext) {}

  private toBuffer(r: NonNullable<Done>) { const b = this.ac.createBuffer(r.ch.length, r.ch[0].length, r.sr); r.ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i)); return b; }
  /** a variant that differs from the previous one */
  pickVariant(name: string) { const n = RECIPES[name]?.variants ?? 1; if (n < 2) return 0; let v = Math.floor(Math.random() * n); if (v === this.last.get(name)) v = (v + 1) % n; this.last.set(name, v); return v; }
  peek(name: string, v: number) { const h = this.have.get(name + ':' + v); if (h) h.used = this.ac.currentTime; return h?.buf ?? null; }
  /** any variant that is already rendered (instant feedback for steps and clicks) */
  any(name: string) { const n = RECIPES[name]?.variants ?? 1, s = Math.floor(Math.random() * n); for (let i = 0; i < n; i++) { const b = this.peek(name, (s + i) % n); if (b) return b; } return null; }
  get(name: string, v = 0): Promise<AudioBuffer | null> {
    if (!RECIPES[name]) return Promise.resolve(null); const key = name + ':' + v, b = this.peek(name, v); if (b) return Promise.resolve(b);
    let w = this.wait.get(key);
    if (!w) { w = this.sfx.run({ t: 'sound', name, v }).then((r) => { if (!r) return null; const buf = this.toBuffer(r), bytes = buf.length * buf.numberOfChannels * 4; this.have.set(key, { buf, used: this.ac.currentTime, bytes }); this.bytes += bytes; this.trim(); return buf; }).catch((e) => { console.warn('[audio] render failed', key, e); return null; }).finally(() => this.wait.delete(key)); this.wait.set(key, w); }
    return w;
  }
  async section(piece: string, n: number, seed: number) { const r = await this.mus.run({ t: 'music', piece, n, seed }); return r ? { buf: this.toBuffer(r), sec: r.sec! } : null; }
  /** render ahead, quietly, one after another */
  async preload(names: string[]) { for (const n of names) { const k = RECIPES[n]?.variants ?? 1; for (let v = 0; v < k; v++) await this.get(n, v); } }
  private trim() { if (this.bytes < CAP) return; for (const [k, h] of [...this.have].sort((a, b) => a[1].used - b[1].used)) { if (this.bytes < CAP * 0.8) break; if (this.ac.currentTime - h.used < 45) break; this.have.delete(k); this.bytes -= h.bytes; } }
  dispose() { this.sfx.dispose(); this.mus.dispose(); }
}
