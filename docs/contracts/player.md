# player · input · collision · interact · mounting

Types: `src/systems/player/api.ts`, `src/systems/collision/api.ts`, `src/systems/input/api.ts`.
Services: `player` (PlayerApi), `interact` (InteractApi), `collision` (CollisionApiEx), `input` (InputApiEx).

## 1. Conventions

- Heading: compass degrees, clockwise from north (−Z). **The front of every vehicle / figure is local −Z**, i.e. `object.rotation.y = -heading * π/180`. If your model faces +Z set `front: '+z'` on the mountable.
- Order: input 30, collision 25, player 200. In `player.update` input is read, the walker moves or `mounted.drive(dt, input, ctx)` is called. The body, `player.position`, `ctx.focus` and the camera are written in `player.lateUpdate`, so anything a vehicle does in its own `update` is already in place.

## 2. Mount protocol (cars, trams, boats, benches)

```ts
import type { Mountable, PlayerApi, InteractApi } from '@/systems/player/api';

const m: Mountable = {
  kind: 'car', object: car.root, seat: car.driverSeat,
  camera: { distance: 6.2, height: 2.0, firstPerson: new THREE.Vector3(-0.35, 1.15, -0.1) },
  get speed() { return car.speed; },
  drive(dt, input) { car.control(input.moveX, input.moveY, input.down('brake')); },
  exitPoint() { return Math.abs(car.speed) > 3 ? null : car.doorPoint(); },
  onEnter() { car.occupied = true; }, onExit() { car.occupied = false; car.control(0, 0, true); },
};
ctx.when<InteractApi>('interact').then((it) => it.add({
  id: 'car:12', position: () => car.doorPos, radius: 2.2, action: 'enterExit', label: 'Сесть за руль',
  onUse: () => (ctx.player as PlayerApi).mount(m),
}));
```

- `mount()` returns false if the player is already mounted, teleporting, climbing or in a cutscene. `unmount()` returns false when `exitPoint()` is null.
- `seat` origin = the seat cushion (hip height); the figure is lowered and shifted for you. Without `seat` the figure is hidden while mounted.
- `pose` default: `'ride'` for kind `bike`, else `'drive'` when `drive` exists, else `'sit'`. `'stand'` = holding a rail, origin = the floor. Drivers of kind `tram`/`bus` get the tram-driver pose.
- `label` is the name the HUD shows. `cannotExitText` replaces the toast when `exitPoint()` is null.
- While mounted `player.position` = the origin of `object`, `player.heading` = its front, `player.speed` = |`speed`|.
- `drive` present → you get the controls (`moveX` steer −1 left … +1 right, `moveY` throttle/reverse, `brake`, `horn`, `lights`, `radioNext`). Absent → passenger; the player can only look around and press enterExit.
- Mode while mounted: boat → `'boat'`; car, bike and anything else with `drive` → `'vehicle'`; tram/bus/cablecar/funicular as a passenger → `'transit'`; seat → stays `'foot'` with `player.mounted !== null`.
- `player.vehicle` is the Mountable; put your own object in `ref`.
- `exitPoint()` is a world position at ground level (y is used as the reference for `groundAt`, so give the correct level on bridges). The player is nudged to the nearest clear spot around it.
- `enterExit` (F) dismounts; the player system handles it, you do not. It is ignored for the first 0.35 s, and when a `whileMounted` interaction used the same key press. On `kind: 'seat'` walking, E and Space also stand up.
- `drive` is still called when controls are off (menu, freeze), with neutral input: every value 0 / false.
- Your vehicle's DynamicBody does not block the player while they are inside, because the player's own body is removed from the collision world when mounted.
- Teleporting while mounted leaves the mountable without asking `exitPoint()` (onExit is still called).
- **Benches:** `player.sit(cushionPosition, heading)`. Or do nothing: any static registered with `tag: 'bench'` gets an automatic "sit" interaction (faces the side the player came from; put `ref: { heading, seatY }` for exact placement).

## 3. Interact registry

`add({ id, position, radius, label, action?, priority?, canUse?, onUse, whileMounted? }) → remove()`. Adding an id again replaces it. Static `Vector3` positions are spatially hashed — thousands are fine; `() => Vector3` positions are evaluated every frame, keep those to things that really move and are near. The best candidate per action (priority, then distance and how much the player faces it) shows `ctx.ui.hint(action, label)`; `current` is that candidate (the `interact` one when there are several). Not offered: more than 2.2 m above or below, or behind the player's back beyond 1.2 m. One use per key press. The service appears at order 200, so earlier systems use `ctx.when('interact')`.

## 4. Collision

```ts
ctx.collision.addStatic('props:12_-4', [
  { kind: 'poly', ring, y0, y1, tag: 'building', ref },
  { kind: 'circle', x, z, r: 0.25, y0, y1, tag: 'tree' },
  { kind: 'segment', ax, az, bx, bz, thickness: 0.3, y0, y1, tag: 'fence' },
]);
ctx.collision.addSurfaces('roads:12_-4', [{ ring, heightAt: (x, z) => y, thickness: 0.6, tag: 'bridge' }]);
ctx.collision.removeGroup('roads:12_-4');
```

