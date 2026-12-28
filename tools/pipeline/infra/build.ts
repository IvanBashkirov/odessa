// pnpm exec tsx tools/pipeline/infra/build.ts      → public/data/infra/{tiles/*.bin, index.json, signals.json, hv.json, poles.bin}
import fs from 'node:fs';
const t0 = performance.now();
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const want = (n: string) => !only || only.includes(n);
await import('./world.ts');
if (want('ohl')) await import('./ohl.ts');
for (const m of ['signals', 'signs', 'lamps', 'utility', 'heads', 'ads', 'towers', 'floods']) if (want(m) && fs.existsSync(new URL(`./${m}.ts`, import.meta.url))) { const t = performance.now(); await import(`./${m}.ts`); console.log(`  ${m} ${(performance.now() - t | 0)} ms`); }
const { writeTiles, atomic, dropOld, insts, wires, faces } = await import('./out.ts');
const { T, LAMP_INFO } = await import('../../../src/systems/infra/format.ts');
const r = writeTiles('public/data/infra/tiles');
const pp = new Float32Array(insts.filter((i) => !i.y).flatMap((i) => [i.x, i.z])); atomic('public/data/infra/poles.bin', Buffer.from(pp.buffer));
atomic('public/data/infra/index.json', JSON.stringify({ version: 1, tile: 512, tiles: r.tiles })); dropOld('public/data/infra/tiles', r.tiles);
console.log('[levels] rejected', (await import('./levels.ts')).why);
const cnt: Record<string, number> = {}; const nm = Object.fromEntries(Object.entries(T).map(([k, v]) => [v, k]));
for (const i of insts) cnt[nm[i.type]] = (cnt[nm[i.type]] || 0) + 1;
console.log(cnt); console.log(`inst ${insts.length} wires ${wires.length} faces ${faces.length} lamps ${insts.filter((i) => LAMP_INFO[i.type]).length} tiles ${r.tiles.length} ${(r.bytes / 1e6).toFixed(1)} MB in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
