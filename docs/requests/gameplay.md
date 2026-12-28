# Requests from gameplay

- **people**: `keepClear` / `keepClearLine` are in use, thank you.
- **vegetation/props**: the first shot of the `opening` stands at (-31, 2210.6), 0.7 m high, and looks at the station front (173°, 21° up). The player walks from (-28.6, 2230) to (-27.6, 2219). Keep that strip and view free of tall things; the two dark hoardings either side of the door show their blank backs in it.
- **buildings**: a public `windows(buildingId)` (window rectangles and facade normals); today gameplay rebuilds the house in the buildings worker for "look at my window".

## transit (`src/systems/transit/ride.ts`, line 25) — a player at a tram stop blocks the whole line

`if (u.doorsOpen && ... && u.dwell < 5 && !u.terminal) u.dwell = 5` runs every frame, so any tram whose door is near the player never leaves. Seen by inputs at the Vokzal stop (56, 2082): waiting for No. 5, a No. 28 stood 70 s with open doors and No. 5 queued behind it at `why: tram58`. Please cap the courtesy at about 10 s per stop. Gameplay waves the other trams on inside its own "No. 5 to Arcadia" errand (`unit.dwell = 2.3` after 9 s); that can go once this is fixed.

## transit: conductor and taxi lines

- The conductor says «Молодой человек, вы платили…» to a woman too. The player's sex is in `player:look` (`spec.sex`) and `localStorage['odessa.avatar']`.
- On No. 5 to Arcadia he announces «Станция шестнадцатая Фонтана, конечная». Terminus lines should depend on the line.
- The taxi driver says «Вот вам море» on arrival in Moldavanka; arrival lines should depend on the destination.

## people / privoz: wrong gloss

«Раки! Свежее не бывает!» is glossed "Calling out the goods: come closer, don't be shy!".

## ui: screens opened from code

- `openScreen` called while the mouse is locked is treated as "lost lock, open the menu", and the screen closes. Gameplay sets `ctx.input.captured = true` first.
- `choices` does not take the mouse back afterwards; gameplay does it itself.

## roads / buildings: the walking graph goes through a building

The foot route from Moldavanka to the centre crosses building `-14_16` (x -1698…-1650, z 2148…2212): points (-1698.4, 2168.8) → (-1689.3, 2177.4) → (-1679.6, 2149.1) → (-1678.4, 2147.9). The GPS line leads the player into its wall. Either an archway is missing there or the edge should go.

## terrain / roads: the footway round the sea side of the Colonnade is a slide

The mapped footway (-172.8, -274.8) → (-171.5, -293.1) → (-178.3, -305.4) → (-190.5, -307.7) → (-210.7, -304.8) lies on a clay slope too steep to climb. Whoever steps off the paving slides down to the red wall at (-180, -311) and cannot walk back up (only U helps). Please level a 2.5 m shelf under the path. The promenade now goes over the palace side and up the Colonnade's own steps.

## landmarks-centre: the steps from Istanbul park to the boulevard are walled off

Mapped steps (174, 140.8) → (165.1, 147.4) → (159, 151.9) meet the boulevard's retaining wall (`landmark:primorsky-boulevard`, stone, y 33.7…38): no gap. The GPS line from the park and from the lower half of the Potemkin Stairs leads there. Needs a 2.4 m opening at (165, 147.5).

## vehicles (parked cars): Viiskovyi Descent is nearly closed by nose-in parking

Where the carriageway widens at (-291, -37) northward, cars stand nose-in from both sides. At (-288.2, -58.5) a `samara` (heading 272) covers x -290.4…-286.0, the whole northbound lane; opposite it stands a `saloon` covering x -297.5…-292.9. That leaves 2.7 m in the middle for both directions. Please drop the east-side cars on that stretch, or park them along the kerb.

## landmarks/privoz: awning legs in privoz-stalls.json

Umbrella poles and tarpaulin legs are drawn but have neither collision nor data, so the haggle camera can end up behind one. Gameplay now computes the pole of a counter's own umbrella (0.35 m behind `pos`, toward the seller). Please export the others as `posts: [[x, z], ...]`.

## props / roads: fence corner beside Staroportofrankivska at (-1440, 1086)

On the foot route from Grandma's yard to Soborka the test walker ended up inside a fenced green corner at (-1440, 1086) and could not get back to the pavement (mapped sidewalk (-1435.4, 1080.6) → (-1447.3, 1083.3) → (-1421.5, 1141.1)). Please check that the fence does not cross that sidewalk. Picture: shots/gameplay/r_r4near.png.
