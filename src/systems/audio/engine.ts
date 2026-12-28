// Mixer, listener, voices. Distances are attenuated here (inverse law with a soft end), panners only give direction.
import type * as THREE from 'three';
import type { BusName, SpaceName } from './api';
import { Bank } from './bank';
import { clamp, db } from './dsp/core';
import { DEFAULT_SR, RECIPES, soundName } from './recipes/index';
import { kernelNode, loadWorklets } from './worklets';

export interface Pos { x: number; y: number; z: number }
export interface VoiceOpts { at?: Pos | (() => Pos) | null; gain?: number; rate?: number; ref?: number; range?: number; loop?: boolean; bus?: BusName; send?: number; delay?: number; pan?: number; lp?: number; offset?: number; /** 0 background, 1 event, 2 the player's own: who gives way when all voices are taken */ prio?: number }
export interface Voice { setGain(g: number, tc?: number): void; setRate(r: number): void; stop(fade?: number): void; readonly alive: boolean; tick(): void }
/** size, t60, damp, wet */
export const SPACES: Record<SpaceName, [number, number, number, number]> = {
  street: [1.5, 0.75, 2600, 0.5], courtyard: [0.85, 0.85, 3600, 0.95], arch: [0.32, 0.9, 3000, 1.3], open: [2.6, 0.45, 1600, 0.16], beach: [3, 0.3, 1200, 0.07], hall: [2.8, 2.4, 3200, 1.2], underpass: [0.7, 1.5, 3000, 1.3], interior: [0.35, 0.35, 2400, 0.7],
};
/** one-shots at once; beds and emitters have their own budgets */
export const MAX_SHOTS = 32;
type V = Voice & { at: any; score: number; loop: boolean; slot: number };
export function falloff(d: number, ref: number, range: number) { if (d >= range) return 0; const g = ref / Math.max(ref, d); const k = d / range; return g * (k < 0.6 ? 1 : Math.pow(1 - (k - 0.6) / 0.4, 1.5)); }

