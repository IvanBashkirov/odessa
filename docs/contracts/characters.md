# characters — the people of Odessa

Types: `src/systems/characters/api.ts`. Service name: `characters` (`await ctx.when<CharactersApi>('characters')`).

```ts
import type { CharactersApi } from '@/systems/characters/api';
import { rngFor } from '@/shared/rng';

const chars = await ctx.when<CharactersApi>('characters');

// HERO (player, people within ~25 m): one mesh, ~10-12k triangles, 1 draw call + shadows, full blending
const me = chars.create(chars.randomSpec('tourist', rngFor('player')));
ctx.scene.add(me.object);
// each frame
me.object.position.set(x, groundY, z);
me.object.rotation.y = Math.PI - headingDeg * Math.PI / 180;   // model FACES +Z, origin at the ground between the feet
me.setLocomotion(speedMetresPerSecond, turnRadPerSec);           // idle / walk / jog / run, stride matched, no foot slide
me.lookAt(point); me.update(dt);
me.play('jump', { loop: false, onEnd });                         // any clip; setLocomotion(>0) resumes locomotion when a one-shot ends
me.play('phoneCall', { layer: 'upper' }); me.stopUpper();        // overlay while walking

// CROWD (everyone else): one instance in a shared GPU batch, hundreds for ~2 draw calls
const h = chars.crowd.add(spec, { x, y, z, yaw }, spec.style.walk);
h.setTransform(x, y, z, yaw); h.setSpeed(chars.rateFor(spec, h.clip, metresPerSecond));
// swap to hero without a visible change: same spec, same clip, same phase
const c = chars.create(h.spec); c.play(h.clip, { fade: 0, phase: h.phase() }); c.whenReady.then(() => h.remove());
```

Rules
- `randomSpec(archetype, rng)` is deterministic. Geometry comes from a small number of variants per archetype (so crowds share meshes); colours, patterns, skin and height vary freely.
- `spec.style` tells you which idle / walk / extra clips suit the person (a babushka shuffles, a gopnik swaggers and squats).
- `clips[name]` has `duration`, `stride` (m per loop, 1.75 m adult), `speed`, `tags`, `seatHeight`, `prop`. Move locomotion clips at `strideOf(spec, clip) / duration`.
- Seated clips: put the object origin on the FLOOR under the front edge of the seat, facing away from the backrest; `seatHeight` is what the clip assumes.
- Lying / swimming clips: origin is at the body centre, on the ground / at the water surface.
- **Bags.** Somebody holding `handbag`, `avoska`, `marketbag(s)` or `briefcase` may play any standing, walking or seated clip: that arm keeps hanging with the bag (`h.clip` still returns the plain name). Other hand props (phone, cigarette, seeds, coffee, broom, rod...) are baked into the body, so give a person only the prop of the clips they will play (`clips[name].prop`); `randomSpec` already adds the one its idle needs.
- A `trolley` or `stroller` stands beside its owner in seated clips.
- **`handbag` is safe again at every distance** (also `briefcase`, `marketbag(s)`, `avoska`): coarse bodies carry a stand-in with a handle, and from LOD2 the bag sits up in the fingers. No need to swap it for `shoulderbag`.
- `sunbatheRecline`: origin = middle of the sun bed on the cushion, feet towards +Z, back hinged at z = -0.39 and raised 0.58 rad.
- Anybody nearer than 1.5 m to the CAMERA is drawn with the finest body, and dithers away between 0.72 and 0.42 m from it.
- **Faces (current reading of STYLE.md rule 6).** Sculpted planes for brow, nose and chin; the shader draws small dark eyes with half-lowered lids and muted whites (never much lighter than the skin), brows, closed lips, age lines and a faint blush. No image textures, no staring, no blinking or lip-sync. Show speech with `talk`, `argue`, `explain`, `shrug`, `lookAt`.
- Hidden cloth is removed from the mesh: do not swap `spec.wear` on a live person, create a new one.
- The system does not place anybody and registers no collision; that is the caller's job.

## Archetypes (39)
babushka dedushka market_seller fishmonger butcher gopnik tourist beachgoer beach_vendor businessman office_woman student man woman uncle matron shopper schoolchild child teen mother sailor police tram_driver musician fisherman waiter chef janitor worker bride groom jogger cyclist chess_player taxi_driver intellectual telnyashka dogwalker

