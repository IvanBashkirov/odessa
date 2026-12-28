// Shaders of the buildings layer. Four materials: solid (near, texture array), glass (near panes), iron (cut-out railings),
// facade (mid + far). The pane shader is shared, so a window looks the same at every distance.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { LAYERS } from './kit/buf';

/** metres per repeat, filled from the textures service */
const REPEAT: Record<string, number> = { plaster: 4, plaster_worn: 4, limestone_blocks: 3.2, whitewash: 3.2, stucco_white: 3, stone_rusticated: 3.2, brick_red: 2.08, brick_silicate: 2.08, panel_gravel: 2, concrete: 3, tile_mosaic: 1.92, corrugated_metal: 2, wood_planks: 1.92, metal_painted: 2, roof_tin: 2.4, roof_slate_wavy: 4.5, roof_tile: 2.4, roof_bitumen: 6, rusty_metal: 2, ivy: 2, paving_tiles: 2, lava_slabs: 2.6, asphalt_patched: 8 };

export interface BldUniforms { tBld: { value: THREE.Texture | null }; tBldN: { value: THREE.Texture | null }; uLit: { value: number }; uShopLit: { value: number }; uMask: { value: THREE.Texture | null }; uMaskO: { value: THREE.Vector4 } }

const HASH = /* glsl */ `
float bHash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float bNoise(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*(3.-2.*f); float a=bHash(vec3(i,1.)),b=bHash(vec3(i+vec2(1,0),1.)),c=bHash(vec3(i+vec2(0,1),1.)),d=bHash(vec3(i+vec2(1,1),1.)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
`;
/** Fallen plaster. bField > 0 = the top coat is gone. Smooth warped noise pushed up where plaster really fails: splash zone, corners and
 *  downpipes, under sills, under the cornice. p = metres along the wall / above the plinth; za = bay, bays, window width, sill; zb = ground storey,
 *  storey, storeys, seed (0 = unknown) */
