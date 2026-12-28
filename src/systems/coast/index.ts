// Piers, breakwaters, quays, rubble shores, ships on the roadstead, buoys, Vorontsov lighthouse. See docs/contracts/sea.md.
import * as THREE from 'three';
import type { GameContext, System } from '@/core/api';
import { fetchJson } from '@/core/net';
import type { SeaApi } from '@/systems/sea/api';
import type { LandmarksApi } from '@/systems/landmarks/api';
import type { LightsApi } from '@/systems/atmosphere/api';
import { ringCentroid } from '@/shared/geom';
import { MB } from './mesh';
import { CAST, makeBatch, split, type Piece } from './batch';
import { CoastMaterials, disposeTree, type Key } from './materials';
import { Fittings, StoneField } from './stones';
import { buildRun, buildStructure, newBuilt, type Built, type CoastData, type Env } from './structures';
import { Afloat, type Marks } from './afloat';

const SEC = 1024;
/** reach: drawing distance at sea level, grows with the height of the eye */
interface Layer { mesh: THREE.BatchedMesh; cast: boolean; reach: number; items: { id: number; x: number; z: number; r: number; on: boolean }[] }

export default function create(): System {
  let mats: CoastMaterials, stones: StoneField, fit: Fittings, afloat: Afloat | null = null, data: CoastData | null = null;
  let layers: Layer[] = [], keys: string[] = []; const root = new THREE.Group(); root.name = 'coast'; root.matrixAutoUpdate = false;
  let lastX = Infinity, lastY = 0, lastZ = Infinity, seenAt = -1, inland = false;

  function clear(ctx: GameContext) {
    for (const k of keys) { ctx.collision.removeGroup(k); ctx.use<LightsApi>('lights')?.removeGroup(k); } keys = [];
    for (const l of layers) { l.mesh.removeFromParent(); l.mesh.dispose(); } layers = []; lastX = Infinity;
  }
  function layer(name: string, key: Key, parts: Piece[], reach: number, cast: number) {
    const g: { geo: THREE.BufferGeometry; p: Piece }[] = []; for (const p of parts) { const geo = mats.geoms(p.mb).get(key); if (geo) g.push({ geo, p }); }
    if (!g.length) return; const mesh = makeBatch('coast-' + name, mats.get(key).mat, g.length, g.map((x) => x.geo), cast); root.add(mesh);
    layers.push({ mesh, reach, cast: cast > 0, items: g.map(({ geo, p }) => { const id = mesh.addInstance(mesh.addGeometry(geo)); geo.dispose(); return { id, x: p.x, z: p.z, r: p.r, on: true }; }) });
  }
  function build(ctx: GameContext) {
    if (!data) return; clear(ctx);
    const sea = ctx.use<SeaApi>('sea'), T = ctx.terrain, lm = ctx.use<LandmarksApi>('landmarks');
    const env: Env = { ground: (x, z) => T.heightAt(x, z), sdf: (x, z) => sea ? sea.coastDistance(x, z) : (T.waterAt(x, z) === 1 ? 50 : -50) };
    const solid = new Map<string, Built>(), edge = new Map<string, Built>();
    const at = (m: Map<string, Built>) => (x: number, z: number) => { const k = Math.floor(x / SEC) + '_' + Math.floor(z / SEC); let b = m.get(k); if (!b) m.set(k, (b = newBuilt())); return b; };
    const S = at(solid), R = at(edge), inPort = (x: number, z: number) => x > -1000 && x < 1850 && z > -3020 && z < 940;
    for (const s of data.structures) {
      if (lm?.suppressed.has(s.id.split('_')[0])) continue;
      const c = ringCentroid(s.ring); if (lm?.cleared('coast', c.x, c.z)) continue;
      try { buildStructure(s, S(c.x, c.z), env, inPort(c.x, c.z)); } catch (e) { console.error('[coast] structure ' + s.id, e); }
    }
    data.runs.forEach((r, i) => { try { buildRun(r, i, R, env, inPort); } catch (e) { console.error('[coast] run ' + i, e); } });
    for (const [x, z] of data.rocks) S(x, z).boulders.push({ x, y: Math.max(-0.3, env.ground(x, z) + 0.1), z, s: 1.5, r: x * 7, v: Math.abs(Math.floor(x)) % 3 });
    const cut = (m: Map<string, Built>, k: 'base' | 'detail', cell: number) => [...m.values()].flatMap((b) => split(b[k], cell, () => new MB('paint'))), all = [...solid.values(), ...edge.values()];
    const sb = cut(solid, 'base', 256);
    layer('solid', 'concrete', sb, 1700, CAST.c2); layer('wood', 'wood', sb, 700, CAST.c1); layer('quays', 'concrete', cut(edge, 'base', 384), 1700, CAST.none);
    layer('detail', 'paint', [...cut(solid, 'detail', 96), ...cut(edge, 'detail', 96)], 170, CAST.c0);
    for (const [pre, m] of [['s', solid], ['q', edge]] as const) for (const [key, b] of m) {
      const k = `coast:${pre}${key}`; keys.push(k); ctx.collision.addSurfaces(k, b.surfaces); ctx.collision.addStatic(k, b.statics);
      if (b.lamps.length) ctx.use<LightsApi>('lights')?.addGroup(k, b.lamps.map((l) => ({ ...l, range: 14, intensity: 0.7, kind: 'bulb' as const })));
    }
    stones.set(all.flatMap((b) => b.boulders), all.flatMap((b) => b.tetrapods)); if (stones.mesh && !stones.mesh.parent) root.add(stones.mesh);
    fit.set(all.flatMap((b) => b.fittings)); if (fit.mesh && !fit.mesh.parent) root.add(fit.mesh);
  }
  return {
    name: 'coast', order: 131,
    init(ctx) {
      mats = new CoastMaterials(ctx); stones = new StoneField(mats); fit = new Fittings(mats); ctx.scene.add(root);
      const wait = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<void>((r) => setTimeout(r, ms))]);
      ctx.busy.track((async () => {
        const [d, m] = await Promise.all([fetchJson<CoastData>('data/sea/coast.json'), fetchJson<Marks>('data/sea/marks.json'), wait(ctx.when('terrain'), 12000), wait(ctx.when('sea'), 5000), wait(ctx.when('textures'), 5000), wait(ctx.when('landmarks'), 3000)]);
        for (let i = 0; i < 80 && ctx.use<SeaApi>('sea') && ctx.use<SeaApi>('sea')!.coastDistance(1700, 2200) > 1400; i++) await new Promise((r) => setTimeout(r, 100)); // fields still loading
        data = d; build(ctx);
        ctx.bus.on('terrain:ready', () => build(ctx));
        if (m) { const a = new Afloat(ctx, mats, m); root.add(a.group); await a.build(); afloat = a; }
      })().catch((e) => console.error('[coast]', e)), 'coast');
    },
    update(dt, ctx) {
      const c = ctx.camera.position, sea = ctx.use<SeaApi>('sea'), v = sea?.sightVersion ?? 0, vs = ctx.settings.viewScale;
      const moved = Math.hypot(c.x - lastX, c.z - lastZ) + Math.abs(c.y - lastY);
      if (layers.length && (moved > 16 || v !== seenAt)) {
        if (moved > 16) { stones.refresh(c.x, c.z, vs); fit.refresh(c.x, c.z, vs); }
        if (moved > 16) { lastX = c.x; lastY = c.y; lastZ = c.z; } seenAt = v; const k = (1 + Math.max(0, c.y - 6) / 45) * vs;
        // on foot more than 400 m from the shore the streets hide the harbour: only the silhouette of moles and cliffs stays, without shadows
        inland = !!sea && ctx.terrain.ready && sea.coastDistance(c.x, c.z) < -400 && c.y - ctx.terrain.heightAt(c.x, c.z) < 40;
        for (const l of layers) {
          if (inland && l.mesh.name !== 'coast-solid') { l.mesh.visible = false; continue; } l.mesh.castShadow = l.cast && !inland;
          let n = 0; const reach = l.reach < 200 ? l.reach * vs : Math.min(9000, l.reach * k);
          for (const p of l.items) {
            const d = Math.hypot(p.x - c.x, p.z - c.z) - p.r, on = d < reach + (p.on ? 24 : 0) && (!sea || sea.seen(p.x, p.z, p.r)); if (on) n++;
            if (on !== p.on) { p.on = on; l.mesh.setVisibleAt(p.id, on); }
          }
          l.mesh.visible = n > 0;
        }
      }
      if (afloat) { afloat.inland = inland; afloat.update(dt); }
    },
    dispose() { disposeTree(root); },
  };
}
