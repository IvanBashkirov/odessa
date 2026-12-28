// Shared water GLSL (sea + inland water): sky, sun glitter, fresnel, foam, bottom visibility.
export const WATER_FRAG = /* glsl */`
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
}`;
