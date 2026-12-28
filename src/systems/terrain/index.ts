// Terrain: publishes the heightfield service and draws the ground.
import * as THREE from 'three';
import type { GameContext, System } from '@/core/api';
import { fetchBin, fetchJson } from '@/core/net';
import { Heightfield, type HeightfieldMeta } from '@/shared/heightfield';
import type { TerrainService, WaterBody } from './api';
import { COVER } from './classes';
import { CoverTiles } from './cover';
import { NearGrass } from './grass';
import { TerrainRenderer, type FarData } from './render';

export default function create(): System {
  let ren: TerrainRenderer | null = null, grass: NearGrass | null = null, tiles: CoverTiles | null = null, relook: (() => void) | null = null;
  async function load(ctx: GameContext) {
    const meta = await fetchJson<HeightfieldMeta>('/data/terrain/meta.json');
    if (!meta) { console.warn('[terrain] no data'); return; }
    const v = '?v=' + encodeURIComponent((meta as any).built ?? meta.version);
    const [hb, wb, cb, farMeta, farBin, wj] = await Promise.all([
      fetchBin('/data/terrain/height.bin' + v), fetchBin('/data/terrain/water.bin' + v), fetchBin('/data/terrain/cover8.bin' + v),
      fetchJson<Omit<FarData, 'data'>>('/data/terrain/far.json' + v), fetchBin('/data/terrain/far.bin' + v), fetchJson<{ bodies: WaterBody[] }>('/data/terrain/waterbodies.json' + v),
    ]);
    const n = meta.cols * meta.rows;
    if (!hb || hb.byteLength < n * 2) throw new Error('height.bin missing or short');
    const field = new Heightfield(meta, new Uint16Array(hb), wb && wb.byteLength >= n ? new Uint8Array(wb) : null);
    const cover8 = cb && cb.byteLength >= n ? new Uint8Array(cb) : new Uint8Array(n).fill(4);
    tiles = new CoverTiles((p) => ctx.busy.track(p, 'terrain cover'));
    const bodies = wj?.bodies ?? [], T = tiles;
    const boxes = bodies.map((b) => { let a = 1e9, c = 1e9, d = -1e9, e = -1e9; for (let i = 0; i < b.outer.length; i += 2) { a = Math.min(a, b.outer[i]); d = Math.max(d, b.outer[i]); c = Math.min(c, b.outer[i + 1]); e = Math.max(e, b.outer[i + 1]); } return [a - 8, c - 8, d + 8, e + 8]; });
    const service: TerrainService = {
      ready: true, field, waterBodies: bodies,
      heightAt: (x, z) => field.heightAt(x, z),
      normalAt: (x, z, out = new THREE.Vector3()) => field.normalAt(x, z, out) as THREE.Vector3,
      waterAt: (x, z) => field.waterAt(x, z),
      coverAt(x, z) {
        const c = T.at(x, z); if (c >= 0) return c;
        const i = Math.min(meta.cols - 1, Math.max(0, Math.round((x - meta.minX) / meta.cell))), j = Math.min(meta.rows - 1, Math.max(0, Math.round((z - meta.minZ) / meta.cell)));
        return cover8[j * meta.cols + i];
      },
      coverNameAt(x, z) { return COVER[service.coverAt(x, z)]?.name ?? 'earth'; },
      waterLevelAt(x, z) {
        const w = field.waterAt(x, z); if (w === 0) return NaN; if (w === 1) return 0;
        for (let k = 0; k < bodies.length; k++) { const b = boxes[k]; if (x < b[0] || z < b[1] || x > b[2] || z > b[3]) continue; if (inside(x, z, bodies[k].outer)) return bodies[k].level; }
        return NaN;
      },
    };
    ctx.provide('terrain', service);
    ctx.bus.emit('terrain:ready', service);

    const far: FarData | null = farMeta && farBin ? { ...farMeta, data: new Int16Array(farBin) } : null;
    ren = new TerrainRenderer(ctx, field, cover8, tiles, far);
    ctx.scene.add(ren.group);
    try { grass = new NearGrass(ctx, ren.uniforms, service.coverAt); ctx.scene.add(grass.group); } catch (e) { console.error('[terrain] grass', e); }
    const rebake = () => ctx.busy.track((async () => { const lib = ctx.use<any>('textures'); await lib?.settled?.(); ren?.bakeLayers(ctx); await lib?.settled?.(); ren?.bakeLayers(ctx); })().catch((e) => console.error('[terrain] textures', e)));
    if (ctx.has('textures')) rebake(); else relook = ctx.bus.on('service:provided', (e) => { if (e.name === 'textures') { relook?.(); relook = null; rebake(); } });
  }
  return <System & { renderer: TerrainRenderer | null; grass: NearGrass | null }>{
    name: 'terrain', order: 20, get renderer() { return ren; }, get grass() { return grass; },
    init(ctx) { ctx.busy.track(load(ctx).catch((e) => console.error('[terrain] load failed', e)), 'terrain'); },
    lateUpdate(_dt, ctx) { if (!ren) return; tiles?.update(ctx.camera.position.x, ctx.camera.position.z); ren.update(ctx); grass?.update(ctx, ren.eye); },
  };
}

function inside(x: number, z: number, r: number[]) {
  let k = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) k = !k;
  return k;
}
