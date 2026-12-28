// The swell: a short sum of Gerstner waves evaluated identically on CPU (floating things) and GPU (vertices + normals),
// plus two small animated ripple tiles (slopes, height, slope²) that carry everything shorter than ~3 m.
import * as THREE from 'three';
import { mulberry32 } from '@/shared/rng';

export const G = 9.81;
interface W { L: number; dir: number; calm: number; breeze: number; storm: number }
// dir = heading the wave travels TOWARD, degrees. Swell rolls in from the open sea in the ESE; chop is turned by the wind.
const SWELL: W[] = [
  { L: 47, dir: 292, calm: 0.030, breeze: 0.125, storm: 0.62 },
  { L: 33, dir: 306, calm: 0.018, breeze: 0.090, storm: 0.42 },
  { L: 22.5, dir: 274, calm: 0.010, breeze: 0.066, storm: 0.27 },
];
const CHOP: W[] = [
  { L: 14.3, dir: 18, calm: 0.004, breeze: 0.048, storm: 0.17 },
  { L: 9.9, dir: -24, calm: 0.003, breeze: 0.036, storm: 0.12 },
  { L: 7.1, dir: 36, calm: 0.002, breeze: 0.021, storm: 0.080 },
  { L: 5.3, dir: -8, calm: 0.0016, breeze: 0.017, storm: 0.055 },
  { L: 3.9, dir: -47, calm: 0.0012, breeze: 0.012, storm: 0.036 },
  { L: 2.9, dir: 27, calm: 0.0010, breeze: 0.009, storm: 0.025 },
];
export const NW = SWELL.length + CHOP.length;

export class Swell {
  /** dirX, dirZ, k, omega */ readonly a: THREE.Vector4[] = [];
  /** amplitude, horizontal factor, phase, isSwell */ readonly b: THREE.Vector4[] = [];
  constructor() { const r = mulberry32(77); for (let i = 0; i < NW; i++) { this.a.push(new THREE.Vector4()); this.b.push(new THREE.Vector4(0, 0, r() * 6.283, i < SWELL.length ? 1 : 0)); } this.set(0.35, 300); }
  /** state 0 calm … 0.35 breeze … 1 storm; windTo = heading the wind blows toward */
  set(state: number, windTo: number) {
    for (let i = 0; i < NW; i++) {
      const sw = i < SWELL.length, w = sw ? SWELL[i] : CHOP[i - SWELL.length];
      const h = ((sw ? w.dir : windTo + w.dir) * Math.PI) / 180, k = (2 * Math.PI) / w.L;
      const amp = state < 0.35 ? w.calm + (w.breeze - w.calm) * (state / 0.35) : w.breeze + (w.storm - w.breeze) * ((state - 0.35) / 0.65);
      this.a[i].set(Math.sin(h), -Math.cos(h), k, Math.sqrt(G * k));
      this.b[i].x = amp; this.b[i].y = Math.min(0.95, 0.75 / Math.max(0.2, k * amp * NW * 0.8));
    }
  }
  /** height at undisplaced x,z */
  eval(x: number, z: number, t: number, kSwell: number, kChop: number, out: { h: number; dx: number; dz: number; nx: number; nz: number }) {
    out.h = out.dx = out.dz = out.nx = out.nz = 0;
    for (let i = 0; i < NW; i++) {
      const a = this.a[i], b = this.b[i], A = b.x * (b.w > 0.5 ? kSwell : kChop), ph = (a.x * x + a.y * z) * a.z - a.w * t + b.z;
      const s = Math.sin(ph), c = Math.cos(ph);
      out.h += A * s; out.dx += a.x * A * b.y * c; out.dz += a.y * A * b.y * c; out.nx -= a.x * a.z * A * c; out.nz -= a.y * a.z * A * c;
    }
  }
}
export const WAVE_GLSL = /* glsl */`
#define NW ${NW}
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
}`;

// ─────────────────────────────────────────── ripple tiles
const NR = 36;
export class RippleTile {
  readonly rt: THREE.WebGLRenderTarget; readonly size: number;
  private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private mat: THREE.ShaderMaterial;
  constructor(size: number, res: number, lMax: number, lMin: number, seed: number) {
    this.size = size;
    this.rt = new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 8 });
    const r = mulberry32(seed), w: THREE.Vector4[] = [], p: THREE.Vector2[] = []; let mss = 0;
    for (let i = 0; i < NR; i++) {
      const L = lMax * Math.pow(lMin / lMax, (i + r() * 0.9) / NR), spread = (r() + r() + r() - 1.5) * 1.75; // mostly downwind (+x of the tile), broad
      let nx = Math.round((Math.cos(spread) * size) / L), nz = Math.round((Math.sin(spread) * size) / L); if (!nx && !nz) nx = 1;
      const k = (2 * Math.PI * Math.hypot(nx, nz)) / size, slope = Math.pow(L, 0.18) * (0.7 + 0.6 * r()); // nearly flat slope spectrum
      mss += slope * slope * 0.5;
      w.push(new THREE.Vector4(nx, nz, Math.sqrt(G * k + 7.3e-5 * k * k * k), r() * 6.283)); p.push(new THREE.Vector2(slope, k));
    }
    for (const q of p) q.x /= Math.sqrt(mss); // normalised: mean square slope = 1
    this.mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, w: { value: w }, p: { value: p } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 u; uniform float t; uniform vec4 w[${NR}]; uniform vec2 p[${NR}];
        void main(){ vec2 s = vec2(0.); float h = 0.;
          for (int i = 0; i < ${NR}; i++) { float ph = 6.2831853 * dot(w[i].xy, u) - w[i].z * t + w[i].w; float c = cos(ph); s += normalize(w[i].xy) * (p[i].x * (c - .35 * cos(2. * ph))); h += p[i].x / p[i].y * sin(ph); }
          gl_FragColor = vec4(s, h, dot(s, s)); }`,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
  }
  render(r: THREE.WebGLRenderer, t: number) {
    this.mat.uniforms.t.value = t % 3600;
    const prev = r.getRenderTarget(), xr = r.shadowMap.autoUpdate, ac = r.autoClear; r.shadowMap.autoUpdate = false; r.autoClear = false;
    r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(prev); r.shadowMap.autoUpdate = xr; r.autoClear = ac;
  }
  dispose() { this.rt.dispose(); this.mat.dispose(); }
}

/** Tileable helper texture: R = foam web, G = caustic web, B = smooth fbm, A = fine bubbles. Rendered once. */
export function makeNoiseTexture(r: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 8 });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`varying vec2 u;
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
        gl_FragColor = vec4(foam, caust, fbm(u*4., 4.), bub); }`,
  });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const prev = r.getRenderTarget(); const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
  r.setRenderTarget(rt); r.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); r.setRenderTarget(prev); r.shadowMap.autoUpdate = au; mat.dispose();
  return rt;
}
