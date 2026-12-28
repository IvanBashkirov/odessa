import { COVER } from './classes';
import { RING, T_SIZE } from './cover';

export const NOISE = /* glsl */`
float tHash(vec2 p){ uvec2 q=uvec2(ivec2(p))*uvec2(1597334673u,3812015801u); uint n=(q.x^q.y)*1597334673u; return float(n>>8)*(1.0/16777216.0); }
float tNoise(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.0-2.0*f); return mix(mix(tHash(i),tHash(i+vec2(1,0)),f.x),mix(tHash(i+vec2(0,1)),tHash(i+vec2(1,1)),f.x),f.y); }
float tFbm(vec2 p){ return tNoise(p)*.5+tNoise(p*2.13+7.7)*.3+tNoise(p*4.7+3.1)*.2; }
vec3 tToLin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
// farmland mosaic: long strips, each with its own crop (stubble, ploughed earth, sunflower, maize)
vec3 tField(vec2 p, out float furrow){
  vec2 w=p+vec2(tNoise(p*.0011),tNoise(p*.0011+9.))*260.; float a=.42+.5*floor(tNoise(floor(p/2600.)+.5)*3.)*.5; vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*w;
  vec2 c=floor(q/vec2(820.,330.)); float h=tHash(c+300.),k=tHash(c+517.); vec2 e=abs(fract(q/vec2(820.,330.))-.5); float edge=smoothstep(.485,.497,max(e.x,e.y*1.0));
  vec3 col=h<.42?vec3(.76,.69,.48):h<.62?vec3(.63,.54,.40):h<.8?vec3(.66,.63,.41):vec3(.55,.57,.36); col*=.9+.2*k; furrow=q.y; return mix(col,vec3(.50,.50,.32),edge);
}
`;

const hex = (c: number) => `vec3(${[(c >> 16) & 255, (c >> 8) & 255, c & 255].map((v) => (v / 255).toFixed(4)).join(',')})`;
export const PALETTE = /* glsl */`const vec3 tPal[${COVER.length}]=vec3[](${COVER.map((c) => hex(c.color)).join(',')});`;

/** bilinear height, exactly like Heightfield.heightAt; needs uHeight, uGrid, uHs */
export const HEIGHT = /* glsl */`
float hTex(ivec2 c){ c=clamp(c,ivec2(0),ivec2(uGrid.zw)-1); return float(texelFetch(uHeight,c,0).r)*uHs.x+uHs.y; }
float hFine(vec2 p){ vec2 f=(p-uGrid.xy)/8.0; ivec2 i=ivec2(floor(f)); f-=vec2(i); return mix(mix(hTex(i),hTex(i+ivec2(1,0)),f.x),mix(hTex(i+ivec2(0,1)),hTex(i+ivec2(1,1)),f.x),f.y); }`;

export const TINT = /* glsl */`
vec3 tTint(int k, vec3 c, vec2 p, float m1, float m2){
  if(k==12){ float fu; vec3 f=tToLin(tField(p,fu)); c=mix(c,c*f/max(tToLin(tPal[12]),vec3(.02)),.9)*(.92+.16*smoothstep(-.3,.3,sin(fu*7.0))); }
  bool green=k==4||k==5||k==6||k==8||k==11||k==15||k==17;
  if(green) c*=mix(vec3(1.10,1.02,.90),vec3(.90,.97,.94),m1)*(.86+.28*m2); else c*=mix(vec3(1.05,1.0,.93),vec3(.95,.98,1.03),m1)*(.90+.20*m2);
  return c;
}

// yard ground: 1 = thin grass stands, 0 = trodden earth. Broad worn areas, plus narrow footpaths winding through what is left.
float tWorn(vec2 p){
  float a=tNoise(p*.085+13.0)*.5+tNoise(p*.27+4.0)*.32+tNoise(p*1.3)*.18, q=abs(tNoise(p*.043+71.0)-.5), r=abs(tNoise(p*.031+29.0)-.47);
  float path=min(smoothstep(.012,.045,q),smoothstep(.010,.034,r)); return smoothstep(.36,.56,a)*path;
}
`;

