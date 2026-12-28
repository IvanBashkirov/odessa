import * as THREE from 'three';
import type { GameContext } from '@/core/api';

/** One material for every solid thing in this layer. aSurf = (glow, roughness, metalness); aSt = instance state. */
export function solidMaterial(ctx: GameContext) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  const u = ctx.gfx.uniforms;
  m.onBeforeCompile = (s) => {
    s.uniforms.uInfNight = u.uNight; s.uniforms.uInfTime = u.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aSurf; attribute vec2 aSt; varying vec3 vSurf; varying vec2 vSt; varying vec3 vLp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSurf = aSurf; vSt = aSt; vLp = position + vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z) * 0.37;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uInfNight, uInfTime; varying vec3 vSurf; varying vec2 vSt; varying vec3 vLp;
      float infH(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float infN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(infH(i),infH(i+vec3(1,0,0)),f.x),mix(infH(i+vec3(0,1,0)),infH(i+vec3(1,1,0)),f.x),f.y),mix(mix(infH(i+vec3(0,0,1)),infH(i+vec3(1,0,1)),f.x),mix(infH(i+vec3(0,1,1)),infH(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float infBit(float v, float b){ return step(0.5, mod(floor(v / b), 2.0)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (vSurf.x < 0.5) { float n = infN(vLp * vec3(9.0, 1.3, 9.0)) * 0.65 + infN(vLp * 31.0) * 0.35; diffuseColor.rgb *= 0.86 + 0.28 * n; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.78, 0.62), smoothstep(0.68, 0.9, infN(vLp * vec3(5.0, 1.0, 5.0) + 7.0)) * 0.5); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.z;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float g = floor(vSurf.x + 0.5); vec3 e = vec3(0.0);
        if (g == 1.0) { float ph = vSt.x; float on = smoothstep(0.22 + 0.3 * ph, 0.25 + 0.3 * ph, uInfNight); if (ph > 0.985) on = 0.0; else if (ph > 0.968) on *= step(0.45, infH(vec3(floor(uInfTime * 11.0), ph * 91.0, 1.0))) * step(0.3, infH(vec3(floor(uInfTime * 1.7), ph * 37.0, 2.0)));
          vec3 lc = vSt.y < 0.5 ? vec3(1.0, 0.5, 0.17) : vSt.y < 1.5 ? vec3(0.86, 0.94, 1.0) : vec3(1.0, 0.72, 0.4); e = lc * 7.0 * on; }
        else if (g == 2.0) e = vec3(1.0, 0.06, 0.03) * 4.0 * infBit(vSt.x, 1.0);
        else if (g == 3.0) e = vec3(1.0, 0.45, 0.02) * 4.0 * infBit(vSt.x, 2.0);
        else if (g == 4.0) e = vec3(0.05, 1.0, 0.45) * 3.2 * infBit(vSt.x, 4.0);
        else if (g == 5.0) e = vec3(1.0, 0.06, 0.03) * 3.5 * infBit(vSt.x, 8.0);
        else if (g == 6.0) e = vec3(0.05, 1.0, 0.45) * 3.0 * infBit(vSt.x, 16.0);
        else if (g == 7.0) e = vec3(1.0, 0.05, 0.02) * 6.0 * smoothstep(0.1, 0.3, uInfNight);
        totalEmissiveRadiance += e; }`);
  };
  m.customProgramCacheKey = () => 'infra-solid-2';
  return ctx.gfx.prepMaterial(m);
}

/** Atlas faces: sign plates, posters, boards. Instance attributes aUV (u0,v0,du,dv) and aLit. Back side = bare grey metal. */
export function faceMaterial(ctx: GameContext, map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
  const u = ctx.gfx.uniforms;
  m.onBeforeCompile = (s) => {
    s.uniforms.uInfNight = u.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aUV; attribute float aLit; varying float vLit;`).replace('#include <uv_vertex>', `#include <uv_vertex>
      vMapUv = aUV.xy + uv * aUV.zw; vLit = aLit;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uInfNight; varying float vLit;`).replace('#include <map_fragment>', `#include <map_fragment>
      if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.16, 0.17, 0.17);`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (gl_FrontFacing) totalEmissiveRadiance += diffuseColor.rgb * vLit * uInfNight;`);
  };
  m.customProgramCacheKey = () => 'infra-face-2';
  return ctx.gfx.prepMaterial(m);
}

export interface WireUniforms { uPx: { value: number }; uRange: { value: number } }
/** Camera-facing ribbons evaluated as sagging parabolas in the vertex shader; ≥ 1 px wide, thinner wires fade by alpha instead. */
export function wireMaterial(ctx: GameContext, U: WireUniforms) {
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const u = ctx.gfx.uniforms;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uPx: U.uPx, uRange: U.uRange, uInfTime: u.uTime, uInfSun: u.uSunColor, uInfSunDir: u.uSunDir, uInfWind: u.uWind });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 iA, iB; attribute vec4 iC; uniform float uPx, uRange, uInfTime; uniform vec2 uInfWind;
      varying float vWA, vWv, vWh; varying vec3 vWC; varying vec3 vWT, vWV; varying float vGl;`)
      .replace('#include <beginnormal_vertex>', `
      float wt = position.x, w4 = 4.0 * wt * (1.0 - wt); vec3 wd = iB.xyz - iA.xyz;
      vec3 wP = iA.xyz + wd * wt; wP.y -= iA.w * w4;
      float sw = iA.w * w4 * 0.16; wP.xz += normalize(uInfWind + vec2(1e-4)) * sw * (sin(uInfTime * 1.3 + iA.x * 0.7 + iA.z) * 0.6 + sin(uInfTime * 0.53 + iA.x) * 0.4);
      vec3 wT = normalize(vec3(wd.x, wd.y - iA.w * 4.0 * (1.0 - 2.0 * wt), wd.z));
      vec3 wC = cameraPosition - (modelMatrix * vec4(wP, 1.0)).xyz; float wDist = length(wC); wC /= max(wDist, 1e-3);
      vec3 wS = cross(wT, wC); float wl = length(wS); wS = wl > 1e-3 ? wS / wl : vec3(1.0, 0.0, 0.0);
      float need = uPx * wDist; float hw = max(iB.w + need * 0.5, need * 1.15); vWv = position.y; vWh = hw / need;
      vWA = min(1.0, 1.25 * pow(min(1.0, iB.w / (need * 0.55)), 0.6)) * (1.0 - smoothstep(iC.w * 0.72, iC.w, wDist / uRange));
      wP += wS * hw * position.y; vWC = iC.xyz; vWT = wT; vWV = wC; vGl = iC.x > 0.045 ? 1.0 : 0.3;
      vec3 objectNormal = normalize(wC * 0.55 + vec3(0.0, 1.0, 0.0));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = wP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uInfSun, uInfSunDir; varying float vWA, vWv, vWh, vGl; varying vec3 vWC, vWT, vWV;`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vWC; diffuseColor.a *= vWA * smoothstep(0.0, 1.0, (1.0 - abs(vWv)) * vWh); if (diffuseColor.a < 0.012) discard;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 h = normalize(vWV + uInfSunDir); float th = dot(normalize(vWT), h); totalEmissiveRadiance += min(uInfSun, vec3(1.0)) * vec3(0.10, 0.075, 0.055) * pow(max(0.0, 1.0 - th * th), 400.0) * vGl; }`);
  };
  m.customProgramCacheKey = () => 'infra-wire-3';
  return ctx.gfx.prepMaterial(m);
}
