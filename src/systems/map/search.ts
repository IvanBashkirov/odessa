// «Знайти адресу» — type any spelling of any street, current or remembered, and go home.
import type { GameContext } from '@/core/api';
import type { UiService } from '@/systems/ui/api';
import { h, icon, setText, type IconName, PATHS } from '@/systems/ui/dom';
import { prefs } from '@/systems/ui/prefs';
import { lang, t as T } from '@/systems/ui/i18n';
import type { MapInternals } from './index';
import type { Hit } from './book';
import { labels, paint, pin } from './draw';

const EXAMPLES: Record<string, string[]> = { en: ['Deribasovskaya 10', 'Bolshaya Arnautskaya 40', 'Pushkinskaya 17', 'Pryvoz'], uk: ['Дерибасівська 10', 'Велика Арнаутська 40', 'Буніна 24', 'Привоз'], ru: ['Дерибасовская 10', 'Большая Арнаутская 40', 'Советской Армии 26', 'Привоз'] };

export function registerSearch(ctx: GameContext, ui: UiService, map: MapInternals) {
  ui.registerScreen('search', {
    mount(el, args) {
      const input = h<HTMLInputElement>('input.s-in', { type: 'text', autocomplete: 'off', spellcheck: false, placeholder: T('searchPh'), 'aria-label': T('findAddress'), role: 'combobox', 'aria-expanded': 'true' });
      const list = h('div.s-list', { role: 'listbox' }), lead = h('p.s-lead', null, T('searchLead'));
      const cv = h<HTMLCanvasElement>('canvas.s-map'), plate = h('span.plate-t'), pv = h('div.s-prev', { hidden: true }, cv, h('div.plate.plate-l.s-plate', null, h('i.bolt'), plate, h('i.bolt')));
      el.append(h('div.s-sheet.paper', null, h('div.s-head', null, h('h1', null, T('findAddress')), h('button.link', { onclick: () => back() }, T('close'))), h('div.s-box', null, icon('search', 27), input), lead, list), pv);
      const back = () => { if (args?.from) ui.openScreen(args.from); else ui.closeScreen(); };
      let hits: Hit[] = [], sel = 0, ready = !!map.bookNow, missing = false;
      const locName = (i: number) => { const l = map.bookNow?.loc[i]; return l ? (lang() === 'en' ? l[2] || l[0] : lang() === 'ru' ? l[1] || l[0] : l[0]) : ''; };
      const title = (x: Hit) => x.place ? x.place.uk : x.house ? `${x.street!.uk}, ${x.house.no}` : x.street!.uk;
      const gloss = (x: Hit) => {
        const s = x.street ?? x.place!, parts: string[] = [];
        if (lang() === 'en' && s.en && s.en !== s.uk) parts.push(s.en); if (lang() === 'ru' && s.ru && s.ru !== s.uk) parts.push(s.ru);
        const old = x.via && (x.street ? x.street.aliases.includes(x.via) || x.street.old === x.via : true) ? x.via : x.street?.old;
        if (old && !parts.includes(old)) parts.push(x.street ? `${T('formerly')} ${old}` : old);
        return parts.join(', ');
      };
      const sub = (x: Hit) => [gloss(x), locName((x.street ?? x.place)!.loc)].filter(Boolean).join(', ');
      const go = (x: Hit) => map.goTo({ x: x.x, z: x.z, heading: x.h, tx: x.tx, tz: x.tz, title: title(x), sub: sub(x) });
      const choose = (i: number) => {
        const x = hits[i]; if (!x) return;
        // a street on its own first asks for the number; Enter again (or its "go" link) walks there
        if (x.kind === 'street' && x.street!.n > 0 && input.dataset.street !== x.street!.uk) { input.value = `${x.street!.uk} `; input.dataset.street = x.street!.uk; run(); input.focus(); return; }
        go(x);
      };
      const mark = (i: number, scroll = true) => { sel = Math.max(0, Math.min(hits.length - 1, i)); [...list.querySelectorAll('.s-hit')].forEach((r, j) => { r.classList.toggle('on', j === sel); r.setAttribute('aria-selected', String(j === sel)); if (j === sel && scroll) r.scrollIntoView({ block: 'nearest' }); }); preview(); };
      const preview = () => {
        const x = hits[sel]; pv.hidden = !x || innerWidth < 1050; if (pv.hidden) return;
        setText(plate, title(x)); const w = cv.clientWidth, hh = cv.clientHeight, dpr = Math.min(2, devicePixelRatio); if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = hh * dpr; }
        const g = cv.getContext('2d')!, v = { x: x.tx ?? x.x, z: x.tz ?? x.z, s: x.kind === 'street' ? 0.42 : 1.5, w, h: hh };
        if (!map.data.ready) return; paint(g, map.data, v, dpr); labels(g, map.data, v, dpr, lang()); pin(g, w / 2, hh / 2, 1.5);
      };
      const run = () => {
        const q = input.value; lead.hidden = !!q.trim(); hits = [];
        if (!q.trim()) { empty(); preview(); return; }
        if (missing) { list.replaceChildren(h('p.s-note', null, T('searchMissing'))); return; }
        if (!map.bookNow) { list.replaceChildren(h('p.s-note', null, T('searchLoading'))); return; }
        const m = map.me(); hits = map.bookNow.query(q, m, 8);
        // the street has been chosen: offer its houses straight away
        const ds = input.dataset.street; if (ds && q.trim() === ds) { const s = hits.find((x) => x.street?.uk === ds && !x.house); if (s) { const hs = map.bookNow.houses(s.street!); hits = [s, ...pickHouses(hs, 7).map((k) => ({ kind: 'house' as const, score: 0, street: s.street, house: k, x: k.x, z: k.z, h: k.h, tx: k.tx, tz: k.tz }))]; } } else if (ds && !q.startsWith(ds)) delete input.dataset.street;
        if (!hits.length) { list.replaceChildren(h('p.s-note', null, T('searchNone'))); preview(); return; }
        list.replaceChildren(...hits.map((x, i) => {
          const ic: IconName = x.place ? (x.place.cat in PATHS ? x.place.cat as IconName : 'place') : x.house ? 'house' : 'street';
          return h('button.s-hit', { role: 'option', onclick: () => choose(i), onmousemove: () => { if (sel !== i) mark(i, false); }, tabIndex: -1 }, icon(ic, 23),
            h('span.s-tx', null, h('span.s-t', null, title(x)), h('span.s-s', null, x.missing ? T('nearestNo', { q: x.missing, n: x.house!.no }) : sub(x))),
            x.kind === 'street' && x.street!.n ? h('span.s-n', null, `${x.street!.n} ${T('houses')}`) : null);
        }));
        mark(0);
      };
      const empty = () => {
        const chip = (l: string) => h('button.s-chip', { onclick: () => { input.value = l; run(); input.focus(); } }, l);
        list.replaceChildren(...(prefs.recent.length ? [h('h2', null, T('recent')), ...prefs.recent.map((r) => h('button.s-hit', { onclick: () => map.goTo({ x: r.x, z: r.z, heading: r.h, title: r.title, sub: r.sub, tx: r.tx, tz: r.tz }) }, icon('house', 23), h('span.s-tx', null, h('span.s-t', null, r.title), h('span.s-s', null, r.sub))))] : []), h('h2', null, T('searchTry')), h('div.s-chips', null, EXAMPLES[lang()].map(chip)));
      };
      input.oninput = run;
      input.onkeydown = (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); mark(sel + 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); mark(sel - 1); } else if (e.key === 'Enter') { e.preventDefault(); choose(sel); } };
      input.value = args?.q ?? ''; run(); setTimeout(() => input.focus(), 30);
      if (!ready) void ctx.busy.track(map.book(), 'address book').then((b) => { ready = true; missing = !b; if (el.isConnected) { run(); if (args?.debug && ctx.debug.params.get('go') === '1' && hits[0]) go(hits[0]); } });
      let ver = map.data.version; const iv = setInterval(() => { if (map.data.version !== ver) { ver = map.data.version; preview(); } }, 250);
      const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && args?.from) { e.preventDefault(); e.stopImmediatePropagation(); back(); } };
      window.addEventListener('keydown', esc, true);
      return () => { clearInterval(iv); window.removeEventListener('keydown', esc, true); };
    },
  });
}
/** an even spread of a street's numbers */
function pickHouses<X>(a: X[], n: number): X[] { if (a.length <= n) return a; const o: X[] = []; for (let i = 0; i < n; i++) o.push(a[Math.round(i * (a.length - 1) / (n - 1))]); return o; }