const DECAY = /* glsl */ `
float bRisk(vec2 p,vec4 za,vec4 zb){
  float r=.30*(1.-smoothstep(0.,1.3,p.y)); if(za.x<.1) return r;
  if(za.y>.5){ float len=(za.y+.3)*za.x; r+=.20*(1.-smoothstep(0.,.9,min(p.x,len-p.x))); }
  if(zb.z>.5){ float top=zb.x+(zb.z-1.)*zb.y; r+=.18*(1.-smoothstep(0.,1.1,top-p.y)); }
  float y=p.y<zb.x?p.y:mod(p.y-zb.x,max(zb.y,.5)); float xb=abs(fract(p.x/za.x-.15)-.5)*za.x;
  return r+.20*(1.-smoothstep(za.z*.5-.1,za.z*.5+.45,xb))*smoothstep(za.w-1.1,za.w-.05,y)*(1.-smoothstep(za.w,za.w+.12,y));
}
float bField(vec2 p,vec4 za,vec4 zb,float dec,float px){
  vec2 s=p+zb.w*vec2(13.7,5.3); vec2 w=vec2(bNoise(s*1.6),bNoise(s*1.6+31.7))-.5; vec2 q=s+w*.9;
  float f=.52*bNoise(q*.55)+.30*bNoise(q*1.35+7.)+.18*bNoise(q*3.3+3.);
  if(px<.12) f+=.060*(bNoise(q*8.+w*3.)-.5); if(px<.035) f+=.034*(bNoise(s*25.)-.5); if(px<.012) f+=.016*(bNoise(s*78.)-.5);
  return f+bRisk(p,za,zb)-(.93-.50*dec);
}
`;
// st: 1 casement 2 soviet 3 pvc 4 industrial 5 modern 6 shop 7 balcony glazing 8 door 9 cottage 10 stair 11 curtain wall
const PANE = /* glsl */ `
uniform float uLit; uniform float uShopLit;
vec3 bDir=vec3(0.,0.,1.); /* view ray in pane space: right, up, into the room */ float bAz=0.; /* azimuth of the reflected ray */
struct Pane { vec3 d; float r; vec3 e; float f; };
float bLn(float x,float c,float w,float px){ return (1.-smoothstep(w-px*.5,w+px*.5,abs(x-c)))*min(1.,2.*w/max(px,1e-4)); }
Pane bPane(vec2 m,vec2 sz,vec3 cell,float st,vec2 px,float night){
  Pane p; float h=bHash(cell+vec3(3.1,7.7,1.3)), h2=bHash(cell+vec3(11.,5.,2.)), h3=bHash(cell+vec3(1.,17.,23.)), h4=bHash(cell.yzx+vec3(9.,2.,31.)); float bs=bHash(vec3(cell.z,4.,9.));
  vec2 q=m/sz; float e=.055; float fr=0.; vec3 fc=vec3(.86,.84,.79);
  vec3 brown=mix(vec3(.24,.13,.07),vec3(.36,.22,.12),h2);
  if(st<1.5){ e=.06; fc=bs<.62?fc:mix(brown,vec3(.42,.40,.34),step(.8,bs)); if(h4>.86) fc=vec3(.88); float ty=sz.y*.70; fr=max(bLn(m.x,sz.x*.5,.045,px.x),bLn(m.y,ty,.045,px.y)); fr=max(fr,step(m.y,ty)*bLn(m.y,ty*.5,.018,px.y)); }
  else if(st<2.5){ e=.05; bool pvc=h4>.42; fc=pvc?vec3(.89,.89,.87):(h4>.16?vec3(.80,.77,.70):brown); float mx=(h>.5?.36:.64)*sz.x; fr=bLn(m.x,mx,pvc?.05:.04,px.x); if(!pvc){ float side=h>.5?step(m.x,mx):step(mx,m.x); fr=max(fr,side*bLn(m.y,sz.y*.70,.035,px.y)); } if(sz.x>1.9) fr=max(fr,bLn(m.x,(h>.5?.70:.30)*sz.x,.045,px.x)); }
  else if(st<3.5){ e=.06; fc=bs<.75?vec3(.9,.9,.88):vec3(.30,.19,.12); fr=bLn(m.x,sz.x*(sz.x>1.1?.5:.0),.05,px.x); }
  else if(st<4.5){ e=.05; fc=mix(vec3(.30,.33,.31),vec3(.45,.40,.34),bs); vec2 g=abs(fract(m/vec2(.62,.55))-.5); fr=max(1.-smoothstep(.0,.05+px.x*1.5,.5-g.x),1.-smoothstep(.0,.05+px.y*1.5,.5-g.y))*min(1.,.05/max(px.x,.02)); }
  else if(st<5.5){ e=.055; fc=bs<.5?vec3(.88):vec3(.13,.135,.14); fr=bLn(m.x,sz.x*(h>.5?.36:.64),.045,px.x); }
  else if(st<6.5){ e=.06; fc=bs<.5?vec3(.16,.15,.15):vec3(.78); fr=max(bLn(m.x,sz.x*.5,.03,px.x)*step(1.9,sz.x),bLn(m.y,min(sz.y*.84,2.3),.03,px.y)); }
  else if(st<7.5){ e=.045; fc=h4<.5?vec3(.86,.86,.84):h4<.75?vec3(.72,.68,.60):h4<.88?brown:vec3(.40,.52,.60); float n=max(2.,floor(sz.x/.72+.5)); float g=abs(fract(q.x*n)-.5); fr=(1.-smoothstep(0.,.045*n/sz.x+px.x,.5-g))*min(1.,.05/max(px.x,.02)); fr=max(fr,bLn(m.y,sz.y*.72,.03,px.y)*step(.35,h)); }
  else if(st<8.5){ e=.08; fc=bs<.6?vec3(.28,.17,.10):vec3(.20,.24,.24); fr=max(bLn(m.x,sz.x*.5,.05,px.x),1.-step(1.1,m.y)); }
  else if(st<9.5){ e=.07; fc=h4<.55?vec3(.86,.85,.80):h4<.75?vec3(.25,.42,.55):brown; fr=max(bLn(m.x,sz.x*.5,.04,px.x),bLn(m.y,sz.y*.66,.03,px.y)); }
  else if(st<10.5){ e=.05; fc=vec3(.62,.62,.58); fr=max(bLn(m.x,sz.x*.5,.035,px.x),bLn(m.y,sz.y*.5,.035,px.y)); }
  else { e=.03; fc=vec3(.18,.20,.21); fr=max(bLn(m.x,sz.x*.5,.025,px.x),bLn(m.y,sz.y*.72,.025,px.y)); }
  vec2 d=min(m,sz-m); fr=max(fr,max(1.-smoothstep(e-px.x*.5,e+px.x*.5,d.x),1.-smoothstep(e-px.y*.5,e+px.y*.5,d.y)));
  // inside: darkness, tulle, side curtains, blinds, a pot on the sill
  vec3 in_=mix(vec3(.018,.022,.026),vec3(.060,.055,.048),h); float cur=0.; vec3 cc=vec3(.55,.54,.50);
  bool home=st<3.5||(st>4.5&&st<5.5)||(st>8.5&&st<9.5)||(st>6.5&&st<7.5);
  if(home){
    float fold=.5+.5*sin(m.x*34.+h*20.+sin(m.y*2.)*.6);
    if(h2<.46){ cur=.62+.20*fold; cc=mix(vec3(.50,.50,.47),vec3(.56,.52,.42),h3); float gap=smoothstep(.0,.06,abs(q.x-.5)-(h3*.22-.04)); cur*=gap; }
    else if(h2<.70){ float w=.16+.12*h3; cur=max(1.-smoothstep(w-.01,w+.03,q.x),smoothstep(1.-w-.03,1.-w+.01,q.x))*(.80+.2*fold); cc=h3<.2?vec3(.42,.13,.10):h3<.4?vec3(.16,.26,.18):h3<.6?vec3(.48,.36,.16):h3<.8?vec3(.52,.46,.36):vec3(.20,.24,.36); }
    else if(h2<.80){ float b=fract(m.y/.09); cur=.75*step(.18,b)*step(1.-h3*.95,q.y); cc=vec3(.52,.50,.44); }
    float pot=step(m.y,.30)*step(.72,h4); if(pot>0.){ vec2 pp=m-vec2(sz.x*(.25+.5*h),.0); float lf=smoothstep(.17,.13,length((pp-vec2(0.,.20))*vec2(1.,1.1))+.05*sin(pp.x*60.)); in_=mix(in_,vec3(.05,.11,.03),lf); in_=mix(in_,vec3(.30,.11,.05),step(abs(pp.x),.07)*step(pp.y,.13)); cur*=1.-lf; }
  } else if(st>5.5&&st<6.5){ // shop: a dim room behind the glass, goods on two shelves, a poster, a half blind
    vec3 dv=vec3(bDir.xy,max(bDir.z,.12)); float D=2.6; vec2 bp=m+dv.xy/dv.z*D; float soft=max(.03,px.x*1.5);
    float wall_=smoothstep(-.35,.1,bp.y)*(1.-smoothstep(sz.y+.1,sz.y+.7,bp.y)); in_=mix(vec3(.030,.026,.022),vec3(.070,.062,.052),wall_);
    float sx=bp.x+cell.x*3.3+cell.z; float sh=abs(fract(bp.y/.52+.1)-.5)*.52; float shelf=step(h,.72)*wall_*smoothstep(.15,.3,bNoise(vec2(sx*.35,cell.z))); // shelves on the back wall, goods as soft uneven tops
    float lv=floor(bp.y/.52+.6); float yy=(bp.y/.52+.6-lv)*.52; float ix=sx/.21, id=floor(ix), fx=ix-id; float gh=bHash(vec3(id,lv,cell.z)), se=.08+soft*2.; float gt=.12+.24*gh; float good=(1.-smoothstep(gt-soft,gt+soft,yy))*smoothstep(.02,.05,yy)*smoothstep(0.,se,fx)*(1.-smoothstep(1.-se,1.,fx))*step(.22,bHash(vec3(lv,id,7.))); good=mix(good,.45*(1.-smoothstep(.1,.4,yy)),smoothstep(.03,.09,px.x));
    vec3 gc=mix(mix(vec3(.105,.075,.055),vec3(.070,.085,.090),smoothstep(.3,.7,bHash(vec3(id,3.,lv)))),vec3(.115,.105,.085),step(.7,gh));
    in_=mix(in_,gc,good*shelf*.6); in_*=1.-.45*shelf*(1.-smoothstep(.012,.012+soft,abs(yy-.01)));
    vec2 cp=m+dv.xy/dv.z*1.35; float cx0=sz.x*(h4-.25), cw=1.1+h3; float ctr=(1.-smoothstep(.80,.80+soft*2.,cp.y))*smoothstep(cx0,cx0+soft*2.,cp.x)*(1.-smoothstep(cx0+cw-soft*2.,cx0+cw,cp.x)); in_=mix(in_,vec3(.040,.030,.022),ctr*.85); // counter
    vec2 dp=m+dv.xy/dv.z*.35; float dn=bNoise(vec2(dp.x*2.6+cell.x*5.,cell.z)); float dt=(.12+.42*dn)*step(.35,h2); float disp=(1.-smoothstep(dt-soft,dt+soft*2.,dp.y))*smoothstep(.0,.05,dp.y); in_=mix(in_,mix(vec3(.11,.085,.06),vec3(.075,.085,.08),smoothstep(.4,.6,bNoise(vec2(dp.x*1.7,cell.z+3.)))),disp*.8); // window display
    float lampb=(1.-smoothstep(.0,.12+soft,abs(bp.y-sz.y*.93)))*step(.35,h3)*smoothstep(.25,.5,abs(fract(bp.x*.55+h)-.5)); in_+=vec3(.10,.075,.045)*lampb;
    if(h2>.80&&m.x<sz.x*.5-.12&&m.x>.14&&m.y<1.35&&m.y>.45){ cur=.85; vec2 pq=vec2(m.x/(sz.x*.5),(m.y-.45)/.9); cc=mix(vec3(.42,.36,.28),h3<.4?vec3(.34,.10,.07):h3<.7?vec3(.08,.18,.24):vec3(.40,.28,.08),step(.35,pq.y)*step(pq.y,.92)); }
    else if(h4>.86){ cur=.6; cc=vec3(.42,.42,.40); } }
  vec3 room=mix(in_,cc,cur);
  // light
  float night2=smoothstep(.15+.55*h3,.35+.55*h3,night); float on=step(h4*.999+.0005,uLit); vec3 lc=h<.56?vec3(1.,.56,.24):h<.80?vec3(1.,.70,.40):h<.88?vec3(.92,.90,.78):h<.94?vec3(.42,.58,1.):h<.97?vec3(.62,.95,.60):vec3(1.,.50,.56); float amp=.20+.42*h2*h2+.12*h3;
  if(st>9.5&&st<10.5){ on=step(h4,.86); lc=vec3(.80,.92,.72); amp=.42; } if(st>5.5&&st<6.5){ on=step(bHash(vec3(cell.z,0.,3.)),uShopLit); lc=vec3(1.,.84,.62); amp=.85; night2=max(night,.035); } if(st>7.5&&st<8.5){ on=step(h4,.5); lc=vec3(1.,.72,.42); amp=.35; } if(st>3.5&&st<4.5){ on=step(h4,.10); lc=vec3(.86,.94,.82); amp=.4; }
  vec3 glow=mix(vec3(.55),cc*1.7+.12,cur*.85); glow*=.62+.5*smoothstep(.0,1.,q.y); if(st>5.5&&st<6.5) glow=room*3.2+vec3(.26,.22,.17);
  if(st>5.5&&st<6.5||st>10.5){ // the street in the glass: pale sky above, dark house fronts below, clearer at a slant
    float up=bDir.y*.8+(q.y-.45)*.48; float roofs=.10+.16*bNoise(vec2(bAz*5.,3.))+.05*bNoise(vec2(bAz*17.,9.)); float sky=smoothstep(roofs-.05,roofs+.05,up); vec3 rf=mix(mix(vec3(.050,.046,.042),vec3(.12,.105,.088),smoothstep(-.35,roofs,up)),mix(vec3(.40,.44,.46),vec3(.24,.33,.43),smoothstep(roofs,.7,up)),sky);
    float fr0=.40+.45*pow(1.-clamp(bDir.z,0.,1.),3.); room=mix(room,rf,fr0*(1.-night*.85)); }
  p.e=lc*glow*amp*on*night2*(1.-fr)*1.25; p.d=mix(room,fc,fr); p.r=mix(st>5.5&&st<6.5?.16:.10,.62,fr); p.f=fr; return p;
}
`;
const REPS = (rep: Record<string, number>) => `const int ROOF_TIN=${LAYERS.indexOf('roof_tin')}; const float BREP[${LAYERS.length}]=float[](${LAYERS.map((l) => (rep[l] ?? 2).toFixed(4)).join(',')});`;
const TANGENT = /* glsl */ `
vec3 bBump(vec3 N,vec3 vp,vec2 uv,vec2 nm){ vec3 q0=dFdx(vp),q1=dFdy(vp); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 c1=cross(q1,N),c0=cross(N,q0); vec3 T=c1*s0.x+c0*s1.x,B=c1*s0.y+c0*s1.y; float d=max(dot(T,T),dot(B,B)); float k=d==0.?0.:inversesqrt(d); return normalize(N+(T*nm.x+B*nm.y)*k*sign(1.)); }
`;

