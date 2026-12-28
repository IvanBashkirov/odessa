// One shader for everybody: GPU skinning from a bone-matrix texture, a palette row per person, woven patterns from uv metres.
// HERO: one person per draw, bones come from a small per-frame atlas. CROWD: BatchedMesh, bones come from baked animation frames.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { NB } from './rig';
import { touch, whole } from './rows';

export const PAL_W = 64; // 32 entries × (A rgb + pattern, B rgb + roughness)
export const FRAME_COLS = 8;
export const PATTERNS = ['plain', 'stripes', 'sailor', 'check', 'floral', 'dots', 'sidestripes', 'gingham', 'pinstripe', 'denim', 'knit', 'hoops', 'straw', 'leopard', 'placket', 'hivis'] as const;

/** RGBA8 sRGB palette, one row per person, shared by both tiers */
export class Palette {
  rows = 4096; data = new Uint8Array(PAL_W * 4 * this.rows); tex = this.make(); private free: number[] = []; private next = 0;
  private make() { const t = new THREE.DataTexture(this.data, PAL_W, this.rows, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = THREE.SRGBColorSpace; return whole(t); }
  uniform = { value: this.tex as THREE.Texture };
  alloc(): number {
    const r = this.free.pop() ?? this.next++;
    if (r >= this.rows) { const d = new Uint8Array(this.data.length * 2); d.set(this.data); this.data = d; this.rows *= 2; this.tex.dispose(); this.tex = this.make(); this.uniform.value = this.tex; }
    return r;
  }
  release(r: number) { this.free.push(r); }
  set(row: number, entry: number, a: number, b: number, pattern: number, rough: number) {
    const o = (row * PAL_W + entry * 2) * 4, d = this.data;
    d[o] = a >> 16; d[o + 1] = (a >> 8) & 255; d[o + 2] = a & 255; d[o + 3] = pattern;
    d[o + 4] = b >> 16; d[o + 5] = (b >> 8) & 255; d[o + 6] = b & 255; d[o + 7] = Math.round(rough * 255);
    touch(this.tex, row);
  }
}

const VERT_PARS = /* glsl */`
attribute vec4 aUv;      // u, v (1/8000 m), slot+alt, feature
attribute vec4 aSi; attribute vec4 aSw; attribute vec4 aCol;  // aCol: rgb tint/64, a = AO ; position.w = flutter
uniform highp sampler2D uBones; uniform highp sampler2D uInst; uniform sampler2D uPal; uniform vec2 uWindC; uniform float uTimeC;
#ifdef CH_HERO
attribute vec4 aHero;    // bone row, palette row, -, -
#endif
mat4 chBoneAt(int x, int y) { vec4 a = texelFetch(uBones, ivec2(x, y), 0), b = texelFetch(uBones, ivec2(x + 1, y), 0), c = texelFetch(uBones, ivec2(x + 2, y), 0); return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }
mat4 chSkin(int row) {
  int cx = (row % CH_COLS) * CH_BW, cy = row / CH_COLS;
  mat4 m = chBoneAt(cx + int(aSi.x) * 3, cy) * aSw.x;
  if (aSw.y > 0.) m += chBoneAt(cx + int(aSi.y) * 3, cy) * aSw.y;
  #ifndef CH_FAR
  if (aSw.z > 0.) m += chBoneAt(cx + int(aSi.z) * 3, cy) * aSw.z;
  if (aSw.w > 0.) m += chBoneAt(cx + int(aSi.w) * 3, cy) * aSw.w;
  return m / 255.;
  #else
  return m / (aSw.x + aSw.y);
  #endif
}
mat4 chBoneOf(int b) { // one bone as posed now (the nearer key frame will do)
  #ifdef CH_HERO
    int r = int(aHero.x);
  #else
    int id = int(getIndirectIndex(gl_DrawID)); vec4 c = texelFetch(uInst, ivec2((id % 256) * 4, id / 256), 0); float n = abs(c.y); int r = int(c.x) + int(min(c.z * n, n - 1.));
  #endif
  return chBoneAt((r % CH_COLS) * CH_BW + b * 3, r / CH_COLS); }
#ifndef CH_HERO
mat4 chClip(vec4 c) { // first row, frames (negative = one-shot), phase
  float n = abs(c.y), f = c.z * (c.y < 0. ? n - 1. : n), f0 = floor(f);
  int r = int(c.x), a = int(min(f0, n - 1.)), b = c.y < 0. ? int(min(f0 + 1., n - 1.)) : int(mod(f0 + 1., n));
  #ifdef CH_FAR
  return chSkin(r + a);
  #else
  float t = f - f0; return chSkin(r + a) * (1. - t) + chSkin(r + b) * t;
  #endif
}
#endif
`;
const VERT_MAIN = /* glsl */`
  int chPal;
  #ifdef CH_HERO
    mat4 chM = chSkin(int(aHero.x)); chPal = int(aHero.y);
  #else
    int chId = int(getIndirectIndex(gl_DrawID)); ivec2 chI = ivec2((chId % 256) * 4, chId / 256);
    vec4 chA = texelFetch(uInst, chI, 0), chB = texelFetch(uInst, chI + ivec2(1, 0), 0), chC = texelFetch(uInst, chI + ivec2(2, 0), 0);
    mat4 chM = chClip(chA);
    if (chC.x > 0.001) chM = chM * (1. - chC.x) + chClip(chB) * chC.x;
    chPal = int(chC.y);
  #endif
`;
const BEGIN = /* glsl */`
  vec3 transformed = (chM * vec4(position / 8000., 1.)).xyz;
  #ifndef CH_FAR
  { float fl = aFl / 255.; if (fl > 0.) { mat4 w = modelMatrix;
    #ifdef USE_BATCHING
      w = w * batchingMatrix;
    #endif
    vec3 o = w[3].xyz; float ph = dot(o.xz, vec2(1.7, 2.3)) + position.y / 1600.; vec3 wd = vec3(uWindC.x, 0., uWindC.y) * mat3(w);
    float g = 0.55 + 0.45 * sin(uTimeC * 1.3 + ph * 0.3); transformed += wd * fl * fl * (0.010 * g + 0.006 * sin(uTimeC * 5.1 + ph * 2.0 + position.x / 900.)); } }
  #endif
`;

const FRAG_PARS = /* glsl */`
varying vec3 vCA; varying vec3 vCB; varying vec4 vPu; varying vec2 vAR; flat varying ivec3 vPt; flat varying float vFade;
float chH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float chBand(float x, float w, float d) { float f = fwidth(x) * d + 1e-5; return clamp((w * .5 - abs(x)) / f + .5, 0., 1.); }
float chStripe(float x, float period, float duty) { float u = x / period, f = fwidth(u) + 1e-5, s = abs(fract(u) - .5); float k = clamp((duty * .5 - s) / f + .5, 0., 1.); return mix(k, duty, smoothstep(.35, .9, f)); }
float chFlower(vec2 p, float cell, out float core) {
  vec2 g = p / cell; float fw = max(fwidth(g.x), fwidth(g.y)); vec2 i = floor(g); float m = 0.; core = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = i + vec2(x, y); float h = chH(c), h2 = chH(c + 7.3); vec2 d = g - c - .5 - (vec2(h, h2) - .5) * .7; float r = length(d), a = atan(d.y, d.x) + h * 6.28; float R = (.20 + .16 * h2) * (.72 + .28 * cos(a * 5.)); m = max(m, smoothstep(R + fw, R - fw, r)); core = max(core, smoothstep(.075 + fw, .075 - fw, r)); }
  float far = smoothstep(.4, 1.1, fw); core *= 1. - far; return mix(m, .26, far); }
float chG(float x, float w) { x /= w; return exp(-x * x); }
/** a stroke of half width w and strength k, seen from any distance */
float chLine(float d, float w, float f) { return smoothstep(w + f, 0., abs(d)) * min(1., w * 1.6 / (w + f)); }
/** Face of a sculpted figure, drawn: p = metres in the head (chin -0.112, eyes 0.002, crown 0.115), code = 20 + man + 2 * (child, grown, heavy, old) */
vec3 chFace(vec2 p, int code, vec3 S, vec3 brow) {
  int c = code - 20, age = c / 2; bool man = (c & 1) == 1; float a = abs(p.x), y = p.y, f = max(fwidth(y), fwidth(p.x)) * .75 + 1e-6, old = age == 3 ? 1. : age == 2 ? .5 : age == 1 ? .16 : 0.;
  vec3 k = S;
  // blood under the skin: cheeks, nose, a little on the chin
  float warm = .55 * chG(length(vec2(a - .039, (y + .027) * 1.15)), .019) + .28 * chG(length(vec2(a, y + .034)), .012) + .2 * chG(length(vec2(a, y + .098)), .014); k *= mix(vec3(1.), vec3(1.07, .91, .87), warm * (age == 0 ? 1. : .8));
  // eye sockets and the shadow of the lids
  k *= 1. - .20 * chG(length(vec2((a - .029) * .75, y - .006)), .0125);
  if (man && age > 0) { float j = smoothstep(-.038, -.058, y - max(a - .022, 0.) * .55) * smoothstep(.0, .012, abs(y + .064) + max(a - .021, 0.)); k = mix(k, k * vec3(.70, .73, .78), .42 * j); }
  // what the years draw
  float ln = 0.;
  { vec2 A = vec2(.0150, -.036), B = vec2(.0285, -.066), q = vec2(a, y) - A, d = B - A; float t = clamp(dot(q, d) / dot(d, d), 0., 1.); ln += (.10 + .30 * old) * chLine(length(q - d * t - vec2(.0022 * sin(t * 3.14), 0.)), .0019, f) * smoothstep(1.02, .7, t + .15); }
  ln += (.08 + .24 * old) * chLine(y + .0085 + 26. * (a - .030) * (a - .030) * -1., .0013, f) * smoothstep(.016, .009, abs(a - .030));
  if (age >= 2) {
    float fan = smoothstep(.0445, .048, a) * smoothstep(.062, .053, a), u = a - .043; ln += .30 * old * fan * max(max(chLine(y - .0035 - u * .55, .0009, f), chLine(y - .0015, .0009, f)), chLine(y + .0010 + u * .50, .0009, f));
    float w = .0016 * sin(p.x * 95. + 1.) ; ln += .24 * old * smoothstep(.048, .030, a) * max(max(chLine(y - .041 - w, .0011, f), chLine(y - .0505 - w * .7, .0011, f)), .8 * chLine(y - .0605 + w * .6, .0011, f));
    ln += .22 * old * chLine(a - .0052, .0010, f) * smoothstep(.010, .016, y) * smoothstep(.034, .026, y);
    ln += .22 * old * chLine(a - .0262 - (y + .066) * -.25, .0012, f) * smoothstep(-.064, -.072, y) * smoothstep(-.092, -.080, y);
  }
  k *= 1. - min(ln, .6);
  // lips, closed and at ease
  float yy = y + 3. * a * a - max(a - .013, 0.) * .32, L = -.0638, w2 = 1. - (a * a) / (.0232 * .0232), up = L + (.0058 * w2 - .0011 * chG(a, .0035)), lo = L - .0078 * (1. - (a * a) / (.0205 * .0205));
  float lip = step(a, .0232) * smoothstep(up + f + .0006, up - f - .0002, yy) * smoothstep(lo - f - .0008, lo + f + .0004, yy);
  vec3 lc = man || age == 0 ? S * vec3(.93, .66, .62) : mix(S * vec3(.95, .60, .57), vec3(.36, .085, .080), age == 3 ? .10 : .34); k = mix(k, lc * (yy > L ? .86 : 1.06), lip * (age == 3 ? .7 : .85));
  k = mix(k, S * vec3(.24, .13, .12), .85 * chLine(yy - L, .00085, f) * smoothstep(.0262, .0205, a));
  // eyes: dark, with just enough white and light in them to look at you
  float X = (a - .0305) / .0118, ho = man ? .0028 : .0034, hu = man ? .0026 : .0029, yc = y - .0022 - X * .0010, Y = yc / (yc > 0. ? ho : hu), e = (pow(abs(X), 2.2) + pow(abs(Y), 1.9) - 1.) * .0030, inE = smoothstep(f, -f, e);
  vec2 g = vec2(p.x - sign(p.x) * .0302, y - .0026); float r = length(g);
  vec3 white = min(mix(vec3(.33, .30, .27), S, .40), S * 1.12 + .012) * (.62 + .38 * smoothstep(.0042, -.0005, yc)), iris = mix(vec3(.030, .017, .010), vec3(.040, .050, .054), smoothstep(.10, .30, dot(brow, vec3(.33))) * .8);
  vec3 ey = mix(white, mix(iris, iris * .35, smoothstep(.0042, .0050, r)), smoothstep(.0052 + f, .0052 - f, r)); ey = mix(ey, vec3(.006), smoothstep(.0021 + f, .0021 - f, r)); ey += .30 * smoothstep(.0010 + f, .0002, length(g - vec2(-.0015, .0008))) * min(1., .0010 / f);
  k = mix(k, ey, inE);
  float lid = chLine(e, man ? .0009 : .0013, f) * smoothstep(-.0010, .0006, yc); k = mix(k, S * .16, lid * (man ? .75 : .9)); k *= 1. - .22 * chLine(e, .0008, f) * smoothstep(.0004, -.0010, yc);
  k *= 1. - (.20 + .12 * old) * chLine(yc - .0074 + X * X * .0030, .0011, f) * smoothstep(1.25, .9, abs(X)); // the fold of the lid
  // brows
  float bx = (a - .0115) / .0375, by = y - (.0212 + .0052 * sin(clamp(bx, 0., 1.) * 2.5) - .0035 * bx * bx), bw = (man ? .0033 : .0021) * smoothstep(-.10, .22, bx) * mix(1., .35, smoothstep(.45, 1.05, bx)), hair = .80 + .20 * sin(p.x * 2600. + y * 1700. * sign(p.x));
  float br = smoothstep(bw + f + .0005, bw - f - .0006, abs(by)) * smoothstep(-.06, .05, bx) * smoothstep(1.08, .96, bx); k = mix(k, brow * .80, br * (age == 0 ? .45 : age == 3 ? .70 : .84) * mix(hair, .9, smoothstep(.0003, .0010, f)));
  return k;
}
vec3 chPattern(int id, vec3 A, vec3 B, vec2 p) {
  if (id == 1) return mix(A, B, chStripe(p.y, .036, .42));
  if (id == 2) return mix(A, B, chStripe(p.y, .0225, .46));
  if (id == 3) { float a = chStripe(p.x, .062, .34), b = chStripe(p.y, .062, .34), c = chStripe(p.x + .031, .062, .07), d = chStripe(p.y + .031, .062, .07); vec3 k = mix(A, B, (a + b) * .42); return mix(k, vec3(.85, .80, .72), max(c, d) * .55); }
  if (id == 4) { float c; float m = chFlower(p, .062, c), c2, m2 = chFlower(p + 3.7, .034, c2); vec3 k = mix(A, mix(A, B, .5) * vec3(.62, .80, .55), m2 * .55); k = mix(k, B, m); return mix(k, vec3(.92, .72, .25), c * m); }
  if (id == 5) { vec2 g = p / .034; g.x += .5 * floor(mod(g.y, 2.)); float f = fwidth(g.y), r = length(fract(g) - .5); return mix(A, B, mix(smoothstep(.24 + f, .24 - f, r), .17, smoothstep(.4, 1., f))); }
  if (id == 6) { float u = p.x; float s = chBand(u, .0095, 1.) + chBand(u - .019, .0095, 1.) + chBand(u + .019, .0095, 1.); return mix(A, B, min(s, 1.)); }
  if (id == 7) { float a = chStripe(p.x, .022, .5), b = chStripe(p.y, .022, .5); return mix(A, B, (a + b) * .5); }
  if (id == 8) return mix(A, B, chStripe(p.x, .019, .09) * .55);
  if (id == 9) { float t = chStripe(p.x + p.y * .6, .0028, .5), w = chH(floor(p * vec2(420., 60.))); float fade = smoothstep(.12, .0, abs(p.x)) * smoothstep(.85, .6, p.y) * smoothstep(.12, .3, p.y); vec3 k = A * (.88 + .16 * t + .08 * w * smoothstep(.004, .0005, fwidth(p.x))); return mix(k, B, fade * .28); }
  if (id == 10) return A * (.86 + .22 * chStripe(p.x, .0075, .55));
  if (id == 11) return mix(A, B, chStripe(p.y, .092, .5));
  if (id == 12) { float a = chStripe(p.x + p.y, .007, .5), b = chStripe(p.x - p.y, .007, .5); return A * (.78 + .20 * a + .14 * b); }
  if (id == 13) { float c; float m = chFlower(p, .040, c); return mix(A, B, clamp(m - c, 0., 1.)); }
  if (id == 15) { float s = max(chBand(p.y - 1.06, .05, 1.), chBand(p.y - 1.22, .05, 1.)); return mix(A, vec3(.80, .82, .80), p.y > .8 ? s : 0.); }
  return A;
}
`;
const FRAG_COLOR = /* glsl */`
  #ifndef CH_FAR
    // somebody the camera has all but walked into dissolves instead of filling the screen
    if (vFade < 1.) { ivec2 q = ivec2(gl_FragCoord.xy) & 3; int k = (q.x ^ q.y) * 4 + q.y; k = ((k & 1) << 3) | ((k & 2) << 1) | ((k & 4) >> 1) | ((k & 8) >> 3); if (vFade * 17. < float(k) + 1.) discard; }
  #endif
  vec3 chC = vCA;
  #ifndef CH_FAR
    chC = vPt.y >= 20 ? chFace(vPu.xy, vPt.y, vCA, vCB) : chPattern(vPt.x, vCA, vCB, vPu.xy);
    if (vPt.y > 0 && vPu.y > .8 && vPt.z == 0) { float u = vPu.x, y = vPu.y; int f = vPt.y;
      if (f == 1 || f == 6) { float l = chBand(u - .014, .0016, 1.); chC *= 1. - .35 * l; float by = fract(y / .088) - .5, bd = length(vec2(u, by * .088)); chC = mix(chC, mix(vCA, vec3(.86, .84, .78), .75), smoothstep(.0062, .0045, bd)); }
      else if (f == 2 || f == 7) { float l = chBand(u, .0075, 1.); chC = mix(chC, vCA * .55, l); chC = mix(chC, vec3(.62), chBand(u, .0024, 1.) * .8); }
      else if (f == 5) { for (int i = 0; i < 2; i++) { vec2 d = vec2(abs(u) - .036, y - (i == 0 ? 1.10 : 1.00)); chC = mix(chC, vCA * .45, smoothstep(.0105, .0085, length(d))); } }
      else if (f == 3) { float l = chBand(u - .006, .002, 1.) * step(.86, y) * step(y, 1.0); chC *= 1. - .35 * l; } }
    if (vPt.y == 3 && vPu.y < .8) { float R = .2356 * .933; float sd = abs(abs(vPu.x) - R * .5); chC *= 1. - .30 * chBand(sd - .004, .0022, 1.); }
  #endif
  if (!gl_FrontFacing) chC *= .42;
  diffuseColor.rgb = chC * mix(.40, 1., vAR.x);
`;

export interface MatSet { hero: THREE.Material; heroDepth: THREE.Material; near: THREE.Material; nearDepth: THREE.Material; far: THREE.Material }

export function makeMaterials(ctx: GameContext, pal: Palette, bonesHero: { value: THREE.Texture }, bonesCrowd: { value: THREE.Texture }, inst: { value: THREE.Texture }): MatSet {
  const U = ctx.gfx.uniforms;
  const vertex = (src: string, colour: boolean) => {
    let s = src.replace('#include <common>', '#include <common>\nattribute float aFl;' + (colour ? '\nvarying vec3 vCA; varying vec3 vCB; varying vec4 vPu; varying vec2 vAR; flat varying ivec3 vPt; flat varying float vFade;' : ''));
    s = s.replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>' + VERT_PARS);
    s = s.replace('#include <batching_vertex>', '#include <batching_vertex>' + VERT_MAIN);
    s = s.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = mat3(chM) * normal; { float nl = length(objectNormal); objectNormal = nl > 1e-4 ? objectNormal / nl : vec3(0., 1., 0.); }');
    s = s.replace('#include <begin_vertex>', BEGIN + (colour ? `
  { int sl = int(aUv.z), e = sl % 32; bool alt = sl >= 32; vec4 A = texelFetch(uPal, ivec2(e * 2, chPal), 0), Bb = texelFetch(uPal, ivec2(e * 2 + 1, chPal), 0); vec3 t = aCol.rgb / 64.;
    vCA = min((alt ? Bb.rgb : A.rgb) * t, vec3(.86)); vCB = min(Bb.rgb * t, vec3(.86)); vPu = vec4(aUv.xy / 8000., 0., 0.); vAR = vec2(aCol.a / 255., Bb.a); vPt = ivec3(alt ? 0 : int(A.a * 255. + .5), int(aUv.w), alt ? 1 : 0); if (aUv.w > 19.5) vCB = texelFetch(uPal, ivec2(26, chPal), 0).rgb;
    #ifndef CH_FAR
    { mat4 w = modelMatrix;
      #ifdef USE_BATCHING
        w = w * batchingMatrix;
      #endif
      // the camera against the figure's axis, pelvis to crown as it is posed: standing, seated or lying
      vec3 a = (w * (chBoneOf(0) * vec4(0., .95, 0., 1.))).xyz, b = (w * (chBoneOf(5) * vec4(0., 1.70, 0., 1.))).xyz, d = b - a, c = cameraPosition - a; float t = clamp(dot(c, d) / max(dot(d, d), 1e-4), -.9, 1.1);
      vFade = smoothstep(.42, .72, length(c - d * t)); }
    #else
      vFade = 1.;
    #endif
    #ifdef CH_FAR
    { int q = vPt.x; float k = q == 1 ? .42 : q == 2 ? .46 : q == 3 ? .28 : q == 4 ? .32 : q == 5 ? .17 : q == 7 ? .5 : q == 11 ? .5 : q == 13 ? .4 : 0.; vCA = mix(vCA, vCB, k); }
    #endif
  }` : ''));
    return s;
  };
  const hook = (m: THREE.Material, defs: Record<string, string | number>, bones: { value: THREE.Texture }, colour: boolean, key: string) => {
    (m as any).defines = { ...(m as any).defines, CH_BW: NB * 3, ...defs };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uBones: bones, uInst: inst, uPal: pal.uniform, uWindC: U.uWind, uTimeC: U.uTime });
      sh.vertexShader = vertex(sh.vertexShader, colour);
      if (colour) {
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <color_fragment>', FRAG_COLOR)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vAR.y;')
          // grazing sun on small smooth facets must not flare into the bloom
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n  reflectedLight.directSpecular = min(reflectedLight.directSpecular, directionalLights[0].color * .10);\n#endif');
      }
    };
    m.customProgramCacheKey = () => key; return m;
  };
  const std = () => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  const dep = () => new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  const H = { CH_HERO: 1, CH_COLS: 1 }, N = { CH_COLS: FRAME_COLS }, F = { CH_COLS: FRAME_COLS, CH_FAR: 1 };
  const set: MatSet = { hero: hook(std(), H, bonesHero, true, 'ch-hero'), heroDepth: hook(dep(), H, bonesHero, false, 'ch-heroD'), near: hook(std(), N, bonesCrowd, true, 'ch-near'), nearDepth: hook(dep(), N, bonesCrowd, false, 'ch-nearD'), far: hook(std(), F, bonesCrowd, true, 'ch-far') };
  for (const m of [set.hero, set.near, set.far]) ctx.gfx.prepMaterial(m);
  return set;
}
