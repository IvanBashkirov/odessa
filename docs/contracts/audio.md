# audio: the sound of Odessa

`src/systems/audio` (order 310). Types: `src/systems/audio/api.ts`. Everything is synthesised in code; no samples.

- No AudioContext exists until the first pointer/key press or bus `ui:start`, and never with `shot=1`. Every call is safe before that: emitters are kept and start later, one-shots are dropped.
- Unknown names are ignored silently. Nothing throws while the context is suspended.

```ts
import type { AudioApi } from '@/systems/audio/api';
const audio = ctx.use<AudioApi>('audio');            // may be undefined: read it at call time

audio?.oneShot('dog', animal.object);                 // Object3D | Vector3 | () => {x,y,z} | null (no position)
audio?.oneShot('cat', pos, { gain: 0.8, pitch: 1.1 });
const e = audio?.emitter('loop', cat.object, { name: 'purr' });   // follows the object
e?.set({ gain: 0.5 }); e?.stop(0.5);

audio?.playMusic('theme', { fade: 2, gain: 0.8 });    // 'theme' loops; 'discovery' is a 4-bar phrase (skipped while other music or the radio plays)
audio?.stopMusic(3);
audio?.chime('duma', 14);                             // town-hall waltz + 2 strokes; ('cathedral', 14) for the bells
audio?.zoneOverride('opera', { x, z, radius: 40, beds: { crowd: 0.3, traffic: 0.2 }, space: 'open' });  // null removes it
audio?.setIndoors(1);                                 // 0..1: muffles the outside world
```

Without a handle: `ctx.bus.emit('audio:play', { kind: 'dog', at: pos, gain?, pitch? })`.

`stop()` and `remove()` are the same.

**Gate:** 1.6 s fade-in after the first real key or click; 0.5 behind the pause menu, 0.8 in its settings, 0.18 when the window loses focus, silent and suspended in a hidden tab.

## Emitter kinds
- `engine`: `cls` `zhiguli modern electric marshrutka bus truck moto scooter boat`; `speed` (m/s) + `throttle` (a gearbox model finds the revs) or `rpm`; `surface`, `skid`, `running`, `inside`.
- `tram` (`speed`, `throttle`, `curve` = 1/radius → flange squeal) · `trolley` (`speed`, `throttle`).
- `musician` (`piece`: `accordion klezmer violin guitar`) · `music`, `radio` (`piece` = any piece or station id, through a small speaker).
- `fountain crowd market cafe children generator transformer fridge grill waves quay crickets leaves flag pigeons`.
- `loop` (`name` = any loop in the list below).

## Do NOT attach these yourself: audio already does
- Engines, trams, trolleybuses, horses' hooves, tyres and passing tram bells for everything in `vehicles.live` that is not `mode: 'parked'` (cars within 160 m, rail within 310 m). Keep `speed` and `heading` current; that is all it needs.
- The bandstand, piano and Philharmonic buskers (`centre.json`, `hist.json`), platform announcements, coaches and suitcases (`vokzal.json`), Pryvoz callers and packing-up (`privoz` stalls and their `until`), bathers, volleyball and the beach bar (`beach` spots), Kirche and monastery bells, the boat's plank.
- Musicians at `audio.spots`, fountains, port, station, markets, gulls, crickets, bells: all from location and time.
- The town hall chimes every half hour and the cathedral every hour. `chime('duma')` refuses to repeat within 90 s, so a clock landmark may call it as well.

