# QA tour of the whole city

Night of 24–25 Dec, 23:00–00:45. 48 viewpoints, 51 shots (viewpoints 2, 3 and 11 were moved once because the camera stood in a tree, inside a building or against a wall). Three of them at 22:00, five at noon, one at dusk.

How to read it
- Other agents were changing the tree while I shot. Early shots show older code than late ones.
- "Frame ms" is the tool's vsync-capped figure (about 16.7). It only says nothing was slower than 60 fps in headless Chrome; it is not a benchmark. Triangles are the useful number: 0.49–2.08 M, no shot over the 3.5 M budget.
- Every shot printed one 404, which the tool calls normal. No shot reported a failed system.
- "Not in view" means exactly that: from this camera. Where I also checked the code, I say so.

## Errors printed by the tool

| When | Error | State |
|---|---|---|
| Shots 32, 33 (about 00:00) | `atmoSky` defined twice (`atmosphere/chunks.ts` and `sky-glsl.ts`): sky, sea and inland-water shaders failed to compile, sky was black | Fixed by its owner at 00:01:45; shot 34 onwards is clean |
| Shots 41, 42 (about 00:20) | landmark `privoz` failed to build: `Cannot read properties of undefined (reading '1')`, `privoz/index.ts:375` | Files were being edited at 00:21–00:24; gone in shot 43. Load Pryvoz once before the morning |

## Viewpoints

Scores 1–5: R = recognisable, A = alive.

