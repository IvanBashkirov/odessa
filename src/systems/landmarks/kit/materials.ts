// Shared landmark materials: one THREE.Material per name for ALL landmarks (keeps programs and draw calls down).
// Textures are white-ish and multiplied by vertex colour, so pick the paint with mason.color(...).
import * as THREE from 'three';
import type { GameContext } from '@/core/api';

export interface MatDef {
  /** texture library names, first one that exists wins (docs/contracts/textures.md) */
  tex?: string[];
  roughness?: number; metalness?: number;
  normalScale?: number;
  side?: THREE.Side;
  /** vertex colour is the colour of light seen through the pane at night; the pane itself is dark glass */
  window?: boolean;
  /** vertex colour glows with the night factor × this */
  glow?: number;
  transparent?: boolean; opacity?: number;
  polygonOffset?: number;
}

export const MATERIALS: Record<string, MatDef> = {
  plaster: { tex: ['plaster'], roughness: 0.92 },
  /** smooth carved stone / stucco: columns, trim */
  stone: { tex: ['stucco_white', 'plaster'], roughness: 0.9 },
  /** visible limestone courses */
  ashlar: { tex: ['limestone_blocks', 'plaster'], roughness: 0.92 },
  granite: { tex: ['kerb_granite', 'concrete'], roughness: 0.75 },
  polished: { tex: ['granite_polished'], roughness: 0.36, normalScale: 0.4 },
  marble: { tex: ['marble', 'plaster'], roughness: 0.55 },
  paving: { tex: ['paving_old_square', 'paving_tiles'], roughness: 0.85 },
  tiles: { tex: ['paving_tiles'], roughness: 0.85 },
  lava: { tex: ['lava_slabs'], roughness: 0.8 },
  sett: { tex: ['sett_granite', 'sett_basalt'], roughness: 0.8 },
  bronze: { roughness: 0.48, metalness: 0.55 },
  iron: { roughness: 0.55, metalness: 0.35 },
  steel: { roughness: 0.42, metalness: 0.6 },
  gold: { roughness: 0.28, metalness: 0.9 },
  brass: { roughness: 0.3, metalness: 0.85 },
  tin: { tex: ['roof_tin'], roughness: 0.62, metalness: 0.15 },
  wood: { tex: ['wood_planks'], roughness: 0.8 },
  paint: { roughness: 0.6 },
  concrete: { tex: ['concrete'], roughness: 0.93 },
  glass: { window: true, roughness: 0.12, metalness: 0 },
  lampglass: { glow: 2.2, roughness: 0.35 },
  clearglass: { roughness: 0.06, transparent: true, opacity: 0.28 },
};

/** Register an extra named material (do it at module level). */
export function defineMaterial(name: string, def: MatDef) { MATERIALS[name] = def; }

const cache = new WeakMap<GameContext, Map<string, { mat: THREE.Material; repeat: number }>>();

export function landmarkMaterial(ctx: GameContext, name: string): { mat: THREE.Material; repeat: number } {
  let m = cache.get(ctx);
  if (!m) cache.set(ctx, (m = new Map()));
  const hit = m.get(name);
  if (hit) return hit;
  const d = MATERIALS[name];
  if (!d) console.warn(`[landmarks] unknown material "${name}"`);
  const def = d ?? {};
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, roughness: def.roughness ?? 0.85, metalness: def.metalness ?? 0,
    side: def.side ?? THREE.FrontSide,
  });
  mat.name = 'landmark:' + name;
  let repeat = 2;
  if (def.tex) {
    const lib = ctx.use<{ get(n: string): any }>('textures');
    let set: any, used = '';
    for (const n of def.tex) { try { set = lib?.get(n); used = n; } catch { /* unknown */ } if (set) break; }
    if (set) {
      mat.map = set.map;
      // normalise by the texture's average brightness so the paint you choose is the paint you see
      const mean = ctx.use<any>('textures')?.mean?.(used) as THREE.Color | undefined;
      if (mean) mat.color.setRGB(Math.min(6, 0.95 / Math.max(0.05, mean.r)), Math.min(6, 0.95 / Math.max(0.05, mean.g)), Math.min(6, 0.95 / Math.max(0.05, mean.b)));
      repeat = set.repeatMeters || 2;
      if (set.normalMap) { mat.normalMap = set.normalMap; mat.normalScale.setScalar(def.normalScale ?? 1); }
      if (set.roughnessMap) { mat.roughnessMap = set.roughnessMap; mat.roughness = Math.min(1, (def.roughness ?? 0.85) * 1.1); }
    }
  }
  if (def.transparent) { mat.transparent = true; mat.opacity = def.opacity ?? 0.5; mat.depthWrite = false; }
  if (def.polygonOffset) { mat.polygonOffset = true; mat.polygonOffsetFactor = def.polygonOffset; mat.polygonOffsetUnits = def.polygonOffset; }
  if (def.window || def.glow) {
    const night = ctx.gfx.uniforms.uNight;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uLmNight = night;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLmNight;')
        .replace('#include <color_fragment>', def.window ? 'diffuseColor.rgb = vec3(0.028, 0.038, 0.046);' : '#include <color_fragment>')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * uLmNight * ${(def.window ? 0.85 : def.glow!).toFixed(2)};`);
    };
    mat.customProgramCacheKey = () => (def.window ? 'lm-window' : 'lm-glow' + def.glow);
  }
  if (mat.map) { try { (ctx.use<any>('textures'))?.painterly?.(mat, { macro: 0.8 }); } catch { /* optional */ } }
  ctx.gfx.prepMaterial(mat);
  const r = { mat, repeat };
  m.set(name, r);
  return r;
}
