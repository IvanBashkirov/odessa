//   pnpm exec tsx tools/pipeline/roads/build.ts            everything
//   … --graph      graph only        … --tiles   tiles only      … --area x0,z0,x1,z1   only tiles in that world box
import { buildNet } from './net.ts';
import { buildGraph } from './graphout.ts';
const t0 = Date.now();
const log = (...a: any[]) => console.log(`[roads ${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const has = (f: string) => process.argv.includes('--' + f);
const net = buildNet(log);
const g = buildGraph(net, log);
if (!has('graph')) { const { buildTiles } = await import('./tiles.ts'); await buildTiles(net, g, log); }
log('done');
