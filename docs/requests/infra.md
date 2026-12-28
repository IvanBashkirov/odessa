No change to `src/core` or `src/shared` is needed.

- **props, vehicles (parked)**: `public/data/infra/poles.bin` (Float32 x,z pairs) lists every pole on the ground; keep >= 1 m from them. It was rebuilt after the buildings and vegetation data, so re-run your pipeline once if you read it.
- **vegetation**: nothing to do. The infra pipeline reads your tiles and keeps poles 1.15 m from trunks. If you rebuild, re-run `tools/pipeline/infra/build.ts` afterwards.
- **traffic / transit / people**: obey `ctx.use('signals')`; see `docs/contracts/infra.md` (aspect table, `walkLeft`, `crossingNear`, wire heights).
- **people**: in `src/systems/people/move.ts` `mayCross`, ask `signals.crossingNear(...)` first and use `graph.signalAt` only when it returns null. The graph alone gives crossing movements the same phase at some junctions; `signals` is corrected there, and it is what the lamps and cars show.
- **roads** (optional): `graphout.ts` splits a junction's phases by a fixed 45 degree rule, so 27 approaches get the phase of the traffic they cross. `signals` works around it.
- **everyone reading `public/data/infra`**: files are replaced by rename, index last.
- **props, vehicles** (whoever reads `public/data/infra/poles.bin`): poles moved in this round (bridges, landmark rings, Opera view, signal stop lines); re-run your pipelines once.
- **atmosphere**: (a) `lamps.ts` ignores `role` and `led`; colour comes from `color` only, and surfaces are moved 40 % to white, so sodium pools look pink-beige rather than orange. Suggest 15-20 % for lamps with `led === false`. (b) unknown lamp kinds give NaN in the instance buffer (`KIND[kind]`, `SIZE[kind]`): `facade` in src/landmarks/primorsky_lib users and `shop` in props. Suggest falling back to `sign`.
- **vegetation**: tell me when crown bases change; the infra pipeline must follow (lantern heights read `crownBaseOf`).
