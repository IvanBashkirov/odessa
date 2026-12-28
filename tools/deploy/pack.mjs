// After the build: store every .bin of the output as <name>.binz and drop the original (format: see zfetch.ts).
//   node tools/deploy/pack.mjs [dist]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const dist = path.resolve(process.argv[2] ?? 'data/work/deploy/dist');
let n = 0, before = 0, after = 0;

// filter 1: Uint16 grid, zig-zagged difference from the predictor left + up − up-left, low bytes then high bytes
const grid16 = (raw, cols, rows) => {
  const cnt = cols * rows, a = new Uint16Array(raw.buffer, raw.byteOffset, cnt), out = Buffer.alloc(9 + 2 * cnt);
  out[0] = 1; out.writeUInt32LE(cols, 1); out.writeUInt32LE(rows, 5);
  for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
    const L = c ? a[i - 1] : 0, U = r ? a[i - cols] : 0, UL = r && c ? a[i - cols - 1] : 0;
    let d = (a[i] - (L + U - UL)) & 65535; if (d >= 32768) d -= 65536; // int16, exact modulo 2^16
    const zz = ((d << 1) ^ (d >> 15)) & 65535;
    out[9 + i] = zz & 255; out[9 + cnt + i] = zz >> 8;
  }
  // prove the round trip with the decoder's own arithmetic before trusting it
  const b = new Uint16Array(cnt);
  for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
    const zz = out[9 + i] | (out[9 + cnt + i] << 8), d = (zz >>> 1) ^ -(zz & 1);
    const L = c ? b[i - 1] : 0, U = r ? b[i - cols] : 0, UL = r && c ? b[i - cols - 1] : 0;
    b[i] = (L + U - UL + d) & 65535;
    if (b[i] !== a[i]) throw new Error(`grid16 round trip failed at ${i}`);
  }
  return out;
};
const special = new Map();
try {
  const m = JSON.parse(fs.readFileSync(path.join(dist, 'data/terrain/meta.json'), 'utf8'));
  special.set(path.join(dist, 'data/terrain/height.bin'), (raw) => (raw.length === m.cols * m.rows * 2 && raw.byteOffset % 2 === 0 ? grid16(raw, m.cols, m.rows) : null));
} catch { /* no terrain: nothing special */ }

const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.bin')) {
      const raw = fs.readFileSync(p);
      const body = special.get(p)?.(raw) ?? Buffer.concat([Buffer.from([0]), raw]);
      const z = zlib.gzipSync(body, { level: 9 });
      if (body[0] !== 0) console.log(`  ${path.relative(dist, p)}: ${(raw.length / 1048576).toFixed(1)} MB -> ${(z.length / 1048576).toFixed(2)} MB (filter ${body[0]})`);
      fs.writeFileSync(p + 'z', z); fs.unlinkSync(p); n++; before += raw.length; after += z.length;
    } else if (e.name === '.DS_Store' || e.name === '.metadata_never_index') fs.unlinkSync(p);
  }
};
walk(dist);
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log(`packed ${n} .bin files: ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
