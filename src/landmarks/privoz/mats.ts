// Materials shared by the Privoz and station-quarter landmarks (vertex colours everywhere; textures from the shared library).
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { TexturesApi } from '@/systems/textures/api';
import { Builder } from './builder';

type Def = { tex?: string; rough?: number; metal?: number; side?: THREE.Side; opacity?: number; kind?: 'glass' | 'lit' | 'cloth' | 'poly' | 'wet'; offset?: number; normal?: number };
const DEFS: Record<string, Def> = {
  plaster: { tex: 'plaster' }, stucco: { tex: 'stucco_white' }, brick: { tex: 'brick_silicate' }, brickred: { tex: 'brick_red' }, stone: { tex: 'limestone_blocks' }, rust: { tex: 'stone_rusticated' }, marble: { tex: 'marble', rough: 0.45 },
  granite: { tex: 'granite_polished' }, concrete: { tex: 'concrete' }, panel: { tex: 'panel_gravel' }, roof: { tex: 'roof_tin', rough: 0.62 }, bitumen: { tex: 'roof_bitumen' },
  corr: { tex: 'corrugated_metal', side: THREE.DoubleSide, rough: 0.7 }, tile: { tex: 'ceramic_tile', rough: 0.3 }, wood: { tex: 'wood_planks' }, asphalt: { tex: 'asphalt_patched', offset: -0.5 }, paving: { tex: 'paving_old_square', offset: -3 }, slabs: { tex: 'paving_tiles', offset: -3 }, ballast: { tex: 'gravel_ballast', offset: -2 },
  wet: { tex: 'concrete', kind: 'wet', offset: -4 }, mark: { rough: 0.8, offset: -1 }, pave: { tex: 'paving_tiles' }, paint: { rough: 0.62 }, metal: { rough: 0.42, metal: 0.55 }, gold: { rough: 0.28, metal: 1 }, dome: { tex: 'roof_tin', rough: 0.42, metal: 0.25 }, train: { rough: 0.38 },
  glass: { rough: 0.1, kind: 'glass' }, lit: { rough: 0.5, kind: 'lit' }, tarp: { tex: 'cardboard', side: THREE.DoubleSide, rough: 0.85, kind: 'cloth' }, poly: { rough: 0.35, side: THREE.DoubleSide, opacity: 0.62, kind: 'poly' },
};
const cache = new WeakMap<GameContext, Map<string, { mat: THREE.MeshStandardMaterial; repeat: number }>>();

export function material(ctx: GameContext, name: string) {
  let c = cache.get(ctx); if (!c) cache.set(ctx, (c = new Map()));
  let e = c.get(name); if (e) return e;
  const d = DEFS[name] ?? {}; const T = ctx.use<TexturesApi>('textures'); const p: THREE.MeshStandardMaterialParameters = { vertexColors: true, roughness: d.rough ?? 0.9, metalness: d.metal ?? 0 };
  if (d.side !== undefined) p.side = d.side; if (d.opacity) { p.transparent = true; p.opacity = d.opacity; p.depthWrite = false; }
  let mat: THREE.MeshStandardMaterial, repeat = 1;
  if (d.tex && T?.get(d.tex) && name !== 'tarp') { mat = T.material(d.tex, { ...p }, { macro: 0.8 }); repeat = T.get(d.tex)!.repeatMeters; if (d.rough !== undefined) mat.roughness = d.rough; }
  else mat = new THREE.MeshStandardMaterial(p);
  if (d.offset) { mat.polygonOffset = true; mat.polygonOffsetFactor = d.offset; mat.polygonOffsetUnits = d.offset; }
  const U = ctx.gfx.uniforms;
  if (d.kind) {
    const prev = mat.onBeforeCompile; const kind = d.kind;
    mat.onBeforeCompile = (s, r) => {
      prev?.call(mat, s, r); s.uniforms.uNightPz = U.uNight; s.fragmentShader = 'uniform float uNightPz;\n' + s.fragmentShader;
      const em = (x: string) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + x); };
      if (kind === 'glass') { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vec3(0.035,0.05,0.058);'); em('totalEmissiveRadiance += vColor.rgb * uNightPz * 0.85;'); }
      if (kind === 'lit') em('totalEmissiveRadiance += vColor.rgb * (0.7 + 2.2 * uNightPz);');
      if (kind === 'cloth') em('totalEmissiveRadiance += vColor.rgb * mix(0.13, 0.02, uNightPz) * (gl_FrontFacing ? 0.3 : 1.0);');
      if (kind === 'poly') em('totalEmissiveRadiance += vColor.rgb * mix(0.42, 0.0, uNightPz);');
      if (kind === 'wet') {
        s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        s.fragmentShader = `varying vec3 vWp; float pzN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          #define PH(q) fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453)
          return mix(mix(PH(i),PH(i+vec2(1,0)),f.x),mix(PH(i+vec2(0,1)),PH(i+vec2(1,1)),f.x),f.y);}\n` + s.fragmentShader
          .replace('#include <color_fragment>', '#include <color_fragment>\nfloat wetK = smoothstep(.34,.6, pzN(vWp.xz*.55)*.65+pzN(vWp.xz*1.9)*.35); diffuseColor.rgb *= mix(.8,.36,wetK);')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.55,.06,wetK);')
          .replace('#include <normal_fragment_maps>', 'vec3 keepN = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, keepN, wetK*.94));');
      }
    };
    mat.customProgramCacheKey = () => 'pz-' + kind + (T ? '1' : '0') + name;
  }
  ctx.gfx.prepMaterial(mat); mat.name = 'pz:' + name; c.set(name, (e = { mat, repeat })); return e;
}

