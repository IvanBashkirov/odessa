// Elevation tiles (AWS Terrain Tiles, terrarium PNG) — download (cached in data/raw/dem) and sample.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { worldToGeo } from '../../../src/shared/coords.ts';

const DIR = path.resolve('data/raw/dem');
const URL_BASE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';

export const lonToTile = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
export const latToTile = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * 2 ** z;
};

async function fetchTile(z: number, x: number, y: number): Promise<Buffer> {
  const f = path.join(DIR, String(z), `${x}_${y}.png`);
  if (fs.existsSync(f)) return fs.readFileSync(f);
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`${URL_BASE}/${z}/${x}/${y}.png`, { headers: { 'User-Agent': 'terrain-build/1.0' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = Buffer.from(await r.arrayBuffer());
      fs.mkdirSync(path.dirname(f), { recursive: true });
      const tmp = f + '.' + process.pid + '.tmp';
      fs.writeFileSync(tmp, b); fs.renameSync(tmp, f);
      return b;
    } catch (e) { if (i >= 4) throw e; await new Promise((r) => setTimeout(r, 400 * (i + 1))); }
  }
}

/** Mosaic of decoded tiles with bicubic (Catmull-Rom) sampling in world space. */
export class Dem {
  z: number; x0: number; y0: number; w: number; h: number; data: Float32Array;
  constructor(z: number, x0: number, y0: number, w: number, h: number, data: Float32Array) {
    this.z = z; this.x0 = x0; this.y0 = y0; this.w = w; this.h = h; this.data = data;
  }
  static async load(z: number, minX: number, minZ: number, maxX: number, maxZ: number): Promise<Dem> {
    const nw = worldToGeo(minX, minZ), se = worldToGeo(maxX, maxZ);
    const tx0 = Math.floor(lonToTile(nw.lon, z)), tx1 = Math.floor(lonToTile(se.lon, z));
    const ty0 = Math.floor(latToTile(nw.lat, z)), ty1 = Math.floor(latToTile(se.lat, z));
    const w = (tx1 - tx0 + 1) * 256, h = (ty1 - ty0 + 1) * 256;
    const data = new Float32Array(w * h);
    const jobs: [number, number][] = [];
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) jobs.push([x, y]);
    console.log(`[dem] z${z}: ${jobs.length} tiles`);
    await Promise.all(Array.from({ length: 16 }, async () => {
      for (let j = jobs.pop(); j; j = jobs.pop()) {
        const [x, y] = j;
        const png = PNG.sync.read(await fetchTile(z, x, y));
        const ox = (x - tx0) * 256, oy = (y - ty0) * 256;
        for (let r = 0; r < 256; r++) for (let c = 0; c < 256; c++) {
          const i = (r * 256 + c) * 4;
          data[(oy + r) * w + ox + c] = png.data[i] * 256 + png.data[i + 1] + png.data[i + 2] / 256 - 32768;
        }
      }
    }));
    return new Dem(z, tx0 * 256, ty0 * 256, w, h, data);
  }
  at(x: number, z: number): number {
    const g = worldToGeo(x, z);
    const fx = lonToTile(g.lon, this.z) * 256 - this.x0 - 0.5, fy = latToTile(g.lat, this.z) * 256 - this.y0 - 0.5;
    const cx = Math.floor(fx), cy = Math.floor(fy), tx = fx - cx, ty = fy - cy;
    const col = (r: number) => cubic(this.px(cx - 1, r), this.px(cx, r), this.px(cx + 1, r), this.px(cx + 2, r), tx);
    return cubic(col(cy - 1), col(cy), col(cy + 1), col(cy + 2), ty);
  }
  private px(c: number, r: number) {
    c = c < 0 ? 0 : c >= this.w ? this.w - 1 : c; r = r < 0 ? 0 : r >= this.h ? this.h - 1 : r;
    return this.data[r * this.w + c];
  }
}
function cubic(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
