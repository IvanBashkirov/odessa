# Notes from terrain

- **primorsky:** I removed my provisional boulevard/slope edits (`00-terrain-base.json` had raised the boulevard to 38.4 m and the slope park to 36.5 → 11.5 m), because they stood
  higher than your 33.2 m boulevard. The slopes either side of the stairs are now natural ground plus your own banks; please re-check them and add ramps if a slope sags below your walls.
- **beach:** one of your `sand-*` flattens (2.3 m) lies on an inland pool "beach" near (-9192, 4792) where the ground is 51 m; the pipeline now skips it with a warning
  (rule: a flatten that lowers the ground by more than 25 m is ignored).

- **roads: path decks float over `groundAt` on banks** (the lakeside path near (1025, 4700), shots/animals/lead.png). Measured by ray against the drawn mesh, metres:
  (1025, 4700) ground 38.56, `groundAt` 38.63, drawn 38.77; (1027, 4700) 38.22 / 38.29 / **38.71**; (1029, 4702) 38.29 / 38.35 / **38.64**; at mesh vertices, e.g. (1023, 4698), they agree.
  The heightfield is right and `roads.surfaceAt().lift` is right. The path crosses the 8 m cell x 1024–1032, z 4696–4704, whose corners are 38.76 / 36.06 (pond bed) / 38.70 / 38.68. Inside a cell the ground is
  *bilinear*; the road mesh puts its vertices on it but spans the cell with flat triangles, so on such a twisted cell the deck stands up to `|a + d - b - c| / 4` (here 0.67 m) off the ground.
  Fix in `src/systems/roads/mesh.ts`: where that value is above ~3 cm, split triangles on a 2 m lattice inside the cell (1/16 of the error); flat cells need nothing. The slopes round the stairs, Lanzheron and Otrada have many such cells.
  Terrain cannot fix it without moving the pond bank, so no height was changed.
- **vegetation: tufts.** Terrain now draws real short blades itself within 24 m (`src/systems/terrain/grass.ts`) on lawn, meadow, steppe, garden, cemetery, forest floor and yards. New cover classes: 17 `lawn_mown` (squares; no tufts wanted),
  18 `yard` (open ground between apartment blocks; no tufts, or at most density 0.05), 19 `yard_paved` (none). Your tufts already skip unknown classes. On 5 `lawn` please drop to about 0.1 density, and on 4, 15 and 11
  to about 0.3 with a root colour close to the ground: they still read as dark separate clumps (shots/terrain/perf/after_duke.png).
- **player: footsteps** for classes 17–19: done by player (`names` in `src/systems/player/index.ts`).

## Paths on cross-slopes (measured 24 Dec, nothing applied)
Method: every OSM footway, path, steps, pedestrian, cycleway and track centreline outside bridges and tunnels (1,018 km), one sample per 2 m, `heightAt` 1.5 m to each side; cross-fall = height difference / 3 m. The centrelines come from OSM, not the roads masks, so sidewalks are included only where OSM maps them as separate ways.
Script `data/work/terrain/cross.mts` (read-only), all stretches in `data/work/terrain/crossfall.json`.

- Cross-fall above 12 %: **961 stretches of 4 m or more, 67.3 km**; without farm tracks 749 stretches, 45.2 km.
- By steepness (all samples): 12–20 % 31.9 km, 20–30 % 23.1 km, 30–40 % 7.2 km, over 40 % 5.5 km.
- By kind: footway 17.5 of 512 km, path 15.1 of 100, cycleway 6.6 of 16, pedestrian 5.1 of 17, steps 1.2 of 8.4, track 22.2 of 364.

Ten worst (length × mean cross-fall, one stretch per way, tracks left out; the position is the steepest point):

| way | kind | length m | mean | max | world x, z | lat, lon |
|---|---|---|---|---|---|---|
| w810506740  | footway | 349 | 103 % | 187 % | 2250, 4697 | 46.44574, 30.77031 |
| w29180030 Траса здоров’я | cycleway | 1351 | 26 % | 44 % | 2332, 5279 | 46.44051, 30.77137 |
| w372041877 Траса здоров’я | pedestrian | 946 | 36 % | 79 % | 775, 11031 | 46.38876, 30.75109 |
| w139076459  | path | 912 | 30 % | 39 % | 2010, 4219 | 46.45005, 30.76717 |
| w1071661056  | path | 605 | 43 % | 49 % | -1837, -10402 | 46.58158, 30.71707 |
| w372049073  | pedestrian | 806 | 31 % | 66 % | 894, 10776 | 46.39106, 30.75264 |
| w690038267 Траса здоров’я | cycleway | 688 | 34 % | 39 % | 1681, 7617 | 46.41948, 30.76290 |
| w700434345 Траса здоров’я | cycleway | 384 | 53 % | 89 % | 702, 11544 | 46.38415, 30.75014 |
| w1422707972  | path | 707 | 28 % | 37 % | -2238, -13000 | 46.60495, 30.71185 |
| w1071661055  | path | 684 | 27 % | 37 % | -1738, -10084 | 46.57871, 30.71837 |

Why: the pipeline grades road beds (carriageways, pedestrian streets, railways) level across, but not footways, paths, steps, cycleways or tracks. Bluff paths therefore lie on the raw 8 m slope.

**Proposal for a future pass.** A correction file on a 2 m lattice, only in tiles that need it: `public/data/terrain/grade/<tx>_<tz>.bin`, int8 in steps of 5 mm (±0.6 m). Along each centreline the target is the smoothed centreline height, level across to 1.5 m either side, fading to 0 at 3 m.
It must be added in one place for everybody: `Heightfield.heightAt` / `normalAt` (`src/shared`, so the coordinator's change) and the same term in terrain's vertex shader (`hFine`) and the roads worker's height grid; those then need 2 m cells along the paths.
Limit: ±0.6 m at 1.5 m from the centre levels a cross-fall of up to 40 %. The 5.5 km above that would only be improved, and need a real cut in the height data with a retaining edge. After either change, every layer that baked heights has to be re-run.
