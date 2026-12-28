# Art direction — «Південне світло» (Southern Light)

**One sentence:** a real city, truthfully proportioned and truthfully lit, painted with a slightly simplified brush — an architect's maquette of Odessa that has come alive in late-August evening light.

It must read as *realistic* at a glance (correct scale, correct materials, physically plausible sun, shadows, haze and water), while every surface is authored rather than photographed, so people, cars and buildings sit in one consistent world and nothing falls into the uncanny valley.

## Pillars

1. **Truth of form.** Real footprints, real heights, real street widths, real proportions (a storey in the historic centre is 4–4.5 m, in a khrushchyovka 2.7 m). Ornament is real ornament — cornices, pilasters, rustication, wrought-iron balconies, window surrounds — modelled as chunky readable geometry, not noise.
2. **Light is the hero.** Warm low sun (≈ 3500–4500 K at golden hour), long soft shadows, cool turquoise-blue fill in shade from the sky and the sea, soft sea haze that swallows the distance. Default time is **18:40 in late August**. Nights are warm sodium-orange lamps, lit windows in many colours of curtain, a dark sea with lighthouse and ship lights.
3. **Shabby elegance.** Odessa is beautiful and a little crumbling. Plaster washes fade and patch; limestone (*ракушняк*) shows where plaster has fallen; balconies are glazed by their owners, each differently; asphalt is patched; wires cross the street. Weathering is restrained and painterly — stains, not grime simulators.
4. **Matte, painterly materials.** No photo textures. Procedural textures with hand-painted character: visible but soft brush variation, low-contrast normal maps, roughness mostly 0.7–0.95. Glass, water, car paint, wet cobbles and polished brass are the only glossy things, which makes them sing.
5. **Green canopy, blue horizon.** Streets are tunnels of plane trees (*платаны*) and acacias with dappled light on the pavement. At the end of many streets there is the sea.
6. **People are figures, not mannequins.** Realistic proportions (≈ 7.5 heads), smooth simplified forms, clothes and posture carry the character. Faces are minimal: planes for brow, nose, chin; small dark eyes at most. No texture-mapped faces. Think beautifully sculpted scale figures in an architectural model — then give them life through motion and behaviour.

## Palette (sRGB)

