// Shore fields: signed distance to the coast, distance to structures, shelter, hard-shore mask. CPU copy + GPU textures.
import * as THREE from 'three';
import { unzlibSync, inflateSync } from 'fflate';
import { fetchBin, fetchJson } from '@/core/net';

export interface GridDef { minX: number; minZ: number; cell: number; cols: number; rows: number; sdfScale: number; clamp: number }
export interface Field { def: GridDef; sdf: Int16Array; aux: Uint8Array; sdfTex: THREE.DataTexture; auxTex: THREE.DataTexture }

const halfOf = (scale: number, offset = 0, signed = true) => {
  const t = new Uint16Array(65536);
  for (let i = 0; i < 65536; i++) t[i] = THREE.DataUtils.toHalfFloat(((signed && i > 32767 ? i - 65536 : i) * scale) + offset);
  return t;
};
export function halfTexture(src: Uint16Array | Int16Array, cols: number, rows: number, scale: number, offset: number, signed: boolean) {
  const lut = halfOf(scale, offset, signed), n = cols * rows, out = new Uint16Array(n);
  for (let i = 0; i < n; i++) out[i] = lut[src[i] & 0xffff];
  const tex = new THREE.DataTexture(out, cols, rows, THREE.RedFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false; tex.unpackAlignment = 1; tex.needsUpdate = true;
  tex.onUpdate = () => { (tex.image as any).data = null; tex.onUpdate = null as any; };
  return tex;
}
const inflate = (b: ArrayBuffer) => { const u = new Uint8Array(b); try { return inflateSync(u); } catch { return unzlibSync(u); } };
const idle = () => new Promise<void>((r) => setTimeout(r, 0));

async function loadOne(name: string, def: GridDef): Promise<Field | null> {
  const [s, a] = await Promise.all([fetchBin(`data/sea/${name}_sdf.bin`), fetchBin(`data/sea/${name}_aux.bin`)]);
  if (!s || !a) return null;
  await idle();
  const raw = inflate(s), sdf = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  let p = 0; for (let i = 0; i < sdf.length; i++) { p = ((p + sdf[i]) << 16) >> 16; sdf[i] = p; }
  await idle();
  const planar = inflate(a), n = def.cols * def.rows, aux = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { aux[i * 4] = planar[i]; aux[i * 4 + 1] = planar[n + i]; aux[i * 4 + 2] = planar[2 * n + i]; aux[i * 4 + 3] = 255; }
  const auxTex = new THREE.DataTexture(aux, def.cols, def.rows, THREE.RGBAFormat, THREE.UnsignedByteType);
  auxTex.minFilter = auxTex.magFilter = THREE.LinearFilter; auxTex.needsUpdate = true;
  await idle();
  return { def, sdf, aux, sdfTex: halfTexture(sdf, def.cols, def.rows, def.sdfScale, 0, true), auxTex };
}

export class ShoreFields {
  near: Field | null = null; far: Field | null = null;
  async load() {
    const m = await fetchJson<{ near: GridDef; far: GridDef }>('data/sea/fields.json');
    if (!m) return false;
    [this.near, this.far] = await Promise.all([loadOne('near', m.near), loadOne('far', m.far)]);
    return !!(this.near && this.far);
  }
  private bil(f: Field, x: number, z: number, get: (i: number) => number) {
    const d = f.def, fx = Math.max(0, Math.min(d.cols - 1.001, (x - d.minX) / d.cell)), fz = Math.max(0, Math.min(d.rows - 1.001, (z - d.minZ) / d.cell));
    const c = fx | 0, r = fz | 0, tx = fx - c, tz = fz - r, o = r * d.cols + c;
    return (get(o) * (1 - tx) + get(o + 1) * tx) * (1 - tz) + (get(o + d.cols) * (1 - tx) + get(o + d.cols + 1) * tx) * tz;
  }
  private pick(x: number, z: number): Field | null {
    const n = this.near; if (n) { const d = n.def; if (x > d.minX + 8 && z > d.minZ + 8 && x < d.minX + (d.cols - 2) * d.cell && z < d.minZ + (d.rows - 2) * d.cell) return n; }
    return this.far;
  }
  sdfAt(x: number, z: number): number {
    const f = this.pick(x, z); if (!f) return 1500;
    const v = this.bil(f, x, z, (i) => f.sdf[i]) * f.def.sdfScale;
    if (f === this.near && Math.abs(v) > 124 && this.far) { const g = this.far; return this.bil(g, x, z, (i) => g.sdf[i]) * g.def.sdfScale; }
    return v;
  }
  auxAt(x: number, z: number, ch: 0 | 1 | 2): number { const f = this.pick(x, z); return f ? this.bil(f, x, z, (i) => f.aux[i * 4 + ch]) / 255 : ch === 1 ? 1 : 0; }
}
export const FIELD_GLSL = /* glsl */`
uniform sampler2D uNearSdf, uNearAux, uFarSdf, uFarAux, uHeight, uNoise;
uniform vec4 uNearRect, uFarRect, uHeightRect; // minX, minZ, 1/w, 1/h  (texel centres at grid nodes)
uniform float uHasFields, uHasHeight;
// the GPU's own bilinear filter only has 8 bits of sub-texel precision: 3 cm terraces on an 8 m grid. Filter by hand near the shore.
float fine(sampler2D t, vec2 u){ vec2 sz = vec2(textureSize(t, 0)), q = u * sz - .5, i = floor(q), f = q - i; ivec2 m = ivec2(sz) - 1, a = clamp(ivec2(i), ivec2(0), m), b = clamp(ivec2(i) + 1, ivec2(0), m);
  return mix(mix(texelFetch(t, a, 0).r, texelFetch(t, ivec2(b.x, a.y), 0).r, f.x), mix(texelFetch(t, ivec2(a.x, b.y), 0).r, texelFetch(t, b, 0).r, f.x), f.y); }
// signed coast distance (+ water), structure distance (m), shelter, hard shore
vec4 shoreInfo(vec2 p){
  if (uHasFields < 0.5) return vec4(1000., 32., 1., 0.);
  vec2 un = (p - uNearRect.xy) * uNearRect.zw, uf = (p - uFarRect.xy) * uFarRect.zw;
  vec2 e = min(un, 1. - un); float k = smoothstep(0., .01, min(e.x, e.y));
  float fs = textureLod(uFarSdf, uf, 0.).r;
  vec3 fa = textureLod(uFarAux, uf, 0.).rgb;
  if (k > 0.) {
    float ns = textureLod(uNearSdf, un, 0.).r; if (abs(ns) < 50.) ns = fine(uNearSdf, un);
    float kk = k * (1. - smoothstep(110., 126., abs(ns)));
    fs = mix(fs, ns, kk); fa = mix(fa, textureLod(uNearAux, un, 0.).rgb, k);
  }
  vec2 o = abs(uf - .5); if (max(o.x, o.y) > .5) { fs = fs > 0. ? 1500. : fs; fa = vec3(1., 1., 0.); }
  return vec4(fs, fa.r * fa.r * 32., fa.g, fa.b);
}
float groundAt(vec2 p){
  if (uHasHeight < 0.5) return -30.;
  vec2 u = (p - uHeightRect.xy) * uHeightRect.zw; vec2 o = abs(u - .5);
  if (max(o.x, o.y) > .5) return -30.;
  float h = textureLod(uHeight, u, 0.).r; return abs(h) < 2.5 ? fine(uHeight, u) : h;
}`;
export function rectOf(d: { minX: number; minZ: number; cell: number; cols: number; rows: number }) {
  return new THREE.Vector4(d.minX - d.cell / 2, d.minZ - d.cell / 2, 1 / (d.cols * d.cell), 1 / (d.rows * d.cell));
}
