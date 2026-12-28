import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { Heightfield } from '@/shared/heightfield';
import { COVER } from './classes';
import type { CoverTiles } from './cover';
import { FRAGMENT_MAP, FRAGMENT_PARS, NOISE, PALETTE, VERTEX } from './glsl';

// 128 m patches of 16×16 quads: level 0 has the 8 m cells of the height grid, every level doubles them. RANGE = how far level 0 reaches.
// Where the ground is twisted (flat triangles would leave the bilinear surface that roads and feet follow) level 0 splits into 64 m blocks of 8, 16 or 32 quads.
const LEAF = 128, LEVELS = 10, ROOT = LEAF * 2 ** (LEVELS - 1), RANGE = 500, MORPH = 0.7, BLOCK = 64, SHADOW_R = 720;
const CAP = { 8: 256, 16: 360, 32: 128 } as const;
const TEX = 1024;
export interface FarData { minX: number; minZ: number; cell: number; cols: number; rows: number; scale: number; data: Int16Array }

function quadScene(frag: string, uniforms: Record<string, THREE.IUniform>) {
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: 'precision highp float; precision highp int; precision highp usampler2D; layout(location=0) out highp vec4 o;\n' + frag });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(mesh);
  return { scene, mat, dispose() { mesh.geometry.dispose(); mat.dispose(); } };
}
const CAM = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function withTarget(r: THREE.WebGLRenderer, fn: () => void) {
  const t = r.getRenderTarget(), f = r.getActiveCubeFace(), m = r.getActiveMipmapLevel(), ac = r.autoClear, xr = r.shadowMap.autoUpdate;
  r.autoClear = false; r.shadowMap.autoUpdate = false;
  try { fn(); } finally { r.setRenderTarget(t, f, m); r.autoClear = ac; r.shadowMap.autoUpdate = xr; }
}

type Quads = 8 | 16 | 32;
interface Batch { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; arr: Float32Array; at: THREE.InstancedBufferAttribute; n: number; cap: number }

export class TerrainRenderer {
  readonly group = new THREE.Group();
  private view = {} as Record<Quads, Batch>; private near!: Batch; private far!: Batch;
  private frustum = new THREE.Frustum(); private pm = new THREE.Matrix4(); private box = new THREE.Box3();
  private field: Heightfield;
  /** height bounds per quadtree node, one array per level */
  private lo: Float32Array[] = []; private hi: Float32Array[] = [];
  /** per 64 m block, filled on first use: error of flat 8 m triangles (m), and 1 = has relief worth a shadow */
  private bc = 0; private br = 0; private err!: Float32Array; private cast!: Uint8Array;
  private u: Record<string, THREE.IUniform>;
  arrays: { alb: THREE.WebGLArrayRenderTarget; det: THREE.WebGLArrayRenderTarget; texs: (THREE.Texture | null)[]; keys: string[] } | null = null;
  private sdist: number[] = []; private sx = 1e9; private sz = 1e9; private sOn = false; private R0 = RANGE; private ey = 0;
  tris = 0;
  /** patches drawn with 8, 16 and 32 quads a side */
  counts = [0, 0, 0];
  get uniforms() { return this.u; }
  /** camera height above the ground */
  get eye() { return this.ey; }

