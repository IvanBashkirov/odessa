// Limans, ponds, reservoirs, settling tanks: flat water at the level the terrain publishes, one merged mesh.
import * as THREE from 'three';
import earcut from 'earcut';
import type { GameContext } from '@/core/api';
import { fetchJson } from '@/core/net';
import { pointInRing, ringBounds } from '@/shared/geom';
import { FIELD_GLSL } from './fields';
import { WATER_FRAG } from './shading';

interface Body { id: string; kind: string; name?: string; area: number; ring: number[]; holes: number[][]; level?: number; b?: ReturnType<typeof ringBounds>; tri?: number[] }
// deep / shallow colour, ripple strength, clarity (1/m)
const LOOK: Record<string, [number, number, number, number]> = {
  kuyalnik: [0x9a8791, 0xc9aca4, 0.35, 2.6],   // brine over black mud and salt: pinkish pewter
  khadzhibey: [0x4c6a66, 0x8d9a80, 0.75, 1.3],
  liman: [0x3f6c70, 0x83a08c, 0.75, 1.1],
  pond: [0x33503f, 0x6a7a52, 0.3, 1.5],
  tank: [0x4a4a38, 0x6a6448, 0.12, 6],
};

export class InlandWater {
  mesh: THREE.Mesh | null = null; bodies: Body[] = [];
  private grid = new Map<string, Body[]>();
  async load() { const j = await fetchJson<{ bodies: Body[] }>('data/sea/water.json'); this.bodies = j?.bodies ?? []; }
  build(ctx: GameContext, shared: Record<string, THREE.IUniform>, material: THREE.Material | null): THREE.Mesh | null {
    const T: any = ctx.terrain, lv = new Map<string, number>();
    for (const w of T.waterBodies ?? []) lv.set(String(w.id), w.level);
    const pos: number[] = [], c0: number[] = [], c1: number[] = [], par: number[] = [], idx: number[] = []; const col = new THREE.Color();
    this.grid.clear();
    for (const b of this.bodies) {
      let level = lv.get(b.id.split('_')[0]) ?? lv.get(b.id);
      if (level === undefined) { let m = Infinity; for (let i = 0; i < b.ring.length; i += 2) m = Math.min(m, ctx.terrain.heightAt(b.ring[i], b.ring[i + 1])); level = m === Infinity ? 0 : m - 0.15; }
      b.level = level; b.b = ringBounds(b.ring);
      const flat = b.ring.slice(), hi: number[] = []; for (const h of b.holes) { hi.push(flat.length / 2); flat.push(...h); }
      const base = pos.length / 3, L = LOOK[b.kind] ?? LOOK.pond;
      for (let i = 0; i < flat.length; i += 2) {
        pos.push(flat[i], level, flat[i + 1]); col.set(L[0]); c0.push(col.r, col.g, col.b); col.set(L[1]); c1.push(col.r, col.g, col.b); par.push(L[2], L[3]);
      }
      const t = earcut(flat, hi); b.tri = []; for (let i = 0; i < t.length; i += 3) b.tri.push(base + t[i], base + t[i + 2], base + t[i + 1]); for (const i of b.tri) idx.push(i);
      for (let cz = Math.floor(b.b.minZ / 512); cz <= Math.floor(b.b.maxZ / 512); cz++) for (let cx = Math.floor(b.b.minX / 512); cx <= Math.floor(b.b.maxX / 512); cx++) { const k = cx + '_' + cz; let g = this.grid.get(k); if (!g) this.grid.set(k, (g = [])); g.push(b); }
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(c0, 3)); g.setAttribute('aShal', new THREE.Float32BufferAttribute(c1, 3)); g.setAttribute('aPar', new THREE.Float32BufferAttribute(par, 2)); g.setIndex(idx);
    this.mesh?.geometry.dispose(); this.mesh?.removeFromParent();
    this.mesh = new THREE.Mesh(g, material ?? makeInlandMaterial(ctx, shared)); this.mesh.name = 'inland-water'; this.mesh.renderOrder = 4; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.lx = Infinity;
    return this.mesh;
  }
  private lx = Infinity; private ly = 0; private lz = 0;
  /** keep only the bodies near enough to matter in the index buffer */
  cull(c: THREE.Vector3, ground: number) {
    const m = this.mesh; if (!m || Math.hypot(c.x - this.lx, c.z - this.lz) + 6 * Math.abs(c.y - this.ly) < 60) return;
    this.lx = c.x; this.ly = c.y; this.lz = c.z; const ix = m.geometry.index!, a = ix.array; let n = 0; const up = Math.max(0, c.y - ground);
    for (const b of this.bodies) { const q = b.b; if (!q || !b.tri) continue; const d = Math.hypot(Math.max(q.minX - c.x, 0, c.x - q.maxX), Math.max(q.minZ - c.z, 0, c.z - q.maxZ)); if (d > 500 + up * 30 + Math.sqrt(b.area) * 1.2) continue; for (const i of b.tri) a[n++] = i; }
    m.visible = n > 0; m.geometry.setDrawRange(0, n); if (n) { ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; }
  }
  bodyAt(x: number, z: number): Body | null {
    for (const b of this.grid.get(Math.floor(x / 512) + '_' + Math.floor(z / 512)) ?? []) {
      const q = b.b!; if (x < q.minX || x > q.maxX || z < q.minZ || z > q.maxZ) continue;
      if (pointInRing(x, z, b.ring) && !b.holes.some((h) => pointInRing(x, z, h))) return b;
    }
    return null;
  }
}

