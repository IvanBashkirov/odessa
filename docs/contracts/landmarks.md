# Landmarks contract

System `src/systems/landmarks` (order 60). Discovers `src/landmarks/*/manifest.json` + `index.ts` (lazy; in dev the list is read live from disk and re-read every 5 s), builds what is near `ctx.focus`, removes what is far. Folders starting with `_` are ignored. No registration needed: create the folder, reload.

## For world layers

```ts
import type { LandmarksApi } from '@/systems/landmarks/api';
const lm = ctx.use<LandmarksApi>('landmarks');           // may be undefined; available from init of any system with order > 60
lm?.suppressed.has('w123')                                // OSM way/relation/node keys: w123 r45 n67
lm?.isSuppressed('way', 123)
lm?.cleared('vegetation', x, z)                           // buildings | vegetation | props | roads | vehicles | infra | people
lm?.list, lm?.get('duma')?.state                          // idle | loading | ready | failed
```
Bus: `landmark:ready {id}`, `landmark:unloaded {id}`. Pipelines: `public/data/landmarks/zones.json` (`{landmarks:[{id,name,x,z,radius}], clear:{layer:[{landmark,ring}]}}`, world metres) and `suppress.json` (`{suppressed:["w1",…], byLandmark}`).

Scripts (run from the project root):
```
pnpm exec tsx src/systems/landmarks/write-zones.ts                                   # after editing any manifest
pnpm exec tsx src/systems/landmarks/extract-osm.ts --near 46.488,30.741,120 --grep building   # what is around here?
pnpm exec tsx src/systems/landmarks/extract-osm.ts <landmark-id> w123 r45 n67       # -> src/landmarks/<id>/osm.json (world metres)
```

## Manifest

`id` (= folder), `name`, `lat`, `lon`, `radius`, `suppressOsm:[{type,id}]`, `loadDistance` (default 1500 m), `lowDistance` (default 400; `object` → `low` beyond radius + lowDistance), `clear:{layer:[[[lat,lon],…]]}` (`"*"` = every layer).

`build(ctx)` runs after terrain and textures are ready (8 s timeout) and again if terrain is replaced, so sample heights inside `build`. The system adds `object`/`low` to the scene, registers `collision` under group `landmark:<id>`, calls `update(dt, ctx)` only while loaded, and `dispose()` on unload. Exceptions are contained. Two builds run in parallel at most.

Debug: `--query "landmarks=duma,duke"` builds only those ids, `nolandmarks=…` skips some. `window.__odessa.use('landmarks').list` in `--eval`.

## Shadows and draw cost (`thrift.ts`): done by the loader for every landmark

Build as you like, mark `castShadow` as usual. Right after `build()` a worker takes over; the landmark enters the scene only when it is merged, compiled and uploaded (see Arrival):

- **Merging.** Everything still that shares a material (and receiveShadow / renderOrder / layers / attribute set) becomes ONE multi-draw object: small parts are welded into 28 m cells, repeated parts of 150+ triangles stay single copies; each entry is culled on its own. A landmark ends up with 10 to 40 scene objects however many meshes you build. Carried: vertex colour, `instanceColor` of an `InstancedMesh`, uv, normals, material hooks (`onBeforeCompile`) that change only the fragment shader. NOT carried, so left exactly as you built it: `moving` / `dynamic`, skinned or morphed meshes, BatchedMesh, transparent materials, ShaderMaterial, a hook that changes the VERTEX shader without handling `USE_BATCHING`, own `onBeforeRender`, extra attributes, material arrays / groups, meshes with children, alpha-tested casters, and a landmark whose root is itself a Mesh. Those cost one object each: keep them few.
- **Distance.** From 18 / 42 / 95 / 280 m an entry uses a coarser index list (5 / 12 / 30 / 80 cm clusters). Up close nothing changes; `low` versions are never simplified.
- **Shadows.** All casters of a landmark are welded into one or two invisible stand-ins with three levels: 4 cm for the 18 m cascade, 15 cm for 62 m, 60 cm for 200 / 520 m; casters farther than 18 m / 70 m from the eye drop one level. The merged meshes themselves do not cast.
- **Out of sight, out of the scene.** Only one of `object` / `low` is in the scene graph at a time. For a camera in the street (less than 6 m up, 500 m from any water) a landmark leaves it altogether beyond radius + 60 x its height (250 to 2500 m). So `object.parent` may be null: use `matrixWorld` of your own frame, not the scene.

