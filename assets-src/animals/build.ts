// Sculpts every animal and packs it:  pnpm exec tsx assets-src/animals/build.ts [cat,dog,birds,small]  (cached per part, single process, ~1.5 min for all)
// → public/assets/models/animals/animals.{json,bin}
import { MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';
import type { Geo } from './common';
const ROOT = path.resolve(import.meta.dirname, '../..'), TMP = path.join(ROOT, 'data/work/animals/parts'), OUT = path.join(ROOT, 'public/assets/models/animals'); fs.mkdirSync(TMP, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
await MeshoptSimplifier.ready;
const jobs: Record<string, () => Promise<Geo[]>> = { cat: async () => (await import('./cat')).buildCats(), dog: async () => (await import('./dog')).buildDogs(), birds: async () => (await import('./birds')).buildBirds(), small: async () => (await import('./small')).buildSmall() };
const want = process.argv[2]?.split(',') ?? Object.keys(jobs); const all: Geo[] = [];
for (const k of Object.keys(jobs)) { const f = path.join(TMP, k + '.json'); if (want.includes(k) || !fs.existsSync(f)) { const g = await jobs[k](); fs.writeFileSync(f, JSON.stringify(g)); all.push(...g); } else all.push(...JSON.parse(fs.readFileSync(f, 'utf8'))); }
const chunks: Buffer[] = []; let off = 0; const put = (a: ArrayBufferView) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = off, p = (4 - (b.length % 4)) % 4; chunks.push(b, Buffer.alloc(p)); off += b.length + p; return o; };
const meta = all.map((g) => { const n = g.pos.length / 3; let r = 0; for (let i = 0; i < g.pos.length; i++) r = Math.max(r, Math.abs(g.pos[i])); const q = r / 32767, nor = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) nor[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, g.nor[i * 3 + c])) * 127); const pos = new Int16Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) pos[i * 4 + c] = Math.round(g.pos[i * 3 + c] / q);
  const [, ordered] = [0, Uint16Array.from(g.idx)]; return { species: g.species, name: g.name, lod: g.lod, n, tris: g.idx.length / 3, q, pos: put(pos), nor: put(nor), col: put(Uint8Array.from(g.col)), si: put(Uint8Array.from(g.si)), sw: put(Uint8Array.from(g.sw)), misc: put(Uint8Array.from(g.misc)), idx: put(ordered) }; });
fs.writeFileSync(path.join(OUT, 'animals.bin'), Buffer.concat(chunks)); fs.writeFileSync(path.join(OUT, 'animals.json'), JSON.stringify({ version: 1, geos: meta })); console.log(`packed ${meta.length} meshes, ${(off / 1e6).toFixed(2)} MB`);