export function makeInlandMaterial(ctx: GameContext, shared: Record<string, THREE.IUniform>) {
  const sky = ctx.use<any>('sky'); const hasSky = !!(sky && sky.glsl);
  return ctx.gfx.prepMaterial(new THREE.ShaderMaterial({
    name: 'inland-water', fog: true, transparent: true, depthWrite: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    defines: hasSky ? { HAS_SKY: 1 } : {},
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), hasSky ? sky.uniforms : {}, shared),
    vertexShader: /* glsl */`
      #include <common>
      #include <fog_pars_vertex>
      attribute vec3 aDeep, aShal; attribute vec2 aPar; varying vec3 vW, vDeep, vShal; varying vec2 vPar;
      void main(){ vW = position; vDeep = aDeep; vShal = aShal; vPar = aPar; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition; vec3 transformed = position; vec4 worldPosition = vec4(position, 1.);
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <fog_pars_fragment>
      varying vec3 vW, vDeep, vShal; varying vec2 vPar;
      ${hasSky ? sky.glsl : ''}
      ${FIELD_GLSL}
      ${WATER_FRAG}
      void main(){
        vec2 p = vW.xz; vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
        float dep = max(vW.y - groundAt(p), 0.);
        float n1 = texture2D(uNoise, p * .0009 + uWindDir * uTime * .0005).b, n2 = texture2D(uNoise, p * .006 - uWindDir * uTime * .002).b;
        vec3 rp = ripples(p, uRipple * vPar.x * mix(.35, 1.4, smoothstep(.3, .7, n1 * .6 + n2 * .4)));
        vec3 N = normalize(vec3(-rp.x, 1., -rp.y)); float ndv = max(dot(N, V), 0.), F = fresnelRough(ndv, rp.z + .0004);
        vec3 R = reflect(-V, N); R.y = abs(R.y); R = normalize(R + vec3(0., .5 * sqrt(rp.z) + .015, 0.));
        vec3 light = (uSunColor * max(uSunDir.y, 0.) * .9 + uAmbientColor * 1.05) * RECIPROCAL_PI;
        vec3 col = mix(vShal, vDeep, smoothstep(.1, 1.8, dep)) * light * (.85 + .3 * n2);
        float T = exp(-dep * vPar.y * 1.4), a = 1. - (1. - F) * T;
        vec3 rgb = atmoSky(R) * F + (1. - F) * (1. - T) * col + min(glitter(V, rp.xy, rp.z + .0005, uSunDir), vec3(16.));
        float edge = smoothstep(0., .06, dep); rgb *= edge; a *= edge;
        if (a < .004) discard;
        gl_FragColor = vec4(rgb / max(a, .05), 1.);
        #include <fog_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * max(a, .05), a);
      }`,
  }));
}