export interface BldMaterials { solid: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial; iron: THREE.MeshStandardMaterial; mid: THREE.MeshStandardMaterial; far: THREE.MeshStandardMaterial; uniforms: BldUniforms }

export function createMaterials(ctx: GameContext): BldMaterials {
  const uni: BldUniforms = { tBld: { value: blankArray([210, 210, 210, 255]) }, tBldN: { value: blankArray([128, 128, 215, 255]) }, uLit: { value: 0.5 }, uShopLit: { value: 0.8 }, uMask: { value: null }, uMaskO: { value: new THREE.Vector4() } };
  const night = ctx.gfx.uniforms.uNight; const tex = ctx.use<any>('textures'); const rep = { ...REPEAT }; for (const l of LAYERS) { const t = tex?.get?.(l); if (t) rep[l] = t.repeatMeters; }
  const V_COMMON = `varying vec3 vBw;`;
  const setWorld = `vBw=(modelMatrix*vec4(transformed,1.)).xyz;`;

  // ── near solid
  const solid = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  solid.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni, { uNight: night });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aCol; attribute vec4 aAux; attribute vec4 aZonA; attribute vec4 aZonB; varying vec2 vBuv; varying vec4 vBc; flat varying vec4 vBa; flat varying vec4 vZa; flat varying vec4 vZb; ${V_COMMON}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBuv=uv; vBc=aCol; vBa=aAux; vZa=aZonA*vec4(.04,1.,.02,.02); vZb=aZonB*vec4(.04,.04,1.,1.); ${setWorld}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vBuv; varying vec4 vBc; flat varying vec4 vBa; flat varying vec4 vZa; flat varying vec4 vZb; ${V_COMMON} uniform highp sampler2DArray tBld; uniform highp sampler2DArray tBldN; ${HASH} ${DECAY} ${REPS(rep)} ${TANGENT} vec4 bN;`)
      .replace('#include <map_fragment>', /* glsl */ `
        int bl=int(vBa.x+.5); vec3 tuv=vec3(vBuv/BREP[bl],float(bl)); vec4 bt=texture(tBld,tuv); bN=texture(tBldN,tuv); if(bl==ROOF_TIN){ bt.a=mix(bt.a,1.,.78); } vec3 ba=bt.rgb*bt.rgb; vec3 tint=vBc.rgb*vBc.rgb*(vBc.rgb*.305+.695); tint=pow(vBc.rgb,vec3(2.2));
        vec2 dux=dFdx(vBuv), duy=dFdy(vBuv); float bpx=max(length(dux),length(duy)); float bLost=0.; vec3 bcD=vec3(0.); float wn=vBa.y/255.; float macro=bNoise(vBw.xz*.13+vBw.y*.21)*.6+bNoise(vBw.xz*.53+vec2(vBw.y*.4,3.))*.4; vec2 suv=vec2(vBuv.x*2.2,vBuv.y*.16); float streak=smoothstep(.52,.95,bNoise(suv)*.65+bNoise(suv*3.1+7.)*.35);
        vec3 bc=ba*mix(vec3(1.),tint,bt.a);
        if(vBa.w>2.){ float dec=vBa.w/255., aa=max(bpx*1.1,.004); vec2 sd=vBuv+vZb.w*vec2(13.7,5.3); float F=bField(vBuv,vZa,vZb,dec,bpx);
          if(dec>.25&&F<.02){ float cp=.6*bNoise(sd*.9+77.)+.4*bNoise(sd*2.7+9.)+.03*(bNoise(sd*19.)-.5); cp=smoothstep(.70-aa,.70+aa,cp+.08*(dec-.5)); bc=mix(bc,vec3(.40,.385,.35)*(.86+.28*bNoise(sd*6.))*ba/max(.2,dot(ba,vec3(.333))),cp*.72); } // a later cement patch
          float coat=smoothstep(-aa,aa,F), stone=smoothstep(-aa,aa,F-.030-.02*bNoise(sd*11.)); float crumb=smoothstep(-.045,-.004,F)*(1.-coat); bc=mix(bc,mix(bc,vec3(.62,.59,.52),.45),crumb*.6);
          if(coat>0.){ vec3 scr=vec3(.52,.485,.41)*(.88+.24*bNoise(sd*14.)); bc=mix(bc,scr,coat); }
          if(stone>0.){ float br=0.; if(dec>.58){ vec2 g=vBuv/vec2(.4,.2); g.x+=.5*mod(floor(g.y),2.); vec2 gc=(floor(g)+.5)*vec2(.4,.2)+vZb.w*vec2(13.7,5.3); br=step(.665,.86*bNoise(gc*vec2(.45,.6)+51.)+.14*bHash(vec3(floor(g),vZb.w))); } /* later infill: whole blocks swapped for brick */ vec4 st0=textureGrad(tBld,vec3(vBuv/BREP[2],2.),dux/BREP[2],duy/BREP[2]); vec3 sc=st0.rgb*st0.rgb*vec3(.95,.91,.84); vec4 sn=textureGrad(tBldN,vec3(vBuv/BREP[2],2.),dux/BREP[2],duy/BREP[2]);
            if(br>0.){ vec4 b1=textureGrad(tBld,vec3(vBuv/BREP[6],6.),dux/BREP[6],duy/BREP[6]); sc=mix(sc,mix(vec3(dot(b1.rgb*b1.rgb,vec3(.4))),b1.rgb*b1.rgb,.72)*vec3(1.12,1.04,.96),br); sn=mix(sn,textureGrad(tBldN,vec3(vBuv/BREP[6],6.),dux/BREP[6],duy/BREP[6]),br); }
            sc*=.82+.30*bNoise(sd*1.1+20.); bc=mix(bc,sc,stone); bN=mix(bN,sn,stone); bLost=stone; }
          if(bpx<.03&&F>-.01&&F<.20){ // the coat stands 1.5 cm proud: its upper edge throws a thin shadow, the lower edge catches light
            float Fu=bField(vBuv+vec2(-.008,.024),vZa,vZb,dec,bpx), Fd=bField(vBuv+vec2(.004,-.014),vZa,vZb,dec,bpx); float fd=1.-smoothstep(.010,.03,bpx); bc*=1.-.52*coat*(1.-smoothstep(-.006,.012,Fu))*fd; bc=mix(bc,vec3(.70,.67,.60),.45*coat*(1.-smoothstep(-.004,.008,Fd))*smoothstep(0.,.02,Fu)*fd); }
        }
        bc*=1.+(macro-.5)*(.10+.20*wn); bc=mix(bc,bc*vec3(.62,.58,.52),streak*wn*.75); { float gr=(1.-smoothstep(.0,1.5,vBuv.y+bNoise(vec2(vBuv.x*1.7,4.))*.9))*step(-1.,vBuv.y)*wn; float pt=smoothstep(.66,.80,bNoise(vBw.xz*.35+vBw.y*vec2(.31,.27)+19.)); bc*=mix(vec3(1.),vec3(.78,.75,.70),gr*(vBuv.y<0.?.25:.65)); bc=mix(bc,bc*vec3(.90,.89,.88),pt*wn); }
        diffuseColor.rgb=bc*mix(.42,1.,vBc.a)*mix(1.,bN.a,.5);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(bN.b-vBa.z/255.*.55,.08,1.);`)
      .replace('#include <normal_fragment_maps>', `normal=bBump(normal,-vViewPosition,vBuv,(bN.rg*2.-1.)*vec2(1.));`);
  };
  // ── near glass
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0 });
  glass.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni, { uNight: night });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aCol; attribute vec4 aAux; attribute vec2 aExt; varying vec2 vBuv; varying float vAo; flat varying vec4 vBa; flat varying vec2 vSz; varying vec3 vPv; flat varying vec3 vPn;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBuv=uv; vAo=aCol.a; vBa=aAux; vSz=aExt; vPv=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition; vPn=normal;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vBuv; varying float vAo; flat varying vec4 vBa; flat varying vec2 vSz; varying vec3 vPv; flat varying vec3 vPn; uniform float uNight; ${HASH} ${PANE} Pane bP;`)
      .replace('#include <map_fragment>', `{ vec3 n=normalize(vPn), V=normalize(vPv); vec3 r=cross(vec3(0.,1.,0.),n); bDir=vec3(dot(V,r),V.y,-dot(V,n)); vec3 R=reflect(V,n); bAz=atan(R.x,R.z); } bP=bPane(vBuv,vSz,vBa.xyz,vBa.w,fwidth(vBuv),uNight); float rv=smoothstep(0.,.22,vSz.y-vBuv.y)*.45+.55; diffuseColor.rgb=bP.d*rv;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=bP.r;`)
      .replace('#include <normal_fragment_maps>', `{ float w=bHash(vBa.xyz)-.5, w2=bHash(vBa.zyx)-.5; normal=normalize(normal+(1.-bP.f)*.035*vec3(w,w2,0.)); }`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=bP.e;`);
  };
  // ── iron: alpha-tested patterns drawn in the shader (aux.x = pattern)
  const iron = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide, alphaTest: 0.5 });
  iron.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aCol; attribute vec4 aAux; varying vec2 vBuv; varying vec4 vBc; flat varying vec4 vBa;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvBuv=uv; vBc=aCol; vBa=aAux;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vBuv; varying vec4 vBc; flat varying vec4 vBa; ${HASH} ${IRON}`)
      .replace('#include <map_fragment>', `diffuseColor.rgb=pow(vBc.rgb,vec3(2.2))*(.75+.25*vBc.a); if(vBa.x>5.5&&vBa.x<6.5) diffuseColor.rgb*=.80+.16*sin(vBuv.x*31.+sin(vBuv.y*3.+vBuv.x*5.)*1.2)+.08*sin(vBuv.x*77.); if(vBa.x>6.5) diffuseColor.rgb*=.55+.8*bHash(vec3(floor(vBuv/.11),3.));`).replace('#include <alphatest_fragment>', `{ float a=bIron(vBuv,vBa.x); if(a<.5) discard; }`);
  };
  const ironDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); void ironDepth;

  const fac = (far: boolean) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
    m.defines = { ...(m.defines ?? {}), ...(far ? { BFAR: 1 } : {}) };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni, { uNight: night });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aCol; attribute vec4 aFac; attribute vec4 aDim; varying vec2 vBuv; varying vec4 vBc; flat varying vec4 vF; flat varying vec4 vD; ${V_COMMON}
        #ifdef BFAR\nattribute vec2 aChunk; uniform highp sampler2D uMask; uniform vec4 uMaskO;\n#endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef BFAR\n vBuv=uv/64.; if(texture2D(uMask,(aChunk+.5+uMaskO.xy)*uMaskO.zw).r>.5) transformed=vec3(0.,-1e5,0.);\n#else\n vBuv=uv;\n#endif
          vBc=aCol; vF=aFac; vD=aDim; ${setWorld}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vBuv; varying vec4 vBc; flat varying vec4 vF; flat varying vec4 vD; ${V_COMMON} uniform highp sampler2DArray tBld; uniform float uNight; ${HASH} ${DECAY} ${PANE} ${REPS(rep)} float bRough; vec3 bEm;`)
        .replace('#include <map_fragment>', /* glsl */ `
          vec2 dim=vD.xy*.05; int bl=int(vD.w+.5); float dec=float(bl/32)/7.; bl=bl%32; vec2 met=vF.x>.5?vBuv*dim:vBuv; vec4 bt=texture(tBld,vec3(met/BREP[bl],float(bl))); if(bl==ROOF_TIN){ bt.a=mix(bt.a,1.,.78); } vec3 ba=bt.rgb*bt.rgb; vec3 tint=pow(vBc.rgb,vec3(2.2)); float macro=bNoise(vBw.xz*.13+vBw.y*.21);
          vec3 bc=ba*mix(vec3(1.),tint,bt.a)*(1.+(macro-.5)*.16);
          { vec2 dx=dFdx(met), dy=dFdy(met); float bpx=max(length(dx),length(dy)); if(dec>.01){ bool g=vF.x>.5; vec4 za=g?vec4(dim.x,0.,vF.y/255.*dim.x,vF.w/255.*dim.y):vec4(0.), zb=vec4(dim.y,dim.y,0.,vD.z); float aa=max(bpx*1.1,.01); float F=bField(met+vec2(g?.15*dim.x:0.,0.),za,zb,dec,bpx); float stone=smoothstep(-aa,aa,F-.02); if(stone>0.){ vec4 s0=textureGrad(tBld,vec3(met/BREP[2],2.),dx/BREP[2],dy/BREP[2]); bc=mix(bc,s0.rgb*s0.rgb*vec3(.86,.82,.76),stone); } } }
          bc*=mix(.42,1.,vBc.a); bRough=.9; bEm=vec3(0.);
          if(vF.x>.5){
            vec2 cl=floor(vBuv), f=vBuv-cl, fw=fwidth(vBuv); vec3 wf=vF.yzw/255.; vec2 lo=vec2(.5-wf.x*.5,wf.z), hi=vec2(.5+wf.x*.5,wf.z+wf.y);
            float far_=smoothstep(.20,.52,max(fw.x,fw.y)); vec2 cv=clamp((f-lo)/max(fw,1e-4)+.5,0.,1.)*clamp((hi-f)/max(fw,1e-4)+.5,0.,1.); float win=cv.x*cv.y; if(cl.y<0.) win=0.;
            vec2 mm=(f-lo)*dim, sz=(hi-lo)*dim, px=fw*dim; float st=vF.x;
            if(st<1.5||st>6.5&&st<7.5){ vec2 g=max(lo-f,f-hi)*dim; float dd=max(g.x,g.y); if(st<1.5) bc=mix(bc,vec3(.80,.77,.70)*ba/max(.3,dot(ba,vec3(.33))),(1.-smoothstep(.15,.17+px.x,dd))*(1.-far_)*.8*step(0.,cl.y)); else { float h=bHash(vec3(cl,vD.z)+4.); vec3 own=h<.45?vec3(.62,.60,.55):h<.6?vec3(.36,.50,.60):h<.72?vec3(.52,.36,.20):h<.86?vec3(.70,.66,.56):vec3(.42,.50,.42); bc=mix(bc,own*bt.rgb,step(f.y,lo.y)*.75*(1.-far_*.5)); bc*=mix(1.,.45,(1.-smoothstep(.0,.05+px.y,min(f.y,1.-f.y)*dim.y))*(1.-far_)); } }
            bc*=1.-.30*(1.-smoothstep(0.,.30,(lo.y-f.y)*dim.y))*step(f.y,lo.y)*step(abs(f.x-.5),wf.x*.5)*(1.-far_)*step(st,5.5);
            Pane p=bPane(clamp(mm,vec2(0.),sz),sz,vec3(mod(cl,64.),vD.z),st,max(px,vec2(.004)),uNight); float ov=1.-.55*(1.-smoothstep(0.,.22,sz.y-mm.y));
            vec3 pd=mix(p.d*ov,vec3(.085,.09,.095),far_); vec3 pe=p.e;
            if(far_>0.){ float fh=bHash(vec3(vD.z,3.,7.)); vec3 lc=mix(vec3(1.,.60,.30),vec3(1.,.76,.50),fh); pe=mix(pe,lc*uLit*.20*(.65+.7*fh)*smoothstep(.3,.8,uNight)*step(0.,cl.y),far_); } // windows too small to see: one soft glow per facade
            float k=mix(win,clamp(wf.x*wf.y*1.05,0.,.9)*step(0.,cl.y),far_); bc=mix(bc,pd,k); bRough=mix(bRough,mix(p.r,.35,far_),k); bEm=pe*k;
          }
          diffuseColor.rgb=bc;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=bRough;`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=bEm;`);
    };
    m.customProgramCacheKey = () => 'bld-fac' + (far ? 'F' : 'M'); return m;
  };
  solid.customProgramCacheKey = () => 'bld-solid'; glass.customProgramCacheKey = () => 'bld-glass'; iron.customProgramCacheKey = () => 'bld-iron';
  solid.shadowSide = glass.shadowSide = THREE.DoubleSide; // reveals sit behind the wall plane: both faces must cast
  const mats = { solid, glass, iron, mid: fac(false), far: fac(true) };
  for (const m of Object.values(mats)) ctx.gfx.prepMaterial(m);
  return { ...mats, uniforms: uni };
}

