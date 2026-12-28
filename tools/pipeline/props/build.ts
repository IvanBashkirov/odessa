// Props pipeline: pnpm exec tsx tools/pipeline/props/build.ts     (≈ 1–2 min, ~2 GB RAM)
// Needs public/data/{roads,buildings (t, a),infra/poles.bin,vegetation/n,districts.json}: run after roads, buildings, vegetation, infra; before courtyards.
// PROPS_TILES=3_8,1_5 publishes only those 512 m tiles (~16 s). Output: public/data/props/{index.json,t/*.json} (format: src/systems/props/format.ts)
import { counts, fenced, keepClear, log, mode, obstacles, roads, write } from './world.ts';
import { closeEnds, looseGates, osmBarriers, plotLines, privateFences } from './barriers.ts';
import { avenues, blocks, loadAprons, wallside } from './street.ts';
import { cemeteries, furniture, memory, play, promenades, playgrounds, stops, terraces, trade, transit, yards } from './places.ts';
loadAprons(); keepClear(); osmBarriers(); looseGates(); privateFences(); plotLines(); closeEnds(); obstacles(); furniture(); memory(); transit(); play(); terraces(); promenades(); mode.yardLife = true; yards(); mode.yardLife = false; trade(); mode.yardLife = true; blocks(); mode.yardLife = false; avenues(); wallside(); cemeteries(); closeEnds(true);
{ // self-check: nothing solid may lie across a street or walkway
  const chk = (n: number, edge: (i: number) => any, tag: string) => { let bad = 0, segs = 0; const ex: string[] = []; for (let i = 0; i < n; i++) { const e = edge(i); if (e.bridge || e.tunnel || e.passage || e.restricted) continue; for (let k = 0; k + 3 < e.pts.length; k += 2) { segs++; if (fenced(e.pts[k], e.pts[k + 1], e.pts[k + 2], e.pts[k + 3])) { bad++; if (ex.length < 6) ex.push(`${Math.round(e.pts[k])},${Math.round(e.pts[k + 1])}`); } } } log(tag, 'segments', segs, 'crossed by a barrier', bad, ex.join(' ')); };
  chk(roads.graph.edgeCount, (i) => roads.graph.edge(i), 'roads'); chk(roads.walk.edgeCount, (i) => roads.walk.edge(i), 'walkways');
}
for (const k in counts) counts[k] = Math.round(counts[k]); await write({ stops, playgrounds }); log(JSON.stringify(counts));
