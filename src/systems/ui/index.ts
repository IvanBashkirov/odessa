// UI shell: provides the `ui` service, screen stack, HUD, title, menus and photo mode.
// Debug: ?ui=title|menu|settings|controls|credits|photo|map|search (&q=…)   ?ui=demo shows every overlay.
import './fonts';
import './style.css';
import type { GameContext, System } from '@/core/api';
import type { ScreenDef, UiService } from './api';
import { h } from './dom';
import { bindI18n, placeNames, t } from './i18n';
import { createFirstTime } from './firsttime';
import { createOverlays, type Overlays } from './overlay';
import { glyph, watchDevice } from './glyphs';
import { createHud, type Hud } from './hud';
import { registerMenus } from './menu';
import { registerTitle } from './title';
import { registerPhoto } from './photo';
import { loadPrefs } from './prefs';

export default function create(): System {
  let lessons: (dt: number) => void, ov: Overlays, hud: Hud, pollPad: () => void, ui: UiService & { choosing: () => boolean }, shell: HTMLElement;
  let capturedByUs = false, lastToggle = 0, wantLock = false;
  const screens = new Map<string, ScreenDef>();
  let open: { id: string; def: ScreenDef; el: HTMLElement; cleanup?: void | (() => void) } | null = null;
  let pendingOpen: { id: string; args: any } | null = null;
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '') && (document.activeElement as HTMLInputElement).type !== 'range';

  return {
    name: 'ui',
    order: 40,
    init(ctx: GameContext) {
      bindI18n(ctx);
      loadPrefs(ctx);
      const root = document.getElementById('ui-root')!;
      shell = h('div.ui-shell');
      const quiet = h('div.ui-quiet');      // HUD + overlays
      const stage = h('div.ui-stage');      // modal screens
      shell.append(quiet, stage);
      root.append(shell);
      ov = createOverlays(ctx, quiet);

      ui = {
        toast: ov.toast, banner: ov.banner, hint: ov.hint, subtitle: ov.subtitle,
        postcard: ov.postcard, objective: ov.objective, choices: ov.choices,
        choosing: () => ov.choosing,
        root, t, names: placeNames, glyph: (a) => glyph(ctx, a),
        get screen() { return open?.id ?? null; },
        registerScreen(id, def) {
          screens.set(id, def);
          if (pendingOpen?.id === id) { const p = pendingOpen; pendingOpen = null; ui.openScreen(p.id, p.args); }
        },
        openScreen(id, args) {
          const def = screens.get(id);
          if (!def) { pendingOpen = { id, args }; return; }
          const had = !!document.pointerLockElement;
          closeCurrent(true);
          if (def.modal !== false) { wantLock = wantLock || had; document.exitPointerLock?.(); }
          const el = h(`div.screen.screen-${id}`);
          stage.append(el);
          open = { id, def, el };
          document.body.dataset.uiScreen = id;
          quiet.classList.toggle('hushed', def.hideHud !== false);
          try { open.cleanup = def.mount(el, args); } catch (e) { console.error(`[ui] screen ${id}`, e); closeCurrent(); return; }
          ctx.bus.emit('ui:screen', { id });
          ctx.bus.emit('ui:open', {});
        },
        closeScreen() { closeCurrent(); },
      };
      const closeCurrent = (swap = false) => {
        if (!open) return;
        const o = open; open = null;
        try { o.cleanup?.(); } catch (e) { console.error(e); }
        o.el.classList.add('out');
        setTimeout(() => o.el.remove(), swap ? 0 : 260);
        if (swap) return;
        delete document.body.dataset.uiScreen;
        quiet.classList.remove('hushed');
        ctx.bus.emit('ui:screen', { id: null });
        ctx.bus.emit('ui:close', {});
        (document.activeElement as HTMLElement | null)?.blur?.();
        ctx.canvas.focus();
        if (wantLock) { wantLock = false; lastToggle = performance.now(); Promise.resolve(ctx.canvas.requestPointerLock?.()).catch(() => {}); }
      };

      ctx.provide<UiService>('ui', ui);
      hud = createHud(ctx, quiet, ui);
      lessons = createFirstTime(ctx, ui, quiet);
      pollPad = watchDevice(ctx, () => ov.refreshGlyphs());
      registerMenus(ctx, ui);
      registerTitle(ctx, ui);
      registerPhoto(ctx, ui);

      const toggle = (id: string) => {
        const now = performance.now();
        if (now - lastToggle < 220) return;
        lastToggle = now;
        if (open?.id === 'title' && id !== 'search') return;
        if (open?.id === id) ui.closeScreen(); else ui.openScreen(id);
      };
      (ui as any)._toggle = toggle;
      window.addEventListener('keydown', (e) => {
        if (ov.choosing || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === 'Escape') {
          if (open) {
            e.preventDefault(); e.stopImmediatePropagation();
            if (open.def.onEscape?.()) return;
            if (open.id !== 'title') { lastToggle = performance.now(); ui.closeScreen(); }
          } else toggle('menu');
          return;
        }
        if (typing()) return;
        if (e.repeat) return;
        if (e.code === 'KeyM') toggle('map');
        else if (e.code === 'KeyP') toggle('photo');
        else if (e.code === 'Slash' || e.key === '/') { e.preventDefault(); toggle('search'); }
        else if (open && open.def.modal !== false && open.id !== 'photo' && !shell.contains(e.target as Node)) e.stopPropagation();
      }, true);
      // keys used inside a screen or a text field stay there: stopped on the way out, so the field itself still gets Enter and the arrows
      shell.addEventListener('keydown', (e) => { if (typing() || (open && open.def.modal !== false && open.id !== 'photo')) e.stopPropagation(); });
      // Esc while the pointer is locked only releases the lock: treat it as "menu"
      let locked = false;
      document.addEventListener('pointerlockchange', () => {
        const l = !!document.pointerLockElement;
        if (locked && !l && !open && !ov.choosing && document.hasFocus() && performance.now() - lastToggle > 400) toggle('menu');
        locked = l;
      });

      const paint = () => { shell.hidden = ctx.debug.shot || (!ctx.settings.hud && !open); shell.lang = ctx.settings.lang; };
      ctx.bus.on('settings:changed', (e) => { paint(); if (e.key === 'lang') { hud.relabel(); ctx.bus.emit('ui:lang', { lang: ctx.settings.lang }); } });
      ctx.bus.on('ui:screen', paint);
      paint();

      const want = ctx.debug.params.get('ui');
      if (ctx.debug.shot) return;
      if (want === 'demo') demo(ui);
      else if (want) ui.openScreen(want, { q: ctx.debug.params.get('q') ?? undefined, debug: true });
      else if (!ctx.debug.freeCam && ctx.debug.params.get('play') !== '1' && !sessionStorage.getItem('odessa.started')) ui.openScreen('title');
    },
    update(dt, ctx) {
      pollPad(); ov.poll();
      const modal = (open && open.def.modal !== false) || ui.choosing() || ov.draining;
      if (modal) { ctx.input.captured = true; capturedByUs = true; }
      else if (capturedByUs) { ctx.input.captured = false; capturedByUs = false; }
      if (!ui.choosing()) {
        const tg = (ui as any)._toggle as (id: string) => void;
        for (const a of ['map', 'photo', 'menu'] as const) if (ctx.input.pressed(a)) {
          if (a === 'menu' && open) { if (open.id !== 'title' && performance.now() - lastToggle > 220) { lastToggle = performance.now(); ui.closeScreen(); } } else tg(a);
        }
      }
      if (!shell.hidden) { hud.update(dt); if (ctx.settings.hud) lessons(dt); }
    },
  };
}

function demo(ui: UiService) {
  setTimeout(() => {
    ui.banner('вул. Дерибасівська', 'Derybasivska Street, Приморський район');
    ui.hint('interact', 'сесть в трамвай');
    ui.hint('enterExit', 'завести «копейку»');
    ui.toast('Привоз відкритий до 18:00', { icon: 'shop', ms: 60000 });
    ui.objective({ title: 'Купить бычков на Привозе', detail: 'Рыбный ряд, до закрытия', progress: '2 / 3' });
    ui.subtitle('Тётя Роза', 'Молодой человек, вы сюда смотреть или вы сюда покупать?', 'Young man, did you come here to look, or did you come here to buy?', 60000);
    ui.postcard({ title: 'Потьомкінські сходи', subtitle: 'Potemkin Stairs', body: 'From the top you see only the landings; from the bottom, only the steps. 192 of them, down to the sea.', ms: 60000, stamp: '1841' });
  }, 400);
}
