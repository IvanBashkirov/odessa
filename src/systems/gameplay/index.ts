// Gameplay: reasons to wander. See docs/contracts/gameplay.md
import type { GameContext, System } from '@/core/api';
import type { UiService } from '@/systems/ui/api';
import type { GameplayApi } from './api';
import { Game } from './core/game';
import { bindText, L, tx } from './core/text';
import { flush, loadSave, save, tickSave, touch } from './core/save';
import { ITEMS } from './core/items';
import { yardPath } from './core/path';
import { lookAtWindow } from './core/window';
import { Discoveries } from './discoveries';
import { Pins } from './memory/pins';
import { registerNotebook } from './notebook';
import { ACTIVITIES } from './activities';
import { vendors } from './activities/yardlife';
import './gameplay.css';

export default (): System => {
  let clockOn = false, ct = 0; let g: Game | null = null, disc: Discoveries | null = null, pins: Pins | null = null;
  return {
    name: 'gameplay', order: 330,
    init(ctx: GameContext) {
      bindText(ctx);
      const p = ctx.debug.params, clean = ctx.debug.shot || p.has('nosave'); loadSave(!clean);
      if (ctx.debug.shot && !p.has('play')) return; // pictures of the city have no stories in them
      const start = async () => {
        const ui = await ctx.when<UiService>('ui'); await ctx.when('map'); await ctx.when('gazetteer'); await ctx.when('interact');
        const G = new Game(ctx); G.ui = ui; ui.root.append(G.layer); G.acts.push(...ACTIVITIES);
        const D = new Discoveries(G), P = new Pins(G);
        const eat = (id: string) => { const d = G.def(id); if (!d.use || !G.take(id)) return; if (d.use === 'wear') { G.give(id); return; } G.toast(tx(`${d.name.en}. That’s the taste.`, `${d.name.uk}. Той самий смак.`, `${d.name.ru}. Тот самый вкус.`)); };
        registerNotebook(G, P, eat);
        const svc: GameplayApi = {
          get money() { return save.money; }, pay: (n, w) => G.pay(n, w), earn: (n, w) => G.earn(n, w),
          count: (i) => G.count(i), give: (i, n) => G.give(i, n), take: (i, n) => G.take(i, n), defineItem: (i, d) => { ITEMS[i] = d; },
          get activities() { return G.acts.map((a) => ({ id: a.id, name: a.name, blurb: a.blurb, ...a.at(G), played: save.acts[a.id]?.n ?? 0, best: save.acts[a.id]?.best })); },
          get active() { return G.run?.id ?? null; }, start: (id, a) => G.start(id, a), stop: () => G.stop(),
          get pins() { return save.pins; }, addPin: (q) => P.add(q), removePin: (id) => P.remove(id), exportPins: () => P.export(), importPins: (j) => P.import(j),
          lookAtWindow: async (id) => { const q = save.pins.find((x) => x.id === id); if (q) await lookAtWindow(G, q); },
          discovered: (id) => !!save.found[id], discover: (id) => { const q = G.gaz?.place(id); if (!q || save.found[id]) return false; void D.find(q, true); return true; },
          openNotebook: (tab) => G.open('notebook', { tab }), respect: (w) => G.respect(w),
        };
        ctx.provide('gameplay', svc);
        vendors(G);
        for (const a of G.acts) { try { a.setup?.(G); } catch (e) { console.error(`[gameplay] ${a.id}`, e); } }
        // a cat fed by hand eats a real fish, and somebody on the tram pays for the ride
        (ctx.bus as any).on('animals:fed', (e: any) => { if (e?.by === 'player' && e.species === 'cat') for (const f of ['stavrida', 'bychok', 'glos']) if (G.take(f)) break; });
        let fare = 0; ctx.bus.on('transit:alight', () => clearTimeout(fare));
        ctx.bus.on('transit:board', (e) => {
          clearTimeout(fare); if (e.mode === 'train') return;
          fare = window.setTimeout(() => {
            const T = ctx.use<any>('transit'); if (!T?.ride || T.ride.unit?.drive) return; const who = e.mode === 'marshrutka' ? 'Водитель' : 'Кондуктор';
            if (save.money >= 15 && G.pay(15, L(tx('the fare', 'за проїзд', 'за проезд')))) { G.give('ticket'); if (!G.run) G.say(who, e.mode === 'marshrutka' ? ['Передаём за проезд! Сдачу — назад, привет — вперёд.', 'Pass the fares along! Change goes back, greetings go forward.'] : ['Держите билетик. Посчитайте цифры: вдруг счастливый.', 'Here’s your ticket. Add up the digits, it might be a lucky one.']); }
            else if (!G.run) G.say(who, ['Нету? Ну стойте скромно. В следующий раз — за двоих.', 'Nothing on you? Then stand there modestly. Next time you pay for two.']);
          }, 7000);
        });
        (globalThis as any).__gp = Object.assign(G, { yardPath: (b: any) => yardPath(G, G.pos, b) }); G.fishy(); g = G; disc = D; pins = P;
        // Enter: a tap ends the line, holding it ends the scene. Dialogue choices take the key before it gets here.
        let down = 0; const live = () => !!G.run && !G.asking && (!ui.screen || ui.screen === 'photo');
        addEventListener('keydown', (e: KeyboardEvent) => { if (e.code !== 'Enter' && e.code !== 'NumpadEnter' || e.repeat || !live() || e.defaultPrevented) return; e.preventDefault(); clearTimeout(down); down = window.setTimeout(() => { down = 0; if (live() && G.run!.id === 'opening') G.held = true; else G.tapSkip(); }, 850); });
        addEventListener('keyup', (e: KeyboardEvent) => { if ((e.code === 'Enter' || e.code === 'NumpadEnter') && down) { clearTimeout(down); down = 0; G.tapSkip(); } });
        const clock = save.flags.clock; if (typeof clock === 'number' && !p.has('t')) ctx.time.set(clock); clockOn = true;
        addEventListener('keydown', (e: KeyboardEvent) => {
          const el = e.target as HTMLElement; if (e.repeat || /INPUT|TEXTAREA|SELECT/.test(el?.tagName ?? '')) return;
          if (e.code === 'KeyT' || e.code === 'KeyJ') { if (ui.screen === 'notebook') ui.closeScreen(); else if (!ui.screen && !G.cine.on && !ctx.input.captured) G.open('notebook'); }
        }, true); // capture: the ui keeps keys from travelling on while a screen is open
        void L;
      };
      void start().catch((e) => console.error('[gameplay] start', e));
    },
    update(dt) { if (!g) return; g.update(dt); disc!.update(dt); pins!.update(dt); if (clockOn && (ct += dt) > 5 && g.ui.screen !== 'title') { ct = 0; save.flags.clock = +g.ctx.time.hours.toFixed(3); touch(); } tickSave(dt); },
    lateUpdate(dt) { g?.cine.late(dt); },
    dispose() { flush(); },
  } as System;
};
