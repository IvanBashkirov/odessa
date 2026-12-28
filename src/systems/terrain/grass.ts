// Real blades close to the camera (≈ 24 m), growing out of the ground texture they are coloured from. One instanced mesh per density step; the
// vertex shader puts every blade on the heightfield and asks a small mask texture what grows there, so standing still costs no CPU at all.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { fetchJson } from '@/core/net';
import { hash3, mulberry32 } from '@/shared/rng';
import { COVER, COVER_NAMES as C } from './classes';
import { HEIGHT, NOISE, PALETTE, TINT } from './glsl';

const TILE = 2, R = 24, N = 32, SUB = 4, M = N * SUB;            // torus of 32×32 tiles, 0.5 m mask cells
const BLADES = 1900, STEPS = [1, 0.5, 0.25, 0.1, 0.055] as const;           // per tile at full density; share kept per step
/** height (m), density 0–1, share of dry blades; indexed by cover class */
const KIND: Record<number, [number, number, number]> = {
  [C.lawn_mown]: [0.055, 1, 0.04], [C.lawn]: [0.08, 0.95, 0.08], [C.meadow]: [0.11, 0.7, 0.32], [C.steppe]: [0.13, 0.5, 0.6],
  [C.garden]: [0.07, 0.35, 0.2], [C.cemetery]: [0.1, 0.65, 0.25], [C.forest]: [0.09, 0.28, 0.4], [C.yard]: [0.05, 0.75, 0.2],
};
const VERT = /* glsl */`
uniform highp usampler2D uHeight; uniform highp sampler2D uNrm; uniform vec4 uGrid; uniform vec2 uHs; uniform highp usampler2D uMask; uniform vec3 uCamG; uniform float uTime; uniform vec2 uWind; uniform float uDens; uniform vec4 uKind[${COVER.length}];
attribute vec4 aTile; attribute vec4 aRnd; varying vec3 vGc; varying vec3 vGn;
${HEIGHT}
${NOISE}
${PALETTE}
${TINT}
void gBlade(out vec3 P){
  // position = (x, side −1..1, z) in the tile, height share in aRnd.w; the tile is turned by quarter turns and shifted (wrapping round) by its own amount, so no pattern repeats
  vec2 q=mod(position.xz+vec2(tHash(aTile.xy+11.0),tHash(aTile.xy+47.0))*2.0,2.0)-1.0; float t=aTile.z; q=t<.5?q:t<1.5?vec2(-q.y,q.x):t<2.5?-q:vec2(q.y,-q.x);
  vec2 root=aTile.xy+1.0+q; float up=aRnd.w, rank=aRnd.x; P=vec3(root.x,-1000.0,root.y); vGc=vec3(0.0); vGn=vec3(0.0,1.0,0.0);
  int k=int(texelFetch(uMask,ivec2(floor(root*${(SUB / TILE).toFixed(1)}))&${M - 1},0).r); if(k==0) return; vec4 K=uKind[k];
  bool mown=k==${C.lawn_mown}; vec2 e=textureLod(uNrm,((root-uGrid.xy)/8.0+.5)/uGrid.zw,0.0).xy; float slope=length(e);
  float d=distance(uCamG.xz,root), keep=min(1.0,pow(3.5/max(d,.01),1.4))*K.y*uDens, patchy=tNoise(root*.55)*.45+tNoise(root*1.9+7.0)*.35+tNoise(root*5.3)*.2;
  if(!mown){
    keep*=smoothstep(.3,.72,patchy+(k==${C.lawn}?.22:0.0))*(1.0-.75*smoothstep(.12,.5,slope)); // patchy, thinner where rain runs off
    vec2 o=vec2(aRnd.y,aRnd.z)*3.0-1.5; if(texelFetch(uMask,ivec2(floor((root+o)*${(SUB / TILE).toFixed(1)}))&${M - 1},0).r==0u) keep*=.25; // frays out towards bare ground and paving
  }
  if(k==${C.yard}) keep*=smoothstep(.25,.8,tWorn(root));
  float live=clamp((keep-rank)/max(keep*.25,.004),0.0,1.0)*(1.0-smoothstep(${(R * 0.62).toFixed(1)},${(R - 1).toFixed(1)},d+aRnd.y*4.0)); if(live<=0.0) return;
  float h=K.x*(mown?.8+.4*aRnd.y:.55+.95*aRnd.y)*live, y=hFine(root), a=aRnd.z*6.2832;
  vec2 side=vec2(cos(a),sin(a)), lean=vec2(-side.y,side.x)*(aRnd.y-.35)*h*.8; float w=max(.0048+h*.03,d*.0021)*min(1.0,live*1.6);
  vec2 tilt=lean*up*up+uWind*sin(uTime*2.1+dot(root,vec2(.7,.45))+aRnd.z*2.0)*h*.05*up*up;
  P=vec3(root.x+side.x*position.y*w+tilt.x,y+h*up-.004,root.y+side.y*position.y*w+tilt.y);
  // colour = the ground's own mean colour and tint here, with no darkening at the root (the ground shows between the blades anyway) and a paler tip
  float m1=tFbm(root*.0061),m2=tFbm(root*.027+31.0); int g=k==${C.yard}||k==${C.garden}?${C.lawn}:k; vec3 c=tTint(g,tToLin(tPal[g]),root,m1,m2);
  if(mown) c*=vec3(.93,1.0,.84)*mix(.72,1.26,up);
  else { float dry=step(fract(aRnd.x*917.0+aRnd.z*31.0),K.z+(patchy-.5)*.7+slope*.5); c*=mix(vec3(.96,1.02,.80),vec3(1.24,1.12,.88),dry)*mix(.94,1.30,up); }
  vGc=c*(.88+.24*aRnd.z);
  vGn=normalize(vec3(e.x+lean.x*2.0,sqrt(max(0.0,1.0-dot(e,e))),e.y+lean.y*2.0));
}
`;

