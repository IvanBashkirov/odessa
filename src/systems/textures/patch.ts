// Material patches shared by every layer: world-space macro variation, tint mask, detiling.
import * as THREE from 'three';
import type { PainterlyOptions } from './api';

const VARYING = 'varying vec3 vPntW;\n';
const PARS = /* glsl */ `
float pntHash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float pntNoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(pntHash(i),pntHash(i+vec2(1,0)),f.x),mix(pntHash(i+vec2(0,1)),pntHash(i+vec2(1,1)),f.x),f.y); }
`;

export function painterly<T extends THREE.Material>(mat: T, opts: PainterlyOptions = {}): T {
  const macro = opts.macro ?? 1, mask = !!opts.tintMask, detile = !!opts.detile;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = function (shader, renderer) {
    prev?.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + VARYING).replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
      { vec4 pw=vec4(transformed,1.);
      #ifdef USE_BATCHING
        pw=batchingMatrix*pw;
      #endif
      #ifdef USE_INSTANCING
        pw=instanceMatrix*pw;
      #endif
      vPntW=(modelMatrix*pw).xyz; }`);
    let fs = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + VARYING + PARS);
    if (detile) fs = fs.replace('#include <map_fragment>', /* glsl */ `
      #ifdef USE_MAP
      { float k=pntNoise(vPntW.xz*.19)*.65+pntNoise(vPntW.xz*.61)*.35; vec4 t0=texture2D(map,vMapUv), t1=texture2D(map,vMapUv.yx*vec2(1.,-1.)*.83+vec2(.37,.71));
        diffuseColor*=mix(t0,t1,smoothstep(.40,.60,k+(t1.g-t0.g)*.35)); }
      #endif`);
    if (mask) {
      // map.rgb already multiplied by material.color: undo it where alpha says "not paint"
      fs = fs.replace('#include <map_fragment>', /* glsl */ `
        vec3 pntTint=diffuseColor.rgb; vec4 pntTexel=vec4(1.);
        #ifdef USE_MAP
          pntTexel=texture2D(map,vMapUv);
        #endif`).replace('#include <color_fragment>', /* glsl */ `
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR) || defined(USE_BATCHING_COLOR)
          pntTint*=vColor.rgb;
        #endif
        { // stored rgb = a*paint + (1-a)*bare; paint is near white, so the two can be told apart at soft edges
          float a=pntTexel.a, l=dot(pntTint,vec3(.3,.59,.11)); vec3 paint=a*mix(vec3(.88),pntTexel.rgb,a*a);
          diffuseColor.rgb=max(pntTexel.rgb-paint,0.)*mix(1.,clamp(l*1.6,.6,1.),.55)+paint*pntTint; }`);
    }
    if (macro > 0) fs = fs.replace('#include <alphamap_fragment>', /* glsl */ `#include <alphamap_fragment>
      { vec2 q=vec2(vPntW.x+vPntW.z*.31,vPntW.z-vPntW.x*.17+vPntW.y*.83);
        float a=pntNoise(q*.085)*.6+pntNoise(q*.31+7.)*.4, b=pntNoise(q*.047+31.);
        diffuseColor.rgb*=1.+(a-.5)*${(0.2 * macro).toFixed(3)};
        diffuseColor.rgb*=mix(vec3(1.),mix(vec3(1.035,1.,.95),vec3(.965,1.,1.045),smoothstep(.25,.75,b)),${macro.toFixed(3)}); }`);
    shader.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => `${prevKey()}|pnt:${macro}:${mask}:${detile}`;
  return mat;
}
