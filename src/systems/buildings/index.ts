// Buildings: every one of Odessa's 62k footprints, streamed in three levels of detail.
//   near (≈190 m)  real facades, built per family (families/*.ts) in workers
//   mid  (≈800 m)  extruded walls + real roofs, windows from the facade shader
//   far  (horizon) one merged mesh per 2 km tile; chunks that are shown closer are masked out in the vertex shader
import * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch, System } from '@/core/api';
import { ChunkStreamer, type ChunkHandle } from '@/core/streamer';
import { WorkerPool } from '@/core/workers';
import { fetchBin, fetchJson } from '@/core/net';
import { worldChunkRange } from '@/shared/coords';
import { pointInRing } from '@/shared/geom';
import type { AddressIndex, BuildingInfo, BuildingsApi, Sill, YardPassage, YardWall } from './api';
import { samples } from './apron';
import { APRON_LIFT, FAMILIES, FAR_TILE, MESH_CHUNK, TILE, type Apron, type ApronFile, type BuildingsIndex, type TileBuilding, type TileFile } from './format';
import { buildTextureArrays, createMaterials, type BldMaterials } from './materials';
import type { ChunkOut, FacData, Job, ShadowData } from './worker';
import { DrawTracker } from './draw';
import type { BufData } from './kit/buf';
import { SignLayer } from './signs';
import { factsOf, type Facts } from './query';

interface Entry { /** paving strips along its walls */ ap?: Apron[]; rec: TileBuilding; x: number; z: number; ring: Float64Array; info?: BuildingInfo; facts?: Facts }
interface Tile { chunks: Map<string, Entry[]> }
const FULL = 58, NEAR = 190, MID = 680, FAR = 11000, SOLID = 420; // SOLID: collision radius, independent of the meshes

