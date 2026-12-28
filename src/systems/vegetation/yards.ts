// Courtyard masks streamed at run time (see yardmask.ts, which the pipeline shares).
import { fetchJson } from '@/core/net';
import type { YardIndex, YardTile } from '../courtyards/format';
import { YT, rasterYards, type YardMask } from './yardmask';
export * from './yardmask';

export class Yards {
  private index: Promise<Set<string>> | null = null; private tiles = new Map<string, YardMask | null>(); private wait = new Map<string, Promise<YardMask | null>>();
  onload: () => void = () => {};
  load(cx: number, cz: number): Promise<YardMask | null> {
    const k = cx + '_' + cz; let p = this.wait.get(k); if (p) return p;
    this.index ??= fetchJson<YardIndex>('data/courtyards/index.json').then((i) => new Set(i?.tiles ?? []), () => new Set<string>());
    p = this.index.then(async (s) => { const t = s.has(k) ? await fetchJson<YardTile>(`data/courtyards/t/${k}.json`) : null; return t ? rasterYards(t, cx, cz) : null; }).catch(() => null).then((m) => { this.tiles.set(k, m); if (m) this.onload(); return m; });
    this.wait.set(k, p); return p;
  }
  /** flags at a point; loads the tile in the background when it is not there yet */
  at(x: number, z: number): number { const cx = Math.floor(x / YT), cz = Math.floor(z / YT), t = this.tiles.get(cx + '_' + cz); if (t === undefined) { void this.load(cx, cz); return 0; } return t ? t.m.at(x, z) : 0; }
  /** drop rasters far from the player */
  trim(x: number, z: number) { for (const k of this.tiles.keys()) { const [a, b] = k.split('_').map(Number); if (Math.hypot((a + 0.5) * YT - x, (b + 0.5) * YT - z) > 900) { this.tiles.delete(k); this.wait.delete(k); } } }
}
