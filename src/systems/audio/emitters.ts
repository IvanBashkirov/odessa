// Continuous positional sounds with level of detail: only the most audible ones own audio nodes.
import type { Anchor, Emitter, EmitterKind, EmitterParams, EngineClass } from './api';
import { clamp, lerp } from './dsp/core';
import { ENGINES, TRAMS } from './dsp/kernels';
import { falloff, type Engine, type Pos, type Voice } from './engine';
import { RECIPES } from './recipes/index';
import { MusicStream } from './stream';
import { kernelNode } from './worklets';

export const posOf = (a: Anchor): (() => Pos) => { if (typeof a === 'function') return a as () => Pos; const o = a as any; if (o.isObject3D) { const q = { x: 0, y: 0, z: 0 }; return () => { const e = o.matrixWorld.elements; q.x = e[12]; q.y = e[13] + 0.8; q.z = e[14]; return q; }; } return () => o as Pos; };
const LOOPS: Partial<Record<EmitterKind, [string, number]>> = { fountain: ['fountain_loop', 1], crowd: ['crowd_bed', 1], market: ['market_bed', 1], cafe: ['cafe_loop', 1], generator: ['generator_loop', 1], transformer: ['transformer_loop', 1], fridge: ['fridge_loop', 1], grill: ['grill_loop', 1], waves: ['sea_bed', 1.4], quay: ['quay_bed', 1], crickets: ['tree_cricket', 1], leaves: ['leaves', 1], flag: ['flag_loop', 1], pigeons: ['sparrow_hedge', 0.6] };
const RANGE: Partial<Record<EmitterKind, [number, number]>> = { engine: [5, 150], tram: [8, 300], trolley: [6, 170], musician: [5, 95], music: [4, 80], radio: [2.5, 40], crowd: [7, 90], market: [9, 160], waves: [15, 300] };
/** speed (m/s) per 1000 rpm in each gear, idle, shift-up rpm, redline */
const BOX: Record<EngineClass, { g: number[]; idle: number; up: number; max: number }> = {
  zhiguli: { g: [2.0, 3.4, 5.3, 7.3], idle: 860, up: 3600, max: 5800 }, modern: { g: [2.1, 3.9, 5.9, 8.0, 10.2], idle: 760, up: 2900, max: 6200 }, electric: { g: [3.2], idle: 0, up: 1e9, max: 12000 }, marshrutka: { g: [1.6, 2.9, 4.6, 7.0, 9.4], idle: 720, up: 2350, max: 3400 }, bus: { g: [2.2, 4.2, 7.2, 10.5], idle: 620, up: 1750, max: 2500 }, truck: { g: [1.7, 3.2, 5.6, 9.0], idle: 640, up: 1850, max: 2700 }, moto: { g: [2.2, 3.8, 5.4, 7.0], idle: 1200, up: 5200, max: 9000 }, scooter: { g: [2.4], idle: 1700, up: 1e9, max: 8200 }, boat: { g: [2.6], idle: 900, up: 1e9, max: 5200 },
};
const ROLL: Record<string, [string, number]> = { sett: ['tyre_sett', 1], cobble: ['tyre_sett', 1.1], stone: ['tyre_sett', 0.7], slabs: ['tyre_sett', 0.55], tiles: ['tyre_sett', 0.45], gravel: ['tyre_gravel', 1], ballast: ['tyre_gravel', 1], dirt: ['tyre_gravel', 0.6], sand: ['tyre_gravel', 0.5], grass: ['tyre_gravel', 0.35] };

type Live = { update(dt: number, d: number, p: Pos): void; kill(fade: number): void };
export class EmitterImpl implements Emitter {
  alive = true; live: Live | null = null; score = 0; pos: () => Pos; p: EmitterParams; gear = 0; shift = 0; rpm = 800; lastV = 0; thr = 0; lastD = -1; dop = 1;
  constructor(public kind: EmitterKind, at: Anchor, p: EmitterParams) { this.pos = posOf(at); this.p = { ...p }; }
  set(p: EmitterParams) { for (const k in p) if ((p as any)[k] !== undefined) (this.p as any)[k] = (p as any)[k]; }
  /** same as stop(): some callers know it by this name */
  remove() { this.stop(); }
  acc = 0;
  stop(fade = 0.3) { this.alive = false; this.live?.kill(fade); this.live = null; }
  private rr: [number, number] = [0, 0]; private rk = -1;
  refRange(): [number, number] { const key = (this.p.ref ?? 0) * 1e4 + (this.p.range ?? 0); if (this.rk !== key) { this.rk = key; this.rr = this.refs(); } return this.rr; }
  private refs(): [number, number] { const r = RANGE[this.kind], n = this.kind === 'loop' ? this.p.name : LOOPS[this.kind]?.[0], q = n ? RECIPES[n] : undefined; return [this.p.ref ?? r?.[0] ?? q?.ref ?? 5, this.p.range ?? r?.[1] ?? q?.range ?? 60]; }
}