Aliases: seller, vendor (market_seller) · cop (police) · cadet (sailor) · teenager (teen) · local (man) · sweeper (janitor) · office-woman · driver (taxi_driver) · conductor (tram_driver) · stroller (mother)

## Clips (117)
- **walk** walk walkBrisk walkStroll walkFem walkHeels walkSwagger walkTired walkElder walkHeavy walkChild skip walkCane walkBags walkBag walkCase walkPush walkTrolley walkPhone walkTalkPhone walkSmoke walkShoulder walkTray walkDog march walkArm jog run
- **idle** idle idleLook idleAkimbo idleOneHip idleCrossed idleBehind idlePockets idlePhone idleElder idleCane idleTrolley idleStroller idleBags idleBroom idleTram idleTray leanWall leanRail
- **social** talk talkCalm listen argue explain shrug laugh greet wave point beckon cheer clap phoneCall takePhoto selfie
- **habits** smoke eatSeeds drink eatIceCream readPaper
- **squat on flat heels** squat squatSeeds squatSmoke squatTalk
- **seat** sit sitCrossed sitForward sitRelaxed sitElder sitTalk sitPhone sitPaper sitSeeds sitDrink sitGuitar chess drive tramDrive cycle sleepBench
- **work** sell weigh handOver sweep fishWait fishReel fishCast serve directTraffic salute
- **music** playAccordion playGuitar playViolin dance danceArmsUp waltz
- **move** jump climb fall land tramHold tramPole
- **beach, water** sunbatheBack sunbatheRecline sunbatheFront sunbatheProp sitGround swimCrawl swimBreast treadWater wadeStand

## Budget
Crowd LODs are about 2500 / 430 / 120 / 47 / 22 triangles, switching at 9 / 18 / 54 / 92 m and hidden beyond 420 m (at a 60 degree lens; scaled by `settings.viewScale` and zoom). Crowd shadows: only people within 25 m, only into the two near cascades (≤ 100 m radius), cast by the 120 / 47 / 22 triangle bodies; the far cascades get nothing. Within 9 m of the camera everybody has the finest body and within 18 m at least the second, whatever the crowd or the settings; when the crowd in view passes 90k triangles only the two far switches come in (to about 25 and 43 m). People beyond 18 m with a building between them and the camera are not drawn. The crowd is two draws named `characters:crowd-near` and `characters:crowd-far`. Use heroes sparingly (11–14k triangles each, plus shadows): a handful within a few metres, crowd for the rest.

## Player looks
`characters.playerLooks` → `[{ id, label: { ru, uk, en }, spec }]`: `telnyashka` (the default, same as the player system's own), `sundress`, `madam`, `captain`. Choose with `ctx.player.setAvatar(look.spec)`; it is persisted there. `spec.sex` gives the grammatical gender for dialogue. See them: `?chardebug=players`.

Debug: `?chardebug=1` line-up of all archetypes · `=babushka,sailor` those side by side · `=<archetype>` four variants · `=crowd&n=300` · `=tiers&who=a,b` hero beside crowd · with `&clip=<name>` `&clips=a,b,c` `&v=<seed>` `&turn=<deg>` `&ph=<0..1>` (freeze) `&go=1` (walk) `&spin=1` `&sp=<spacing>`.

## Uploads and memory
- Clips are baked in a worker and copied to the GPU one per frame (about 60-130 kB) into a table allocated once (4096 rows, half float, 35 MB). When it is full, clips nobody has played for 600 frames make room. The first `play()` of a clip that is not resident starts a few frames late; the common ones are baked while the city loads.
- At most one new crowd look and one new hero body reach the GPU per frame during play (more only while a long queue drains), so `whenReady` can take a few frames longer when many arrive at once. The crowd keeps 260 looks; beyond that, ones nobody wears are overwritten.
- `samplePose` no longer depends on what was posed before it.
- A full clip table evicts the least recently used clip nobody is playing. While a clip is on its way a new person plays a resident idle or walk; with none resident either, they are not drawn (never a T-pose).
- A body meshopt refuses to simplify keeps its finer level and logs `[characters] kept the finer body`.