export default function create(): System {
  let near: ChunkStreamer | null = null, solid: ChunkStreamer | null = null, draw: DrawTracker; const solidSet = new Set<string>(); let far: ChunkStreamer | null = null; let mats: BldMaterials; let mask: THREE.DataTexture; let ctx: GameContext;
  const gate: (() => void)[] = []; const stats = { near: 0, mid: 0, far: 0, tris: 0 }; const tiles = new Map<string, Promise<Tile | null>>(); const ready = new Map<string, Tile>(); let index: BuildingsIndex | null = null; let signs: SignLayer | null = null;
  const R = worldChunkRange(MESH_CHUNK); const mw = R.maxCx - R.minCx + 1, mh = R.maxCz - R.minCz + 1; const maskN = new Uint8Array(mw * mh);

  const api: BuildingsApi = {
    stats, get draws() { return draw.passes; }, collisionReady: (x, z) => solidSet.has(Math.floor(x / MESH_CHUNK) + '_' + Math.floor(z / MESH_CHUNK)),
    at(x, z) { let best: Entry | null = null; for (const e of around(x, z, 100)) if (pointInRing(x, z, e.ring) && (!best || e.rec.H > best.rec.H)) best = e; return best ? info(best) : null; },
    near(x, z, r) { const o: BuildingInfo[] = []; for (const e of around(x, z, r)) if (Math.hypot(e.x - x, e.z - z) <= r) o.push(info(e)); return o; },
    sillsNear(x, z, r) { const o: Sill[] = []; for (const f of facts(x, z, r)) for (const q of f.sills) if (Math.hypot(q.x - x, q.z - z) <= r) o.push(q); return o; },
    yardWallsNear(x, z, r) { const o: YardWall[] = []; const d = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z) <= r; for (const f of facts(x, z, r)) for (const w of f.walls) if (d(w.a) || d(w.b) || d({ x: (w.a.x + w.b.x) / 2, z: (w.a.z + w.b.z) / 2 })) o.push(w); return o; },
    passagesNear(x, z, r) { const o: YardPassage[] = []; for (const f of facts(x, z, r)) for (const p of f.passages) if (Math.min(Math.hypot(p.line[0] - x, p.line[1] - z), Math.hypot(p.line[2] - x, p.line[3] - z)) <= r) o.push(p); return o; },
    addressIndex: () => (addr ??= fetchJson<AddressIndex>('data/buildings/addresses.json')),
  };
  let addr: Promise<AddressIndex | null> | undefined;
  function* around(x: number, z: number, r: number): Generator<Entry> {
    const c0 = Math.floor((x - r) / MESH_CHUNK), c1 = Math.floor((x + r) / MESH_CHUNK), r0 = Math.floor((z - r) / MESH_CHUNK), r1 = Math.floor((z + r) / MESH_CHUNK); const k = TILE / MESH_CHUNK;
    for (let a = c0; a <= c1; a++) for (let b = r0; b <= r1; b++) { const t = ready.get(Math.floor(a / k) + '_' + Math.floor(b / k)); const l = t?.chunks.get(a + '_' + b); if (l) yield* l; }
  }
  /** facade facts of the buildings whose footprint comes within r */
  function* facts(x: number, z: number, r: number): Generator<Facts> {
    if (!index || !ctx.terrain.ready) return; for (const e of around(x, z, r + 60)) {
      let hit = false; for (let i = 0; i < e.ring.length && !hit; i += 2) hit = Math.abs(e.ring[i] - x) < r + 40 && Math.abs(e.ring[i + 1] - z) < r + 40; if (!hit || skipped(e)) continue;
      if (!e.facts) try { e.facts = factsOf(e.rec, e.ring[0] - e.rec.r[0] / 100, e.ring[1] - e.rec.r[1] / 100, (a, b) => ctx.terrain.heightAt(a, b), index.districtKinds); } catch (err) { console.warn('[buildings] facts', e.rec.i, err); e.facts = { sills: [], walls: [], passages: [] }; }
      yield e.facts; }
  }
  const info = (e: Entry): BuildingInfo => {
    if (e.info) return e.info; const r = e.rec, y = ctx.terrain.heightAt(e.x, e.z);
    const i: BuildingInfo = { id: r.o ?? r.i, family: FAMILIES[r.f], levels: r.L, height: r.H / 10, houseNumber: r.a, street: r.st !== undefined ? index!.streets[r.st] : r.fs !== undefined ? index!.streets[r.fs] : undefined, name: r.nm, use: r.t, district: index!.districtKinds[r.d], year: r.y, x: e.x, z: e.z, baseY: y, topY: y + r.H / 10, shops: (r.B ?? []).filter((s) => s.n).map((s) => ({ name: s.n, kind: s.k })) };
    if (ctx.terrain.ready) e.info = i; return i;
  };

  function tile(tx: number, tz: number): Promise<Tile | null> {
    const key = tx + '_' + tz; let p = tiles.get(key); if (p) return p; if (!index!.tiles.includes(key)) { tiles.set(key, (p = Promise.resolve(null))); return p; }
    const ap = index!.aprons?.includes(key) ? fetchJson<ApronFile>(`data/buildings/a/${key}.json?v=${index!.version}`).catch(() => null) : Promise.resolve(null);
    p = Promise.all([fetchJson<TileFile>(`data/buildings/t/${key}.json?v=${index!.version}`), ap]).then(([f, af]) => {
      if (!f) return null; const t: Tile = { chunks: new Map() }; const by = new Map<string, Apron[]>(); for (const a of af?.a ?? []) { const l = by.get(a.i); if (l) l.push(a); else by.set(a.i, [a]); }
      for (const rec of f.b) { const n = rec.r.length; const ring = new Float64Array(n); let sx = 0, sz = 0; for (let i = 0; i < n; i += 2) { ring[i] = rec.r[i] / 100 + tx * TILE; ring[i + 1] = rec.r[i + 1] / 100 + tz * TILE; sx += ring[i]; sz += ring[i + 1]; } const x = (sx / n) * 2, z = (sz / n) * 2; const k = Math.floor(x / MESH_CHUNK) + '_' + Math.floor(z / MESH_CHUNK); const e: Entry = { rec, x, z, ring, ap: by.get(rec.i) }; const l = t.chunks.get(k); if (l) l.push(e); else t.chunks.set(k, [e]); }
      ready.set(key, t); return t;
    }).catch((e) => { console.error('[buildings] tile', key, e); return null; });
    tiles.set(key, p); return p;
  }
  const frameSlot = () => new Promise<void>((r) => gate.push(r));
  const setMask = (cx: number, cz: number, d: number) => { const i = (cz - R.minCz) * mw + (cx - R.minCx); if (i < 0 || i >= maskN.length) return; maskN[i] += d; (mask.image.data as Uint8Array)[i] = maskN[i] > 0 ? 255 : 0; mask.needsUpdate = true; for (const f of farIdx) if (f.has.has(((cx - R.minCx) * 4096) + (cz - R.minCz))) f.dirty = true; };
  /** far tiles keep only the chunks nobody shows closer */
  interface FarIdx { g: THREE.BufferGeometry; src: Uint16Array | Uint32Array; start: number; runs: number[]; has: Set<number>; dirty: boolean; shown(n: number): void }
  const farIdx = new Set<FarIdx>();
  const compact = (f: FarIdx) => { f.dirty = false; const ix = f.g.index!, a = ix.array as Uint32Array; let w = f.start; for (let i = 0; i < f.runs.length; i += 5) { if (maskN[f.runs[i + 1] * mw + f.runs[i]] > 0) continue; const s = f.runs[i + 2], n = f.runs[i + 3]; a.set(f.src.subarray(s, s + n), w); w += n; } ix.addUpdateRange(f.start, w - f.start); ix.needsUpdate = true; f.g.setDrawRange(f.start, w - f.start); f.shown((w - f.start) / 3); };
  const skipped = (e: Entry) => { const lm = ctx.use<any>('landmarks'); if (!lm) return false; return lm.suppressed?.has(e.rec.i) || (e.rec.o && lm.suppressed?.has(e.rec.o)) || lm.cleared?.('buildings', e.x, e.z); };

  /** a landmark laid its own ground here */
  const paved = (lm: any, a: Apron, ox: number, oz: number) => { const i = Math.floor(a.p.length / 6) * 3, d = a.p[i + 2] / 200; return !!lm?.cleared?.('roads', a.p[i] / 100 + ox + (a.n[0] / 1000) * d, a.p[i + 1] / 100 + oz + (a.n[1] / 1000) * d); };

  const facGeo = (d: FacData, isFar: boolean) => {
    const g = new THREE.BufferGeometry(); const A = (n: string, a: any, s: number, norm = false) => { const at = new THREE.BufferAttribute(a, s, norm); at.onUpload(drop); g.setAttribute(n, at); };
    A('position', d.pos, isFar ? 4 : 3); A('normal', d.nor, 4, true); A('uv', d.uv, 2); A('aCol', d.col, 4, true); A('aFac', d.fac, 4); A('aDim', d.dim, 4); if (d.chunk) A('aChunk', d.chunk, 2); const ix = new THREE.BufferAttribute(d.idx, 1); if (!isFar) ix.onUpload(drop); g.setIndex(ix);
    const [x0, y0, z0, x1, y1, z1] = d.box; const k = isFar ? 16 : 1; g.boundingBox = new THREE.Box3(new THREE.Vector3(x0 * k, y0 * k, z0 * k), new THREE.Vector3(x1 * k, y1 * k, z1 * k)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g;
  };
  const nearGeo = (d: BufData) => {
    const g = new THREE.BufferGeometry(); const A = (n: string, a: any, s: number, norm = false) => { const at = new THREE.BufferAttribute(a, s, norm); g.setAttribute(n, at); };
    A('position', d.pos, 3); A('normal', d.nor, 4, true); A('uv', d.uv, 2); A('aCol', d.col, 4, true); A('aAux', d.aux, 4); if (d.ext) A('aExt', d.ext, 2); if (d.zon) { const ib = new THREE.InterleavedBuffer(d.zon, 8); g.setAttribute('aZonA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aZonB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); } g.setIndex(new THREE.BufferAttribute(d.idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); for (const a of Object.values(g.attributes)) ((a as any).isInterleavedBufferAttribute ? (a as any).data : a).onUpload(drop); (g.index as any).onUpload(drop); return g;
  };
  const shadowGeo = (d: ShadowData) => { const g = new THREE.BufferGeometry(); const p = new THREE.BufferAttribute(d.pos, 3), i = new THREE.BufferAttribute(d.idx, 1); g.setAttribute('position', p); g.setIndex(i); g.computeBoundingBox(); g.computeBoundingSphere(); p.onUpload(drop); i.onUpload(drop); return g; };
  function drop(this: any) { this.array = null; }

  async function start() {
    await ctx.when('terrain'); index = await fetchJson<BuildingsIndex>('data/buildings/index.json'); if (!index) { console.warn('[buildings] no data'); return; }
    ctx.provide('buildings', api); signs = new SignLayer(ctx);
    const pool = new WorkerPool<Job, any>(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
    near = new ChunkStreamer(ctx, {
      name: 'buildings', chunkSize: MESH_CHUNK, lods: ctx.debug.params.has('bldmid') ? [-1, -1, MID] : ctx.debug.params.has('bldfull') ? [NEAR, NEAR, MID] : [FULL, NEAR, MID], maxConcurrent: 8,
      load: async (cx, cz, lod, signal): Promise<ChunkHandle | null> => {
        const k = TILE / MESH_CHUNK, tx = Math.floor(cx / k), tz = Math.floor(cz / k); const t = await tile(tx, tz); let list = t?.chunks.get(cx + '_' + cz); if (!list || signal.aborted) return null; list = list.filter((e) => !skipped(e)); if (!list.length) { setMask(cx, cz, 1); return { dispose() { setMask(cx, cz, -1); } }; }
        const X = (cx + 0.5) * MESH_CHUNK, Z = (cz + 0.5) * MESH_CHUNK; const T = ctx.terrain; const g: number[] = []; const ox = tx * TILE, oz = tz * TILE; for (const e of list) for (const r of [e.rec.r, ...(e.rec.h ?? [])]) for (let i = 0; i < r.length; i += 2) g.push(T.heightAt(r[i] / 100 + ox, r[i + 1] / 100 + oz));
        const ground = new Float32Array(g); const lm = ctx.use<any>('landmarks'); const aprons = list.flatMap((e) => (e.ap ?? []).filter((a) => !paved(lm, a, ox, oz))), ag: number[] = []; for (const a of aprons) samples(a, (x, z) => ag.push(T.heightAt(x + ox, z + oz))); const aground = new Float32Array(ag); const out = await pool.run({ kind: lod < 2 ? 'near' : 'mid', lite: lod === 1, recs: list.map((e) => e.rec), ground, ox: ox - X, oz: oz - Z, kinds: index!.districtKinds, streets: lod < 2 ? list.map((e) => { const i = e.rec.st ?? e.rec.fs; return i === undefined ? undefined : index!.streets[i]; }) : undefined, aprons, aground }, [ground.buffer, aground.buffer], signal); await frameSlot(); if (signal.aborted) return null;
        const grp = new THREE.Group(); grp.position.set(X, 0, Z); grp.name = `bld ${cx}_${cz} ${lod}`; const kill: (() => void)[] = []; let tris = 0;
        const box = new THREE.Box3(new THREE.Vector3(cx * MESH_CHUNK, -100, cz * MESH_CHUNK), new THREE.Vector3((cx + 1) * MESH_CHUNK, 400, (cz + 1) * MESH_CHUNK));
        const add = (geo: THREE.BufferGeometry, m: THREE.Material, role: 'plain' | 'detail' | 'mid', n: number) => { const me = new THREE.Mesh(geo, m); me.receiveShadow = true; me.matrixAutoUpdate = false; me.updateMatrix(); draw.mesh(me, role, box, n / 3); grp.add(me); kill.push(() => geo.dispose()); tris += n / 3; };
        const res = out as ChunkOut; const o = res.near;
        if (o) { if (o.solid) add(nearGeo(o.solid), mats.solid, 'detail', o.solid.ni); if (o.glass) add(nearGeo(o.glass), mats.glass, 'detail', o.glass.ni); if (o.iron) add(nearGeo(o.iron), mats.iron, 'plain', o.iron.ni); if (o.signs.length) { kill.push(signs!.add(grp, o.signs)); for (const c of grp.children) if (!(c as any).userData.role) draw.mesh(c as THREE.Mesh, 'plain', box, (c as THREE.Mesh).geometry.index!.count / 3); } }
        else if (res.mid) add(facGeo(res.mid, false), mats.mid, 'mid', res.mid.idx.length);
        if (res.shadow) { const g = shadowGeo(res.shadow); const me = new THREE.Mesh(g, draw.shadowMat); me.matrixAutoUpdate = false; me.updateMatrix(); draw.mesh(me, o ? 'proxyNear' : 'proxyMid', box, res.shadow.idx.length / 3); grp.add(me); kill.push(() => g.dispose()); }
        grp.updateMatrixWorld(true); setMask(cx, cz, 1); stats[lod > 1 ? 'mid' : 'near']++; stats.tris += tris;
        return { object: grp, dispose() { setMask(cx, cz, -1); stats[lod > 1 ? 'mid' : 'near']--; stats.tris -= tris; for (const f of kill) f(); } };
      },
    });
    // collision comes straight from the data tiles on the main thread, so it never waits for facades to be built
    solid = new ChunkStreamer(ctx, {
      name: 'buildings-solid', chunkSize: MESH_CHUNK, lods: [SOLID], maxConcurrent: 6, scaleWithQuality: false,
      load: async (cx, cz, _l, signal) => {
        const k = TILE / MESH_CHUNK; const t = await tile(Math.floor(cx / k), Math.floor(cz / k)); if (signal.aborted) return null; const id = cx + '_' + cz, key = `buildings:${id}`; const sh: StaticShape[] = []; for (const e of t?.chunks.get(id) ?? []) if (!skipped(e)) shapes(e, sh);
        if (sh.length) ctx.collision.addStatic(key, sh);
        const lm = ctx.use<any>('landmarks'), pt: SurfacePatch[] = [], ox = Math.floor(cx / k) * TILE, oz = Math.floor(cz / k) * TILE; for (const e of t?.chunks.get(id) ?? []) if (e.ap && !skipped(e)) for (const a of e.ap) if (!paved(lm, a, ox, oz)) { const A: number[] = [], B: number[] = [], nx = a.n[0] / 1000, nz = a.n[1] / 1000; for (let i = 0; i < a.p.length; i += 3) { const x = a.p[i] / 100 + ox, z = a.p[i + 1] / 100 + oz, d = a.p[i + 2] / 100; A.push(x, z); B.unshift(x + nx * d, z + nz * d); } pt.push({ ring: [...A, ...B], heightAt: (x, z) => ctx.terrain.heightAt(x, z) + APRON_LIFT, thickness: 0.3, tag: 'pavement' }); }
        if (pt.length) ctx.collision.addSurfaces(key, pt); solidSet.add(id); return { dispose() { solidSet.delete(id); if (sh.length || pt.length) ctx.collision.removeGroup(key); } };
      },
    });
    const fs = new Set(index.far);
    far = new ChunkStreamer(ctx, {
      name: 'buildings-far', chunkSize: FAR_TILE, lods: [1400, FAR], maxConcurrent: 3,
      load: async (tx, tz, fl, signal) => {
        if (!fs.has(tx + '_' + tz)) return null; const buf = await fetchBin(`data/buildings/far/${tx}_${tz}.bin?v=${index!.version}`, signal); if (!buf) return null; const cx = (tx + 0.5) * FAR_TILE, cz = (tz + 0.5) * FAR_TILE;
        const dv = new DataView(buf), n = dv.getUint32(4, true), nc = dv.getUint32(8, true); const ids = new Uint32Array(buf, 16, n), st = new Uint32Array(buf, 16 + n * 4, n + 1), xz = new Int16Array(buf, 16 + n * 4 + (n + 1) * 4, nc * 2); const ground = new Float32Array(nc); for (let i = 0; i < nc; i++) { ground[i] = ctx.terrain.heightAt(xz[i * 2] / 16 + cx, xz[i * 2 + 1] / 16 + cz); if (i % 9000 === 8999) await frameSlot(); }
        const skip = new Uint8Array(n); const lm = ctx.use<any>('landmarks'); if (lm) for (let i = 0; i < n; i++) if (lm.suppressed?.has((ids[i] & 1 ? 'r' : 'w') + (ids[i] >>> 1)) || lm.cleared?.('buildings', xz[st[i] * 2] / 16 + cx, xz[st[i] * 2 + 1] / 16 + cz)) skip[i] = 1;
        const d = (await pool.run({ kind: 'far', buf, ground, skip, kinds: index!.districtKinds, cx, cz, chunk: MESH_CHUNK, coarse: fl > 0, c0x: R.minCx, c0z: R.minCz }, [buf, ground.buffer], signal)) as FacData | null; await frameSlot(); if (!d || signal.aborted) return null;
        const g = facGeo(d, true); const all = d.runs!, src = d.idx.slice(); stats.far++; stats.tris += d.idx.length / 3; const grp = new THREE.Group(); grp.name = `bld-far ${tx}_${tz}`; const mine: FarIdx[] = [];
        // one draw per 512 m cell, all on the same buffers, so what is behind the camera is culled
        for (let i = 0; i < all.length; ) { let e = i; while (e < all.length && all[e + 4] === all[i + 4]) e += 5; const runs = all.slice(i, e), start = runs[2], n = all[e - 3] + all[e - 2] - start; i = e; const has = new Set<number>(); for (let q = 0; q < runs.length; q += 5) has.add(runs[q] * 4096 + runs[q + 1]);
          const c = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) c.setAttribute(k, a); c.setIndex(g.index); c.setDrawRange(start, n); const bx = new THREE.Box3(), v = new THREE.Vector3(); const P = d.pos; for (let q = start; q < start + n; q++) { const o = src[q] * 4; bx.expandByPoint(v.set(P[o], P[o + 1], P[o + 2])); } c.boundingBox = bx; c.boundingSphere = bx.getBoundingSphere(new THREE.Sphere());
          const m = new THREE.Mesh(c, mats.far); m.position.set(cx, 0, cz); m.scale.setScalar(1 / 16); m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; m.updateMatrixWorld(true); m.name = grp.name; const cnt = { n: n / 3 }; draw.mesh(m, 'plain', null, cnt); grp.add(m); const fx: FarIdx = { g: c, src, start, runs, has, dirty: false, shown: (t) => { cnt.n = t; m.visible = t > 0; } }; farIdx.add(fx); mine.push(fx); compact(fx); }
        const tr = d.idx.length / 3; return { object: grp, dispose() { for (const f of mine) { farIdx.delete(f); f.g.dispose(); } g.dispose(); stats.far--; stats.tris -= tr; } };
      },
    });
    solid.update(); near.update(); far.update();
  }

  function shapes(e: Entry, out: StaticShape[]) {
    const r = e.rec, f = FAMILIES[r.f]; const g = ctx.terrain.heightAt(e.x, e.z); const inf = info(e); const y1 = g + r.H / 10 + 1; const y0 = r.m ? g + r.m / 10 : g - 6; if (f === 'roof') { // posts only
      return; }
    if (!r.P) { out.push({ kind: 'poly', ring: e.ring, y0, y1, tag: 'building', ref: inf }); return; }
    // walls with gaps at the arches + the passage sides
    const dx = e.ring[0] - r.r[0] / 100, dz = e.ring[1] - r.r[1] / 100; const seg = (ax: number, az: number, bx: number, bz: number) => { if (Math.hypot(bx - ax, bz - az) > 0.05) out.push({ kind: 'segment', ax, az, bx, bz, thickness: 0.3, y0, y1, tag: 'building', ref: inf }); };
    [r.r, ...(r.h ?? [])].forEach((ring, ri) => { const n = ring.length; for (let i = 0; i < n; i += 2) { const ax = ring[i] / 100 + dx, az = ring[i + 1] / 100 + dz, bx = ring[(i + 2) % n] / 100 + dx, bz = ring[(i + 3) % n] / 100 + dz; const l = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l; const gaps: [number, number][] = []; for (const p of r.P!) for (let k = 0; k < 2; k++) { const x = p.p[k * 2] / 100 + dx, z = p.p[k * 2 + 1] / 100 + dz; const t = (x - ax) * ux + (z - az) * uz, off = Math.abs((z - az) * ux - (x - ax) * uz); /* every edge the mouth touches: at a corner that is two of them */ if (off < 0.6 && t > -p.w / 2 && t < l + p.w / 2) gaps.push([Math.max(0, t - p.w / 2), Math.min(l, t + p.w / 2)]); } gaps.sort((a, b) => a[0] - b[0]); let t = 0; for (const [a, b] of gaps) { if (a > t) seg(ax + ux * t, az + uz * t, ax + ux * a, az + uz * a); t = Math.max(t, b); } if (t < l) seg(ax + ux * t, az + uz * t, bx, bz); } });
    for (const p of r.P) { const ax = p.p[0] / 100 + dx, az = p.p[1] / 100 + dz, bx = p.p[2] / 100 + dx, bz = p.p[3] / 100 + dz; const l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * (p.w / 2 + 0.15), nz = ((bx - ax) / l) * (p.w / 2 + 0.15); seg(ax + nx, az + nz, bx + nx, bz + nz); seg(ax - nx, az - nz, bx - nx, bz - nz); }
  }

  return {
    name: 'buildings', order: 120,
    init(c) {
      ctx = c; draw = new DrawTracker(ctx); mats = createMaterials(ctx);
      mask = new THREE.DataTexture(new Uint8Array(mw * mh), mw, mh, THREE.RedFormat, THREE.UnsignedByteType); mask.minFilter = mask.magFilter = THREE.NearestFilter; mask.unpackAlignment = 1; mask.needsUpdate = true; mats.uniforms.uMask.value = mask; mats.uniforms.uMaskO.value.set(0, 0, 1 / mw, 1 / mh);
      ctx.busy.track(buildTextureArrays(ctx, mats.uniforms).catch((e) => console.error('[buildings] textures', e)), 'building textures');
      ctx.busy.track(start().catch((e) => console.error('[buildings] start', e)), 'buildings');
      ctx.bus.on('terrain:ready', () => { solid?.reset(); near?.reset(); far?.reset(); for (const t of ready.values()) for (const l of t.chunks.values()) for (const e of l) e.info = e.facts = undefined; });
    },
    update() {
      const h = ctx.time.hours; const ev = h < 12 ? h + 24 : h; // evening hours continue past midnight
      const lit = ev < 17 ? 0.25 : ev < 21 ? 0.25 + ((ev - 17) / 4) * 0.23 : ev < 22.5 ? 0.48 : ev < 26 ? 0.48 - ((ev - 22.5) / 3.5) * 0.39 : ev < 29.5 ? 0.09 : ev < 31.5 ? 0.09 + ((ev - 29.5) / 2) * 0.25 : 0.3; mats.uniforms.uLit.value = lit; mats.uniforms.uShopLit.value = ev < 21.5 ? 0.92 : ev < 23 ? 0.55 : ev < 30 ? 0.28 : 0.6;
      if (gate.length) gate.shift()!(); for (const f of farIdx) if (f.dirty) { compact(f); break; }
      solid?.update(); near?.update(); far?.update();
      // forget data tiles that are far away
      if (ctx.frame % 240 === 0) for (const key of ready.keys()) { const [a, b] = key.split('_').map(Number); if (Math.max(Math.abs((a + 0.5) * TILE - ctx.focus.x), Math.abs((b + 0.5) * TILE - ctx.focus.z)) > 2600) { ready.delete(key); tiles.delete(key); } }
    },
  };
}
