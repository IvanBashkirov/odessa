// Sculpts every body / garment / prop and packs them:  pnpm exec tsx assets-src/characters/build.ts [--only a,b] [--jobs 7]
// → public/assets/models/characters/pack.json + pack.bin      (part cache in data/work/characters/parts)
import { MeshoptSimplifier } from 'meshoptimizer';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bake, type Baked } from './bake';
import { makeBody } from './body';
import { allParts } from './parts';
import { bakeProp, defineProps, PROPS } from './props';

const ROOT = path.resolve(import.meta.dirname, '../..'), TMP = path.join(ROOT, 'data/work/characters/parts'), OUT = path.join(ROOT, 'public/assets/models/characters');
const arg = (k: string) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
fs.mkdirSync(TMP, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
await MeshoptSimplifier.ready;
defineProps();
const F = ['pos', 'nor', 'uv', 'si', 'sw', 'col', 'misc', 'cover', 'idx'] as const;
const save = (b: Baked) => fs.writeFileSync(path.join(TMP, `${b.sex}_${b.name}.json`), JSON.stringify({ ...b, ...Object.fromEntries(F.map((k) => [k, Array.from(b[k], (v) => (k === 'pos' || k === 'nor' || k === 'uv' ? +v.toFixed(5) : v))])) }));

const work = arg('work');
if (work) { // child: "m:tshirt,f:robe"
  const bodies = { m: makeBody('m'), f: makeBody('f') }, parts = { m: allParts(bodies.m), f: allParts(bodies.f) };
  for (const w of work.split(',')) {
    const [sx, name] = w.split(':') as ['m' | 'f', string], t = Date.now(), p = parts[sx].find((q) => q.name === name)!;
    try { const b = bake(bodies[sx], p, parts[sx]); save(b); console.log(`${sx} ${name} ${b.tris} tris ${b.n} verts ${Date.now() - t} ms`); } catch (e) { console.error('FAILED', w, e); process.exitCode = 1; }
  }
} else {
  const names = { m: allParts(makeBody('m')).map((p) => p.name), f: allParts(makeBody('f')).map((p) => p.name) };
  const only = arg('only')?.split(',');
  const jobs = (['m', 'f'] as const).flatMap((s) => names[s].filter((n) => !only || only.includes(n) || only.includes(s + ':' + n)).map((n) => s + ':' + n));
  if (arg('pack') === undefined) {
    const N = Number(arg('jobs') ?? 4), queue = [...jobs];
    await Promise.all(Array.from({ length: Math.min(N, queue.length) }, async () => {
      while (queue.length) { const w = queue.splice(0, 3).join(','); await new Promise<void>((res) => { const c = spawn('pnpm', ['-s', 'exec', 'tsx', import.meta.filename, '--work', w], { stdio: 'inherit', cwd: ROOT }); c.on('exit', () => res()); }); }
    }));
  }
  // ── pack
  const chunks: Buffer[] = []; let off = 0; const meta: any[] = [];
  const put = (a: ArrayBufferView) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4, o = off; chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; return o; };
  for (const s of ['m', 'f'] as const) {
    const all: Baked[] = [];
    for (const n of names[s]) { const f = path.join(TMP, `${s}_${n}.json`); if (fs.existsSync(f)) all.push(JSON.parse(fs.readFileSync(f, 'utf8'))); else console.warn('missing', s, n); }
    for (const n of Object.keys(PROPS)) { const b = bakeProp(n, s); if (b) all.push(b); }
    for (const b of all) {
      const pos = Int16Array.from(b.pos, (v) => Math.max(-32767, Math.min(32767, Math.round(v * 8000)))), nor = new Int8Array(b.n * 4);
      for (let i = 0; i < b.n; i++) for (let c = 0; c < 3; c++) nor[i * 4 + c] = Math.round(b.nor[i * 3 + c] * 127);
      const uv = Int16Array.from(b.uv, (v) => Math.max(-32767, Math.min(32767, Math.round(v * 8000))));
      const order = names[s];
      meta.push({ name: b.name, sex: s, layer: b.layer, slot: b.slot, feature: b.feature, n: b.n, tris: b.tris, coverBytes: b.coverBytes, coverIndex: order.indexOf(b.name),
        pos: put(pos), nor: put(nor), uv: put(uv), si: put(Uint8Array.from(b.si)), sw: put(Uint8Array.from(b.sw)), col: put(Uint8Array.from(b.col)), misc: put(Uint8Array.from(b.misc)), cover: put(Uint8Array.from(b.cover)), idx: put(Uint16Array.from(b.idx)) });
    }
  }
  const bin = Buffer.concat(chunks);
  fs.writeFileSync(path.join(OUT, 'pack.bin'), bin); fs.writeFileSync(path.join(OUT, 'pack.json'), JSON.stringify({ version: Date.now(), scale: 8000, parts: meta }));
  console.log(`packed ${meta.length} parts, ${(bin.length / 1e6).toFixed(2)} MB, tris ${meta.reduce((a, m) => a + m.tris, 0)}`);
}
