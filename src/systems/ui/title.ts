// Title: the name of the city as an enamel street plate, hung over a slow live view.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { UiService } from './api';
import type { GameplayApi } from '@/systems/gameplay/api';
import { geoToWorld } from '@/shared/coords';
import { h, setText } from './dom';
import { t } from './i18n';
import { arrowNav, clockText, langSwitch, openSub } from './menu';
import { lookRow } from './look';
import { FACTS } from './facts';

/** slow dolly shots: pose a → pose b as [lat, lon, metres above ground, heading, pitch]. The subject sits right of centre, clear of the plate. */
const SHOTS = [
  { a: [46.4869, 30.7438, 52, 224, -11], b: [46.4865, 30.7437, 47, 229, -11] },   // the Opera over the roofs, into the evening sun
  { a: [46.48985, 30.7436, 84, 199, -13], b: [46.4896, 30.7431, 78, 194, -13] },  // Potemkin Stairs, funicular, the boulevard
  { a: [46.4922, 30.7464, 58, 207, -7], b: [46.4916, 30.7458, 64, 203, -8] },     // from the water, past the sea terminal
] as const;
const SHOT_S = 26;

export function registerTitle(ctx: GameContext, ui: UiService) {
  ui.registerScreen('title', {
    mount(el, args) {
      ctx.bus.emit('ui:title', {});
      const veil = h('div.t-veil');
      const line = h('i'), state = h('span'), fact = h('p.t-fact');
      const load = h('div.t-load', null, h('div.t-state', null, state), h('div.t-line', null, line), fact);
      const nav = h('nav.t-nav');
      const tag = h('p.t-tag'), langs = h('div.t-lang');
      const plate = h('div.plate.plate-title', null, h('i.bolt'), h('div', null, h('span.plate-t', null, 'ОДЕСА'), h('span.plate-s')), h('i.bolt'));
      const looks = h('div');
      const osm = h('div.t-osm', null, '© OpenStreetMap contributors');
      const build = () => {
        const it = (l: string, fn: () => void, c = '') => h(`button.t-item${c}`, { onclick: fn }, l);
        nav.replaceChildren(
          it(t('start'), start, '.main'),
          it(t('findAddress'), () => { returning = true; ui.openScreen('search', { from: 'title' }); }),
          it(t('settings'), () => openSub(ui, 'settings', 'title')),
          it(t('credits'), () => openSub(ui, 'credits', 'title')));
        looks.replaceChildren(lookRow(ctx));
        setText(tag, `${t('tagline')}, ${clockText(ctx.time.hours)}`);
        setText(plate.querySelector('.plate-s')!, ctx.settings.lang === 'en' ? 'ODESA' : ctx.settings.lang === 'ru' ? 'ОДЕССА' : 'ODESA');
        nextFact();
      };
      let returning = false, fi = Math.floor(performance.timeOrigin / 1000) % FACTS.length, raf = 0, t0 = performance.now(), peak = 1, factAt = 0, k = 0;
      const nextFact = () => { factAt = performance.now(); const f = FACTS[fi % FACTS.length]; fact.replaceChildren(f.o, ctx.settings.lang === 'en' ? h('small', null, f.en) : ''); };
      let leaving = false;
      const start = async () => {
        if (leaving) return; leaving = true;
        sessionStorage.setItem('odessa.started', '1');
        el.classList.add('leaving');
        // gameplay hangs its opening on ui:start: somebody quicker than its boot must not miss the train
        const coming = !ctx.has('gameplay') && !!(ctx as any).systems?.gameplay;
        if (coming) await Promise.race([ctx.when('gameplay'), new Promise((r) => setTimeout(r, 5000))]);
        // stay dark until the opening has taken the picture over, so the default spawn does not flash up
        const acts = ctx.use<GameplayApi>('gameplay')?.activities, first = acts?.find((a) => a.id === 'opening')?.played === 0;
        let handed = 0; const un = ctx.bus.on('gameplay:start', () => { handed ||= performance.now(); });
        ctx.bus.emit('ui:start', {});
        const t1 = performance.now(), wait = first ? 1300 : 420;
        const iv = setInterval(() => {
          const now = performance.now();
          if (!(handed && now - handed > 60) && now - t1 < wait) return;
          clearInterval(iv); un();
          if (ui.screen === 'title') ui.closeScreen();
          Promise.resolve(ctx.canvas.requestPointerLock?.()).catch(() => {});
        }, 40);
      };
      el.append(veil, h('div.t-col', null, plate, tag, nav, looks), langs, load, osm);
      langs.append(langSwitch(ctx));
      build();
      arrowNav(el, '.t-item');
      nav.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true });
      const off = ctx.bus.on('ui:lang', build);

      const canCam = !ctx.debug.freeCam; if (args?.debug) t0 -= Number(ctx.debug.params.get('shotno') ?? 0) * SHOT_S * 1000;
      const prevOwner = ctx.cameraOwner, fov0 = ctx.camera.fov;
      if (canCam) ctx.claimCamera('title');
      const from = new THREE.Vector3(), to = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), R = Math.PI / 180;
      const put = (v: THREE.Vector3, p: readonly number[]) => { const w = geoToWorld(p[0], p[1]); v.set(w.x, Math.max(0, ctx.terrain.heightAt(w.x, w.z)) + p[2], w.z); };
      // load timing, readable with performance.getEntriesByType('mark')
      const mark = (n: string) => { if (!performance.getEntriesByName(n).length) performance.mark(n); };
      mark('title:mounted'); let seen = 0;
      let lastShot = -1;
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const now = performance.now();
        if (canCam && ctx.cameraOwner !== 'title') ctx.claimCamera('title');
        if (canCam) {
          const T = (now - t0) / 1000, i = Math.floor(T / SHOT_S) % SHOTS.length, u = (T % SHOT_S) / SHOT_S;
          if (i !== lastShot) { if (lastShot >= 0) { el.classList.add('cut'); setTimeout(() => el.classList.remove('cut'), 900); } lastShot = i; }
          const s = SHOTS[i];
          put(from, s.a); put(to, s.b);
          const e = u * u * (3 - 2 * u) * 0.35 + u * 0.65;
          ctx.camera.position.lerpVectors(from, to, e);
          eul.set((s.a[4] + (s.b[4] - s.a[4]) * e) * R, -(s.a[3] + (s.b[3] - s.a[3]) * e) * R, 0); ctx.camera.quaternion.setFromEuler(eul);
          if (Math.abs(ctx.camera.fov - 42) > 0.01) { ctx.camera.fov = 42; ctx.camera.updateProjectionMatrix(); }
          ctx.focus.copy(ctx.camera.position);
        }
        const n = ctx.busy.count;
        if (ctx.terrain.ready && ++seen === 3) mark('title:view');
        if (seen > 3 && n === 0) mark('title:ready');
        peak = n === 0 ? Math.max(1, peak * 0.98) : Math.max(peak, n);
        const want = n === 0 ? 1 : 1 - n / (peak + 1);
        k += (want - k) * 0.05;
        line.style.transform = `scaleX(${k.toFixed(4)})`;
        load.classList.toggle('done', n === 0);
        setText(state, n === 0 ? t('loaded') : t('loading'));
        if (now - factAt > 11000) { fi++; fact.classList.add('swap'); factAt = now; setTimeout(() => { nextFact(); fact.classList.remove('swap'); }, 450); }
      };
      tick();
      void args;
      return () => {
        off(); cancelAnimationFrame(raf);
        if (canCam) {
          ctx.camera.fov = fov0; ctx.camera.updateProjectionMatrix();
          const p = ctx.player as any;
          if (!returning && p.returnCamera) p.returnCamera(); else if (!p.returnCamera) ctx.cameraOwner = prevOwner;
          if (returning && p.returnCamera) p.returnCamera();
        }
      };
    },
  });
}
