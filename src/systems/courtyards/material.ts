// The kit material (BatchedMesh: tint + seed per instance) and the paving material. Same texture array for both.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { L } from '@/systems/props/geo';
import { X } from './kit';
import { LAYERS, SIZE } from './textures';

export function createMaterials(ctx: GameContext) {
  const mk = (d: Uint8Array<ArrayBuffer>, s: number, srgb: boolean) => { const t = new THREE.DataArrayTexture(d, s, s, LAYERS); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const flat = new Uint8Array(LAYERS * 4); for (let i = 0; i < LAYERS; i++) flat.set([128, 128, 255, 128], i * 4);
  const uA = { value: mk(new Uint8Array(LAYERS * 4).fill(200), 1, true) }, uN = { value: mk(flat, 1, false) }, u = ctx.gfx.uniforms;
  const NORMAL = `#include <normal_fragment_maps>
{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vPUv), s1 = dFdy(vPUv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0); vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  vec3 mn = pNr.xyz * 2.0 - 1.0; mn.z = max(mn.z, 0.05); normal = normalize(T * (mn.x * sc * faceDirection) + B * (mn.y * sc * faceDirection) + normal * mn.z); }`;
  const HEAD = `#include <common>
uniform highp sampler2DArray uPA; uniform highp sampler2DArray uPN; uniform float uPTime; uniform float uPNight; varying vec4 vPM; varying vec2 vPUv;
float yH(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float yR(float n) { return fract(sin(n * 91.3458) * 47453.5453); }`;
  const bind = (s: any) => { s.uniforms.uPA = uA; s.uniforms.uPN = uN; s.uniforms.uPTime = u.uTime; s.uniforms.uPNight = u.uNight; s.uniforms.uPWind = u.uWind; };

  const kit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, name: 'courtyards-kit' });
  kit.onBeforeCompile = (s) => {
    bind(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aMat; attribute vec2 aUv; varying vec4 vPM; varying vec2 vPUv; varying vec4 vTint; uniform float uPTime; uniform vec2 uPWind;`)
      .replace('#include <color_vertex>', `vColor = vec4(color.rgb * color.rgb, color.a); vPM = aMat * 255.0; vPUv = aUv;
#ifdef USE_BATCHING_COLOR
vTint = getBatchingColor(getIndirectIndex(gl_DrawID));
#else
vTint = vec4(1.0);
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_BATCHING
if (aMat.w > 0.503) { // washing and leaves: a slow lift with the gusts, ripples running down the cloth
  float pw = (aMat.w * 255.0 - 128.0) / 127.0; vec3 pp = (batchingMatrix * vec4(position, 1.0)).xyz; float wl = length(uPWind); vec2 dir = uPWind / max(wl, 1e-3);
  float ph = dot(pp.xz, vec2(0.55, 0.7)) + vTint.a * 6.0, g = 0.5 + 0.5 * sin(uPTime * 0.47 + dot(pp.xz, dir) * 0.16) * sin(uPTime * 0.19 + 1.3);
  float w1 = sin(uPTime * 2.2 + ph - position.y * 2.2) * 0.6 + sin(uPTime * 3.9 + ph * 2.7 + position.x * 5.0 - position.y * 3.0) * 0.4;
  float amp = pw * (0.12 + 0.9 * min(wl, 1.6) * g); vec3 off = vec3(dir.x, 0.0, dir.y) * amp * (0.55 + 0.3 * w1); off.y = amp * amp * 0.35;
  transformed += transpose(mat3(batchingMatrix)) * off;
}
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD + '\nvarying vec4 vTint;')
      .replace('#include <color_fragment>', `float pLayer = floor(vPM.x + 0.5); vec4 pTex = texture(uPA, vec3(vPUv, pLayer)); vec4 pNr = texture(uPN, vec3(vPUv, pLayer));
bool pCut = pLayer == ${X.leaf}.0 || pLayer == ${X.coat}.0 || pLayer == ${L.pickets}.0 || pLayer == ${L.chain}.0;
if (pCut) { vec2 td = fwidth(vPUv) * ${SIZE}.0; float mip = max(0.0, log2(max(td.x, td.y))); if (pTex.a < mix(0.42, yH(gl_FragCoord.xy) * 0.9 + 0.04, smoothstep(0.8, 2.4, mip))) discard; }
float pMask = (pLayer >= ${X.wpaint}.0 && !pCut) ? pTex.a : 1.0;
diffuseColor.rgb *= vColor.rgb * pTex.rgb * mix(vec3(1.0), vTint.rgb, (1.0 - vColor.a) * pMask) * (0.93 + 0.12 * vTint.a);
if (pLayer == ${X.leaf}.0) { float lg = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lg), 0.12) * 0.84; }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vPM.y / 255.0 + (pNr.a - 0.502) * 2.0, 0.04, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vPM.z / 255.0;`)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (vPM.w > 0.5 && vPM.w < 127.5 && !pCut) { // cut-outs (leaves) blend from still to swaying: their w is no light
  float e = vPM.w / 127.0;
  if (pLayer == ${X.curtain}.0) { float pid = floor(vPUv.x * 2.0) + floor(vPUv.y * 2.0) * 2.0, room = yR(vTint.a * 7.13 + 0.3); float on = step(0.42, room) * mix(0.75, 1.15, yR(vTint.a * 3.7 + pid)); vec3 warm = vec3(1.0, 0.66, 0.34);
    if (vTint.a > 0.93) { float f = 0.55 + 0.45 * yR(floor(uPTime * 3.3) + vTint.a * 50.0); warm = mix(vec3(0.35, 0.55, 1.0), vec3(0.8, 0.85, 1.0), f) * f; on = 1.0; }
    totalEmissiveRadiance += (pTex.rgb * 0.85 + 0.07) * warm * on * e * 0.95 * uPNight; }
  else totalEmissiveRadiance += diffuseColor.rgb * e * (0.03 + uPNight * 2.6);
}`);
  };
  kit.customProgramCacheKey = () => 'courtyards-kit-7'; ctx.gfx.prepMaterial(kit);

  // Ground. color: r distance to a wall (base) or to the rim (strip) / 2 m, g cover 0..1, b wet. aMat: x layer, y 255 = path strip, z layer under it.
  const ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, name: 'courtyards-ground', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  ground.onBeforeCompile = (s) => {
    bind(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aMat; attribute vec2 aUv; varying vec4 vPM; varying vec2 vPUv; varying vec2 vGw;
float fin(float v) { return (floatBitsToUint(v) & 0x7f800000u) == 0x7f800000u ? 0.0 : v; } // bits, because v != v is optimised away`).replace('#include <color_vertex>', `vColor = vec4(fin(color.r), fin(color.g), fin(color.b), 1.0); vPM = aMat * 255.0; vPUv = (floatBitsToUint(aUv.x) & 0x7f800000u) == 0x7f800000u || (floatBitsToUint(aUv.y) & 0x7f800000u) == 0x7f800000u ? position.xz * 0.4 : aUv;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vGw = (modelMatrix * vec4(position, 1.0)).xz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD + `
varying vec2 vGw; float gN(vec2 p) { return clamp((sqrt(texture(uPA, vec3(p, ${X.earth}.0)).g) - 0.44) * 3.0 + 0.5, 0.0, 1.0); }`)
      .replace('#include <color_fragment>', `float pLayer = floor(vPM.x + 0.5); bool strip = vPM.y > 127.0; bool lawn = pLayer == ${X.grass}.0; vec2 gu = vPUv, ew = vGw / 2.6;
float n1 = gN(vGw * 0.043 + 0.3), n2 = gN(vGw.yx * 0.17), n3 = gN(vGw * 0.61); float n = n1 * 0.45 + n2 * 0.35 + n3 * 0.2; float edge = vColor.r * 2.0;
vec4 pTex = texture(uPA, vec3(gu, pLayer)), pNr = texture(uPN, vec3(gu, pLayer)), eT = texture(uPA, vec3(ew, ${X.earth}.0)), eN = texture(uPN, vec3(ew, ${X.earth}.0));
vec3 earth = mix(vec3(0.158, 0.128, 0.09), eT.rgb, 0.2) * vec3(1.08, 1.03, 0.98) * (0.74 + 0.4 * n1 + 0.16 * n2 + 0.1 * n3); eN.xyz = mix(vec3(0.5, 0.5, 1.0), eN.xyz, 0.4); vec3 cov = earth; float a = 1.0, moss = 0.0;
vec3 base = pLayer == 3.0 ? vec3(0.42, 0.27, 0.2) : pLayer == 1.0 ? vec3(0.46, 0.43, 0.38) : pLayer == ${X.slabs}.0 ? vec3(0.98, 0.97, 0.96) : pLayer == ${X.cobble}.0 ? vec3(1.5, 1.4, 1.24) : pLayer == ${X.asphalt}.0 ? vec3(1.22, 1.2, 1.16) : vec3(1.0);
if (lawn) { float g = smoothstep(0.24, 0.52, n + (pTex.a - 0.5) * 0.55); cov = mix(earth * 1.12, pTex.rgb * mix(vec3(0.98, 0.95, 0.74), vec3(0.7, 0.8, 0.6), n1), g); pNr = mix(eN, pNr, g); }
else if (pLayer != ${X.earth}.0) { vec3 pv = pTex.rgb; if (pLayer == ${X.asphalt}.0) pv = mix(vec3(0.125, 0.12, 0.112), pv, 0.45); pv *= base * (0.8 + 0.4 * n2); float worn = smoothstep(0.62, 0.9, n + (1.0 - pTex.a) * 0.16 + (strip ? smoothstep(0.55, 0.05, edge) * 0.5 : 0.05)); cov = mix(pv, earth, worn * 0.85); pNr = mix(pNr, eN, worn); }
else pNr = eN;
if (strip) a = smoothstep(0.02, 0.3, edge + (n3 - 0.5) * 0.34 + (n2 - 0.5) * 0.2);
else if (!lawn) { moss = smoothstep(1.0, 0.0, edge + (n2 - 0.5) * 1.1) * (0.45 + 0.55 * n1); cov = mix(cov, cov * vec3(0.5, 0.66, 0.34), moss * 0.8); cov *= mix(0.68, 1.0, smoothstep(0.0, 0.9, edge)); }
a *= smoothstep(0.08, 0.6, vColor.g + (n2 - 0.5) * 0.35 * step(vColor.g, 0.98)); if (a < 0.01) discard;
float wet = smoothstep(0.1, 0.75, vColor.b + (n2 - 0.5) * 0.4) * step(0.01, vColor.b); cov *= 1.0 - wet * 0.5; cov *= min(1.0, 0.3 / max(0.001, dot(cov, vec3(0.2126, 0.7152, 0.0722)))); diffuseColor = vec4(cov, a);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(0.94 + (pNr.a - 0.502) * 2.0 - wet * 0.55, 0.12, 1.0);`)
      .replace('#include <normal_fragment_maps>', NORMAL);
  };
  ground.customProgramCacheKey = () => 'courtyards-ground-14'; ctx.gfx.prepMaterial(ground);
  return { kit, ground, setTextures(a: Uint8Array<ArrayBuffer>, n: Uint8Array<ArrayBuffer>) { uA.value.dispose(); uN.value.dispose(); uA.value = mk(a, SIZE, true); uN.value = mk(n, SIZE, false); } };
}