export class Emitters {
  all = new Set<EmitterImpl>(); private t = 0; budget = 18; kernels = 6; liveCount = 0; onGear: ((e: EmitterImpl) => void) | null = null;
  constructor(private E: Engine) {}
  add(kind: EmitterKind, at: Anchor, p: EmitterParams = {}) { const e = new EmitterImpl(kind, at, p); this.all.add(e); return e; }

  private pick: EmitterImpl[] = [];
  update(step: number) {
    this.t -= step; if (this.t <= 0) { this.t = 0.3; this.select(); }
    for (const e of this.all) { if (!e.alive) { this.all.delete(e); continue; } if (!e.live) continue; e.acc += step; const every = e.kind === 'engine' || e.kind === 'tram' || e.kind === 'trolley' ? (e.p.inside ? 0 : 0.03) : 0.12; if (e.acc < every) continue; const dt = e.acc; e.acc = 0; const p = e.pos(), d = e.p.inside ? 0 : this.E.dist(p); if (e.lastD >= 0 && dt > 0) { const vr = clamp((d - e.lastD) / dt, -45, 45); e.dop += (343 / (343 + (Math.abs(vr) > 44 ? 0 : vr)) - e.dop) * Math.min(1, dt * 6); } e.lastD = d; e.live.update(dt, d, p); }
  }
  private select() {
    const c = this.pick; c.length = 0; for (const e of this.all) { const [ref, range] = e.refRange(), d = e.p.inside ? 0 : this.E.dist(e.pos()); e.score = falloff(d, ref, range * (e.live ? 1.08 : 1)) * (e.p.gain ?? 1) * (e.live ? 1.3 : 1) * (e.p.inside ? 9 : 1); if (e.score > 0.002) c.push(e); else if (e.live) { e.live.kill(0.4); e.live = null; e.lastD = -1; } }
    c.sort((a, b) => b.score - a.score); let n = 0, k = 0; for (const e of c) { const heavy = e.kind === 'engine' || e.kind === 'tram' || e.kind === 'trolley'; const ok = n < this.budget && (!heavy || k < this.kernels); if (ok) { n++; if (heavy) k++; if (!e.live) e.live = this.start(e); } else if (e.live) { e.live.kill(0.4); e.live = null; } } this.liveCount = n;
  }
  private start(e: EmitterImpl): Live { return e.kind === 'engine' ? this.car(e) : e.kind === 'tram' || e.kind === 'trolley' ? this.rail(e) : e.kind === 'musician' || e.kind === 'music' || e.kind === 'radio' ? this.music(e) : this.loop(e); }

