// One uber material for every prop: texture array layer, roughness, metalness and night emission come per vertex.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { L } from './geo';
import { TEX_LAYERS, TEX_SIZE } from './textures';

export interface PropMaterials { solid: THREE.Material; cut: THREE.Material; glass: THREE.Material; setTextures(albedo: Uint8Array<ArrayBuffer>, nrm: Uint8Array<ArrayBuffer>): void }

export function createMaterials(ctx: GameContext): PropMaterials {
  const mk = (d: Uint8Array<ArrayBuffer>, s: number, n: number, srgb: boolean) => {
    const t = new THREE.DataArrayTexture(d, s, s, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  const uA = { value: mk(new Uint8Array(TEX_LAYERS * 4).fill(235), 1, TEX_LAYERS, true) };
  const flat = new Uint8Array(TEX_LAYERS * 4); for (let i = 0; i < TEX_LAYERS; i++) flat.set([128, 128, 255, 128], i * 4);
  const uN = { value: mk(flat, 1, TEX_LAYERS, false) };
  const u = ctx.gfx.uniforms;

  const make = (mode: 'solid' | 'cut' | 'glass') => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, name: 'props-' + mode });
    if (mode === 'glass') { m.transparent = true; m.depthWrite = false; }
    if (mode === 'cut') m.alphaToCoverage = false;
    m.onBeforeCompile = (s) => {
      s.uniforms.uPA = uA; s.uniforms.uPN = uN; s.uniforms.uPTime = u.uTime; s.uniforms.uPNight = u.uNight; s.uniforms.uPWind = u.uWind;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec4 aMat; attribute vec2 aUv; varying vec4 vPM; varying vec2 vPUv; varying vec3 vPW; uniform float uPTime; uniform vec2 uPWind;`)
        .replace('#include <color_vertex>', `#include <color_vertex>
vColor.rgb *= vColor.rgb; vPM = aMat * 255.0; vPUv = aUv; vPW = (modelMatrix * vec4(position, 1.0)).xyz;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
${mode === 'glass' ? 'if (aMat.w > 0.737 && aMat.w < 0.874) objectNormal = vec3(0.0, 1.0, 0.0); // a jet: the attribute holds its tangent' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
${mode === 'glass' ? `if (aMat.w > 0.737 && aMat.w < 0.874) { // fountain jet: a ribbon that faces the camera
  vec3 jw = (modelMatrix * vec4(position, 1.0)).xyz, je = cameraPosition - jw, js = cross(normal, je);
  transformed += js / max(length(js), 1e-4) * (aUv.x * 2.0 - 0.5) * max(0.022 + 0.05 * aUv.y * 2.0, length(je) * 0.0012);
}` : `if (aMat.w > 0.5) {
  float pw = (aMat.w * 255.0 - 128.0) / 127.0; vec3 pp = (modelMatrix * vec4(position, 1.0)).xyz;
  float ph = pp.x * 0.55 + pp.z * 0.7, g = 0.55 + 0.45 * sin(uPTime * 0.43 + pp.x * 0.02 + pp.z * 0.03);
  float w1 = sin(uPTime * 2.1 + ph) * 0.6 + sin(uPTime * 3.7 + ph * 2.3 + position.y * 2.0) * 0.4;
  vec2 dir = normalize(uPWind + vec2(1e-4)); float amp = pw * g * (0.35 + length(uPWind));
  transformed.xz += dir * amp * (0.16 + 0.17 * w1); transformed.y += amp * 0.05 * abs(w1);
}`}`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
uniform highp sampler2DArray uPA; uniform highp sampler2DArray uPN; uniform float uPTime; uniform float uPNight; varying vec4 vPM; varying vec2 vPUv; varying vec3 vPW;
${mode === 'glass' ? `float wH(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(127.1, 311.7))) * 43758.5453); }
float wN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wH(i), wH(i + vec2(1.0, 0.0)), f.x), mix(wH(i + vec2(0.0, 1.0)), wH(i + 1.0), f.x), f.y); }` : ''}
float pHash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float pLayer = floor(vPM.x + 0.5); vec4 pTex = texture(uPA, vec3(vPUv, pLayer)); vec4 pNr = texture(uPN, vec3(vPUv, pLayer));
diffuseColor.rgb *= pTex.rgb;
${mode === 'cut' ? `{ vec2 td = fwidth(vPUv) * ${TEX_SIZE}.0; float mip = max(0.0, log2(max(td.x, td.y)));
  float cut = mix(0.42, pHash(gl_FragCoord.xy) * 0.9 + 0.04, smoothstep(0.6, 2.2, mip)); if (pTex.a < cut) discard; }` : ''}
${mode === 'glass' ? `// fountain water (models/fountain.ts): fx 140 surface, 172 curtain, 204 jet, 242 splash. aUv is stored / 2 (repeat of the plain layer)
vec2 wu = vPUv * 2.0; float wT = mod(uPTime, 289.0);
if (vPM.w > 223.0) { float n = wN(vec2(wu.x * 9.0, wu.y * 3.0 - wT * 3.0)) * 0.6 + wN(vec2(wu.x * 21.0 + 5.0, wT * 7.0)) * 0.4;
  diffuseColor.a *= smoothstep(0.3, 0.62, n) * sin(3.1416 * clamp(wu.y, 0.0, 1.0)); }
