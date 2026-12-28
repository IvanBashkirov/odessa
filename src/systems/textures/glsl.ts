// The shared brush. Pass A: a material body writes albedo + height + roughness. Pass B ("brush"): one and the same
// painterly filter for every surface in the game (Kuwahara simplification, dabs, edge light, cavity shade) + normal map.

export const VERT = `#version 300 es
out vec2 vUv;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1.,0.,1.); }`;

export const COMMON = `
#define PI 3.14159265
uvec3 pcg3(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec2 c,int s){ return vec3(pcg3(uvec3(ivec3(c,s+SEED*131))))/4294967295.; }
int md(int a,int n){ int r=a%n; return r<0?r+n:r; }
ivec2 md2(ivec2 a,ivec2 n){ return ivec2(md(a.x,n.x),md(a.y,n.y)); }
vec3 C(int c){ vec3 s=vec3((c>>16)&255,(c>>8)&255,c&255)/255.; return mix(s/12.92,pow((s+.055)/1.055,vec3(2.4)),step(.04045,s)); }
float sat(float x){ return clamp(x,0.,1.); }
float ss(float a,float b,float x){ return smoothstep(a,b,x); }
float grd(ivec2 c,vec2 d,int s){ float a=h3(c,s).x*6.2831853; return dot(vec2(cos(a),sin(a)),d); }
// periodic gradient noise, about -1..1
float gn(vec2 uv,ivec2 per,int s){
  vec2 p=uv*vec2(per), i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.); ivec2 c=ivec2(i);
  float a=grd(md2(c,per),f,s), b=grd(md2(c+ivec2(1,0),per),f-vec2(1,0),s), d=grd(md2(c+ivec2(0,1),per),f-vec2(0,1),s), e=grd(md2(c+ivec2(1,1),per),f-vec2(1,1),s);
  return 1.55*mix(mix(a,b,u.x),mix(d,e,u.x),u.y); }
float gn(vec2 uv,int per,int s){ return gn(uv,ivec2(per),s); }
float fbm(vec2 uv,ivec2 per,int oct,int s){ float a=.5,r=0.; for(int i=0;i<oct;i++){ r+=a*gn(uv,per,s+i); per*=2; a*=.5; } return r; }
float fbm(vec2 uv,int per,int oct,int s){ return fbm(uv,ivec2(per),oct,s); }
float fb01(vec2 uv,int per,int oct,int s){ return sat(.5+.62*fbm(uv,ivec2(per),oct,s)); }
vec2 warp(vec2 uv,int per,float amt,int s){ return uv+amt*vec2(fbm(uv,ivec2(per),3,s),fbm(uv,ivec2(per),3,s+57)); }
// periodic voronoi: x=F1, y=distance to the nearest cell border, zw=cell hash. Units: cells.
vec4 vor(vec2 uv,ivec2 per,int s,float jit){
  vec2 p=uv*vec2(per), i=floor(p), f=p-i; ivec2 c=ivec2(i); vec2 mr=vec2(0),mg=vec2(0); float m=9.; vec2 id=vec2(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 g=ivec2(x,y); vec3 h=h3(md2(c+g,per),s); vec2 r=vec2(g)+.5+(h.xy-.5)*jit-f; float d=dot(r,r); if(d<m){m=d;mr=r;mg=vec2(g);id=h.zx;} }
  float e=9.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ ivec2 g=ivec2(mg)+ivec2(x,y); vec3 h=h3(md2(c+g,per),s); vec2 r=vec2(g)+.5+(h.xy-.5)*jit-f; vec2 q=r-mr; if(dot(q,q)>1e-5) e=min(e,dot(.5*(mr+r),normalize(q))); }
  return vec4(sqrt(m),e,id); }
vec4 vor(vec2 uv,int per,int s){ return vor(uv,ivec2(per),s,.9); }
// overlapping brush dabs: x = value of the topmost dab 0..1, y = 0..1 profile (0 at its edge), z = second random
vec3 dabs(vec2 uv,ivec2 per,vec2 size,float ang,float angVar,int s){
  vec2 p=uv*vec2(per), i=floor(p), f=p-i; ivec2 c=ivec2(i); float top=-1.; vec3 o=vec3(.5,0.,.5);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)for(int k=0;k<2;k++){ ivec2 g=ivec2(x,y); vec3 h=h3(md2(c+g,per),s+k*17), h2=h3(md2(c+g,per),s+k*17+5);
    vec2 r=f-vec2(g)-h.xy; float a=ang+(h.z-.5)*angVar; r=mat2(cos(a),-sin(a),sin(a),cos(a))*r; r/=size*(.7+.5*h2.y); r.y+=.25*r.x*r.x*(h2.z-.5);
    float d=1.-dot(r*r,r*r); if(d>0.&&h2.x>top){ top=h2.x; o=vec3(h2.z,sat(d*2.),h2.y);} }
  return o; }
// masonry. p = metres from the block centre, d = metres inside the edge (negative in the joint), r = per block random
struct Blk{ vec2 id; vec2 p; vec2 hs; float d; vec3 r; };
float rbox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
Blk blocks(vec2 uv,ivec2 n,float off,float jit,float gap,float rad,int s){
  vec2 cs=vec2(REPEAT)/vec2(n); float yy=uv.y*float(n.y); int row=int(floor(yy)); int rw=md(row,n.y);
  float x=uv.x*float(n.x)+off*float(rw&1)+(jit>0.?h3(ivec2(rw,7),s+90).x*jit:0.); int ix=int(floor(x));
  float a=float(ix)+(h3(ivec2(md(ix,n.x),rw),s+31).x-.5)*jit, b=float(ix+1)+(h3(ivec2(md(ix+1,n.x),rw),s+31).x-.5)*jit;
  if(x<a){ ix--; b=a; a=float(ix)+(h3(ivec2(md(ix,n.x),rw),s+31).x-.5)*jit; } else if(x>=b){ ix++; a=b; b=float(ix+1)+(h3(ivec2(md(ix+1,n.x),rw),s+31).x-.5)*jit; }
  Blk k; k.id=vec2(md(ix,n.x),rw); k.r=h3(ivec2(k.id),s); k.p=vec2(x-.5*(a+b),yy-float(row)-.5)*cs; k.hs=vec2(b-a,1.)*cs*.5-gap*.5; k.d=-rbox(k.p,k.hs,rad); return k; }
// thin wandering cracks, 0..1 (1 = in the crack). w in cells
float cracks(vec2 uv,int per,float w,int s){ vec2 q=warp(uv,per*2,.35/float(per),s); vec4 v=vor(q,per,s+3); float m=ss(.05,.35,gn(uv,per,s+9)+.1); return (1.-ss(w*.3,w,v.y))*m; }
struct M{ vec3 col; float a; float h; float r; float metal; };
`;