/** Paved strips of the yards (courtyards' published tiles, see its format.ts), as 0.5 m cells without grass. */
class YardStrips {
  private index: Set<string> | null = null; private tiles = new Map<string, Set<number> | null>(); private track: (p: Promise<unknown>) => void;
  constructor(track: (p: Promise<unknown>) => void) { this.track = track; track(fetchJson<{ tiles: string[] }>('/data/courtyards/index.json').then((j) => { this.index = new Set(j?.tiles ?? []); }, () => { this.index = new Set(); })); }
  has(cx: number, cz: number): boolean {
    const n = 512, a = Math.floor(cx / n), b = Math.floor(cz / n), key = a + '_' + b; if (!this.index?.has(key)) return false;
    const t = this.tiles.get(key); if (t) return t.has((cz - b * n) * n + cx - a * n);
    if (t === undefined) { if (this.tiles.size > 12) this.tiles.delete(this.tiles.keys().next().value!); this.tiles.set(key, null); this.track(this.load(key).catch(() => {})); }
    return false;
  }
  private async load(key: string) {
    const j = await fetchJson<{ y: { g?: { p?: number[][] } }[] }>(`/data/courtyards/t/${key}.json`), out = new Set<number>(); this.tiles.set(key, out);
    for (const y of j?.y ?? []) for (const p of y.g?.p ?? []) { // [half width cm, layer, wet, fade, x, z, x, z …]; layer 5 = trodden earth
      const w = p[0] / 100 + 0.2;
      for (let i = 4; i + 3 < p.length; i += 2) {
        const ax = p[i] / 100, az = p[i + 1] / 100, dx = p[i + 2] / 100 - ax, dz = p[i + 3] / 100 - az, L = dx * dx + dz * dz || 1;
        for (let r = Math.max(0, Math.floor((Math.min(az, az + dz) - w) * 2)); r <= Math.min(511, Math.ceil((Math.max(az, az + dz) + w) * 2)); r++) for (let c = Math.max(0, Math.floor((Math.min(ax, ax + dx) - w) * 2)); c <= Math.min(511, Math.ceil((Math.max(ax, ax + dx) + w) * 2)); c++) {
          const x = (c + 0.5) / 2 - ax, z = (r + 0.5) / 2 - az, t = Math.max(0, Math.min(1, (x * dx + z * dz) / L)); if (Math.hypot(x - dx * t, z - dz * t) < w) out.add(r * 512 + c);
        }
      }
    }
  }
}