- `y0/y1` are absolute world heights. Adding to an existing group appends. Do not mutate a shape after registering: remove and re-add the group.
- Rings: any winding, may be concave, no repeated last point. Courtyards: put `holes: [ring, …]` on the poly (`PolyWithHoles`, cast to StaticShape). A carriage arch = split the footprint, and give the part above the arch a `y0` at the arch crown.
- **Surfaces** are floors: `groundAt(x, z, yRef, stepUp)` returns the highest floor ≤ `yRef + stepUp`, else the terrain. Their sides block when they are higher than you can step, their undersides block heads and cameras. Stairs: one patch whose `heightAt` returns tread heights (or a plain ramp); risers ≤ 0.4 m. Neighbouring patches should overlap by ~5 cm.
- Kerbs do not need registering unless they are visibly raised; then use a surface patch for the sidewalk or simply `heightAt` = terrain + 0.15.
- Movers: `moveCircle(fx, fz, tx, tz, r, y0, y1, self)` — pass `y0 = feet + step height` (0.4 people, 0.3 cars) so low things are stepped over, `y1 = feet + body height`. It sub-steps, slides, never tunnels. Long vehicles: move 2–3 circles along the axle line.
- A mover that starts deep inside a shape may walk out of it (nobody gets stuck).
- Static tops can be stood on (player only: `supportAt`): low walls, kiosks, car roofs.
- Dynamics: `addDynamic(body)` once, then write `x, z, y0, y1` in place each frame. `solid: true` pushes others. The player's body has `tag: 'player'`.
- Known tags the player reacts to: `bench` (sit); circles thinner than 0.35 m and `tree` / `lamp` / `pole` / `fence` tags never push the camera in; `ladder` (circle/poly at a quay or pier) lets a swimmer climb up to 6 m out of the water. Without one, edges up to 1.1 m are climbed by swimming at them and quays up to 4.5 m with Space.
- A surface patch may have a step inside its outline (a gallery floor that drops to a stair): it acts as a wall there.
- The camera treats statics ≥ 0.9 m high and `vehicle` dynamics as solid, passes behind thin things but never stops inside them, and shortens for tree crowns (`vegetation.treesNear`), washing lines and stall awnings.
- `?coldebug=1` draws every shape around the focus. `raycastEx`, `supportAt`, `isClear`, `findClear`, `stats` are extras.

## 5. Input

`ctx.input.down/pressed(action)`, `moveX/moveY`, `lookX/lookY`. While `ctx.input.captured` is true: moves and looks are 0, gameplay actions read false; only `menu, map, phone, confirm, cancel, photo` still report. Setting `captured = true` releases the mouse. Keys typed into inputs / textareas / contenteditable never reach the game. When the browser releases pointer lock because of Esc it swallows the key, so the input system reports `pressed('menu')` and `pressed('cancel')` itself.

| action | keys | pad |
|---|---|---|
| move / steer | WASD, arrows | left stick; RT/LT throttle in vehicles |
| look | mouse (click to capture), drag, or two fingers on a trackpad; wheel or pinch = camera distance | right stick |
| interact | E | X |
| enterExit | F | Y |
| jump / brake | Space | A / RB |
| sprint | Shift | LB, L3 or RT (on foot) |
| crouch (squat) | C | B |
| greet | G | d-pad right |
| camera (1st/3rd) | V | R3 |
| lookBack | B | LB (vehicles) |
| autoWalk | X | – |
| unstuck | U | – |
| horn / lights / radioNext | H / L / R | L3 (vehicles) / d-pad down / d-pad left |
| map / phone / photo / menu | M / T / P / Esc | Back / d-pad up / – / Start |

Extras (`InputApiEx`): `label(action)` for the current device's glyph, `zoom`, `idle`, `device`, `sensitivity`, `rebind`, `script(...)`, `rumble`.

## 6. Player service

`ctx.player as PlayerApi`: `position` (feet), `velocity`, `heading`, `mode`, `object`, `teleport`, `mount/unmount/mounted`, `sit`, `climbTo`, `emote('wave'|'squat')`, `setAvatar`, `freeze(key, on)`, `surface`, `speed`, `grounded`, `cameraMode`, `setLook`, `returnCamera`.

- `position` is the feet; while swimming it is the water surface.
- `emote('squat')` holds until the player moves, jumps, presses C again or `emote('none')`; ignored while mounted or swimming. `emote('wave')` plays once on the upper body, also while walking. `player:emote {name}` fires on each change made through `emote()` or the keys, including `'none'` when a squat ends (not when a wave has finished).
- `climbTo(to, seconds = 1.6)` does nothing while mounted.
- `freeze(key, on)`: controls stay off until every key is released.
- `surface`: `asphalt sett slabs tiles concrete dirt gravel ballast grass sand sand_wet wood metal stone carpet water`.

- `unstuck()` (also key U): short fade, back to the last good ground or the nearest street. Automatic too: walled in for 3 s while pushing → nudged to the nearest walkable spot; falling for 5 s or below the terrain → last good ground. `player:rescued {why: 'wedged'|'fell'|'asked', x, z}`.
- Ledges up to 1.3 m are climbed by walking at them when there is ground to stand on: any surface patch or terrain, or a static tagged `kerb platform quay granite planter steps stairs deck pier floor low ramp plinth terrace concrete`. Cars, benches, counters, parapets and thin walls need Space (≤ 1.35 m).

`teleport(x, z, heading?, y?)` fades out, moves, waits for `ctx.busy` to settle (max 8 s), re-seats on the ground, moves out of walls (over deep water it arrives swimming), fades in and emits `player:arrived`. It returns nothing: await the event, or poll `teleporting`.

Borrowing the camera (cutscene, photo mode): `ctx.claimCamera('photo')`, later `(ctx.player as PlayerApi).returnCamera()`. While somebody else owns it the player system does not write to `ctx.camera`.

## 7. Events

`player:step`, `player:jump`, `player:land`, `player:splash`, `player:stroke`, `player:mount`, `player:unmount`, `player:emote`, `player:arrived` — payloads in `api.ts`. `surface` is `ctx.use('roads')?.surfaceAt(x, z)` when that exists, otherwise guessed from patch tag / terrain / water.
