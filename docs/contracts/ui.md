# ui + map

Types: `src/systems/ui/api.ts` (`UiService`), `src/systems/map/api.ts` (`MapApi`). Services `ui` (order 40) and `map` (order 320).
The core stub answers only `toast`, `banner`, `hint` and `subtitle`. Everything else exists once the real system is up, so take it with `const ui = await ctx.when<UiService>('ui')` (do not await that inside `init`: use `.then`). The same goes for `ctx.when<MapApi>('map')`. Everything is hidden when `ctx.settings.hud` is false or `shot=1`.

## ui

| call | use |
|---|---|
| `toast(text, {icon, ms})` | small notice, top right. Icons: `search house street place tram food shop culture park beach school health monument pin walk` |
| `banner(title, sub)` | enamel plate, upper third. Title = the name as on the sign, sub = gloss. Queued; keep it rare |
| `hint(action, text) → remove()` | key prompt; the glyph follows keyboard / gamepad. Identical hints share one row |
| `subtitle(speaker, line, gloss?, ms?)` | gloss shows only when `lang = en` |
| `postcard({title, subtitle, body, stamp, ms})` | discovery card, right side, 340 px, never takes input; one at a time, waits for a banner to leave (and banners wait for a card, including gameplay's `.gp-card`), removed on teleport. `stamp` defaults to 1794. While `gameplay` runs it owns discoveries and the map shows none of its own; without it, shown automatically on `place:near` for hand-written places of rank 1–2, once per place |
| `objective({title, detail, progress} \| null)` | one current objective, top left |
| `await choices(speaker, line, gloss, [{text, gloss}])` | dialogue choice; `gloss` may be undefined. Resolves to the index, −1 when dismissed (Esc, or a newer `choices` call). Keys 1–9, arrows / W S, Enter / E / Space, mouse; gamepad D-pad or left stick, A or X to confirm, B to dismiss. Captures input meanwhile |
| `registerScreen(id, {mount(el, args), modal?, hideHud?, onEscape?})`, `openScreen(id, args)`, `closeScreen()`, `screen` | full-screen modals (an album, a shop). `el` fills the viewport and is empty; return a cleanup function from `mount`. Opening another screen closes the current one. `screen` is the open id or null. Esc closes unless `onEscape` returns true. Opening an id before it is registered shows it as soon as it is. `input.captured` and pointer lock are handled for you |
| `names({uk, ru, en, old}) → {title, sub}` | sign name first, then the gloss or former name for the current language |
| `t(key)`, `glyph(action)` | interface strings, key label |

Design tokens are CSS variables on `.ui-shell`: `--enamel --white --paper-l --ink --oxide --sea --grain`. Reusable classes: `.plate` (+ `.plate-l`, `.plate-xl`), `.paper`, `.primary`, `.link`, `kbd`.

Keys handled here: M map, `/` search, P photo, Esc menu / close.

## map

`streetAt(x, z, max) → PlaceNames | null`, `localityAt(x, z) → {hood, raion}` (`raion` is always null for now), `setWaypoint({x, z, name} | null)`, `waypoint`, `route` (`{pts, length}`, through `roads.route`), `marker(id, {x, z, label, color} | null)` for missions and friends, `sights`,
`goTo({x, z, heading, title, sub, tx, tz})` = fast travel with fly-in and banner (`tx, tz` = what to look at).
Open the map somewhere: `ui.openScreen('map', { at: { x, z, s: 1.2, title, sub } })`. Open the search: `ui.openScreen('search', { q: 'Дерибасовская 10' })`.

## Events emitted

`player:look {id, spec}` when a look is picked on the title screen (`spec.sex` = `'m' | 'f'`; the player system has already stored it). `ui:title`, `ui:start` (the player left the title, or travelled from it: unlock audio, start the opening; the title holds it back until `gameplay` is up, 5 s at most), `ui:screen {id}`, `ui:open`, `ui:close`, `ui:click`, `ui:banner`, `ui:discovery`, `ui:postcard {title}`, `ui:volume {bus, value}`, `ui:camera {sensitivity, invertY, fov}`, `ui:lang {lang}`, `ui:waypoint {x, z, name}` (x = null when cleared), `photo:shutter`.

## Data

- `pnpm exec tsx tools/pipeline/map/build.ts` → `public/data/map/` (overview.bin, names.json, 1024 m tiles)
- `pnpm exec tsx tools/pipeline/search/build.ts` → `public/data/search/index.json`. Uses `districts.json` and `places.json`: re-run after the gazetteer changes.
- `pnpm exec tsx tools/pipeline/search/test.ts` → search regression
- Former street names: `tools/pipeline/map/oldnames.ts` (`OLD` is displayed as "formerly", `SOVIET` is searchable only). OSM `old_name` tags are added on top.

## First steps, stuck, picture tier (`src/systems/ui/firsttime.ts`)

- Four hints (`move look talk notebook`), one at a time, only on foot with no banner, dialogue or menu up; "talk" and "notebook" also wait for cards and toasts to go. Each is stored in `prefs.learned` once the player has done it, hint or no hint, and never returns. One that is ignored goes after 24 s and is offered on the next visit. "Talk" waits until something can be used, "notebook" until the player has walked.
- `player:rescued {why: 'asked'}` (key U or the pause menu) → one line of comfort as a subtitle.
- `perf:quality` → one toast, once ever; nothing for `perf:scale` / `perf:cpu`. A tier picked in Settings is kept in `prefs.quality` and wins over a measurement that ends later.
- `prefs.frameMeter` (Settings, off by default) shows `__prof.ms`, fps and `__prof.scale`.
- `ui.openScreen('controls')` = the "How to get around" card.

## Debug parameters

Load timing: `performance.getEntriesByType('mark')` has `title:mounted`, `title:view` (terrain ready, three title frames) and `title:ready` (nothing left loading).

`ui=title|menu|settings|controls|credits|search|map|photo|demo` · `q=…` (search) `&go=1` (travel to the first hit) · `map=x,z,pxPerMetre` · `film=fWarm|fPostcard|fBw|fNight`, `frame=1` (photo) · `play=1` skips the title · `shotno=0..2` title camera
