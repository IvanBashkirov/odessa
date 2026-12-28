# Одеса / Odesa

An open-world game set in Odesa, Ukraine, in a peaceful late August. The city is built from OpenStreetMap data: you walk your own street, haggle at Privoz, take the tram to the sea.

**Play it:** <https://ivanbashkirov.com/odessa/>

![Title screen: the Potemkin Stairs and the old centre](docs/img/title.jpg)
![Privoz market](docs/img/privoz.jpg)

## Run it locally

You need Node (built with 26) and pnpm (10).

```bash
pnpm install
```

```bash
pnpm dev
```

Then open <http://localhost:5173/>. The generated city data is committed under `public/data`, so nothing else has to be built first. It makes the repository large (about 370 MB of data); `git clone --single-branch` skips the deployed build on the `gh-pages` branch.

Useful address parameters: `?spawn=46.469,30.7335,140` starts you at a latitude, longitude and heading; `?t=18.5` sets the hour; `?lang=uk` (or `ru`, `en`) sets the language; `?q=low|medium|high` sets the quality.

## What is where

| Path | What it holds |
|---|---|
| `src/core` | engine: boot, loop, renderer, services shared by every system |
| `src/systems/<name>` | one folder per layer of the world (roads, buildings, people, transit, sea, …), loaded with fault isolation |
| `src/landmarks/<name>` | hand-modelled places (Opera, Potemkin Stairs, port, …) |
| `tools/pipeline/<name>` | offline steps that turn map data into the files in `public/data/<name>` |
| `assets-src` | scripts that generate models (three.js and Blender) |
| `tools/shot.ts` | headless screenshot and benchmark tool (`pnpm -s shot …`); its options are documented at the top of the file |
| `tools/deploy` | production build and publishing |
| `docs` | architecture, art direction, the city bible, and each system's published API |

Start with `docs/ARCHITECTURE.md`, `docs/STYLE.md` and `docs/ODESSA.md`. `CLAUDE.md` holds the working rules the project was built under; they are worth reading whether or not you use an AI assistant.

## Rebuilding the city data

Only needed if you change a pipeline. The raw inputs are not committed:

```bash
pnpm fetch:osm
```

That downloads the OpenStreetMap extract into `data/raw`. Each pipeline is then run on its own, for example `pnpm exec tsx tools/pipeline/roads/build.ts`; the terrain pipeline fetches its own elevation tiles.

## Contributing

Pull requests against `main` are welcome. A few things that matter here:

- Everything is authored in code or derived from the map data. No downloaded models, photographs, textures, audio or fonts.
- The world is deterministic: no `Math.random()` for anything that shapes the city.
- In-world signs follow reality (Ukrainian, as in OpenStreetMap); people speak the way Odesa speaks. Humour is warm, never mocking. No war imagery.
- Look at your change in the game, at eye level, before sending it. A screenshot in the pull request helps.

## Deployment

`main` is the source. The built game lives on the `gh-pages` branch, which GitHub Pages serves at `ivanbashkirov.com/odessa/`. `tools/deploy/publish.sh` builds, tests and pushes that branch; merging to `main` does not deploy by itself.

## Credits and licences

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the Open Database Licence. The files in `public/data` are derived from it and carry the same terms.
- Terrain heights: Mapzen Terrain Tiles (SRTM, courtesy of NASA and the U.S. Geological Survey; GMTED2010; ETOPO1, NOAA).
- Built with [three.js](https://threejs.org/). Typefaces come from the `@fontsource` packages and keep their own licences.
- The game's own code and artwork: no licence has been chosen yet, so for now all rights are reserved.
