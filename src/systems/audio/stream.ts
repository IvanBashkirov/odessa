// Endless music: sections are composed and rendered in the worker one ahead, then butted together on the audio clock.
import type { Engine } from './engine';
import { IDENT_OF, STATIONS } from './stations';

export class MusicStream {
  private n: number; private next = 0; private busy = false; private dead = false; private timer: ReturnType<typeof setInterval> | null = null; private playing = new Set<AudioBufferSourceNode>(); private seed: number; private item = 0; private left = 0; private cur = ''; private fails = 0; done: (() => void) | null = null;
  constructor(private E: Engine, private out: AudioNode, private piece: string, private o: { mono?: boolean; from?: number; once?: boolean } = {}) { this.seed = 1 + Math.floor(Math.random() * 1e6); this.n = o.from ?? 0; }
  start() { this.next = this.E.now + 0.08; void this.pump(); this.timer = setInterval(() => void this.pump(), 1000); }
  /** a radio station is a rota: ident – tune – ident – tune …; anything else is one piece going round */
  private pick(): { piece: string; n: number } { const s = STATIONS.find((x) => x.id === this.piece); if (!s) return { piece: this.piece, n: this.n++ }; if (this.left <= 0) { const id = this.item++ % 2 === 0; this.cur = id ? 'ident_' + IDENT_OF[s.id] : s.piece; this.left = id ? 1 : s.run; if (id) return { piece: this.cur, n: 0 + (this.left = 0) }; } this.left--; return { piece: this.cur, n: this.n++ }; }
  private async pump() {
    if (this.busy || this.dead || this.next - this.E.now > 9) return; this.busy = true;
    try { const q = this.pick(), s = await this.E.bank.section(q.piece, q.n, this.seed); if (this.dead) return; if (!s) { if (this.o.once) { this.finish(); return; } this.n = 0; return; }
      const src = this.E.ac.createBufferSource(); src.buffer = s.buf; const at = Math.max(this.next, this.E.now + 0.03); let node: AudioNode = src; if (this.o.mono) { const m = this.E.ac.createGain(); m.channelCount = 1; m.channelCountMode = 'explicit'; src.connect(m); node = m; } node.connect(this.out); src.start(at); this.playing.add(src); src.onended = () => { this.playing.delete(src); node.disconnect(); }; this.next = at + s.sec; this.fails = 0;
    } catch (e) { if (++this.fails > 2) { console.warn('[audio] music stopped', e); this.stop(0); } } finally { this.busy = false; } if (!this.dead && this.next - this.E.now < 9) void this.pump();
  }
  private finish() { if (this.timer) clearInterval(this.timer); this.timer = null; this.dead = true; this.done?.(); }
  stop(fade = 0.3) { if (this.timer) clearInterval(this.timer); this.timer = null; this.dead = true; for (const s of this.playing) try { s.stop(this.E.now + fade + 0.05); } catch { /* not started */ } }
}