export class NearGrass {
  private strips: YardStrips;
  readonly group = new THREE.Group();
  private mask = new Uint8Array(M * M); private tex: THREE.DataTexture;
  private key = new Int32Array(N * N * 2).fill(1 << 30); private filled = new Float32Array(N * N); // densest cover in the tile, 0 = bare
  private steps: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; arr: Float32Array; at: THREE.InstancedBufferAttribute; n: number }[] = [];
  private order: [number, number][] = []; private turn = 0; private cam = { value: new THREE.Vector3() }; private dens = { value: 1 };
  private frustum = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sph = new THREE.Sphere(new THREE.Vector3(), 1.6);
  private coverAt: (x: number, z: number) => number;
  tris = 0;

  constructor(ctx: GameContext, terrain: Record<string, THREE.IUniform>, coverAt: (x: number, z: number) => number) {
    this.coverAt = coverAt; this.strips = new YardStrips((p) => { ctx.busy.track(p, 'terrain yards'); }); this.group.name = 'terrain-grass'; this.group.userData.system = 'terrain';
    const t = this.tex = new THREE.DataTexture(this.mask, M, M, THREE.RedIntegerFormat, THREE.UnsignedByteType); t.internalFormat = 'R8UI'; t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    const kind = COVER.map((_, i) => new THREE.Vector4(...(KIND[i] ?? [0, 0, 0]), 0));
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide, depthWrite: false }); // no depth: the half-resolution AO takes blades for walls and blackens them
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uHeight: terrain.uHeight, uNrm: terrain.uNrm, uGrid: terrain.uGrid, uHs: terrain.uHs, uMask: { value: t }, uCamG: this.cam, uTime: ctx.gfx.uniforms.uTime, uWind: ctx.gfx.uniforms.uWind, uKind: { value: kind }, uDens: this.dens });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <beginnormal_vertex>', 'vec3 gP; gBlade(gP); vec3 objectNormal=vGn;').replace('#include <begin_vertex>', 'vec3 transformed=gP;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGc; varying vec3 vGn;').replace('#include <map_fragment>', 'diffuseColor.rgb=vGc;')
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(vGn,0.0)).xyz); vec3 nonPerturbedNormal=normal;'); // both faces lit like the ground
    };
    mat.customProgramCacheKey = () => 'terrain-grass-v3'; ctx.gfx.prepMaterial(mat);

    // the same blade set in every step, cheapest-to-lose blades last, so a step change shows nothing
    const rnd = mulberry32(hash3(46, 30, 7)), P = new Float32Array(BLADES * 9), Q = new Float32Array(BLADES * 12);
    for (let i = 0; i < BLADES; i++) {
      const x = rnd() * TILE, z = rnd() * TILE, r = [i / BLADES, rnd(), rnd()];
      for (let v = 0; v < 3; v++) { P.set([x, v === 0 ? -1 : v === 1 ? 1 : 0, z], (i * 3 + v) * 3); Q.set([r[0], r[1], r[2], v === 2 ? 1 : 0], (i * 3 + v) * 4); }
    }
    const pos = new THREE.BufferAttribute(P, 3), rn = new THREE.BufferAttribute(Q, 4);
    STEPS.forEach((share, i) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pos); g.setAttribute('aRnd', rn); g.setDrawRange(0, Math.ceil(BLADES * share) * 3); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
      const arr = new Float32Array(700 * 4), at = new THREE.InstancedBufferAttribute(arr, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aTile', at); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, mat); mesh.name = 'terrain-grass-' + i; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 40; mesh.visible = false; this.group.add(mesh);
      this.steps.push({ mesh, geo: g, arr, at: at as THREE.InstancedBufferAttribute, n: 0 });
    });
    const n = Math.ceil(R / TILE) + 1; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (Math.hypot(i, j) * TILE < R + 2) this.order.push([i, j]);
    this.order.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  }

  /** what grows in one tile; returns true when the mask changed */
  private fill(ctx: GameContext, i: number, j: number, s: number): boolean {
    const road = ctx.use<{ surfaceAt(x: number, z: number): { kind: string | null } }>('roads'), lm = ctx.use<{ cleared?(l: string, x: number, z: number): boolean }>('landmarks');
    let n = 0, changed = false;
    for (let b = 0; b < SUB; b++) for (let a = 0; a < SUB; a++) {
      const cx = i * SUB + a, cz = j * SUB + b, x = (cx + 0.5) * TILE / SUB, z = (cz + 0.5) * TILE / SUB; let v = this.coverAt(x, z);
      if (!KIND[v] || this.strips.has(cx, cz) || road?.surfaceAt(x, z).kind || (v !== C.lawn_mown && v !== C.lawn && lm?.cleared?.('vegetation', x, z))) v = 0;
      const o = (cz & (M - 1)) * M + (cx & (M - 1)); if (this.mask[o] !== v) { this.mask[o] = v; changed = true; } if (v) n = Math.max(n, KIND[v][1]);
    }
    this.filled[s] = n; this.key[s * 2] = i; this.key[s * 2 + 1] = j; return changed;
  }

  update(ctx: GameContext, above: number) {
    const cam = ctx.camera, p = cam.position; this.group.visible = above < R; if (!this.group.visible) { this.tris = 0; return; }
    this.cam.value.copy(p); const dens = this.dens.value = Math.max(0.35, Math.min(1, ctx.settings.density)); this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm, cam.coordinateSystem, (cam as any).reversedDepth ?? false);
    const ci = Math.floor(p.x / TILE), cj = Math.floor(p.z / TILE); let budget = 40, changed = false; const S = this.steps; for (const q of S) q.n = 0;
    for (const [di, dj] of this.order) {
      const i = ci + di, j = cj + dj, s = (j & (N - 1)) * N + (i & (N - 1));
      if (this.key[s * 2] !== i || this.key[s * 2 + 1] !== j) { if (budget <= 0) continue; budget--; changed = this.fill(ctx, i, j, s) || changed; }
      if (!this.filled[s]) continue;
      const x = i * TILE, z = j * TILE, d = Math.hypot(Math.max(x - p.x, 0, p.x - x - TILE), Math.max(z - p.z, 0, p.z - z - TILE)); if (d > R) continue;
      this.sph.center.set(x + 1, ctx.terrain.heightAt(x + 1, z + 1), z + 1); if (!this.frustum.intersectsSphere(this.sph)) continue;
      const keep = Math.min(1, (3.5 / Math.max(d, 0.01)) ** 1.4) * this.filled[s] * dens, q = S[keep <= STEPS[4] ? 4 : keep <= STEPS[3] ? 3 : keep <= STEPS[2] ? 2 : keep <= STEPS[1] ? 1 : 0]; if (q.n >= 700) continue;
      const o = q.n++ * 4; q.arr[o] = x; q.arr[o + 1] = z; q.arr[o + 2] = hash3(i, j, 5) & 3;
    }
    // look again at a few tiles each frame: roads, landmarks and cover tiles arrive after the first pass
    if (budget === 40) for (let k = 0; k < 5; k++) { const [di, dj] = this.order[this.turn = (this.turn + 1) % this.order.length], i = ci + di, j = cj + dj; changed = this.fill(ctx, i, j, (j & (N - 1)) * N + (i & (N - 1))) || changed; }
    if (changed) this.tex.needsUpdate = true;
    this.tris = 0;
    for (const q of S) { q.geo.instanceCount = q.n; q.mesh.visible = q.n > 0; if (q.n) { q.at.clearUpdateRanges(); q.at.addUpdateRange(0, q.n * 4); q.at.needsUpdate = true; this.tris += q.n * q.geo.drawRange.count / 3; } }
  }
}