| # | Place | Verdict | R | A | Draws | Triangles | Frame ms | PNG | Command |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Arcadia, head of the alley | BROKEN: a one-storey mall wall closes the alley directly behind the entrance arch | 2 | 3 | 270 | 0.84 M | 16.6 | `shots/qa/01_arcadia_alley.png` | `pnpm -s shot --out shots/qa/01_arcadia_alley.png --cam 46.43066,30.76164,1.7,142,3 --t 18.67` |
| 2 | Arcadia, beach end | Good beach and towers; 8+ people stand in one clump on the path | 4 | 4 | 278 | 0.89 M | 16.5 | `shots/qa/02_arcadia_beach.png` | `pnpm -s shot --out shots/qa/02_arcadia_beach.png --cam 46.42870,30.76785,1.7,230,2 --t 18.67` |
| 3 | Lanzheron, stone balls towards Nemo | An empty grey tarmac field; the balls are small and far, the sea is a sliver, Nemo is not in view | 2 | 2 | 196 | 0.70 M | 16.5 | `shots/qa/03_lanzheron_nemo.png` | `pnpm -s shot --out shots/qa/03_lanzheron_nemo.png --cam 46.47495,30.76440,1.7,35,3 --t 18.67` |
| 4 | Otrada, Frantsuzky x Pyrohivska | Good; a billboard is buried in a crown | 4 | 4 | 330 | 1.22 M | 16.6 | `shots/qa/04_otrada.png` | `pnpm -s shot --out shots/qa/04_otrada.png --cam 46.4640,30.7543,1.7,150,4 --t 18.67` |
| 5 | Route of Health | BROKEN: a concrete edge slab lies across the path, the side path hangs above the slope; no sea | 2 | 2 | 243 | 0.74 M | 16.5 | `shots/qa/05_health_route.png` | `pnpm -s shot --out shots/qa/05_health_route.png --cam 46.45918,30.76367,1.7,147,2 --t 18.67` |
| 6 | Shevchenko Park, Alley of Glory | Beautiful park, very alive; obelisk, graves and flame not visible from the alley | 3 | 5 | 208 | 0.94 M | 16.9 | `shots/qa/06_alley_of_glory.png` | `pnpm -s shot --out shots/qa/06_alley_of_glory.png --cam 46.47820,30.76024,1.7,38,4 --t 18.67` |
| 7 | Chornomorets stadium | WRONG: the stadium is an 11-storey orange block of flats | 1 | 2 | 206 | 0.63 M | 16.5 | `shots/qa/07_stadium.png` | `pnpm -s shot --out shots/qa/07_stadium.png --cam 46.47935,30.75400,1.7,45,5 --t 18.67` |
| 8 | Kulykove Pole | Good square, pigeons, babushkas, right building | 4 | 4 | 355 | 1.17 M | 16.5 | `shots/qa/08_kulykove.png` | `pnpm -s shot --out shots/qa/08_kulykove.png --cam 46.46632,30.74393,1.7,200,3 --t 18.67` |
| 9 | Railway station square | Pleasant fountain garden; crowns hide the station completely | 2 | 4 | 445 | 1.84 M | 16.5 | `shots/qa/09_station_square.png` | `pnpm -s shot --out shots/qa/09_station_square.png --cam 46.46900,30.74085,1.7,195,4 --t 18.67` |
| 10 | Pryvoz from Panteleimonivska | A quiet suburban pavement with a lawn; nothing says Pryvoz (trunk in front of the lens is my placement) | 2 | 1 | 393 | 1.46 M | 16.5 | `shots/qa/10_privoz_pantel.png` | `pnpm -s shot --out shots/qa/10_privoz_pantel.png --cam 46.46978,30.73560,1.7,262,3 --t 18.67` |
| 11 | Starokinnyi market, Skisna | Good Moldavanka street, but no flea market at all | 3 | 3 | 369 | 1.76 M | 16.5 | `shots/qa/11_starokinnyi.png` | `pnpm -s shot --out shots/qa/11_starokinnyi.png --cam 46.47870,30.71132,1.7,178,2 --t 12` |
| 12 | Novyi Rynok, Torhova | Very good street and fruit stall; the market hall itself is not in view | 3 | 3 | 353 | 1.56 M | 16.6 | `shots/qa/12_novyi_rynok.png` | `pnpm -s shot --out shots/qa/12_novyi_rynok.png --cam 46.48719,30.72528,1.7,315,4 --t 18.67` |
| 13 | Moldavanka, Miasoidivska | Lovely and true; almost nobody in it, no parked cars | 4 | 2 | 384 | 1.62 M | 16.6 | `shots/qa/13_miasoidivska.png` | `pnpm -s shot --out shots/qa/13_miasoidivska.png --cam 46.47421,30.71879,1.7,344,3 --t 18.67` |
| 14 | Moldavanka, by Staroportofrankivska / B. Khmelnytskoho | Landed in a square garden: decent; leaves near the lens are plate-sized | 2 | 3 | 424 | 1.64 M | 16.5 | `shots/qa/14_bohdana.png` | `pnpm -s shot --out shots/qa/14_bohdana.png --cam 46.47200,30.72725,1.7,290,3 --t 18.67` |
| 15 | Slobidka, Matiushenka | Excellent: this is Slobidka | 5 | 4 | 353 | 1.54 M | 16.7 | `shots/qa/15_slobidka.png` | `pnpm -s shot --out shots/qa/15_slobidka.png --cam 46.49085,30.70323,1.7,158,3 --t 18.67` |
| 16 | Peresyp bridge | Excellent: tramline, rail bridge, lads in tracksuits; shops open on to bare earth, no tram | 5 | 4 | 481 | 1.88 M | 16.6 | `shots/qa/16_peresyp_bridge.png` | `pnpm -s shot --out shots/qa/16_peresyp_bridge.png --cam 46.49830,30.72328,1.7,186,4 --t 18.67` |
| 17 | Luzanivka beach | Excellent beach; sunbathers' heads pass through the lounger backs | 5 | 4 | 215 | 0.94 M | 16.6 | `shots/qa/17_luzanivka.png` | `pnpm -s shot --out shots/qa/17_luzanivka.png --cam 46.55300,30.76860,1.7,225,2 --t 12` |
| 18 | Kotovskoho, Desantnyi boulevard | Good whitewashed trees; the panel blocks are hidden | 3 | 3 | 325 | 1.15 M | 16.5 | `shots/qa/18_kotovskoho_9.png` | `pnpm -s shot --out shots/qa/18_kotovskoho_9.png --cam 46.57398,30.79299,1.7,294,5 --t 18.67` |
| 19 | Kotovskoho, Zabolotnoho avenue | Excellent: exactly the Poselok | 5 | 5 | 306 | 1.19 M | 16.4 | `shots/qa/19_kotovskoho_avenue.png` | `pnpm -s shot --out shots/qa/19_kotovskoho_avenue.png --cam 46.58005,30.79050,1.7,121,5 --t 18.67` |
| 20 | Cheryomushky, Filatova | Good poplar avenue; khrushchyovkas hidden, few people | 3 | 2 | 299 | 1.03 M | 16.5 | `shots/qa/20_cheryomushky.png` | `pnpm -s shot --out shots/qa/20_cheryomushky.png --cam 46.43742,30.71538,1.7,122,4 --t 18.67` |
| 21 | Tairova, ex-Hlushka avenue | Excellent: trolley wires, towers, queue at the lights | 5 | 4 | 405 | 1.29 M | 16.6 | `shots/qa/21_tairova_hlushko.png` | `pnpm -s shot --out shots/qa/21_tairova_hlushko.png --cam 46.39839,30.71815,1.7,261,5 --t 12` |
| 22 | 5th station of Velykyi Fontan | Excellent: marshrutka 127 to 411 batareia; a passenger's bag pokes through its side | 4 | 5 | 388 | 1.49 M | 16.6 | `shots/qa/22_fontan5.png` | `pnpm -s shot --out shots/qa/22_fontan5.png --cam 46.43725,30.74590,1.7,350,4 --t 18.67` |
| 23 | 10th station of Velykyi Fontan | BROKEN: tram rails kink, one rail sinks into the asphalt and disappears | 4 | 3 | 353 | 0.97 M | 16.6 | `shots/qa/23_fontan10.png` | `pnpm -s shot --out shots/qa/23_fontan10.png --cam 46.41440,30.75398,1.7,185,4 --t 18.67` |
| 24 | 16th station, Dormition monastery | Placeholder: box churches on bare cracked dirt, nobody there | 2 | 1 | 159 | 0.49 M | 16.5 | `shots/qa/24_fontan16_monastery.png` | `pnpm -s shot --out shots/qa/24_fontan16_monastery.png --cam 46.37862,30.74472,1.7,75,4 --t 18.67` |
| 25 | Frantsuzky Boulevard | Right bones (sett, side tracks); no tram, no sanatorium walls or gates, crowns do not meet | 4 | 3 | 272 | 0.93 M | 16.5 | `shots/qa/25_frantsuzky.png` | `pnpm -s shot --out shots/qa/25_frantsuzky.png --cam 46.45593,30.75973,1.7,160,3 --t 18.67` |
| 26 | Champagne factory | Any wall: no factory front, no gate, no name | 1 | 1 | 289 | 1.10 M | 16.5 | `shots/qa/26_champagne.png` | `pnpm -s shot --out shots/qa/26_champagne.png --cam 46.45090,30.76210,1.7,250,4 --t 18.67` |
| 27 | Mechnikov University | Good shaded noon street | 4 | 3 | 373 | 1.50 M | 16.5 | `shots/qa/27_mechnikov.png` | `pnpm -s shot --out shots/qa/27_mechnikov.png --cam 46.48700,30.73110,1.7,8,5 --t 12` |
| 28 | Philharmonic (New Exchange), 22:00 | Excellent model; no floodlight, sand strips in the pavement | 5 | 2 | 361 | 1.39 M | 16.5 | `shots/qa/28_philharmonic_night.png` | `pnpm -s shot --out shots/qa/28_philharmonic_night.png --cam 46.48086,30.74262,1.7,130,6 --t 22` |
| 29 | Lutheran Kirche | Good; a crown hides the tower from here | 4 | 3 | 444 | 1.57 M | 16.7 | `shots/qa/29_kirche.png` | `pnpm -s shot --out shots/qa/29_kirche.png --cam 46.48275,30.72500,1.7,290,8 --t 18.67` |
| 30 | Transfiguration Cathedral | Excellent | 5 | 4 | 423 | 1.66 M | 16.6 | `shots/qa/30_sobor.png` | `pnpm -s shot --out shots/qa/30_sobor.png --cam 46.48375,30.73190,1.7,232,8 --t 18.67` |
| 31 | Brodska synagogue | Excellent | 5 | 4 | 484 | 1.73 M | 16.6 | `shots/qa/31_brodsky.png` | `pnpm -s shot --out shots/qa/31_brodsky.png --cam 46.47943,30.74232,1.7,318,8 --t 18.67` |
| 32 | Main synagogue | Generic pink corner house. Black sky = shader error, since fixed | 2 | 3 | 457 | 1.52 M | 16.5 | `shots/qa/32_main_synagogue.png` | `pnpm -s shot --out shots/qa/32_main_synagogue.png --cam 46.47822,30.74010,1.7,240,8 --t 18.67` |
| 33 | Passage, from Deribasivska | Deribasivska excellent, Passage not discernible; floating handbags; black sky (since fixed) | 4 | 5 | 421 | 2.01 M | 16.6 | `shots/qa/33_passage.png` | `pnpm -s shot --out shots/qa/33_passage.png --cam 46.48440,30.73420,1.7,262,6 --t 18.67` |
| 34 | Katerynynska square | Good street; reads as any centre street, not as the square | 3 | 3 | 443 | 2.08 M | 16.6 | `shots/qa/34_katerynynska.png` | `pnpm -s shot --out shots/qa/34_katerynynska.png --cam 46.48670,30.73905,1.7,140,5 --t 18.67` |
| 35 | Vorontsov colonnade | Good, with a wedding; crowns and a lamp cover half of it | 5 | 5 | 365 | 1.46 M | 16.5 | `shots/qa/35_vorontsov_colonnade.png` | `pnpm -s shot --out shots/qa/35_vorontsov_colonnade.png --cam 46.49045,30.73880,1.7,330,3 --t 18.67` |
| 36 | Teshchyn bridge, from below | Bridge good; its pier goes through a house roof, street plate runs into a door surround | 4 | 1 | 428 | 1.58 M | 16.5 | `shots/qa/36_teshchyn_bridge.png` | `pnpm -s shot --out shots/qa/36_teshchyn_bridge.png --cam 46.49045,30.73770,1.7,280,3 --t 18.67` |
| 37 | Sea Terminal, New Mole | BROKEN: from the lower level the upper deck is invisible; benches, urns, lamps and Golden Child float in the sky | 4 | 2 | 249 | 0.95 M | 16.5 | `shots/qa/37_sea_terminal.png` | `pnpm -s shot --out shots/qa/37_sea_terminal.png --cam 46.48960,30.74500,1.7,35,5 --t 18.67` |
| 38 | Customs square to the port | Convincing street, but no port: no cranes, fence or gate in view | 2 | 4 | 291 | 1.29 M | 16.5 | `shots/qa/38_customs_port.png` | `pnpm -s shot --out shots/qa/38_customs_port.png --cam 46.48462,30.74648,1.7,24,3 --t 18.67` |
| 39 | Sabaneiv bridge | BROKEN: right parapet missing except a stub, ravine trees engulf the deck | 2 | 1 | 410 | 1.74 M | 16.5 | `shots/qa/39_sabaneiv.png` | `pnpm -s shot --out shots/qa/39_sabaneiv.png --cam 46.48794,30.73750,1.7,277,3 --t 18.67` |
| 40 | Pushkinska (Italiiska) | Excellent plane-tree tunnel on sett | 5 | 4 | 491 | 1.90 M | 16.6 | `shots/qa/40_pushkinska.png` | `pnpm -s shot --out shots/qa/40_pushkinska.png --cam 46.47750,30.74208,1.7,6,3 --t 18.67` |
| 41 | Rishelievska, 22:00 | Dim, even brown light, no lamp glow, three people | 3 | 1 | 509 | 1.85 M | 16.5 | `shots/qa/41_rishelievska_night.png` | `pnpm -s shot --out shots/qa/41_rishelievska_night.png --cam 46.48000,30.74037,1.7,6,3 --t 22` |
| 42 | Velyka Arnautska | Excellent light, facades, carriage arch | 5 | 4 | 405 | 1.92 M | 16.6 | `shots/qa/42_velyka_arnautska.png` | `pnpm -s shot --out shots/qa/42_velyka_arnautska.png --cam 46.47276,30.73820,1.7,276,3 --t 18.67` |
| 43 | Preobrazhenska | Decent traffic and facades; no tram | 3 | 3 | 436 | 1.64 M | 16.6 | `shots/qa/43_preobrazhenska.png` | `pnpm -s shot --out shots/qa/43_preobrazhenska.png --cam 46.47700,30.73172,1.7,5,3 --t 18.67` |
| 44 | Tyraspilska square / K. Muratovoi | Very good centre street; no tram | 4 | 3 | 383 | 1.90 M | 16.4 | `shots/qa/44_tyraspilska.png` | `pnpm -s shot --out shots/qa/44_tyraspilska.png --cam 46.48078,30.72590,1.7,229,4 --t 18.67` |
| 45 | Dacha Kovalevskoho (private sector) | Excellent: fences, gates, wires | 5 | 3 | 260 | 0.58 M | 16.5 | `shots/qa/45_dacha_kovalevskoho.png` | `pnpm -s shot --out shots/qa/45_dacha_kovalevskoho.png --cam 46.37112,30.72851,1.7,228,3 --t 18.67` |
| 46 | 411th battery memorial park | A nice empty wood; no exhibit in view, nobody | 1 | 1 | 170 | 0.58 M | 16.5 | `shots/qa/46_411_battery.png` | `pnpm -s shot --out shots/qa/46_411_battery.png --cam 46.37290,30.72240,1.7,150,3 --t 12` |
| 47 | Tairova from the 16th floor, dusk | Superb: the best picture of the tour | 5 | 4 | 320 | 1.58 M | 16.6 | `shots/qa/47_tairova_16floor_dusk.png` | `pnpm -s shot --out shots/qa/47_tairova_16floor_dusk.png --cam 46.39839,30.71815,45,330,-6 --t 20.2` |
| 48 | Arcadia alley inside the gate, 22:00 | Excellent night life; the near jet looks like solid green slime | 5 | 5 | 234 | 1.13 M | 16.5 | `shots/qa/48_arcadia_alley_night.png` | `pnpm -s shot --out shots/qa/48_arcadia_alley_night.png --cam 46.42954,30.76394,1.7,122,3 --t 22` |

