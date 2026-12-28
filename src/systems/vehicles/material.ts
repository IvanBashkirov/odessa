// The two shared materials of the whole fleet (opaque + glass), driven by per-vertex material codes and a
// per-instance data texture. Every vehicle, wheel and door in the city is an instance in one of two BatchedMeshes.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import A from './atlas.json';
import { FleetAtlas } from './atlas';

export const LIGHT = { head: 1, tail: 2, brake: 4, left: 8, right: 16, reverse: 32, interior: 64, beacon: 128, taxi: 256, noplate: 512 } as const;

/** RGBA32F, 4 texels per instance: [paint rgb, dirt] [paint2 rgb, seed] [lightBits, plateA, plateB, plateStyle] [routeCard, destCard, age, spare] */
export class AuxData {
  readonly tex: THREE.DataTexture; readonly data: Float32Array;
  static readonly W = 256;
  constructor(max: number) {
    const h = Math.ceil((max * 4) / AuxData.W);
    this.data = new Float32Array(AuxData.W * h * 4);
    this.tex = new THREE.DataTexture(this.data, AuxData.W, h, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
  }
  set(id: number, src: Float32Array) { this.data.set(src, id * 16); this.tex.needsUpdate = true; }
}

const G = A.glyphs, [AW, AH] = A.size;

const VERT_PARS = /* glsl */`
attribute vec4 aCol; attribute vec4 aX;
uniform highp sampler2D uAux; uniform float uNightV; uniform float uTimeV;
varying vec4 vCol; varying vec4 vX; varying vec2 vUvV; varying vec3 vLocal;
flat varying vec4 vPaint; flat varying vec3 vPaint2; flat varying vec4 vA2; flat varying vec4 vA3; varying vec3 vGlow;
vec4 auxT(int id, int k){ int j = id*4+k; return texelFetch(uAux, ivec2(j % ${AuxData.W}, j / ${AuxData.W}), 0); }
bool bitv(int b, int m){ return (b & m) != 0; }
`;
const VERT_MAIN = /* glsl */`
{
  #ifdef USE_BATCHING
  int vid = int(getIndirectIndex(gl_DrawID));
  #else
  int vid = 0;
  #endif
  vCol = aCol; vCol.rgb = pow(vCol.rgb, vec3(2.2)); vX = aX; vX.a = floor(aX.a*255.+.5); vUvV = uv; vLocal = position;
  vPaint = auxT(vid,0); vec4 p2 = auxT(vid,1); vPaint2 = p2.rgb; vA2 = auxT(vid,2); vA3 = auxT(vid,3);
  int b = int(vA2.x); int ch = int(vX.a); vGlow = vec3(0.);
  float blink = smoothstep(.0,.06,sin(uTimeV*8.6+p2.a*6.28)); float n = uNightV;
  if (ch==1) vGlow = bitv(b,1) ? vec3(1.,.9,.72)*mix(1.6,7.,n) : vec3(0.);
  else if (ch==2) vGlow = bitv(b,4) ? vec3(1.,.05,.02)*mix(2.2,4.2,n) : bitv(b,2) ? vec3(.9,.035,.015)*mix(.5,1.6,n) : vec3(0.);
  else if (ch==3) vGlow = bitv(b,4) ? vec3(1.,.05,.02)*mix(2.6,5.2,n) : bitv(b,2) ? vec3(.9,.035,.015)*mix(.25,1.3,n) : vec3(0.);
  else if (ch==4) vGlow = bitv(b,8) ? vec3(1.,.42,.04)*3.6*blink : vec3(0.);
  else if (ch==5) vGlow = bitv(b,16) ? vec3(1.,.42,.04)*3.6*blink : vec3(0.);
  else if (ch==6) vGlow = bitv(b,32) ? vec3(1.,.96,.9)*2.4 : vec3(0.);
  else if (ch==7) vGlow = bitv(b,64) ? vCol.rgb*mix(.12,1.5,n) : vec3(0.);
  else if (ch==8) { float k = pow(max(0.,sin(uTimeV*11.+(position.x>0.?0.:3.14))),6.); vGlow = bitv(b,128) ? vec3(.08,.25,1.)*(1.+9.*k) : vec3(0.); }
  else if (ch==9||ch==32) vGlow = bitv(b,256) ? vCol.rgb*mix(.35,1.8,n) : vec3(0.);
  else if (ch==10) vGlow = bitv(b,1) ? vec3(.95,.97,1.)*2.2 : vec3(0.);
  else if (ch==11) vGlow = bitv(b,64) ? vCol.rgb*vec3(1.,.93,.78)*vCol.a*.62*n : vec3(0.);
  if ((ch==9||ch==32) && !bitv(b,256)) { transformed = vec3(0.,.5,0.); }   // roof sign only on taxis
}
`;
const FRAG_PARS = /* glsl */`
uniform sampler2D uAtlas; uniform sampler2D uCards; uniform float uNightV;
varying vec4 vCol; varying vec4 vX; varying vec2 vUvV; varying vec3 vLocal;
flat varying vec4 vPaint; flat varying vec3 vPaint2; flat varying vec4 vA2; flat varying vec4 vA3; varying vec3 vGlow;
vec3 vehEmit;
float vHash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vNoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(vHash(i),vHash(i+vec3(1,0,0)),f.x),mix(vHash(i+vec3(0,1,0)),vHash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(vHash(i+vec3(0,0,1)),vHash(i+vec3(1,0,1)),f.x),mix(vHash(i+vec3(0,1,1)),vHash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float glyphA(int code, vec2 c){ // c in 0..1 cell, y up
  if (code>=31 || c.x<0. || c.x>1. || c.y<0. || c.y>1.) return 0.;
  vec2 px = vec2((float(code)+clamp(c.x,.02,.98))*${G.cellW.toFixed(1)}, ${G.y.toFixed(1)}+(1.-c.y)*${G.cellH.toFixed(1)});
  return textureGrad(uAtlas, px/vec2(${AW}.,${AH}.), dFdx(vUvV)*vec2(.18,.09), dFdy(vUvV)*vec2(.18,.09)).a; }
vec4 plateColor(vec2 u){
  float st = vA2.w; bool sov = st>.5 && st<1.5;
  vec3 bg = sov ? vec3(.012) : vec3(.78,.78,.75), ink = sov ? vec3(.75) : vec3(.012);
  vec3 c = bg; float x0 = sov ? .05 : .115, x1 = .975;
  if(!sov && u.x<.088){ c = vec3(.012,.085,.36); vec2 f=(u-vec2(.02,.52))/vec2(.05,.30); if(f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.) c = f.y>.5?vec3(.03,.2,.72):vec3(.85,.62,.03); }
  float t=(u.x-x0)/(x1-x0)*8.9; int k=-1; float cx=0.;
  if(t>=0.&&t<2.){k=int(t);cx=fract(t);} else if(t>=2.45&&t<6.45){k=2+int(t-2.45);cx=fract(t-2.45);} else if(t>=6.9&&t<8.9){k=6+int(t-6.9);cx=fract(t-6.9);}
  if(k>=0){ int w=int(k<4?vA2.y:vA2.z); int code=(w>>((k%4)*5))&31; float a=glyphA(code,vec2(cx,(u.y-.12)/.76)); c=mix(c,ink,smoothstep(.35,.65,a)); }
  vec2 e=min(u,1.-u)*vec2(4.6,1.); if(min(e.x,e.y)<.035) c=ink; return vec4(c,1.); }
`;

export function makeMaterials(ctx: GameContext, atlas: FleetAtlas, auxO: AuxData, auxG: AuxData) {
  const uni = ctx.gfx.uniforms;
  const hook = (m: THREE.MeshStandardMaterial, aux: AuxData, glass: boolean) => {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uAux: { value: aux.tex }, uAtlas: { value: atlas.tex }, uCards: { value: atlas.cards }, uNightV: uni.uNight, uTimeV: uni.uTime });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n#ifndef USE_UV\nattribute vec2 uvDummy;\n#endif\n' + VERT_PARS).replace('attribute vec2 uvDummy;', '')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
      let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS);
      if (!glass) {
        f = f.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{
  int ch=int(vX.a+.5); vec3 c=vCol.rgb; vehEmit=vGlow; float pm=vX.r;
  if(pm>.75) c*=vPaint.rgb; else if(pm>.25) c*=vPaint2;
  if(ch==30||ch==32||ch==33){ vec4 d=texture2D(uAtlas,vUvV); c=mix(c,d.rgb,d.a); if(ch==32) vehEmit*=1.-d.a; }
  else if(ch==20){ c=int(vA2.x)>=512?vec3(.02):plateColor(vUvV).rgb; }
  else if(ch==21||ch==31){ float slot=ch==21?vA3.x:vA3.y; if(slot<0.) c=vec3(.012); else { vec2 g=vec2(mod(slot,4.),floor(slot/4.)); vec2 q=clamp(vUvV,.01,.99); vec3 t=texture2D(uCards,(g+vec2(q.x,1.-q.y))/vec2(4.,32.)).rgb; c=t; float lit=(int(vA2.x)&64)!=0?1.:0.; vehEmit=t*(max(t.r-t.b,0.)>.25&&t.b<.12?mix(.7,1.6,uNightV):.55*uNightV)*lit; } }
  if(ch>=2&&ch<=6){ vec3 q=vLocal*vec3(62.,78.,62.); float k=1.-smoothstep(.25,.9,max(fwidth(q.y),fwidth(q.x)));
    vec2 g=abs(fract(q.xy)-.5)*2.; float pr=(1.-g.x*g.x)*(1.-.75*g.y*g.y); c*=mix(.60,.34+.62*pr,k); }
  // dust: settles low on the flanks and on upward faces
  float dirt=vPaint.a; if(dirt>.01&&(pm>.2||ch==20||vX.g<.6)){
    float n1=vNoise(vLocal*vec3(3.,5.,2.2)+vPaint.rgb*9.), n2=vNoise(vLocal*17.);
    float low=1.-smoothstep(.12,.85,vLocal.y+n1*.35-.1); float d=dirt*(low*.62+.14+.18*n1*n2);
    c=mix(c,vec3(.27,.225,.165),clamp(d,0.,.85)*(ch==20?.6:1.)); }
  if(vA3.z>.5&&pm>.2){ float r=smoothstep(.62,.7,vNoise(vLocal*vec3(4.,6.,4.)+3.)*.6+vNoise(vLocal*15.)*.4+.12*(1.-smoothstep(.2,.7,vLocal.y))); c=mix(c,vec3(.13,.045,.018),r*.9); }
  diffuseColor.rgb=c;
}`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vX.g; if(vX.r>.2||vX.g<.5) roughnessFactor=mix(roughnessFactor,.85,clamp(vPaint.a*(1.15-.6*smoothstep(.2,1.2,vLocal.y)),0.,.9)); if(vA3.z>.5&&vX.r>.2) roughnessFactor=.8;')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vX.b;')
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vehEmit;')
          .replace('#include <aomap_fragment>', 'float vao=vX.r>.2?mix(1.,vCol.a,.6):vCol.a; reflectedLight.indirectDiffuse*=vao; reflectedLight.indirectSpecular*=vCol.a*(vX.r>.2?.65:vCol.a); reflectedLight.directDiffuse*=mix(1.,vCol.a,vX.r>.2?.15:.35);');
      } else {
        f = f.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb=vCol.rgb; float gBase=mix(.60,.92,step(vCol.r,.004)); gBase=mix(gBase,.10,step(.3,vCol.r)); gBase=mix(gBase,.8,clamp(vPaint.a-.55,0.,1.)*.8); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.17,.13),clamp(vPaint.a-.35,0.,.8));')
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.05,.4,clamp(vPaint.a-.4,0.,1.));')
          .replace('#include <opaque_fragment>', /* glsl */`
  vec3 gSpec=reflectedLight.directSpecular+reflectedLight.indirectSpecular; vec3 gDif=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
  float gs=clamp(max(gSpec.r,max(gSpec.g,gSpec.b))*1.1,0.,1.); diffuseColor.a=1.-(1.-gBase)*(1.-gs); outgoingLight=(gDif*gBase+gSpec)/max(diffuseColor.a,.05);
  #include <opaque_fragment>`);
      }
      f = f.replace('#include <tonemapping_fragment>', 'if(any(isnan(gl_FragColor))||any(isinf(gl_FragColor))) gl_FragColor=vec4(0.,0.,0.,1.);\n#include <tonemapping_fragment>');
      s.fragmentShader = f;
    };
    m.customProgramCacheKey = () => 'vehicles-' + (glass ? 'g' : 'o');
    return ctx.gfx.prepMaterial(m);
  };
  const opaque = hook(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }), auxO, false);
  const glass = hook(new THREE.MeshStandardMaterial({ roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), auxG, true);
  return { opaque, glass };
}
