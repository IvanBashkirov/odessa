// Node-side loader for the shared heightfield (public/data/terrain). Use in pipeline steps that need ground heights.
//   const T = loadTerrain();  T.heightAt(x, z)
// Returns a flat stub (with a warning) if the terrain has not been built yet.
import fs from 'node:fs';
import path from 'node:path';
import { Heightfield, type HeightfieldMeta } from '../../src/shared/heightfield.ts';

export function loadTerrain(dir = path.resolve('public/data/terrain')): Heightfield {
  const metaFile = path.join(dir, 'meta.json');
  if (!fs.existsSync(metaFile)) {
    console.warn('[terrain] public/data/terrain/meta.json missing — using FLAT terrain');
    const meta: HeightfieldMeta = { version: 0, minX: 0, minZ: 0, cell: 1, cols: 1, rows: 1, heightScale: 1, heightOffset: 0 };
    return new Heightfield(meta, new Uint16Array(1));
  }
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')) as HeightfieldMeta;
  const buf = fs.readFileSync(path.join(dir, 'height.bin'));
  const data = new Uint16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  let water: Uint8Array | null = null;
  const wf = path.join(dir, 'water.bin');
  if (fs.existsSync(wf)) water = new Uint8Array(fs.readFileSync(wf));
  return new Heightfield(meta, data, water);
}