/** Vertex side: CDLOD morph + height lookup. Uses instance attribute aPatch = (minX, minZ, size, range). */
export const VERTEX = /* glsl */`
uniform highp usampler2D uHeight; uniform highp sampler2D uFarH; uniform highp sampler2D uNrm;
uniform vec4 uGrid;   // minX, minZ, cols, rows
uniform vec4 uFar;    // minX, minZ, cell, n
uniform vec2 uHs;     // scale, offset
uniform vec4 uEye;    // focus x, height above ground, z
attribute vec4 aPatch;
varying vec3 vTw;
${HEIGHT}
float hAt(vec2 p){
  vec2 mx=uGrid.xy+(uGrid.zw-1.0)*8.0; vec2 q=min(p-uGrid.xy,mx-p); float m=min(q.x,q.y);
  if(m>=600.0) return hFine(p);
  float fr=texture2D(uFarH,((p-uFar.xy)/uFar.z+.5)/uFar.w).r;
  return m<=0.0?fr:mix(fr,hFine(p),smoothstep(0.0,600.0,m));
}
vec3 tPos(){
  vec2 g=position.xy, p=aPatch.xy+g*aPatch.z; float N=position.z; // N = quads per side
  float d=length(vec3(p.x-uEye.x,uEye.y,p.y-uEye.z));
  float k=clamp((d/aPatch.w-.70)/.25,0.0,1.0); vec2 n=floor(g*N+.5); n-=fract(n*.5)*2.0*k; p=aPatch.xy+n/N*aPatch.z;
  float y=hAt(p); if(y>.3) y=max(.3,y-clamp((d-160.0)*.0005,0.0,1.6));
  return vec3(p.x,y,p.y);
}
`;

