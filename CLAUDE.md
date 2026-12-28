# Одеса / Odessa — open-world hometown game

A browser game (three.js + Vite + TypeScript) that recreates **Odessa, Ukraine** from real map data, as faithfully and lovingly as possible. The person it is for grew up there. The measure of success: someone from Odessa walks down their own street, recognises it, and aches to go home.

Many agents work in this tree **at the same time**. Read these before writing code:

- `docs/ARCHITECTURE.md` — engine contracts, data, coordinates, ownership, performance budgets
- `docs/STYLE.md` — the art direction every pixel must follow
- `docs/ODESSA.md` — the city bible (districts, landmarks, culture, speech). May still be growing; reread it when you need facts.
- `docs/contracts/*.md` — APIs published by other systems

## Hard rules (shared tree)

1. **Stay in your lane.** Edit only the paths your brief gives you. Never edit `src/core/**`, `src/shared/**`, `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `tools/lib/**`, `tools/shot.ts`, or another agent's folders. If you need a change there, put the exact request in `docs/requests/<your-name>.md` and work around it meanwhile.
2. **Git:** commit, push or switch branches only when the person you are working for asks. Never rewrite history on `main`.
3. **Do not stop, restart or reconfigure the dev server** on port 5173, and do not run `vite build`. Other agents are using the server.
4. **Dependencies:** a generous set is already installed (see `package.json`). If you truly need another, use `tools/padd.sh <pkg>` (it takes a lock). Never run bare `pnpm add` / `pnpm install`.
5. **No downloaded assets.** No external models, photos, textures, audio or fonts from the internet. Everything is authored in code or with Blender scripts (`blender -b -P script.py`, Blender 5.1 is installed), or derived from the OpenStreetMap / elevation data already in `data/raw`. Fonts: the installed `@fontsource/*` packages (all have Cyrillic). Do not call paid APIs.
6. **Deterministic world.** Never `Math.random()` for anything that shapes the world; use `src/shared/rng.ts` seeded by OSM id / position. The city must be identical on every load.
7. **A broken system must not break the game.** Systems are loaded with fault isolation; keep it that way: catch your own async errors, tolerate missing data files (404 → skip quietly), tolerate stub services.
8. **Never block boot.** `init()` returns fast; load in the background and wrap it in `ctx.busy.track(...)` so screenshots wait for you.
9. **Browsers:** look at the game only through `pnpm -s shot` (it already passes the right flags). If you ever launch a browser yourself, you MUST pass `--use-mock-keychain --password-store=basic` and a throwaway profile dir — otherwise the user gets macOS keychain prompts. Never click or answer OS dialogs.
10. **Temporary files** go in `data/work/<your-name>/` or `shots/<your-name>/`, never the project root.

## Look at your work

You cannot judge graphics from code. After every meaningful change take a screenshot and **read the PNG**:

```
pnpm -s shot --out shots/<you>/<name>.png --at privoz --alt 25 --heading 140 --pitch -12 --t 18.5 --sys terrain,roads,<yours>
```

Options are documented at the top of `tools/shot.ts` (`--cam lat,lon,alt,heading,pitch`, `--sys`, `--nosys`, `--t`, `--eval`, `--frames`). It prints console errors, failed systems, draw calls and triangle counts — fix errors that are yours. Shoot from **eye level (alt 1.7)** as well as from above: the player lives at eye level. Shoot at noon, golden hour (18.5) and night (22). Be your own harshest critic: if it looks like a tech demo, it is not done.

Typecheck only your paths: `tools/tc.sh src/systems/<yours> tools/pipeline/<yours>`.

## Reporting

Your final message is read by the coordinator, not the user. Keep it factual: what exists now, the screenshot files that prove it (paths), measured numbers (draw calls / triangles / file sizes / timings), what is rough or missing, and any API you published (`docs/contracts/<name>.md`). Do not claim something works unless you saw it work.

## Cultural care

This is a real city that people love, depicted in a peaceful summer. No war imagery. In-world signs follow reality (Ukrainian, as in OSM `name`); people speak the way Odessa speaks (the Odessa dialect of Russian, with Ukrainian and Yiddish colour) with English glosses. Humour is warm and self-aware — never mocking. Details matter more than spectacle: the right kerb stone, the right tram livery, the right word.

## What has to make this one different

258 rival hometown games were surveyed. Walking, driving, OSM streaming, landmarks, day/night, address search and rideable trams are table stakes. Nobody has: a dense living market (Privoz), banter in a real local idiom, courtyard *life* rather than empty yards, recognisable social types instead of stock avatars, facades with real decay (peeling stucco, shell limestone, cables), and a city + port + beaches that read as one place. Those are where our effort goes. Two cautions from the survey: the first view must be on screen in under 20 seconds, and the dark-HUD / golden-hour-taxi look is now the genre cliché — ours is warm, typographic and unmistakably Odessa.

## Machine care

- Run **one** heavy command at a time: one `pnpm -s shot`, or one pipeline, or one Blender job, or one typecheck. Never start several in parallel or in the background, and never loop shots. `pnpm -s shot` queues itself; a "waiting for a free screenshot slot" line is normal.
- Pipelines: at most 4 worker threads/processes. Blender: `-t 4`.
- Never connect to, signal, pause, debug or kill a process or port you did not start yourself. Identify your own processes by PID; never kill by name.
- The dev server discovers systems live from disk on every page load, and serves `/data/**` and `/assets/**` straight from `public/`, so files a pipeline writes are visible immediately and a missing file is a real 404.

## Performance rules (the game must be playable, not just pretty in stills)

Measured on Deribasivska: the renderer call costs ~14 ms of JS per frame while all systems' updates together cost ~3 ms. The cause is scene-graph size, not triangles: every object in the scene is traversed, frustum-tested and sorted once for the main view and again for each shadow cascade, every frame.

- **Measure, do not guess:** `pnpm -s shot ... --bench` runs uncapped and prints real frame time (median / p95) and JS ms per system. In the page: `__prof.report()` (CPU per system), `__odessa.debug.cost()` or `?cost=1` (triangles and draws per system per pass).
- **Few objects:** a system should have at most a few dozen scene objects near the player. Merge static meshes that share a material (per ~32 m cell so culling still works) or use `InstancedMesh`. One mesh per bench, baluster or crate is a bug.
- **Nothing far away:** set a group's `visible = false` (or remove it) when it is out of range; things the player cannot see must cost zero objects.
- **Static means static:** `matrixAutoUpdate = false` and one `updateMatrix()` for everything that does not move.
- **Shadows:** cast from cheap proxies only, split per cell; never submit a whole district to every cascade.
- **No per-frame allocation, no per-frame `traverse`,** no per-frame raycasts against render meshes.
- The core now scales resolution down automatically when frames run long (off in screenshots: `shot=1`; `dyn=0` disables). Do not fight it and do not add your own.
- Worker threads are capped across all pools on a page (3 under the screenshot tool, up to 6 for a real player) by `src/core/workers.ts`; your pool's own size is only an upper bound. Do not create raw `new Worker` loops to get round it.
- `--bench` runs the GPU and a core flat out: use it for a before/after pair, not for every shot.
- (23:55) The core now also picks the **starting quality tier** itself: once per visit, after the world first settles, it times a few finished frames (render + 1-pixel read-back) and may switch `settings.quality` live (high → medium above 22 ms, → low above 50 ms; `autoq=0` disables, `autoqtest=<ms>` pretends to be a slower machine — test with `--hud --query "autoqtest=15"`, because it never runs under `shot=1`, never when the player chose a tier). Your system must survive a live `settings:changed` for `quality` without a reload — read `ctx.settings.density / viewScale / shadows` when you need them, do not cache them at init. Events: `perf:quality {quality, frameMs}`, `perf:scale {scale, frameMs}`, `perf:cpu {frameMs}` (resolution did not help: the cost is CPU / draw calls).
- (02:10) `tools/tc.sh` used to say "no type errors" whenever ANY file in the tree had a syntax error (tsc then skips type checking). It now prints those syntax errors first and answers `UNKNOWN (not type-checked)`: that is not a pass. A half-saved shader template string in a shared file breaks the page for every agent — before saving an edit to a file other systems load, make it complete, and run `tools/tc.sh` straight after.
