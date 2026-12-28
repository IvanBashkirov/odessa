// One shader for every animal: GPU skinning from the baked frame texture, coats and plumage painted procedurally in bind space.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { COAT_TABLE } from './coats';

export const TEX_W = 2000, SLOT = 100, COLS = TEX_W / SLOT; // 32 bones × 3 texels + pivot, per frame
const VP = /* glsl */`
attribute vec4 aCol; attribute vec4 aSi; attribute vec4 aSw; attribute vec4 aMisc;
attribute vec4 i0; attribute vec4 i1; attribute vec4 i2; attribute vec4 i3; attribute vec4 i4;
uniform highp sampler2D uAnim; uniform float uQ;
mat4 anBone(ivec2 o, int b) { o.x += b * 3; vec4 x = texelFetch(uAnim, o, 0), y = texelFetch(uAnim, o + ivec2(1, 0), 0), z = texelFetch(uAnim, o + ivec2(2, 0), 0); return mat4(x.x, y.x, z.x, 0., x.y, y.y, z.y, 0., x.z, y.z, z.z, 0., x.w, y.w, z.w, 1.); }
ivec2 anSlot(int f) { return ivec2((f % ${COLS}) * ${SLOT}, f / ${COLS}); }
mat4 anSkin(int f) { ivec2 o = anSlot(f); mat4 m = anBone(o, int(aSi.x)) * aSw.x; if (aSw.y > 0.) m += anBone(o, int(aSi.y)) * aSw.y; if (aSw.z > 0.) m += anBone(o, int(aSi.z)) * aSw.z; if (aSw.w > 0.) m += anBone(o, int(aSi.w)) * aSw.w; return m; }
vec3 anPiv(int f) { return texelFetch(uAnim, anSlot(f) + ivec2(96, 0), 0).xyz; }
void anClip(vec4 c, out mat4 m, out vec3 p) { float n = abs(c.y), f = c.y < 0. ? c.z * (n - 1.) : c.z * n, f0 = min(floor(f), n - 1.), t = clamp(f - f0, 0., 1.); int r = int(c.x), a = r + int(f0), b = r + int(c.y < 0. ? min(f0 + 1., n - 1.) : mod(f0 + 1., n)); m = anSkin(a) * (1. - t) + anSkin(b) * t; p = mix(anPiv(a), anPiv(b), t); }
vec3 anQ(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
const VM = /* glsl */`
  mat4 anM; vec3 anP; anClip(i2, anM, anP); if (i2.w > .001) { mat4 mb; vec3 pb; anClip(i3, mb, pb); anM = anM * (1. - i2.w) + mb * i2.w; anP = mix(anP, pb, i2.w); }
  vec3 anV = position * uQ; vec3 anB = anV; float anH = aMisc.y / 255.; float anMat = floor(aMisc.x + .5);
  if (anMat == 1.) anV.y -= (aMisc.z - 128.) / 127. * .02 * i3.w * .96; // eyelids
  anV = (anM * vec4(anV, 1.)).xyz;
  float hs = i4.w; if (hs != 1.) anV = mix(anV, anP + (anV - anP) * hs, anH); // kittens and puppies: big heads
  mat3 anR = mat3(1.); if (anH > 0. && (i4.x != 0. || i4.y != 0.)) { float a = i4.x * anH, b = -i4.y * anH, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b); anR = mat3(ca, 0., -sa, 0., 1., 0., sa, 0., ca) * mat3(1., 0., 0., 0., cb, sb, 0., -sb, cb); anV = anP + anR * (anV - anP); }
  anV = anQ(i1, anV * i0.w) + i0.xyz;
