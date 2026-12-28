// Pause menu, settings, controls, credits.
import type { GameContext, InputAction, Quality } from '@/core/api';
import type { UiService } from './api';
import type { PlayerApi } from '@/systems/player/api';
import type { SkyApi, WeatherName } from '@/systems/atmosphere/api';
import { h, setText } from './dom';
import { t } from './i18n';
import { glyphFor } from './glyphs';
import { broadcast, prefs, savePrefs, type Prefs } from './prefs';

export function langSwitch(ctx: GameContext): HTMLElement {
  const row = h('div.lang', { role: 'group', 'aria-label': 'Language' });
  const L = [['en', 'EN'], ['uk', 'УКР'], ['ru', 'РУС']] as const;
  const paint = () => [...row.children].forEach((b, i) => b.classList.toggle('on', L[i][0] === ctx.settings.lang));
  for (const [id, label] of L) row.append(h('button', { onclick: () => { ctx.settings.set('lang', id); paint(); } }, label));
  paint();
  return row;
}
/** arrow-key / enter navigation over the buttons in a container */
export function arrowNav(el: HTMLElement, sel: string) {
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if ((document.activeElement as HTMLInputElement)?.type === 'range') return;
    const all = [...el.querySelectorAll<HTMLElement>(sel)].filter((b) => b.offsetParent);
    if (!all.length) return;
    e.preventDefault();
    const i = all.indexOf(document.activeElement as HTMLElement);
    all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
  };
  el.addEventListener('keydown', key);
  el.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) el.dispatchEvent(new CustomEvent('uiclick', { bubbles: true })); });
}

let returnTo: string | null = null;
export function openSub(ui: UiService, id: string, from: string | null) { returnTo = from; ui.openScreen(id); }

