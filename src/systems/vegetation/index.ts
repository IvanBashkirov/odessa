// Vegetation: every tree, shrub, hedge, vine, flowerbed and grass tuft. See docs/contracts/vegetation.md.
// LOD chain: full mesh (<31 m) → light mesh (<105 m) → painted impostor (<1.7 km) → thinned, widened impostors (city-wide).
import * as THREE from 'three';
import type { GameContext, System } from '@/core/api';
import { ChunkStreamer } from '@/core/streamer';
import { WorkerPool } from '@/core/workers';
import { fetchBin, fetchJson } from '@/core/net';
import { hash3 } from '@/shared/rng';
import { SPECIES, SP, TILE, FAR_TILE, FLAG, STORY, SLIM, yardForm, fitYard, crownBaseOf } from './species';
import { LAYERS, LAYER_SIZE } from './layers';
import { NearPlants } from './near';
import { Grass } from './grass';
import { bakeImpostors } from './impostors';
import { impostorMaterials, vegUniforms } from './materials';
import { collisionOf, decodeTile, emptySet, type PlantSet } from './tiles';
import { CardField } from './cards';
import { Yards, edgeDistance, insideRing } from './yards';
import type { Planting, TreeInfo, VegetationApi } from './api';
import type { GeoOut } from './gen';
import { meterFrame, meterStats } from './meter';
import { lineup } from './lineup';

const MID = 1700, MID_BAND = 260;

