// The seaside material: one draw call for everything baked with Geo (wood, stone, fabric, enamel, signs, neon).
import * as THREE from 'three';
import '@fontsource/russo-one/cyrillic-400.css';
import '@fontsource/lobster/cyrillic-400.css';
import '@fontsource/caveat/cyrillic-400.css';
import '@fontsource/pt-sans/cyrillic-400.css';
import '@fontsource/pt-sans/latin-400.css';
import '@fontsource/pt-sans-narrow/cyrillic-400.css';
import '@fontsource/playfair-display/cyrillic-400.css';
import type { GameContext } from '@/core/api';
import { ATLAS, WHITE, drawAtlas } from './atlas';
import type { Geo, GeoArrays } from './geo';

let atlasTex: THREE.CanvasTexture | null = null;
export function atlas(ctx: GameContext): THREE.CanvasTexture {
  if (atlasTex) return atlasTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = ATLAS;
  const g = cv.getContext('2d')!;
  drawAtlas(g);
  const t = atlasTex = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  const S = 'АБВабвіїєґ№12';
  const fonts = Promise.all(['Russo One', 'Lobster', 'Caveat', 'PT Sans', 'PT Sans Narrow', 'Playfair Display'].map((f) => document.fonts.load(`40px "${f}"`, S).catch(() => [])));
  void ctx.busy.track(Promise.race([fonts, new Promise((r) => setTimeout(r, 5000))]).then(() => { drawAtlas(g); t.needsUpdate = true; }), 'beach:atlas');
  return t;
}