// uv in metres: x along the railing, y above the slab; pattern: 0 plain bars, 1 scrolls, 2 diamonds + rosettes, 3 belly bars with rings, 4 mesh, 5 satellite dish? (unused), 6 laundry line
const IRON = /* glsl */ `
float bBar(float x,float p,float w){ float a=abs(fract(x/p+.5)-.5)*p; float px=fwidth(x); return step(a,max(w,px*.55)); }
float bRing(vec2 p,float r,float w){ return step(abs(length(p)-r),max(w,fwidth(p.x)*.6)); }
float bIron(vec2 u,float k){
  float H=1.0; float rail=max(step(H-.045,u.y),max(step(abs(u.y-.08),.014),step(abs(u.y-(H-.16)),.010)));
  if(k<.5) return max(rail,bBar(u.x,.11,.009));
  if(k<1.5){ vec2 c=vec2((fract(u.x/.46)-.5)*.46,u.y-.46); float s=max(bRing(vec2(abs(c.x)-.105,c.y-.13),.085,.010),bRing(vec2(abs(c.x)-.105,c.y+.13),.085,.010)); s=max(s,step(abs(abs(c.x)-.23),.010)); s=max(s,step(abs(c.x),.008)); s=max(s,bRing(c,.05,.010)); s=max(s,step(length(vec2(abs(c.x)-.105,abs(c.y)-.13)),.022)); float top=bRing(vec2((fract(u.x/.115)-.5)*.115,u.y-(H-.10)),.042,.008); return max(rail,max(s*step(.08,u.y)*step(u.y,H-.16),top)); }
  if(k<2.5){ vec2 c=vec2((fract(u.x/.30)-.5)*.30,(u.y-.46)*.42); float d=abs(abs(c.x)+abs(c.y)-.145); float s=step(d,.011); s=max(s,step(length(vec2(c.x,u.y-.46)),.035)); s=max(s,bBar(u.x+.15,.30,.009)); return max(rail,s*step(u.y,H-.16)); }
  if(k<3.5){ float s=bBar(u.x,.105,.009); vec2 c=vec2((fract(u.x/.21)-.5)*.21,u.y-.62); s=max(s,bRing(c,.075,.009)); s=max(s,bRing(vec2(c.x,u.y-.20),.075,.009)); return max(rail,s); }
  if(k<4.5) return max(rail,max(bBar(u.x+u.y,.09,.004),bBar(u.x-u.y,.09,.004)));
  if(k<5.5) return max(max(bBar(u.x,.13,.008),bBar(u.y,.42,.010)),0.);
  if(k<6.5) return step(.022+.018*sin(u.x*9.)+.010*sin(u.x*23.),u.y);
  vec2 lp=u/.17; vec2 li=floor(lp), lf=fract(lp)-.5; float a=0.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){ vec2 o=vec2(float(i),float(j)); float h=bHash(vec3(li+o,1.)),h2=bHash(vec3(li+o,2.)); vec2 d=lf-o-(vec2(h,h2)-.5)*.7; float an=h*6.28; d=mat2(cos(an),-sin(an),sin(an),cos(an))*d; float dens=bNoise((li+o)*.23+k)*1.1-(li.y+o.y)*.012; a=max(a,step(length(d*vec2(1.,1.7)),.62)*step(.28,dens)); }
  return a;
}`;