- **Moving parts.** Your nodes are never frozen and empty groups are kept. For its first 30 updates (0.5 s or more) the loader compares every node's matrix; whatever moved is left out of the merge with a warning `[landmarks] <id>:<node> moves by itself`. Motion that starts later, or only when the player does something, cannot be seen then: mark it `moving`.
- **Arrival.** Built → merged → shaders compiled (`post.warm`) and resolved, one program per frame → buffers sent in 1 MB pieces, about 3 MB per frame → added to the scene. Loading starts by distance to where the player is or will be in 20 s. Everything within 600 m of the start is in before the world first settles. What the loader cannot spread is your own `build()`: more than about 30 ms without an `await` is a dropped frame for somebody in a tram, so `await` a timer between big parts.
- **Sculptures.** `sculpt()` figures are read from `public/assets/models/landmarks-sculpt.bin.gz`, found by a hash of the figure. A new or changed figure still works (carved live, 50 to 300 ms) until `data/work/primorsky/sculpt-pack.sh` rebuilds the file.

Marks, on a mesh or any parent, set inside `build()`:

| `userData` | meaning |
|---|---|
| `shadow: 'proxy'` | exists only to cast: baked into all levels, then hidden (a `colorWrite: false` material does the same) |
| `shadow: 'near'` | casts only within about 70 m (ornament, railings) |
| `shadow: 'none'` | never casts |
| `shadowLevels` | bit mask for special cases: 1 = 4 cm level, 2 = 15 cm, 4 = 60 cm. Privoz: posts and trusses 1, the simple far building 7 |
| `moving: true` (or `dynamic: true`) | **required for anything whose matrix, instances or vertices change after `build()`**; it is left exactly as built. `frustumCulled = false` and `DynamicDrawUsage` imply it |

After the bake the original static meshes are gone, so do not keep references to them and change them later (their materials stay the same objects: uniforms and emissive changes work). `?nothrift=1` switches all of it off for comparison. A landmark that casts nothing logs one warning.

In dev every landmark is scanned once for NaN / Infinity in positions, normals and instance matrices: `[landmarks] NaN in <landmark>:<mesh>`, total in `ctx.use('landmarks').nan`. Read glTF attributes through `getX` or a stride: the raw array of an interleaved buffer also holds packed colours, which look like NaN.

## Complete minimal example

`src/landmarks/rotunda/manifest.json`
```json
{ "id": "rotunda", "name": "Ротонда", "lat": 46.4881, "lon": 30.7409, "radius": 12, "suppressOsm": [{ "type": "way", "id": 123 }],
  "clear": { "vegetation": [[[46.4882,30.7408],[46.4882,30.7410],[46.4880,30.7410],[46.4880,30.7408]]] } }
```
`src/landmarks/rotunda/index.ts`
```ts
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { Frame, Mason, column, entablature, disposeTree, placement, type LandmarkModule } from '@/systems/landmarks/kit';

const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const f0 = Frame.geo(46.4881, 30.7409, 180);                       // front faces south
    const f = new Frame(f0.x, ctx.terrain.heightAt(f0.x, f0.z), f0.z, 180);
    const b = new Mason('stone', 0xe8dcc0), ring: number[] = [], spots: THREE.Matrix4[] = [];
    for (let i = 0; i < 48; i++) { const a = -(i / 48) * Math.PI * 2; ring.push(Math.cos(a) * 4, -Math.sin(a) * 4); }
    b.grounded(0, 1.5, 0.6, () => b.prism(ring.map((v) => v * 1.15), -1, 0.4));
    entablature(b, ring, 5.4, { h: 1, closed: true, dentils: true });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; spots.push(placement({ x: Math.sin(a) * 3.8, y: 0.4, z: Math.cos(a) * 3.8 })); }
    const object = new THREE.Group();
    object.add(b.build(ctx, { frame: f, name: 'rotunda' }));
    const c = new Mason('stone', 0xe8dcc0); column(c, 'corinthian', { H: 5, flutes: 20 });
    object.add(c.buildInstanced(ctx, spots, { frame: f, name: 'rotunda-columns' }));
    return {
      object,
      collision: { statics: spots.map((m) => f.circle(m.elements[12], m.elements[14], 0.35, 0, 5.5)), surfaces: [f.surface(ring.map((v) => v * 1.15), 0.4)] },
      dispose: () => disposeTree(object),
    };
  },
};
export default mod;
```