export class Engine {
  ac: AudioContext | OfflineAudioContext; bank: Bank; bus = {} as Record<BusName, GainNode>; vol: Record<BusName, number> = { master: 0.85, ambience: 0.9, sfx: 0.9, music: 0.75, voice: 0.9 };
  world: BiquadFilterNode; duck: GainNode; send: GainNode; wet: GainNode; private room: ReturnType<typeof kernelNode> | null = null; L: Pos = { x: 0, y: 0, z: 0 }; fwd: Pos = { x: 0, y: 0, z: -1 }; private voices = new Set<V>(); shots = 0; peakShots = 0; stolen = 0; private slot = 0; gate: GainNode; private lis = new Float64Array(9).fill(1e9); worklets = false; hq = true; meter: AnalyserNode; private spaceNow = [...SPACES.street]; bornAt = 0; ready: Promise<boolean>;
  constructor(ac: AudioContext | OfflineAudioContext) {
    this.ac = ac; this.bank = new Bank(ac); const g = (v = 1) => { const n = ac.createGain(); n.gain.value = v; return n; };
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.18;
    // DynamicsCompressorNode adds its own make-up gain (≈ +5 dB with these settings), so trim in front of it
    const pre = g(db(2)), clip = ac.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1, a = Math.abs(x); c[i] = a < 0.8 ? x : Math.sign(x) * (0.8 + 0.17 * Math.tanh((a - 0.8) / 0.17)); } clip.curve = c;
    this.bus.master = g(this.vol.master); this.meter = ac.createAnalyser(); this.meter.fftSize = 2048;
    this.gate = g(0); this.bus.master.connect(this.gate).connect(pre).connect(lim).connect(clip).connect(ac.destination); clip.connect(this.meter);
    this.world = ac.createBiquadFilter(); this.world.type = 'lowpass'; this.world.frequency.value = 19000; this.world.Q.value = 0.5; this.duck = g(1); this.world.connect(this.duck).connect(this.bus.master);
    for (const b of ['ambience', 'sfx', 'voice'] as const) { this.bus[b] = g(this.vol[b]); this.bus[b].connect(this.world); }
    this.bus.music = g(this.vol.music); this.bus.music.connect(this.bus.master);
    this.send = g(1); this.wet = g(0.5); this.wet.connect(this.world);
    this.ready = loadWorklets(ac).then((ok) => { this.worklets = ok; if (ok) { this.room = kernelNode(ac, 'space', {}, SPACES.street.slice(0, 3), true); this.send.connect(this.room.node); this.room.node.connect(this.wet); } return ok; });
  }
  get now() { return this.ac.currentTime; }
  setVolume(b: BusName, v: number) { if (!(b in this.vol) || !Number.isFinite(v)) return; this.vol[b] = clamp(v, 0, 1.5); this.bus[b].gain.setTargetAtTime(this.vol[b] * this.vol[b] < 1e-5 ? 0 : this.vol[b], this.now, 0.03); }
  /** the whole mix: 0 silent … 1 playing. Fade-in at the start, ducking for pause and lost focus. */
  setGate(v: number, sec: number) { const p = this.gate.gain, t = this.now; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + sec); }
  /** glide the live acoustic space towards a target [size, t60, damp, wet] */
  setSpace(s: ArrayLike<number>, k = 0.12) { for (let i = 0; i < 4; i++) this.spaceNow[i] += (s[i] - this.spaceNow[i]) * k; const q = this.spaceNow; if (this.room) { this.room.set(0, q[0]); this.room.set(1, q[1]); this.room.set(2, q[2]); } this.wet.gain.setTargetAtTime(q[3], this.now, 0.1); }
  /** cutoff in Hz and level for "the world heard from in here" (closed car, indoors, under water) */
  setWorld(cut: number, level: number) { this.world.frequency.setTargetAtTime(cut, this.now, 0.08); this.duck.gain.setTargetAtTime(level, this.now, 0.08); }

  listener(cam: THREE.Camera) {
    const e = cam.matrixWorld.elements, l = this.ac.listener; this.L.x = e[12]; this.L.y = e[13]; this.L.z = e[14]; this.fwd.x = -e[8]; this.fwd.y = -e[9]; this.fwd.z = -e[10];
    this.setListener(e[4], e[5], e[6]); void l;
  }
  private aim(i: number, a: AudioParam, v: number, eps: number) { if (Math.abs(this.lis[i] - v) < eps) return; this.lis[i] = v; a.setTargetAtTime(v, this.ac.currentTime, 0.02); }
  setListener(ux = 0, uy = 1, uz = 0) { const l = this.ac.listener, p = this.L, f = this.fwd; if (l.positionX) { this.aim(0, l.positionX, p.x, 0.03); this.aim(1, l.positionY, p.y, 0.03); this.aim(2, l.positionZ, p.z, 0.03); this.aim(3, l.forwardX, f.x, 0.01); this.aim(4, l.forwardY, f.y, 0.01); this.aim(5, l.forwardZ, f.z, 0.01); this.aim(6, l.upX, ux, 0.02); this.aim(7, l.upY, uy, 0.02); this.aim(8, l.upZ, uz, 0.02); } else { (l as any).setPosition(p.x, p.y, p.z); (l as any).setOrientation(f.x, f.y, f.z, ux, uy, uz); } }
  dist(p: Pos) { return Math.hypot(p.x - this.L.x, p.y - this.L.y, p.z - this.L.z); }

  /** gain → air absorption → panner → bus, plus a tap into the shared space. Used by voices and emitters alike. */
  private hrtf = 0;
  strip(bus: BusName, positional: boolean, near: boolean, send: number) {
    const ac = this.ac, g = ac.createGain(); g.gain.value = 0; const out: AudioNode[] = [g]; let lp: BiquadFilterNode | null = null, pan: PannerNode | null = null, hr = false; let tail: AudioNode = g;
    if (positional) { lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 0.3; pan = ac.createPanner(); const h = near && this.hq && this.hrtf < 5; if (h) this.hrtf++; hr = h; pan.panningModel = h ? 'HRTF' : 'equalpower'; // HRTF convolution is the dearest node here: only a handful at once
      pan.distanceModel = 'linear'; pan.rolloffFactor = 0; g.connect(lp).connect(pan); tail = pan; out.push(lp, pan); }
    tail.connect(this.bus[bus]); let s: GainNode | null = null; if (send > 0) { s = ac.createGain(); s.gain.value = send; (lp ?? g).connect(s).connect(this.send); out.push(s); }
    const place = (p: Pos, tc: number) => { if (!pan) return; const t = this.now; if (tc) { pan.positionX.setTargetAtTime(p.x, t, tc); pan.positionY.setTargetAtTime(p.y, t, tc); pan.positionZ.setTargetAtTime(p.z, t, tc); } else { pan.positionX.value = p.x; pan.positionY.value = p.y; pan.positionZ.value = p.z; } };
    return { in: g, place, air: (d: number, max = 18000) => lp?.frequency.setTargetAtTime(Math.min(max, 1200 + 17000 * Math.exp(-d / 170)), this.now, 0.05), send: s, kill: () => { if (hr) { hr = false; this.hrtf--; } out.forEach((n) => n.disconnect()); } };
  }

  play(buf: AudioBuffer, o: VoiceOpts = {}): Voice | null {
    const at = o.at ?? null, ref = o.ref ?? 5, range = o.range ?? 120, pos = (): Pos | null => (typeof at === 'function' ? at() : at), p0 = pos(), d0 = p0 ? this.dist(p0) : 0; const g0 = (o.gain ?? 1) * (p0 ? falloff(d0, ref, range) : 1);
    const score = g0 * [0.5, 1, 8][o.prio ?? 1]; if (!o.loop) { if (g0 < 0.004) return null; if (this.shots >= MAX_SHOTS) { let w: V | null = null; for (const q of this.voices) if (!q.loop && q.alive && (!w || q.score < w.score)) w = q; if (!w || w.score >= score) return null; w.stop(0.03); this.stolen++; } this.shots++; this.peakShots = Math.max(this.peakShots, this.shots); }
    const ac = this.ac, src = ac.createBufferSource(); src.buffer = buf; src.loop = !!o.loop; src.playbackRate.value = o.rate ?? 1; const st = this.strip(o.bus ?? 'sfx', !!p0, d0 < 30, o.send ?? 0.35); let head: AudioNode = src;
    if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; src.connect(f); head = f; }
    if (o.pan !== undefined && !p0) { const sp = ac.createStereoPanner(); sp.pan.value = o.pan; head.connect(sp); head = sp; } head.connect(st.in);
    let g = o.gain ?? 1, alive = true; const t0 = this.now + (o.delay ?? 0) + (p0 && d0 > 60 ? (d0 - 60) / 343 : 0); // thunder, horns and bells arrive late, as they should
    if (p0) { st.place(p0, 0); st.air(d0); } if (o.loop) st.in.gain.setTargetAtTime(g0, t0, 0.25); else st.in.gain.value = g0;
    src.start(t0, o.offset ?? 0);
    let counted = !o.loop; const free = () => { if (counted) { counted = false; this.shots--; } }; const moves = typeof at === 'function';
    const v: V = { at, score, loop: !!o.loop, slot: this.slot++ % 6, get alive() { return alive; }, setGain: (x, tc = 0.2) => { g = x; if (!p0) st.in.gain.setTargetAtTime(x, this.now, tc); }, setRate: (r) => { src.playbackRate.setTargetAtTime(r, this.now, 0.05); }, stop: (f = 0.15) => { if (!alive) return; free(); alive = false; st.in.gain.cancelScheduledValues(this.now); st.in.gain.setTargetAtTime(0, this.now, f / 4); src.stop(this.now + f + 0.05); }, tick: () => { const p = pos(); if (!p) return; const d = this.dist(p); st.in.gain.setTargetAtTime(g * falloff(d, ref, range), this.now, 0.09); if (moves) st.place(p, 0.06); st.air(d); } };
    src.onended = () => { alive = false; free(); this.voices.delete(v); st.kill(); src.disconnect(); }; this.voices.add(v); return v;
  }
  /** Play a recipe by name. Late renders (first use) are dropped unless `patient`. */
  async shot(name: string, o: VoiceOpts & { variant?: number; patient?: boolean } = {}): Promise<Voice | null> {
    if ((this.ac as AudioContext).state === 'suspended' && !(this.ac instanceof OfflineAudioContext)) return null; // nothing piles up while the tab sleeps
    name = soundName(name); const r = RECIPES[name]; if (!r) return null; const p = o.at ? (typeof o.at === 'function' ? o.at() : o.at) : null, ref = o.ref ?? r.ref ?? 5, range = o.range ?? r.range ?? 120; if (p && falloff(this.dist(p), ref, range) * (o.gain ?? 1) < 0.004) return null;
    const v = o.variant ?? this.bank.pickVariant(name); let b = this.bank.peek(name, v); const t0 = this.now;
    if (!b) { void this.bank.get(name, v); if (o.variant === undefined) b = this.bank.any(name); } if (!b) { b = await this.bank.get(name, v); if (!b || (!o.patient && !r.loop && this.now - t0 > 0.35)) return null; }
    return this.play(b, { ...o, ref, range, loop: o.loop ?? r.loop, rate: o.rate ?? (r.loop || r.dry ? 1 : 0.95 + Math.random() * 0.1), send: o.send ?? (r.dry ? 0 : 0.35) });
  }
  private frame = 0;
  /** each voice follows its place about ten times a second */
  tick() { const k = this.frame++ % 6; for (const v of this.voices) if (v.slot === k && v.at && v.alive) v.tick(); }
  get voiceCount() { return this.voices.size; }
}
void DEFAULT_SR;
