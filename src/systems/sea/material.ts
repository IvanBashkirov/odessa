import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { FIELD_GLSL } from './fields';
import { NW, WAVE_GLSL } from './waves';
import { WATER_FRAG } from './shading';
import { LEVELS } from './grid';

// Beach surf: crests march toward the shore, steepen, break, and run up the sand. Used by vertex and fragment.
const SURF_GLSL = /* glsl */`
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
}`;

export function makeSeaMaterial(ctx: GameContext, shared: Record<string, THREE.IUniform>) {
  const sky = ctx.use<any>('sky');
  const hasSky = !!(sky && sky.glsl);
  const mat = new THREE.ShaderMaterial({
    name: 'sea', fog: true, transparent: true, depthWrite: true, side: THREE.DoubleSide,
    premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    defines: hasSky ? { HAS_SKY: 1 } : {},
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), hasSky ? sky.uniforms : {}, shared),
    vertexShader: /* glsl */`
      #include <common>
      #include <fog_pars_vertex>
      attribute float aLevel;
      uniform vec2 uOrigin[${LEVELS}]; uniform float uCell0, uFarExtent, uTimeS; uniform float uDrape;
      ${FIELD_GLSL}
      ${WAVE_GLSL}
      ${SURF_GLSL}
      varying vec3 vW; varying vec2 vP; varying vec4 vInner; varying float vLvl;
      void main(){
        float cell = uCell0 * exp2(aLevel);
        vec2 g = position.xz; vec2 org;
        vInner = vec4(9.);
        vec2 p;
        if (aLevel > ${LEVELS}. - .5) { org = uOrigin[${LEVELS - 1}]; p = org + g / 32. * uFarExtent; cell = 4096.; }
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
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <fog_pars_fragment>
      varying vec3 vW; varying vec2 vP; varying vec4 vInner; varying float vLvl;
      uniform float uTimeS, uWhitecap, uClarity;
      ${hasSky ? sky.glsl : ''}
      ${FIELD_GLSL}
      ${WAVE_GLSL}
      ${WATER_FRAG}
      ${SURF_GLSL}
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
      }`,
  });
  return ctx.gfx.prepMaterial(mat);
}
export { NW };