Averages: recognisable 3.5, alive 3.1.

## The 25 most damaging defects, ranked

"Owner" is my best guess from what the picture shows; I did not debug causes unless stated.

1. **A wall closes Arcadia.** 46.4305, 30.7618, shot 1. OSM way 332934138 "Аркадія Сіті" (mall, 1 level) is extruded across the pedestrian alley, about 19 m behind the entrance arch. The best-known walk in the city ends in blank concrete. Owner: buildings / landmarks `arcadia`; the id is in no landmark's suppress list. Fix: suppress it, or cut the alley's width out of the footprint.
2. **The Chornomorets stadium is a block of flats.** 46.4803, 30.7555, shot 7. OSM relation 6530889 (`building=stadium`, height 31) got residential facades: 11 floors of curtained windows in orange plaster. Owner: buildings, then landmarks. Fix tonight: treat `building=stadium` as an open white ring with stands and no windows; a real model later.
3. **The Sea Terminal's upper deck does not exist from below.** 46.4896, 30.7450, shot 37. Benches, urns, lamp posts and the Golden Child hang in the sky over the lower level. Owner: landmarks `morvokzal`. Fix: give the deck an underside (probably a single-sided surface).
4. **Tram rails break at the 10th station.** 46.4142, 30.7540, shot 23. Both rails kink sharply, then the right one sinks into the asphalt and is gone for the last 15 m; a kerb also runs out into the carriageway beside it. Owner: roads. Fix: drape rails on the final road surface plus a constant offset, smooth the joint.
5. **Sabaneiv bridge has no parapet on one side.** 46.4879, 30.7375, shot 39. Only a stub stands on the north side; the pavement ends in the air above Viiskovyi descent, and ravine trees grow through and over the deck. Owner: roads (bridge), vegetation. Fix: continue the parapet; remove or shorten trees whose crowns intersect a bridge deck.
6. **Not one tram in 48 shots.** Track or tram wire is in view in at least shots 4, 16, 23, 25 and 29. The tram is the city's nervous system (ODESSA.md §4.1). Chance may play a part, but a player will stand on these streets for a minute, not longer. Owner: transit. Fix: shorten headways near the player so one is usually in sight.
7. **Crowns hang too low and too dense and hide the city.** Shots 9 (station gone), 10, 12, 18, 29 (Kirche tower gone), 34, 35. Foliage comes down to 2.5–3 m as a solid ball. Owner: vegetation. Fix: lift street-tree crown bases to 4–5 m, thin them, and keep sight lines clear in front of landmarks.
8. **Leaves near the camera are the size of dinner plates.** Shots 10, 14, 23, 35. A single leaf reads as 30–50 cm. Owner: vegetation. Fix: smaller leaves per card in the nearest LOD.
9. **Trunks end in mid-air.** Shots 6, 9, 28, 46. Middle-distance plane trunks stop with a jagged top below the crown, like broken posts. Owner: vegetation (LOD). Fix: extend the trunk into the crown in that LOD.
10. **Heads pass through the loungers at Luzanivka.** 46.5530, 30.7686, shot 17. Sunbathers lie flat while the backrest is raised, so torso and head come out behind it, on nearly every lounger. Owner: people / beach. Fix: lower the backrests to flat.
11. **Handbags float beside their owners.** Deribasivska, shot 33: a black bag and a brown one hang 20–40 cm from the hand. Owner: people / characters. Fix: attach to the hand bone at that LOD, or drop the bag.
12. **The Route of Health is blocked.** 46.4592, 30.7637, shot 5. A concrete edge slab from a higher path lies across the asphalt; that path hangs over the slope. Owner: roads / terrain. Fix: cut path edges at junctions, blend the terrain to the path.
13. **Central streets are dim at 22:00.** Rishelievska, shot 41; Philharmonic, shot 28. Even brown light, no visible glowing lamps on the street, no pools on the road. STYLE.md asks for sodium orange. Arcadia (shot 48) shows it can be done. Owner: infra / atmosphere. Fix: lit lamp heads and ground pools on the main streets, floodlight on landmarks.
14. **Bare earth or lawn between pavement and facade in dense streets.** Shots 10 (Pryvoz), 16 (Peresyp shops), 28 (sand strips by the Philharmonic), 41. In Odessa the pavement reaches the wall. Owner: roads / terrain. Fix: pave the gap to the building line in the historic and Moldavanka kinds.
15. **Horizontal dark stripes over flat ground.** Shots 3, 11, 16, 20, 24, 25, 31: shadow banding at middle distance. I do not see it in shots 35–48. Owner: atmosphere. Fix: probably done already; retake shot 24 to confirm.
16. **The monastery at the 16th station is a placeholder.** 46.3786, 30.7447, shot 24. Box churches with house windows on cracked dirt: no white walls, bell gate, garden or pilgrims. Owner: landmarks / terrain. Fix tonight: paving, lawn, trees and a few people.
17. **Pryvoz is absent from Panteleimonivska.** 46.4698, 30.7356, shot 10. Lawn, one pedestrian, no traders on the pavement, no sign, no bags. 18:40 is after closing, but the street should still be busy. Owner: landmarks `privoz` / people. Fix: a row of pavement sellers, a market sign, a crowd at the stop.
18. **Lanzheron is a tarmac field.** 46.4750, 30.7644, shot 3. Tens of metres of bare grey with one bush growing from it. Owner: terrain / landmarks `lanzheron`. Fix: tiles, beds, kiosks, and an open view to the sea.
19. **Teshchyn bridge stands in somebody's roof.** 46.4904, 30.7377, shot 36. The inclined pier goes through a tin roof, and the «Військовий узвіз» plate runs behind a door surround, over the doorway. Owner: landmarks `teshchyn-bridge`, buildings. Fix: suppress that small house or move the pier; keep plates off openings.
20. **People stand in a heap on Arcadia beach.** 46.4286, 30.7675, shot 2. Eight or more share about 3 m of path. Owner: people. Fix: minimum separation, spread the group along the path.
21. **The outer districts are under-populated.** Miasoidivska (13) has two people and no parked car, the 411th battery park (46) and the monastery (24) nobody, Cheryomushky (20) a handful. Owner: people / vehicles. Fix: a floor of a few people, one cat and parked cars on every residential block.
22. **Car paint and glass look wrong up close.** Shots 19, 29, 45: bonnet or boot in one colour, sides in another. Shots 21, 42: wheels with flat spokes, windows without visible glass. Owner: vehicles. Fix: tone down body reflections; tint the glass.
23. **Tram and trolley wires glow orange-red.** Shots 29, 31, 39, 44. They read as drawn lines. Owner: infra. Fix: near-black, thinner.
24. **Objects run into each other.** Shot 4: billboard inside a crown. Shot 22: a checked bag through the marshrutka's side. Shot 32: a traffic light in front of the Rishelievska plate. Shot 35: a lamp inside a tree. Owner: props / vegetation / vehicles. Fix: one clearance pass between crowns and posts, signs and lamps.
25. **Fence plaster repeats like wallpaper.** 46.4508, 30.7615, shot 26. The same three patches in every bay, and the wall ends in a raw edge with no gate. Owner: props. Fix: vary decals by bay, close the ends with a gate or pier.