export const PASS_A = (seed: number, repeat: number, body: string) => `#version 300 es
precision highp float; precision highp int;
#define SEED ${seed}
#define REPEAT ${repeat.toFixed(4)}
in vec2 vUv; layout(location=0) out vec4 oA; layout(location=1) out vec4 oS;
${COMMON}
${body}
void main(){ M m=M(vec3(.8),1.,0.,.85,0.); mat_(vUv,m); oA=vec4(max(m.col,0.),sat(m.a)); oS=vec4(m.h*100.,sat(m.r),sat(m.metal),1.); }`;

export const PASS_B = `#version 300 es
precision highp float; precision highp int;
#define SEED uSeed
#define REPEAT uRepeat
uniform int uSeed; uniform float uRepeat; uniform float uRadius; uniform float uCav; uniform float uDab; uniform float uNormal; uniform float uKeep;
uniform sampler2D tA; uniform sampler2D tS;
in vec2 vUv; layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; layout(location=2) out vec4 oR;
${COMMON}
vec4 kuwahara(vec2 uv,vec2 px,float rad){
  if(rad<.5) return textureLod(tA,uv,0.);
  vec4 m[8]; vec3 s2[8]; for(int k=0;k<8;k++){ m[k]=vec4(0.); s2[k]=vec3(0.); } float al[8]; for(int k=0;k<8;k++) al[k]=0.;
  int R=int(ceil(rad));
  for(int y=-R;y<=R;y++)for(int x=-R;x<=R;x++){ vec2 o=vec2(x,y)/rad; float d2=dot(o,o); if(d2>1.) continue;
    vec4 c=textureLod(tA,uv+vec2(x,y)*px,0.); c.rgb=sqrt(c.rgb); float g=exp(-2.*d2);
    float an=atan(o.y,o.x)/PI*4.; for(int k=0;k<8;k++){ float dd=abs(mod(an-float(k)+4.,8.)-4.); float w=(d2<1e-4?.125:max(0.,1.-dd))*g; m[k]+=vec4(c.rgb*w,w); s2[k]+=c.rgb*c.rgb*w; al[k]+=c.a*w; } }
  vec4 o=vec4(0.); float ow=0.;
  for(int k=0;k<8;k++){ float w=max(m[k].w,1e-5); vec3 a=m[k].rgb/w; vec3 v=abs(s2[k]/w-a*a); float sg=v.r+v.g+v.b; float q=1./(1.+pow(sg*900.,3.)); q+=1e-4; o+=vec4(a,al[k]/w)*q; ow+=q; }
  o/=ow; o.rgb*=o.rgb; return o; }
float H(vec2 uv){ return textureLod(tS,uv,0.).x*.01; }
void main(){
  vec2 res=vec2(textureSize(tA,0)), px=1./res; float m2=uRepeat/res.x;
  vec4 raw=textureLod(tA,vUv,0.), c=kuwahara(vUv,px,uRadius); c=mix(c,raw,uKeep);
  vec4 s=textureLod(tS,vUv,0.); float h=s.x*.01;
  float hl=H(vUv-vec2(px.x,0)),hr=H(vUv+vec2(px.x,0)),hd=H(vUv-vec2(0,px.y)),hu=H(vUv+vec2(0,px.y));
  float a1=H(vUv+px),a2=H(vUv-px),a3=H(vUv+px*vec2(1,-1)),a4=H(vUv+px*vec2(-1,1));
  float dx=((hr-hl)*2.+(a1-a4)+(a3-a2))/8., dy=((hu-hd)*2.+(a1-a3)+(a4-a2))/8.;
  vec3 n=normalize(vec3(-vec2(dx,dy)/m2*uNormal,1.));
  float near=0.,far=0.; for(int k=0;k<8;k++){ float a=float(k)*PI/4.; vec2 d=vec2(cos(a),sin(a)); near+=H(vUv+d*px*2.5); far+=H(vUv+d*px*8.); } near/=8.; far/=8.;
  float cv=clamp((near-h)/uCav,-1.,1.), cf=clamp((far-h)/(uCav*1.7),-1.,1.);
  float cavity=max(cv,0.)*.55+max(cf,0.)*.45, ridge=max(-cv,0.);
  // cavities sink warm and dark, worn edges catch a little light
  c.rgb*=mix(vec3(1.),vec3(.52,.49,.50),cavity*.75); c.rgb*=1.+ridge*vec3(.16,.15,.12);
  // the hand: two sizes of dabs, value and temperature
  float ds=max(1.,floor(uRepeat*2.6)); vec3 b1=dabs(vUv,ivec2(ds),vec2(.95,.42),.35,1.6,401), b2=dabs(vUv,ivec2(ds*3.),vec2(.9,.36),.1,2.2,433);
  float dv=(b1.x-.5)*.9+(b2.x-.5)*.6; c.rgb*=1.+uDab*dv*.16; c.rgb*=mix(vec3(1.02,1.,.965),vec3(.98,1.,1.035),sat(.5+(b1.z-.5)*uDab*1.2));
  oC=vec4(clamp(c.rgb,0.,1.),c.a); oN=vec4(n*.5+.5,1.); oR=vec4(1.-sat(cavity)*.7,clamp(s.y+(b2.x-.5)*.05*uDab,.03,1.),s.z,1.);
}`;
