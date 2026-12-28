// «Записна книжка»: postcards, my places, things to do, pockets. One screen, four tabs, key T.
import type { Place } from '@/systems/gazetteer/api';
import type { Hit } from '@/systems/map/book';
import { h } from '@/systems/ui/dom';
import { openSub } from '@/systems/ui/menu';
import type { Pin, PinKind } from './api';
import type { Game } from './core/game';
import { nearby } from './nearby';
import { picker, WHO } from './core/me';
import { getPic, putPic, resetSave, save, touch } from './core/save';
import { L, plural, toMe, tx, uah } from './core/text';
import { lookAtWindow } from './core/window';
import { cardBody, inAlbum, sombre } from './discoveries';
import { PIN_KINDS, type Pins } from './memory/pins';

const T = (en: string, uk: string, ru: string) => L(tx(en, uk, ru));
type Tab = 'now' | 'cards' | 'places' | 'todo' | 'pockets';
let last: Tab = 'now', openD: string | null = null;

export function registerNotebook(g: Game, pins: Pins, eat: (id: string) => void) {
  const { ctx, ui } = g;
  ui.registerScreen('notebook', {
    mount(el, args) {
      let tab: Tab = args?.tab ?? last; let alive = true; const clean: (() => void)[] = [];
      const tabs = h('nav.nb-tabs'), page = h('div.nb-page'); el.classList.add('nb');
      el.append(h('div.nb-book', null, tabs, page), h('button.nb-x', { onclick: () => ui.closeScreen(), 'aria-label': T('Close', 'Закрити', 'Закрыть') }, '×'));
      const pic = (id: string, cls = '') => { const i = h<HTMLImageElement>(`img${cls}`, { alt: '' }); i.hidden = true; void getPic(id).then((u) => { if (u && alive) { i.src = u; i.hidden = false; i.parentElement?.classList.add('has'); } }); return i; };
      const show = (t: Tab) => {
        tab = last = t; for (const c of clean.splice(0)) c();
        const names: [Tab, string][] = [['now', T('Nearby', 'Поруч', 'Рядом')], ['cards', T('Postcards', 'Листівки', 'Открытки')], ['places', T('My Odesa', 'Моя Одеса', 'Моя Одесса')], ['todo', T('Things to do', 'Справи', 'Дела')], ['pockets', T('Pockets', 'Кишені', 'Карманы')]];
        tabs.replaceChildren(...names.map(([k, n]) => h(`button.nb-tab${k === t ? '.on' : ''}`, { onclick: () => show(k) }, n)));
        page.className = `nb-page nb-${t}`; page.replaceChildren(); page.scrollTop = 0;
        ({ now, cards, places, todo, pockets })[t]();
      };

      // ── the first page: what is around, right now
      const now = () => {
        const s = g.map?.streetAt?.(g.pos.x, g.pos.z, 80), nm = s ? ui.names(s) : null; page.append(h('header', null, h('h1', null, T('Nearby', 'Поруч', 'Рядом')), h('p.nb-lead', null, nm ? T(`You are on ${s?.en || nm.title}.`, `Ви на: ${nm.title}.`, `Вы на: ${nm.title}.`) : T('You are somewhere in Odesa. That is already good.', 'Ви десь в Одесі. Це вже добре.', 'Вы где-то в Одессе. Это уже хорошо.'))));
        const o = g.goalNow, run = g.run && g.acts.find((a) => a.id === g.run!.id);
        if (run) page.append(h('div.nb-nowrun', null, h('div', null, h('h3', null, o?.title ?? L(run.name)), h('p', null, o?.detail ?? L(run.blurb))), h('button.link', { onclick: () => { g.stop(); show('now'); } }, T('Leave it', 'Облишити', 'Бросить'))));
        const box = h('div.nb-near'); page.append(box); let sig = '';
        const draw = () => {
          const L3 = nearby(g); const S = L3.map((n) => n.id).join(); if (S !== sig) {
            sig = S; box.replaceChildren(...L3.map((n) => h('div.nb-row', { 'data-id': n.id }, h('div.nb-tick'), h('div', null, h('h3', null, n.title), h('p', null, n.text)), h('div.nb-acts', { style: 'margin:0' }, n.start && !g.run ? h('button.primary', { onclick: () => { ui.closeScreen(); g.start(n.start!); } }, T('Begin', 'Почати', 'Начать')) : null, n.d > 25 ? h('button.link', { onclick: () => { g.map?.setWaypoint({ x: n.x, z: n.z, name: n.title }); ui.closeScreen(); } }, T('Show the way', 'Показати дорогу', 'Показать дорогу')) : null))));
          }
          L3.forEach((n, i) => { const t = box.children[i]?.firstElementChild; if (t) t.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true" style="transform:rotate(${Math.round(n.h - g.player.lookHeading)}deg)"><path d="M20 3l11 30-11-7-11 7z"/></svg><b>${far(n.d)}</b>${side(n.h)}`; });
        };
        draw(); const iv = setInterval(draw, 700); clean.push(() => clearInterval(iv));
        page.append(h('h2', null, L(WHO)), picker(g));
        let sure = false; const again: HTMLElement = h('button.link', { onclick: () => { if (!sure) { sure = true; again.textContent = T('Everything found and earned will be gone. Yes, start over', 'Усе знайдене й зароблене зникне. Так, спочатку', 'Всё найденное и заработанное исчезнет. Да, сначала'); return; } ui.closeScreen(); g.stop(); void resetSave().then(() => { g.fishy(); g.start('opening', { stay: true }); }); } }, T('Start over from the train', 'Почати спочатку, з потяга', 'Начать сначала, с поезда')); page.append(h('footer.nb-acts', null, h('button.link', { onclick: () => openSub(ui, 'controls', 'notebook') }, T('How to get around', 'Як тут ходять', 'Как тут ходят')), again));
      };
      const far = (d: number) => (d < 950 ? `${Math.max(5, Math.round(d / 5) * 5)} ${T('m', 'м', 'м')}` : `${(d / 1000).toFixed(1)} ${T('km', 'км', 'км')}`), side = (a: number) => T('N NE E SE S SW W NW', 'пн пн-сх сх пд-сх пд пд-зх зх пн-зх', 'С С-В В Ю-В Ю Ю-З З С-З').split(' ')[Math.round((((a % 360) + 360) % 360) / 45) % 8];

      // ── postcards
      const cards = () => {
        const gaz = g.gaz; if (!gaz) { page.append(h('p', null, '…')); return; }
        const by = new Map<string, { name: string; list: Place[]; got: number; d: number }>(), q = g.pos; let got = 0, all = 0;
        for (const p of gaz.places) {
          if (!inAlbum(p)) continue; const d = gaz.districtAt(p.x, p.z), k = (p.district ?? d?.id ?? '~').split('~')[0], D = gaz.district(p.district ?? '') ?? d;
          const n = !D ? T('Beyond the city', 'За містом', 'За городом') : L({ en: D.nameEn, uk: D.name, ru: D.nameRu }); let e = by.get(k); if (!e) by.set(k, (e = { name: n, list: [], got: 0, d: Infinity }));
          e.list.push(p); e.d = Math.min(e.d, Math.hypot(p.x - q.x, p.z - q.z)); all++; if (save.found[p.id]) { got++; e.got++; }
        }
        const main = gaz.places.filter((p) => !p.auto && inAlbum(p)), mg = main.filter((p) => save.found[p.id]).length;
        page.append(h('header', null, h('h1', null, T('Postcards', 'Листівки', 'Открытки')), h('p.nb-lead', null, got ? `${plural(got, ['postcard', 'postcards'], ['листівка', 'листівки', 'листівок'], ['открытка', 'открытки', 'открыток'])} · ${T(`${mg} of the ${main.length} that matter`, `${mg} із ${main.length} головних`, `${mg} из ${main.length} главных`)} · ${T('walked', 'пройдено', 'пройдено')} ${(save.walked / 1000).toFixed(1)} ${T('km', 'км', 'км')}, ${plural(Object.values(save.streets).filter((m) => m > 40).length, ['street', 'streets'], ['вулиця', 'вулиці', 'вулиць'], ['улица', 'улицы', 'улиц'])}` : T('Walk up to something worth remembering and look at it. The view you had becomes the card.', 'Підійдіть до чогось, що варто пам’ятати, і подивіться. Те, що ви побачили, стане листівкою.', 'Подойдите к тому, что стоит помнить, и посмотрите. То, что вы увидели, станет открыткой.'))));
        const L1 = [...by.entries()].sort((a, b) => a[1].d - b[1].d); openD ??= L1[0]?.[0] ?? null;
        const side = h('div.nb-side'), grid = h('div.nb-grid'); page.append(h('div.nb-split', null, side, grid));
        const draw = () => {
          side.replaceChildren(...L1.map(([k, e]) => h(`button.nb-d${k === openD ? '.on' : ''}`, { onclick: () => { openD = k; draw(); grid.scrollTop = 0; } }, h('span', null, e.name), h('i', null, `${e.got}/${e.list.length}`))));
          const e = by.get(openD!) ?? L1[0]?.[1]; if (!e) return; const A = e.list.filter((p) => save.found[p.id] || !p.auto).sort((a, b) => (save.found[b.id] ? 1 : 0) - (save.found[a.id] ? 1 : 0) || a.rank - b.rank), rest = e.list.length - A.length;
          grid.replaceChildren(...A.map((p) => {
            const f = !!save.found[p.id], n = ui.names({ uk: p.uk, ru: p.ru, en: p.en });
            return h(`button.nb-card${f ? '' : '.no'}`, { onclick: () => (f ? big(p) : hint(p)) }, h('div.nb-ph', null, f ? pic(`place:${p.id}`) : null, h('span.nb-sil', { innerHTML: SIL[silOf(p)] })), h('b', null, f ? n.title : '…'), h('small', null, f ? p.nick || n.sub : '')); }),
          rest ? h('p.nb-more', null, T(`and ${rest} small things nobody puts on a postcard`, `і ще ${rest} дрібниць, яких на листівках не друкують`, `и ещё ${rest} мелочей, которых на открытках не печатают`)) : '');
        }; draw();
      };
      const hint = (p: Place) => { const q = g.pos, d = Math.round(Math.hypot(p.x - q.x, p.z - q.z) / 50) * 50; g.toast(tx(`Something is ${d < 1000 ? `${d} m` : `${(d / 1000).toFixed(1)} km`} from here. Marked on the map.`, `Щось є за ${d < 1000 ? `${d} м` : `${(d / 1000).toFixed(1)} км`} звідси. Позначено на мапі.`, `Что-то есть в ${d < 1000 ? `${d} м` : `${(d / 1000).toFixed(1)} км`} отсюда. Отмечено на карте.`), 'pin'); g.map?.setWaypoint({ x: p.x, z: p.z, name: '…' }); };
      const big = (p: Place) => {
        const n = ui.names({ uk: p.uk, ru: p.ru, en: p.en }), b = cardBody(p), when = new Date(save.found[p.id] * 60000);
        const o = h('div.nb-over', { onclick: (e: Event) => { if (e.target === o) o.remove(); } }, h(`div.nb-big${sombre(p) ? '.quiet' : ''}`, null, h('div.nb-bigpic', null, pic(`place:${p.id}`), h('span.nb-sil', { innerHTML: SIL[silOf(p)] })), h('div.nb-bigtx', null, h('h2', null, n.title), h('p.gp-nick', null, [n.sub, p.nick && `«${p.nick}»`].filter(Boolean).join(' · ')), h('p', null, b), h('p.nb-when', null, when.toLocaleDateString(({ en: 'en-GB', uk: 'uk-UA', ru: 'ru-RU' })[ctx.settings.lang])),
          h('div.nb-acts', null, h('button.link', { onclick: () => { g.map?.goTo({ x: p.x + 12, z: p.z + 12, title: n.title, sub: n.sub }); } }, T('Go there', 'Туди', 'Туда')), h('button.link', { onclick: () => { g.map?.setWaypoint({ x: p.x, z: p.z, name: n.title }); ui.closeScreen(); } }, T('Walk there', 'Піти пішки', 'Пойти пешком')), h('button.link', { onclick: () => o.remove() }, T('Back', 'Назад', 'Назад'))))));
        page.append(o);
      };

      // ── my places
      const places = () => {
        const q = g.pos, here = g.map?.streetAt(q.x, q.z, 60);
        page.append(h('header', null, h('h1', null, T('My Odesa', 'Моя Одеса', 'Моя Одесса')), h('p.nb-lead', null, T('The places that are on nobody’s map but yours.', 'Місця, яких немає на жодній мапі, крім вашої.', 'Места, которых нет ни на чьей карте, кроме вашей.'))));
        const find = h<HTMLInputElement>('input.nb-in', { type: 'text', spellcheck: false, autocomplete: 'off', placeholder: T('Any address: Miasoidivska 11, Советской Армии 26…', 'Будь-яка адреса: М’ясоїдівська 11, Советской Армии 26…', 'Любой адрес: Мясоедовская 11, Советской Армии 26…') }), list = h('div.nb-hits');
        const M = g.map as any, name = (x: Hit) => (x.place ? x.place.uk : x.house ? `${x.street!.uk}, ${x.house.no}` : x.street!.uk);
        let book: any = M?.bookNow ?? null; if (!book && M?.book) void M.book().then((b: any) => { book = b; run(); });
        const run = () => { const v = find.value.trim(); list.replaceChildren(...(!v ? [] : !book ? [h('p.nb-note', null, T('Opening the address book…', 'Відкриваю адресну книгу…', 'Открываю адресную книгу…'))] : (book.query(v, q, 5) as Hit[]).map((x) => h('button.nb-hit', { onclick: () => form({ x: x.x, z: x.z, h: x.h, street: name(x), name: '' }) }, h('b', null, name(x)), h('span', null, [x.via, x.missing ? T(`no. ${x.missing} is not on the map, this is the nearest`, `№ ${x.missing} на мапі немає, це найближчий`, `№ ${x.missing} на карте нет, это ближайший`) : ''].filter(Boolean).join(' · ')))))); };
        find.oninput = run; find.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') (list.querySelector('.nb-hit') as HTMLElement)?.click(); if (e.key === 'Escape') { find.value = ''; run(); find.blur(); } };
        const slot = h('div'), grid = h('div.nb-pins');
        const form = (p: { x: number; z: number; h: number; street?: string; name: string }, edit?: Pin) => {
          let kind: PinKind = edit?.kind ?? 'home'; const nm = h<HTMLInputElement>('input.nb-in', { type: 'text', maxLength: 80, value: edit?.name ?? p.name, placeholder: L(PIN_KINDS[kind].name) }), nt = h<HTMLTextAreaElement>('textarea.nb-in', { rows: 3, maxLength: 600, value: edit?.note ?? '', placeholder: T('What happened here? Third floor, the window with the geranium…', 'Що тут було? Третій поверх, вікно з геранню…', 'Что тут было? Третий этаж, окно с геранью…') });
          for (const i of [nm, nt]) i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') slot.replaceChildren(); if (e.key === 'Enter' && i === nm) keep(); };
          const ks = h('div.nb-kinds'); const dk = () => { ks.replaceChildren(...(Object.keys(PIN_KINDS) as PinKind[]).map((k) => h(`button.nb-kind${k === kind ? '.on' : ''}`, { style: `--c:${PIN_KINDS[k].color}`, onclick: () => { kind = k; nm.placeholder = L(PIN_KINDS[k].name); dk(); } }, h('i', null, PIN_KINDS[k].glyph), L(PIN_KINDS[k].name)))); }; dk();
          const near = Math.hypot(p.x - q.x, p.z - q.z) < 40;
          const keep = () => {
            if (edit) { edit.kind = kind; edit.name = nm.value.trim() || L(PIN_KINDS[kind].name); edit.note = nt.value; pins.update$(edit); } else {
              const o = pins.add({ ...p, kind, name: nm.value.trim() || L(PIN_KINDS[kind].name), note: nt.value }); if (near) g.pic(o.id); g.sound('shutter', null, 0.5);
            } show('places');
          };
          slot.replaceChildren(h('div.nb-form', null, h('p.nb-where', null, p.street ?? T('Here', 'Тут', 'Тут')), ks, nm, nt, h('div.nb-acts', null, h('button.primary', { onclick: keep }, T('Keep it', 'Зберегти', 'Сохранить')), h('button.link', { onclick: () => slot.replaceChildren() }, T('Never mind', 'Не треба', 'Не надо'))))); find.value = ''; run(); nm.focus();
        };
        page.append(h('div.nb-add', null, find, h('button.primary', { onclick: () => form({ x: q.x, z: q.z, h: g.player.lookHeading, street: here?.uk, name: '' }) }, T('Pin where I stand', 'Позначити, де стою', 'Отметить, где стою'))), list, slot, grid);
        for (const p of save.pins) {
          const act = (t: string, f: () => void) => h('button.link', { onclick: f }, t);
          grid.append(h('article.nb-pin', { style: `--c:${PIN_KINDS[p.kind].color}` }, h('div.nb-ph', null, pic(`pin:${p.id}`), h('span.nb-gl', null, PIN_KINDS[p.kind].glyph)), h('div', null, h('h3', null, p.name), h('small', null, [p.street, L(PIN_KINDS[p.kind].name)].filter((s) => s && s !== p.name).join(' · ')), p.note ? h('p.nb-hand', null, p.note) : null,
            h('div.nb-acts', null, act(T('Go there', 'Туди', 'Туда'), () => g.map?.goTo({ x: p.x, z: p.z, heading: p.h, title: p.name, sub: p.street })), act(T('Walk from here', 'Пішки звідси', 'Пешком отсюда'), () => { g.map?.setWaypoint({ x: p.x, z: p.z, name: p.name }); ui.closeScreen(); }), act(T('My window', 'Моє вікно', 'Моё окно'), () => { ui.closeScreen(); setTimeout(() => void lookAtWindow(g, p), 60); }), act(T('Edit', 'Змінити', 'Изменить'), () => { form({ x: p.x, z: p.z, h: p.h, street: p.street, name: p.name }, p); page.scrollTop = 0; }), act(T('Remove', 'Прибрати', 'Убрать'), () => { pins.remove(p.id); show('places'); })))));
        }
        if (!save.pins.length) grid.append(h('p.nb-empty', null, T('Start with home. Type the address the way you remember it, the old street name will do.', 'Почніть із дому. Пишіть адресу так, як пам’ятаєте: стара назва вулиці теж згодиться.', 'Начните с дома. Пишите адрес так, как помните: старое название улицы тоже подойдёт.')));
        if (save.pins.length > 1) {
          const sel = (i: number) => h<HTMLSelectElement>('select.nb-in', null, ...save.pins.map((p, j) => h('option', { value: p.id, selected: j === i }, p.name))), a = sel(save.pins.findIndex((p) => p.kind === 'school')), b = sel(Math.max(0, save.pins.findIndex((p) => p.kind === 'home'))); if (a.selectedIndex === b.selectedIndex || a.selectedIndex < 0) a.selectedIndex = b.selectedIndex ? 0 : 1;
          page.append(h('div.nb-walk', null, h('h2', null, T('Walk home', 'Дорога додому', 'Дорога домой')), h('p', null, T('from', 'від', 'от'), a, T('to', 'до', 'до'), b, h('button.primary', { onclick: () => { const A = save.pins.find((p) => p.id === a.value)!, B = save.pins.find((p) => p.id === b.value)!; ui.closeScreen(); g.start('walkhome', { a: A, b: B }); } }, T('Let’s go', 'Ходімо', 'Пойдём')))));
        }
        const file = h<HTMLInputElement>('input', { type: 'file', accept: '.json,application/json' }); file.hidden = true;
        const added = (s: string) => { try { const n = pins.import(s); g.toast(plural(n, ['place added', 'places added'], ['місце додано', 'місця додано', 'місць додано'], ['место добавлено', 'места добавлено', 'мест добавлено']), 'pin'); show('places'); } catch { g.toast(tx('This file is not a “My Odesa” file.', 'Це не файл «Моя Одеса».', 'Это не файл «Моя Одесса».')); } };
        file.onchange = () => { void file.files?.[0]?.text().then(added); };
        page.append(h('footer.nb-acts', null, save.pins.length ? h('button.link', { onclick: () => { const u = URL.createObjectURL(new Blob([pins.export()], { type: 'application/json' })), a = h<HTMLAnchorElement>('a', { href: u, download: 'my-odesa.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); } }, T('Save my places to a file', 'Зберегти мої місця у файл', 'Сохранить мои места в файл')) : null, h('button.link', { onclick: () => file.click() }, T('Add places from a file', 'Додати місця з файлу', 'Добавить места из файла')), file));
      };

      // ── things to do
      const todo = () => {
        page.append(h('header', null, h('h1', null, T('Things to do', 'Справи', 'Дела')), h('p.nb-lead', null, T('None of it is urgent. It is August.', 'Нічого термінового. Серпень.', 'Ничего срочного. Август.'))));
        const q = g.pos, grid = h("div.nb-jobs"); page.append(grid);
        for (const a of g.acts) {
          if (a.open && !a.open(g)) continue; const s = save.acts[a.id], on = g.run?.id === a.id, at = a.at(g), d = Math.hypot(at.x - q.x, at.z - q.z);
          grid.append(h(`article.nb-job${on ? '.on' : ''}`, null, h('h3', null, L(a.name)), h('p', null, L(a.blurb)), h('small', null, [d < 60 ? T('right here', 'просто тут', 'прямо тут') : d < 950 ? `${Math.round(d / 10) * 10} ${T('m', 'м', 'м')}` : `${(d / 1000).toFixed(1)} ${T('km', 'км', 'км')}`, s?.n ? `${T('done', 'зроблено', 'сделано')}: ${s.n}` : '', s?.best !== undefined && a.best ? a.best(s.best) : ''].filter(Boolean).join(' · ')),
            h('div.nb-acts', null, on ? h('button.link', { onclick: () => { g.stop(); show('todo'); } }, T('Leave it', 'Облишити', 'Бросить')) : h('button.primary', { onclick: () => { ui.closeScreen(); g.start(a.id); } }, T('Begin', 'Почати', 'Начать')), !on && d > 150 ? h('button.link', { onclick: () => { g.map?.goTo({ x: at.x, z: at.z, title: L(a.name) }); if (!g.run) { const off = ctx.bus.on('player:arrived', () => { off(); g.start(a.id); }); } } }, T('Go straight there', 'Одразу туди', 'Сразу туда')) : null)));
        }
      };

      // ── pockets
      const pockets = () => {
        page.append(h('header', null, h('h1', null, T('Pockets', 'Кишені', 'Карманы')), h('p.nb-money', null, uah(save.money))));
        const g2 = h('div.nb-items'); page.append(g2);
        for (const i of Object.keys(save.items)) { const d = g.def(i); g2.append(h('div.nb-item', null, h('span', null, d.glyph), h('div', null, h('b', null, `${L(d.name)}${save.items[i] > 1 ? ` × ${save.items[i]}` : ''}`), d.note ? h('small', null, L(d.note)) : null), d.use ? h('button.link', { onclick: () => { eat(i); show('pockets'); } }, d.use === 'wear' ? T('Wear', 'Одягти', 'Надеть') : d.use === 'drink' ? T('Drink', 'Випити', 'Выпить') : T('Eat', 'З’їсти', 'Съесть')) : null)); }
        if (!Object.keys(save.items).length) g2.append(h('p.nb-empty', null, T('Keys, a tram ticket from 1998 and some sand.', 'Ключі, трамвайний квиток 1998 року й трохи піску.', 'Ключи, трамвайный билет 1998 года и немного песка.')));
        const R: [string, string][] = [['pryvoz', T('Respect at Pryvoz', 'Повага на Привозі', 'Уважение на Привозе')], ['yard', T('Respect in the yard', 'Повага у дворі', 'Уважение во дворе')], ['sea', T('Standing among fishermen', 'Авторитет серед рибалок', 'Авторитет у рыбаков')]];
        const rs = R.filter(([k]) => save.respect[k]); if (rs.length) page.append(h('div.nb-resp', null, ...rs.map(([k, n]) => h('p', null, n, h('b', null, '●'.repeat(Math.max(1, Math.min(10, save.respect[k]))))))));
        const nick = save.flags.nick; if (nick) page.append(h('p.nb-hand', null, `${T('The lads call you', 'Пацани кличуть вас', 'Пацаны зовут вас')} «${toMe(nick)}»`));
        const c = h(`button.check`, { 'aria-pressed': String(save.opts.cinema), onclick: () => { save.opts.cinema = !save.opts.cinema; touch(); c.setAttribute('aria-pressed', String(save.opts.cinema)); } }, h('i'), T('Let the camera linger on famous places', 'Хай камера затримується на знаменитих місцях', 'Пусть камера задерживается на знаменитых местах')); page.append(h('footer', null, c));
      };
      show(tab); void putPic;
      return () => { alive = false; for (const c of clean) c(); };
    },
  });
}

// ── silhouettes of what has not been seen yet
const S = (d: string) => `<svg viewBox="0 0 60 40" aria-hidden="true"><path d="${d}"/></svg>`;
const SIL: Record<string, string> = {
  statue: S('M22 38h16v-6h-3V20h-1l2-7-3-3a3 3 0 1 0-5 0l-3 4 1 6h-1v12h-3z'), house: S('M10 38V14l20-8 20 8v24h-8V26h-6v12H24V26h-6v12z'), dome: S('M12 38V24h6v-4a12 12 0 0 1 10-12V3h1V1h2v2h1v5a12 12 0 0 1 10 12v4h6v14H34v-8a4 4 0 0 0-8 0v8z'),
  temple: S('M8 38v-3h4V19H8v-4L30 5l22 10v4h-4v16h4v3zM17 19v16h4V19zm8 0v16h4V19zm8 0v16h4V19zm7 0v16h3V19z'), tree: S('M28 38V28c-8 1-13-4-12-10 0-8 7-14 14-14s15 6 14 14c0 6-5 11-12 10v10z'), sea: S('M4 30c5 0 5-3 10-3s5 3 10 3 5-3 10-3 5 3 10 3 5-3 10-3v11H4zM30 24V10l12 13zM28 24V6L16 23z'),
  bridge: S('M2 22h56v5H50v11h-4V31a16 16 0 0 0-32 0v7h-4V27H2z'), tower: S('M26 38l2-26h-2v-3h3V4h2v5h3v3h-2l2 26z'), stall: S('M8 14h44l4 9H4zM8 23h4v15H8zm40 0h4v15h-4zM14 30h32v8H14z'), tram: S('M12 10h36v24H12zM16 14v8h7v-8zm10 0v8h8v-8zm11 0v8h7v-8zM29 4h2v6h-2zM16 34h6v4h-6zm22 0h6v4h-6z'), stairs: S('M4 38v-5h8v-6h9v-6h9v-6h9V9h17v29z'),
};
const silOf = (p: Place): string => ({ monument: 'statue', sculpture: 'statue', fountain: 'statue', church: 'dome', monastery: 'dome', mosque: 'dome', synagogue: 'temple', theatre: 'temple', museum: 'temple', gallery: 'temple', palace: 'temple', university: 'temple', park: 'tree', garden: 'tree', nature: 'tree', cemetery: 'tree', square: 'tree', beach: 'sea', port: 'sea', viewpoint: 'sea', bridge: 'bridge', lighthouse: 'tower', market: 'stall', cafe: 'stall', station_tram: 'tram', tram_shelter: 'tram', stairs: 'stairs', gate: 'bridge' } as Record<string, string>)[p.type] ?? 'house';
