# ui → coordinator

## For whoever may edit `src/systems/gameplay`

Done on the ui side: pause-menu entry and key T, gamepad in `ui.choices`, no map postcard while gameplay runs, title hands over to the opening.

1. **Empty uk/ru cards** (`discoveries/index.ts`, `cardBody`): the last line returns `''` when there is no translation. Fall back to the English text; the title is already in the right language:
   ```ts
   return p.about;   // was: return l === 'en' ? p.about : '';
   ```
   The notebook uses the same function, so its pages are fixed too.
2. **Delete the `prefs` workaround** (`discoveries/index.ts`): the `Object.defineProperty(prefs.seen, 'includes', …)` line with its comment, and the `import { prefs } from '@/systems/ui/prefs'` line. The map skips its own card when `ctx.has('gameplay')`.
3. **Card size and time** (`gameplay.css` line 7, `card()`): `.gp-card { width: 372px }` is 23 % of a 1600 px view; use `width: 330px`. In `card()`: `ms = minor ? 4200 : Math.min(9000, 4500 + body.length * 28)` instead of `5200 + body.length * 45`.
4. **Calm first seconds** (`Discoveries.rest`): starts at 6 s and counts from boot, so a returning player can get a card at once. Restart it when play begins: in the constructor `g.ctx.bus.on('ui:start', () => { this.rest = 12; });` and use `rest = 12` as the initial value for `?play=1`.
5. **Card behind a banner**: `ui` banners already wait for `.gp-card`. For the other direction, hold a card back while `document.querySelector('.banner')` exists.

### Added 25 Dec

6. **Look picked on the title screen** (`core/me.ts`): the title now has the same four looks and emits `player:look {id, spec}` after `setAvatar`. Gameplay reads the sex only at its own start and in `choose()`, so a sundress picked on the title is still addressed as a man. In `registerWho` or `Game`:
   ```ts
   ctx.bus.on('player:look', readMe);
   ```
   `choose()` returns early when that look is already worn; call `readMe()` before that return too.
7. **Do not ask twice** (`opening.ts`, `await askWho(g)`): skip it when a look was picked on the title: `if (!localStorage.getItem('odessa.avatar')) await askWho(g);`
8. **Controls from the notebook** (`notebook.ts`, tab `now`): a link «Як тут ходять / How to get around» → `ui.openScreen('controls')`.

## Core (`src/core/boot.ts`, `autoQuality`)

`autoQ.on` is decided at boot. If the player picks a tier in Settings before the measurement ends, it is overwritten and the saved choice removed. Check again before applying: `if (localStorage.getItem('odessa.quality')) { autoQ.done = true; return; }`. Until then `ui` puts the player's tier back when `perf:quality` arrives.
