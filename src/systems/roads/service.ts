import type { GameContext } from '@/core/api';
import { fetchBin, fetchJson } from '@/core/net';
import type { Names, RoadsApi, SurfaceInfo } from './api';
import { SURFACES } from './api';
import { ZL } from './format';
import { decodeRoads, type GraphHeader, type WalkFix } from './graph';

/** 1 m class raster of a loaded near tile: low nibble = surface index + 1, high nibble = zone */
export const ZONES = ['none', 'carriageway', 'sidewalk', 'path', 'plaza', 'tracks', 'sidewalk', 'sidewalk', 'sidewalk'] as const;
/** exactly the lifts the renderer uses */
const LIFT = { road: ZL[1], walk: ZL[2] };

export async function loadService(ctx: GameContext, raster: (x: number, z: number) => number): Promise<RoadsApi | null> {
  const [h, b, fix] = await Promise.all([fetchJson<GraphHeader>('data/roads/graph.json'), fetchBin('data/roads/graph.bin'), fetchJson<WalkFix>('data/roads/walkfix.json').catch(() => null)]);
  if (!h || !b) { console.warn('[roads] graph missing'); return null; }
  const D = decodeRoads(h, b, fix);
  const NONE: SurfaceInfo = { kind: null, zone: 'none', lift: 0 };
  const infos = new Map<number, SurfaceInfo>();
  let sx = NaN, sz = NaN, sn: Names | null = null;
  const api: RoadsApi = {
    ...D,
    nearest: (x, z, d, f) => D.graph.nearest(x, z, d, f),
    streetName(x, z, d = 45) {
      if (Math.abs(x - sx) + Math.abs(z - sz) < 2) return sn;
      sx = x; sz = z;
      return (sn = (D.graph.nearest(x, z, d, { named: true, noService: true }) ?? D.graph.nearest(x, z, d, { named: true }))?.edge.names ?? null);
    },
    route: (a, c, mode) => (mode === 'foot' ? D.walk.route(a, c) : D.graph.route(a, c)),
    surfaceAt(x, z) {
      const v = raster(x, z);
      if (v >= 0) {
        if (!v) return NONE;
        let i = infos.get(v);
        if (!i) infos.set(v, (i = { kind: SURFACES[(v & 15) - 1] ?? 'asphalt', zone: ZONES[v >> 4], lift: ZL[v >> 4] }));
        return i;
      }
      const n = D.graph.nearest(x, z, 14);
      if (!n) return NONE;
      const half = n.edge.width / 2;
      if (n.dist <= half) return { kind: n.edge.surface, zone: 'carriageway', lift: LIFT.road };
      const w = n.side === 'R' ? n.edge.walkR : n.edge.walkL;
      return n.dist <= half + w ? { kind: 'tiles', zone: 'sidewalk', lift: LIFT.walk } : NONE;
    },
    groundHeight(x, z) { return ctx.terrain.heightAt(x, z) + api.surfaceAt(x, z).lift; },
  };
  return api;
}
