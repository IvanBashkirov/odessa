# people — pedestrians, sellers, vignettes, small talk

System `people` (order 230). Service `people` (`PeopleApi`, `src/systems/people/api.ts`), provided once `characters` is ready: use `ctx.when('people')`.
Coordinates: world metres; `heading` = compass degrees, clockwise from north.

```ts
const P = await ctx.when<PeopleApi>('people');
const rosa = P.spawn('fishmonger', { x, z, heading: 90, name: 'Тётя Роза', clips: ['sell', 'idleAkimbo'], group: 'fish_row',
  onTalk: (p) => { /* your dialogue: ctx.ui.choices(...) */ }, talkLabel: 'Спросить про бычка' });
rosa.say('Мужчина, рыба ждать не будет!', "Sir, the fish won't wait!");
await rosa.goTo(x2, z2);         // walks the pavement network, waits at lights; true = arrived, false = no way / interrupted
rosa.follow(true);               // stays beside the player
rosa.remove();
```

| call | what it does |
|---|---|
| `spawn(archetypeOrSpec, opts)` → `PersonHandle` | `opts`: `x z y? heading? behavior?('stay'\|'walk'\|'goto') goal? clips? seat? name? group? seed? persistent? onTalk? talkLabel?`. `y` = roughly where, for bridges and floors. People you spawn are never removed by streaming; `persistent: false` makes them ordinary passers-by. Hand props required by the first clip are added by themselves |
| handle | `id spec archetype x y z heading alive name` · `stay(clips?, heading?) walk() goTo(x,z,{run}) follow(on) gesture(clip) look(at) say(text,gloss,ms) onTalk(fn,label) remove()` |
| `near(x, z, r, archetype?)` | handles, nearest first. Works on every passer-by, seller and vignette figure: calling `stay/walk/goTo/follow` on one takes them over (they leave their scene) |
| `vignette(kind, {x,z,heading,y?,seed?})` → handle or null | places a scene exactly there; `vignettes` lists the kinds |
| `exclude(x, z, r)` → undo fn | nobody appears there (stages, cut-scenes) |
| `keepClear(x, z, r = 1.5, ms = 5000)` → release fn | dialogue, haggling, cards: passers-by go round the circle, loiterers and queuers step out. Your own people, seated people, sellers and set pieces stay. Call again to prolong |
| `keepClearLine(a, b, r = 0.7, ms = 5000)` → release fn | the same for a strip `{x,z}` → `{x,z}` with half width `r`. The strip from the camera to the player on foot is always kept clear, no call needed |
| `board(x, z, door, n)` / `alight(door, n)` | people waiting at a stop step into a vehicle / passengers get off (`door` = `{x,z}` / `{x,z,heading}`) |
| `stats` | `total walkers staying heroes scenes ms` |

`group` is a phrase-book group (`src/systems/gazetteer/phrases.ts`): it decides what they say unprompted. No group = silent.

**Bus:** `people:say {id, archetype, x, y, z, text}` whenever someone speaks (audio adds the voice gesture) · `people:talk {id, archetype, x, z}` when the player uses «Поговорить».
**Listens to:** `player:emote` (`squat` near gopniki, `wave`), `time:set`, `settings:changed` (density, quality).
**Interact:** one `people:talk` entry at priority −1; a person with `onTalk` runs your handler in place of the small talk.

**Who is where:** ambient walkers from the roads walk graph within ≈ 235 m; Pryvoz sellers, buyers, porters (`privoz-stalls.json`, 5:00–18:00); benches, cafés, domino tables, kiosks, stops, playgrounds (props); carriage arches (`passages.json`, only when `courtyards` is absent); yard benches, tables, galleries, gossip, play and squat spots (`courtyards`); `centre.json` and `vokzal.json`; pigeon feeders and dogs on leads (`animals`); beaches and piers (`beach`); hand-placed vignettes in `sites.ts`. No vignettes or chatter in cemeteries and at memorials.
**Collision:** people within 45 m of the focus are solid dynamics tagged `person` (`ref` = internal person).
**Debug:** `window.__people` → `{ w, scenes, spots, market, shore, voice }`.

