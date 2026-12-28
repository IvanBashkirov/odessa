import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { TexturesApi } from '@/systems/textures/api';
import { MB } from './mesh';

export type Key = 'concrete' | 'wood' | 'paint';
/** builder keys that share the paint material; uv.x carries what they are: 0 paint, 1 lamp glass, 2 window (vertex colour = light inside) */
const FLAG: Record<string, number> = { glow: 1, win: 2, glass: 2 };
interface E { mat: THREE.MeshStandardMaterial; uv: number }

/** Everything that stands in the sea: dark wet band, green weed at the waterline, salt bleaching above, rust-coloured runs. */
function tideline(ctx: GameContext, m: THREE.MeshStandardMaterial, weed: number) {
  const prev = m.onBeforeCompile?.bind(m), pk = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    prev?.(s, r);
    s.uniforms.uCoastT = ctx.gfx.uniforms.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCoastW; varying float vCoastN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 cw = vec4(transformed, 1.); vec3 cn = objectNormal;
        #ifdef USE_INSTANCING
          cw = instanceMatrix * cw; cn = mat3(instanceMatrix) * cn;
        #endif
        #ifdef USE_BATCHING
          cw = batchingMatrix * cw; cn = mat3(batchingMatrix) * cn;
        #endif
        vCoastW = (modelMatrix * cw).xyz; vCoastN = normalize(cn).y; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vCoastW; varying float vCoastN; uniform float uCoastT; float gWet;
        float cHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float cN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(cHash(i),cHash(i+vec2(1,0)),f.x),mix(cHash(i+vec2(0,1)),cHash(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q = vCoastW.xz * .9 + vCoastW.y * .7; float n = cN(q) * .6 + cN(q * 3.7) * .4, y = vCoastW.y + (n - .5) * .55;
          float splash = smoothstep(.85, .3, y); gWet = splash;
          float weed = smoothstep(.5, .12, y) * ${weed.toFixed(2)} * smoothstep(.25, .6, n + .18) * (1. - .6 * max(vCoastN, 0.));
          diffuseColor.rgb *= mix(vec3(1.), vec3(.56, .55, .50) * (.62 + .85 * cN(vCoastW.xz * 2.3 + 9.)) * (1. + .55 * max(vCoastN, 0.)), splash);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.052, .085, .022) * (.7 + n), weed);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.60, .575, .52), .22 * smoothstep(.62, .8, n) * smoothstep(.9, 1.4, y) * max(vCoastN, 0.)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .38, gWet * .8);');
  };
  m.customProgramCacheKey = () => (pk ? pk() : '') + '|coast' + weed;
  return m;
}

export class CoastMaterials {
  private c = new Map<Key, E>(); private ctx: GameContext;
  constructor(ctx: GameContext) { this.ctx = ctx; }
  get(k: Key): E {
    let e = this.c.get(k); if (e) return e;
    const ctx = this.ctx, lib = ctx.use<TexturesApi>('textures');
    const tex = (name: string, rough: number): E => {
      const t = ctx.gfx.tex(name), m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap ?? null, roughnessMap: t.roughnessMap ?? null, roughness: t.roughnessMap ? 1 : rough, vertexColors: true });
      try { lib?.painterly?.(m); } catch { /* optional */ }
      return { mat: m, uv: 1 / t.repeatMeters };
    };
    if (k === 'concrete') { e = tex('concrete', 0.9); tideline(ctx, e.mat, 0.9); }
    else if (k === 'wood') e = tex('wood_raw', 0.9);
    else {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 });
      m.defines = { USE_UV: '' };
      m.onBeforeCompile = (s) => {
        s.uniforms.uNight = ctx.gfx.uniforms.uNight;
        s.fragmentShader = 'uniform float uNight;\n' + s.fragmentShader
          .replace('#include <color_fragment>', 'bool cWin = vUv.x > 1.5, cGlow = !cWin && vUv.x > .5;\n if (cWin) diffuseColor.rgb = vec3(.022, .036, .045); else { diffuseColor.rgb *= vColor.rgb; }')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (cWin) roughnessFactor = .12;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * uNight * (cWin ? 1.15 : cGlow ? 5. : 0.);');
      };
      m.customProgramCacheKey = () => 'coast-paint';
      e = { mat: m, uv: 1 };
    }
    e.mat.name = 'coast:' + k; ctx.gfx.prepMaterial(e.mat); this.c.set(k, e); return e;
  }
  /** builder -> one quantised geometry per material */
  geoms(mb: MB, ox = 0, oz = 0): Map<Key, THREE.BufferGeometry> {
    const out = new Map<Key, THREE.BufferGeometry>();
    const parts = new Map<Key, { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }>();
    for (const [k, b] of mb.bufs) {
      if (!b.i.length) continue; const key: Key = k === 'concrete' || k === 'rock' ? 'concrete' : k === 'wood' ? 'wood' : 'paint', flag = FLAG[k] ?? 0;
      let t = parts.get(key); if (!t) parts.set(key, (t = { p: [], n: [], u: [], c: [], i: [] }));
      const base = t.p.length / 3, uv = key === 'paint' ? 0 : this.get(key).uv;
      for (let i = 0; i < b.p.length; i += 3) { t.p.push(b.p[i] - ox, b.p[i + 1], b.p[i + 2] - oz); t.n.push(b.n[i], b.n[i + 1], b.n[i + 2]); t.c.push(b.c[i], b.c[i + 1], b.c[i + 2]); }
      for (let i = 0; i < b.u.length; i += 2) key === 'paint' ? t.u.push(flag, 0) : t.u.push(b.u[i] * uv, b.u[i + 1] * uv);
      for (const i of b.i) t.i.push(i + base);
    }
    for (const [key, t] of parts) {
      const geo = new THREE.BufferGeometry(), n8 = new Int8Array(t.n.length), c8 = new Uint8Array(t.c.length);
      for (let i = 0; i < n8.length; i++) n8[i] = Math.round(t.n[i] * 127); for (let i = 0; i < c8.length; i++) c8[i] = Math.max(0, Math.min(255, Math.round(t.c[i] * 255)));
      geo.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(t.u, 2)); geo.setAttribute('color', new THREE.BufferAttribute(c8, 3, true));
      geo.setIndex(t.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(t.i, 1) : new THREE.Uint16BufferAttribute(t.i, 1)); geo.computeBoundingSphere();
      out.set(key, geo);
    }
    return out;
  }
  /** builder -> group, one mesh per material, re-centred on ox,oz */
  bake(mb: MB, ox: number, oz: number, o: { cast?: boolean; name?: string } = {}): THREE.Group {
    const g = new THREE.Group(); g.name = o.name ?? 'coast'; g.position.set(ox, 0, oz);
    for (const [key, geo] of this.geoms(mb, ox, oz)) { const m = new THREE.Mesh(geo, this.get(key).mat); m.castShadow = o.cast ?? true; m.receiveShadow = true; m.name = `${o.name ?? 'coast'}:${key}`; g.add(m); }
    return g;
  }
}
export function disposeTree(o: THREE.Object3D) { o.traverse((c: any) => { c.geometry?.dispose(); if (c.isInstancedMesh || c.isBatchedMesh) c.dispose(); }); }