export default function create(): System {
  let near: NearPlants | null = null, grass: Grass | null = null, ctx: GameContext, mid: ChunkStreamer | null = null, far: ChunkStreamer | null = null;
  const sets = new Map<string, PlantSet>(), groups = new Map<string, { set: PlantSet }>(), solid = new Set<string>(); let colTick = 0, ready = false;
  let cards: CardField | null = null, cardsFar: CardField | null = null; const yards = new Yards(), wanted = new Map<string, number>(); let seq = 0;
  const pendingGroups = new Map<string, Planting[]>(); let impMid: ReturnType<typeof impostorMaterials>, impFar: ReturnType<typeof impostorMaterials>;

  const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

  async function load() {
    const pool = new WorkerPool<any, any>(() => new Worker(new URL('./gen.worker.ts', import.meta.url), { type: 'module' }), 5);
    const data = new Uint8Array(LAYER_SIZE * LAYER_SIZE * 4 * LAYERS); const jobs: Promise<void>[] = [];
    for (let f = 0; f < LAYERS; f += 3) jobs.push(pool.run({ kind: 'paint', first: f, count: Math.min(3, LAYERS - f) }).then((r) => { data.set(r.data, r.first * LAYER_SIZE * LAYER_SIZE * 4); }));
    const geos: { s: number; v: number; g: GeoOut[] }[] = [];
    for (const s of SPECIES) for (let v = 0; v < s.variants; v++) jobs.push(pool.run({ kind: 'geo', species: s.id, variant: v }).then((g: GeoOut[]) => { geos.push({ s: s.id, v, g }); }));
    await Promise.all(jobs); pool.dispose();
    const tex = new THREE.DataArrayTexture(data, LAYER_SIZE, LAYER_SIZE, LAYERS); tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
    vegUniforms.uLayers.value = tex;
    near = new NearPlants(ctx); for (const { s, v, g } of geos) near.setGeo(s, v, g);
    await bakeImpostors(ctx.renderer, (s, v) => near!.geo(s, v, 0), nextFrame);
    impMid = impostorMaterials(ctx, { name: 'mid', thin: 1, range: [0, 1, 0, 1] }); impFar = impostorMaterials(ctx, { name: 'far', thin: 1.55, range: [0, 1, 0, 1] }); applyScale(); near.group.updateMatrixWorld();
    cards = new CardField(near.group, impMid.material, impMid.depth, 128, { name: 'veg-cards', range: () => MID * ctx.settings.viewScale, shrubs: 600 });
    cardsFar = new CardField(near.group, impFar.material, null, 512, { name: 'veg-cards-far', range: () => 16000, hide: () => MID * ctx.settings.viewScale - MID_BAND, shrubs: 0 });
    if (ctx.debug.params.get('vegdebug')) { (window as any).__veglayers = { data, size: LAYER_SIZE, n: LAYERS }; lineup(ctx, near, addGroup); ready = true; return; }
    await Promise.race([ctx.when('terrain'), new Promise((r) => setTimeout(r, 6000))]);
    grass = new Grass(ctx, yards); yards.onload = () => grass?.invalidate(); const index = await fetchJson<{ near: string[]; far: string[] }>('data/vegetation/index.json'); const hasN = new Set(index?.near), hasF = new Set(index?.far);
    if (index) {
      mid = new ChunkStreamer(ctx, { name: 'vegetation', chunkSize: TILE, lods: [MID + 40], maxConcurrent: 6, load: async (cx, cz, _l, sig) => {
        if (!hasN.has(cx + '_' + cz)) return null; const buf = await fetchBin(`data/vegetation/n/${cx}_${cz}.bin`, sig); if (!buf || sig.aborted) return null;
        const set = decodeTile(ctx, buf, cx, cz, false); cards!.add(set); sets.set(set.key, set); near!.dirty = true;
        return { object: null, dispose() { if (sets.get(set.key) === set) { cards!.remove(set.key); sets.delete(set.key); near!.dirty = true; } dropSolid(set.key); } };
      } });
      far = new ChunkStreamer(ctx, { name: 'vegetation-far', chunkSize: FAR_TILE, lods: [16000], maxConcurrent: 3, load: async (cx, cz, _l, sig) => {
        if (!hasF.has(cx + '_' + cz)) return null; const buf = await fetchBin(`data/vegetation/f/${cx}_${cz}.bin`, sig); if (!buf || sig.aborted) return null;
        const set = decodeTile(ctx, buf, cx, cz, true); cardsFar!.add(set); return { object: null, dispose() { cardsFar!.remove(set.key); } };
      } });
    }
    ready = true; for (const [g, p] of pendingGroups) addGroup(g, p); pendingGroups.clear();
    ctx.bus.on('terrain:ready', () => { mid?.reset(); far?.reset(); for (const { set } of groups.values()) for (let i = 0; i < set.n; i++) if (!Number.isNaN(set.tint[i])) set.y[i] = ctx.terrain.heightAt(set.x[i], set.z[i]); for (const { set } of groups.values()) cards!.add(set); near!.dirty = true; grass?.invalidate(); });
    ctx.bus.on('settings:changed', (e) => { if (e.key === 'quality') { applyScale(); mid?.reset(); } });
    ctx.bus.on('service:provided', (e) => { if (e.name === 'roads') { near!.dirty = true; grass?.invalidate(); } });
  }
  function applyScale() {
    const k = ctx.settings.viewScale, kn = Math.max(0.6, Math.min(1.25, k)); near!.setRanges(kn); const r = near!.r.mesh, M = MID * k;
    impMid.uRange.value.set(r - 8, r - 4, M - MID_BAND, M); impFar.uRange.value.set(M - MID_BAND, M, 1e7, 2e7);
  }
  function addGroup(group: string, plants: Planting[]) {
    if (!ready && !(cards && ctx.debug.params.get('vegdebug'))) { pendingGroups.set(group, plants); return; }
    removeGroup(group); const my = ++seq; wanted.set(group, my);
    // planting that comes from the courtyards layer: shape its trees for the yard they stand in
    const cy = /^courtyards:(-?\d+)_(-?\d+)$/.exec(group); if (cy) void yards.load(+cy[1], +cy[2]).then((m) => { if (wanted.get(group) === my) place(group, m ? plants.flatMap((p) => inYard(p, m)) : plants); }); else place(group, plants);
  }
  function inYard(p: Planting, m: NonNullable<Awaited<ReturnType<Yards['load']>>>): Planting[] {
    const f = yardForm(SP[p.species]); if (f === null) return [p]; const y = m.rings.find((q) => insideRing(q.ring, p.x, p.z)); if (!y) return [p];
    if (STORY.some((q) => Math.hypot(p.x - q[0], p.z - q[1]) < Math.min(q[2], 2.5))) return [];
    const free = edgeDistance(y.ring, p.x, p.z) - (y.gallery ? 1.35 : 0); let sp = f, fit = fitYard(free, SPECIES[f].r); if (fit === null) fit = fitYard(free, SPECIES[(sp = SP.yardApricot)].r);
    return fit === null ? [] : [{ ...p, species: SPECIES[sp].name, scale: 1 + 0.12 * ((hash3(p.x, p.z, 3) >>> 8) % 100) / 100, slim: fit === 8 }];
  }
  function place(group: string, plants: Planting[]) {
    const list = plants.filter((p) => SPECIES[SP[p.species]]); const ord = [...list.filter((p) => SPECIES[SP[p.species]].cls !== 'small'), ...list.filter((p) => SPECIES[SP[p.species]].cls === 'small')];
    const s = emptySet('g:' + group, ord.length); s.nTrees = list.filter((p) => SPECIES[SP[p.species]].cls !== 'small').length; s.minX = s.minZ = 1e9; s.maxX = s.maxZ = -1e9;
    ord.forEach((p, i) => { const h = hash3(p.x, p.z, 7); s.x[i] = p.x; s.z[i] = p.z; s.y[i] = p.y ?? ctx.terrain.heightAt(p.x, p.z); s.s[i] = p.scale ?? 0.9 + ((h >>> 8) % 100) / 500; s.rot[i] = p.rot ?? ((h % 628) / 100); s.tint[i] = ((h >>> 16) % 256) / 255; s.sp[i] = SP[p.species]; s.va[i] = p.variant ?? (h >>> 4) & 3; s.fl[i] = (p.whitewash ? FLAG.whitewash : 0) | (p.pit ? FLAG.pit : 0) | (p.grate ? FLAG.grate : 0) | (p.slim ? FLAG.slim : 0);
      s.minX = Math.min(s.minX, p.x); s.maxX = Math.max(s.maxX, p.x); s.minZ = Math.min(s.minZ, p.z); s.maxZ = Math.max(s.maxZ, p.z); });
    cards!.add(s); groups.set(group, { set: s }); sets.set(s.key, s); near!.dirty = true;
  }
  function removeGroup(group: string) { pendingGroups.delete(group); wanted.delete(group); const g = groups.get(group); if (!g) return; cards!.remove(g.set.key); groups.delete(group); sets.delete(g.set.key); dropSolid(g.set.key); if (near) near.dirty = true; }
  function dropSolid(key: string) { if (solid.delete(key)) ctx.collision.removeGroup('vegetation:' + key); }
  function updateCollision() {
    const f = ctx.focus; for (const s of sets.values()) { const d = Math.hypot(Math.max(s.minX - f.x, 0, f.x - s.maxX), Math.max(s.minZ - f.z, 0, f.z - s.maxZ)); if (d < 160 && !solid.has(s.key)) { solid.add(s.key); ctx.collision.addStatic('vegetation:' + s.key, collisionOf(s)); return; } if (d > 320 && solid.has(s.key)) dropSolid(s.key); }
  }

  const info: TreeInfo = { x: 0, y: 0, z: 0, species: 'plane', crownBase: 0, height: 0, crownRadius: 0, trunkRadius: 0 };
  const api: VegetationApi = {
    species: SPECIES.map((s) => s.name),
    treesNear(x, z, r, visit) {
      for (const s of sets.values()) { if (x < s.minX - r || x > s.maxX + r || z < s.minZ - r || z > s.maxZ + r) continue; for (let i = 0; i < s.nTrees; i++) { const dx = s.x[i] - x, dz = s.z[i] - z; if (dx * dx + dz * dz > r * r) continue; const sp = SPECIES[s.sp[i]]; if (sp.cls !== 'tree') continue; const k = s.s[i]; info.x = s.x[i]; info.y = s.y[i]; info.z = s.z[i]; info.species = sp.name; info.height = sp.h * k; info.crownRadius = sp.r * k * (s.fl[i] & FLAG.slim ? SLIM : 1); info.crownBase = crownBaseOf(sp.id) * k; info.trunkRadius = sp.trunk * k; visit(info); } }
    },
    nearestTree(x, z, maxDist = 60) { let best: TreeInfo | null = null, bd = 1e9; api.treesNear(x, z, maxDist, (t) => { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; best = { ...t }; } }); return best; },
    canopyAt(x, z) { let open = 1; api.treesNear(x, z, 11, (t) => { const d = Math.hypot(t.x - x, t.z - z) / t.crownRadius; if (d < 1) open *= 0.35 + 0.65 * d * d; }); return 1 - open; },
    greeneryAt(x, z) { let a = 0; api.treesNear(x, z, 60, (t) => { a += t.crownRadius * t.crownRadius * 3.14; }); return Math.min(1, a / (3600 * 3.14 * 0.55)); },
    addPlanting: addGroup, removePlanting: removeGroup,
  };

  return {
    name: 'vegetation', order: 140,
    init(c) { ctx = c; ctx.provide('vegetation', api); ctx.busy.track(load(), 'vegetation').catch((e) => console.error('[vegetation] load failed', e)); },
    update() { if (!near || !ready) return; mid?.update(); far?.update(); if (++colTick % 12 === 0) updateCollision(); if (colTick % 600 === 0) yards.trim(ctx.focus.x, ctx.focus.z); },
    lateUpdate() { if (!near || !ready) return; meterFrame(); near.update(sets.values()); const c = ctx.camera; const alt = c.position.y - ctx.terrain.heightAt(c.position.x, c.position.z); cards!.update(c, alt); cardsFar!.update(c, alt); grass?.update(); },
    get stats() { return { ...near?.stats, ...meterStats(), sets: sets.size, cards: cards?.counts, far: cardsFar?.counts.cards }; },
  } as System & { stats: unknown };
}
