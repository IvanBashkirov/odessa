// Coastline chain (land on the left) → one closed land ring covering the grid + a wide surround.
import { loadOsm, project, type OsmWay } from '../../lib/osm.ts';
import { lonToX, latToZ } from '../../../src/shared/coords.ts';

let chainCache: number[] | null = null;
export function coastChain(): number[] {
  if (chainCache) return chainCache;
  const ways = (loadOsm('coastline') as OsmWay[]).filter((w) => w.tags?.natural === 'coastline');
  const byStart = new Map(ways.map((w) => [w.nodes[0], w]));
  const ends = new Set(ways.map((w) => w.nodes[w.nodes.length - 1]));
  let best: OsmWay[] = [];
  for (const s of ways) if (!ends.has(s.nodes[0])) {
    const ch: OsmWay[] = []; const seen = new Set<OsmWay>();
    for (let w: OsmWay | undefined = s; w && !seen.has(w); w = byStart.get(w.nodes[w.nodes.length - 1])) { ch.push(w); seen.add(w); }
    if (ch.length > best.length) best = ch;
  }
  if (best.length < ways.length) console.warn(`[coast] chain uses ${best.length}/${ways.length} ways`);
  const geom = best.flatMap((w, i) => (i ? w.geometry.slice(1) : w.geometry));
  return (chainCache = project(geom));
}
export function coastRing(): number[] {
  return [...coastChain(), lonToX(31.0812567), latToZ(47.3), lonToX(29.7), latToZ(47.3), lonToX(29.7), latToZ(46.19463)];
}
