import type { MatDef } from './types';

// Odessa shell limestone, reused by several walls. n = blocks per repeat.
export const LIMESTONE = `
void limestone(vec2 uv,ivec2 n,float joint,inout M m){
  vec2 e=(vec2(gn(uv,24,801),gn(uv,24,802))*.0045+vec2(gn(uv,70,803),gn(uv,70,804))*.0022)/REPEAT;
  Blk b=blocks(uv+e,n,.5,.16,joint,.012,11);
  float in_=ss(-.004,.005,b.d+.0035*gn(uv,int(REPEAT*10.),805));
  vec3 a=C(0xE8DCC0),c=C(0xD8C9A3),d=C(0xCBB284); vec3 col=mix(a,c,sat(b.r.x*1.25)); col=mix(col,d,ss(.72,1.,b.r.y)*.65);
  float bed=gn(uv+vec2(0.,b.r.z),ivec2(int(REPEAT*1.5),int(REPEAT*22.)),21); // sedimentary beds
  float blot=fbm(uv,int(REPEAT*3.),3,25);
  col*=1.+bed*.07+blot*.13; col=mix(col,C(0xD9B77C),ss(.15,.7,blot)*.28);
  // pores: two sizes of shell cavity, clustered
  float cl=ss(-.25,.45,fbm(uv,int(REPEAT*4.),2,31));
  vec2 pu=uv+vec2(gn(uv,int(REPEAT*30.),33),gn(uv,int(REPEAT*30.),34))*.004/REPEAT;
  vec4 v1=vor(pu,int(REPEAT*42.),35), v2=vor(pu,ivec2(int(REPEAT*16.),int(REPEAT*26.)),37,.9);
  float p1=(1.-ss(.12,.34,v1.x))*step(.30,v1.z)*(.35+.65*cl), p2=(1.-ss(.10,.30,v2.x))*step(.66,v2.z)*cl;
  float pore=max(p1*.7,p2); col*=1.-pore*.38; col=mix(col,col*vec3(1.06,.96,.82),pore*.6);
  float saw=gn(uv+vec2(uv.y*0.,0.),ivec2(int(REPEAT*3.),int(REPEAT*60.)),41)*.5;
  vec3 mort=C(0xC9BFA8)*(1.+.12*gn(uv,int(REPEAT*20.),43));
  m.col=mix(mort,col,in_); m.h=in_*(.007+b.r.x*.003)-pore*.0045*in_+blot*.0012+saw*.0004*in_+(1.-in_)*gn(uv,int(REPEAT*18.),44)*.0012; m.r=.93; }
`;
const PLASTER = `
void plaster(vec2 uv,inout M m){
  float big=fbm(warp(uv,3,.05,1),3,4,2), mid=fbm(uv,int(REPEAT*4.),3,6);
  vec3 d=dabs(warp(uv,4,.02,9),ivec2(int(REPEAT*2.)),vec2(1.,.6),.2,2.,12), d2=dabs(uv,ivec2(int(REPEAT*6.)),vec2(1.,.45),1.1,2.4,15);
  float run=gn(warp(uv,6,.012,18),ivec2(int(REPEAT*7.),2),19)*.6+gn(uv,ivec2(int(REPEAT*19.),3),20)*.4;
  float v=.90+big*.075+mid*.03+(d.x-.5)*.055+(d2.x-.5)*.035+run*.028;
  vec3 col=vec3(v)*mix(vec3(1.012,1.,.972),vec3(.978,1.,1.022),sat(.5+big*.8+(d.z-.5)*.5));
  col=mix(col,vec3(1.)*vec3(.985,.98,.96),ss(.25,.7,-big)*.35);
  float ck=cracks(uv,3,.006,24)*ss(.0,.35,gn(uv,2,28)); col*=1.-ck*.26;
  m.col=col; m.h=mid*.0011+big*.0016+(d.x-.5)*.0007*d.y+(d2.x-.5)*.0005*d2.y+gn(uv,int(REPEAT*60.),26)*.00022-ck*.0012; m.r=.9+mid*.05; }
`;

