// Courtyards: finds every enclosed yard and every Soviet entrance side, furnishes them, writes 256 m tiles.
//   pnpm exec tsx tools/pipeline/courtyards/build.ts          (one thread, about a minute; `--only bx,bz` builds one 512 m block to data/work)
// Re-run after buildings, vegetation, props, infra or vehicles changed.
import fs from 'node:fs';
import { log } from './world.ts';
import { detect } from './detect.ts';
import { compose } from './compose.ts';
import { soviet } from './soviet.ts';
import { ITEM_NAMES } from '../../../src/systems/courtyards/items.ts';
import { TILE, YARD_KINDS, type YardRec } from '../../../src/systems/courtyards/format.ts';

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',').map(Number) : null;
const tiles = new Map<string, YardRec[]>(), counts: Record<string, number> = {}; let fail = 0; const items: Record<string, number> = {};
const add = (y: YardRec, x: number, z: number) => { const k = Math.floor(x / TILE) + '_' + Math.floor(z / TILE), l = tiles.get(k); if (l) l.push(y); else tiles.set(k, [y]); const n = YARD_KINDS[y.k]; counts[n] = (counts[n] ?? 0) + 1; counts.items = (counts.items ?? 0) + y.o.length; counts.galleries = (counts.galleries ?? 0) + (y.G?.filter((g) => g[3]).length ?? 0); counts.builtGalleries = (counts.builtGalleries ?? 0) + (y.G?.filter((g) => !g[3]).length ?? 0); counts.stairs = (counts.stairs ?? 0) + (y.S?.length ?? 0); counts.lines = (counts.lines ?? 0) + (y.L?.length ?? 0); counts.tables = (counts.tables ?? 0) + (y.s.table ? 1 : 0); for (const o of y.o) { const q = ITEM_NAMES[o[0]]; items[q] = (items[q] ?? 0) + 1; } };
for (let bz = -14; bz < 38; bz++) for (let bx = -22; bx < 16; bx++) { if (only && (only[0] !== bx || only[1] !== bz)) continue; for (const y of detect(bx, bz)) { try { const r = compose(y); if (r) add(r, y.cx, y.cz); } catch (e) { if (fail++ < 3) console.error(y.id, e); } } }
log('enclosed', JSON.stringify(counts)); if (!only) soviet((r, x, z) => add(r, x, z)); log('all', JSON.stringify(counts), 'failed', fail);
const dir = 'public/data/courtyards', live = dir + '/t', out = only ? 'data/work/courtyards/only' : dir + '/t.new'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); let size = 0, max = 0; for (const [k, y] of tiles) { const s = JSON.stringify({ y }); size += s.length; max = Math.max(max, s.length); fs.writeFileSync(`${out}/${k}.json`, s); }
// published in one move: the game never sees half of a build
if (only) process.exit(0); const old = dir + '/t.old'; fs.rmSync(old, { recursive: true, force: true }); if (fs.existsSync(live)) fs.renameSync(live, old); fs.renameSync(out, live); fs.rmSync(old, { recursive: true, force: true });
const names = fs.readdirSync(live).map((f) => f.split('.')[0]).sort(); fs.writeFileSync(dir + '/index.json', JSON.stringify({ version: 1, items: ITEM_NAMES, tiles: names, counts })); log('tiles', tiles.size, (size / 1e6).toFixed(2) + ' MB, largest', (max / 1024).toFixed(0) + ' kB'); fs.writeFileSync('data/work/courtyards/items.json', JSON.stringify(items, null, 1));
