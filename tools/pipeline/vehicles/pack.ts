// Packs data/work/vehicles/models/*.{json,bin} (from assets-src/vehicles/build.py) into public/data/vehicles/fleet.{json,bin}
import fs from 'node:fs';
import path from 'node:path';
const dir = 'data/work/vehicles/models', out = 'public/data/vehicles';
fs.mkdirSync(out, { recursive: true });
const types: Record<string, any> = {}; const bufs: Buffer[] = []; let off = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); const b = fs.readFileSync(path.join(dir, f.replace('.json', '.bin')));
  for (const p of j.parts) p.off += off;
  types[j.id] = { meta: j.meta, parts: j.parts };
  const pad = (4 - (b.length % 4)) % 4; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad;
}
const b_ = path.join(out, 'fleet.bin'), j_ = path.join(out, 'fleet.json'); fs.writeFileSync(b_ + '.tmp', Buffer.concat(bufs)); fs.writeFileSync(j_ + '.tmp', JSON.stringify({ types })); fs.renameSync(b_ + '.tmp', b_); fs.renameSync(j_ + '.tmp', j_);
console.log(`fleet: ${Object.keys(types).length} types, ${(off / 1048576).toFixed(1)} MB`);
