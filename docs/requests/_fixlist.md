# Coordinator fix list (open items from agent reports, 24 Dec)

Grouped by the layer that must act. Strike through when done.

## roads
- Port flyover: solid walls up to 10 m cut across THE view from the Potemkin Stairs — carry the decks on piers (docs/requests/port.md).
- Kerb lips cross the pavement beside driveways (shots/roads/v_arch.png).
- Bus routes: 17 entries with < 2 stops, some discontinuous.
- Median avenues, Frantsuzky/Fontanska tram reservations, funicular: never checked by eye.
- Stair treads on the Potemkin Stairs show streaky banding (landmark: potemkin-stairs material).

## buildings
- Carriage-arch collision: arches whose passage end is a footprint vertex are half blocked (docs/requests/player.md, way 386878729).
- Night: lit windows on distant towers turn to speckle on the horizon — average with distance.
- Cast shadows from low LOD / proxies beyond ~60 m (docs/contracts/atmosphere.md).
- Shop signs: keep local names; international chains (e.g. "Under Armour") → generic sign for the shop type (pending the user's say).
- Collision only within ~190 m of focus; canopies have none.
- Never viewed up close: stalinka, church, port, industrial families.

## terrain / ground cover
- Port yards are sand, need concrete (docs/requests/port.md).
- Lawn (not bare sand) around the Theatre Square fountain.
- Yard and verge grass tufts are sparse, dark and clumpy at eye level.

## vehicles (parked cars)
- Honour landmark clear zones: cars stand in front of the Opera steps (shots/opera/c1.png, c3.png).
- LOD0 20–26k triangles per car (budget 8–15k); LOD2 650–1,000 (target 300).
- Use `collision.groundAt` on the port viaduct.
- Horse does not animate.

## props
- Gates in the carriageway on Троїцька near x 85, z 1275.
- Barriers still cross 53 road and 131 walkway segments.
- Moldavanka courtyards have almost no life (needs a courtyard pass).

## infra
- Concrete pole on Rishelievska crossing the Opera view (shots/opera/c1.png).
- Wires spike into a tent over Horbatyi bridge (shots/roads/v_deck.png).
- 854 overhead-wire supports without a valid spot.

## coast / sea
- Remove 8 boats overlapping the port marina and the second lighthouse flash (docs/requests/port.md).
- Post AO leaves dark smudges on wave crests — skip water (docs/requests/sea.md) → atmosphere/post.

## player
- Follow camera can end inside a parked van (shots/ui/hud.png).
- 13 unexplained stalls on a 305 m bot walk with no shape touching the player.

## landmarks
- Primorsky: funicular ride 78 s (real ≈ 3.5 min); colonnade port view blocked by trees; no lamps on the palace plateau.
- Opera: east annex not modelled; Hotel Bristol not built.
- textures: `paving_old_square` repeats one mossy tile visibly.

## performance (everyone)
- Whole frames 4–7 M triangles vs 3.5 M budget; needs a per-system breakdown and a cross-layer LOD pass.

## pipelines — rebuild order after any upstream change
roads → buildings → vegetation → infra → props → vehicles → search/map

## added 20:34
- beach: terrain was rebuilt after the 20:16 pipelines (cut above the Otrada lower station x 1562–1623, z 2746; paving cover on the Otrada embankment) → re-run roads, vegetation, props, infra, vehicles once the running agents are quiet.
- beach: Lanzheron (973k rendered incl. shadows) and Arcadia over the 350k budget — simpler shadow casters; low versions never viewed on screen.
- beach: no 16th station terminus, no bluff steps; Health Road, Delfin/Chayka, aquapark not shot; docs/requests/beach.md (infra lamps on two ways, props clear zones, breakwater surfaces).
- privoz: roads rebuild to confirm suppressed steps w1230499508 before the station portal; meat/dairy halls are exteriors only.
- port: boat passes through moored vessels; foghorn never ran.

## added 21:05
- DONE: port flyover on piers; kerbs at arches; arch collision; night speckle; building shadow proxies; chain-brand signs.
- audio: `FOUNTAINS` lacks (-502, 341) and (-697, 544) (City Garden / Soborna fountains); nobody has listened to anything yet.
- centre landmarks: Utyosov's seat, stairs, benches and "bells via audio" untested; skipped big-clock building, summer-theatre arch, garden gates; garlands hidden by crowns from the centreline; grass pokes through paving edges.
- people: near-camera figure rendered as a flat all-yellow silhouette (shots/deribas/night.png).
- animals: no cats on sills (needs buildings `sillsNear`), no birds on ridges/wires, dog side-lying pose broken, worst-case draw calls unmeasured; fish/jellyfish may not show through water.
- props: NaN geometry near 46.49415, 30.71212 (appears with terrain+roads+props); gates in the Троїцька carriageway near x 85, z 1275.
- roads: 51° tram kink at 46.47019, 30.73061; median on проспект Шевченка and the Frantsuzky reservation unchecked.
- ground cover: lawn tufts read as coarse clumps close to the camera (shots/deribas/sob_eye.png foreground).

## added 21:40 (coordinator playtest shots: shots/core/play1.png, play2.png)
- people: two figures stand inside each other at the top of the stairs (play2.png, left) — standing spots need a minimum separation; a walker passes through the player's camera.
- buildings: shopfront glass renders as coarse dark pixel blocks (shots/buildings/arch14_b.png, «Побутова техніка»).
- perf: title-screen view is 4.85 M triangles / 852 draw calls (21 ms headless); in-play at the stairs 3.83 M / 675.
- gameplay requests (docs/requests/gameplay.md): ui notebook entry + key T; map postcard skip when gameplay present; keep (-27.7, 2369.6) platform 3 clear; buildings `windows(buildingId)`.
- traffic request: vehicles `groundOffset` on Vehicle (rail head heights) — sent to vehicles agent as item 3.

## added 21:50 — cost table from `__odessa.debug.cost()` (atmosphere agent; avg/frame incl. shadow cascades)
- Stairs 3279k · Deribasivska 4265k (over) · Privoz 3496k · 120 m over centre 3029k. Budget 3500k.
- landmarks: 946k–1360k avg; Privoz draws ~399k into EVERY cascade; stairs area casts 310–815k. → shadow proxies + cells. (biggest win)
- props: 171k into c0 and c1 on Deribasivska (362k avg) → proxy-only casting.
- coast: 51k into every cascade even at Privoz (far from the sea) → cull / no cast.
- terrain: one uncullable mesh, 348–428k avg → split or skip in far cascades.
- buildings 718k and roads 557k main view on Deribasivska → LOD.
- roads/terrain: setts by the Deribasivska lamp strongly rippled, dark hole at right edge (shots/atmosphere/L1.png).
- DONE: lamp wash on people; AO on water (inland ponds not excluded).

## added 22:10
- DONE: props on roads/arches/landmark rings (all 0); infra deck tent, Opera poles, conflicting greens (0 of 552); UI notebook entry, double postcard, title → opening; vehicles in landmark zones, car LOD weights.
- vegetation: tree crowns glow bright green at night in yards (shots/courtyards/f2_moldavanka_2200.png); crowns fill small yards.
- infra: 23 street spans > 62 m without support (parallel tram tracks near (-460, 2380), (-3445, 415)); 42 steep short spans near ramps; lamp `role`/`led` fields unchecked in game.
- buildings: plate «Красний провулок» + number half hidden behind a window surround (shots/infra/x3_arch.png); 82 arches possibly part-blocked by overlapping footprints.
- roads: fixed 45° phase split in graphout.ts causes 27 wrong signal phases (infra corrects them at runtime).
- vehicles: cars parked on paving along Rishelievska up to the Opera square; minibus/flatbed LOD0 > 15k; carriage never placed in the city; marshrutka ride unverified.
- animals: adopt courtyards spots, `sillsNear`, `parkedNear` bonnet normal — follow-up pending (not yet sent).
- re-run courtyards build.ts + check.ts after buildings finishes its third pass; then vehicles.

## added 22:40
- DONE: roads cost (563k→217k main on Deribasivska), setts ripple, unpaved corner tile -2_1; people overlaps/carriageway/clipping/full width; animals sills/bonnets/yard spots; worker-thread cap; `--bench`; dynamic resolution.
- people: re-run `pnpm exec tsx tools/pipeline/people/build.ts` after any buildings/roads rebuild; separation only within 70 m; a vehicle came within 1.6 m of someone on a crossing 10 times (traffic).
- beach: remove its crude prop cats (animals now places real ones); beach sets over budget — waiting for coast agent's cost table.
- vehicles: parked car near (-1583, 1299) stands through a fence pillar.
- terrain/roads: lakeside path near (1025, 4700) ~25 cm above groundAt — sent to terrain.
- gameplay: use `people.keepClear` / `keepClearLine` in dialogue, haggling, cards (people published them).
- vegetation: night glow on crowns, crowns filling small yards, leaves hiding the player/grandma in the yard (shots/gameplay/opend.png) — follow-up pending.

## 23:20 — coordinator notes (open, not yet assigned)
- beach: sand shows horizontal banding at distance (shots/beach/l1.png); Lanzheron looks empty at 18:40 inland view; a standing figure intersects a sunbed (shots/beach/tr.png); umbrella valance seam slits; beds' LOD switch at 13 m is soft; landmarks 276k main at Lanzheron looking inland.
- characters: ClipBank whole-texture re-upload = 190–200 ms hitches (assigned 23:15); two identical women side by side at the Opera (people: no identical neighbours within 8 m).
- vegetation: dithered LOD cross-fade patch visible in stills at night (shots/traffic/night_avenue.png, centre crown); leaf cards huge within 3 m; tufts dark and clumpy on slopes (terrain's request).
- courtyards: potted/bed plants bright under lamps at night; layout built on previous vegetation run (re-run done 22:50 — check yard items vs moved trees).
- roads: Route of Health descent path tilts sideways (terrain not graded under it); 26 rail steps > 0.15 m left as mapped; rail corrections near tiles only.
- player: footsteps for cover classes 17–19 (assigned 22:50).
- gameplay: menu picker for `characters.playerLooks`; adopt `people.keepClear`; platform → track trap (player is adding mantle).
- core: dynamic resolution verified stepping down (1 → 0.8 → 0.6 → 0.55 in 9 s) and reverting when CPU-bound; step-up/backoff path not yet observed.

## 00:55 — critic tour assigned (docs/requests/qa-tour.md)
- vegetation: 7, 8, 9, 24, trees through bridge decks — resumed 00:50
- buildings: 1 (Arcadia wall), 2 (stadium/type generators), 16/synagogue fallback, 19, 14 (aprons), title box — resumed 00:50
- infra: 13 (night lamps), 23 (orange wires), pole dedupe — resumed 00:50
- roads: 4, 5, 12 queued; traffic: 6 queued; people: 10, 11, 20, 21, 17 queued; new landmarks: missed-places list queued
- NOT YET ASSIGNED: 3 Sea Terminal deck underside (port agent a0e597d413e7a8994); 18 Lanzheron tarmac field + Luzanivka flat beds (beach aa1253404ccd17905); 22 car paint two-tone / glass (vehicles a7cb0eaf3a0f400f4); 25 fence plaster repeats + raw wall ends (props aa3fc74fa3bf26002); 15 re-take shot 24 for stripes; Pryvoz landmark failed to build in tour shots 41/42 (load once to confirm); solid fountain jets (48); square light flecks in leaf shadows (1, 13).