export function registerMenus(ctx: GameContext, ui: UiService) {
  document.addEventListener('uiclick', () => ctx.bus.emit('ui:click', {}));
  const relang = (id: string, el: HTMLElement, build: () => void) => {
    build();
    return ctx.bus.on('ui:lang', () => { if (ui.screen === id) { el.replaceChildren(); build(); } });
  };
  const goBack = () => { const r = returnTo; returnTo = null; if (r) ui.openScreen(r); else ui.closeScreen(); };

  // ── pause
  ui.registerScreen('menu', {
    mount(el) {
      const sp = ctx.time.speed; let restored = false;
      ctx.time.speed = 0;
      const off = relang('menu', el, () => {
        const item = (label: string, fn: () => void, key?: string) => h('button.m-item', { onclick: fn }, h('span', null, label), key ? h('kbd', null, key) : null);
        const map = ctx.use<any>('map');
        const p = ctx.has('player') ? ctx.player.position : ctx.focus;
        const s = map?.streetAt?.(p.x, p.z, 80);
        const loc = map?.localityAt?.(p.x, p.z);
        const n = s ? ui.names(s) : null;
        el.append(h('div.paper.menu-card', null,
          h('div.menu-where', null,
            h('div.plate.plate-l', null, h('i.bolt'), h('span.plate-t', null, n?.title || 'ОДЕСА'), h('i.bolt')),
            h('p', null, [...new Set([n?.sub, loc?.hood && ui.names(loc.hood).title])].filter((v) => v && v !== n?.title).concat(clockText(ctx.time.hours)).join(', '))),
          h('nav.m-list', null,
            item(t('resume'), () => ui.closeScreen(), 'Esc'),
            item(t('findAddress'), () => ui.openScreen('search'), '/'),
            item(t('map'), () => ui.openScreen('map'), 'M'),
            item(t('photo'), () => ui.openScreen('photo'), 'P'),
            ctx.has('gameplay') ? item(t('notebook'), () => ui.openScreen('notebook'), 'T') : null,
            item(t('stuck'), () => { ui.closeScreen(); (ctx.player as PlayerApi).unstuck?.(); }, 'U'),
            item(t('settings'), () => openSub(ui, 'settings', 'menu')),
            item(t('controls'), () => openSub(ui, 'controls', 'menu')),
            item(t('credits'), () => openSub(ui, 'credits', 'menu')),
            item(t('toTitle'), () => ui.openScreen('title'))),
          langSwitch(ctx)));
        arrowNav(el, '.m-item');
        el.querySelector<HTMLElement>('.m-item')?.focus();
      });
      return () => { off(); if (!restored) { restored = true; if (ctx.time.speed === 0) ctx.time.speed = sp; } };
    },
  });

  const page = (id: string, title: string, body: (host: HTMLElement) => void) => ui.registerScreen(id, {
    onEscape() { goBack(); return true; },
    mount(el) {
      return relang(id, el, () => {
        const host = h('div.pg-body');
        el.append(h('div.paper.pg', null,
          h('header.pg-head', null, h('h1', null, t(title)), h('button.link', { onclick: goBack }, t('back'))), host));
        body(host);
        arrowNav(el, 'button, input');
      });
    },
  });

  // ── settings
  let onQuality: (() => void) | null = null;
  ctx.bus.on('settings:changed', (e) => { if (e.key === 'quality' && ui.screen === 'settings') onQuality?.(); });
  page('settings', 'settings', (host) => {
    const S = ctx.settings;
    const row = (label: string, ctl: HTMLElement, note?: HTMLElement) => h('div.set-row', null, h('label', null, label), h('div.set-ctl', null, ctl, note ?? null));
    const seg = <V extends string>(opts: [V, string][], get: () => V, set: (v: V) => void) => {
      const el = h('div.seg', { role: 'group' });
      const paint = () => [...el.children].forEach((b, i) => b.classList.toggle('on', opts[i][0] === get()));
      for (const [v, l] of opts) el.append(h('button', { onclick: () => { set(v); paint(); } }, l));
      paint();
      return Object.assign(el, { paint });
    };
    const slider = (min: number, max: number, step: number, val: number, fmt: (v: number) => string, on: (v: number) => void) => {
      const out = h('output', null, fmt(val));
      const inp = h<HTMLInputElement>('input', { type: 'range', min, max, step });
      const fill = () => inp.style.setProperty('--k', String((Number(inp.value) - min) / (max - min)));
      inp.value = String(val); fill();
      inp.oninput = () => { const v = Number(inp.value); setText(out, fmt(v)); fill(); on(v); };
      const w = h('div.slide', null, inp, out);
      return Object.assign(w, { sync(v: number) { inp.value = String(v); setText(out, fmt(v)); fill(); } });
    };
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const bool = (get: () => boolean, set: (v: boolean) => void) => seg([['1', t('on')], ['0', t('off')]] as [string, string][], () => (get() ? '1' : '0'), (v) => set(v === '1'));

    const vs = slider(0.4, 2, 0.05, S.viewScale, pct, (v) => S.set('viewScale', v));
    const dn = slider(0.2, 1.6, 0.05, S.density, pct, (v) => S.set('density', v));
    const tier = seg<Quality>([['low', t('low')], ['medium', t('medium')], ['high', t('high')], ['ultra', t('ultra')]], () => S.quality, (v) => { prefs.quality = v; savePrefs(); S.set('quality', v); });
    // the core may change the tier behind this page while it measures the machine
    onQuality = () => { tier.paint(); vs.sync(S.viewScale); dn.sync(S.density); };
    const picture = h('section', null, h('h2', null, t('secPicture')),
      row(t('quality'), tier),
      row(t('viewScale'), vs), row(t('density'), dn),
      row(t('language'), langSwitch(ctx)));

    const SPEEDS = [0, 1 / 60, 1, 4, 12];
    const spLabel = (v: number) => (v === 0 ? t('frozen') : v < 0.1 ? t('realtime') : t('dayIn', { m: Math.round(1440 / v / 60) }));
    const nearSp = SPEEDS.reduce((b, v, i) => (Math.abs(v - (ctx.time.speed || pausedSpeed(ctx))) < Math.abs(SPEEDS[b] - (ctx.time.speed || pausedSpeed(ctx))) ? i : b), 0);
    const sky = h('section', null, h('h2', null, t('secSky')),
      row(t('timeOfDay'), slider(0, 23.95, 0.05, ctx.time.hours, clockText, (v) => ctx.time.set(v))),
      row(t('timeSpeed'), slider(0, SPEEDS.length - 1, 1, nearSp, (i) => spLabel(SPEEDS[i]), (i) => { ctx.time.speed = SPEEDS[i]; })));
    const w = weatherControl(ctx);
    if (w) sky.append(row(t('weather'), seg(w.options.map((o) => [o, t(o)] as [WeatherName, string]), w.get, w.set)));

    const V: [keyof Prefs['volumes'], string][] = [['master', 'volMaster'], ['music', 'volMusic'], ['ambience', 'volAmbience'], ['sfx', 'volEffects'], ['voice', 'volVoices']];
    const audio = ctx.use<any>('audio');
    const sound = h('section', null, h('h2', null, t('secSound')), V.map(([k, l]) => row(t(l), slider(0, 1, 0.02, audio?.getVolume?.(k) ?? prefs.volumes[k], pct, (v) => {
      prefs.volumes[k] = v; savePrefs();
      const a = ctx.use<any>('audio');
      if (a?.setVolume) a.setVolume(k, v); else ctx.bus.emit('ui:volume', { bus: k, value: v });
    }))));

    const cam = h('section', null, h('h2', null, t('secCamera')),
      row(t('sensitivity'), slider(0.2, 3, 0.05, prefs.sensitivity, (v) => v.toFixed(2), (v) => { prefs.sensitivity = v; savePrefs(); broadcast(ctx); })),
      row(t('invertY'), bool(() => prefs.invertY, (v) => { prefs.invertY = v; savePrefs(); broadcast(ctx); })),
      row(t('mapRotate'), bool(() => prefs.mapRotate, (v) => { prefs.mapRotate = v; savePrefs(); })),
      row(t('showHud'), bool(() => S.hud, (v) => S.set('hud', v))),
      row(t('frameMeter'), bool(() => prefs.frameMeter, (v) => { prefs.frameMeter = v; savePrefs(); })));
    host.classList.add('set-grid');
    host.append(h('div', null, picture, sky), h('div', null, sound, cam));
  });

  // ── controls
  page('controls', 'controls', (host) => {
    type Row = [string, string | string[], string];
    const A = (label: string, a: InputAction): Row => [label, glyphFor(a, 'keys'), glyphFor(a, 'pad')];
    const wasd = ['W', 'A', 'S', 'D'];
    const groups: [string, Row[]][] = [
      ['gFoot', [['cMove', wasd, t('leftStick')], ['cLook', t('kLook'), t('rightStick')], ['cZoom', t('kWheel'), ''], A('cSprint', 'sprint'), A('cClimb', 'jump'), A('cTalk', 'interact'), A('cCrouch', 'crouch'), ['cGreet', 'G', '▶'], ['cAuto', 'X', '']]],
      ['gWheel', [A('cEnter', 'enterExit'), ['cDrive', wasd, 'RT LT'], A('cBrake', 'brake'), A('cHorn', 'horn'), A('cLights', 'lights'), A('cRadio', 'radioNext'), ['cBack', 'B', 'LB']]],
      ['gAny', [A('cEyes', 'camera'), A('map', 'map'), ['findAddress', '/', ''], ...(ctx.has('gameplay') ? [['notebook', 'T', '▲'] as Row] : []), ['photo', 'P', ''], ['stuck', 'U', ''], A('pause', 'menu')]],
    ];
    const tr = ([l, k, p]: Row) => h('tr', null, h('th', { scope: 'row' }, t(l)), h('td', null, (Array.isArray(k) ? k : [k]).map((c) => h('kbd', null, c))), h('td', null, p ? h('kbd.pad', null, p) : null));
    host.classList.add('keys-grid');
    host.append(...groups.map(([g, rows]) => h('section', null, h('h2', null, t(g)), h('table.keys', null, h('tbody', null, rows.map(tr))))));
  });

  // ── credits
  page('credits', 'credits', (host) => {
    host.classList.add('credits');
    host.append(
      h('p.cr-for', null, t('creditFor')),
      h('h2', null, t('creditMap')), h('p', null, t('creditMapBody')),
      h('h2', null, t('creditMade')), h('p', null, t('creditMadeBody')));
  });
}

let lastSpeed = 1;
function pausedSpeed(ctx: GameContext) { if (ctx.time.speed) lastSpeed = ctx.time.speed; return lastSpeed; }
export function clockText(v: number): string { const m = Math.round(v * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }

/** weather through the atmosphere's `sky` service */
export function weatherControl(ctx: GameContext): { options: WeatherName[]; get(): WeatherName; set(v: WeatherName): void } | null {
  const sky = ctx.use<SkyApi>('sky');
  if (!sky?.setWeather) return null;
  const near = (): WeatherName => { const w = sky.weather; return w.rain > 0.2 ? 'storm' : w.cloud > 0.75 ? 'overcast' : w.haze > 1.6 ? 'hazy' : 'clear'; };
  let picked: WeatherName | null = null;
  return { options: ['clear', 'hazy', 'overcast', 'storm'], get: () => picked ?? near(), set: (v) => { picked = v; sky.setWeather(v, 4); } };
}
