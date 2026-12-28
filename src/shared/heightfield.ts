// The ONE terrain height source for the whole project (runtime + pipeline).
// File format (written by the terrain pipeline, read by everyone):
//   public/data/terrain/meta.json  -> HeightfieldMeta
//   public/data/terrain/height.bin -> Uint16 LE, row-major, row 0 = minZ (north edge), col 0 = minX (west edge)
//                                     metres = value * heightScale + heightOffset
//   public/data/terrain/water.bin  -> optional Uint8 mask, same grid: 0 = land, 1 = sea, 2 = liman/lake/pond
// Sea level is y = 0. Sea floor is negative.

export interface HeightfieldMeta {
  version: number;
  minX: number; minZ: number;
  /** grid spacing in metres */
  cell: number;
  cols: number; rows: number;
  heightScale: number; heightOffset: number;
  hasWater?: boolean;
}

export class Heightfield {
  readonly meta: HeightfieldMeta;
  readonly data: Uint16Array;
  readonly water: Uint8Array | null;
  constructor(meta: HeightfieldMeta, data: Uint16Array, water: Uint8Array | null = null) {
    this.meta = meta; this.data = data; this.water = water;
  }

  private sample(c: number, r: number): number {
    const m = this.meta;
    c = c < 0 ? 0 : c >= m.cols ? m.cols - 1 : c;
    r = r < 0 ? 0 : r >= m.rows ? m.rows - 1 : r;
    return this.data[r * m.cols + c] * m.heightScale + m.heightOffset;
  }

  /** Bilinear ground height (metres above sea level) at world x,z. Clamped at the edges. */
  heightAt(x: number, z: number): number {
    const m = this.meta;
    const fx = (x - m.minX) / m.cell, fz = (z - m.minZ) / m.cell;
    const c = Math.floor(fx), r = Math.floor(fz);
    const tx = fx - c, tz = fz - r;
    const h00 = this.sample(c, r), h10 = this.sample(c + 1, r);
    const h01 = this.sample(c, r + 1), h11 = this.sample(c + 1, r + 1);
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  /** Unit normal (nx, ny, nz) by central differences. */
  normalAt(x: number, z: number, out: { x: number; y: number; z: number } = { x: 0, y: 1, z: 0 }) {
    const e = this.meta.cell;
    const dx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const dz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    const nx = -dx, ny = 2 * e, nz = -dz;
    const l = Math.hypot(nx, ny, nz) || 1;
    out.x = nx / l; out.y = ny / l; out.z = nz / l;
    return out;
  }

  /** 0 = land, 1 = sea, 2 = inland water (nearest cell). Falls back to height < 0 when there is no mask. */
  waterAt(x: number, z: number): number {
    const m = this.meta;
    if (!this.water) return this.heightAt(x, z) < -0.05 ? 1 : 0;
    let c = Math.round((x - m.minX) / m.cell), r = Math.round((z - m.minZ) / m.cell);
    c = c < 0 ? 0 : c >= m.cols ? m.cols - 1 : c;
    r = r < 0 ? 0 : r >= m.rows ? m.rows - 1 : r;
    return this.water[r * m.cols + c];
  }
}
