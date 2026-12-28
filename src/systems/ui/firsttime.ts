// First steps: a few quiet key hints, one at a time, each gone for good once the player has done the thing.
// Also: what the game says after "I'm stuck", the one line about the picture tier, and the frame-time readout.
import type { GameContext, Quality } from '@/core/api';
import type { InputApiEx } from '@/systems/input/api';
import type { InteractApi, PlayerApi } from '@/systems/player/api';
import type { UiService } from './api';
import { h, setText } from './dom';
import { glyphFor } from './glyphs';
import { t } from './i18n';
import { prefs, savePrefs } from './prefs';

type Step = 'move' | 'look' | 'talk' | 'notebook';
const STEPS: Step[] = ['move', 'look', 'talk', 'notebook'];
const STUCK: [string, string][] = [
  ['Шо, застряли? Бывает. Двор узкий, город широкий.', 'Stuck, are we? It happens. The yard is narrow, the city is wide.'],
  ['Выходите отсюда. Через эту стену ещё никто не прошёл, и вы не первый пробовали.', 'Come out of there. Nobody has got through this wall yet, and plenty have tried.'],
  ['Ну вот, стоим на ровном месте. А вы переживали.', 'There, solid ground. And you were worried.'],
];

export function createFirstTime(ctx: GameContext, ui: UiService, layer: HTMLElement) {
  const slot = h('div.o-lesson'), meter = h('div.hud-meter');
  layer.querySelector('.o-low')!.append(slot); layer.append(meter);
  const learn = (s: Step) => { if (!prefs.learned.includes(s)) { prefs.learned.push(s); savePrefs(); } if (now === s) hide(); };
  let now: Step | null = null, el: HTMLElement | null = null, age = 0, rest = 3, moved = 0, looked = 0, slow = 0, pad = false;
  const skipped = new Set<Step>(); // not taken up this time: offered again on the next visit
  const hide = () => { const e = el; el = null; now = null; age = 0; rest = 2.5; if (e) { e.classList.add('out'); setTimeout(() => e.remove(), 250); } };
  const show = (s: Step) => {
    pad = (ctx.input as InputApiEx).device === 'gamepad';
    const keys = s === 'move' ? (pad ? [t('leftStick')] : ['W', 'A', 'S', 'D']) : s === 'look' ? [pad ? t('rightStick') : t('mouse')] : s === 'talk' ? [glyphFor('interact', pad ? 'pad' : 'keys')] : [pad ? '▲' : 'T'];
    el = h('div.hint', null, h('span.ks', null, keys.map((k) => h(pad ? 'kbd.pad' : 'kbd', null, k))), h('span', null, t(s === 'look' && pad ? 'cLook' : `l_${s}`)));
    slot.replaceChildren(el); now = s; age = 0;
  };

  let line = 0;
  ctx.bus.on('player:rescued', (e) => {
    if (e.why !== 'asked') return; const [a, b] = STUCK[line++ % STUCK.length];
    setTimeout(() => ui.subtitle('', a, b, 5200), 500);
  });
  ctx.bus.on('ui:screen', (e) => { if (e.id === 'notebook') learn('notebook'); });

  // the core measured this machine and changed the tier
  let told: Quality | null = null;
  (ctx.bus as any).on('perf:quality', (e: { quality: Quality }) => {
    // chosen by hand before the measurement was over: the player's word wins
    if (prefs.quality && prefs.quality !== e.quality) { ctx.settings.set('quality', prefs.quality); return; }
    if (!prefs.toldQuality) told = e.quality;
  });

  return (dt: number) => {
    meter.hidden = !prefs.frameMeter;
    if (prefs.frameMeter && (slow -= dt) <= 0) { slow = 0.5; const p = (window as any).__prof; if (p) setText(meter, `${p.ms.toFixed(1)} ms, ${Math.round(1000 / Math.max(1, p.ms))} fps, ${Math.round((p.scale ?? 1) * 100)}%`); }

    const inp = ctx.input as InputApiEx, pl = ctx.player as PlayerApi;
    const out = !ui.screen && !inp.captured && ctx.has('player') && ctx.cameraOwner === 'player' && !pl.teleporting && !pl.frozen;
    if (out) {
      // done is done, whether or not the hint was up
      if (Math.abs(inp.moveX) + Math.abs(inp.moveY) > 0.2 && (moved += dt) > 0.6) learn('move');
      if ((looked += Math.abs(inp.lookX) + Math.abs(inp.lookY)) > 0.5) learn('look');
      if (inp.pressed('interact') && ctx.use<InteractApi>('interact')?.current) learn('talk');
    }
    // passers-by chatter all the time, so a subtitle does not hold a hint back
    const free = out && pl.mode === 'foot' && !document.querySelector('.banner, .gp-black.on, .choices'), calm = free && !document.querySelector('.postcard, .gp-card, .toast');
    if (told && calm) { const q = told; told = null; prefs.toldQuality = true; savePrefs(); ui.toast(t('qualityTold', { q: t(q).toLowerCase() }), { ms: 7000 }); rest = 8; return; }
    if (now) {
      if (!out) { hide(); return; }
      if ((age += dt) > 24) { skipped.add(now); hide(); } else if (pad !== (inp.device === 'gamepad')) show(now);
      return;
    }
    // how to walk and look cannot wait for a postcard to finish; the other two can
    const basics = !prefs.learned.includes('move') && !skipped.has('move') || !prefs.learned.includes('look') && !skipped.has('look');
    if (!(basics ? free : calm)) { rest = Math.max(rest, 1.5); return; }
    if ((rest -= dt) > 0) return;
    const next = STEPS.find((s) => !prefs.learned.includes(s) && !skipped.has(s) && (s !== 'talk' || !!ctx.use<InteractApi>('interact')?.current) && (s !== 'notebook' || (ctx.has('gameplay') && prefs.learned.includes('move'))));
    if (next) show(next);
  };
}
