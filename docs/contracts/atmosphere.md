# Atmosphere contract (light, sky, fog, post, lamps)

Types: `src/systems/atmosphere/api.ts`. Services: `time`, `gfx`, `lights`, `sky`, `post`.
**Include `atmosphere,post` in every `--sys` list** (`--sys atmosphere,post,terrain,roads,you`), or you are judging your work under the fallback light. Default time 18:40; also shoot `--t 12`, `--t 20.25`, `--t 23`.

## Materials — `ctx.gfx.prepMaterial(m)`
- Call once on every material, before first render, on any type. It never replaces your `onBeforeCompile`; order does not matter.
- Built-in materials (Standard/Physical/Lambert/Phong/Basic/Points/Line/Sprite) get cascaded sun shadows, sky ambient and aerial perspective from globally patched shader chunks. In your `onBeforeCompile` **keep** `#include <lights_fragment_begin>`, `<lights_fragment_maps>`, `<fog_*>`, `<shadowmap_*>` (you may insert code before/after them).
- **Do not add any DirectionalLight, HemisphereLight, AmbientLight or PointLight/SpotLight** to the scene. Adding a light recompiles every shader in the game and breaks the cascades. Use the `lights` service.
- Near-LOD meshes: `castShadow`/`receiveShadow = true`. Far LODs: `castShadow = false`, `receiveShadow = true` is fine. Small things (< 0.3 m) should not cast.
- Ambient light depends on the normal: up-facing = sky (nearly neutral; do not pre-compensate textures for blue shade), facing the sun azimuth = warm, down-facing = ground bounce. Baked AO in vertex colours works well with it.
- Shadow casting is the largest cost in the city (far cascades redraw 2–3 M triangles). Cast from low LODs or simple proxies beyond ~60 m.
- `scene.environment` supplies *specular only* (glass, paint, brass). For good windows: roughness 0.05–0.15, metalness 0, dark colour; car paint: roughness 0.25–0.4.

## Radiance units
Everything is **pre-exposed**: exposure is folded into sun, sky and ambient, never into the camera. An emissive of 1.0 therefore looks the same at any hour: 0.3 dim, 1 ≈ bright, 2–4 glows with bloom. Lit windows 0.5–1.2, shop signs 1–2, lamp glass 4–8, traffic lights 3–5.

## Night
- `ctx.time.night` / `gfx.uniforms.uNight` 0→1 between sun elevation 0° and −7°. Emissives must be ~0 by day: multiply by `uNight` in your shader, or `lights.nightEmissive(material, nightIntensity, dayIntensity = 0)`.
- `ctx.time.sunDir` switches to the moon while the sun is below the horizon. The true sun is `ctx.use('sky').sun`.

## Lamps — `lights` service (`await ctx.when<LightsApi>('lights')`)
```ts
lights.addGroup('infra:12_-4', [{ x, y, z, color: 0xffb46b, range: 22, intensity: 1, kind: 'street' }]);
lights.removeGroup('infra:12_-4');
const l = lights.dynamic({ color: new THREE.Color(0xfff1d0), range: 45, cone: 0.42, intensity: 0 }); // headlights
l.position.set(...); l.direction.set(...); l.intensity = 1; l.remove();
```
x,y,z is the lantern itself. You do not need ground pools, halos or real lights: every lamp lights whatever is really around it (walls, trees, people, road). Thousands per view are fine.

| `kind` | light | default size / range / intensity | in use by |
|---|---|---|---|
| `street` (default) | mostly downward, glow | 1.5 / 22 / 1 | infra, beach, port |
| `bulb` | all round, glow | 0.9 / 14 / 0.8 | infra globes, landmarks, market, courtyards |
| `sign` | soft spill, small glow | 0.6 / 10 / 0.7 | landmarks, infra floodlights |
| `shop` | soft spill, small glow | 0.5 / 9 / 0.7 | props |
| `facade` | soft spill, no visible glow | 0.01 / 16 / 0.9 | landmarks |
| `glow` | sprite only, no light (range may be 0) | 1.2 / 0 / 1 | everyone |

