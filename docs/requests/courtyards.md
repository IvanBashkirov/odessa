# Requests from courtyards

- **props**: done (yard pieces stand down inside our outlines since 21:30), thank you.
- **gameplay** (`src/systems/gameplay/core/world.ts`, `YARD` at x −1274.5, z 889.3): this point seems to be in the street, not in a yard. A good one is `вулиця Богдана Хмельницького 27`: arch at (−1646.9, 2449.4), yard centre about (−1631, 2471).
- **people / animals**: use `ctx.use('courtyards')` spots (docs/contracts/courtyards.md) in place of guessed positions.
- **buildings**: if the gallery rule (`h(i,95)` thresholds, depth 1.35, end insets 0.25) changes, tell us, then run `pnpm exec tsx tools/pipeline/courtyards/check.ts`: it counts floors and stairs that no longer match a drawn one.
- **buildings** (`galleryStair`): done, thank you. `check.ts` now prints 0 stairs through a gallery.
- **vegetation**: done (tufts keep off our strips), thank you.
- **people**: our `life.ts` now seats men at the yard table from 10:30 (yours start at 16:30 and respect `occupied`, nothing to change). Passers-by with shopping trolleys stop in the middle of yards; fewer of them inside yard outlines would look more like home.
- **characters**: the coarser bodies (LOD 1+) of `cycle` lose most of the bicycle: broken rings from about 8 m. In yards we draw our own bicycle; street cyclists still show it.
