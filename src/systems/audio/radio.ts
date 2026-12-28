// The car radio: five stations, a dial click between them, cut dead when you get out.
import type { GameContext } from '@/core/api';
import type { RadioApi } from './api';
import type { Engine } from './engine';
import { STATIONS } from './stations';
import { MusicStream } from './stream';

const KEY = 'odessa.radio';
export class Radio implements RadioApi {
  on = false; idx: number; private stream: MusicStream | null = null; private out: GainNode | null = null;
  constructor(private E: () => Engine | null, private ctx: GameContext) { let i = 0; try { i = Number(localStorage.getItem(KEY) ?? 0) || 0; } catch { /* private mode */ } this.idx = i; }
  get stations() { return STATIONS.map(({ id, name, freq, blurb }) => ({ id, name, freq, blurb })); }
  get station() { return this.on ? STATIONS[this.idx % STATIONS.length].id : null; }
  private play() {
    this.halt(0.12); const E = this.E(), s = STATIONS[this.idx % STATIONS.length]; this.ctx.bus.emit('audio:station', { id: s.id, name: s.name, freq: s.freq, blurb: s.blurb }); if (!E) return; const ac = E.ac, g = ac.createGain(), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), mid = ac.createBiquadFilter();
    // a dashboard speaker: no real bass, a cardboard bump, soft top
    hp.type = 'highpass'; hp.frequency.value = s.id === 'gambrinus' ? 180 : 85; lp.type = 'lowpass'; lp.frequency.value = 7800; mid.type = 'peaking'; mid.frequency.value = 900; mid.gain.value = 2.5; mid.Q.value = 0.8; g.gain.value = 0; g.gain.setTargetAtTime(0.55, E.now + 0.18, 0.12); hp.connect(mid).connect(lp).connect(g).connect(E.bus.music); this.out = g;
    void E.shot('dial', { at: null, bus: 'music', patient: true }); this.stream = new MusicStream(E, hp, s.id, { from: Math.floor(Math.random() * 6) }); this.stream.start();
  }
  private halt(f: number) { const E = this.E(); if (E && this.out) { this.out.gain.cancelScheduledValues(E.now); this.out.gain.setTargetAtTime(0, E.now, f / 4); const o = this.out; setTimeout(() => o.disconnect(), f * 1000 + 300); } this.stream?.stop(f); this.stream = null; this.out = null; }
  power(on: boolean) { if (on === this.on) return; this.on = on; if (on) this.play(); else { this.halt(0.08); this.ctx.bus.emit('audio:station', { id: null, name: '', freq: '', blurb: '' }); } }
  next() { if (!this.on) { this.on = true; this.play(); return; } this.idx++; if (this.idx % STATIONS.length === 0) { this.save(); this.power(false); return; } this.save(); this.play(); } // the dial also has an "off" stop
  tune(id: string) { const i = STATIONS.findIndex((s) => s.id === id); if (i < 0) return; this.idx = i; this.on = true; this.save(); this.play(); }
  private save() { this.idx %= STATIONS.length; try { localStorage.setItem(KEY, String(this.idx)); } catch { /* private mode */ } }
  private wasOn = true; onEnter() { if (this.wasOn) setTimeout(() => this.power(true), 900); } onExit() { this.wasOn = this.on || this.wasOn; this.power(false); }
}