`;
const VN = 'vec3 objectNormal = anQ(i1, anR * normalize(mat3(anM) * normal));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif\n';
const VARY = 'varying vec3 vAB; varying vec3 vAN; varying vec4 vAC; varying vec3 vAX; flat varying vec2 vAI;\n';

const FP = /* glsl */`
uniform vec4 uCoat[${COAT_TABLE.length}]; uniform float uNightA;
float aH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float aN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(aH(i), aH(i + vec3(1, 0, 0)), f.x), mix(aH(i + vec3(0, 1, 0)), aH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(aH(i + vec3(0, 0, 1)), aH(i + vec3(1, 0, 1)), f.x), mix(aH(i + vec3(0, 1, 1)), aH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float aS(float a, float b, float x) { return smoothstep(a, b, x); }
vec3 catCoat(vec3 p, vec3 n, int c, float seed) {
  vec4 A = uCoat[c * 4], B = uCoat[c * 4 + 1], C = uCoat[c * 4 + 2], E = uCoat[c * 4 + 3]; // base+stripe strength, stripe+white amount, belly+patch amount, patch+point
  float fur = aN(vec3(p.x * 260., p.y * 260., p.z * 70.)), big = aN(p * 26. + seed * 37.), ax = abs(p.x);
  float head = aS(.165, .19, p.z + (p.y - .27) * .5) * aS(.235, .262, p.y), tail = aS(-.172, -.19, p.z), leg = aS(.152, .125, p.y) * (1. - tail);
  float w = (aN(p * 34. + seed * 11.) - .5) * 1.3, fw = fwidth(p.z) * 180. + .12;
  float body = sin((p.z + ax * .22) * 185. + w * 3.2 + p.y * 14.), st = aS(-.1 - fw, .32 + fw, body) * aS(.17, .205, p.y + w * .02) * .95;
  float spine = aS(.011, .005, ax) * aS(.225, .24, p.y) * (1. - head);
  float legs = aS(.15, .5, sin(p.y * 205. + w * 2.)) * aS(.02, .04, p.y), tl = max(aS(-.1, .35, sin(p.z * 150. + w)), aS(-.425, -.445, p.z));
  float m = max(aS(.2, .55, sin(ax * 560. + 1.2)) * aS(.318, .328, p.y) * aS(.232, .215, p.z + (p.y - .3) * .2), 0.);
  float ck = aS(.25, .6, sin((p.y - .29) * 420. + (p.z - .24) * 130.)) * aS(.024, .032, ax) * aS(.315, .305, p.y);
  float s = mix(mix(mix(max(st, spine), legs, leg), tl, tail), max(m, ck), head) * A.w;
  vec3 k = A.rgb * (.82 + .3 * fur) * (.92 + .16 * big);
  float belly = aS(.35, -.55, n.y) * aS(.2, .165, p.y) * (1. - tail) * (1. - leg * .5);
  belly = max(belly, head * max(aS(.026, .016, length((p - vec3(0., .279, .262)) * vec3(1., 1.25, .9))), aS(.0145, .0105, length(vec2(ax - .0196, p.y - .303))) * .8 * step(.24, p.z)));
  k = mix(k, B.rgb * (.86 + .24 * fur), s); k = mix(k, C.rgb * (.9 + .16 * fur), belly * step(.001, A.w) * .85);
  if (C.w > 0.) { float q = aN(p * vec3(15., 13., 12.) + seed * 53.) + (aN(p * 60.) - .5) * .12; k = mix(k, E.rgb * (.84 + .3 * fur), aS(1. - C.w - .02, 1. - C.w + .02, q)); }
  if (E.w > 0.) k = mix(k, k * .22, E.w * max(max(aS(.07, .035, p.y), tail), head * max(aS(.33, .345, p.y), aS(.034, .02, length(p - vec3(0., .288, .262))))));
  if (B.w > 0.) { // white: paws, chest, muzzle, belly — grows with B.w
    float e = (aN(p * 48. + seed * 19.) - .5) * .03, a = B.w; float v = aS(.004, -.004, p.y - mix(.03, .17, a) + e * .9) * (1. - tail);
    v = max(v, aS(.006, -.006, length((p - vec3(0., .185, .15)) * vec3(1., .72, .9)) - mix(.045, .1, a) + e)); v = max(v, head * aS(.004, -.004, length((p - vec3(0., .276, .268)) * vec3(1., .8, 1.)) - mix(.022, .034, a) + e * .5));
    v = max(v, head * aS(.003, -.003, ax - (.011 - (p.y - .29) * .16) * a + e * .2) * aS(.33, .322, p.y) * step(.22, p.z)); v = max(v, tail * aS(-.43, -.44, p.z) * step(.55, a)); v = max(v, aS(.0, .3, -n.y) * aS(.18, .172, p.y) * (1. - tail));
    if (a > .95) v = 1.; k = mix(k, vec3(.86, .84, .80) * (.9 + .14 * fur), v); }
  float inner = aS(.334, .341, p.y) * aS(.2, .5, n.z + sign(p.x) * n.x * .35) * aS(.0165, .0125, abs(ax - .0335)); k = mix(k, vec3(.62, .36, .31), inner * .75);
  float nose = aS(.0058, .0046, length(vec2(p.x, (p.y - .2925) * 1.25))) * aS(.2655, .267, p.z); k = mix(k, dot(A.rgb, vec3(.33)) < .09 && B.w < .3 ? vec3(.045) : vec3(.60, .27, .24), nose);
  float mouth = aS(.0011, .0004, abs(p.x)) * aS(.2885, .287, p.y) * aS(.2745, .277, p.y) * aS(.262, .264, p.z); return mix(k, k * .3, mouth); }
vec3 dogCoat(vec3 p, vec3 n, int c, float seed) {
  vec4 A = uCoat[c * 4], B = uCoat[c * 4 + 1], C = uCoat[c * 4 + 2], E = uCoat[c * 4 + 3]; float fur = aN(vec3(p.xy * 120., p.z * 32.)), big = aN(p * 9. + seed * 31.), ax = abs(p.x), e = (aN(p * 20. + seed * 9.) - .5) * .06;
  float head = aS(.3, .345, p.z + (p.y - .62) * .5) * aS(.55, .6, p.y), tail = aS(-.35, -.38, p.z);
  vec3 k = A.rgb * (.8 + .32 * fur) * (.86 + .26 * big); float sad = aS(.42, .52, p.y + e) * aS(.35, .2, p.z + e) * (1. - head); k = mix(k, B.rgb * (.82 + .3 * fur), max(sad, head * aS(.68, .7, p.y + e * .3)) * A.w);
  k = mix(k, C.rgb * (.88 + .2 * fur), aS(.38, .3, p.y + e * .6 - n.y * .03) * .75 + head * aS(.05, .03, length((p - vec3(0., .625, .48)) * vec3(1., 1.1, .55))) * .6 * (1. - A.w * .5)); 
  k = mix(k, k * .3, head * aS(.46, .52, p.z) * E.w);
  if (B.w > 0.) { float v = aS(.01, -.01, p.y - mix(.06, .3, B.w) + e); v = max(v, aS(.01, -.01, length((p - vec3(0., .42, .27)) * vec3(1., .7, .9)) - mix(.05, .17, B.w) + e)); v = max(v, head * aS(.004, -.004, ax - .017 + (p.y - .65) * .12 + e * .3)); v = max(v, tail * aS(-.58, -.6, p.z + e)); k = mix(k, vec3(.82, .79, .73) * (.88 + .16 * fur), v); }
  if (C.w > 0.) { float q = aN(p * vec3(6., 5., 4.5) + seed * 43.) + e; k = mix(k, E.rgb * (.84 + .3 * fur), aS(1. - C.w - .02, 1. - C.w + .02, q)); }
  k = mix(k, vec3(.03, .028, .03), aS(.0145, .0115, length(vec2(p.x, (p.y - .6505) * 1.25))) * aS(.516, .52, p.z)); k = mix(k, k * .25, head * aS(.0025, .0008, abs(p.y - .6275 + (p.z - .45) * .05)) * aS(.4, .43, p.z));
  if (fract(seed * 7.31) > .45 && c < 25) { float t = aS(.0125, .011, max(abs(p.y - .735), abs(ax - .056) * .8)) * step(0., p.x) * aS(.1, .4, n.z); k = mix(k, fract(seed * 3.7) > .5 ? vec3(.80, .60, .08) : vec3(.12, .42, .62), t); }
  return k; }
vec3 wingCol(vec3 c, float top, int k) { // c.x along the span, c.y leading → trailing edge
  float s = c.x, v = c.y, fe = abs(fract(v * 1. + s * 9.) - .5), prim = aS(.42, .5, s), ln = 1. - .16 * aS(.12, .0, abs(fract(mix(v * 5. + s * 3., s * 22. - v * 5., prim)) - .5)) * aS(.2, .4, v);
  if (k == 40) { vec3 g = top > .5 ? vec3(.32, .37, .42) : vec3(.80, .81, .82); g = mix(g, vec3(.88), aS(.84, .9, v) * (1. - aS(.62, .8, s))); float tip = aS(.74, .8, s + (v - .5) * .12); g = mix(g, vec3(.018), tip * (top > .5 ? 1. : .85)); g = mix(g, vec3(.88), aS(.02, .012, abs(s - .955)) * .9); return g * ln; }
  if (k == 41) { vec3 g = mix(vec3(.24, .18, .13), vec3(.45, .38, .30), aN(vec3(s * 40., v * 14., 1.))); g = mix(g, vec3(.05, .04, .035), aS(.6, .75, s)); return g * ln; }
  if (k >= 42 && k <= 44) { vec3 g = k == 44 ? vec3(.80, .79, .77) : top > .5 ? vec3(.36, .40, .47) : vec3(.62, .65, .69); if (top > .5 && k != 44) { float b = max(aS(.04, .02, abs(v - .62)), aS(.05, .03, abs(v - .86))) * (1. - aS(.52, .56, s)); if (k == 43) b = max(b, step(.5, fract(s * 13. + floor(v * 7.) * .5)) * step(v, .8) * step(.1, v) * (1. - prim)); g = mix(g, vec3(.045, .05, .06), b); } g = mix(g, g * .42, aS(.62, .95, s) * .8 + .5 * prim * aS(.6, 1., v)); return g * ln; }
  if (k == 45) return vec3(.012, .013, .013) * (.7 + .6 * (1. - v)) * ln; if (k == 46) return vec3(.022, .022, .027) * ln * (top > .5 ? 1.3 : 1.);
  if (k == 47) { vec3 g = mix(vec3(.26, .13, .06), vec3(.10, .055, .03), aS(.3, .5, fract(s * 16. + v * 2.))); g = mix(g, vec3(.62, .55, .45), aS(.05, .02, abs(v - .42)) * (1. - prim)); return top > .5 ? g : vec3(.42, .38, .33); }
  if (k == 48) return vec3(.038, .031, .026) * (1. + .5 * v); if (k == 49) return vec3(.90, .89, .86) * ln;
  if (k == 50) { vec3 g = vec3(.27, .23, .18); g = mix(g, vec3(.05, .10, .42), aS(.62, .66, v) * (1. - aS(.42, .46, s))); g = mix(g, vec3(.85), aS(.035, .02, abs(v - .6)) * (1. - aS(.42, .46, s))); return top > .5 ? g * ln : vec3(.62, .60, .56); }
  float r = length(vec2(s - .55, (v - .45) * .8)), ed = max(aS(.84, .92, s), aS(.86, .95, v)); // butterflies: cabbage white, tortoiseshell, blue, swallowtail; moth
  if (k == 53) return mix(mix(vec3(.86, .85, .74), vec3(.05), aS(.82, .9, s - v * .15)), vec3(.05), aS(.07, .055, length(vec2(s - .55, v - .42)))); if (k == 54) return mix(mix(vec3(.72, .22, .04), vec3(.03), max(ed, aS(.06, .04, abs(abs(s - .5) - .16)) * step(v, .35))), vec3(.10, .25, .55), aS(.04, .02, abs(v - .92)));
  if (k == 55) return mix(vec3(.13, .24, .62), vec3(.75), ed); if (k == 56) return mix(vec3(.80, .66, .20), vec3(.03), max(ed, step(.62, fract(s * 4.5 + v * .4)))); return vec3(.50, .43, .33) * (.8 + .4 * aN(vec3(s * 20., v * 20., 3.))); }
`;
const FC = /* glsl */`
  int aK = int(vAI.y + .001); float aSeed = fract(vAI.y); vec3 aC = vAC.rgb; float aRough = .85, aGlow = 0.; int aMt = int(vAI.x + .5); vec3 aNb = normalize(vAN);
  if (aMt == 0) { aC = aK < 20 ? catCoat(vAB, aNb, aK, aSeed) : dogCoat(vAB, aNb, aK, aSeed); }
  else if (aMt == 1) { vec2 e = vAC.rg * 2. - 1.; float r = length(e); vec3 ir = aK >= 20 ? vec3(.16, .075, .03) : aSeed < .4 ? vec3(.30, .42, .10) : aSeed < .75 ? vec3(.58, .34, .05) : vec3(.42, .46, .12);
    if (aK == 5 && aSeed > .5) ir = vec3(.18, .38, .56); ir *= mix(1.25, .5, aS(.35, .85, r)); float pw = aK >= 20 ? .55 : mix(.17, .56, uNightA); float pu = aK >= 20 ? length(e) - .55 : length(vec2(e.x / pw, e.y / .74)) - 1.; aC = mix(vec3(.008), ir, aS(0., .13, pu)); aC = mix(aC, vec3(.02, .015, .012), aS(.76, .86, r)); aC = mix(aC, vec3(.012), aS(.55, .8, vAX.y)); aRough = .06;
    aGlow = uNightA * (1. - aS(.7, .8, r)) * (1. - vAX.y); }
  else if (aMt == 4) aC = vec3(.80, .79, .75);
  else if (aMt == 7) { aC = wingCol(clamp(vAC.rgb, 0., 1.), vAC.b, aK); aRough = .75; }
  else { aC = pow(clamp(aC, 0., 1.), vec3(2.2)); 
    if (aK == 41) { float l = dot(aC, vec3(.33)); if (l > .16 && aC.r - aC.b < .3) aC *= mix(vec3(.62, .5, .38), vec3(.95, .88, .78), aN(vAB * 90.)); }
    else if (aK == 42 || aK == 43) { float nk = aS(.12, .135, vAB.y) * aS(.03, .05, vAB.z) * aS(.2, .188, vAB.y); vec3 vd = normalize(vViewPosition); float ir = dot(normalize(vNormal), vd); aC = mix(aC, mix(vec3(.05, .22, .13), vec3(.24, .07, .26), aS(.35, .8, ir + aN(vAB * 60.) * .2)), nk * .75 * step(.0, vAX.z)); if (vAX.z > .5) { float w = vAB.z + vAB.y * .35, b = max(aS(.0055, .0035, abs(w + .012)), aS(.0065, .0045, abs(w + .045))) * aS(.025, .034, abs(vAB.x)) * step(vAB.y, .15); if (aK == 43) b = max(b, step(.52, aN(vAB * vec3(90., 90., 90.))) * aS(.025, .034, abs(vAB.x)) * step(vAB.z, .03)); aC = mix(aC, vec3(.03, .034, .042), b); } }
    else if (aK == 44) aC = mix(aC, vec3(.78, .77, .75), aS(.35, .5, aN(vAB * 22. + aSeed * 50.)) * step(.05, aC.b)); 
    else if (aK == 51) { float l = dot(aC, vec3(.33)); aC = mix(vec3(.30, .20, .11), vec3(.52, .40, .26), aN(vAB * 120.)) * (l < .02 ? .8 : 1.); }
    aRough = .8; }
  float aAo = clamp(vAC.a, 0., 1.); diffuseColor.rgb = aC * mix(.42, 1., aAo);
`;

export interface AnimalMats { colour: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial }
export function makeMaterials(ctx: GameContext, tex: THREE.Texture, q: number): AnimalMats {
  const table = { value: COAT_TABLE.map((v) => new THREE.Vector4(...v)) }, qU = { value: q }, tU = { value: tex };
  const vert = (s: string, colour: boolean) => { s = s.replace('#include <common>', '#include <common>\n' + VP + (colour ? VARY : ''));
    if (colour) s = s.replace('#include <beginnormal_vertex>', VM + VN); else s = s.replace('#include <begin_vertex>', VM + '#include <begin_vertex>');
    return s.replace('#include <begin_vertex>', 'vec3 transformed = anV;' + (colour ? 'vAB = anB; vAN = normal; vAC = aCol / 255.; vAX = vec3(anH, i3.w, i4.z >= 100. ? 0. : 1.); vAI = vec2(anMat, mod(i4.z, 100.));' : '')); };
  const colour = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  colour.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uAnim: tU, uQ: qU, uCoat: table, uNightA: ctx.gfx.uniforms.uNight }); sh.vertexShader = vert(sh.vertexShader, true);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + VARY + FP).replace('#include <color_fragment>', FC).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = aRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec3 vd = normalize(vViewPosition); float nv = max(0., dot(normalize(normal), vd)); totalEmissiveRadiance += vec3(.35, .75, .32) * aGlow * pow(nv, 5.) * .55; if (aMt == 0) diffuseColor.rgb *= 1. + .5 * pow(1. - nv, 2.5); }'); };
  depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uAnim: tU, uQ: qU }); sh.vertexShader = vert(sh.vertexShader, false); };
  colour.customProgramCacheKey = () => 'animals'; depth.customProgramCacheKey = () => 'animals-depth'; ctx.gfx.prepMaterial(colour); return { colour, depth };
}
