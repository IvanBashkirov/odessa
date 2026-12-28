// Transient overlays: toast, enamel banner, key hints, subtitles, postcard, objective, dialogue choices.
import type { GameContext, InputAction } from '@/core/api';
import { h, icon, PATHS, type IconName } from './dom';
import { glyphEl } from './glyphs';

export interface Overlays {
  toast(text: string, opts?: { icon?: string; ms?: number }): void;
  banner(title: string, subtitle?: string): void;
  hint(action: InputAction, text: string): () => void;
  subtitle(speaker: string, text: string, gloss?: string, ms?: number): void;
  postcard(o: { title: string; subtitle?: string; body?: string; ms?: number; stamp?: string }): void;
  objective(o: { title: string; detail?: string; progress?: string } | null): void;
  choices(speaker: string, line: string, gloss: string | undefined, options: { text: string; gloss?: string }[]): Promise<number>;
  refreshGlyphs(): void;
  /** the pad button that closed the list is still down: keep input captured so it does not also crouch or jump */
  readonly draining: boolean;
  /** once per frame: gamepad in the choice list */
  poll(): void;
  readonly choosing: boolean;
}

export function createOverlays(ctx: GameContext, layer: HTMLElement): Overlays {
  const toasts = h('div.o-toasts', { role: 'status' });
  const banners = h('div.o-banner-slot');
  const low = h('div.o-low');
  const subs = h('div.o-subs');
  const hints = h('div.o-hints');
  const cards = h('div.o-cards');
  const obj = h('div.o-objective');
  low.append(subs, hints);
  layer.append(toasts, banners, low, cards, obj);
  // a card about the place just left makes no sense at the new one
  ctx.bus.on('player:teleport', () => { clearTimeout(cardWait); cards.replaceChildren(); });

  const leave = (el: HTMLElement, ms = 450) => { el.classList.add('out'); setTimeout(() => el.remove(), ms); };
  let bannerQueue: { title: string; sub?: string }[] = [];
  let bannerLive = false;
  let dismiss: (() => void) | null = null, padKey: ((i: number) => void) | null = null, padWas: boolean[] | null = null, draining = false;
  // one thing at a time: a banner waits for a card (ours or gameplay's) to go, a card waits for the banner
  const cardUp = () => !!document.querySelector('.postcard:not(.out), .gp-card:not(.out)');
  let cardWait = 0;
  const pumpBanner = () => {
    if (!bannerQueue.length) { bannerLive = false; return; }
    bannerLive = true;
    if (cardUp()) { setTimeout(pumpBanner, 400); return; }
    const b = bannerQueue.shift()!;
    const el = h('div.banner', null,
      h('div.plate.plate-xl', null, h('i.bolt'), h('span.plate-t', null, b.title), h('i.bolt')),
      b.sub ? h('div.banner-sub', null, b.sub) : null);
    banners.append(el);
    ctx.bus.emit('ui:banner', {});
    setTimeout(() => { leave(el, 700); setTimeout(pumpBanner, 500); }, bannerQueue.length ? 2200 : 4600);
  };

  let hintSeq = 0;
  const live = new Map<number, { a: InputAction; text: string; el: HTMLElement; n: number }>();
  let choosing = false;

  const api: Overlays = {
    get choosing() { return choosing; }, get draining() { return draining; },
    toast(text, opts = {}) {
      const ic = opts.icon && opts.icon in PATHS ? icon(opts.icon as IconName, 18) : null;
      const el = h('div.toast', null, ic, h('span', null, text));
      toasts.append(el);
      while (toasts.children.length > 4) toasts.firstElementChild!.remove();
      setTimeout(() => leave(el), opts.ms ?? 3600);
    },
    banner(title, sub) {
      bannerQueue = bannerQueue.filter((b) => b.title !== title).slice(-1);
      bannerQueue.push({ title, sub });
      if (!bannerLive) pumpBanner();
    },
    hint(action, text) {
      // the same hint requested twice shares one row
      for (const [id, r] of live) if (r.a === action && r.text === text) { r.n++; return release(id); }
      const id = ++hintSeq;
      const el = h('div.hint', null, glyphEl(ctx, action), h('span', null, text));
      hints.append(el);
      live.set(id, { a: action, text, el, n: 1 });
      return release(id);
    },
    subtitle(speaker, text, gloss, ms) {
      const el = h('div.sub', null,
        speaker ? h('div.sub-who', null, speaker) : null,
        h('div.sub-line', null, text),
        gloss && ctx.settings.lang === 'en' ? h('div.sub-gloss', null, gloss) : null);
      subs.append(el);
      while (subs.children.length > 2) subs.firstElementChild!.remove();
      setTimeout(() => leave(el, 300), ms ?? Math.max(2600, 1200 + text.length * 75));
    },
    postcard(o) {
      clearTimeout(cardWait);
      if (banners.childElementCount) { cardWait = window.setTimeout(() => api.postcard(o), 400); return; }
      cards.replaceChildren();
      const el = h('div.postcard', null,
        h('div.pc-in', null,
          h('div.pc-head', null,
            h('div', null, h('div.pc-title', null, o.title), o.subtitle ? h('div.pc-sub', null, o.subtitle) : null),
            h('div.pc-stamp', null, h('span', null, 'ОДЕСА'), h('b', null, o.stamp ?? '1794'))),
          o.body ? h('p.pc-body', null, o.body) : null));
      cards.append(el);
      ctx.bus.emit('ui:discovery', {});
      ctx.bus.emit('ui:postcard', { title: o.title });
      setTimeout(() => leave(el, 600), o.ms ?? Math.max(7000, 3000 + (o.body?.length ?? 0) * 55));
    },
    objective(o) {
      obj.replaceChildren();
      if (!o) return;
      obj.append(h('div.objective', null,
        h('div.ob-title', null, o.title, o.progress ? h('span.ob-prog', null, o.progress) : null),
        o.detail ? h('div.ob-detail', null, o.detail) : null));
    },
    choices(speaker, line, gloss, options) {
      dismiss?.();
      return new Promise((resolve) => {
        choosing = true;
        document.exitPointerLock?.();
        let sel = 0;
        const rows = options.map((o, i) => h('button.choice', { onclick: () => done(i), onmouseenter: () => mark(i) },
          h('span.ch-n', null, i + 1), h('span.ch-t', null, o.text, o.gloss && ctx.settings.lang === 'en' ? h('small', null, o.gloss) : null)));
        const el = h('div.choices', { role: 'dialog' },
          h('div.sub-who', null, speaker), h('div.sub-line', null, line),
          gloss && ctx.settings.lang === 'en' ? h('div.sub-gloss', null, gloss) : null,
          h('div.ch-list', null, rows));
        const mark = (i: number) => { sel = (i + rows.length) % rows.length; rows.forEach((r, j) => r.classList.toggle('on', j === sel)); };
        const key = (e: KeyboardEvent) => {
          e.stopImmediatePropagation();
          if (e.repeat && !/^Arrow/.test(e.key)) return; // the E that started the conversation may still be held
          const n = Number(e.key);
          if (n >= 1 && n <= rows.length) done(n - 1);
          else if (e.key === 'ArrowDown' || e.code === 'KeyS') mark(sel + 1);
          else if (e.key === 'ArrowUp' || e.code === 'KeyW') mark(sel - 1);
          else if (e.key === 'Enter' || e.code === 'KeyE' || e.key === ' ') { e.preventDefault(); done(sel); }
          else if (e.key === 'Escape') done(-1);
        };
        const done = (i: number) => { window.removeEventListener('keydown', key, true); choosing = false; dismiss = padKey = null; leave(el, 250); resolve(i); };
        dismiss = () => done(-1);
        padWas = null; padKey = (i) => { if (i < 2) mark(sel + (i ? 1 : -1)); else { draining = true; done(i === 2 ? sel : -1); } };
        window.addEventListener('keydown', key, true);
        layer.append(el);
        mark(0);
      });
    },
    poll() {
      if (!padKey && !draining) return;
      const p = [...(navigator.getGamepads?.() ?? [])].find((q) => q?.connected && q.mapping === 'standard'); if (!p) { draining = false; return; }
      const b = (i: number) => !!p.buttons[i]?.pressed, y = p.axes[1] ?? 0;
      const now = [b(12) || y < -0.6, b(13) || y > 0.6, b(0) || b(2), b(1)]; // up, down, A or X, B
      if (!padKey) { draining = now.some(Boolean); return; }
      if (padWas) now.forEach((v, i) => { if (v && !padWas![i]) padKey?.(i); });
      padWas = now; // the first look only records what is already held: X may have opened the conversation
    },
    refreshGlyphs() { for (const r of live.values()) r.el.firstElementChild!.replaceWith(glyphEl(ctx, r.a)); },
  };
  function release(id: number) {
    let done = false;
    return () => {
      if (done) return; done = true;
      const r = live.get(id);
      if (r && --r.n <= 0) { live.delete(id); leave(r.el, 200); }
    };
  }
  return api;
}
