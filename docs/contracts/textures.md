# `textures` — material library, world text, decals

Service `textures` (order 10, available to every later system in `init`). Types: `src/systems/textures/api.ts`.
Everything is painted at run time, on the GPU, deterministic. Nothing blocks: `get`, `text`, `decal` return at once and the pixels arrive a few frames later (until then: the set's mean colour). `ctx.busy` is held meanwhile, so screenshots wait.

```ts
import type { TexturesApi } from '@/systems/textures/api';
const T = ctx.use<TexturesApi>('textures');           // may be undefined with --sys; ctx.gfx.tex(name) never is
```

## 1. Tileable sets

```ts
// shortest: map + normal + roughness wired, macro variation, tint mask where the set has one
const wall = ctx.gfx.prepMaterial(T.material('plaster', { vertexColors: true }));

// by hand
const s = ctx.gfx.tex('limestone_blocks');
const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: 1 });
ctx.gfx.prepMaterial(T.painterly(m, { macro: 1 }));    // painterly BEFORE prepMaterial
```

- **UV = metres / repeatMeters.** Walls: u along the wall, **v up**. Roofs: v up the slope. Setts: u across the road, courses run along u. Bark: v along the trunk. Do not use `texture.repeat`; scale UVs.
- Sets are shared: never dispose them. `clone()` works but costs a uniform, UVs are better.
- **Tintable** sets are near-white: multiply with `material.color`, vertex colour or instance colour from the STYLE palette. The others carry their own colour; vertex colour is still right for AO and ±10 % variation.
- **tint mask** sets hold paint coverage in alpha (1 = paint, 0 = bare stone / rust / grout / wood). `T.material()` applies it by itself; for your own material call `T.painterly(m, { tintMask: true })`. Without it the tint simply covers everything.
- **cut-out**: alpha is coverage, use `alphaTest: 0.45`, or ignore alpha for solid blobs.
- **water** (`mud_puddles`): alpha 1 = standing water; roughness is already near-mirror there.
- `roughnessMap` is packed: R = cavity AO, G = roughness, B = metalness. It can double as `aoMap`.
- `T.painterly(mat, { macro, tintMask, detile })`: world-space warm/cool macro tint (hides tiling); `detile` blends two samples, for large ground areas.
- GPU memory: about 12 MB per 1024 set, 3 MB per 512 set (half resolution at quality `low`). Only request what you draw.
- `T.mean(name)`: average colour (linear) for far LODs. Same numbers in the table below, sRGB.
- Merge by set: one material per name and variant for a whole layer, vary by vertex colour.

<!--MATS-->
### Walls

| name | repeatMeters | px | tintable | alpha | mean | what it is |
|---|---|---|---|---|---|---|
| `plaster` | 4 | 1024 | **yes** | – | `#f1f1f2` | Lime-washed facade plaster: soft trowel sweeps, faded wash, a rare hairline crack. The default historic wall. |
| `plaster_worn` | 4 | 1024 | **yes** | tint mask | `#edece8` | Same plaster, with patches fallen off down to limestone blocks, a grey scratch-coat rim and flaked wash. |
| `limestone_blocks` | 3.2 | 1024 | no | – | `#d7c8a8` | Ракушняк: sawn shell-limestone blocks 0.4×0.2 m, porous, warm cream, thin lime joints. Courtyards, fences, cellars. |
| `whitewash` | 3.2 | 1024 | **yes** | – | `#f3f4f2` | Limestone masonry under many coats of whitewash — courtyard walls, outhouses, tree-high skirts. |
| `stucco_white` | 3 | 512 | **yes** | – | `#f6f4f1` | Fine smooth stucco for cornices, pilasters, window surrounds. Warm white; may be tinted. |
| `stone_rusticated` | 3.2 | 1024 | **yes** | – | `#f1f2f2` | Ground-floor rustication: 0.8×0.4 m blocks with deep V joints, plastered and painted. |
| `brick_red` | 2.08 | 1024 | no | – | `#a5715c` | Red brick, 250×65, lime mortar, header course every seventh row. Factories, Moldavanka, chimneys. |
| `brick_silicate` | 2.08 | 1024 | no | – | `#ccc6b9` | Soviet silicate brick: pale grey-white 250×88, dark thin joints, odd yellowish or pink brick. Khrushchyovkas. |
| `concrete_panel` | 3 | 1024 | **yes** | tint mask | `#e8e7e7` | One Soviet facade panel per repeat (scale UV to the storey): crushed-stone finish, smeared mastic seams at the border. |
| `panel_gravel` | 2 | 512 | **yes** | – | `#ececec` | The crushed-stone panel finish alone, seamless — when the seams are geometry. |
| `concrete` | 3 | 1024 | **yes** | – | `#bcb7ab` | Cast concrete with faint formwork boards, bug holes and water stains. Quays, steps, bases. |
| `tile_mosaic` | 1.92 | 1024 | **yes** | tint mask | `#dededc` | Small Soviet facade tiles 48 mm on concrete: gentle kiln variation, a few missing. Tint blue, ochre, white. |
| `ceramic_tile` | 1.5 | 512 | **yes** | – | `#f3f2ee` | White glazed 150 mm wall tile, grey grout — fish hall at Privoz, dairy halls, stairwells. |
| `corrugated_metal` | 2 | 512 | **yes** | tint mask | `#f1f1f2` | Профнастил: trapezoid ribs along v, painted, rust at laps and screws. Fences, garages, market stalls. |
| `rusty_metal` | 2 | 512 | no | – | `#875d46` | Old sheet iron, rust in layered washes with traces of paint. Gates, garages, port. |
| `wood_planks` | 1.92 | 1024 | **yes** | tint mask | `#ededed` | Painted vertical boards 120 mm, paint peeling to grey wood. Doors, sheds, dacha walls, benches. |
| `wood_raw` | 1.6 | 512 | no | – | `#a08a6e` | Unpainted weathered boards, horizontal. Crates, market tables, scaffolds, piers. |
| `glass_window` | 2 | 512 | **yes** | – | `#6b7b84` | Old window glass: dark cool neutral, very smooth, slightly wavy, dusty toward the edges of cells. Reflective panes. |

### Roofs

| name | repeatMeters | px | tintable | alpha | mean | what it is |
|---|---|---|---|---|---|---|
| `roof_tin` | 2.4 | 1024 | **yes** | tint mask | `#ededee` | Painted sheet-tin roof: standing seams every 0.6 m (along v = up the slope), staggered lap seams, brushed-on paint, rust. |
| `roof_slate_wavy` | 4.5 | 1024 | no | – | `#93938b` | Шифер: wavy asbestos-cement sheets, grey, lichen spots, sheets lapped every 1.5 m (v = up the slope). |
| `roof_tile` | 2.4 | 1024 | no | – | `#ad6a4c` | Interlocking clay tiles, sun-bleached orange-red (v = up the slope). |
| `roof_bitumen` | 6 | 1024 | no | – | `#6a6865` | Flat Soviet roof: bitumen rolls with tarred laps, silvery and black patches, puddle rings. |

### Ground

| name | repeatMeters | px | tintable | alpha | mean | what it is |
|---|---|---|---|---|---|---|
| `asphalt` | 4 | 1024 | no | – | `#585859` | Worn city asphalt, warm-grey, polished aggregate, dust drifts. |
| `asphalt_patched` | 8 | 1024 | no | – | `#585859` | Asphalt with squared repair patches in two ages, tar-sealed edges, crack nets. Side streets, yards. |
| `sett_basalt` | 2.64 | 1024 | no | – | `#5d5e5e` | Брусчатка: straight courses of dark basalt setts ~18×11 cm, domed, sandy joints with moss. Streets with u across the road. |
| `sett_fan` | 2.88 | 1024 | no | – | `#646260` | Small basalt cubes (~9 cm) laid in segmental arcs. Squares, tram streets of the centre. |
| `sett_granite` | 3 | 1024 | no | – | `#827972` | Pinkish-grey granite setts, larger and flatter, speckled. Port descents, bridges, tram beds. |
| `lava_slabs` | 4 | 1024 | no | – | `#696a6b` | The old centre pavement: big dark-grey lava-stone slabs (~0.7×0.5 m), foot-polished, chipped corners, sand in the joints. |
| `paving_tiles` | 2.4 | 1024 | **yes** | – | `#e4e2df` | Modern ФЭМ blocks 200×100, bevelled, slightly uneven. Tint grey-beige or red. |
| `paving_old_square` | 2.4 | 1024 | no | – | `#9e998c` | Soviet 30×30 concrete tiles: heaved, cracked, some sunk or missing, weeds in the joints. Courtyards of every microdistrict. |
| `kerb_granite` | 2 | 512 | no | – | `#97928d` | Grey granite kerb stone, bush-hammered, joints every 1 m along u. |
| `concrete_slabs` | 6 | 1024 | no | – | `#9e9a90` | Concrete road plates 3×1.5 m: tarred joints, cracks, lifting loops, crumbled corners. Garages, port, dacha roads. |
| `dirt` | 3 | 512 | no | – | `#917d5e` | Dry trodden steppe earth, pale brown, small stones, cracks. |
| `dry_grass` | 3 | 1024 | no | – | `#bdae74` | August steppe grass, straw and faded green, earth between. Slopes, waste ground. |
| `grass` | 3 | 1024 | no | – | `#80974f` | Watered city lawn, clumpy warm greens with clover and a few dry blades. |
| `sand` | 3 | 512 | no | – | `#ddc99c` | Dry Black Sea beach sand: footprints softened by wind, shell crumbs. |
| `sand_wet` | 3 | 512 | no | – | `#b29b70` | Wet sand at the waterline: dark, smooth, faint swash lines (run along u), pebbly shell line. |
| `pebbles` | 1.5 | 512 | no | – | `#92887b` | Sea pebbles and shell shingle, mixed warm greys, ochres and white. |
| `clay_cliff` | 8 | 1024 | no | – | `#b89363` | Loess and clay of the sea cliffs: ochre strata along u, rain runnels down v, limestone ledges. |
| `gravel_ballast` | 2 | 512 | no | – | `#726b67` | Crushed-granite track ballast, sharp, rust-dusted. Tram and railway beds. |
| `mud_puddles` | 6 | 1024 | no | water | `#6e5f49` | Rutted yard mud with standing water: alpha = water, near-mirror roughness in the puddles. |

### Nature and misc

| name | repeatMeters | px | tintable | alpha | mean | what it is |
|---|---|---|---|---|---|---|
| `bark_plane` | 1.6 | 512 | no | – | `#b2af95` | Plane tree (платан): mottled camouflage of cream, olive and grey flaking plates. v along the trunk. |
| `bark_acacia` | 1 | 512 | no | – | `#827768` | White acacia (robinia): deep braided furrows, grey-brown. v along the trunk. |
| `bark_generic` | 1 | 512 | **yes** | – | `#9b8c7a` | Neutral ridged bark for chestnuts, lindens, poplars, pines. |
| `leaves_canopy` | 2 | 1024 | **yes** | cut-out | `#c9d1ae` | Dense foliage mass, neutral green-white to tint per species; alpha = leaf coverage for cards (alphaTest 0.5) or ignore it for solid blobs. |
| `ivy` | 2 | 1024 | no | cut-out | `#6b7c3e` | Wild grape / ivy covering a wall: overlapping lobed leaves, some turning red. Courtyard walls. |
| `marble` | 2 | 512 | **yes** | – | `#ebe9e3` | Pale grey-white marble with soft smoky veins. Staircases, columns, plaques. |
| `granite_polished` | 1.5 | 512 | **yes** | – | `#988881` | Polished dark-red/grey speckled granite. Monument plinths, metro-era cladding, graves of heroes. |
| `cast_iron` | 1 | 512 | no | – | `#374740` | Painted cast iron, near-black green, thick paint, soft highlights and rust freckles. Lamps, balconies, fences. |
| `fabric_awning_stripes` | 1.2 | 512 | **yes** | tint mask | `#f2efe8` | Striped awning canvas, 15 cm stripes along v: tint colours one stripe (alpha 1), the other stays off-white. |
| `tarp_blue` | 3 | 1024 | **yes** | – | `#5f8dba` | Market tarpaulin, faded blue woven polyethylene with creases. Privoz, the 7th kilometre. |
| `cardboard` | 1 | 512 | no | – | `#b79163` | Box cardboard, corrugation lines, scuffs, a strip of tape. |
| `rope_net` | 1 | 1024 | no | cut-out | `#829783` | Knotted fishing net 5 cm mesh, greenish cord; alpha = cord (alphaTest ~0.4). |
| `car_paint` | 2 | 512 | **yes** | – | `#f9f9fa` | Neutral car paint with faint orange peel and road dust. Tint per car; glossy. |
| `metal_painted` | 2 | 512 | **yes** | tint mask | `#f3f3f4` | Smooth oil-painted steel: brush marks, small chips. Kiosks, gates, benches, lamp posts, trams. |
<!--/MATS-->

## 2. World text

```ts
const s = T.text('вул. Дерибасівська', 'street_plate');      // cached by (text, style, variant)
const g = T.signGeometry(s, 0.22);                            // 0.22 m high, width = 0.22 * s.aspect, faces +Z, origin centred
new THREE.Mesh(g, T.signMaterial(s));                         // ONE shared material per atlas page: merge quads by s.texture
```

By hand: corners (u0,v0) bottom-left … (u1,v1) top-right; add a white `color` attribute (material has `vertexColors`). Quads are single-sided and need a few cm of offset from the wall. Signs are cut out by alpha test, no sorting. `lit` pages glow with `uNight`; vertex colour scales the glow (black = switched off). `\n` separates the second line. `{ variant: n }` picks a colour scheme; by default it is a stable hash of the text.
Budget: a page is 2048², about 150–250 signs. Request text only for chunks near the player and reuse equal strings.

| style | typical height | use | page |
|---|---|---|---|
| `street_plate` | 0.22–0.30 m (two lines 0.35) | white on blue enamel; `'Приморський бульвар\nPrymorskyi Boulevard'` | sign |
| `house_number` | 0.25–0.30 m | `'12'`, `'27/3'`, `'41\nвул. Пушкінська'` | sign |
| `shop_modern` | 0.6–0.9 m | light box, 10 colour schemes; second line = tagline | lit |
| `shop_soviet` | 0.6–1.2 m | free-standing block letters on rails: ГАСТРОНОМ, АПТЕКА, ХЛІБ | sign, cut out |
| `shop_script` | 0.6–1.0 m | retro script: Кафе, Перукарня | sign, cut out |
| `shop_painted` | 0.5–0.8 m | hand-painted board: Ремонт взуття | sign |
| `route_card` | 0.25–0.35 m | `'5\nАркадія'`, or number only | lit |
| `stop_name` | 0.3–0.4 m | tram / bus stop board | sign |
| `chalk_price` | 0.12–0.25 m | Privoz price tags: `'Бички 120 грн'` (breaks before the number) | sign, cut out |
| `cardboard_sign` | 0.3–0.5 m | marker on cardboard | sign, cut out |
| `plaque` | 0.4–0.7 m | memorial plaque, first line larger, wraps itself | sign |
| `licence_plate` | 0.112 m (aspect 4.64) | `'ВН 4821 АК'` | sign |
| `neon` | 0.6–1.0 m | neon on a dark box | lit |
| `poster` | 0.9–1.8 m (aspect 0.71) | first line large | sign |

## 3. Decals

```ts
const d = T.decal('manhole_odesa');                           // d.width × d.height metres, plus UVs
const g = T.signGeometry(d, d.height, d.width);               // XY plane: rotateX(-Math.PI / 2) for the ground, +v = forward
new THREE.Mesh(g, T.signMaterial(d));                         // blended, no depth write, polygonOffset; still lift 1–2 cm
```

All decals share one page (one draw call per merged chunk). Names (metres, width × height):

`manhole_odesa` `manhole_vodokanal` `manhole_zvyazok` `manhole_old` (0.72²) · `drain_grate` (0.62×0.42) · `zebra_stripe` `zebra_stripe_b` (0.5×4) · `stop_line` (3×0.4) · `lane_dash` (0.12×3) · `arrow_straight` `arrow_left` `arrow_right` `arrow_straight_left` `arrow_straight_right` (1.5×5) · `stop_zigzag` (2.4×8, repeats along v) · `marking_tram` (2.2×3) · `oil_stain_1..3` (1.2²) · `crack_1..3` (2²) · `puddle_1..2` (2.6×1.8, set roughness ≈ 0.05 on your own material) · `graffiti_1..6` (2.4×1) · `graffiti_cat` (0.6²) · `paper_ad_1..6` (0.21×0.29) · `hopscotch` (1.1×3) · `chalk_sun` (1.4×1) · `wall_stain` (1.2×3, top edge under the leak) · `ground_dirt_edge` (2×0.6, repeats along u, dense side at v0) · `leaves_scatter` (1.6²)

## Debug

`pnpm -s shot --out shots/x.png --camw 11.25,293,22,0,0,45 --sys textures --query texdebug=1` shows the gallery; `&tex=plaster,sett_basalt` limits it.
