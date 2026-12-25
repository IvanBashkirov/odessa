import{$t as tt,A as t,Ct as n,En as r,F as i,Gt as a,I as o,It as s,Jt as c,Rt as l,Tt as u,W as d,X as f,Xt as p,Z,_n as h,_t as b,a as _,bn as v,en as y,g,gn as x,ht as S,i as C,it as D,mt as T,sn as E,w,wt as O,xn as k,yn as A}from"./index-CJoQp6-a.js";import{n as j,t as M}from"./browser-4qF-zKMT.js";import{t as N}from"./earcut-WZbXilP5.js";import{o as P,r as F}from"./geom-DN34xGBm.js";import{r as I}from"./rng-BkSaEE5T.js";var L=(e,t=0,n=!0)=>{let r=new Uint16Array(65536);for(let i=0;i<65536;i++)r[i]=o.toHalfFloat((n&&i>32767?i-65536:i)*e+t);return r};function ee(e,t,n,r,a,o){let s=L(r,a,o),l=t*n,u=new Uint16Array(l);for(let t=0;t<l;t++)u[t]=s[e[t]&65535];let d=new i(u,t,n,c,Z);return d.minFilter=d.magFilter=T,d.generateMipmaps=!1,d.unpackAlignment=1,d.needsUpdate=!0,d.onUpdate=()=>{d.image.data=null,d.onUpdate=null},d}var R=e=>{let t=new Uint8Array(e);try{return M(t)}catch{return j(t)}},z=()=>new Promise(e=>setTimeout(e,0));async function B(e,t){let[n,r]=await Promise.all([C(`data/sea/${e}_sdf.bin`),C(`data/sea/${e}_aux.bin`)]);if(!n||!r)return null;await z();let o=R(n),s=new Int16Array(o.buffer.slice(o.byteOffset,o.byteOffset+o.byteLength)),c=0;for(let e=0;e<s.length;e++)c=c+s[e]<<16>>16,s[e]=c;await z();let l=R(r),u=t.cols*t.rows,d=new Uint8Array(u*4);for(let e=0;e<u;e++)d[e*4]=l[e],d[e*4+1]=l[u+e],d[e*4+2]=l[2*u+e],d[e*4+3]=255;let f=new i(d,t.cols,t.rows,a,h);return f.minFilter=f.magFilter=T,f.needsUpdate=!0,await z(),{def:t,sdf:s,aux:d,sdfTex:ee(s,t.cols,t.rows,t.sdfScale,0,!0),auxTex:f}}var te=class{near=null;far=null;async load(){let e=await _(`data/sea/fields.json`);return e?([this.near,this.far]=await Promise.all([B(`near`,e.near),B(`far`,e.far)]),!!(this.near&&this.far)):!1}bil(e,t,n,r){let i=e.def,a=Math.max(0,Math.min(i.cols-1.001,(t-i.minX)/i.cell)),o=Math.max(0,Math.min(i.rows-1.001,(n-i.minZ)/i.cell)),s=a|0,c=o|0,l=a-s,u=o-c,d=c*i.cols+s;return(r(d)*(1-l)+r(d+1)*l)*(1-u)+(r(d+i.cols)*(1-l)+r(d+i.cols+1)*l)*u}pick(e,t){let n=this.near;if(n){let r=n.def;if(e>r.minX+8&&t>r.minZ+8&&e<r.minX+(r.cols-2)*r.cell&&t<r.minZ+(r.rows-2)*r.cell)return n}return this.far}sdfAt(e,t){let n=this.pick(e,t);if(!n)return 1500;let r=this.bil(n,e,t,e=>n.sdf[e])*n.def.sdfScale;if(n===this.near&&Math.abs(r)>124&&this.far){let n=this.far;return this.bil(n,e,t,e=>n.sdf[e])*n.def.sdfScale}return r}auxAt(e,t,n){let r=this.pick(e,t);return r?this.bil(r,e,t,e=>r.aux[e*4+n])/255:+(n===1)}},V=`
uniform sampler2D uNearSdf, uNearAux, uFarSdf, uFarAux, uHeight, uNoise;
uniform vec4 uNearRect, uFarRect, uHeightRect; // minX, minZ, 1/w, 1/h  (texel centres at grid nodes)
uniform float uHasFields, uHasHeight;
// the GPU's own bilinear filter only has 8 bits of sub-texel precision: 3 cm terraces on an 8 m grid. Filter by hand near the shore.
float fine(sampler2D t, vec2 u){ vec2 sz = vec2(textureSize(t, 0)), q = u * sz - .5, i = floor(q), f = q - i; ivec2 m = ivec2(sz) - 1, a = clamp(ivec2(i), ivec2(0), m), b = clamp(ivec2(i) + 1, ivec2(0), m);
  return mix(mix(texelFetch(t, a, 0).r, texelFetch(t, ivec2(b.x, a.y), 0).r, f.x), mix(texelFetch(t, ivec2(a.x, b.y), 0).r, texelFetch(t, b, 0).r, f.x), f.y); }
// signed coast distance (+ water), structure distance (m), shelter, hard shore
vec4 shoreInfo(vec2 p){
  if (uHasFields < 0.5) return vec4(1000., 32., 1., 0.);
  vec2 un = (p - uNearRect.xy) * uNearRect.zw, uf = (p - uFarRect.xy) * uFarRect.zw;
  vec2 e = min(un, 1. - un); float k = smoothstep(0., .01, min(e.x, e.y));
  float fs = textureLod(uFarSdf, uf, 0.).r;
  vec3 fa = textureLod(uFarAux, uf, 0.).rgb;
  if (k > 0.) {
    float ns = textureLod(uNearSdf, un, 0.).r; if (abs(ns) < 50.) ns = fine(uNearSdf, un);
    float kk = k * (1. - smoothstep(110., 126., abs(ns)));
    fs = mix(fs, ns, kk); fa = mix(fa, textureLod(uNearAux, un, 0.).rgb, k);
  }
  vec2 o = abs(uf - .5); if (max(o.x, o.y) > .5) { fs = fs > 0. ? 1500. : fs; fa = vec3(1., 1., 0.); }
  return vec4(fs, fa.r * fa.r * 32., fa.g, fa.b);
}
float groundAt(vec2 p){
  if (uHasHeight < 0.5) return -30.;
  vec2 u = (p - uHeightRect.xy) * uHeightRect.zw; vec2 o = abs(u - .5);
  if (max(o.x, o.y) > .5) return -30.;
  float h = textureLod(uHeight, u, 0.).r; return abs(h) < 2.5 ? fine(uHeight, u) : h;
}`;function H(e){return new k(e.minX-e.cell/2,e.minZ-e.cell/2,1/(e.cols*e.cell),1/(e.rows*e.cell))}var ne=[];function re(e=64){let t=[],n=[],r=[],i=e/2,a=e/4;for(let o=0;o<10;o++){let s=t.length/3;ne[o]=r.length;for(let r=0;r<=e;r++)for(let a=0;a<=e;a++)t.push(a-i,0,r-i),n.push(o);for(let t=0;t<e;t++)for(let n=0;n<e;n++){if(o>0&&n>=i-a+2&&n<i+a-2&&t>=i-a+2&&t<i+a-2)continue;let c=s+t*(e+1)+n,l=c+1,u=c+e+1,d=u+1;n+t&1?r.push(c,u,l,l,u,d):r.push(c,u,d,c,d,l)}}let o=t.length/3;for(let e of[1,0])for(let r=0;r<4;r++)for(let a=0;a<14;a++){let o=a/14*2-1,s=[[o,-1],[1,o],[-o,1],[-1,-o]][r];t.push(s[0]*i,0,s[1]*i),n.push(e?9:10)}for(let e=0;e<56;e++){let t=o+e,n=o+(e+1)%56,i=t+56,a=n+56;r.push(t,n,i,n,a,i)}let s=new w;return s.setAttribute(`position`,new d(t,3)),s.setAttribute(`aLevel`,new d(n,1)),s.setIndex(r),s}var U=48,W=Math.PI*2,ie=class{dist=new Float32Array(U).fill(0);version=0;x=1/0;y=0;z=0;next=U;ground;coast;constructor(e,t){this.ground=e,this.coast=t}reset(){this.x=1/0}update(e){let t=Math.hypot(e.x-this.x,e.z-this.z)+Math.abs(e.y-this.y)*4;if(t>12&&this.next>=U){if(this.x=e.x,this.y=e.y,this.z=e.z,this.next=0,!(t<80))for(;this.next<U;)this.ray(this.next++)}else if(this.next<U)for(let e=0;e<8&&this.next<U;e++)this.ray(this.next++);else return;this.version++}ray(e){let t=e/U*W,n=Math.cos(t),r=Math.sin(t),i=Math.max(this.y,.5),a=-1/0,o=1/0;for(let e=2;e<26e3;e+=Math.max(6,e*.05)){let t=this.x+n*e,s=this.z+r*e;if(this.coast(t,s)>-8){if(-i/e>=a){o=e;break}}else{let n=(this.ground(t,s)-1-i)/e;n>a&&(a=n)}}this.dist[e]=o}seen(e,t,n){let r=e-this.x,i=t-this.z,a=Math.hypot(r,i);if(!(a<1e9)||a<n*1.3+40)return!0;let o=Math.atan2(i,r)/W*U,s=Math.asin(Math.min(1,n/a))/W*U+1;for(let e=Math.floor(o-s);e<=Math.ceil(o+s);e++)if(this.dist[(e%U+U)%U]*.8<a+n+60)return!0;return!1}nearestInView(e){let t=e.matrixWorld.elements,n=-t[8],r=-t[9],i=-t[10],a=Math.hypot(n,i),o=Math.tan(e.fov*Math.PI/360),s=Math.abs(Math.atan2(r,a))+Math.atan(o),c=1/0,l=s>1.1,u=Math.atan2(i,n),d=Math.atan(o*e.aspect/Math.cos(Math.min(1.1,s)))+1.6*W/U;for(let e=0;e<U;e++){let t=e/U*W-u;t-=Math.round(t/W)*W,(l||Math.abs(t)<d)&&this.dist[e]<c&&(c=this.dist[e])}return c}},G=`
uniform sampler2D uRipA, uRipB;
uniform vec2 uRipSize; uniform vec2 uWindDir; uniform float uRipple; uniform float uTime, uNight;
uniform vec3 uSunDir, uSunColor, uAmbientColor;
uniform vec3 uDeep, uMid, uShallow;
#ifndef HAS_SKY
vec3 atmoSky(vec3 d){
  vec3 zen = uAmbientColor * vec3(.42, .72, 1.12), hor = uAmbientColor * vec3(1.25, 1.2, 1.1) + uSunColor * .06;
  float m = max(dot(d, uSunDir), 0.);
  return mix(hor, zen, pow(clamp(d.y, 0., 1.), .5)) + uSunColor * (.10 * pow(m, 6.) + .35 * pow(m, 60.));
}
#endif
// slopes of the fine ripples: xy mean slope, z = unresolved variance
vec3 ripples(vec2 p, float amp){
  vec2 w = uWindDir; mat2 R = mat2(w.x, -w.y, w.y, w.x);           // world -> wind space
  vec2 q = R * p;
  vec4 a = texture2D(uRipA, q / uRipSize.x);
  mat2 T = mat2(.866, .5, -.5, .866);
  vec4 b = texture2D(uRipB, T * q / uRipSize.y);
  mat2 T2 = mat2(.927, -.375, .375, .927);
  vec4 c = texture2D(uRipA, T2 * q / (uRipSize.x * 4.3) + .37);
  vec2 s = a.xy * .62 + (b.xy * T) * .60 + (c.xy * T2) * .34;
  float v = .384 * max(0., a.w - dot(a.xy, a.xy)) + .36 * max(0., b.w - dot(b.xy, b.xy)) + .115 * max(0., c.w - dot(c.xy, c.xy));
  return vec3((s * R) * amp, v * amp * amp);
}
float fresnelRough(float c, float var){ float s = sqrt(var); return .02 + .98 * pow(1. - c, 5. * exp(-2.69 * s)) / (1. + 22.7 * pow(s, 1.5)); }
// sun / moon glitter through a gaussian slope distribution (Cox–Munk style)
vec3 glitter(vec3 V, vec2 slope, float var, vec3 L){
  if (L.y < -.03) return vec3(0.);
  vec3 H = normalize(V + L); float hy = max(H.y, 1e-3);
  vec2 d = -H.xz / hy - slope;                                      // slope needed minus slope we have
  float p = exp(-dot(d, d) / (2. * var)) / (6.2832 * var);
  float F = .02 + .98 * pow(1. - max(dot(V, H), 0.), 5.);
  float cv = max(V.y, .04) + .12 * sqrt(var);
  return uSunColor * (p * F / (4. * cv * hy * hy * hy * hy)) * smoothstep(-.03, .02, L.y);
}
// long reflections of ship lights, buoys and the lighthouse
#define NLAMP 10
uniform vec4 uLampPos[NLAMP]; uniform vec3 uLampCol[NLAMP];
vec3 lampGlitter(vec3 V, vec2 slope, float var){
  vec3 o = vec3(0.); if (uNight < .02) return o;
  for (int i = 0; i < NLAMP; i++) { if (uLampPos[i].w < .5) continue;
    vec3 D = uLampPos[i].xyz - vW; float d2 = dot(D, D); vec3 L = D * inversesqrt(d2); vec3 H = normalize(V + L); float hy = max(H.y, 1e-3);
    vec2 d = -H.xz / hy - slope; float p = exp(-dot(d, d) / (2. * var)) / (6.2832 * var), F = .02 + .98 * pow(1. - max(dot(V, H), 0.), 5.);
    o += uLampCol[i] * min(p * F / (4. * (max(V.y, .04) + .1 * sqrt(var)) * hy * hy * hy * hy), 60.) * 90. / (d2 + 4000.) ; }
  return min(o, vec3(6.));
}`,ae={kuyalnik:[0x9a8791,0xc9aca4,.35,2.6],khadzhibey:[5007974,9280128,.75,1.3],liman:[4156528,8626316,.75,1.1],pond:[3362879,6978130,.3,1.5],tank:[4868664,6972488,.12,6]},oe=class{mesh=null;bodies=[];grid=new Map;async load(){let e=await _(`data/sea/water.json`);this.bodies=e?.bodies??[]}build(e,n,r){let i=e.terrain,a=new Map;for(let e of i.waterBodies??[])a.set(String(e.id),e.level);let o=[],s=[],c=[],l=[],u=[],f=new t;this.grid.clear();for(let t of this.bodies){let n=a.get(t.id.split(`_`)[0])??a.get(t.id);if(n===void 0){let r=1/0;for(let n=0;n<t.ring.length;n+=2)r=Math.min(r,e.terrain.heightAt(t.ring[n],t.ring[n+1]));n=r===1/0?0:r-.15}t.level=n,t.b=P(t.ring);let r=t.ring.slice(),i=[];for(let e of t.holes)i.push(r.length/2),r.push(...e);let d=o.length/3,p=ae[t.kind]??ae.pond;for(let e=0;e<r.length;e+=2)o.push(r[e],n,r[e+1]),f.set(p[0]),s.push(f.r,f.g,f.b),f.set(p[1]),c.push(f.r,f.g,f.b),l.push(p[2],p[3]);let Z=N(r,i);t.tri=[];for(let e=0;e<Z.length;e+=3)t.tri.push(d+Z[e],d+Z[e+2],d+Z[e+1]);for(let e of t.tri)u.push(e);for(let e=Math.floor(t.b.minZ/512);e<=Math.floor(t.b.maxZ/512);e++)for(let n=Math.floor(t.b.minX/512);n<=Math.floor(t.b.maxX/512);n++){let r=n+`_`+e,i=this.grid.get(r);i||this.grid.set(r,i=[]),i.push(t)}}if(!o.length)return null;let p=new w;return p.setAttribute(`position`,new d(o,3)),p.setAttribute(`aDeep`,new d(s,3)),p.setAttribute(`aShal`,new d(c,3)),p.setAttribute(`aPar`,new d(l,2)),p.setIndex(u),this.mesh?.geometry.dispose(),this.mesh?.removeFromParent(),this.mesh=new O(p,r??function(e,t){let n=e.use(`sky`),r=!!(n&&n.glsl);return e.gfx.prepMaterial(new y({name:`inland-water`,fog:!0,transparent:!0,depthWrite:!0,blending:5,blendSrc:201,blendDst:205,premultipliedAlpha:!0,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2,defines:r?{HAS_SKY:1}:{},uniforms:Object.assign(x.clone(g.fog),r?n.uniforms:{},t),vertexShader:`
      #include <common>
      #include <fog_pars_vertex>
      attribute vec3 aDeep, aShal; attribute vec2 aPar; varying vec3 vW, vDeep, vShal; varying vec2 vPar;
      void main(){ vW = position; vDeep = aDeep; vShal = aShal; vPar = aPar; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition; vec3 transformed = position; vec4 worldPosition = vec4(position, 1.);
        #include <fog_vertex>
      }`,fragmentShader:`
      #include <common>
      #include <fog_pars_fragment>
      varying vec3 vW, vDeep, vShal; varying vec2 vPar;
      ${r?n.glsl:``}
      ${V}
      ${G}
      void main(){
        vec2 p = vW.xz; vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
        float dep = max(vW.y - groundAt(p), 0.);
        float n1 = texture2D(uNoise, p * .0009 + uWindDir * uTime * .0005).b, n2 = texture2D(uNoise, p * .006 - uWindDir * uTime * .002).b;
        vec3 rp = ripples(p, uRipple * vPar.x * mix(.35, 1.4, smoothstep(.3, .7, n1 * .6 + n2 * .4)));
        vec3 N = normalize(vec3(-rp.x, 1., -rp.y)); float ndv = max(dot(N, V), 0.), F = fresnelRough(ndv, rp.z + .0004);
        vec3 R = reflect(-V, N); R.y = abs(R.y); R = normalize(R + vec3(0., .5 * sqrt(rp.z) + .015, 0.));
        vec3 light = (uSunColor * max(uSunDir.y, 0.) * .9 + uAmbientColor * 1.05) * RECIPROCAL_PI;
        vec3 col = mix(vShal, vDeep, smoothstep(.1, 1.8, dep)) * light * (.85 + .3 * n2);
        float T = exp(-dep * vPar.y * 1.4), a = 1. - (1. - F) * T;
        vec3 rgb = atmoSky(R) * F + (1. - F) * (1. - T) * col + min(glitter(V, rp.xy, rp.z + .0005, uSunDir), vec3(16.));
        float edge = smoothstep(0., .06, dep); rgb *= edge; a *= edge;
        if (a < .004) discard;
        gl_FragColor = vec4(rgb / max(a, .05), 1.);
        #include <fog_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * max(a, .05), a);
      }`}))}(e,n)),this.mesh.name=`inland-water`,this.mesh.renderOrder=4,this.mesh.frustumCulled=!1,this.mesh.matrixAutoUpdate=!1,this.lx=1/0,this.mesh}lx=1/0;ly=0;lz=0;cull(e,t){let n=this.mesh;if(!n||Math.hypot(e.x-this.lx,e.z-this.lz)+6*Math.abs(e.y-this.ly)<60)return;this.lx=e.x,this.ly=e.y,this.lz=e.z;let r=n.geometry.index,i=r.array,a=0,o=Math.max(0,e.y-t);for(let t of this.bodies){let n=t.b;if(n&&t.tri&&!(Math.hypot(Math.max(n.minX-e.x,0,e.x-n.maxX),Math.max(n.minZ-e.z,0,e.z-n.maxZ))>500+o*30+Math.sqrt(t.area)*1.2))for(let e of t.tri)i[a++]=e}n.visible=a>0,n.geometry.setDrawRange(0,a),a&&(r.clearUpdateRanges(),r.addUpdateRange(0,a),r.needsUpdate=!0)}bodyAt(e,t){for(let n of this.grid.get(Math.floor(e/512)+`_`+Math.floor(t/512))??[]){let r=n.b;if(!(e<r.minX||e>r.maxX||t<r.minZ||t>r.maxZ)&&F(e,t,n.ring)&&!n.holes.some(n=>F(e,t,n)))return n}return null}},K=9.81,q=[{L:47,dir:292,calm:.03,breeze:.125,storm:.62},{L:33,dir:306,calm:.018,breeze:.09,storm:.42},{L:22.5,dir:274,calm:.01,breeze:.066,storm:.27}],J=[{L:14.3,dir:18,calm:.004,breeze:.048,storm:.17},{L:9.9,dir:-24,calm:.003,breeze:.036,storm:.12},{L:7.1,dir:36,calm:.002,breeze:.021,storm:.08},{L:5.3,dir:-8,calm:.0016,breeze:.017,storm:.055},{L:3.9,dir:-47,calm:.0012,breeze:.012,storm:.036},{L:2.9,dir:27,calm:.001,breeze:.009,storm:.025}],Y=q.length+J.length,se=class{a=[];b=[];constructor(){let e=I(77);for(let t=0;t<Y;t++)this.a.push(new k),this.b.push(new k(0,0,e()*6.283,+(t<q.length)));this.set(.35,300)}set(e,t){for(let n=0;n<Y;n++){let r=n<q.length,i=r?q[n]:J[n-q.length],a=(r?i.dir:t+i.dir)*Math.PI/180,o=2*Math.PI/i.L,s=e<.35?i.calm+(i.breeze-i.calm)*(e/.35):i.breeze+(i.storm-i.breeze)*((e-.35)/.65);this.a[n].set(Math.sin(a),-Math.cos(a),o,Math.sqrt(K*o)),this.b[n].x=s,this.b[n].y=Math.min(.95,.75/Math.max(.2,o*s*Y*.8))}}eval(e,t,n,r,i,a){a.h=a.dx=a.dz=a.nx=a.nz=0;for(let o=0;o<Y;o++){let s=this.a[o],c=this.b[o],l=c.x*(c.w>.5?r:i),u=(s.x*e+s.y*t)*s.z-s.w*n+c.z,d=Math.sin(u),f=Math.cos(u);a.h+=l*d,a.dx+=s.x*l*c.y*f,a.dz+=s.y*l*c.y*f,a.nx-=s.x*s.z*l*f,a.nz-=s.y*s.z*l*f}}},ce=`
#define NW ${Y}
uniform vec4 uWaveA[NW]; uniform vec4 uWaveB[NW];
uniform float uState;
// displacement; cell = vertex spacing (waves shorter than ~3 cells are left to the normals)
vec3 swell(vec2 p, float t, vec2 amp, float cell){
  vec3 d = vec3(0.);
  for (int i = 0; i < NW; i++) { vec4 a = uWaveA[i], b = uWaveB[i];
    float A = b.x * mix(amp.y, amp.x, b.w) * smoothstep(1.6, 3.6, 6.2832 / a.z / cell);
    float ph = dot(a.xy, p) * a.z - a.w * t + b.z;
    d.y += A * sin(ph); d.xz += a.xy * (A * b.y * cos(ph)); }
  return d;
}
// xy = slope, z = height, w = variance of slopes that are too fine for this pixel
vec4 swellSlope(vec2 p, float t, vec2 amp, float fw){
  vec4 o = vec4(0.);
  for (int i = 0; i < NW; i++) { vec4 a = uWaveA[i], b = uWaveB[i];
    float A = b.x * mix(amp.y, amp.x, b.w), ph = dot(a.xy, p) * a.z - a.w * t + b.z;
    float L = 6.2832 / a.z, w = 1. - smoothstep(.15, .5, fw / L), s = a.z * A;
    // sharpened crests: second harmonic
    float c = cos(ph); o.xy += a.xy * (s * w * (c - .55 * s * b.y * 4. * cos(2. * ph)));
    o.z += A * sin(ph) * w; o.w += .5 * s * s * (1. - w * w); }
  return o;
}`,X=36,le=class{rt;size;scene=new tt;cam=new s(-1,1,1,-1,0,1);mat;constructor(e,t,n,i,o){this.size=e,this.rt=new r(t,t,{type:Z,format:a,wrapS:p,wrapT:p,minFilter:S,magFilter:T,generateMipmaps:!0,depthBuffer:!1,anisotropy:8});let s=I(o),c=[],u=[],d=0;for(let t=0;t<X;t++){let r=n*(i/n)**+((t+s()*.9)/X),a=(s()+s()+s()-1.5)*1.75,o=Math.round(Math.cos(a)*e/r),l=Math.round(Math.sin(a)*e/r);!o&&!l&&(o=1);let f=2*Math.PI*Math.hypot(o,l)/e,p=r**.18*(.7+.6*s());d+=p*p*.5,c.push(new k(o,l,Math.sqrt(K*f+73e-6*f*f*f),s()*6.283)),u.push(new A(p,f))}for(let e of u)e.x/=Math.sqrt(d);this.mat=new y({uniforms:{t:{value:0},w:{value:c},p:{value:u}},depthTest:!1,depthWrite:!1,vertexShader:`varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }`,fragmentShader:`varying vec2 u; uniform float t; uniform vec4 w[${X}]; uniform vec2 p[${X}];
        void main(){ vec2 s = vec2(0.); float h = 0.;
          for (int i = 0; i < ${X}; i++) { float ph = 6.2831853 * dot(w[i].xy, u) - w[i].z * t + w[i].w; float c = cos(ph); s += normalize(w[i].xy) * (p[i].x * (c - .35 * cos(2. * ph))); h += p[i].x / p[i].y * sin(ph); }
          gl_FragColor = vec4(s, h, dot(s, s)); }`}),this.scene.add(new O(new l(2,2),this.mat))}render(e,t){this.mat.uniforms.t.value=t%3600;let n=e.getRenderTarget(),r=e.shadowMap.autoUpdate,i=e.autoClear;e.shadowMap.autoUpdate=!1,e.autoClear=!1,e.setRenderTarget(this.rt),e.render(this.scene,this.cam),e.setRenderTarget(n),e.shadowMap.autoUpdate=r,e.autoClear=i}dispose(){this.rt.dispose(),this.mat.dispose()}},m=`
uniform float uSurf;
// phase grows seaward and with time, crest at fract = 0
vec2 surfS(vec2 p, float d){
  float n = textureLod(uNoise, p * .0021, 0.).b, n2 = textureLod(uNoise, p * .011 + .3, 0.).b;
  float s = 2.6 * log(1. + max(d, 0.) / 17.) + uTimeS * .155 + n * 5. + n2 * .55, id = floor(s); return vec2(s - id, id);
}
float surfK(vec2 p, float id){ id = mod(id, 64.); return .35 + 1.3 * smoothstep(.3, .68, textureLod(uNoise, p * .0065 + id * vec2(.137, .313), 0.).b); }
// (fract, strength of the crest behind the point, strength of the crest in front)
vec3 surfPhase(vec2 p, float d){ vec2 s = surfS(p, d); return vec3(s.x, surfK(p, s.y), surfK(p, s.y + 1.)); }
// x = height added by the breaker, y = foam behind the crest, z = still-water line height on the sand (run-up)
vec3 surf(vec2 p, float d, float shelter, float hard){
  float amp = uSurf * (.35 + .65 * smoothstep(.02, .5, shelter)) * (1. - smoothstep(.1, .5, hard));
  if (d > 60. || amp < .001) return vec3(0.);
  vec3 q = surfPhase(p, d);
  float f = q.x, grow = smoothstep(52., 13., d) * (.12 + .88 * smoothstep(-1., 6., d));
  float h = amp * grow * (q.y * exp(-f * 7.) + q.z * exp(-(1. - f) * 20.));
  float bb = smoothstep(15., 8.5, d + (q.y - 1.) * -5.), bf = smoothstep(15., 8.5, d + (q.z - 1.) * -5.);
  float foam = bb * q.y * exp(-f * 3.4) + bf * q.z * exp(-(1. - f) * 22.) + smoothstep(22., 12., d) * smoothstep(1.05, 1.6, q.z) * exp(-(1. - f) * 34.);
  vec3 q0 = surfPhase(p, 0.);
  float up = smoothstep(0., .22, q0.x) * (1. - smoothstep(.2, 1., q0.x));
  return vec3(h, foam * smoothstep(0., .02, amp), amp * (.10 + 1.15 * q0.y * up));
}`;function ue(e,t){let n=e.use(`sky`),r=!!(n&&n.glsl),i=new y({name:`sea`,fog:!0,transparent:!0,depthWrite:!0,side:2,premultipliedAlpha:!0,blending:5,blendSrc:201,blendDst:205,blendEquation:100,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2,defines:r?{HAS_SKY:1}:{},uniforms:Object.assign(x.clone(g.fog),r?n.uniforms:{},t),vertexShader:`
      #include <common>
      #include <fog_pars_vertex>
      attribute float aLevel;
      uniform vec2 uOrigin[10]; uniform float uCell0, uFarExtent, uTimeS; uniform float uDrape;
      ${V}
      ${ce}
      ${m}
      varying vec3 vW; varying vec2 vP; varying vec4 vInner; varying float vLvl;
      void main(){
        float cell = uCell0 * exp2(aLevel);
        vec2 g = position.xz; vec2 org;
        vInner = vec4(9.);
        vec2 p;
        if (aLevel > 10. - .5) { org = uOrigin[9]; p = org + g / 32. * uFarExtent; cell = 4096.; }
        else {
          int l = int(aLevel + .5); org = uOrigin[l];
          float m = smoothstep(.72, .94, max(abs(g.x), abs(g.y)) / 32.);
          vec2 odd = fract(g * .5) * 2.;                       // geomorph to the coarser grid at the rim
          p = org + (g - odd * m * sign(g + .001)) * cell;
          cell *= 1. + m;
          if (l > 0) vInner.xy = (p - uOrigin[l - 1]) / (16. * cell / (1. + m));
        }
        float camD = distance(p, cameraPosition.xz);
        vec4 sh = shoreInfo(p);
        float gr = groundAt(p);
        float open = smoothstep(.0, .75, sh.z);
        float shoal = smoothstep(-.1, 2.2, max(-gr, sh.w * 6.));
        vec2 amp = vec2(mix(.07, 1., open), mix(.3, 1., open)) * mix(.12, 1., shoal);
        vec3 d = swell(p, uTimeS, amp, cell);
        float lvl = d.y;
        vec3 sf = cell < 9. ? surf(p, sh.x, sh.z, sh.w) : vec3(0.);
        lvl += sf.x * smoothstep(9., 3., cell);
        float beachy = 1. - smoothstep(.1, .5, sh.w);
        float edge = smoothstep(5., 0., sh.x) * beachy;
        lvl = mix(lvl, sf.z, edge);
        float y = lvl;
        // drape a thin film over the wet sand so the waterline has no hard edge
        if (uDrape > .5 && beachy > .01 && sh.x < 14. && cell < 5.) {
          float lift = .04 + camD * .0013; // continuous across grid levels, or the rings show as lines on the sand
          // and lie down flat where it dries out: a raised edge would catch ambient occlusion
          float wh = .05 + uSurf * 1.9; lift = mix(.002, lift, smoothstep(wh, wh * .3, gr) * smoothstep(-15., -9., sh.x) * smoothstep(-2., 1., sh.x + 12. * beachy));
          y = max(y, min(gr + lift, .75));
        }
        vec3 w = vec3(p.x + d.x, y, p.y + d.z);
        vP = p; vW = w; vLvl = lvl;
        vec4 mvPosition = viewMatrix * vec4(w, 1.);
        gl_Position = projectionMatrix * mvPosition;
        vec3 transformed = w; vec4 worldPosition = vec4(w, 1.);
        #include <fog_vertex>
      }`,fragmentShader:`
      #include <common>
      #include <fog_pars_fragment>
      varying vec3 vW; varying vec2 vP; varying vec4 vInner; varying float vLvl;
      uniform float uTimeS, uWhitecap, uClarity;
      ${r?n.glsl:``}
      ${V}
      ${ce}
      ${G}
      ${m}
      // threshold the lace texture by a strength 0..1
      float lace(float s, float tex){ s = clamp(s, 0., 1.); return smoothstep(.98 - s * .85, 1.34 - s * .66, tex) * min(1., s * 5.); }
      void main(){
        if (max(abs(vInner.x), abs(vInner.y)) < .9985) discard;
        vec2 p = vP;
        vec4 sh = shoreInfo(p);
        float hard = sh.w, beachy = 1. - smoothstep(.1, .5, hard);
        float cut = mix(-15., -1.6, smoothstep(.05, .3, hard));
        if (sh.x < cut - 1.) discard; // a margin: discarding exactly at the edge breaks the derivatives of the neighbours
        float rim = smoothstep(cut, cut + mix(4., .5, smoothstep(.05, .3, hard)), sh.x);
        vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
        bool below = V.y < 0.;
        float fw = max(length(dFdx(p)), length(dFdy(p)));
        float gr = groundAt(p);
        float open = smoothstep(.0, .75, sh.z);

        // depth of the water column. The 8 m ground grid is smoothed out by the coast distance further offshore.
        float dep = vLvl - gr;
        dep = max(dep, smoothstep(6., 220., sh.x) * 9.);
        dep = mix(dep, max(dep, 5.), smoothstep(.62, .95, hard));
        vec2 bx = smoothstep(vec2(-1300., -3300.), vec2(-1000., -3000.), p) * (1. - smoothstep(vec2(1850., 760.), vec2(2250., 1000.), p));
        dep = max(dep, 8.5 * bx.x * bx.y * smoothstep(-1., 5., sh.x)); // the harbour is dredged
        float shoal = smoothstep(-.1, 2.2, dep);

        // ── surface slope
        vec2 amp = vec2(mix(.07, 1., open), mix(.3, 1., open)) * mix(.12, 1., shoal);
        vec4 sw = swellSlope(p, uTimeS, amp, fw);
        // wind patches: broad cat's paws where the surface is rough next to slicks that mirror the sky
        float g1 = texture2D(uNoise, p * .00061 + uWindDir * uTimeS * .00035).b, g2 = texture2D(uNoise, p * .0047 - uWindDir * uTimeS * .0016).b;
        float gust = mix(.55, 1.4, smoothstep(.3, .68, g1 * .62 + g2 * .38));
        float slick = smoothstep(.56, .66, texture2D(uNoise, mat2(.8,.6,-.6,.8) * p * vec2(.00033, .0012) + 3.1).b);
        gust *= 1. - .55 * slick;
        vec3 rp = ripples(p, uRipple * gust * mix(.7, 1., open) * mix(.35, 1., shoal));
        // swell is shaded a little steeper than it is, or it vanishes under the sky
        vec2 slope = sw.xy * mix(1.25, 1.7, smoothstep(60., 900., dist)) + rp.xy; float var = sw.w + rp.z;

        // ── surf
        vec3 sf = surf(p, sh.x, sh.z, hard);
        float eps = .35;
        if (sh.x < 55. && sf.x > .002 && fw < 2.) {
          vec2 gd = vec2(dFdx(sf.x), dFdy(sf.x)); // screen-space gradient -> world slope
          vec2 dx = dFdx(p), dy = dFdy(p); float det = dx.x * dy.y - dx.y * dy.x;
          if (abs(det) > 1e-9) { vec2 gs = vec2(gd.x * dy.y - gd.y * dx.y, gd.y * dx.x - gd.x * dy.x) / det; slope += clamp(gs, -.7, .7) * .8 * smoothstep(.01, .06, abs(det) / (fw * fw)); }
        }
        float sl = length(slope); if (sl > .75) slope *= .75 / sl;
        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
        if (below) N = -N;
        float ndv = max(dot(N, V), .0);

        // ── reflection
        float F = fresnelRough(ndv, var + .0004);
        vec3 R = reflect(-V, N); if (!below) { R.y = abs(R.y); R = normalize(R + vec3(0., (.55 + 1.35 * smoothstep(40., 700., dist)) * sqrt(var) + .012, 0.)); }
        // unresolved ripples smear the mirrored clouds: average a small fan of directions
        vec3 refl = atmoSky(R); float sg = sqrt(var) * 1.7;
        if (!below && sg > .05) { vec3 sd = normalize(vec3(-V.z, 0., V.x) + 1e-4) * sg * 1.3; refl += atmoSky(normalize(R + sd + vec3(0., .6 * sg, 0.))); refl *= .5; }
        // far off, wave faces turned to us mirror the higher sky: keeps cloud images from lying on the water like ice floes
        float hi = .72 * smoothstep(60., 700., dist); if (!below && hi > .01) refl = mix(refl, atmoSky(normalize(vec3(-V.x, .42 + .5 * (slope.x * V.x + slope.y * V.z), -V.z))), hi);

        // ── body colour
        vec3 light = (uSunColor * max(uSunDir.y, 0.) * .9 + uAmbientColor * 1.05) * RECIPROCAL_PI;
        float dd = max(dep, 0.);
        vec3 body = mix(uShallow, uMid, smoothstep(.6, 4.2, dd));
        body = mix(body, uDeep, smoothstep(4., 11., dd));
        float patchy = texture2D(uNoise, p * .0019 + 7.7).b * .65 + g1 * .35;
        body *= .82 + .42 * patchy;
        vec3 col = body * light;
        // light glowing through the backs of the waves
        float back = pow(max(dot(V, -normalize(vec3(uSunDir.x, uSunDir.y * .3, uSunDir.z))), 0.), 3.);
        float crest = smoothstep(.0, .22, sw.z + sf.x * 1.5) ;
        float thru = (.25 + .75 * back) * crest * (.4 + 1.6 * clamp(sf.x * 5., 0., 1.)) + .5 * back * smoothstep(.1, .5, sl);
        col += uShallow * vec3(.55, 1.05, .9) * (uSunColor * .32 + uAmbientColor * .1) * thru * RECIPROCAL_PI;

        col *= 1. - .72 * uNight;
        // ── seeing the bottom
        float path = dd * (1. + .6 * (1. - V.y));
        float T = exp(-path * uClarity);
        // caustics, only in sunlit shallows close by
        float cz = 0.;
        if (dd < 3.5 && dist < 220. && beachy > 0.) {
          vec2 cp = p + slope * dd * 1.4;
          float c1 = texture2D(uNoise, cp * .31 + uTimeS * vec2(.021, .015)).g, c2 = texture2D(uNoise, cp * .27 + 0.4 - uTimeS * vec2(.018, .024)).g;
          cz = min(c1, c2) * smoothstep(.04, .4, dd) * exp(-dd * .8) * smoothstep(220., 60., dist);
        }

        // ── foam
        float bub = mix(texture2D(uNoise, p * .37).a, texture2D(uNoise, p * 1.13 + .3).a, .6), web = texture2D(uNoise, p * .082 + uTimeS * .0035 + slope * .05).r, web2 = texture2D(uNoise, p * .21 - uTimeS * .006).r;
        float tex = clamp(web * .62 + web2 * .55, 0., 1.);
        float fm = 0.;
        // breaking crests and trailing lace on the beach
        float sfoam = sf.y * smoothstep(-.5, 2., sh.x);
        fm = max(fm, lace(sfoam, tex + .12 * bub));
        // the lapping edge itself
        float col0 = vLvl - gr;
        float lap = beachy * smoothstep(.085, .03, col0) * smoothstep(-.012, .012, col0) * smoothstep(9., 2., sh.x);
        fm = max(fm, lace(lap * .92, .12 + tex * .62 + bub * .42) * (.45 + .55 * lap));
        // slop against piles, groynes, rocks, walls
        float st = min(sh.y, mix(40., max(sh.x, 0.) + .4, smoothstep(.25, .6, hard)));
        float slop = exp(-max(st - .5, 0.) * mix(1.5, .75, open)) * mix(.32, .95, open) * (.55 + .45 * uState * 2.);
        slop *= .62 + .38 * sin(uTimeS * 1.15 + g2 * 20. + dot(p, vec2(.13, .11)));
        fm = max(fm, lace(slop, tex + .1 * bub) * smoothstep(12., 2., st));
        // whitecaps when it blows
        float wc = uWhitecap * open * smoothstep(1.9, 0., (.42 - sw.z) / .22 + 2. * (.62 - g2));
        fm = max(fm, lace(wc * .8, tex));
        fm *= smoothstep(900., 250., dist) * .35 + .65;
        fm = clamp(fm * (.72 + .28 * smoothstep(.15, .7, bub + web2 * .5)), 0., 1.);
        vec3 foamCol = vec3(.90, .93, .90) * (uSunColor * max(.18, uSunDir.y * .85 + .15) + uAmbientColor * 1.1) * RECIPROCAL_PI * (1. - .62 * uNight);

        // ── compose, premultiplied
        vec3 spec = below ? vec3(0.) : glitter(V, slope, max(var, 0.) + .00045 + .0045 * uNight + .0012 * smoothstep(300., 3000., dist), uSunDir);
        spec = min(spec, vec3(24.));
        if (!below) spec += lampGlitter(V, slope, max(var, 0.) + .0012);
        float cover = smoothstep(-.004, .05, col0) ;
        cover = mix(1., cover, beachy * smoothstep(12., 4., sh.x));
        float a = 1. - (1. - F) * T;
        vec3 rgb = refl * F + (1. - F) * (1. - T) * col + spec * (1. - .85 * fm);
        rgb += cz * (1. - F) * uSunColor * max(uSunDir.y, 0.) * vec3(.50, .56, .44) * .26 * step(.0, -float(below) + .5);
        rgb = mix(rgb, foamCol, fm); a = mix(a, 1., fm);
        if (below) { // looking up from inside: window of light, dark mirror beyond it
          float win = smoothstep(.60, .74, abs(V.y)); vec3 up = atmoSky(normalize(vec3(-V.x, max(.05, -V.y), -V.z)));
          rgb = mix(uMid * light * .9, up * vec3(.72, .95, .92), win) + foamCol * fm * .3; a = 1.; cover = 1.;
        }
        // sand just left by a wave: dark, slightly mirroring film
        float wetH = .05 + uSurf * 1.9;
        float wet = beachy * smoothstep(wetH, wetH * .25, gr) * smoothstep(-15., -5., sh.x) * smoothstep(400., 120., dist);
        float drying = .55 + .45 * smoothstep(.0, .5, 1. - surfPhase(p, 0.).x);
        float Fw = fresnelRough(max(V.y, 0.), .01) * .75;
        vec3 wrgb = atmoSky(normalize(vec3(-V.x, V.y + .1, -V.z))) * Fw * wet * drying; float wa = wet * (.40 + .35 * Fw);
        rgb = mix(wrgb, rgb, cover); a = mix(wa, a, cover);
        rgb *= rim; a *= rim; if (a < .004) discard;
        // fog works on straight colour; our output is premultiplied
        gl_FragColor = vec4(rgb / max(a, .05), 1.);
        #include <fog_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * max(a, .05), a);
      }`});return e.gfx.prepMaterial(i)}var Q=28,$=1.5,de=.115,et=class{group=new f;mats=[];constructor(){let e=new E(1,32,20),t=e=>{let t=new u({color:2060152,side:1,transparent:!0,opacity:e,depthWrite:!1,fog:!1});return this.mats.push(t),t},r=new O(e,t(.97));r.scale.setScalar(43.5),r.renderOrder=50,r.frustumCulled=!1;let i=new D(e,t(de),Q),a=new n;for(let e=0;e<Q;e++)i.setMatrixAt(e,a.makeScale((Q-e)*$,(Q-e)*$,(Q-e)*$));i.renderOrder=51,i.frustumCulled=!1,this.group.name=`underwater`,this.group.add(r,i),this.group.visible=!1}update(e,t,n,r,i){if(this.group.visible=t>0,t<=0)return;this.group.position.copy(e.position);let a=Math.exp(-t*.16),o=(n.r*Math.max(0,i)+r.r)/Math.PI,s=(n.g*Math.max(0,i)+r.g)/Math.PI,c=(n.b*Math.max(0,i)+r.b)/Math.PI;for(let e of this.mats)e.color.setRGB(.045*o*a*2,.33*s*a*1.5,.36*c*a*1.5,b)}};function e(){let e=new te,n=new se,a=new oe,o,c,u,d,f,Z=.35,h=null,b=-1,g=NaN,x=!1,D=.5,E=Array.from({length:10},()=>new A),w=new A(-.8,-.6),j={h:0,dx:0,dz:0,nx:0,nz:0},M,N=(e,t,n)=>{let r=Math.max(0,Math.min(1,(n-e)/(t-e)));return r*r*(3-2*r)},P=(t,n)=>{let r=M.terrain;if(r.ready&&r.waterAt(t,n)===2){let e=a.bodyAt(t,n);return e?Math.max(0,e.level-r.heightAt(t,n)):0}let i=e.sdfAt(t,n);if(i<0)return 0;let o=r.ready?Math.max(0,-r.heightAt(t,n)):5;return e.auxAt(t,n,2)>.4?Math.max(o,4):Math.max(o,N(6,220,i)*9)},F=(t,r)=>{let i=N(0,.75,e.auxAt(t,r,1)),a=.12+.88*N(-.1,2.2,P(t,r)),o=(.07+.93*i)*a,s=(.3+.7*i)*a,c=f.uTimeS.value,l=t,u=r;for(let e=0;e<2;e++)n.eval(l,u,c,o,s,j),l=t-j.dx,u=r-j.dz;return n.eval(l,u,c,o,s,j),j},I=(t,n)=>e.far?e.sdfAt(t,n)>0:M.terrain.waterAt(t,n)===1,L=new ie((e,t)=>M.terrain.heightAt(e,t),(t,n)=>e.sdfAt(t,n)),R=!0,z=0,B={pos:Array.from({length:10},()=>new k),col:Array.from({length:10},()=>new v)},V={lamps:B,levelAt(e,t){if(I(e,t))return F(e,t).h;let n=a.bodyAt(e,t);return n?n.level:null},depthAt:P,waveNormalAt(e,t,n=new v){if(!I(e,t))return n.set(0,1,0);let r=F(e,t);return n.set(r.nx,1,r.nz).normalize()},coastDistance:(t,n)=>e.sdfAt(t,n),exposureAt:(t,n)=>e.auxAt(t,n,1),seen:(e,t,n=20)=>L.seen(e,t,n),get sightVersion(){return L.version},get inView(){return R},get state(){return Z},setState(e){h=e},get underwater(){return x}},U=null,W=e=>{if(!e.terrain.ready||!a.bodies.length)return;let t=a.build(e,f,U);t&&(U=t.material,e.scene.add(t))};async function G(e){let[t,n]=await Promise.all([_(`data/terrain/meta.json`),C(`data/terrain/height.bin`)]);t&&n&&(await new Promise(e=>setTimeout(e,0)),f.uHeight.value=ee(new Uint16Array(n),t.cols,t.rows,t.heightScale,t.heightOffset,!1),f.uHeightRect.value.copy(H(t)),f.uHasHeight.value=1,e.busy.count+=0)}return{name:`sea`,order:130,init(h){M=h;let b=h.gfx.uniforms,_=new i(new Uint8Array([255,255,0,255]),1,1);_.needsUpdate=!0;let g=e=>{let n=new t(e);return new v(n.r,n.g,n.b)},x=h.settings.quality===`low`?256:512;o=new le(23,x,3.1,.22,11),c=new le(6.1,x,.7,.05,23);let C=function(e){let t=new r(1024,1024,{wrapS:p,wrapT:p,minFilter:S,magFilter:T,generateMipmaps:!0,depthBuffer:!1,anisotropy:8}),n=new y({depthTest:!1,depthWrite:!1,vertexShader:`varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }`,fragmentShader:`varying vec2 u;
      vec2 h2(vec2 p, float n){ p = mod(p, n); vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float vn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h2(i,n).x,h2(i+vec2(1,0),n).x,f.x),mix(h2(i+vec2(0,1),n).x,h2(i+vec2(1,1),n).x,f.x),f.y); }
      float fbm(vec2 p, float n){ float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * vn(p, n); p *= 2.; n *= 2.; a *= .5; } return s; }
      vec2 vor(vec2 p, float n){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec2 g = vec2(x,y); vec2 o = h2(i+g,n); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(a, b); }
      void main(){
        vec2 w = vec2(fbm(u*6., 6.), fbm(u*6. + 3.7, 6.)) - .5;
        vec2 v1 = vor(u*12. + w*2.4, 12.), v2 = vor(u*29. + w*3., 29.), v3 = vor(u*71. + w*4., 71.);
        float web = 1. - smoothstep(0., .34, v1.y - v1.x); float web2 = 1. - smoothstep(0., .4, v2.y - v2.x); float web3 = 1. - smoothstep(0., .5, v3.y - v3.x);
        float blot = smoothstep(.35, .7, fbm(u*9. + 1.3, 9.));
        float foam = clamp(web * .55 * (.4 + blot) + web2 * .38 * (.3 + blot) + web3 * .22 + blot * .22, 0., 1.);
        vec2 c1 = vor(u*9. + w*3., 9.); float caust = pow(1. - smoothstep(0., .42, c1.y - c1.x), 2.2);
        vec2 b1 = vor(u*120., 120.); float bub = smoothstep(.75, .2, b1.x) * (.45 + .55 * web3);
        gl_FragColor = vec4(foam, caust, fbm(u*4., 4.), bub); }`}),i=new tt;i.add(new O(new l(2,2),n));let a=e.getRenderTarget(),o=e.shadowMap.autoUpdate;return e.shadowMap.autoUpdate=!1,e.setRenderTarget(t),e.render(i,new s(-1,1,1,-1,0,1)),e.setRenderTarget(a),e.shadowMap.autoUpdate=o,n.dispose(),t}(h.renderer);f={uTime:b.uTime,uTimeS:{value:0},uSunDir:b.uSunDir,uSunColor:b.uSunColor,uAmbientColor:b.uAmbientColor,uNight:b.uNight,uNearSdf:{value:_},uNearAux:{value:_},uFarSdf:{value:_},uFarAux:{value:_},uHeight:{value:_},uNoise:{value:C.texture},uNearRect:{value:new k},uFarRect:{value:new k},uHeightRect:{value:new k(0,0,1,1)},uHasFields:{value:0},uHasHeight:{value:0},uWaveA:{value:n.a},uWaveB:{value:n.b},uState:{value:Z},uSurf:{value:.16},uWhitecap:{value:0},uClarity:{value:.62},uRipA:{value:o.rt.texture},uRipB:{value:c.rt.texture},uRipSize:{value:new A(23,6.1)},uRipple:{value:.12},uWindDir:{value:w},uDeep:{value:g(1394511)},uMid:{value:g(2850693)},uShallow:{value:g(6735030)},uLampPos:{value:B.pos},uLampCol:{value:B.col},uOrigin:{value:E},uCell0:{value:D},uFarExtent:{value:38e3},uDrape:{value:1}};let j=re();u=new O(j,ue(h,f)),u.name=`sea`,u.frustumCulled=!1,u.matrixAutoUpdate=!1,u.renderOrder=5,h.scene.add(u),d=new et,h.scene.add(d.group),h.bus.on(`service:provided`,e=>{e.name===`sky`&&(u.material.dispose(),u.material=ue(h,f),U=null,W(h))}),h.busy.track((async()=>{await e.load()&&(f.uNearSdf.value=e.near.sdfTex,f.uNearAux.value=e.near.auxTex,f.uFarSdf.value=e.far.sdfTex,f.uFarAux.value=e.far.auxTex,f.uNearRect.value.copy(H(e.near.def)),f.uFarRect.value.copy(H(e.far.def)),f.uHasFields.value=1,L.reset()),await a.load(),W(h)})().catch(e=>console.error(`[sea] load`,e)),`sea`),h.busy.track(G(h).catch(e=>console.error(`[sea] ground`,e)),`sea-ground`),h.bus.on(`terrain:ready`,()=>{W(h),L.reset()}),h.provide(`sea`,V)},update(t,r){let i=r.use(`sky`),o=r.gfx.uniforms.uWind.value,s=Math.hypot(o.x,o.y),c=r.time.hours,l=.45+.75*Math.exp(-(((c-15.5)/4.6)**2)),p=i?.weather?.wind??4,_=h??Math.max(.02,Math.min(1,p<7?p/4*.33*l:.45+(p-7)/14));Z=b<0?_:Z+(_-Z)*Math.min(1,t*.25),s>.001&&(w.x+=(o.x/s-w.x)*Math.min(1,t*.2+ +(b<0)),w.y+=(o.y/s-w.y)*Math.min(1,t*.2+ +(b<0)),w.normalize());let v=Math.atan2(w.x,-w.y)*180/Math.PI;(Math.abs(Z-b)>.002||Math.abs(v-g)>1)&&(n.set(Z,v),b=Z,g=v),f.uState.value=Z,f.uTimeS.value=r.elapsed,f.uSurf.value=.07+.26*Math.min(1,Z*1.25),f.uWhitecap.value=Math.max(0,(Z-.3)*1.3),f.uRipple.value=.055+.2*Math.sqrt(Z);let y=r.camera.position,S=r.settings.quality===`low`?2:+(r.settings.quality===`medium`);D=.5*2**Math.max(S,Math.floor(Math.log2(Math.max(1,Math.abs(y.y)/14)))+S),f.uCell0.value=D;for(let e=0;e<10;e++){let t=D*2**e*2;E[e].set(Math.floor(y.x/t)*t,Math.floor(y.z/t)*t)}let C=0;if(e.far&&r.terrain.ready){L.update(y);let e=L.nearestInView(r.camera)*.8;if(R=e<1/0)for(;C<9&&16*D*2**(C+1)*1.6<e;)C++}else R=!0;u.visible=R,C!==z&&(z=C,u.geometry.setDrawRange(ne[C],1/0)),a.cull(y,r.terrain.ready?r.terrain.heightAt(y.x,y.z):0);let T=x,O=y.y<3?V.levelAt(y.x,y.z):null;x=O!==null&&y.y<O-.02,T!==x&&r.bus.emit(`sea:underwater`,{under:x}),d.update(r.camera,x?O-y.y+.01:0,r.gfx.uniforms.uSunColor.value,r.gfx.uniforms.uAmbientColor.value,r.gfx.uniforms.uSunDir.value.y)},lateUpdate(e,t){(R||a.mesh?.visible)&&(o.render(t.renderer,t.elapsed),c.render(t.renderer,t.elapsed))},dispose(){u?.geometry.dispose(),o?.dispose(),c?.dispose()}}}export{e as default};