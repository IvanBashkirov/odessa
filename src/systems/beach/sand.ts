// The sand of the beaches, seen close: wind ripples and trodden dimples on the dry part, prints and tyre tracks, a wrack line of weed and shells,
// smooth dark wet sand below it. GLSL for the ground material of `terrain`, which owns that shader; see docs/requests/beach.md.
// Until it is merged there, `dress()` adds it through the material's compile hook. If the terrain shader changes shape, nothing is added.
import type * as THREE from 'three';
import type { GameContext } from '@/core/api';

/** goes behind the terrain's own fragment functions (uses tHash, tNoise, tClass) */
export const SAND_PARS = /* glsl */`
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
`;
/** goes behind the terrain's map code: reads and writes diffuseColor, tDn (slope added to the normal), tRough */
export const SAND_MAP = /* glsl */`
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
`;
const NEEDS = ['float tHash(', 'float tNoise(', 'int tClass(', 'vec2 tDn', 'float tRough', 'varying vec3 vTw'];
const done = new WeakSet<THREE.Material>();

/** add the sand to the live ground material; true when it is on (or was already) */
export function dress(ctx: GameContext): boolean {
  if (ctx.debug.params.has('nosand')) return true;
  const root = ctx.scene.getObjectByName('terrain'); let m: THREE.Material | null = null; root?.traverse((o) => { const q = (o as THREE.Mesh).material as THREE.Material | undefined; if (!m && q && (q as THREE.MeshStandardMaterial).isMeshStandardMaterial) m = q; });
  if (!m) return false; const mat = m as THREE.Material; if (done.has(mat)) return true; done.add(mat);
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey.call(mat);
  mat.onBeforeCompile = function (s, r) {
    was.call(mat, s, r); const f = s.fragmentShader, at = '#include <color_fragment>', head = 'void main() {';
    if (f.includes('bsLoose(') || !f.includes(at) || !f.includes(head) || NEEDS.some((n) => !f.includes(n))) return;
    s.fragmentShader = f.replace(head, SAND_PARS + head).replace(at, SAND_MAP + at);
  };
  mat.customProgramCacheKey = () => key + '+sand6'; mat.needsUpdate = true; return true;
}
