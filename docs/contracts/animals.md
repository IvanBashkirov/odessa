# animals — cats, gulls, pigeons, dogs and the small life

Service `animals` (order 240). Types: `src/systems/animals/api.ts`.

```ts
import type { AnimalsApi } from '@/systems/animals/api';
const animals = ctx.use<AnimalsApi>('animals');           // may be undefined: read at call time

animals?.near(x, z, 30, 'cat');                            // AnimalInfo[] { id, species, x, y, z, doing, coat?, name? }
animals?.scare(x, z, 12);                                  // pigeons explode upward, cats bolt under cars
animals?.feed(x, z, 'fish', 'player');                     // cats and gulls come; 'bread' / 'seeds' for pigeons and sparrows
animals?.setCarryingFish(2);                               // gameplay: enables «Нагодувати» (one fish per use, see event) and makes cats follow
animals?.addPerches('mybuilding', ['gull', 'pigeon'], [{ x, y, z, heading: 40 }]);   // null removes
```

## For the people system
- **Dog on a lead**: `const d = animals.dogOnLead(seed, { x, y, z, heading })`, then each frame `d.follow(x, y, z, heading, speed, hand?)` with the walker's feet and, if you have it, the world position of the hand. The dog trots beside or slightly ahead, sniffs when the walker stands, the lead sags. `d.act('sit')`, `d.remove()`. The service must exist first (`ctx.when('animals')`).
- **Pigeon feeders**: `animals.feedingSpots` → `{ id, x, y, z, heading, place, taken }`. Put an old man or a child at x, z facing `heading`; set `taken` while they are there. The flock gathers in front of them.

## Events on `ctx.bus`
`animals:petted {id, name?, coat?, count}` · `animals:fed {id, species, by, name?}` (take one fish from the inventory when `by === 'player'` and species is `cat`) · `animals:flush {species, x, z, count}` · `animals:bark {x, y, z}` · `animals:theft {x, y, z}` (a gull took somebody's food)

## Player interactions (registered with `interact`)
«Погладити кота / Pet the cat» (no fish carried) or, when `setCarryingFish(n > 0)`, «Нагодувати / Feed» instead.

## What is where
- Cats: 3-6 per old / Moldavanka courtyard (1-2 in light-wells, 2-4 in Soviet yards) on `courtyards` `cat` spots, plus a few per 44 m street cell on `buildings.sillsNear` sills, `parkedNear` bonnets / roofs (seated and tilted by the surface normal), dumpster lids, benches, low walls. Regulars at the fish hall (8), Pryvoz yard and dairy, New Mole promenade, Palais-Royal, City Garden, Lanzheron, Nemo, Soborna.
- Dogs: a yard dog in 80 % of `courtyards` kennels (`dog` spot), others at gates and fences.
- Pigeons: fixed sites (Soborna in front of the cathedral, Duke, station, Pryvoz, theatre, Hretska, Duma, City Garden, Kulykove pole, Starobazarnyi, Arcadia, Lanzheron, Moldavanka), rows on `courtyards` lofts, on eaves of some yards, and pigeons or sparrows on low-voltage wires clear of trees (read from `public/data/infra/tiles`).
- Gulls: coast, port, stairs, Pryvoz; gone at night. They steal food from beach café tables when nobody is within 4 m, dive for fish, and eight follow the player's boat (`ctx.player.mode === 'boat'`). Cormorants on breakwaters and groynes.
- Swifts 18:15-21:15 (fewer 5-9), moths at lamps, butterflies in green places, lizards on sunny slopes and wall feet, ducks on ponds, swans on the Peremohy park pond, now and then three dolphins 85 m off the player on open coast.
- Not implemented: bats, fish and jellyfish (removed: they could not be seen in the game), birds on tram contact wires, shaking fences (only `animals:bark` + sound).

## Rules
Animals register no collision. Placement is deterministic by position. Counts scale with `ctx.settings.density`. Sounds go through `audio`.

## Debug
`?animdebug=1` line-up of every species and coat · `?animdebug=cat&clip=loaf` close-up · `?animdebug=cats` every cat pose.