export const walls: MatDef[] = [
  { name: 'plaster', desc: 'Lime-washed facade plaster: soft trowel sweeps, faded wash, a rare hairline crack. The default historic wall.', repeat: 4, size: 1024, tint: true, radius: 4, cav: .0035,
    body: PLASTER + `void mat_(vec2 uv,inout M m){ plaster(uv,m); }` },
  { name: 'plaster_worn', desc: 'Same plaster, with patches fallen off down to limestone blocks, a grey scratch-coat rim and flaked wash.', repeat: 4, size: 1024, tint: true, alpha: 'tint', radius: 3, keep: .15, cav: .007,
    body: PLASTER + LIMESTONE + `void mat_(vec2 uv,inout M m){
      M p=m,l=m; plaster(uv,p); limestone(uv,ivec2(10,20),.012,l);
      vec2 w=warp(uv,6,.05,61); float f=fbm(w,3,5,63)+.10*gn(uv,40,65); 
      float loss=ss(.235,.25,f), coat=ss(.195,.205,f+.03*gn(uv,30,66)), flake=ss(.09,.115,f+.13*fbm(uv,14,3,67))*(1.-coat);
      vec3 sc=C(0xBDB5A4)*(1.+.10*fbm(uv,18,3,69));
      p.col=mix(p.col,vec3(.97,.955,.92),flake*.75); p.h-=flake*.0008;
      vec3 c=mix(p.col,sc,coat); float h=p.h+.014-coat*.004;
      float rim=ss(.20,.235,f)*(1.-loss); c*=1.+rim*.05;
      float sh=ss(.25,.262,f); // contact shade under the broken edge
      m.col=mix(c,l.col*mix(.74,1.,sh),loss); m.h=mix(h,l.h-.004,loss); m.a=1.-coat; m.r=mix(p.r,.95,coat); }` },
  { name: 'limestone_blocks', desc: 'Ракушняк: sawn shell-limestone blocks 0.4×0.2 m, porous, warm cream, thin lime joints. Courtyards, fences, cellars.', repeat: 3.2, size: 1024, radius: 2, keep: .35, cav: .006,
    body: LIMESTONE + `void mat_(vec2 uv,inout M m){ limestone(uv,ivec2(8,16),.012,m); }` },
  { name: 'whitewash', desc: 'Limestone masonry under many coats of whitewash — courtyard walls, outhouses, tree-high skirts.', repeat: 3.2, size: 1024, tint: true, radius: 4, cav: .006,
    body: LIMESTONE + PLASTER + `void mat_(vec2 uv,inout M m){ M l=m,p=m; limestone(uv,ivec2(8,16),.016,l); plaster(uv,p); float f=ss(.24,.36,fbm(uv,7,4,71)); m.col=mix(p.col*vec3(1.03,1.03,1.02),l.col*1.12,f*.7); m.h=l.h*.75+p.h; m.r=.93; }` },
  { name: 'stucco_white', desc: 'Fine smooth stucco for cornices, pilasters, window surrounds. Warm white; may be tinted.', repeat: 3, tint: true, radius: 3, cav: .003,
    body: `void mat_(vec2 uv,inout M m){ float a=fbm(warp(uv,3,.06,1),3,4,2),b=fbm(uv,14,3,5); vec3 d=dabs(uv,ivec2(8),vec2(1.,.5),.6,2.4,8); float dirt=ss(.1,.75,fbm(uv,ivec2(9,2),3,11));
      m.col=vec3(.94,.925,.89)*(1.+a*.06+b*.025+(d.x-.5)*.05)*mix(vec3(1.),vec3(.90,.89,.88),dirt*.5); m.h=a*.0012+b*.0007+(d.x-.5)*.0004; m.r=.86; }` },
  { name: 'stone_rusticated', desc: 'Ground-floor rustication: 0.8×0.4 m blocks with deep V joints, plastered and painted.', repeat: 3.2, size: 1024, tint: true, radius: 4, cav: .02,
    body: PLASTER + `void mat_(vec2 uv,inout M m){ plaster(uv,m); Blk b=blocks(uv,ivec2(4,8),.5,0.,.0,.006,81); float v=ss(0.,.026,b.d); float t=1.+(b.r.x-.5)*.07; float g=1.-ss(0.,.012,b.d); m.col*=t*mix(vec3(1.),vec3(.70,.67,.64),g); m.col*=1.+.04*ss(.03,.05,b.d)*(1.-ss(.05,.09,b.d)); m.h+=v*.026; }` },
  { name: 'brick_red', desc: 'Red brick, 250×65, lime mortar, header course every seventh row. Factories, Moldavanka, chimneys.', repeat: 2.08, size: 1024, radius: 2, keep: .25, cav: .006,
    body: `void mat_(vec2 uv,inout M m){ vec2 e=vec2(gn(uv,26,1),gn(uv,26,2))*.0022/REPEAT; vec2 q=uv+e; bool hd=md(int(floor(q.y*28.)),7)==3; Blk b; if(hd) b=blocks(q,ivec2(16,28),.5,.03,.010,.008,5); else b=blocks(q,ivec2(8,28),.5,.03,.010,.008,6);
      float in_=ss(-.0015,.004,b.d); vec3 c=mix(C(0xA85A42),C(0x8E4634),b.r.x); c=mix(c,C(0xC07A58),ss(.70,1.,b.r.y)*.8); c=mix(c,C(0x6E3A32),ss(.86,1.,b.r.z)*.7);
      float t=fbm(uv,18,4,9); c*=1.+t*.22; float lime=ss(.18,.6,fbm(uv,5,4,14)); c=mix(c,C(0xD0B8A2),lime*.28); vec3 mo=C(0xC2B49C)*(1.+.14*gn(uv,44,15));
      vec4 v=vor(uv,84,17); float pit=(1.-ss(.1,.3,v.x))*step(.8,v.z); c*=1.-pit*.35;
      m.col=mix(mo,c,in_); m.h=in_*(.006+b.r.z*.0018+t*.0014)-pit*.0025*in_+(1.-in_)*gn(uv,50,16)*.0008; m.r=mix(.95,.86,in_); }` },
  { name: 'brick_silicate', desc: 'Soviet silicate brick: pale grey-white 250×88, dark thin joints, odd yellowish or pink brick. Khrushchyovkas.', repeat: 2.08, size: 1024, radius: 2, keep: .2, cav: .006,
    body: `void mat_(vec2 uv,inout M m){ vec2 e=vec2(gn(uv,20,1),gn(uv,20,2))*.0016/REPEAT; vec2 q=uv+e; bool hd=md(int(floor(q.y*21.)),7)==3; Blk b; if(hd) b=blocks(q,ivec2(16,21),.5,.02,.011,.005,5); else b=blocks(q,ivec2(8,21),.5,.02,.011,.005,6);
      float in_=ss(-.0015,.003,b.d); vec3 c=mix(C(0xE0DBCE),C(0xCFC9BA),b.r.x); c=mix(c,C(0xD9C9A6),ss(.80,1.,b.r.y)*.7); c=mix(c,C(0xCDB9AE),ss(.92,1.,b.r.z)*.7); float t=fbm(uv,14,4,9); c*=1.+t*.09;
      float st=ss(.15,.7,fbm(uv,ivec2(8,2),4,13)); c*=mix(vec3(1.),vec3(.86,.85,.83),st*.6); vec3 mo=C(0x9A958A)*(1.+.12*gn(uv,40,15));
      m.col=mix(mo,c,in_); m.h=in_*(.006+b.r.z*.0012+t*.0008)+(1.-in_)*gn(uv,46,16)*.0008; m.r=.92; }` },
  { name: 'concrete_panel', desc: 'One Soviet facade panel per repeat (scale UV to the storey): crushed-stone finish, smeared mastic seams at the border.', repeat: 3, size: 1024, tint: true, alpha: 'tint', radius: 1, keep: .4, cav: .005,
    body: `void mat_(vec2 uv,inout M m){ vec2 p=(abs(uv-.5)-.5)*REPEAT; float d=-max(p.x,p.y); float wob=.006*fbm(uv,18,3,1); float seam=1.-ss(.010,.016,d+wob*.5); float mast=1.-ss(.028,.036,d+wob*2.2);
      vec4 v=vor(uv,210,3), v2=vor(uv,120,5); float g=(1.-ss(.15,.6,v.x)); vec3 c=vec3(.90)*(.88+.20*v.z*g+.06*v2.w); c=mix(c,c*vec3(1.06,.98,.88),step(.72,v.w)*g); c=mix(c,c*vec3(.80,.83,.88),step(.84,v2.z)*(1.-ss(.2,.5,v2.x)));
      float f=fbm(uv,3,4,7); c*=1.+f*.10; float dr=ss(.05,.7,gn(warp(uv,5,.02,9),ivec2(17,1),10)+.4*fbm(uv,ivec2(20,2),2,12)); c*=mix(vec3(1.),vec3(.80,.79,.78),dr*.42);
      vec3 ms=C(0x8D8A84)*(1.+.15*gn(uv,20,14)); c=mix(c,ms,mast*.9); c=mix(c,C(0x4C4A48),seam);
      m.col=c; m.a=1.-max(mast*.85,seam); m.h=g*.0011*(.4+v.w)*(1.-mast)+mast*.0025-seam*.010; m.r=.93; }` },
  { name: 'panel_gravel', desc: 'The crushed-stone panel finish alone, seamless — when the seams are geometry.', repeat: 2, tint: true, radius: 1.5, keep: .3, cav: .004,
    body: `void mat_(vec2 uv,inout M m){ vec4 v=vor(uv,84,3), v2=vor(uv,50,5); float g=(1.-ss(.2,.62,v.x)); vec3 c=vec3(.88)*(.88+.22*v.z*g+.06*v2.w); c=mix(c,c*vec3(1.05,.99,.90),step(.72,v.w)*g); c=mix(c,c*vec3(.88,.92,.98),step(.8,v2.z)*.8); float f=fbm(uv,3,4,7); m.col=c*(1.+f*.09); m.h=g*.0013*(.4+v.w); m.r=.93; }` },
  { name: 'concrete', desc: 'Cast concrete with faint formwork boards, bug holes and water stains. Quays, steps, bases.', repeat: 3, size: 1024, tint: true, radius: 3, keep: .1, cav: .004,
    body: `void mat_(vec2 uv,inout M m){ float yb=uv.y*14.; float row=float(md(int(floor(yb)),14)); float r=h3(ivec2(row,1),3).x; float e=min(fract(yb),1.-fract(yb))*REPEAT/14.; float j=1.-ss(.0,.005,e);
      float a=fbm(warp(uv,3,.05,5),3,5,6), b=fbm(uv+vec2(r,0.),ivec2(6,60),2,8); vec4 v=vor(uv,46,10); float pit=(1.-ss(.05,.17,v.x))*step(.86,v.z);
      vec3 c=mix(C(0xBDB8AC),C(0xA9A599),sat(.5+a*.9)); c*=1.+(r-.5)*.06+b*.05-j*.10-pit*.4; float st=ss(.2,.75,fbm(uv,ivec2(10,2),4,14)); c*=mix(vec3(1.),vec3(.82,.81,.78),st*.6); c=mix(c,C(0xD8D4C8),ss(.35,.8,-a)*.3);
      m.col=c*1.12; m.h=a*.0015+b*.0004+(r-.5)*.0012+j*.0012-pit*.004; m.r=.9; }` },
  { name: 'tile_mosaic', desc: 'Small Soviet facade tiles 48 mm on concrete: gentle kiln variation, a few missing. Tint blue, ochre, white.', repeat: 1.92, size: 1024, tint: true, alpha: 'tint', radius: 1.5, keep: .35, cav: .003, dab: .7,
    body: `void mat_(vec2 uv,inout M m){ vec2 e=vec2(gn(uv,10,1),gn(uv,10,2))*.0009/REPEAT; Blk b=blocks(uv+e,ivec2(40),0.,0.,.006,.004,5); float in_=ss(-.0006,.0014,b.d); float gone=step(.986+.012*sat(-gn(uv,4,7)*3.),b.r.z); in_*=1.-gone;
      float f=fbm(uv,3,3,9); vec3 c=vec3(.90)*(.86+.22*b.r.x)*(1.+f*.06); c=mix(c,vec3(.80,.86,.92),ss(.82,1.,b.r.y)*.5); c*=1.+.05*ss(.008,.02,b.d);
      vec3 gr=C(0xA8A398)*(1.+.12*gn(uv,30,11)); m.col=mix(gr,c,in_); m.a=in_; m.h=in_*.0035+(b.r.x-.5)*.0006*in_; m.r=mix(.92,.38+.12*b.r.y,in_); }` },
  { name: 'ceramic_tile', desc: 'White glazed 150 mm wall tile, grey grout — fish hall at Privoz, dairy halls, stairwells.', repeat: 1.5, tint: true, radius: 1.5, keep: .3, cav: .003, dab: .6,
    body: `void mat_(vec2 uv,inout M m){ Blk b=blocks(uv,ivec2(10),0.,0.,.004,.003,5); float in_=ss(-.0006,.0014,b.d); vec3 c=vec3(.93,.93,.905)*(.95+.08*b.r.x)*(1.+.03*fbm(uv,6,3,7)); float ck=cracks(uv,6,.012,9)*step(.9,b.r.z); c*=1.-ck*.4; m.col=mix(C(0x8F8B82),c,in_); m.h=in_*.002+gn(uv,20,3)*.0002; m.r=mix(.9,.2,in_); }` },
  { name: 'corrugated_metal', desc: 'Профнастил: trapezoid ribs along v, painted, rust at laps and screws. Fences, garages, market stalls.', repeat: 2, size: 512, tint: true, alpha: 'tint', radius: 2, cav: .012,
    body: `void mat_(vec2 uv,inout M m){ float x=fract(uv.x*14.); float p=ss(.10,.24,x)*(1.-ss(.60,.74,x)); float id=floor(uv.x*14.); float f=fbm(uv,3,4,3); float ls=1.-ss(0.,.012,abs(fract(uv.y)-.5)*2.-.0);
      float ru=ss(.36,.5,fbm(warp(uv,8,.03,5),4,5,6)+.22*ls); float drip=ss(.2,.7,gn(uv,ivec2(28,2),9))*.5; vec2 sc=vec2(fract(uv.x*7.)-.21,fract(uv.y*2.)-.5)*vec2(REPEAT/7.,REPEAT/2.); float scr=1.-ss(.008,.012,length(sc));
      vec3 c=vec3(.90)*(1.+f*.07+(h3(ivec2(int(id),0),4).x-.5)*.03)*mix(1.,.9,drip*.6); vec3 rc=mix(C(0xA85C32),C(0x7A4428),fb01(uv,20,3,11)); m.col=mix(c,rc,ru); m.col=mix(m.col,vec3(.5),scr*.7); m.a=1.-ru; m.h=p*.018+scr*.004+ru*.0006*gn(uv,60,12); m.r=mix(.5,.93,ru); }` },
  { name: 'rusty_metal', desc: 'Old sheet iron, rust in layered washes with traces of paint. Gates, garages, port.', repeat: 2, size: 512, radius: 3, cav: .002,
    body: `void mat_(vec2 uv,inout M m){ vec2 w=warp(uv,4,.05,1); float a=fbm(w,3,5,2),b=fbm(uv,12,4,6),d=gn(warp(uv,6,.02,8),ivec2(16,2),9); vec3 c=mix(C(0x77503C),C(0x99684A),sat(.5+a+b*.4)); c=mix(c,C(0x4E3128),ss(.1,.7,-a+b*.5)*.8); c=mix(c,C(0xC08450),ss(.35,.7,b)*.5); c*=1.+d*.10; float pt=ss(.28,.34,fbm(warp(uv,7,.05,11),4,5,12)); c=mix(c,C(0x71796F)*(1.+b*.15),pt*.85); m.col=c; m.h=b*.0008+pt*.0009; m.r=.9-pt*.2; }` },
  { name: 'wood_planks', desc: 'Painted vertical boards 120 mm, paint peeling to grey wood. Doors, sheds, dacha walls, benches.', repeat: 1.92, size: 1024, tint: true, alpha: 'tint', radius: 3, keep: .1, cav: .004,
    body: `void mat_(vec2 uv,inout M m){ float xb=uv.x*16.; int i=md(int(floor(xb)),16); vec3 r=h3(ivec2(i,1),2); float e=min(fract(xb),1.-fract(xb))*.12; float j=1.-ss(.0015,.0045,e); vec2 q=vec2(uv.x,uv.y+r.x);
      vec2 kc=vec2(fract(xb)-.5-(r.y-.5)*.4,(fract(q.y*2.)-.5)*8.)*vec2(.12,.12); float kn=length(kc*vec2(1.,.6)); float knot=(1.-ss(.008,.016,kn))*step(.5,h3(ivec2(i,int(floor(q.y*2.))),5).z);
      float g=gn(q+vec2(.003*gn(q,ivec2(16,6),7),0.),ivec2(190,3),8)*.6+gn(q,ivec2(90,2),9)*.5; float f=fbm(q,ivec2(12,3),3,11);
      vec3 paint=vec3(.90)*(1.+(r.z-.5)*.09+f*.06+g*.03); vec3 wood=mix(C(0xA59680),C(0x84786A),sat(.5+g*.7)); wood=mix(wood,C(0x5A4A3C),knot*.8);
      float pe=ss(.30,.35,fbm(warp(q,8,.02,13),ivec2(16,4),4,14)+g*.12+.10*knot); m.col=mix(paint,wood,pe)*(1.-j*.62); m.a=1.-max(pe,j*.5); m.h=-j*.006+(r.x-.5)*.0016+g*.0004+(1.-pe)*.0007; m.r=mix(.62,.92,pe); }` },
  { name: 'wood_raw', desc: 'Unpainted weathered boards, horizontal. Crates, market tables, scaffolds, piers.', repeat: 1.6, size: 512, radius: 2, keep: .15, cav: .004,
    body: `void mat_(vec2 uv,inout M m){ float yb=uv.y*12.; int i=md(int(floor(yb)),12); vec3 r=h3(ivec2(i,1),2); float e=min(fract(yb),1.-fract(yb))*.133; float j=1.-ss(.002,.006,e); vec2 q=vec2(uv.x+r.x,uv.y); float g=gn(q+vec2(0.,.004*gn(q,ivec2(5,12),7)),ivec2(3,130),8)*.6+gn(q,ivec2(2,70),9)*.5;
      vec3 c=mix(C(0xB99F78),C(0x93806A),sat(.5+(r.y-.5)*1.1+g*.35)); c*=1.+g*.12+.08*fbm(q,4,3,11); vec2 nl=vec2(fract(uv.x*2.)-.06,fract(yb)-.5)*vec2(.8,.133); c*=1.-.6*(1.-ss(.004,.007,length(nl))); m.col=c*(1.-j*.7); m.h=-j*.008+(r.z-.5)*.003+g*.0006; m.r=.88; }` },
  { name: 'glass_window', desc: 'Old window glass: dark cool neutral, very smooth, slightly wavy, dusty toward the edges of cells. Reflective panes.', repeat: 2, size: 512, tint: true, radius: 3, cav: .01, dab: .4,
    body: `void mat_(vec2 uv,inout M m){ float a=fbm(uv,2,3,1), s=gn(warp(uv,3,.05,3),ivec2(3,9),4); m.col=mix(C(0x55646E),C(0x7C8D96),sat(.5+a*.35))*(1.+s*.05); float dust=ss(.1,.7,fbm(uv,5,4,7)); m.col=mix(m.col,C(0xA9A79C),dust*.18); m.h=gn(uv,ivec2(3,5),9)*.0032+gn(uv,7,10)*.0007; m.r=.06+dust*.14; }` },
];