## Cost and limits
At most 32 one-shots at once (when full, the quietest gives way; the player's own sounds and the interface win), plus 18 rendered emitters (nearest and loudest win; 12 on `low`) of which 6 live engines/trams, plus the ambience beds. Others cost one distance check per 0.25 s, so register freely. One-shots out of earshot are dropped before any work. A sound's first use may be skipped if it takes over 0.35 s to synthesise.

## Bus events audio listens for
Unknown fields are ignored. A position is `{x,y,z}`, or `at` / `position` / `pos`, or `vehicle.object`.

| event | payload used | sound |
|---|---|---|
| `ui:title`, `ui:start` | – | theme fades in / unlock, theme fades out |
| `ui:discovery` | – | discovery phrase |
| `ui:click ui:hover ui:open ui:close ui:banner`, `photo:shutter` | – | interface sounds, shutter |
| `ui:volume` | `{bus, value}` | `master ambience sfx music voice` |
| `player:step` | `{surface, volume, x, y, z}` | footstep; derived from movement if nobody emits it |
| `player:jump`, `player:land` | `{surface, speed}` | scuff, thump |
| `player:splash`, `player:stroke` | `{x, y, z, strength}` | water |
| `player:mount`, `player:unmount` | `{kind, mountable}` | `car`/`bike`: radio on / cut; `funicular`: winding motor |
| `vehicle:engine start skid horn impact door bump` | as in vehicles.md | player's vehicle |
| `tram:bell`, `transit:bell`, `tram:doors`, `transit:doors` | position, `kind` `bus`/`funicular`/other | bell, doors |
| `people:say`, `people:talk` | `{archetype, id, x, y, z}` | wordless voice gesture, at most one per 0.3 s: sellers beyond 4 m call, telnyashka/taxi drivers bark, everyone else mumbles. Do not add your own |
| `gameplay:money` | `{delta}` | coins |
| `sea:underwater` | `{under}` | muffles the world |
| `weather:thunder` | `{distance}` | thunder (also automatic in the `storm` weather) |
| `audio:play` | `{kind, at?, gain?, pitch?}` | any one-shot, alias or `duma_chime` |

`port:foghorn` is not used: the lighthouse also sends `audio:play`.
Input `radioNext` steps through the radio while driving: `boulevard khvylia gambrinus lanzheron privoz` (talk), then off. API: `audio.radio.{on, station, stations, power, next, tune}`.

## Bus events audio emits
`audio:running` · `audio:station {id, name, freq, blurb}` (`id` null = off) · `audio:chime {place, strikes}`

## Zone override beds
Friendly names `sea traffic crowd market crickets rain`, or a bed's own name: `sea_bed traffic_near traffic_far crowd_bed market_bed leaves wind cricket_field_far rain_street rain_leaves rain_tin`. 0…1. Spaces: `street courtyard arch open beach hall underpass interior`.

## Debug
`?audiodebug=render:<sound>[:variant]`, `render:music:<piece>:<section>`, `mix` (Pryvoz sum: peaks, calls over murmur), `bench`, or `live` (runs in screenshot mode; `window.__audio.api.debug()`, `.record(seconds)`).

<!-- generated -->
## Every sound (name, audible range in metres)
Regenerate: `pnpm exec tsx data/work/audio/doc.ts`

**One-shots** — `wave` 320 · `quay_slap` 60 · `gull_cry` 380 · `gull_long` 450 · `ship_horn` 6000 · `tug_horn` 3000 · `fog_horn` 6000 · `rigging` 90 · `crane_clank` 1600 · `shunting` 2200 · `crane_alarm` 1200 · `train_horn` 5000 · `train_roll` 1200 · `station_chime` 450 · `pigeon` 50 · `dove` 170 · `wings` 45 · `sparrow` 80 · `tit` 130 · `blackbird` 170 · `chaffinch` 140 · `magpie` 160 · `swifts` 260 · `scops_owl` 320 · `thunder` 120 · `car_far_horn` 500 · `argument` 80 · `dishes` 45 · `carpet` 160 · `ball` 90 · `kids` 140 · `dog` 420 · `cat` 45 · `broom` 90 · `cry` 120 · `haggle` 35 · `scale` 35 · `cleaver` 60 · `crate` 45 · `cart` 30 · `beach_kids` 260 · `beach_vendor` 170 · `volley` 110 · `bell_hour` 2600 · `bell_small` 2000 · `city_chime` 900 · `seeds` 14 · `whistle_call` 150 · `growl` 30 · `domino` 80 · `singer` 85 · `bad_violin` 75 · `port_speaker` 1300 · `rooster` 420 · `swing` 80 · `mother_call` 150 · `nogi` 60 · `apricot` 40 · `watermelon` 25 · `cable_knock` 110 · `car_alarm` 320 · `firework` 4000 · `shutter_slam` 90 · `announcer` 380 · `monastery` 1700 · `say_man` 30 · `say_oldman` 30 · `say_woman` 30 · `say_tetya` 30 · `say_girl` 30 · `say_child` 30 · `platform_call` 360 · `suitcase` 40 · `tarp` 48 · `handtruck` 60 · `roller_shutter` 110 · `splash_play` 170 · `barker` 130 · `gangway` 55 · `kirche_bell` 1500 · `tram_far` 900 · `step_asphalt` 32 · `step_sett` 32 · `step_tiles` 32 · `step_stone` 32 · `step_sand` 32 · `step_dirt` 32 · `step_gravel` 32 · `step_grass` 32 · `step_wood` 32 · `step_metal` 45 · `step_water` 40 · `jump` 25 · `land` 45 · `splash` 130 · `stroke` 50 · `door_car_open` 50 · `door_car` 80 · `door_marsh` 130 · `starter` 60 · `gear` 12 · `horn_zhiguli` 420 · `horn_modern` 480 · `horn_truck` 900 · `horn_marshrutka` 500 · `horn_moto` 250 · `impact` 260 · `bump` 70 · `tram_bell` 520 · `tram_doors` 70 · `bus_doors` 70 · `trolley_arc` 70 · `hoof` 110 · `bicycle_bell` 70 · `ui_click` 120 · `ui_hover` 120 · `ui_open` 120 · `ui_close` 120 · `ui_banner` 120 · `shutter` 120 · `dial` 120 · `coins` 15

**Loops** (`emitter('loop', at, { name })`) — `sea_bed` 120 · `quay_bed` 70 · `port_hum` 2500 · `sparrow_hedge` 80 · `tree_cricket` 90 · `field_cricket` 60 · `cricket_field_far` 120 · `cicada` 110 · `frogs` 420 · `leaves` 90 · `wind` 120 · `rain_street` 120 · `rain_tin` 45 · `rain_leaves` 60 · `traffic_far` 120 · `traffic_near` 120 · `signal_tick` 28 · `tv_window` 45 · `aircon` 22 · `market_bed` 120 · `crowd_bed` 120 · `cafe_loop` 60 · `fountain_loop` 75 · `generator_loop` 80 · `transformer_loop` 25 · `fridge_loop` 16 · `grill_loop` 25 · `flag_loop` 45 · `purr` 9 · `funicular_hum` 90 · `tap_drip` 22 · `carriage_hum` 38 · `skid_loop` 220 · `tyre_asphalt` 110 · `tyre_sett` 170 · `tyre_gravel` 100

**Aliases** — `announcement`→`platform_call` · `foghorn`→`fog_horn` · `port_horn`→`ship_horn` · `horn_ship`→`ship_horn` · `bark`→`dog` · `meow`→`cat` · `gull`→`gull_cry` · `pigeon_wings`→`wings` · `pigeon_coo`→`pigeon` · `coo`→`pigeon` · `duma_chime`→`city_chime` · `cathedral_bell`→`bell_hour` · `funicular`→`funicular_hum` · `crunch`→`impact` · `horn`→`horn_modern` · `camera`→`shutter` · `whistle`→`whistle_call` · `semechki`→`seeds` · `firecracker`→`firework` · `hooves`→`hoof` · `money`→`coins`

## Street musicians (`audio.spots`)
- `klezmer-deribasivska` x -415, z 461, 12–22 h: clarinet and accordion, Deribasivska at the City Garden
- `violin-opera` x -8, z 328, 16.5–23 h: solo violin beside the Opera
- `accordion-moldavanka` x -1843, z 1334, 10–21 h: accordion in a Moldavanka courtyard
- `accordion-boulevard` x 107, z 78, 10–20 h: accordion on Prymorskyi Boulevard, under the planes
- `guitar-lanzheron` x 1812, z 1334, 20–2 h: guitar and whistling on Lanzheron beach at night