Smaller things: an ownerless dark shadow on the road (18); small square light flecks inside leaf shadows on walls (1, 13); near-white rails on sett (4, 23); solid-looking fountain jets (48).

## The 12 absences a local would notice most, ranked

I looked for each OSM id in `src/landmarks`, `src/systems` and the suppress list. Items marked "seen" also look wrong or generic in a shot; the rest have no landmark model in the code, and I did not photograph the building itself.

1. **Chornomorets stadium** — seen (7). White oval bowl, translucent canopy.
2. **Dormition monastery and the lighthouse at the 16th station** — monastery seen (24). White walls, bell gate, pale-blue and gold domes.
3. **Main synagogue (Or Sameach)** — seen (32), a generic pink corner house. Pale sand, big round-arched windows.
4. **New Market hall (Novyi Rynok)** — no model.
5. **Hotel Bristol** — no model; it faces the Philharmonic, which is now good and makes the gap plain. Pink and white, caryatids, corner turret.
6. **Champagne factory front and gate** — seen (26), an anonymous wall.
7. **Russov house**, with **Libman house** opposite, on Soborna — no model for either.
8. **Fine Arts Museum (Potocki palace)** — no model. Six-column portico, curved wings.
9. **411th battery open-air museum** — seen (46), a wood without exhibits. The peaceful summer brief is a fair reason to show only the park, the chapel and the tram exhibit.
10. **Odessa Film Studio gate and Filatov Institute** on Frantsuzky — no model for either.
11. **Dormition Cathedral on Preobrazhenska and the Greek church of the Holy Trinity** — no model for either.
12. **Circus and the Musical Comedy Theatre** — no model for either.

Built during the tour and good in the shots: Philharmonic (28), Kirche (29), Brodska synagogue (31).

## Good as they are

Tairova at dusk (47), Transfiguration Cathedral (30), Pushkinska (40), Velyka Arnautska (42), Slobidka (15), Luzanivka apart from the loungers (17), Kotovskoho avenue (19), 5th station (22), Peresyp bridge (16), Dacha Kovalevskoho (45), Arcadia at night (48).