  private loop(e: EmitterImpl): Live {
    const [name, g] = e.kind === 'loop' ? [e.p.name ?? '', 1] : (LOOPS[e.kind] ?? ['', 1]); let v: Voice | null = null, dead = false; const [ref, range] = e.refRange();
    void this.E.shot(name, { at: e.pos, gain: (e.p.gain ?? 1) * g, ref, range, loop: true, bus: 'ambience', variant: Math.floor(Math.random() * (RECIPES[name]?.variants ?? 1)), offset: Math.random() * 2 }).then((x) => { v = x; if (dead) x?.stop(0.1); });
    return { update: () => v?.setGain((e.p.gain ?? 1) * g), kill: (f) => { dead = true; v?.stop(f); } };
  }
  private music(e: EmitterImpl): Live {
    const E = this.E, [ref, range] = e.refRange(), st = E.strip(e.kind === 'musician' ? 'voice' : 'ambience', true, true, 0.5), pre = E.ac.createGain(); pre.gain.value = 1; let head: AudioNode = pre;
    if (e.kind !== 'musician') { const hp = E.ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = e.kind === 'radio' ? 320 : 90; pre.connect(hp); head = hp; } head.connect(st.in); const s = new MusicStream(E, pre, e.p.piece ?? 'accordion', { mono: true }); s.start();
    return { update: (_dt, d, p) => { st.place(p, 0.05); st.air(d); st.in.gain.setTargetAtTime(falloff(d, ref, range) * (e.p.gain ?? 1) * (e.kind === 'radio' ? 0.3 : 0.5), E.now, 0.1); }, kill: (f) => { st.in.gain.setTargetAtTime(0, E.now, f / 4); s.stop(f); setTimeout(() => { st.kill(); pre.disconnect(); }, f * 1000 + 200); } };
  }
  private car(e: EmitterImpl): Live {
    const E = this.E, cls: EngineClass = e.p.cls ?? 'modern', [ref, range] = e.refRange(), st = E.strip('sfx', !e.p.inside, true, e.p.inside ? 0.12 : 0.3), box = BOX[cls]; const k = E.worklets ? kernelNode(E.ac, 'engine', ENGINES[cls], [box.idle, 0, 0, 0]) : null, lvl = E.ac.createGain(), boom = E.ac.createBiquadFilter(); boom.type = 'lowshelf'; boom.frequency.value = 160; boom.gain.value = e.p.inside ? 5 : 0; const cab = E.ac.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = e.p.inside ? 2400 : 16000; cab.Q.value = 0.4; k?.node.connect(boom).connect(cab).connect(lvl); lvl.connect(st.in);
    let roll: Voice | null = null, rollName = '', skid: Voice | null = null, asked = false; const inside = !!e.p.inside;
    return {
      update: (dt, d, p) => {
        const v = Math.abs(e.p.speed ?? 0), a = (v - e.lastV) / Math.max(dt, 1e-3); e.lastV = v; const thr = e.p.throttle ?? clamp(0.22 + a * 0.32, 0, 1); e.thr = lerp(e.thr, thr, Math.min(1, dt * 7)); let load = e.thr, rpm = e.p.rpm;
        if (rpm === undefined) { let r = (v / box.g[e.gear]) * 1000; const up = lerp(box.up, box.max * 0.92, clamp(e.thr * 1.3 - 0.5, 0, 1)); if (r > up && e.gear < box.g.length - 1) { e.gear++; e.shift = 0.28; if (inside) this.onGear?.(e); } else if (e.gear > 0 && r < box.up * 0.42) { e.gear--; e.shift = 0.15; } r = (v / box.g[e.gear]) * 1000; const slip = e.gear === 0 ? 700 * e.thr : 0; e.rpm = Math.max(box.idle + slip, Math.min(box.max, r)); if (e.shift > 0) { e.shift -= dt; load *= 0.15; } rpm = e.rpm; }
        if (k) { k.set(0, rpm * e.dop); k.set(1, load); k.set(2, e.p.running === false ? 0 : 1); }
        const g = falloff(d, ref, range) * (e.p.gain ?? 1); st.in.gain.setTargetAtTime(inside ? 0.8 * (e.p.gain ?? 1) : g, E.now, 0.05); st.place(p, 0.03); st.air(d);
        // tyres
        const [rn, rg] = ROLL[e.p.surface ?? ''] ?? ['tyre_asphalt', 0.8]; const amt = Math.pow(clamp(v / 14, 0, 1.6), 1.25) * rg * g * (inside ? 0.8 : 1);
        if (amt > 0.01 && (rollName !== rn || !roll?.alive) && !asked) { asked = true; const old = roll; void E.shot(rn, { at: inside ? null : e.pos, gain: 0, loop: true, ref, range, send: 0.2 }).then((x) => { asked = false; if (!e.live) { x?.stop(0.05); return; } roll = x; rollName = rn; old?.stop(0.25); }); }
        roll?.setGain(amt / Math.max(0.05, inside ? 1 : falloff(d, ref, range)), 0.08); roll?.setRate(clamp((v / 10) * e.dop, 0.25, 2.6));
        const sk = e.p.skid ?? 0; if (sk > 0.08 && !skid) { skid = { alive: true } as Voice; void E.shot('skid_loop', { at: inside ? null : e.pos, gain: 0, loop: true, patient: true }).then((x) => { skid = x; if (!e.live) x?.stop(0.05); }); } if (skid?.setGain) { skid.setGain(sk * (e.p.surface && ROLL[e.p.surface]?.[0] === 'tyre_gravel' ? 0.15 : 0.9), 0.05); skid.setRate(0.82 + sk * 0.3); }
      },
      kill: (f) => { st.in.gain.setTargetAtTime(0, E.now, f / 4); roll?.stop?.(f); skid?.stop?.(f); setTimeout(() => { k?.kill(); st.kill(); lvl.disconnect(); }, f * 1000 + 100); },
    };
  }
  private rail(e: EmitterImpl): Live {
    const E = this.E, [ref, range] = e.refRange(), inside = !!e.p.inside, st = E.strip('sfx', !inside, true, inside ? 0.1 : 0.3), k = E.worklets ? kernelNode(E.ac, 'tram', TRAMS[e.kind], [0, 0, 0, 1]) : null, cab = E.ac.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = inside ? 3000 : 16000; k?.node.connect(cab).connect(st.in);
    return { update: (dt, d, p) => { const v = Math.abs(e.p.speed ?? 0), a = (v - e.lastV) / Math.max(dt, 1e-3); e.lastV = v; e.thr = lerp(e.thr, e.p.throttle ?? clamp(0.12 + a * 0.8, -1, 1), Math.min(1, dt * 4)); if (k) { k.set(0, v * e.dop); k.set(1, e.thr); k.set(2, e.p.curve ?? 0); k.set(3, e.p.running === false ? 0 : 1); } st.in.gain.setTargetAtTime((inside ? 0.75 : falloff(d, ref, range)) * (e.p.gain ?? 1), E.now, 0.06); st.place(p, 0.03); st.air(d); }, kill: (f) => { st.in.gain.setTargetAtTime(0, E.now, f / 4); setTimeout(() => { k?.kill(); st.kill(); }, f * 1000 + 100); } };
  }
}