  constructor(ctx: GameContext, field: Heightfield, cover8: Uint8Array, tiles: CoverTiles, far: FarData | null) {
    this.field = field;
    const m = field.meta, r = ctx.renderer;
    const height = new THREE.DataTexture(field.data as any, m.cols, m.rows, THREE.RedIntegerFormat, THREE.UnsignedShortType);
    height.internalFormat = 'R16UI'; height.unpackAlignment = 2; height.minFilter = height.magFilter = THREE.NearestFilter; height.generateMipmaps = false; height.needsUpdate = true;

    const fd = far ?? { minX: -40960, minZ: -40960, cell: 40960, cols: 2, rows: 2, scale: 1, data: new Int16Array(4) };
    const ff = new Float32Array(fd.data.length); for (let i = 0; i < ff.length; i++) ff[i] = fd.data[i] * fd.scale;
    const hf = new Uint16Array(ff.length); for (let i = 0; i < ff.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(ff[i]);
    const farH = new THREE.DataTexture(hf, fd.cols, fd.rows, THREE.RedFormat, THREE.HalfFloatType);
    farH.minFilter = farH.magFilter = THREE.LinearFilter; farH.generateMipmaps = false; farH.needsUpdate = true;

    // ── normal map (GPU bake, mipmapped)
    const rt = (w: number, h: number, format: THREE.PixelFormat, type: THREE.TextureDataType) => new THREE.WebGLRenderTarget(w, h, { format: format as any, type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
    const nrm = rt(m.cols, m.rows, THREE.RGFormat, THREE.HalfFloatType);
    const macro = rt(Math.ceil(m.cols / 2), Math.ceil(m.rows / 2), THREE.RGBAFormat, THREE.UnsignedByteType);
    const uGrid = { value: new THREE.Vector4(m.minX, m.minZ, m.cols, m.rows) };
    const q1 = quadScene(`uniform usampler2D uHeight; uniform vec4 uGrid; uniform float uS; float h(ivec2 c){ return float(texelFetch(uHeight,clamp(c,ivec2(0),ivec2(uGrid.zw)-1),0).r)*uS; }
      void main(){ ivec2 c=ivec2(gl_FragCoord.xy); float dx=(h(c+ivec2(1,0))-h(c-ivec2(1,0)))*2.0+h(c+ivec2(1,1))-h(c+ivec2(-1,1))+h(c+ivec2(1,-1))-h(c-ivec2(1,1)); float dz=(h(c+ivec2(0,1))-h(c-ivec2(0,1)))*2.0+h(c+ivec2(1,1))-h(c+ivec2(1,-1))+h(c+ivec2(-1,1))-h(c-ivec2(1,1));
      vec3 n=normalize(vec3(-dx/64.0,1.0,-dz/64.0)); o=vec4(n.x,n.z,0.0,1.0); }`, { uHeight: { value: height }, uGrid, uS: { value: m.heightScale } });
    const c8 = new THREE.DataTexture(cover8 as any, m.cols, m.rows, THREE.RedIntegerFormat, THREE.UnsignedByteType);
    c8.internalFormat = 'R8UI'; c8.unpackAlignment = 1; c8.minFilter = c8.magFilter = THREE.NearestFilter; c8.generateMipmaps = false; c8.needsUpdate = true;
    const q2 = quadScene(`uniform usampler2D uC; uniform vec4 uGrid; ${NOISE} ${PALETTE}
      vec3 cl(ivec2 c){ c=clamp(c,ivec2(0),ivec2(uGrid.zw)-1); int k=int(texelFetch(uC,c,0).r); vec2 p=uGrid.xy+vec2(c)*8.0; float m1=tFbm(p*.0061),m2=tFbm(p*.027+31.0); float fu; vec3 v=k==12?tToLin(tField(p,fu)):tToLin(tPal[k]);
        bool g=k==4||k==5||k==6||k==8||k==11||k==15||k==17; return g?v*mix(vec3(1.10,1.02,.90),vec3(.90,.97,.94),m1)*(.86+.28*m2):v*mix(vec3(1.05,1.0,.93),vec3(.95,.98,1.03),m1)*(.90+.20*m2); }
      void main(){ ivec2 c=ivec2(gl_FragCoord.xy)*2; vec3 s=(cl(c)*2.0+cl(c+ivec2(1,0))+cl(c+ivec2(0,1))+cl(c+ivec2(-1,0))+cl(c+ivec2(0,-1)))/6.0; o=vec4(sqrt(s),1.0); }`, { uC: { value: c8 }, uGrid });
    withTarget(r, () => { r.setRenderTarget(nrm); r.render(q1.scene, CAM); r.setRenderTarget(macro); r.render(q2.scene, CAM); });
    q1.dispose(); q2.dispose(); c8.dispose();

    this.u = {
      uHeight: { value: height }, uFarH: { value: farH }, uNrm: { value: nrm.texture }, uMacro: { value: macro.texture },
      uGrid, uFar: { value: new THREE.Vector4(fd.minX, fd.minZ, fd.cell, fd.cols) }, uHs: { value: new THREE.Vector2(m.heightScale, m.heightOffset) },
      uEye: { value: new THREE.Vector4() }, uCover: { value: tiles.tex }, uSlots: { value: tiles.slots },
      uAlb: { value: null }, uDet: { value: null }, uMaxMip: { value: Math.log2(TEX) },
      uLayer: { value: COVER.map((c) => new THREE.Vector4(0, 3, c.rough ?? 0.95, 1)) },
    };
    this.bakeLayers(ctx);

    const grid = (n: number) => {
      const pos = new Float32Array((n + 1) ** 2 * 3), idx: number[] = [];
      for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++) { pos[k++] = i / n; pos[k++] = j / n; pos[k++] = n; }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, d, b, a, c, d); }
      return { pos: new THREE.BufferAttribute(pos, 3), idx: new THREE.BufferAttribute(new Uint16Array(idx), 1) };
    };
    const grids = { 8: grid(8), 16: grid(16), 32: grid(32) };
    const make = (q: Quads, cap: number, mat: THREE.Material, name: string): Batch => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', grids[q].pos); g.setIndex(grids[q].idx);
      const arr = new Float32Array(cap * 4), at = new THREE.InstancedBufferAttribute(arr, 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aPatch', at); g.instanceCount = 0;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
      const mesh = new THREE.Mesh(g, mat); mesh.name = name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.group.add(mesh);
      return { mesh, geo: g, arr, at, n: 0, cap };
    };

    const vert = (s: { vertexShader: string; uniforms: any }, drop = 0) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERTEX)
        .replace('#include <begin_vertex>', `vec3 transformed=tPos(); vTw=transformed;${drop ? ` transformed.y-=${drop.toFixed(3)};` : ''}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal; { vec3 q=tPos(); vec2 e=textureLod(uNrm,((q.xz-uGrid.xy)/8.0+.5)/uGrid.zw,0.0).xy; objectNormal=vec3(e.x,sqrt(max(0.0,1.0-dot(e,e))),e.y); }');
    };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    mat.onBeforeCompile = (s) => {
      vert(s);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAGMENT_PARS)
        .replace('#include <map_fragment>', FRAGMENT_MAP)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=tRough;')
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(normalize(tN+vec3(tDn.x,0.0,tDn.y)),0.0)).xyz);');
    };
    mat.customProgramCacheKey = () => 'terrain-v2';
    ctx.gfx.prepMaterial(mat);
    this.group.name = 'terrain'; this.group.userData.system = 'terrain'; this.group.matrixAutoUpdate = false;
    for (const q of [8, 16, 32] as const) { const b = this.view[q] = make(q, CAP[q], mat, 'terrain-' + q); b.mesh.receiveShadow = true; b.mesh.renderOrder = 5; }

    // shadow casters: only blocks with real relief, sunk a little so the ground does not shade itself. 4 m cells for the near cascades, 8 m for the widest.
    const none = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const caster = (q: Quads, drop: number, wide: boolean) => {
      const b = make(q, 420, none, 'terrain-shadow-' + q), depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
      depth.onBeforeCompile = (s) => { vert(s, drop); }; depth.customProgramCacheKey = () => 'terrain-depth-v2-' + drop;
      b.mesh.castShadow = true; b.mesh.customDepthMaterial = depth;
      b.mesh.onBeforeRender = () => { b.geo.instanceCount = 0; }; // nothing in the colour pass
      // blocks are sorted by distance: each cascade draws only the ones it can contain
      b.mesh.onBeforeShadow = ((_r: any, _o: any, _c: any, sc: THREE.OrthographicCamera) => {
        const half = (sc.right - sc.left) / 2; let n = 0;
        if (half > 300 === wide) { const R = half * 1.7 + 110; while (n < b.n && this.sdist[n] < R) n++; }
        b.geo.instanceCount = n;
      }) as any;
      return b;
    };
    this.near = caster(16, 0.08, false); this.far = caster(8, 0.4, true);

    // ── height bounds, bottom level from every second node, then reduced
    const D0 = 2 ** (LEVELS - 1), at = (v: number) => Math.min(D0 - 1, Math.max(0, Math.floor((v + ROOT / 2) / LEAF)));
    let lo = new Float32Array(D0 * D0).fill(1e9), hi = new Float32Array(D0 * D0).fill(-1e9);
    const colOf = new Int32Array(m.cols), S = m.heightScale, O = m.heightOffset, H = field.data;
    for (let i = 0; i < m.cols; i++) colOf[i] = at(m.minX + i * m.cell);
    for (let j = 0; j < m.rows; j += 2) { const row = at(m.minZ + j * m.cell) * D0; for (let i = 0, o = j * m.cols; i < m.cols; i += 2) { const k = row + colOf[i], v = H[o + i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
    const x1 = m.minX + (m.cols - 1) * m.cell, z1 = m.minZ + (m.rows - 1) * m.cell;
    for (let j = 0, k = 0; j < D0; j++) for (let i = 0; i < D0; i++, k++) {
      const x = i * LEAF - ROOT / 2, z = j * LEAF - ROOT / 2, inside = x >= m.minX + 600 && z >= m.minZ + 600 && x + LEAF <= x1 - 600 && z + LEAF <= z1 - 600;
      if (inside && hi[k] >= 0) { lo[k] = lo[k] * S + O - 3; hi[k] = hi[k] * S + O + 1; } else { lo[k] = -25; hi[k] = 160; }
    }
    this.lo.push(lo); this.hi.push(hi);
    for (let d = D0 >> 1; d >= 1; d >>= 1) {
      const l = new Float32Array(d * d), h = new Float32Array(d * d);
      for (let j = 0; j < d; j++) for (let i = 0; i < d; i++) { const a = j * 2 * d * 2 + i * 2, b = a + d * 2, k = j * d + i; l[k] = Math.min(lo[a], lo[a + 1], lo[b], lo[b + 1]); h[k] = Math.max(hi[a], hi[a + 1], hi[b], hi[b + 1]); }
      this.lo.push(l); this.hi.push(h); lo = l; hi = h;
    }
    this.bc = Math.floor((m.cols - 1) / 8); this.br = Math.floor((m.rows - 1) / 8);
    this.err = new Float32Array(this.bc * this.br).fill(-1); this.cast = new Uint8Array(this.bc * this.br);
  }

  /** Copies the shared ground textures into two texture arrays (albedo+roughness, normal). Re-run when the library arrives. */
  bakeLayers(ctx: GameContext) {
    const lib = ctx.use<any>('textures'), r = ctx.renderer, names: string[] = [];
    const pick = COVER.map((c) => { const n = c.tex.find((t) => lib?.get?.(t)) ?? c.tex[0]; if (!names.includes(n)) names.push(n); return n; });
    if (!this.arrays) {
      const opt = (s: number) => ({ depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, type: THREE.UnsignedByteType, format: THREE.RGBAFormat } as THREE.RenderTargetOptions);
      const D = 12;
      this.arrays = { alb: new THREE.WebGLArrayRenderTarget(TEX, TEX, D, opt(TEX)), det: new THREE.WebGLArrayRenderTarget(TEX / 2, TEX / 2, D, opt(TEX / 2)), texs: [], keys: [] };
      for (const t of [this.arrays.alb.texture, this.arrays.det.texture]) { t.colorSpace = THREE.NoColorSpace; }
    }
    const { alb, det } = this.arrays;
    const q = quadScene(`uniform sampler2D uM,uN,uR; uniform float uMode,uHasN,uHasR; uniform vec2 uSz;
      vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-.055,step(.0031308,c)); }
      void main(){ vec2 uv=gl_FragCoord.xy/uSz; if(uMode<.5){ o=vec4(enc(texture(uM,uv).rgb),uHasR>.5?texture(uR,uv).g:.9); } else { vec3 n=uHasN>.5?texture(uN,uv).xyz:vec3(.5,.5,1.0); o=vec4(n,1.0); } }`,
      { uM: { value: null }, uN: { value: null }, uR: { value: null }, uMode: { value: 0 }, uHasN: { value: 0 }, uHasR: { value: 0 }, uSz: { value: new THREE.Vector2() } });
    const texs: (THREE.Texture | null)[] = [];
    withTarget(r, () => {
      names.forEach((name, l) => {
        const t = ctx.gfx.tex(name), u = q.mat.uniforms; texs.push(t.map);
        u.uM.value = t.map; u.uN.value = t.normalMap ?? null; u.uR.value = t.roughnessMap ?? null; u.uHasN.value = t.normalMap ? 1 : 0; u.uHasR.value = t.roughnessMap ? 1 : 0;
        for (const [mode, target, size] of [[0, alb, TEX], [1, det, TEX / 2]] as const) { u.uMode.value = mode; u.uSz.value.set(size, size); r.setRenderTarget(target, l); r.render(q.scene, CAM); }
      });
    });
    q.dispose();
    this.arrays.texs = texs; this.arrays.keys = names;
    this.u.uAlb.value = alb.texture; this.u.uDet.value = det.texture;
    COVER.forEach((c, i) => {
      const set = ctx.gfx.tex(pick[i]), v = this.u.uLayer.value[i] as THREE.Vector4;
      v.set(names.indexOf(pick[i]), set.repeatMeters * (c.scale ?? 1), c.rough ?? 0.95, set.normalMap ? 0.9 : 0);
    });
  }

  /** index of the 64 m block at its corner (x, z), measured on first use; -1 outside the grid */
  private block(x: number, z: number): number {
    const m = this.field.meta, c = Math.round((x - m.minX) / BLOCK), r = Math.round((z - m.minZ) / BLOCK); if (c < 0 || r < 0 || c >= this.bc || r >= this.br) return -1;
    const k = r * this.bc + c; if (this.err[k] >= 0) return k;
    const H = this.field.data, S = m.heightScale, O = m.heightOffset; let e = 0, g = 0, lo = 1e9, hi = 0;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const o = (r * 8 + j) * m.cols + c * 8 + i, a = H[o] * S + O, b = H[o + 1] * S + O, d = H[o + m.cols] * S + O, f = H[o + m.cols + 1] * S + O; if (a < 0 && b < 0 && d < 0 && f < 0) { lo = 0; continue; }
      e = Math.max(e, Math.abs(a + f - b - d) / 4);
      const A = Math.max(0, a), B = Math.max(0, b), D = Math.max(0, d); g = Math.max(g, (B - A) ** 2 + (D - A) ** 2); lo = Math.min(lo, A, B, D); hi = Math.max(hi, A, B, D);
    }
    this.err[k] = e; this.cast[k] = g > (0.28 * m.cell) ** 2 && hi - lo > 4 ? 1 : 0; return k;
  }
  private push(b: Batch, x: number, z: number, s: number, R: number) { if (b.n >= b.cap) return; const o = b.n++ * 4; b.arr[o] = x; b.arr[o + 1] = z; b.arr[o + 2] = s; b.arr[o + 3] = R; }
  private send(b: Batch) { b.geo.instanceCount = b.n; b.at.clearUpdateRanges(); b.at.addUpdateRange(0, b.n * 4); b.at.needsUpdate = true; }

  private walk(x: number, z: number, lv: number, p: THREE.Vector3) {
    const s = LEAF * 2 ** lv, D = 2 ** (LEVELS - 1 - lv), k = Math.round((z + ROOT / 2) / s) * D + Math.round((x + ROOT / 2) / s), b = this.box;
    b.min.set(x, this.lo[lv][k], z); b.max.set(x + s, this.hi[lv][k], z + s); if (!this.frustum.intersectsBox(b)) return;
    const dx = Math.max(x - p.x, 0, p.x - x - s), dz = Math.max(z - p.z, 0, p.z - z - s), ey = this.ey, d = Math.hypot(dx, dz, ey);
    if (lv > 0 && d < this.R0 * 2 ** (lv - 1)) { const h = s / 2; this.walk(x, z, lv - 1, p); this.walk(x + h, z, lv - 1, p); this.walk(x, z + h, lv - 1, p); this.walk(x + h, z + h, lv - 1, p); return; }
    const R = this.R0 * 2 ** lv;
    if (lv === 0 && d < R * MORPH) {
      let split = false;
      for (let q = 0; q < 4 && !split; q++) split = this.quads(x + (q & 1) * BLOCK, z + (q >> 1) * BLOCK, p) !== 8;
      if (split) { for (let q = 0; q < 4; q++) { const X = x + (q & 1) * BLOCK, Z = z + (q >> 1) * BLOCK; b.min.x = X; b.max.x = X + BLOCK; b.min.z = Z; b.max.z = Z + BLOCK; if (this.frustum.intersectsBox(b)) this.push(this.view[this.quads(X, Z, p)], X, Z, BLOCK, R); } return; }
    }
    this.push(this.view[16], x, z, s, R);
  }
  /** Quads a block needs so its triangles stay on the bilinear surface. Edges of all three match exactly, as long as the whole block is nearer than the morph. */
  private quads(x: number, z: number, p: THREE.Vector3): Quads {
    const k = this.block(x, z); if (k < 0) return 8;
    const e = this.err[k]; if (e < 0.012) return 8;
    const fx = Math.max(Math.abs(p.x - x), Math.abs(p.x - x - BLOCK)), fz = Math.max(Math.abs(p.z - z), Math.abs(p.z - z - BLOCK)); if (Math.hypot(fx, fz, this.ey) > this.R0 * MORPH) return 8;
    const d = Math.hypot(Math.max(x - p.x, 0, p.x - x - BLOCK), Math.max(z - p.z, 0, p.z - z - BLOCK), this.ey), ok = 0.012 + Math.max(0, d - 20) * 0.0006;
    return e <= ok ? 8 : e / 4 <= ok * 1.3 ? 16 : 32;
  }

  update(ctx: GameContext) {
    const cam = ctx.camera, p = cam.position;
    const R0 = RANGE * Math.max(0.7, Math.min(1.25, ctx.settings.viewScale)); if (R0 !== this.R0) { this.R0 = R0; this.sx = 1e9; } // quality can change live
    cam.updateMatrixWorld(); this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pm, cam.coordinateSystem, (cam as any).reversedDepth ?? false);
    const ey = this.ey = Math.max(0, p.y - this.field.heightAt(p.x, p.z));
    (this.u.uEye.value as THREE.Vector4).set(p.x, ey, p.z, 0);
    const v = this.view; v[8].n = v[16].n = v[32].n = 0;
    this.walk(-ROOT / 2, -ROOT / 2, LEVELS - 1, p);
    this.send(v[8]); this.send(v[16]); this.send(v[32]); v[8].mesh.visible = v[8].n > 0; v[32].mesh.visible = v[32].n > 0;
    this.counts[0] = v[8].n; this.counts[1] = v[16].n; this.counts[2] = v[32].n; this.tris = v[8].n * 128 + v[16].n * 512 + v[32].n * 2048;

    const on = ctx.settings.shadows && ey < 900;
    if (on !== this.sOn || Math.hypot(p.x - this.sx, p.z - this.sz) > 16) {
      this.sOn = on; this.sx = p.x; this.sz = p.z; const list: number[][] = [];
      if (on) {
        const c = Math.floor(p.x / BLOCK), r = Math.floor(p.z / BLOCK), n = Math.ceil(SHADOW_R / BLOCK);
        for (let j = r - n; j <= r + n; j++) for (let i = c - n; i <= c + n; i++) {
          const x = i * BLOCK, z = j * BLOCK, d = Math.hypot(Math.max(x - p.x, 0, p.x - x - BLOCK), Math.max(z - p.z, 0, p.z - z - BLOCK)); if (d > SHADOW_R) continue;
          const k = this.block(x, z); if (k >= 0 && this.cast[k]) list.push([d, x, z]);
        }
        list.sort((a, b) => a[0] - b[0]);
      }
      this.sdist.length = 0; this.near.n = this.far.n = 0;
      for (const [d, x, z] of list) { this.sdist.push(d); this.push(this.near, x, z, BLOCK, this.R0); this.push(this.far, x, z, BLOCK, this.R0); }
      this.send(this.near); this.send(this.far); this.near.mesh.visible = this.far.mesh.visible = list.length > 0;
    }
  }
}