function blankArray(c: number[]): THREE.DataArrayTexture {
  const n = LAYERS.length; const d = new Uint8Array(4 * n); for (let i = 0; i < n; i++) d.set(c, i * 4); const t = new THREE.DataArrayTexture(d, 1, 1, n); t.needsUpdate = true; return t;
}

/** Copy the shared library textures into two texture arrays (albedo √linear + tint mask, normal.xy + roughness + AO). */
export async function buildTextureArrays(ctx: GameContext, u: BldUniforms) {
  const tex = ctx.use<any>('textures'); if (!tex?.get) return false;
  const sets = LAYERS.map((l) => tex.get(l)); if (sets.every((s) => !s)) return false; try { await Promise.race([tex.settled?.(), new Promise((r) => setTimeout(r, 15000))]); } catch { /* use what is there */ }
  const size = ctx.settings.quality === 'low' ? 384 : ctx.settings.quality === 'medium' ? 512 : 768;
  const mk = () => { const rt = new THREE.WebGLArrayRenderTarget(size, size, LAYERS.length, { depthBuffer: false, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; rt.texture.anisotropy = 8; rt.texture.generateMipmaps = false; return rt; };
  const A = mk(), N = mk(); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { m: { value: null }, n: { value: null }, r: { value: null }, mode: { value: 0 }, has: { value: new THREE.Vector3() } },
    vertexShader: `in vec3 position; in vec2 uv; out vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `precision highp float; in vec2 v; out vec4 o; uniform sampler2D m,n,r; uniform int mode; uniform vec3 has;
      void main(){ if(mode==0){ vec4 c=has.x>.5?texture(m,v):vec4(.65,.65,.65,1.); o=vec4(sqrt(max(c.rgb,0.)),c.a); } else { vec2 q=has.y>.5?texture(n,v).rg:vec2(.5); vec4 k=has.z>.5?texture(r,v):vec4(1.,.88,0.,1.); o=vec4(q,k.g,k.r); } }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; const sc = new THREE.Scene(); sc.add(quad); const r = ctx.renderer; const prev = r.getRenderTarget(); const auto = r.autoClear; r.autoClear = false; const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
  for (const [mode, rt] of [[0, A], [1, N]] as const) for (let i = 0; i < LAYERS.length; i++) {
    const s = sets[i]; mat.uniforms.mode.value = mode; mat.uniforms.m.value = s?.map ?? null; mat.uniforms.n.value = s?.normalMap ?? null; mat.uniforms.r.value = s?.roughnessMap ?? null; mat.uniforms.has.value.set(s?.map ? 1 : 0, s?.normalMap ? 1 : 0, s?.roughnessMap ? 1 : 0);
    rt.texture.generateMipmaps = i === LAYERS.length - 1; r.setRenderTarget(rt, i); r.render(sc, cam);
  }
  r.setRenderTarget(prev); r.autoClear = auto; r.shadowMap.autoUpdate = sh; mat.dispose(); quad.geometry.dispose();
  u.tBld.value = A.texture; u.tBldN.value = N.texture; return true;
}