| Use | Colours |
|---|---|
| Limestone / *ракушняк* | `#E8DCC0` `#D8C9A3` `#CDBB93` |
| Plaster washes (historic centre) | ochre `#D9B26A`, straw `#E6CF8E`, cream `#EFE4C8`, terracotta-pink `#D9A08B`, dusty rose `#C98F86`, pistachio `#B9C9A3`, sea-grey-blue `#A9BBC9`, pale turquoise `#A8CFC7`, warm white `#F3EEE2` |
| Stucco trim | `#F3EEE2` `#E9E2D0` |
| Roofs | oxide red tin `#8E4B3A`, faded red `#A7604B`, zinc grey `#8C9196`, green-painted tin `#5F7F6A`, grey slate/*шифер* `#9A9A92` |
| Soviet blocks | silicate brick `#D8D3C6`, panel grey `#BEBBB2`, panel cream `#D6CDB6`, blue mosaic tile `#7FA6C2`, loggia infill ochre/brown/sky blue |
| Ironwork, lamp posts | near-black green `#22302B`, black `#1D1F21` |
| Asphalt | `#4A4B4E` patched with `#3A3B3E` / `#5A5A5C` |
| Cobbles / *брусчатка* | basalt `#4F5257`, granite pinkish `#7C7570` |
| Old lava-stone pavement slabs | `#5B5E63` (large dark-grey slabs, Italian lava stone — iconic in the centre) |
| Pavement tiles (ФЭМ) | `#B6AFA2` `#A39C90`, some red `#A8695B` |
| Plane tree bark | mottled `#B8B39A` / `#7F8A6B` / `#D9D4BE`; foliage `#6E8B4E` `#7FA05A` `#56773F` |
| Acacia foliage | lighter, feathery `#8FAE62`; blossom (May) cream-white |
| Sea | deep `#1F5E7A`, mid `#2E86A0`, shallows over sand `#5FBFC0`, foam `#F2F6F2` |
| Sand | `#E3CFA0`; wet sand `#BFA87A`; clay cliffs `#C9A26B` → `#A9794C` |
| Sky | golden hour: horizon `#F6D7A8` → zenith `#5F8FC4`; noon: `#BFDDF4` → `#3F7FCB` |
| Tram | Odessa trams are **red with cream** (Tatra T3) — `#B8322A` + `#EDE3C8`; newer ones white-blue-yellow |
| Marshrutka | yellow `#E2B93B` or white, route number card in the windscreen |
| Signage enamel | street plates white on deep blue `#1F4E8C`; house numbers white on blue |

Saturation rule: sunlit plaster may be warm and saturated; everything in shadow drifts cool. Avoid pure white, pure black and neon. Avoid grey-on-grey: every grey leans warm or cool.

## Materials

- Every material is `MeshStandardMaterial` (or `MeshLambertMaterial` for far LODs) passed through `ctx.gfx.prepMaterial()`. Extend with `onBeforeCompile` rather than raw `ShaderMaterial`, so fog, shadows and lighting stay consistent.
- Tileable textures come from the shared library `ctx.gfx.tex(name)` (catalogue in `docs/contracts/textures.md`). Prefer **white-based textures multiplied by vertex/instance colour** so one texture serves many paint colours.
- Vertex colours carry tint + baked ambient occlusion (darken under cornices, balconies, at the ground line). Cheap AO baked into vertex colour is the single biggest win for the painted look.
- Texel density near the player ≈ 256 px/m is plenty; the painterly look forgives softness but not stretching or visible tiling — break repetition with macro variation (world-space low-frequency tint).

## Scale & proportion cheat-sheet

- Door 2.1–2.4 m (historic entrance portals 3–3.5 m). Kerb 0.15 m. Sidewalk in the centre 4–7 m wide with a tree every 7–9 m in a square pit at the kerb edge.
- Historic centre storey 4.0–4.5 m, windows tall (≈ 1.1 × 2.2 m), parapet/cornice 0.6–1 m, plinth 0.6–1.2 m. Typical block 2–4 storeys; carriage arch (*подворотня*) 2.8 m wide × 3.5 m high into the courtyard.
- Stalinka storey 3.2–3.5 m. Khrushchyovka 2.7 m × 5 floors, no lift, entrance canopies, balconies 0.8 m deep. Panel nine-storey 2.8 m × 9; sixteen-storey 2.8 m × 16.
- Private-sector house: 1 floor, 3 m to eaves, gabled slate roof, fence 1.8–2 m with a metal gate.
- Tram track gauge in Odessa: **1524 mm**. Tram T3 ≈ 14 × 2.5 × 3.05 m. Zhiguli sedan ≈ 4.1 × 1.6 × 1.4 m. Marshrutka (Bogdan/Ruta class) ≈ 7.2 × 2.3 × 2.8 m.
- Person 1.60–1.85 m; eye height 1.6 m.

## Night

`ctx.time.night` (0…1) drives everything. Windows: ~55 % lit at 21:00 falling to ~10 % at 02:00, warm (2700 K) with occasional cold TV-blue and green/pink curtains; stairwell windows a dim greenish-white. Street lamps sodium `#FFB46B`, newer LED lamps cold white on big avenues. Shop signs glow modestly. The sea is nearly black with a moon path.

## What to avoid

- Flat untextured boxes, uniform window grids with no variation, empty streets, floating objects, z-fighting, pop-in near the player.
- Cartoon exaggeration, low-poly "toy" look, cel shading, outlines.
- Photoreal humans or photo billboards.
- Text that is not real: every sign should say something a real Odessa sign would say, in the right language and typeface era.