export function toGroup(ctx: GameContext, b: Builder, name: string, o: { cast?: boolean; receive?: boolean } = {}): THREE.Group {
  const g = new THREE.Group(); g.name = name;
  for (const key of b.bufs.keys()) {
    if (!b.bufs.get(key)!.i.length) continue; const e = material(ctx, key); const mesh = new THREE.Mesh(b.geometry(key, e.repeat), e.mat); mesh.name = `${name}:${key}`;
    const thin = key === 'poly' || key === 'lit' || key === 'asphalt' || key === 'wet' || key === 'paving' || key === 'slabs' || key === 'mark' || key === 'pave';
    mesh.castShadow = (o.cast ?? true) && !thin; mesh.receiveShadow = o.receive ?? true; g.add(mesh);
  }
  return g;
}
/** Merged signs: one mesh per atlas page. */
export interface Sign { x: number; y: number; z: number; ry: number; tilt?: number; h: number; w?: number; text: string; style: string; variant?: number }
export function signs(ctx: GameContext, list: Sign[], name: string): THREE.Group {
  const g = new THREE.Group(); g.name = name + ':signs'; const T = ctx.use<TexturesApi>('textures'); if (!T) return g;
  const by = new Map<THREE.Material, { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }>(); const m = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion();
  for (const s of list) {
    let t; try { t = T.text(s.text, s.style as any, s.variant === undefined ? undefined : { variant: s.variant }); } catch { continue; }
    const mat = T.signMaterial(t); let b = by.get(mat); if (!b) by.set(mat, (b = { p: [], n: [], u: [], c: [], i: [] })); let h = s.h, w = h * t.aspect; if (s.w && w > s.w) { h *= s.w / w; w = s.w; }
    q.setFromEuler(new THREE.Euler(s.tilt ?? 0, s.ry, 0, 'YXZ')); m.makeRotationFromQuaternion(q).setPosition(s.x, s.y, s.z); const o = b.p.length / 3; const nn = v.set(0, 0, 1).applyQuaternion(q).toArray();
    for (const [a, c, uu, vv] of [[-w / 2, -h / 2, t.u0, t.v0], [w / 2, -h / 2, t.u1, t.v0], [w / 2, h / 2, t.u1, t.v1], [-w / 2, h / 2, t.u0, t.v1]]) { v.set(a, c, 0).applyMatrix4(m); b.p.push(v.x, v.y, v.z); b.n.push(...nn); b.u.push(uu, vv); b.c.push(1, 1, 1); }
    b.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  for (const [mat, b] of by) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); geo.setIndex(b.i); const me = new THREE.Mesh(geo, mat); me.receiveShadow = true; g.add(me); }
  return g;
}
export function disposeGroup(o: THREE.Object3D) { o.traverse((c: any) => { c.geometry?.dispose?.(); if (c.isBatchedMesh || c.isInstancedMesh) c.dispose(); }); }
/** spreads work over frames: `run` drives a generator, `step` is a pause when the slice is used up */
export function slicer(ms = 4) {
  const stat = { slices: 1, max: 0, over8: 0 }; let t = performance.now(); let who = '', runs = 0; const pause = () => new Promise<void>((r) => setTimeout(r, 0));
  const step = async () => { const d = performance.now() - t; if (d > stat.max) stat.max = d; if (d > 8) performance.measure('privoz:slice', { start: t, duration: d, detail: who || (new Error().stack ?? '').split('\n').slice(2, 4).map((l) => l.replace(/^.*\//, '').replace(/\?[^:]*/, '')).join(' < ') }); if (d > ms) { stat.slices++; if (d > 8) stat.over8++; await pause(); t = performance.now(); } };
  const run = async <T>(it: Generator<unknown, T>): Promise<T> => { for (let k = 0; ; k++) { const r = it.next(); who = 'run ' + runs + ' step ' + k; if (r.done) { runs++; who = ''; return r.value; } await step(); who = ''; } };
  return { step, run, stat };
}
export type Slicer = ReturnType<typeof slicer>;
export async function toGroupA(ctx: GameContext, b: Builder, name: string, z: Slicer, o: { cast?: boolean } = {}): Promise<THREE.Group> {
  const g = new THREE.Group(); g.name = name;
  for (const [key, buf] of [...b.bufs]) { const one = new Builder(); one.bufs.set(key, buf); await z.step(); g.add(...toGroup(ctx, one, name, o).children); }
  return g;
}
/** many price cards, a few hundred at a time; `by` sorts them into separately switchable groups */
export async function signsA(ctx: GameContext, list: Sign[], name: string, z: Slicer): Promise<THREE.Group> {
  const g = new THREE.Group(); g.name = name + ':signs'; const T = ctx.use<TexturesApi>('textures'); if (!T) return g;
  // the lettering is the slow part and is cached: a few words at a time
  const seen = new Set<string>(); for (const s of list) { const k = s.text + '|' + s.style + '|' + s.variant; if (seen.has(k)) continue; seen.add(k); try { T.text(s.text, s.style as any, s.variant === undefined ? undefined : { variant: s.variant }); } catch { /* skipped below too */ } await z.step(); }
  for (let i = 0; i < list.length; i += 250) { await z.step(); g.add(...signs(ctx, list.slice(i, i + 250), name).children); }
  return g;
}
export const tick = () => new Promise<void>((r) => setTimeout(r, 0));
