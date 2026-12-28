// Coursed masonry drawn in the shader on top of the shared stucco texture: courses, joints, stone-to-stone variation, stripes and diaper.
// UV of a Mason wall is metres, so courses run through every wall of a building at the same height.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { defineMaterial, landmarkMaterial } from '@/systems/landmarks/kit';

export interface MasonryDef {
  /** course height and stone length, metres */
  course: number; block: number;
  /** darkness of the joints 0..1 and stone-to-stone variation 0..1 */
  joint?: number; vary?: number;
  /** colour multiplier of the second stone (sRGB hex relative to the vertex colour) */
  second?: number;
  /** stripes: every `every` courses, `wide` of them in the second stone */
  bands?: { every: number; wide: number };
  /** lozenge pattern like the Doge's palace: period in stones */
  diaper?: number;
}
const DEFS: Record<string, MasonryDef> = {
  /** sandstone-coloured ashlar with a paler band every fifth course */
  hist_kirche: { course: 0.36, block: 0.78, joint: 0.3, vary: 0.13, second: 0xeed9b4, bands: { every: 6, wide: 5 } },
  /** pale and rose stone in stripes */
  hist_stripe: { course: 0.34, block: 0.72, joint: 0.26, vary: 0.1, second: 0xe2b49e, bands: { every: 3, wide: 1 } },
  /** rose lozenges on pale stone */
  hist_diaper: { course: 0.3, block: 0.3, joint: 0.2, vary: 0.09, second: 0xe3b7a2, diaper: 8 },
  /** stadium seats: a gap every half metre */
  hist_seats: { course: 40, block: 0.52, joint: 0.75, vary: 0.12 },
  /** white cladding panels */
  hist_panel: { course: 1.36, block: 3.6, joint: 0.22, vary: 0.025 },
  /** big plain limestone courses, weathered */
  hist_ashlar: { course: 0.44, block: 0.95, joint: 0.36, vary: 0.16 },
};
for (const k of Object.keys(DEFS)) defineMaterial(k, { tex: ['stucco_white', 'plaster'], roughness: 0.93 });
defineMaterial('hist_panel', { roughness: 0.5 });
defineMaterial('hist_turf', { tex: ['grass', 'plaster'], roughness: 0.97 });
/** painted rusticated ground floor */
defineMaterial('rustic', { tex: ['stone_rusticated', 'plaster'], roughness: 0.92 });
/** oiled timber without board texture */
defineMaterial('hist_beam', { roughness: 0.75 });
/** old red brick, tinted by the vertex colour */
defineMaterial('brick', { tex: ['brick_silicate', 'plaster'], roughness: 0.93 });
defineMaterial('hist_worn', { tex: ['plaster_worn', 'plaster'], roughness: 0.94 });

const done = new WeakSet<THREE.Material>();
const lin = (h: number) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
/** Call once at the start of build(), before Mason.build. */
export function setupMasonry(ctx: GameContext) {
  for (const [name, d] of Object.entries(DEFS)) {
    const { mat, repeat } = landmarkMaterial(ctx, name);
    if (done.has(mat) || !(mat as THREE.MeshStandardMaterial).map) continue;
    done.add(mat);
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
    const pick = d.diaper
      ? `float hb = 0.0, pa = mod(cell.x + row, ${d.diaper.toFixed(1)}), pb = mod(cell.x - row, ${d.diaper.toFixed(1)}); float second = (pa < 0.5 || pb < 0.5) ? 1.0 : (abs(pa - ${(d.diaper / 2).toFixed(1)}) < 0.6 && abs(pb - ${(d.diaper / 2).toFixed(1)}) < 0.6) ? 0.8 : 0.0;`
      : d.bands ? `float second = mod(row, ${d.bands.every.toFixed(1)}) < ${(d.bands.wide - 0.5).toFixed(1)} ? 1.0 : 0.0;` : 'float second = 0.0;';
    mat.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
      {
        vec2 hw = vMapUv * ${repeat.toFixed(3)};
        float row = floor(hw.y / ${d.course.toFixed(3)});
        vec2 q = vec2(hw.x / ${d.block.toFixed(3)} + ${d.diaper ? '0.0' : 'mod(row, 2.0) * 0.5'}, hw.y / ${d.course.toFixed(3)});
        vec2 cell = floor(q), fr = fract(q);
        vec2 px = fwidth(hw) + 1e-4;
        float seen = clamp(1.6 - max(px.x, px.y) / 0.045, 0.0, 1.0);
        vec2 e = min(fr, 1.0 - fr) * vec2(${d.block.toFixed(3)}, ${d.course.toFixed(3)});
        float jt = 1.0 - min(smoothstep(0.006, 0.02 + px.x, e.x), smoothstep(0.006, 0.02 + px.y, e.y));
        float rnd = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        ${pick}
        diffuseColor.rgb *= mix(vec3(1.0), ${lin(d.second ?? 0xffffff)}, second);
        diffuseColor.rgb *= 1.0 + (rnd - 0.55) * ${(d.vary ?? 0.1).toFixed(3)} * 2.0 * mix(0.35, 1.0, seen);
        diffuseColor.rgb *= 1.0 - jt * ${(d.joint ?? 0.3).toFixed(3)} * seen;
      }
      #include <color_fragment>`);
    };
    mat.customProgramCacheKey = () => `${key()}|${name}`;
    mat.needsUpdate = true;
  }
}