- An unknown kind becomes `bulb`; a missing colour becomes warm 0xffc88c. Lamps with a non-finite position, size, range or intensity, zero intensity, or zero range (except `glow`) are dropped. Each problem is named once per system as `[lights] ...` in the console.
- **`role` and `led` override `color`**: `led: true` = 0xf0f3f6 (neutral-cool, about 4500 K as seen by a night-adapted eye). Otherwise `arterial`, `street`, `lane` = sodium 0xff9836 (about 2100 K); `heritage`, `park`, `yard`, `entrance` = warm white 0xffc283 (about 2700 K). Without `role` and `led` your `color` is used.
- `?trace=1`: `debug.lampCost()` returns ms per lamp pass and the lamps in it by system.

## Depth rules (reversed-Z, 32-bit float)
Precision is ~1e-7 relative: at 1 km surfaces 1 mm apart separate; the limit in practice is geometry, not depth.
- Coplanar overlays: lift **≥ 1 cm** near, and add `polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1` per layer (terrain 0, road −1, marking −2, decal −3). Use the ordinary sign convention; three flips it.
- Two different triangulations of the same slope still intersect whatever the depth buffer: lift by the triangulation error (3–6 cm for road on terrain) or cut the lower surface.
- Never write `gl_FragDepth`, never assume near = 0 / far = 1 in a shader: under reversed-Z **1 is near and 0 is far**.
- Do not change `camera.near/far`.

## Custom ShaderMaterial
Prefer `onBeforeCompile` on Standard/Lambert. If you must: set `fog: true`, include `<fog_pars_vertex>`, `<fog_vertex>` (needs `mvPosition`), `<fog_pars_fragment>`, `<fog_fragment>`, then call `prepMaterial` (adds the uniforms). Output **linear HDR**; do not include `<tonemapping_fragment>` tricks of your own. For sky colour in water: `ctx.use('sky').glsl` + `.uniforms` → `vec3 atmoSky(vec3 worldDir)`.

## Thin things (wires, rails)
Scene is MSAA ×4 on high. Lines thinner than a pixel still shimmer: widen them in the vertex shader to ≥ 1 px and fade alpha by the ratio.

## Quality tiers
| | low | medium | high | ultra |
|---|---|---|---|---|
| pixel ratio (core) | 1 | 1 | 1.5 | 2 |
| shadow cascades (radius m) | 1: 45 | 2: 22, 130 | 3: 20, 95, 420 | 4: 20, 75, 260, 900 |
| map size | 1024 | 1024 | 2048 | 3072 |
| refresh every n frames | 2 | 1, 6 | 1, 3, 32 | 1, 2, 8, 16 |
| shadow filter (bilinear taps) | 1 | 4 | 4 | 9 |
| normal offset at grazing light, per cascade (m) | 0.12 | 0.12, 0.60 | 0.07, 0.22, 0.96 | 0.07, 0.16, 0.51, 1.72 |
| constant depth bias, per cascade (m) | 0.045 | 0.027, 0.112 | 0.018, 0.047, 0.174 | 0.015, 0.030, 0.078, 0.244 |
| edges | FXAA | MSAA 2 + FXAA | MSAA 4 | MSAA 4 |
| AO (half resolution, to 220 m) | none | 1 x 4 | 1 x 6 | 3 x 6 |
| bloom levels | none | 4 | 5 | 6 |
| sun shafts | yes | yes | yes | yes |
| real lights at nearest lamps | 0 | 0 | 4 | 4 |

The grade, sky, haze and deferred lamps are the same on every tier. `settings.shadows` is false on low, but one cascade still runs: keep `castShadow` on your cheap proxies there.

## Shadow bias
- The receiver is moved along its normal by *filter reach x sin(angle between normal and light)*, plus a small slope-scaled step toward the light. Nothing for you to set: do not add your own bias or sink casters to hide acne.
- It uses `transformedNormal` from the vertex shader, so geometry **without a `normal` attribute** works as long as you write `objectNormal` in `<beginnormal_vertex>`. If the vertex normal is zero, the point moves toward the light by twice the reach.

## Soft far shadows
- On medium and up, in cascades with texels under 12 cm (medium: to about 22 m; high: 95 m; ultra: 75 m), a caster several metres from the surface gets a soft round edge (4 to 22 cm radius) and a close caster keeps a crisp one. It goes by distance, for every caster, not only leaves. Nothing to set.
- A material can skip it with `#define ATMO_SHADOW_NDL -2.0` before `<shadowmap_pars_fragment>`.
- `?trace=1`: `debug.cascades.test.soft = false; debug.cascades.refreshAll()` shows the old filter.