const NOISE = /* glsl */`
float bhash(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float bnoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(mix(bhash(i),bhash(i+vec3(1,0,0)),f.x),mix(bhash(i+vec3(0,1,0)),bhash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(bhash(i+vec3(0,0,1)),bhash(i+vec3(1,0,1)),f.x),mix(bhash(i+vec3(0,1,1)),bhash(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

const cache = new WeakMap<GameContext, Record<string, THREE.Material>>();
function memo<T extends THREE.Material>(ctx: GameContext, k: string, mk: () => T): T {
  let c = cache.get(ctx); if (!c) cache.set(ctx, (c = {}));
  return (c[k] ??= mk()) as T;
}

/** tint = the per-instance colours of a Crowd (see batch.ts): that material is its own and must be disposed with it */
export function kitMaterial(ctx: GameContext, cutout = false, tint?: THREE.Texture): THREE.MeshStandardMaterial {
  if (tint) return make(ctx, false, tint);
  return memo(ctx, 'kit' + cutout, () => make(ctx, cutout));
}
/** All attributes are the standard four, so the landmark loader can cut, simplify and shadow the meshes. toGeometry() packs the rest into uv:
 *  u = pattern + 16 slot + 64 glow(5 bit) + picture u / 2 + .25,  v = gloss(5 bit) + 32 flutter(4 bit) + picture v / 2 + .25 */
function make(ctx: GameContext, cutout: boolean, tint?: THREE.Texture): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: cutout ? THREE.DoubleSide : THREE.FrontSide, vertexColors: true, alphaTest: cutout ? 0.001 : 0 });
    m.name = 'beachkit'; if (tint) m.defines = { ...m.defines, KTINT: 1 };
    const u = { uAtlas: { value: atlas(ctx) }, ...(tint ? { uKTint: { value: tint } } : {}) };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, { uKTime: ctx.gfx.uniforms.uTime, uKNight: ctx.gfx.uniforms.uNight, uKWind: ctx.gfx.uniforms.uWind, uKSun: ctx.gfx.uniforms.uSunDir, uKSunC: ctx.gfx.uniforms.uSunColor });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
#ifdef KTINT
uniform sampler2D uKTint;
#endif
varying vec4 vCol; varying vec4 vFx; varying vec2 vAuv; varying vec3 vWp; varying vec3 vWn; uniform float uKTime; uniform vec2 uKWind;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
float kA=floor(uv.x), kB=floor(uv.y); vAuv=(fract(uv)-.25)*2.;
vFx=vec4(floor(kA/64.)/31.,floor(kB/32.)/15.,mod(kA,16.)*16./255.,0.); vCol=vec4(color.rgb,mod(kB,32.)/31.);
mat4 kMM=modelMatrix;
#ifdef USE_BATCHING
kMM=modelMatrix*batchingMatrix;
#endif
#ifdef USE_INSTANCING
kMM=modelMatrix*instanceMatrix;
#endif
#ifdef KTINT
{ int kI=int(getIndirectIndex(gl_DrawID))*2; ivec2 kP=ivec2(kI%256,kI/256); vec4 tA=texelFetch(uKTint,kP,0), tB=texelFetch(uKTint,kP+ivec2(1,0),0); float kS=mod(floor(kA/16.),4.);
  vCol.rgb=min(vec3(1.),vCol.rgb*(kS==1.?tA.rgb:kS==2.?tB.rgb:vec3(1.))*tA.a*1.275); vFx.x*=tB.a; }
#endif
{ vec3 w=(kMM*vec4(position,1.)).xyz; vWp=w; vWn=mat3(kMM)*normal;
  float f=vFx.y; if(f>0.){ float p=dot(w.xz,vec2(1.7,1.3)); float s=sin(uKTime*2.6+p)+.5*sin(uKTime*5.3+p*2.1);
   transformed += vec3(uKWind.x*.05,.028,uKWind.y*.05)*s*f; } }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D uAtlas; uniform float uKTime; uniform float uKNight; uniform vec3 uKSun; uniform vec3 uKSunC; varying vec4 vCol; varying vec4 vFx; varying vec2 vAuv; varying vec3 vWp; varying vec3 vWn; ${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
vec4 kTx=texture2D(uAtlas,vAuv); ${cutout ? 'if(kTx.a<.5) discard;' : ''}
vec3 kC=pow(clamp(vCol.rgb,0.,1.),vec3(2.2)); float kGloss=clamp(vCol.a,0.,1.); float kM=floor(vFx.z*255./16.+.5);
{ float dist=length(vViewPosition); float nr=1.-smoothstep(25.,70.,dist);
  float lo=bnoise(vWp*.55), mid=bnoise(vWp*3.1);
  float v=1.+(lo-.5)*.16+(mid-.5)*.10*nr;
  vec3 an=abs(vWn);
  if(kM==1.){ v*=1.+nr*(bnoise(vec3(vWp.x*9.,vWp.y*42.,vWp.z*9.))-.5)*.28; }
  else if(kM==2.){ float h=an.x>an.z?vWp.z:vWp.x; float cr=vWp.y/.34; float row=floor(cr); float jx=h/.72+.5*mod(row,2.);
     float j=an.y<.6? min(smoothstep(0.,.05,abs(fract(cr)-.5)*-1.+.5), smoothstep(0.,.025,abs(fract(jx)-.5)*-1.+.5)) : 1.;
     v*=mix(1.,mix(.72,1.,j),nr*.9+.1); v*=1.+(an.y<.6?(bhash(vec3(floor(jx),row,3.))-.5)*.22:0.); v*=1.+nr*(bnoise(vWp*17.)-.5)*.22; }
  else if(kM==3.){ v*=1.+(bnoise(vec3(vWp.x*1.3,vWp.y*.35,vWp.z*1.3))-.5)*.16; }
  else if(kM==4.){ v*=1.+nr*(bnoise(vWp*vec3(7.,2.,7.))-.5)*.14; }
  else if(kM==6.){ float r=bnoise(vWp*8.)*.6+bnoise(vWp*21.)*.4; kC=mix(kC,vec3(.20,.075,.03),smoothstep(.42,.62,r)); }
  else if(kM==7.){ vec2 q=vWp.xz/.4; vec2 g=abs(fract(q)-.5); float j=smoothstep(.5,.47,max(g.x,g.y)); v*=mix(1.,mix(.78,1.,j),nr)*(1.+(bhash(vec3(floor(q),7.))-.5)*.16*nr); }
  else if(kM==8.){ v*=.86+.34*bnoise(vec3(vWp.x*26.,vWp.y*9.,vWp.z*26.))*max(nr,.4); }
  else if(kM==10.){ float nn=1.-smoothstep(.5,2.2,dist); vec2 q=vWp.xz*820.+vWp.y*300.; v*=1.+(lo-.5)*.14+nn*.07*(sin(q.x)*sin(q.y))+nr*(bnoise(vWp*vec3(5.,11.,5.))-.5)*.10; }
  kC*=v; }
{ float l=dot(kC,vec3(.3,.59,.11)); kC=mix(vec3(l),kC,vFx.x>0.?1.:.86); }
diffuseColor.rgb=kC*kTx.rgb;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor=kM==10.?.9:mix(.93,.22,kGloss); // canvas: gloss = how much more light comes through (screen-space AO eats the inside of the dome)`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if(!(dot(normal,normal)>.5)) normal=normalize(vViewPosition);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if(kM==10.){ float b=max(0.,-dot(normalize(vWn),uKSun)); totalEmissiveRadiance+=kC*(kC*.5+.5)*uKSunC*b*.2*(1.+2.6*vCol.a); } // the sun glows through the cloth
{ float g=vFx.x; if(g>0.){ vec3 e=kC*kTx.rgb; float k=smoothstep(.15,.7,uKNight);
   if(kM==5.){ float b=fract(uKTime*2.05); float p=.62+.38*exp(-b*4.); e*=p*(1.+.35*sin(uKTime*.7+vWp.x*.15+vWp.z*.11)); k=max(k,.12); }
   if(kM==9.){ e*=.85+.3*sin(uKTime*3.+dot(floor(vWp*2.),vec3(3.1,1.7,2.3))); }
   totalEmissiveRadiance+=e*g*k*3.2; } }`);
    };
    m.customProgramCacheKey = () => 'beachkit' + cutout + !!tint;
    return ctx.gfx.prepMaterial(m);
}

/** Pools and fountain basins: bright shallow water with painted caustics; glows from below at night. */
export function poolMaterial(ctx: GameContext): THREE.MeshStandardMaterial {
  return memo(ctx, 'pool', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x59bfc9, roughness: 0.08, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uKTime: ctx.gfx.uniforms.uTime, uKNight: ctx.gfx.uniforms.uNight });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWp; uniform float uKTime,uKNight; ${NOISE}
float caus(vec2 p){ float t=uKTime*.6; float a=bnoise(vec3(p*1.7+t*.3,t)); float b=bnoise(vec3(p*2.3-t*.25,t*1.2+9.)); return pow(1.-abs(a-b)*1.6,9.); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float kc=caus(vWp.xz); { vec2 g=abs(fract(vWp.xz/.5)-.5); float j=smoothstep(.46,.5,max(g.x,g.y))*(1.-smoothstep(12.,45.,length(vViewPosition))); diffuseColor.rgb*=1.-j*.12; diffuseColor.rgb+=vec3(.22,.3,.28)*kc; }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 e=vec2(.08,0.); float t=uKTime; float n0=bnoise(vec3(vWp.xz*2.2,t)); vec3 dn=vec3(bnoise(vec3((vWp.xz+e.xy)*2.2,t))-n0,0.,bnoise(vec3((vWp.xz+e.yx)*2.2,t))-n0); normal=normalize(normal+(viewMatrix*vec4(-dn*1.2,0.)).xyz); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(.35+.9*kc)*smoothstep(.15,.7,uKNight)*.9;');
    };
    m.customProgramCacheKey = () => 'beachpool';
    return ctx.gfx.prepMaterial(m);
  });
}

export function toGeometry(a: GeoArrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = a.pos.length / 3, col = new Uint8Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const o = i * 4, white = a.uv[i * 2] === 0 && a.uv[i * 2 + 1] === 0; for (let c = 0; c < 3; c++) col[i * 3 + c] = a.col[o + c];
    uv[i * 2] = Math.round(a.fx[o + 2] / 16) + 16 * a.slot[i] + 64 * Math.round(a.fx[o] * 31 / 255) + 0.25 + 0.5 * (white ? WHITE[0] : a.uv[i * 2]);
    uv[i * 2 + 1] = Math.round(a.col[o + 3] * 31 / 255) + 32 * Math.round(a.fx[o + 1] * 15 / 255) + 0.25 + 0.5 * (white ? WHITE[1] : a.uv[i * 2 + 1]);
  }
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.nor, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(a.idx) : a.idx, 1));
  g.computeBoundingSphere();
  return g;
}
/** Bake a Geo to a mesh. Geo coordinates are relative to `origin` (keeps float precision high far from 0,0). */
export function toMesh(ctx: GameContext, g: Geo | GeoArrays, origin?: { x: number; y?: number; z: number }, o: { cutout?: boolean; cast?: boolean } = {}): THREE.Mesh {
  const m = new THREE.Mesh(toGeometry('arrays' in g ? g.arrays() : g), kitMaterial(ctx, o.cutout));
  m.castShadow = o.cast !== false; m.receiveShadow = true;
  if (origin) m.position.set(origin.x, origin.y ?? 0, origin.z);
  return m;
}
