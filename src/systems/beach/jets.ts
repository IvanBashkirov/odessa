// Fountain jets and club light beams: one transparent mesh, animated entirely in the shader.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';

/** kinds: 0 vertical dancing jet, 1 arc, 2 light beam, 3 splash ring on the water, 4 mist over it.
 *  Water is drawn as ribbons that turn to the eye, so the profile across a jet is known exactly: dense in the core, nothing at the rim. */
export class JetBuilder {
  private p: number[] = []; private a: number[] = []; private b: number[] = []; private w: number[] = []; private g: number[] = []; private ix: number[] = []; count = 0;
  /** nozzle; offset + t along the jet; phase, kind, hue; across -1..1 and half width; direction of flow */
  private push(x: number, y: number, z: number, ox: number, oy: number, oz: number, t: number, phase: number, kind: number, hue: number, u = 0, r = 0, gx = 0, gy = 1, gz = 0) { this.p.push(x, y, z); this.a.push(ox, oy, oz, t); this.b.push(phase, kind, hue); this.w.push(u, r); this.g.push(gx, gy, gz); return this.p.length / 3 - 1; }
  private strip(rows: number, at: (t: number, u: number) => void) { const base = this.p.length / 3; for (let j = 0; j <= rows; j++) { at(j / rows, -1); at(j / rows, 1); } for (let j = 0; j < rows; j++) { const k = base + j * 2; this.ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  private splash(x: number, y: number, z: number, R: number, phase: number, hue: number) {
    const k = this.p.length / 3; for (const [c, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.push(x, y, z, c * R, 0.02, d * R, d, phase, 3, hue, c, R); this.ix.push(k, k + 2, k + 1, k, k + 3, k + 2);
    this.strip(1, (t, u) => this.push(x, y, z, 0, t * R * 0.9, 0, t, phase, 4, hue, u, R * 0.85));
  }
  /** (x,y,z) nozzle; h metres */
  jet(x: number, y: number, z: number, h: number, r = 0.16, phase = 0, hue = 0) {
    this.count++; this.strip(9, (t, u) => this.push(x, y, z, 0, h * t, 0, t, phase, 0, hue, u, r * (0.45 + 1.7 * Math.pow(t, 1.3)))); // rises narrow, opens into a plume
    this.splash(x, y, z, r * 2.2 + h * 0.07, phase, hue);
  }
  arc(x: number, y: number, z: number, dx: number, dz: number, h: number, r = 0.06, phase = 0, hue = 0) {
    this.count++; this.strip(14, (t, u) => { const gy = 4 * h * (1 - 2 * t), l = Math.hypot(dx, gy, dz) || 1; this.push(x, y, z, dx * t, 4 * h * t * (1 - t), dz * t, t, phase, 1, hue, u, r * (0.5 + 1.3 * t), dx / l, gy / l, dz / l); });
    this.splash(x + dx, y, z + dz, r * 3 + 0.08, phase, hue);
  }
  beam(x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, phase = 0, hue = 0) {
    this.count++; const seg = 8, base = this.p.length / 3; const d = new THREE.Vector3(dx, dy, dz).normalize(), u = new THREE.Vector3(0, 1, 0).cross(d).normalize(), v = d.clone().cross(u);
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= seg; i++) { const t = j / 4, q = i / seg * 6.2832, r = 0.12 + t * len * 0.035, c = Math.cos(q) * r, s = Math.sin(q) * r; this.push(x, y, z, d.x * len * t + u.x * c + v.x * s, d.y * len * t + u.y * c + v.y * s, d.z * len * t + u.z * c + v.z * s, t, phase, 2, hue); }
    for (let j = 0; j < 4; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; this.ix.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  }
  geometry(ox: number, oz: number) {
    const g = new THREE.BufferGeometry(); const p = new Float32Array(this.p); for (let i = 0; i < p.length; i += 3) { p[i] -= ox; p[i + 2] -= oz; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(this.a), 4)); g.setAttribute('aJet', new THREE.BufferAttribute(new Float32Array(this.b), 3));
    const n = new Float32Array(p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('aWide', new THREE.BufferAttribute(new Float32Array(this.w), 2)); g.setAttribute('aFlow', new THREE.BufferAttribute(new Float32Array(this.g), 3)); g.setIndex(this.ix); g.computeBoundingSphere(); g.boundingSphere!.radius += 40; return g;
  }
}
const mats = new WeakMap<GameContext, THREE.Material>();
export function jetMaterial(ctx: GameContext): THREE.Material {
  let m0 = mats.get(ctx); if (m0) return m0;
  const m = new THREE.MeshStandardMaterial({ color: 0xf2f6f2, roughness: 0.6, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uKTime: ctx.gfx.uniforms.uTime, uKNight: ctx.gfx.uniforms.uNight });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aOff; attribute vec3 aJet; attribute vec2 aWide; attribute vec3 aFlow; varying vec3 vW; varying float vT; varying vec3 vJ; varying float vH; varying vec3 vVp; uniform float uKTime;`)
      .replace('#include <begin_vertex>', `vec3 off=aOff.xyz; float ph=aJet.x; vH=1.;
if(aJet.y<.5){ float dance=.5+.5*sin(uKTime*.9+ph*6.2832); dance=mix(dance,.5+.5*sin(uKTime*2.3-ph*9.),.35); vH=.35+.65*dance; off.y*=vH; off.x+=sin(uKTime*3.+ph*20.)*.03*aOff.w*aOff.w*off.y; }
else if(aJet.y>1.5){ float sw=sin(uKTime*.55+ph*6.28)*.5, c=cos(sw), s=sin(sw); off.xz=mat2(c,-s,s,c)*off.xz; off.y*=1.+.25*sin(uKTime*.8+ph*4.); }
vec3 transformed=position+off; vT=aOff.w; vJ=aJet; vVp=transformed; vW=vec3(aWide.x,aWide.y,off.y);
if(aJet.y<1.5||aJet.y>3.5){ vec3 see=cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz; vec3 sd=cross(aFlow,see); float sl=length(sd); transformed+=(sl>1e-4?sd/sl:vec3(1.,0.,0.))*aWide.x*aWide.y; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vT; varying vec3 vJ; varying float vH; varying vec3 vVp; varying vec3 vW; uniform float uKTime,uKNight;
float jh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y);} float jn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(jh(i),jh(i+vec2(1,0)),f.x),mix(jh(i+vec2(0,1)),jh(i+vec2(1,1)),f.x),f.y); }
vec3 jhue(float h){ return .5+.5*cos(6.2832*(h+vec3(0.,.33,.67))); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float kN=smoothstep(.15,.7,uKNight); vec3 hu=mix(vec3(.75,.9,1.),jhue(vJ.z+uKTime*.045),.72); float al;
if(vJ.y>1.5){ float beat=.45+.55*exp(-fract(uKTime*2.05+vJ.x)*3.); al=(1.-vT)*(1.-vT)*.085*beat*kN; }
else if(vJ.y>3.5){ float d=length(vec2(vW.x,vT*1.15)); al=(1.-smoothstep(.15,1.,d))*smoothstep(0.,.18,vT)*(.35+.65*jn(vec2(vW.x*2.5+vJ.x*9.,vT*3.-uKTime*.9)))*.17; }
else if(vJ.y>2.5){ float d=length(vec2(vW.x,vT)), an=atan(vT,vW.x); float w=.5+.5*sin(d*17.-uKTime*7.+vJ.x*20.+jn(vec2(an*2.,uKTime*2.))*3.); float br=jn(vec2(an*5.+vJ.x*7.,d*7.-uKTime*3.));
  al=((1.-smoothstep(.05,.45,d))*.32+w*br*.55*(1.-smoothstep(.45,1.,d)))*(1.-smoothstep(.85,1.,d)); }
else { // threads of water that stretch along the flow, then break into drops
  float u=vW.x, up=vJ.y<.5?1.:0., x=u*vW.y, s0=mix(vT*2.4,vW.z,up), brk=mix(vT*.55,vT,up), px=fwidth(s0)+fwidth(x);
  float core=1.-u*u; core*=core;
  float th=jn(vec2(x*60.+vJ.x*31.,s0*1.7-uKTime*4.6)), th2=jn(vec2(x*140.-vJ.x*13.,s0*3.6-uKTime*6.2)); // rising threads
  float fall=jn(vec2(x*150.+vJ.x*5.,s0*21.+uKTime*(7.+9.*brk)))*.62+jn(vec2(x*38.-vJ.x*3.,s0*3.1+uKTime*2.6))*.38; // drops coming back down, on the outside and at the top
  float water=mix(th*.6+th2*.4,fall,clamp(brk*1.1-.1+u*u*.5,0.,1.)); float lo=mix(.18,.42,brk), dens=smoothstep(lo,lo+.30,water);
  dens=mix(dens,mix(.62,.26,brk),smoothstep(.02,.07,px)); // far away: the average, no flicker
  al=core*dens*mix(.62,.30,brk)*(1.-up*smoothstep(.55,1.,vT))*smoothstep(0.,.05,mix(min(vT,1.-vT)*2.,vW.z*.6,up)+.012);
}
diffuseColor.a*=al;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance+= vJ.y>1.5 ? hu*2.6 : mix(hu,vec3(.8,.9,1.),.35)*kN*(vJ.y>2.5?.30:mix(.62,.20,vT)); // light from below, lost on the way up`);
  };
  m.customProgramCacheKey = () => 'beachjets4';
  m0 = ctx.gfx.prepMaterial(m); mats.set(ctx, m0); return m0;
}
