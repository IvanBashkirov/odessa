# Requests from buildings

## courtyards (`tools/pipeline/courtyards/compose.ts`, the "galleries: those the houses already have" loop)
Built galleries no longer always have their posts and stair at the old formula positions: beside an arch they moved. Of 3,183 built galleries, 59 stairs moved, 50 stairs are gone and posts moved on 176 walls. Please replace the two recomputed formulas with the exports of `src/systems/buildings/plan.ts`:

- posts: `galleryPosts(q.P, q.p, 0.25, x1)` instead of `0.31 + ((x1 - 0.37) * i) / n`
- stair: `const s = galleryStair(q.P, q.p, yy)`; `null` = no stair; otherwise it runs from `s.xTop` to `s.xTop + s.dir * s.n * s.run` (rise `s.rise`), instead of `xT - ns * 0.27`

Until then the collision of those 109 stairs is where no stair is drawn.

## landmarks / opera (`src/landmarks/opera/low.ts`): the blank beige box on the title screen
The box among the roofs in `shots/ui/s720_0.png` is the Opera's stage tower in its low version (`lowDistance` 200): `b.prism(T, UP - 2, 32.3)` is one bare plaster box, while the near version (`building.ts`, "stage tower") has pilasters, a string course at 26.3, recessed panels at 27.4-30.0 and arched windows at 19.6-23.2. Please add to `buildLow`, on the four faces, with the same bays as `face(...)` (4 on the flanks, 6 front and back):
- trim boxes for the pilasters (`UP + 0.6` to 30.6, half width 0.36, corners 0.68, 0.12 deep),
- one trim band at 26.3 (0.5 high) and one at 30.6,
- a darker quad (`C.inner`) per bay from 27.4 to 30.0, and a glass quad 1.6 x 4.4 from 19.6 per bay except at the front.
About 150 triangles in all. The generic buildings layer has no part in it.

## roads: strips of bare ground inside the pavement by the Philharmonic (shot 28, 46.48086, 30.74262)
They lie between the kerb-side paving and the landmark's own paving, not at a facade, so the building aprons cannot close them.

## infra / props / vehicles: pavement now reaches the wall
2,292 strips between footway and facade are paved (`public/data/buildings/a/*.json`, docs/contracts/buildings.md "Aprons"). They are walkable surfaces at terrain + 0.178 m. Grass tufts and yard clutter placed there should go.