export const FRAGMENT_PARS = /* glsl */`
uniform highp sampler2D uNrm; uniform sampler2D uMacro; uniform highp usampler2DArray uCover; uniform highp sampler2DArray uAlb; uniform highp sampler2DArray uDet;
uniform vec4 uGrid; uniform vec2 uSlots[${RING * RING}]; uniform vec4 uLayer[${COVER.length}]; // layer, repeat m, rough, normal strength
uniform float uMaxMip;
varying vec3 vTw;
${NOISE}
${PALETTE}
int tClass(ivec2 c){
  ivec2 t=ivec2(floor(vec2(c)/${T_SIZE}.0)); ivec2 m=((t%${RING})+${RING})%${RING}; int k=m.y*${RING}+m.x; vec2 s=uSlots[k];
  if(int(s.x)!=t.x||int(s.y)!=t.y) return -1; return int(texelFetch(uCover,ivec3(c-t*${T_SIZE},k),0).r);
}
vec4 tArr(highp sampler2DArray s, vec2 uv, float l, float idx, vec2 dx, vec2 dy, bool nrm){
  // two offset copies blended by a slow noise: no visible repetition
  float i=floor(idx),f=smoothstep(.42,.58,idx-i); vec2 oa=sin(vec2(3.0,7.0)*(i+1.0)),ob=sin(vec2(3.0,7.0)*(i+2.0));
  return mix(textureGrad(s,vec3(uv+oa,l),dx,dy),textureGrad(s,vec3(uv+ob,l),dx,dy),f);
}
struct TS { vec3 c; float r; vec2 n; float h; };
TS tLayer(int k, vec3 w, vec3 N, float idx, vec2 dxz, vec2 dyz, float dyx, float dyy){
  vec4 L=uLayer[k]; TS o; float inv=1.0/L.y; vec4 a; vec2 n=vec2(0.0);
  if(k==3){ // cliffs: project from the side so strata run level
    float wx=abs(N.x),wz=abs(N.z); wx=pow(wx,3.0); wz=pow(wz,3.0); float s=max(1e-4,wx+wz); wx/=s; wz/=s; float yy=w.y*inv;
    a=vec4(0.0); vec2 d1=vec2(0.0);
    if(wx>.02){ vec2 gx=vec2(dxz.y,dyx)*inv,gy=vec2(dyz.y,dyy)*inv; a+=wx*textureGrad(uAlb,vec3(w.z*inv,yy,L.x),gx,gy); d1+=wx*(textureGrad(uDet,vec3(w.z*inv,yy,L.x),gx,gy).xy*2.0-1.0); }
    if(wz>.02){ vec2 gx=vec2(dxz.x,dyx)*inv,gy=vec2(dyz.x,dyy)*inv; a+=wz*textureGrad(uAlb,vec3(w.x*inv,yy,L.x),gx,gy); d1+=wz*(textureGrad(uDet,vec3(w.x*inv,yy,L.x),gx,gy).xy*2.0-1.0); }
    n=d1;
  } else {
    vec2 uv=w.xz*inv; a=tArr(uAlb,uv,L.x,idx,dxz*inv,dyz*inv,false);
    if(L.w>0.0){ vec4 d=tArr(uDet,uv,L.x,idx,dxz*inv,dyz*inv,true); n=d.xy*2.0-1.0; }
  }
  vec3 mean=tToLin(textureLod(uAlb,vec3(.5,.5,L.x),uMaxMip).rgb), pal=tToLin(tPal[k]);
  vec3 c=tToLin(a.rgb); if(k==7||k==14) c=mix(mean,c,.62); o.h=dot(c,vec3(.33))/max(.02,dot(mean,vec3(.33))); { float fp=max(length(dxz),length(dyz)); float fa=smoothstep(.008,.09,fp); float nn=tNoise(w.xz*.9)*.45+tNoise(w.xz*.31+3.7)*.55; c=mix(c,mean*(.84+.32*nn),fa*.85);
    // the same texture at ~5x scale carries mid-distance grain
    if(k!=3&&fp>.004){ mat2 r5=mat2(.171,.107,-.107,.171); vec2 u5=r5*w.xz*inv; vec3 b=tToLin(tArr(uAlb,u5,L.x,idx*.31+2.0,r5*dxz*inv,r5*dyz*inv,false).rgb); float q=dot(b,vec3(.33))/max(.02,dot(mean,vec3(.33))); c*=mix(1.0,clamp(q,.5,1.4),(k==7||k==14?.32:.62)*smoothstep(.004,.03,fp)*(1.0-smoothstep(.5,2.5,fp))); } }
  o.c=c*mix(vec3(1.0),pal/max(mean,vec3(.02)),.85); o.r=clamp(a.a*.5+L.z*.5,.2,1.0); o.n=n*L.w; return o;
}
// detail contrast fades with distance (kills the tiling pattern); broad tufts and stains take over
${TINT}`;