## The kit (`@/systems/landmarks/kit`)

**Frame** — local space of a building: `+Z` = the way the front faces (compass heading), `+X` = to the right of someone looking at the front, `+Y` up. `Frame.geo(lat,lon,heading,y)`, `new Frame(x,y,z,heading)`, `Frame.edge(ax,az,bx,bz,inside,y)` (frame + `.length` for one footprint edge), `toWorld/toLocal/ring/ringLocal`, collision helpers in local metres: `rect poly circle segment surface(ring, h | (lx,lz)=>h)`.

**Mason** — merged geometry builder; one mesh per material name. State: `mat(name,color)`, `color(hex,mul)`, `at({x,y,z,ry,rx,rz,s,sx…}|Matrix4, fn)`, `grounded(y0,h,min,fn)` (contact AO), `shade(fn, body)`. Shapes: `box(x0,y0,z0,x1,y1,z1,skip)`, `block(cx,y0,cz,w,h,d,bevel)`, `prism(ring,y0,y1,{holes,top,bottom,topH})`, `cap`, `quad` (CCW from outside), `grid(rows)` smooth surface, `lathe([[r,y]…],segs)`, `sweep(profile,path,y,{closed,flip})` mouldings with mitres, `tube(points,radii)`, `bar(a,b,w)`, `ellipsoid`, `geometry(threeGeometry)`, `wall(x0,x1,y0,y1,z,openings,depth)` with rectangular/arched openings. Output: `build(ctx,{frame,name,shadow})`, `buildInstanced(ctx, matrices, {frame})`, `triangles`. UVs are in metres and automatic. Sweep outward side = `(dz,-dx)`: walking toward −x puts the moulding on the +z front; a ring with positive `ringArea` gets it outside (`osm.json` outers are positive).

**Materials** — `MATERIALS` (plaster, stone = smooth stucco/carved stone, ashlar = limestone courses, granite polished marble paving tiles lava sett bronze iron steel gold brass tin wood paint concrete glass lampglass clearglass), shared by all landmarks; `defineMaterial(name, def)` for new ones; `landmarkMaterial(ctx,name).mat` for your own meshes. For `glass` the vertex colour is the light in the room at night (0 = dark); `lampglass` glows with `uNight`.

**Classical** — `column(b, 'tuscan'|'doric'|'ionic'|'corinthian', {H,D,flutes,pilaster,depth})` with entasis, `capital`, `entablature(b,path,y,{h,proj,dentils,modillions,closed,flip})`, `pediment(b,y,z,w,h,depth,{t,proj,roof,dentils})`, `PROFILES`, `curve`, `balustrade(...)` (returns baluster matrices → instance `baluster`), `windowFill(b,opening,z,{head,keystone,rows,cols,lit,rng,door})`, `rustication`, `stairFlight`, `castIronLamp(b,{globes,h})` (returns globe centres for the `lights` service), `alongPath`.

**Sculpt** — statues as blended signed-distance fields: `S.limb/ellipsoid/loft/box/union/cut/relief/move`, `folds(amp,freq,twist,y0,y1)` for drapery, `head(c,scale,{hair,beard,whiskers,turn})`, then `sculpt(b, field, {min,max}, cell)`. Use 0.02–0.03 m cells for a 2 m figure (≈ 10–25k triangles), 0.06+ for the `low` version.

`disposeTree(obj)` frees geometry (materials are shared — do not dispose them). `stats(obj)` → `{tris, calls}`.
