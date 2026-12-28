// Carve the figures of src/landmarks/{falz-fein,archaeology} once and ship them:  pnpm -s exec tsx --tsconfig tsconfig.json assets-src/landmarks2/pack.ts
import fs from 'node:fs'; import zlib from 'node:zlib';
import { Mason, sculpt, packCarved } from '@/systems/landmarks/kit';
import { atlas } from '../../src/landmarks/falz-fein/atlas'; import { laocoon } from '../../src/landmarks/archaeology/laocoon';
import { caryatid } from '../../src/landmarks/bristol/caryatid';
const all = ((globalThis as any).__carved = new Map());
for (const [f, cell] of [[atlas(), 0.024], [laocoon(), 0.036], [caryatid(), 0.034]] as const) sculpt(new Mason(), f.f, f.bounds, cell);
const z = zlib.gzipSync(packCarved(all), { level: 9 }); fs.writeFileSync('public/assets/models/landmarks2/sculpt.bin.gz', z); console.log(all.size, 'figures', z.length, 'bytes');
