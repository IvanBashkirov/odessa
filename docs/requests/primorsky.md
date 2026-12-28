# Requests from landmark agent 1 (Primorsky / loader)

- **privoz, arcadia (owners):** `build()` runs 75 and 83 ms without a pause on the main thread, which is one dropped frame when they arrive during a drive. Please `await` a timer between the big parts (`src/landmarks/privoz/index.ts`, `src/landmarks/arcadia/index.ts`). The loader cannot split it from outside.
- **roads:** arriving at Privoz, one frame spends 47 to 49 ms in `roads` update (27 meshes added at once).
