# gameplay — reasons to wander

System `src/systems/gameplay` (order 330). Service `gameplay` (types: `src/systems/gameplay/api.ts`). Does nothing in plain screenshot mode; add `--play --hud`. `?nosave=1` plays with an empty, unsaved state.

```ts
const g = await ctx.when<GameplayApi>('gameplay');
g.money; g.pay(15, 'tram') /* false = not enough, tells the player */; g.earn(40, 'why');
g.count('ticket'); g.give('ticket'); g.take('ticket'); g.defineItem('kvass', { name: {en,uk,ru}, glyph: '🥤', use: 'drink' });
g.discover('duma');                 // leave a postcard now (id from places.json)
g.start('promenade'); g.stop(); g.active;
g.addPin({ x, z, name, kind: 'home' }); g.lookAtWindow(pinId); g.exportPins(); g.importPins(json);
g.openNotebook('cards' | 'places' | 'todo' | 'pockets');
```
Built-in items: `bychok stavrida glos bait corn rachki icecream semki ticket cap watermelon glasses`; Pryvoz goods are `f:<name>`.

Activities: `domino bench cats tram5 promenade market walkhome fishing taxi tram photo chairs beach semki melon glasses opening`. One runs at a time.

Events: `gameplay:money {money, delta}`, `gameplay:discover {id, total}`, `gameplay:start {id}`, `gameplay:end {id, done}`, `gameplay:pin {id, removed?}`, `gameplay:moment {kind, x, z}` (people may gather and look).

Keys: **T** or **J** = notebook. Saved in localStorage `odessa.gameplay`; pictures in IndexedDB `odessa/pics`.

- Postcards appear on foot when the player is near a place and looks at it. No card in the first 12 s of play or while a banner shows. `trade_unions_house` never gives a card; cemeteries and memorials get a plain one without music or camera.
- While `gameplay` holds the camera, `ctx.cameraOwner === 'gameplay'`.
- Haggling works at every stall of `privoz-stalls.json`: `items[].price` is the fair price, `min` the floor.
- Stalls can be haggled with while they trade (`until` in privoz-stalls.json v3); the camera looks at the `seller` spot, never at a `helper`. If nobody stands there, gameplay puts its own seller. Stories that need Pryvoz skip to the next morning.
- A ride (`transit:board`, except trains and driving) costs 15 and gives a `ticket` after 7 s. `animals:fed` by the player with a cat takes one fish.
- Story people stand on the nearest clear spot of their storey (`Game.stand`). Grandma lives in the yard of Богдана Хмельницького 27, found through `courtyards` by address (she stands by its table), or wherever the player pinned `grandma`.

## Opening (round three)

`g.start('opening', { stage })`: 0 station front (first shot, any key ends it), 1 square, 2 tomatoes, 3 homeward. The stage is saved in `flags.open`; a reload in the same tab resumes it. The look comes from the title picker (`player:look`); `{masculine|feminine}` in any line said to the player is replaced by their sex. Enter: next line; hold 0.85 s: skip the arrival. The kvass, ice-cream and corn sellers work at every `props.vendorsNear` spot from 8 to 22.

## Round four

- Opening: starts on the top step of the station's main portal (-28.4, 2235.4) and waits, black title card up, until the `vokzal` landmark is loaded and its floor is under the player (at most 25 s). All subtitles are hidden while the title card shows. On the way home the clock is steered so that Grandma's table is reached in the evening sun, about 18:30 to 19:15.
- Notebook, "Nearby": at most three suggestions of different kinds: a game, a person, a place.
- Promenade, Colonnade stop: up the Colonnade's own steps from the palace side.
- Taxi: the car starts on a stretch of lane free of parked and moving cars. The next passenger is one whose trip leads the way the car already points and, if there is one, under 2.6 km by road; they wait where the *drive* is short (about 60 m for the first, 170 to 290 m later) and no U-turn is needed.
- Opening, ride home: after 65 s without moving, or 170 s in all, Uncle Fima takes a short cut (fade, arrival at the arch).
- Melon: running for a short while is allowed; the wobble settles at walking pace.
