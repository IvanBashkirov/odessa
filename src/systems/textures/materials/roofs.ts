import type { MatDef } from './types';
export const roofs: MatDef[] = [
  { name: 'roof_tin', desc: 'Painted sheet-tin roof: standing seams every 0.6 m (along v = up the slope), staggered lap seams, brushed-on paint, rust.', repeat: 2.4, size: 1024, tint: true, alpha: 'tint', radius: 4, cav: .012,
    body: `void mat_(vec2 uv,inout M m){ float x=uv.x*4.; int i=md(int(floor(x)),4); float fx=(fract(x)-.5)*.6; float dx=.3-abs(fx); float y=uv.y*2.+float(i&1)*.5+(h3(ivec2(i,3),1).x-.5)*.2; int k=md(int(floor(y)),2); float dy=min(fract(y),1.-fract(y))*1.2; vec3 r=h3(ivec2(i,k),4);
      float seam=1.-ss(.008,.016,dx), lap=(1.-ss(.004,.011,dy)); float f=fbm(warp(uv,4,.04,5),4,4,6), dent=fbm(uv+r.xy,3,2,8); vec3 d=dabs(uv,ivec2(14,7),vec2(.45,1.1),.0,.7,10);
      vec3 c=vec3(.88)*(1.+(r.x-.5)*.13+f*.09+(d.x-.5)*.10); float run=ss(.1,.7,gn(uv,ivec2(34,2),12)); c*=1.-run*.09; c=mix(c,vec3(.98,.95,.93),ss(.2,.6,f)*.22);
      float ru=ss(.40,.52,fbm(warp(uv,10,.02,14),7,4,15)+.24*max(seam,lap)+.1*run); vec3 rc=mix(C(0xA5623A),C(0x7E4B31),fb01(uv,24,3,17)); m.col=mix(c,rc,ru)*(1.-lap*.15); m.a=1.-ru; m.h=seam*.022+lap*.004+dent*.0045+(d.x-.5)*.0004; m.r=mix(.58,.92,ru); }` },
  { name: 'roof_slate_wavy', desc: 'Шифер: wavy asbestos-cement sheets, grey, lichen spots, sheets lapped every 1.5 m (v = up the slope).', repeat: 4.5, size: 1024, radius: 2, keep: .15, cav: .035,
    body: `void mat_(vec2 uv,inout M m){ float y=uv.y*3.; int k=md(int(floor(y)),3); float x=uv.x*4.; int i=md(int(floor(x)),4); vec3 r=h3(ivec2(i,k),4); float wv=.5-.5*cos(uv.x*32.*2.*PI); float fy=fract(y)*1.5; float lap=1.-ss(0.,.02,fy); float sx=min(fract(x),1.-fract(x))*1.125; float side=1.-ss(.004,.014,sx);
      float f=fbm(warp(uv,5,.03,5),4,5,6); vec3 c=mix(C(0xA6A59C),C(0x8B8C86),sat(.5+f+(r.x-.5)*.9)); c*=mix(.90,1.05,wv); c*=1.-.32*(1.-ss(0.,.07,fy))-side*.25; float mo=fbm(uv,12,4,9);
      vec4 v=vor(warp(uv,20,.006,20),44,11); float li=(1.-ss(.18,.42,v.x+.1*mo))*step(.70,v.z)*ss(-.2,.3,fbm(uv,3,2,13)); c=mix(c,mix(C(0xB99A52),C(0xA9AF8E),step(.45,v.w)),li*.75); c=mix(c,C(0x5E6250),ss(.18,.6,mo-(wv-.5)*.5)*.42);
      m.col=c; m.h=wv*.022+(1.-fract(y))*-.012+lap*-.004+(r.y-.5)*.004+li*.001; m.r=.93; }` },
  { name: 'roof_tile', desc: 'Interlocking clay tiles, sun-bleached orange-red (v = up the slope).', repeat: 2.4, size: 1024, radius: 2, keep: .15, cav: .015,
    body: `void mat_(vec2 uv,inout M m){ float y=uv.y*7.; int k=md(int(floor(y)),7); float x=uv.x*10.; int i=md(int(floor(x)),10); vec3 r=h3(ivec2(i,k),4); float fx=fract(x),fy=fract(y); float roll=exp(-pow((fx-.16)/.11,2.)), pan=.5+.5*cos((fx-.62)*2.*PI*.9); float up=1.-fy; float ed=(1.-ss(0.,.05,fy)); float sd=1.-ss(0.,.03,min(fx,1.-fx));
      vec3 c=mix(C(0xB8714F),C(0xA25C42),r.x); c=mix(c,C(0xC98C68),ss(.6,1.,r.y)*.55); c=mix(c,C(0x85503E),ss(.86,1.,r.z)*.7); float f=fbm(uv,14,4,7); c*=1.+f*.18; c=mix(c,C(0x7C7A62),ss(.22,.6,fbm(uv,5,4,9))*.38); c*=1.-ed*.42-sd*.3; m.col=c; m.h=up*.018+roll*.022-pan*.006-sd*.006+f*.0012; m.r=.88; }` },
  { name: 'roof_bitumen', desc: 'Flat Soviet roof: bitumen rolls with tarred laps, silvery and black patches, puddle rings.', repeat: 6, size: 1024, radius: 3, cav: .006,
    body: `void mat_(vec2 uv,inout M m){ float x=uv.x*6.+.05*gn(uv,ivec2(6,4),1)*.3; int i=md(int(floor(x)),6); vec3 r=h3(ivec2(i,1),2); float y=uv.y+r.x; float e=min(fract(x),1.-fract(x)); float tar=1.-ss(.03,.055,e+.02*gn(uv,30,3)); float ce=abs(fract(y)-.5)*6.; tar=max(tar,1.-ss(.05,.08,ce+.03*gn(uv,24,4)));
      float f=fbm(warp(uv,4,.05,5),3,5,6); vec3 c=mix(C(0x77756F),C(0x5F5E5C),sat(.5+f*.9+(r.y-.5)*.7)); float p=fbm(uv,2,4,10); float ring=ss(.10,.16,p)*(1.-ss(.16,.30,p)); c=mix(c,C(0x9A9384),ring*.55); c=mix(c,C(0x55555A),ss(.2,.35,p)*.4);
      for(int k=0;k<5;k++){ vec3 h=h3(ivec2(k,9),12),g=h3(ivec2(k,10),13); vec2 q=abs(fract(uv-h.xy+.5)-.5)*6.; vec2 s=vec2(.35+g.x*.8,.3+g.y*.6); float d=max(q.x-s.x,q.y-s.y)+.03*gn(uv,20,14); float in_=1.-ss(0.,.02,d); c=mix(c,g.z>.6?C(0xA5A6A2):C(0x3E3E40),in_*.8); tar=max(tar,(1.-ss(.0,.05,abs(d)))*.8); }
      c=mix(c,C(0x37363A),tar*.8); c*=1.+.10*gn(uv,130,18); m.col=c; m.h=tar*.004+f*.002+gn(uv,150,19)*.0008; m.r=mix(.93,.6,tar); }` },
];
