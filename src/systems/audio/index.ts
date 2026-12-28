// audio — see docs/contracts/audio.md. Nothing is created until the player has clicked something; nothing at all in screenshot mode.
import type { GameContext, System } from '@/core/api';
import type { Anchor, AudioApi, BusName, Emitter, EmitterKind, EmitterParams, OneShotParams, ZoneOverride } from './api';
import { Ambience } from './ambience';
import { Emitters, posOf } from './emitters';
import { Engine } from './engine';
import { Gameplay } from './gameplay';
import { Radio } from './radio';
import { RECIPES } from './recipes/index';
import { SPOTS } from './spots';
import { MusicStream } from './stream';

const PRELOAD = ['ui_click', 'step_asphalt', 'step_sett', 'step_tiles', 'step_stone', 'sparrow', 'gull_cry', 'wave', 'step_grass', 'step_dirt', 'step_sand', 'step_wood', 'step_water', 'tram_bell', 'door_car', 'door_car_open', 'horn_modern', 'horn_zhiguli', 'tyre_asphalt', 'tyre_sett', 'land', 'jump', 'splash', 'stroke', 'impact', 'bump', 'dog', 'kids', 'dishes', 'pigeon', 'ui_banner', 'ui_open', 'ui_close', 'shutter'];

export default function create(): System {
  let E: Engine | null = null, em: Emitters | null = null, amb: Ambience | null = null, gp: Gameplay | null = null, unlocked = false, dead = false, ctx: GameContext; let radio: Radio; const early: { kind: EmitterKind; at: Anchor; p?: EmitterParams; h: any }[] = [], zones = new Map<string, ZoneOverride>(), vols = new Map<BusName, number>(); let indoors = 0, titled = false; let score: { s: MusicStream; g: GainNode; piece: string } | null = null; const off: (() => void)[] = [];

  const stopMusic = (fade = 2.5) => { if (!score || !E) return; const { s, g } = score; score = null; g.gain.cancelScheduledValues(E.now); g.gain.setTargetAtTime(0, E.now, fade / 4); s.stop(fade); setTimeout(() => g.disconnect(), fade * 1000 + 400); };
  const playMusic = (piece: string, o: { fade?: number; gain?: number } = {}) => { if (!E) { titled = piece === 'theme'; return; } if (score?.piece === piece && piece === 'theme') return; if (piece === 'discovery' && (score || radio.on)) return; stopMusic(1.5); const g = E.ac.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(o.gain ?? (piece === 'discovery' ? 0.6 : 0.8), E.now, (o.fade ?? 0.4) / 3); g.connect(E.bus.music); const s = new MusicStream(E, g, piece, { once: piece === 'discovery', from: 0 }); const me = (score = { s, g, piece }); s.done = () => { if (score === me) setTimeout(() => { if (score === me) score = null; }, 9000); }; s.start(); };

  let blurred = false, screen: string | null = null;
  /** full · half behind the pause menu (volume sliders must still be judged by ear) · a murmur when another window has the focus */
  const gateLevel = () => (document.hidden ? 0 : blurred ? 0.18 : screen === 'settings' ? 0.8 : screen === 'menu' || screen === 'controls' || screen === 'credits' ? 0.5 : screen === 'map' || screen === 'search' || screen === 'notebook' ? 0.7 : 1);
  const gate = (sec: number) => E?.setGate(gateLevel(), sec);
  const tier = () => { if (!E || !em) return; const low = ctx.settings.quality === 'low'; E.hq = !low; em.budget = low ? 12 : 18; em.kernels = low ? 4 : 6; };
  function unlock() {
    if (unlocked || dead || ctx.debug.shot) return; if (!ctx.debug.params.has('audiodebug') && (navigator as any).userActivation?.hasBeenActive === false) return; /* ui:start can come from code: wait for a real key or click */ const AC = window.AudioContext ?? (window as any).webkitAudioContext; if (!AC) return; unlocked = true;
    try {
      E = new Engine(new AC({ latencyHint: 'balanced' })); E.hq = ctx.settings.quality !== 'low'; em = new Emitters(E); tier(); amb = new Ambience(E, em, ctx); amb.zones = zones; gp = new Gameplay(E, em, amb, radio, ctx, (p) => playMusic(p)); gp.indoors = indoors; for (const [b, v] of vols) E.setVolume(b, v);
      em.onGear = () => gp?.one('gear', null, { gain: 0.8 }); for (const x of early) if (!x.h.dead) x.h.real = em.add(x.kind, x.at, x.p); early.length = 0;
      const ac = E.ac as AudioContext; const go = () => { if (ac.state !== 'running') void ac.resume().catch(() => {}); }; go(); for (const k of ['pointerdown', 'keydown', 'touchend'] as const) { addEventListener(k, go, { passive: true }); off.push(() => removeEventListener(k, go)); }
      let nap: ReturnType<typeof setTimeout> | null = null; const vis = () => { if (nap) clearTimeout(nap); nap = null; if (document.hidden) { E?.setGate(0, 0.25); nap = setTimeout(() => void ac.suspend(), 350); } else { go(); gate(0.5); } }; document.addEventListener('visibilitychange', vis); off.push(() => document.removeEventListener('visibilitychange', vis));
      const blur = () => { blurred = true; gate(0.4); }, focus = () => { blurred = false; gate(0.4); }; addEventListener('blur', blur); addEventListener('focus', focus); off.push(() => { removeEventListener('blur', blur); removeEventListener('focus', focus); });
      off.push((ctx.bus as any).on('ui:screen', (p: any) => { screen = p?.id ?? null; gate(0.35); }), (ctx.bus as any).on('settings:changed', tier)); screen = document.body.dataset.uiScreen ?? null; gate(1.6);
      gp.listen(); E.listener(ctx.camera); amb.start(); if (titled) playMusic('theme', { fade: 1.5 }); setTimeout(() => void E?.bank.preload(PRELOAD), 600); ctx.bus.emit('audio:running', {});
    } catch (e) { console.warn('[audio] could not start', e); E = null; dead = true; }
  }

  const api: AudioApi & { spots: typeof SPOTS; debug: () => any } = {
    get running() { return (E?.ac as AudioContext | undefined)?.state === 'running'; },
    emitter(kind, at, params) { if (em) return em.add(kind, at, params); const h: any = { dead: false, real: null as Emitter | null, get alive() { return h.real ? h.real.alive : !h.dead; }, set(p: EmitterParams) { if (h.real) h.real.set(p); else Object.assign(rec.p!, p); }, stop(f?: number) { h.dead = true; h.real?.stop(f); const i = early.indexOf(rec); if (i >= 0) early.splice(i, 1); }, remove() { h.stop(); } }; const rec = { kind, at, p: { ...params }, h }; if (!ctx.debug.shot) early.push(rec); return h; },
    oneShot(kind, at, p: OneShotParams = {}) { if (!E) return; if (kind === 'duma_chime') { amb?.duma(ctx.time.hours); return; } const k = kind === 'step' ? 'step_' + (p.surface ?? 'asphalt') : kind; void E.shot(k, { at: at ? posOf(at) : null, gain: p.gain, rate: p.pitch, ref: p.ref, range: p.range, delay: p.delay, bus: p.bus ?? 'sfx', variant: p.variant, patient: true }); },
    setVolume(b, v) { vols.set(b, v); E?.setVolume(b, v); }, getVolume: (b) => E?.vol[b] ?? vols.get(b) ?? ({ master: 0.85, ambience: 0.9, sfx: 0.9, music: 0.75, voice: 0.9 } as Record<BusName, number>)[b],
    zoneOverride(id, o) { if (o) zones.set(id, o); else zones.delete(id); }, setIndoors(k) { indoors = Math.max(0, Math.min(1, k)); if (gp) gp.indoors = indoors; },
    get radio() { return radio; }, playMusic, stopMusic,
    chime(place, hour) { if (place === 'duma') amb?.duma(hour ?? -1); else amb?.cathedral(hour ?? ctx.time.hours); },
    kinds: () => ({ oneShots: Object.keys(RECIPES).filter((k) => !RECIPES[k].loop), loops: Object.keys(RECIPES).filter((k) => RECIPES[k].loop) }), spots: SPOTS,
    debug: () => E && { gate: +E.gate.gain.value.toFixed(3), master: +E.bus.master.gain.value.toFixed(3), shots: E.shots, peakShots: E.peakShots, stolen: E.stolen, scene: { stalls: amb!.scene.stalls.length / 3, open: +amb!.scene.stallsOpen.toFixed(2), packing: +amb!.scene.packing.toFixed(2), beach: amb!.scene.beach?.id ?? null, beachK: +amb!.scene.beachK.toFixed(2), bathers: +amb!.scene.bathers.toFixed(2), platforms: amb!.scene.platforms.length }, state: (E.ac as AudioContext).state, worklets: E.worklets, voices: E.voiceCount, emitters: em!.all.size, live: em!.liveCount, liveKinds: [...em!.all].filter((e) => e.live).map((e) => `${e.kind}:${e.p.cls ?? e.p.name ?? e.p.piece ?? ''}`), rides: gp!.rides.size, beds: Object.fromEntries([...amb!.beds].map(([k, b]) => [k, +b.t.toFixed(2)])), env: amb!.env, bankMB: +(E.bank.bytes / 1e6).toFixed(1), log: amb!.log, music: score?.piece ?? null, radio: radio.station },
  };
  return {
    name: 'audio', order: 310,
    init(c) {
      ctx = c; radio = new Radio(() => E, ctx); ctx.provide('audio', api); if (ctx.debug.shot && !ctx.debug.params.has('audiodebug')) return;
      if (ctx.debug.params.has('audiodebug')) { const boot = () => { ctx.debug.shot = false; unlock(); ctx.debug.shot = true; return { E, em, amb, gp }; }; void ctx.busy.track(import('./debug').then((m) => m.runDebug(ctx, ctx.debug.params.get('audiodebug')!, boot)), 'audio-debug').catch((e) => console.error('[audio] debug', e)); return; }
      try { const v = JSON.parse(localStorage.getItem('odessa.ui') || '{}').volumes ?? {}; for (const b of ['master', 'ambience', 'sfx', 'music', 'voice'] as const) if (typeof v[b] === 'number') vols.set(b, v[b]); } catch { /* first visit */ } // the menu announces saved volumes before this system exists
      const bus = ctx.bus as any; off.push(bus.on('ui:title', () => { titled = true; playMusic('theme', { fade: 2 }); }), bus.on('ui:start', () => { titled = false; unlock(); if (score?.piece === 'theme') stopMusic(6); }), bus.on('ui:volume', (p: any) => p && api.setVolume(p.bus, p.value)));
      const first = () => unlock(); for (const k of ['pointerdown', 'pointerup', 'keydown'] as const) { addEventListener(k, first, { passive: true }); off.push(() => removeEventListener(k, first)); }
    },
    lateUpdate(dt) {
      if (!E || !em || !amb || !gp) return; E.listener(ctx.camera); if ((E.ac as AudioContext).state !== 'running') return;
      if (ctx.player.mode === 'vehicle' && ctx.input.pressed('radioNext')) radio.next(); gp.update(dt); em.update(dt); amb.update(dt); E.tick();
    },
    dispose() { dead = true; off.forEach((f) => f()); gp?.dispose(); radio?.power(false); stopMusic(0); void (E?.ac as AudioContext | undefined)?.close?.(); E?.bank.dispose(); },
  };
}