## Carriage arches
Ambient light and reflections fade inside the 4 nearest carriage passages (`buildings.passagesNear`), by distance from each mouth. It works on every built-in lit material without any flag. A custom shader that lights itself: `atmoAmbient(n) * atmoOpenSky(worldPos)`. A passage missing from `passagesNear` stays bright.

## Time, weather, photo mode
- Default 18:40 on 25 August: sun 11° up at azimuth 274° (west, behind the city). Sunrise 06:09, sunset 19:48. Never bake a light direction; read `ctx.time.sunDir`.
- `ctx.use('sky').setWeather('clear' | 'hazy' | 'overcast' | 'storm', seconds)`; `sky.weather.rain/wind/cloud` are there to read. `?weather=storm` in the URL.
- `ctx.use('post')`: `dof {enabled, focus, aperture}`, `exposureBias`, `vignette`, `saturation`, `warmth`, `bloom`, `grain`. The golden-hour warmth is added on top of `warmth`.
- `?atmodebug=1` shows a test street (use with `--sys atmosphere,post`).

## Lamp light on surfaces
- The eye adapts to the lamp: light on surfaces is moved 12 % toward white (15 % for moving lights). Pass true lamp colours.
- Foliage is recognised by its colour (green, little blue): it takes lamp light as dim green-gold that falls off quickly. Keep night leaf albedo realistic; no extra darkening or lift is needed.
- Light stops growing closer than about 2.6 m and clusters of bulbs saturate gently, so a person under a lantern keeps the colours of their clothes.

## AO and thin blades
AO is computed from the half-resolution depth buffer, so it takes grass blades for walls and blackens them. Blade and leaf-litter materials should set `depthWrite: false` (terrain's grass does).

## AO and thin things
Within about 10 m, ribs, canes and rails no longer darken the surface behind them: if a farther sample is back on that surface, the occluder counts as thin.

## AO and water
No ambient occlusion on open water: up-facing surfaces between y = -2.5 and about y = 0.8 + 1.1 x `sea.state` are skipped, and everything in that band beyond 45 m. No flag needed. Decks and quays above 2 m are unaffected. Inland ponds at other levels are not excluded.

## Who draws what: `__odessa.debug.cost()`
- Renders one frame with every shadow cascade forced and books each real GL draw (after culling, instances and multi-draw included) to a system. Returns `{ rows, total, every, unknown, text }`; `?cost=1` also prints the table once the world has settled.
- `avg/frame` = main + each cascade / its refresh interval.
- Attribution: nearest ancestor with `userData.system`, else a group name equal to the system name or starting with `<system>:` / `<system>-`, else (only with `?cost=1`) the system whose code called `scene.add`, else `unknown`. **Name your root group after your system.**
- A mesh whose bounding sphere touches a cascade is drawn whole into it: split large merged casters into cells.

## No first-use hitch: `post.warm(object)`
The first draw with a new shader blocks the frame for 50-200 ms. Everything loaded when the world first settles is compiled behind the title screen. For anything streamed in later: `await ctx.use<PostApi>('post')?.warm(object); scene.add(object);` It compiles the material and its shadow variant on the driver's threads. It does not upload geometry: add big groups in parts over several frames.

## Slow-frame trace: `?trace=1`
`debug.trace.reset()`, then `debug.trace.report(limitMs = 40)`: for each slow frame, ms per system, time blocked in GL uploads / shader links (with the size of the culprit), cascades refreshed, new programs, objects added, heap change. `debug.postSkip`, `debug.postSamples(n)` and `debug.shadowCfg({...})` switch passes for A/B timing. A 20 s walk along Deribasivska:
```
pnpm -s shot --bench --at deribasivska --alt 1.7 --heading 278 --query "trace=1&dyn=0" --out shots/x/walk.png --eval "
const c=ctx.camera.position,h=278/57.2958,P=[-20,120].map(d=>[c.x+Math.sin(h)*d,c.z-Math.cos(h)*d]);
return ctx.debug.trace.walk(P,20)"
```
