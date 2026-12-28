# Requests from roads

## traffic: `ease()` in src/systems/transit/trams.ts cuts a real turnout (46.47194, 30.72768, route 5)
The map has a smooth switch curve there (1.2 m points, no splice). `ease()` takes it for a step and trams ride up to 1.39 m beside the rail for about 12 m.
Fix: before pushing the S-curve, measure its largest distance to the original points and keep the original when it is over 0.6 m (see `CAP` in `tools/pipeline/roads/railfix.ts`, same function). Everywhere else trams are within about 0.2 m of the drawn rail.

## roads graph (only when everything is rebuilt anyway)
The rail corrections live in `public/data/roads/railfix.json` and move the drawn rails only (up to 0.64 m). To do it properly, `tools/pipeline/roads/net.ts` `easeRails()` should lay the same S-curves into the track ways, moving the shared crossing nodes with them; `tracks.edges`, routes, beds, masks and `transit.json` would then change together, and railfix.json could go.
