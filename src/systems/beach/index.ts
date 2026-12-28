// Streams the seaside furniture (all beaches + the Health Road) within 500 m. Everything is instances of the kit in one Crowd (batch.ts): two scene
// objects in all. Data: tools/pipeline/beach.
import type { GameContext, StaticShape, System } from '@/core/api';
import { ChunkStreamer, type ChunkHandle } from '@/core/streamer';
import { fetchJson } from '@/core/net';
import { Crowd, loadKit, type Item } from './batch';
import { CLUTTER, tint } from './bake';
import { addLamps } from './lamps';
import { dress } from './sand';
import type { BeachApi, BeachInfo, BeachSpots } from './api';

interface RawChunk { t: Record<string, number[]>; s: [string, number, number, number, number, number, number, number, number][] }
const TILT = new Set(['topchan', 'topchanR', 'lounger', 'loungerF', 'loungerP', 'towel', 'mat', 'duck', 'airbed', 'boat', 'pedal', 'kayak', 'banana', 'jetski', 'tBench']);
const WATER = new Set(['buoy']); const MOLE = new Set(['fisher', 'bucketfish', 'ladder']);
/** [radius or w,d , height] for collision, near chunks only */
const SOLID: Record<string, [number, number, number]> = { topchan: [0.7, 1.85, 0.4], topchanR: [0.7, 1.85, 0.45], lounger: [0.66, 1.7, 0.45], loungerF: [0.66, 2, 0.45], loungerP: [0.66, 2, 0.45], parasol: [0.1, 0, 2.2], parasolShut: [0.1, 0, 2.2], straw: [0.12, 0, 2.2], cabin: [0.95, 0, 2], cabinBox: [1.2, 0, 2], boat: [1.3, 3.7, 0.8], kayak: [0.55, 3.2, 0.4], pedal: [1.8, 3.1, 1.2], banana: [1.2, 5, 0.8], jetski: [0.9, 2.5, 1], urn: [0.26, 0, 0.6], urnM: [0.24, 0, 0.7], shower: [0.1, 0, 2.3], shack: [4, 2.7, 2.8], fridge: [1.3, 0.65, 0.9], corn: [0.5, 0, 1.2], barrel: [2.2, 1.1, 1.7], medpost: [3.2, 2.6, 2.8], rentHut: [1.6, 1.6, 2.4], bungalow: [2.7, 2.3, 0.5], tLamp: [0.08, 0, 4], tBench: [1.8, 0.5, 0.5], tUrn: [0.22, 0, 0.7], tPost: [0.22, 0, 1.5], mural: [9, 0.4, 2.3], fountainDrink: [0.3, 0, 0.95], trainer: [0.3, 0, 1.8], bikeRack: [2.5, 0.6, 0.7], volleyBench: [2.2, 0.35, 0.45], swing: [0.18, 0, 3] };

