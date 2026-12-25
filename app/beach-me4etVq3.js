import{t as e}from"./streamer-DnScnJwH.js";import{a as t}from"./index-CJoQp6-a.js";import{a as n,i as r,n as i,r as a,t as o}from"./lamps-B9rOxBHA.js";var s=`
float bsFade(float fp, float size){ return 1.0-smoothstep(size*.22,size*.6,fp); } // a detail of this size (m) dies before it can shimmer
/** height (m) of the loose surface: dimples left by feet, wind ripples between them */
float bsLoose(vec2 p, float fp, float walked){
  float h=0.0; vec2 q=p+vec2(tNoise(p*.7),tNoise(p*.7+31.0))*.5;
  h+=(tNoise(q*.95+4.0)-.5)*.045*bsFade(fp,1.1)*(.35+.65*walked); h+=(tNoise(q*2.3)-.5)*.044*bsFade(fp,.5)*(.45+.55*walked); h+=(tNoise(q*5.3+9.0)-.5)*.017*bsFade(fp,.2)*(.4+.6*walked);
  float w=dot(p,vec2(.83,.56))+tNoise(p*.55)*1.1+tNoise(p*2.1)*.16; float s=sin(w*46.0); h+=(s*.5+.25*s*s)*.0042*bsFade(fp,.13)*(1.0-.85*walked);
  return h;
}
/** single foot prints on the damp, firm sand: x = depth 0..1 */
float bsPrint(vec2 p){
  vec2 c=floor(p/vec2(.62)); float r=tHash(c+91.0); if(r>.30) return 0.0; float a=floor(tNoise(c*.13)*4.0)*1.3+(tHash(c+17.0)-.5)*.7; vec2 q=p-(c+.5)*.62-(vec2(tHash(c+5.0),tHash(c+7.0))-.5)*.24;
  q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; float sole=length((q-vec2(0.0,.045))/vec2(.047,.075)), heel=length((q+vec2(0.0,.075))/vec2(.034,.042)); return 1.0-smoothstep(.72,1.05,min(sole,heel));
}
float bsSeg(vec2 p, vec2 a, vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.0,1.0)); }
/** the way from the stairs of Lanzheron to the water (PATH in src/landmarks/lanzheron/plan.ts), 0..1 */
float bsWay(vec2 p){
  if(p.x<1835.0||p.x>1884.0||p.y<1416.0||p.y>1450.0) return 0.0; vec2 q=p+(vec2(tNoise(p*.5),tNoise(p*.5+17.0))-.5)*1.1;
  float d=min(min(bsSeg(q,vec2(1838.0,1420.0),vec2(1848.5,1431.0)),bsSeg(q,vec2(1848.5,1431.0),vec2(1857.5,1444.0))),min(bsSeg(q,vec2(1857.5,1444.0),vec2(1867.0,1446.2)),bsSeg(q,vec2(1867.0,1446.2),vec2(1881.0,1444.5))));
  return 1.0-smoothstep(.45,1.15,d);
}
/** wheel ruts of the beach tractor: they wander along contour lines of a slow noise */
float bsRut(vec2 p){
  float e=.6, n=tNoise(p*.021+3.0), gx=tNoise((p+vec2(e,0.0))*.021+3.0)-n, gz=tNoise((p+vec2(0.0,e))*.021+3.0)-n; vec2 g=vec2(gx,gz)/e; float l=length(g); if(l<.0035) return 0.0;
  float d=(n-.52)/l, s=dot(p,vec2(-g.y,g.x)/l), k=abs(abs(d)-.82); return (1.0-smoothstep(.09,.15,k))*(.55+.45*smoothstep(-.2,.3,sin(s*30.0+sign(d)*abs(k)*38.0)));
}
`,c=`
if(vTw.y>-.6&&vTw.y<4.2){
  vec2 p=vTw.xz; float fp=max(length(dFdx(p)),length(dFdy(p)));
  if(fp<1.2){
    vec2 g=p*.5; ivec2 i=ivec2(floor(g)); vec2 f=g-vec2(i); int a=tClass(i),b=tClass(i+ivec2(1,0)),c=tClass(i+ivec2(0,1)),d=tClass(i+ivec2(1,1));
    float sand=mix(mix(a==1||a==2?1.0:0.0,b==1||b==2?1.0:0.0,f.x),mix(c==1||c==2?1.0:0.0,d==1||d==2?1.0:0.0,f.x),f.y); sand=smoothstep(.35,.9,sand);
    if(sand>.01){
      // height above the sea (the beaches rise 7 cm a metre: .34-.43 = 4-5 m from the water, wrack at 6.5 m, the first beds at 7.6 m), bent by the tongues of the last waves: every band below follows the water's edge
      float lobe=(tNoise(p*.13)-.5)*.20+(tNoise(p*.41+7.0)-.5)*.09, y=vTw.y+lobe, far=1.0-smoothstep(.35,1.2,fp);
      float wet=1.0-smoothstep(.34,.43,y), damp=1.0-smoothstep(.45,.64,y+(tNoise(p*1.7)-.5)*.10), dry=1.0-damp, way=bsWay(p)*dry, walked=max(way,smoothstep(.30,.62,tNoise(p*.09+2.0))*dry);
      vec3 col=diffuseColor.rgb;
      if(fp<.6){
        float e=max(.012,fp*1.3), h0=bsLoose(p,fp,walked); vec2 sl=vec2(bsLoose(p+vec2(e,0.0),fp,walked)-h0,bsLoose(p+vec2(0.0,e),fp,walked)-h0)/e*dry;
        float fr=bsFade(fp,.16); float firm=max(damp*(1.0-wet),way); if(fr>0.0&&firm>.02){ float k=firm*fr*.055, q=bsPrint(p); sl-=vec2(bsPrint(p+vec2(e,0.0))-q,bsPrint(p+vec2(0.0,e))-q)/e*k*.35; col*=1.0-.20*q*firm*fr; }
        float ft=bsFade(fp,.4)*smoothstep(1.0,1.25,vTw.y); if(ft>0.0){ float q=bsRut(p); sl-=vec2(bsRut(p+vec2(e,0.0))-q,bsRut(p+vec2(0.0,e))-q)/e*.011*ft; col*=1.0-.11*q*ft; }
        tDn=mix(tDn,tDn*.6-sl*1.05,sand); col*=1.0+clamp(h0*11.0,-.22,.13)*dry; // hollows hold a little shade even when the sun is behind a cloud
        // coarse grains: dark and pale
        float fg=bsFade(fp,.03); if(fg>0.0){ float r=tHash(floor(p*150.0)); col*=1.0+fg*(r>.955?.22:r<.05?-.26:0.0); }
      }
      col*=1.0-way*(.24+.16*(tNoise(p*3.1)-.5)); // packed by feet, a shade darker than the loose sand
      // wrack line: a broken ribbon of weed with shells in it, a thinner older one higher up
      float w1=1.0-smoothstep(.0,.045,abs(y-.54)), w2=(1.0-smoothstep(.0,.03,abs(y-.68)))*.55, rib=max(w1,w2)*smoothstep(.34,.62,tNoise(p*.33+19.0));
      if(rib>0.0&&fp<.6){ float weed=smoothstep(.56,.70,tNoise(p*vec2(9.0,11.0)+tNoise(p*4.0)*3.0)*.6+tNoise(p*27.0)*.4+rib*.10-.02); weed=mix(rib*.30,weed*rib,bsFade(fp,.22)); col=mix(col,vec3(.060,.052,.026),weed*.80); }
      float fs=bsFade(fp,.07); if(fs>0.0&&y>.34){ vec2 c0=floor(p/.13); float r=tHash(c0+401.0), many=.012+.13*max(w1,w2); if(r<many){ vec2 o=(vec2(tHash(c0+11.0),tHash(c0+13.0))-.5)*.08, q=p-(c0+.5)*.13-o; float s=.007+.013*tHash(c0+3.0), k=tHash(c0+29.0)*6.28; q=mat2(cos(k),-sin(k),sin(k),cos(k))*q; q.y*=1.45; float l=length(q)/s; vec3 sc=mix(vec3(.80,.74,.63),mix(vec3(.62,.38,.28),vec3(.10,.11,.16),step(.55,tHash(c0+37.0))),step(.6,tHash(c0+33.0))); col=mix(col*(1.0-.3*(1.0-smoothstep(.9,1.5,l))*fs),sc*(.75+.25*sin(l*9.0)),(1.0-smoothstep(.8,1.0,l))*fs); } }
      // swash: dark, smooth, darkest where the film has just drained; a pale salt edge where each wave stopped
      float edge=(1.0-smoothstep(.0,.012,abs(y-.435)))*bsFade(fp,.5); col*=mix(1.0,.80,damp*(1.0-wet)); col*=mix(vec3(1.0),vec3(.50,.49,.50),wet); col=mix(col,col*1.16+.01,edge*.6*(1.0-wet));
      tRough=mix(tRough,mix(.78,.44,wet),damp*sand); tDn*=1.0-.85*wet*sand;
      diffuseColor.rgb=mix(diffuseColor.rgb,col,sand*far);
    }
  }
}
`,l=[`float tHash(`,`float tNoise(`,`int tClass(`,`vec2 tDn`,`float tRough`,`varying vec3 vTw`],u=new WeakSet;function d(e){if(e.debug.params.has(`nosand`))return!0;let t=e.scene.getObjectByName(`terrain`),n=null;if(t?.traverse(e=>{let t=e.material;!n&&t&&t.isMeshStandardMaterial&&(n=t)}),!n)return!1;let r=n;if(u.has(r))return!0;u.add(r);let i=r.onBeforeCompile,a=r.customProgramCacheKey.call(r);return r.onBeforeCompile=function(e,t){i.call(r,e,t);let n=e.fragmentShader,a=`#include <color_fragment>`,o=`void main() {`;!n.includes(`bsLoose(`)&&n.includes(a)&&n.includes(o)&&!l.some(e=>!n.includes(e))&&(e.fragmentShader=n.replace(o,s+o).replace(a,c+a))},r.customProgramCacheKey=()=>a+`+sand6`,r.needsUpdate=!0,!0}var f=new Set([`topchan`,`topchanR`,`lounger`,`loungerF`,`loungerP`,`towel`,`mat`,`duck`,`airbed`,`boat`,`pedal`,`kayak`,`banana`,`jetski`,`tBench`]),p=new Set([`buoy`]),m=new Set([`fisher`,`bucketfish`,`ladder`]),h={topchan:[.7,1.85,.4],topchanR:[.7,1.85,.45],lounger:[.66,1.7,.45],loungerF:[.66,2,.45],loungerP:[.66,2,.45],parasol:[.1,0,2.2],parasolShut:[.1,0,2.2],straw:[.12,0,2.2],cabin:[.95,0,2],cabinBox:[1.2,0,2],boat:[1.3,3.7,.8],kayak:[.55,3.2,.4],pedal:[1.8,3.1,1.2],banana:[1.2,5,.8],jetski:[.9,2.5,1],urn:[.26,0,.6],urnM:[.24,0,.7],shower:[.1,0,2.3],shack:[4,2.7,2.8],fridge:[1.3,.65,.9],corn:[.5,0,1.2],barrel:[2.2,1.1,1.7],medpost:[3.2,2.6,2.8],rentHut:[1.6,1.6,2.4],bungalow:[2.7,2.3,.5],tLamp:[.08,0,4],tBench:[1.8,.5,.5],tUrn:[.22,0,.7],tPost:[.22,0,1.5],mural:[9,.4,2.3],fountainDrink:[.3,0,.95],trainer:[.3,0,1.8],bikeRack:[2.5,.6,.7],volleyBench:[2.2,.35,.45],swing:[.18,0,3]};function g(){let s=!1,c=0,l=null,u=null,g=!1,_=new Set;return{name:`beach`,order:142,init(i){let a=new Map;i.busy.track((async()=>{let o=n(),s=await t(`data/beach/index.json`);if(!s)return;let c=new Set(s.chunks),d=s.beaches.filter(e=>e.box),f=new Map,p={list:d,nearest(e,t,n=60){let r=null,i=n;for(let n of d){let[a,o,s,c]=n.box,l=Math.hypot(Math.max(a-e,0,e-s),Math.max(o-t,0,t-c));l<i&&(i=l,r=n)}return r},spots(e){let n=f.get(e);return n||f.set(e,n=t(`data/beach/spots/${e}.json`).catch(()=>null)),n}};i.provide(`beach`,p);let m=i.debug.params,h=m.get(`sys`)?.split(`,`);h&&!h.includes(`terrain`)||m.get(`nosys`)?.split(`,`).includes(`terrain`)||await Promise.race([i.when(`terrain`),new Promise(e=>setTimeout(e,8e3))]),u=new r(i,`beach`,await o,9e3),i.scene.add(u.group),l=new e(i,{name:`beach`,chunkSize:s.chunk,lods:[150,500],maxConcurrent:2,load:(e,t,n,r)=>v(i,c,a,s.chunk,e,t,n,r)}),i.bus.on(`terrain:ready`,()=>l?.reset()),i.bus.on(`settings:changed`,e=>{(e.key===`density`||e.key===`quality`)&&l?.reset()})})(),`beach:index`)},update(e,t){if(!s&&c<1200&&++c%10==1)try{s=d(t)}catch(e){s=!0,console.error(`[beach] sand`,e)}l?.update(),g&&u&&(g=!1,u.set([..._].flat()))},dispose(){l?.reset(),u?.dispose(),u=null}};async function v(e,n,r,s,c,l,d,v){let y=c+`_`+l;if(!n.has(y))return null;let b=r.get(y);b||r.set(y,b=t(`data/beach/chunks/${y}.json`));let x=await b;if(!x||v.aborted)return null;let S=Object.keys(x.t),C=[],w=[],T=[],E=e.use(`landmarks`),D=(t,n)=>e.terrain.heightAt(t,n),O=e.terrain.ready;S.forEach(t=>{if(!u.has(t))return;let n=e.settings.density<1&&i.has(t),r=x.t[t],o=f.has(t),s=p.has(t),c=m.has(t),l=h[t];for(let i=0;i<r.length;i+=5){let u=r[i]/100,f=r[i+1]/100,p=r[i+2]/1e3;if(E?.cleared(`props`,u,f))continue;let m=Math.abs(Math.sin(u*12.9898+f*78.233)*43758.5453)%1;if(n&&m>.35+.65*e.settings.density)continue;let h=0,g=0,_=0;if(s){if(O&&D(u,f)>-.2)continue}else if(c){if((h=e.collision.groundAt(u,f))<.35){if(O)continue;h=1.4}}else{if(h=D(u,f),O&&h<.08&&e.terrain.waterAt(u,f)===1)continue;if(o){let e=Math.sin(p),t=Math.cos(p),n=D(u+e*.8,f+t*.8),r=D(u-e*.8,f-t*.8),i=D(u+t*.5,f-e*.5),a=D(u-t*.5,f+e*.5);g=-Math.atan2(n-r,1.6),_=Math.atan2(i-a,1)}else if(l&&l[1]>1.5){let e=Math.sin(p),t=Math.cos(p),n=l[0]/2,r=l[1]/2,i=h;for(let[a,o]of[[-n,r],[n,r],[-n,-r],[n,-r]])i=Math.min(i,D(u+a*t+o*e,f-a*e+o*t));h=Math.max(i+.02,h-.35)}}if(C.push({type:t,x:u,y:h,z:f,yaw:p,pitch:g,roll:_,a:a(r[i+3]),b:a(r[i+4]),light:.9+m*.16}),t===`tLamp`&&T.push({x:u+Math.sin(p)*.3,y:h+3.85,z:f+Math.cos(p)*.3}),d===0&&l){if(!l[1])w.push({kind:`circle`,x:u,z:f,r:l[0],y0:h-.2,y1:h+l[2],tag:`prop`});else{let e=Math.sin(p),t=Math.cos(p),n=l[0]/2,r=l[1]/2,i=[];for(let[a,o]of[[-n,r],[n,r],[n,-r],[-n,-r]])i.push(u+a*t+o*e,f-a*e+o*t);w.push({kind:`poly`,ring:i,y0:h-.2,y1:h+l[2],tag:`prop`})}}}});for(let e of x.s)E?.cleared(`props`,e[7],e[8])||C.push({type:`pic:`+e[0],x:e[1],y:D(e[7],e[8])+e[3],z:e[2],yaw:e[4],s:e[5],glow:e[6]});if(!C.length)return null;_.add(C),g=!0;let k=`beach:`+y;w.length&&e.collision.addStatic(k,w);let A=T.length?o(e,k+`:`+d,T):null;return{dispose(){_.delete(C),g=!0,w.length&&e.collision.removeGroup(k),A?.()}}}}export{g as default};