export const FRAGMENT_MAP = /* glsl */`
vec3 tN; float tRough=.95; vec2 tDn=vec2(0.0);
{
  vec2 p=vTw.xz; vec2 dX=dFdx(p),dY=dFdy(p); float fp=max(length(dX),length(dY));
  vec2 size=(uGrid.zw-1.0)*8.0, gq=min(p-uGrid.xy,uGrid.xy+size-p); float inG=smoothstep(40.0,600.0,min(gq.x,gq.y));
  vec2 nn=texture2D(uNrm,((p-uGrid.xy)/8.0+.5)/uGrid.zw).xy*inG; tN=vec3(nn.x,sqrt(max(.0,1.0-dot(nn,nn))),nn.y);
  float far=smoothstep(1.1,4.5,fp); float m1=tFbm(p*.0061),m2=tFbm(p*.027+31.0);
  vec3 near=vec3(0.0); float ok=0.0;
  if(far<1.0&&inG>0.0){
    vec2 jit=vec2(tNoise(p*.75),tNoise(p*.75+57.3))-.5; jit=jit*2.6+(vec2(tNoise(p*3.1+5.1),tNoise(p*3.1+91.7))-.5)*1.5; if(fp<.12) jit+=(vec2(tNoise(p*11.+5.1),tNoise(p*11.+91.7))-.5)*1.3*(1.0-fp/.12);
    vec2 g=(p+jit*(1.0-far))*.5; ivec2 i=ivec2(floor(g)); vec2 f=g-vec2(i); 
    int c[4]; float w[4]; c[0]=tClass(i); c[1]=tClass(i+ivec2(1,0)); c[2]=tClass(i+ivec2(0,1)); c[3]=tClass(i+ivec2(1,1));
    w[0]=(1.0-f.x)*(1.0-f.y); w[1]=f.x*(1.0-f.y); w[2]=(1.0-f.x)*f.y; w[3]=f.x*f.y;
    ok=(c[0]<0||c[1]<0||c[2]<0||c[3]<0)?0.0:1.0;
    if(ok>0.0){
      for(int a=0;a<3;a++) for(int b=a+1;b<4;b++) if(c[a]==c[b]){ w[a]+=w[b]; w[b]=0.0; c[b]=-1-b; }
      int A=0; for(int a=1;a<4;a++) if(w[a]>w[A]) A=a; int B=-1; for(int a=0;a<4;a++) if(a!=A&&w[a]>0.004&&(B<0||w[a]>w[B])) B=a;
      float idx=tNoise(p*.11)*6.0+tNoise(p*.45)*1.2; float dyx=dFdx(vTw.y),dyy=dFdy(vTw.y);
      bool yard=c[A]==18; float gr=0.0; if(yard){ gr=tWorn(p); c[A]=gr>.5?5:7; } if(B>=0&&c[B]==18) c[B]=7;
      TS s=tLayer(c[A],vTw,tN,idx,dX,dY,dyx,dyy); s.c=tTint(c[A],s.c,p,m1,m2);
      if(yard&&gr>.02&&gr<.98){ int o=c[A]==5?7:5; TS t=tLayer(o,vTw,tN,idx,dX,dY,dyx,dyy); t.c=tTint(o,t.c,p,m1,m2); float x=o==5?gr:1.0-gr; x=clamp(x+(t.h-s.h)*.35*(1.0-abs(x*2.0-1.0)),0.0,1.0); s.c=mix(s.c,t.c,x); s.r=mix(s.r,t.r,x); s.n=mix(s.n,t.n,x); }
      if(B>=0){
        TS t=tLayer(c[B],vTw,tN,idx,dX,dY,dyx,dyy); t.c=tTint(c[B],t.c,p,m1,m2);
        float x=w[B]/(w[A]+w[B]); x=clamp(x+(t.h-s.h)*.5*(1.0-abs(x*2.0-1.0)),0.0,1.0); x=min(x,.5)+max(0.0,x-.5);
        s.c=mix(s.c,t.c,x); s.r=mix(s.r,t.r,x); s.n=mix(s.n,t.n,x);
      }
      near=s.c; tRough=s.r; tDn=s.n*(1.0-smoothstep(.02,.35,fp));
    }
  }
  float k=mix(1.0,far,ok); vec3 col=near;
  if(k>0.0){
    vec3 mc=texture2D(uMacro,(p-uGrid.xy)/size).rgb; mc=mc*mc;
    if(inG<1.0){ float fu; vec3 f=tToLin(tField(p,fu))*(.86+.28*m2); f=vTw.y<0.0?tToLin(tPal[0]):f; mc=mix(f,mc,inG); }
    mc*=.93+.14*tNoise(p*.09); col=mix(near,mc,k); tRough=mix(tRough,.95,k);
  }
  // wet dark band just above the water
  float wet=(1.0-smoothstep(.12,.42,vTw.y+(m2-.5)*.25))*step(-.6,vTw.y)*inG; col*=1.0-.22*wet; tRough=mix(tRough,.42,wet*.7);
  diffuseColor.rgb=col;
}
`;