export default function create(): System {
  let sandy = false, tries = 0; let streamer: ChunkStreamer | null = null; let crowd: Crowd | null = null, dirty = false; const shown = new Set<Item[]>();
  return {
    name: 'beach', order: 142,
    init(ctx: GameContext) {
      const raw = new Map<string, Promise<RawChunk | null>>();
      void ctx.busy.track((async () => {
        const kit = loadKit(), index = await fetchJson<{ chunk: number; chunks: string[]; beaches: BeachInfo[] }>('data/beach/index.json');
        if (!index) return;
        const have = new Set(index.chunks), list = index.beaches.filter((b) => b.box), cache = new Map<string, Promise<BeachSpots | null>>();
        const api: BeachApi = {
          list,
          nearest(x, z, max = 60) { let best: BeachInfo | null = null, bd = max; for (const b of list) { const [x0, z0, x1, z1] = b.box!; const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)); if (d < bd) { bd = d; best = b; } } return best; },
          spots(id) { let p = cache.get(id); if (!p) cache.set(id, (p = fetchJson<BeachSpots>(`data/beach/spots/${id}.json`).catch(() => null))); return p; },
        };
        ctx.provide('beach', api);
        const p = ctx.debug.params, s = p.get('sys')?.split(',');
        if (!(s && !s.includes('terrain')) && !p.get('nosys')?.split(',').includes('terrain')) await Promise.race([ctx.when('terrain'), new Promise((r) => setTimeout(r, 8000))]);
        crowd = new Crowd(ctx, 'beach', await kit, 9000); ctx.scene.add(crowd.group);
        streamer = new ChunkStreamer(ctx, { name: 'beach', chunkSize: index.chunk, lods: [150, 500], maxConcurrent: 2, load: (cx, cz, lod, sig) => load(ctx, have, raw, index.chunk, cx, cz, lod, sig) });
        ctx.bus.on('terrain:ready', () => streamer?.reset());
        ctx.bus.on('settings:changed', (e) => { if (e.key === 'density' || e.key === 'quality') streamer?.reset(); });
      })(), 'beach:index');
    },
    update(_dt: number, ctx: GameContext) { if (!sandy && tries < 1200 && ++tries % 10 === 1) { try { sandy = dress(ctx); } catch (e) { sandy = true; console.error('[beach] sand', e); } } streamer?.update(); if (dirty && crowd) { dirty = false; crowd.set([...shown].flat()); } },
    dispose() { streamer?.reset(); crowd?.dispose(); crowd = null; },
  };

  async function load(ctx: GameContext, have: Set<string>, raw: Map<string, Promise<RawChunk | null>>, size: number, cx: number, cz: number, lod: number, sig: AbortSignal): Promise<ChunkHandle | null> {
    const key = cx + '_' + cz; if (!have.has(key)) return null;
    let p = raw.get(key); if (!p) raw.set(key, (p = fetchJson<RawChunk>(`data/beach/chunks/${key}.json`)));
    const c = await p; if (!c || sig.aborted) return null;
    const types = Object.keys(c.t), out: Item[] = [], statics: StaticShape[] = [], lamps: { x: number; y: number; z: number }[] = [];
    const lm = ctx.use<{ cleared(l: string, x: number, z: number): boolean }>('landmarks'), H = (x: number, z: number) => ctx.terrain.heightAt(x, z);
    const real = ctx.terrain.ready; void size;
    types.forEach((t) => {
      if (!crowd!.has(t)) return; const thin = ctx.settings.density < 1 && CLUTTER.has(t);
      const a = c.t[t], tilt = TILT.has(t), wet = WATER.has(t), mole = MOLE.has(t), sol = SOLID[t];
      for (let i = 0; i < a.length; i += 5) {
        const x = a[i] / 100, z = a[i + 1] / 100, yaw = a[i + 2] / 1000; if (lm?.cleared('props', x, z)) continue;
        const h = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1; if (thin && h > 0.35 + 0.65 * ctx.settings.density) continue;
        let y = 0, pitch = 0, roll = 0;
        if (wet) { if (real && H(x, z) > -0.2) continue; }
        else if (mole) { y = ctx.collision.groundAt(x, z); if (y < 0.35) { if (real) continue; y = 1.4; } }
        else {
          y = H(x, z); if (real && y < 0.08 && ctx.terrain.waterAt(x, z) === 1) continue;
          if (tilt) { const s = Math.sin(yaw), k = Math.cos(yaw), f = H(x + s * 0.8, z + k * 0.8), b = H(x - s * 0.8, z - k * 0.8), r = H(x + k * 0.5, z - s * 0.5), l = H(x - k * 0.5, z + s * 0.5); pitch = -Math.atan2(f - b, 1.6); roll = Math.atan2(r - l, 1); }
          else if (sol && sol[1] > 1.5) { const s = Math.sin(yaw), k = Math.cos(yaw), w = sol[0] / 2, d = sol[1] / 2; let lo = y; for (const [u, v] of [[-w, d], [w, d], [-w, -d], [w, -d]]) lo = Math.min(lo, H(x + u * k + v * s, z - u * s + v * k)); y = Math.max(lo + 0.02, y - 0.35); }
        }
        out.push({ type: t, x, y, z, yaw, pitch, roll, a: tint(a[i + 3]), b: tint(a[i + 4]), light: 0.9 + h * 0.16 });
        if (t === 'tLamp') lamps.push({ x: x + Math.sin(yaw) * 0.3, y: y + 3.85, z: z + Math.cos(yaw) * 0.3 });
        if (lod === 0 && sol) {
          if (!sol[1]) statics.push({ kind: 'circle', x, z, r: sol[0], y0: y - 0.2, y1: y + sol[2], tag: 'prop' });
          else { const s = Math.sin(yaw), k = Math.cos(yaw), w = sol[0] / 2, d = sol[1] / 2, ring: number[] = []; for (const [u, v] of [[-w, d], [w, d], [w, -d], [-w, -d]]) ring.push(x + u * k + v * s, z - u * s + v * k); statics.push({ kind: 'poly', ring, y0: y - 0.2, y1: y + sol[2], tag: 'prop' }); }
        }
      }
    });
    // pictures hang on the props: unit quads of the sign atlas, scaled
    for (const q of c.s) if (!lm?.cleared('props', q[7], q[8])) out.push({ type: 'pic:' + q[0], x: q[1], y: H(q[7], q[8]) + q[3], z: q[2], yaw: q[4], s: q[5], glow: q[6] });
    if (!out.length) return null; shown.add(out); dirty = true;
    const group = 'beach:' + key; if (statics.length) ctx.collision.addStatic(group, statics);
    const off = lamps.length ? addLamps(ctx, group + ':' + lod, lamps) : null;
    return { dispose() { shown.delete(out); dirty = true; if (statics.length) ctx.collision.removeGroup(group); off?.(); } };
  }
}