else if (vPM.w > 188.0) { float x = wu.x * 2.0 - 1.0, n = wN(vec2(wu.y * 10.0 - wT * 8.0, wu.x * 2.0));
  diffuseColor.a *= (1.0 - x * x) * mix(0.7, smoothstep(0.34, 0.7, n), smoothstep(0.05, 0.55, wu.y)); }
else if (vPM.w > 156.0) { float d = clamp(wu.y, 0.0, 1.0), ph = sqrt(d) * 3.2 - wT * 6.0; // falls faster the lower it is, so the streaks stretch
  float n = wN(vec2(wu.x * 8.0, ph)) * 0.42 + wN(vec2(wu.x * 21.0 + 3.0, ph * 1.8)) * 0.28 + wN(vec2(wu.x * 5.0, wT * 0.35)) * 0.3, th = mix(0.43, 0.58, d);
  float a = mix(smoothstep(th, th + 0.2, n), 0.38 - 0.22 * d, smoothstep(0.35, 1.1, fwidth(wu.x) * 14.0));
  diffuseColor.a *= a * mix(1.0, 0.72, d) * smoothstep(0.0, 0.03, d); }` : ''}`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vPM.y / 255.0 + (pNr.a - 0.502) * 2.0, 0.04, 1.0);`)
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vPM.z / 255.0 * (1.0 - smoothstep(0.52, 0.6, pNr.a));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vPUv), s1 = dFdy(vPUv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0); vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  vec3 mn = pNr.xyz * 2.0 - 1.0; mn.z = max(mn.z, 0.05); normal = normalize(T * (mn.x * sc * faceDirection) + B * (mn.y * sc * faceDirection) + normal * mn.z);
${mode === 'glass' ? `if (vPM.w > 127.5 && vPM.w < 156.0) { float fw = fwidth(wu.x), k = 1.0 - smoothstep(0.04, 0.14, fw), dd = abs(wu.x);
  float ring = cos(dd * 26.0 - wT * 8.0) * exp(-dd * 1.5) * 0.17 * k; vec3 rd = T / max(length(T), 1e-9);
  vec2 q = vPW.xz * 5.0; float e = 0.35, n0 = wN(q + vec2(wT * 0.7, wT * 0.4)) + wN(q * 1.9 - vec2(wT * 0.8, 0.0)) * 0.5;
  vec2 sl = vec2(wN(q + vec2(wT * 0.7 + e, wT * 0.4)) + wN(q * 1.9 + vec2(e - wT * 0.8, 0.0)) * 0.5, wN(q + vec2(wT * 0.7, wT * 0.4 + e)) + wN(q * 1.9 + vec2(-wT * 0.8, e)) * 0.5) - n0;
  normal = normalize(normal + rd * ring * sign(wu.x) + (viewMatrix * vec4(sl.x, 0.0, sl.y, 0.0)).xyz * 0.16 * mix(0.35, 1.0, k));
  diffuseColor.a = mix(0.74, 0.97, pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0)); }` : ''} }`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
${mode === 'glass' ? 'if (vPM.w > 127.5 && vPM.w < 156.0) reflectedLight.indirectSpecular *= 0.42; // trees and houses around it, not only sky' : ''}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (vPM.w < 127.5) totalEmissiveRadiance += diffuseColor.rgb * (vPM.w / 127.0) * (0.06 + uPNight * 1.25);`);
    };
    m.customProgramCacheKey = () => 'props-v4-' + mode;
    ctx.gfx.prepMaterial(m);
    return m;
  };
  void L;
  return {
    solid: make('solid'), cut: make('cut'), glass: make('glass'),
    setTextures(a, n) { uA.value.dispose(); uN.value.dispose(); uA.value = mk(a, TEX_SIZE, TEX_LAYERS, true); uN.value = mk(n, TEX_SIZE, TEX_LAYERS, false); },
  };
}