## Where they walk (baked)
`pnpm exec tsx tools/pipeline/people/build.ts` (~1 min) → `public/data/people/walk.json` + `walk.bin` (0.56 MB): for every walking edge, every 2 m, how far left and right there is pavement free of walls and roadway, and where one steps over a carriageway (brisk, no stopping, no spawning).
- **Re-run after roads or buildings are rebuilt.** If the edge count no longer matches, the file is ignored with a console warning and people fall back to plain edge widths.
- Landmark walls come from `tools/pipeline/people/walls/*.json`, dumped from the running game (Privoz, station, Opera quarter, Deribasivska). Dump again (`data/work/people/statics.ts <name> x z r`) if those landmarks move their walls.
- Who stands keeps 0.58 m from everybody else who stands or sits; without room within 1.3 m nobody is placed.
- Red lights: `signals` first (the approach whose traffic crosses the walkers), the roads graph only as a fallback. About one in fourteen crosses against the lamp, and only if `traffic.clearToCross` says the road is empty.

## Since 25 Dec
- **No doubles.** Everybody but `origin: 'api'` gets a look different from the people around (`World.unlike`, `vary.ts`). Unseen people may be re-dressed when they are about to meet a double (`Person.restyle`), so do not keep a reference to `person.spec`.
- **Obstacles.** Walkers and standers keep 0.27 m from every collision static with a height span at body level, except buildings, water, kerbs, steps, decks and the like (`SOFT` in `move.ts`). Register street furniture as statics and people go round it.
- **A floor under the crowd.** Walkers near the player never fall below `World.floor(x, z)`; every 36 m block within 195 m may hold somebody standing about (`Spots.blocks`). Neither is scaled by `settings.density`.
- **Narrow paths** (under 3.6 m): keep right, single file when busy, limited number per path (`Mover.full`).
- **Zebras** are claimed for walkers up to 200 m from the player.
- **Data read:** `privoz-stalls.json` v3 (`until`, `helper`, `browse`), `vokzal.json` (`platforms[].waiting` as `{pos, heading}`, `trains[].cars[].doors`, `hall`, `concourse`), beach spots.
- **Stalls and `browse` from any landmark file** in the shape of `privoz-stalls.json`: read now from `privoz-stalls.json`, `hist.json` → `market` (New Market) and `vokzal.json` (kiosks). A stall with `cover: 'kiosk'` keeps its seller inside at `seller` until `until` (no packing up); `from` is the opening hour. Customers turn to the stall's `pos`, whatever its `heading`. For another file add one `new Market(w, things, '<file>', '<key>')` in `index.ts`.
- **Levels:** walkers take the height a way publishes in `ys` (NaN points use the way's known level where the floor reaches). Ways without `ys` under a deck for more than half their length get no ambient walkers.
- **On arrival** the 60 degree wedge ahead gets up to 7 people within 45 m by day (2 in the evening, 1 at night), the other five wedges 2 (1, 0).
- **Zebras:** people claim a crossing only within 120 m of the player; beyond that they cross without claiming. Zebras without lights run on traffic's clock and nothing else: `claimCrossing(id)` then `clearToCross(...)` in the same frame, asked at the kerb only. Whoever has started walks on over the second half (`TrafficCore.zebraOf`, same group) without asking again, and keeps claiming until he is off.
- **Houses:** `Spots.put` moves a standing person out of a `building` footprint to clear ground within 2 m, or drops him; the first fill waits for `buildings.collisionReady` (12 s at most) and is checked once more when everything has loaded. Counters: `__people.spots.houses`. Houses with a carriage arch have wall segments and no footprint, so they are not tested. Market stalls (`market.ts`) do not pass through this test. Loiterers on open ground keep 2.5 m from walls.
- **The player's room:** passers-by sidestep from 4.5 m, nobody comes within about 0.55 m of the player on foot; the line from the camera to the player is kept clear by 0.85 m.
- **Beach:** places picked at run time keep 0.3 m from `solids`.
