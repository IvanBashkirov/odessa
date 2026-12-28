// Foliage/bark material (one program for every plant mesh), impostor material and their shadow-caster twins.
// Instances are compact: iA = x,y,z,scale (relative to the mesh origin), iB = rotation, tint 0..1, impostor slot, flag bits.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { BARK, LAYER_SIZE } from './layers';

export const MAX_SLOTS = 72;
export interface VegUniforms {
  uLayers: { value: THREE.Texture | null };
  uCam: { value: THREE.Vector3 };
  uImpA: { value: THREE.Texture | null };
  uImpN: { value: THREE.Texture | null };
  uSlots: { value: THREE.Vector4[] };
  uImpGrid: { value: THREE.Vector4 };
  uSoft: { value: number };
}
export const vegUniforms: VegUniforms = {
  uLayers: { value: null }, uCam: { value: new THREE.Vector3() }, uImpA: { value: null }, uImpN: { value: null },
  uSlots: { value: Array.from({ length: MAX_SLOTS }, () => new THREE.Vector4(1, 1, 0, 0)) }, uImpGrid: { value: new THREE.Vector4(32, 20, 1 / 32, 1 / 20) }, uSoft: { value: 1.1 },
};

const NOISE = /* glsl */`
float vegHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float vegNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( vegHash( i ), vegHash( i + vec2( 1, 0 ) ), f.x ), mix( vegHash( i + vec2( 0, 1 ) ), vegHash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
// August in Odessa: deep, dusty greens. Every tree has its own value (some old and dark, some pale with dust) and lean
// (blue-green … olive … the first yellow of a thirsty acacia); the low sun does the brightening.
vec3 vegGrade( vec3 c, float tint ) {
	float a = fract( tint * 7.13 + 0.17 ), b = fract( tint * 23.7 + 0.61 );
	float l = dot( c, vec3( 0.25, 0.65, 0.1 ) ); c = mix( c, vec3( l ) * vec3( 0.97, 1.0, 0.86 ), 0.12 + 0.16 * b );
	vec3 lean = a < 0.55 ? mix( vec3( 0.82, 0.96, 1.1 ), vec3( 1.0 ), a / 0.55 ) : mix( vec3( 1.0 ), vec3( 1.05, 1.0, 0.8 ), ( a - 0.55 ) / 0.45 );
	return c * lean * vec3( 0.84, 0.91, 0.9 ) * mix( 0.56, 0.96, b );
}
`;

/** Sun flecks: one pattern of gaps in the plane across the sun, shared by every crown, so light shafts pass through overlapping trees. */
const FLECK_V = /* glsl */`varying vec2 vLP; vec2 vegSunPlane( vec3 w ) { vec3 r = normalize( vec3( uSunDir.z, 0.0, - uSunDir.x ) + vec3( 1e-5, 0.0, 0.0 ) ); return vec2( dot( w, r ), dot( w, cross( uSunDir, r ) ) ); }
`;
const FLECK_F = /* glsl */`varying vec2 vLP; bool vegGap() { vec2 p = mod( vLP, 512.0 ); float big = vegNoise( p * 0.23 + 3.0 ), n = vegNoise( p * 1.8 ) * 0.62 + vegNoise( p * 4.3 + 11.0 ) * 0.38; return n > 0.74 - 0.24 * big; }
`;

const VERT_PARS = /* glsl */`
attribute vec4 aA; // layer, kind (0 bark 1 leaf), sway, phase
attribute vec4 aB; // ao, hue
attribute vec4 aC; // leaf cards: corner offset from the card centre, 3 m = 1
attribute vec4 iA; attribute vec4 iB; // iB.w flags: 1 whitewash, 8 slim, 16 grass tuft (iB.z = ground colour)
uniform float uTime; uniform vec2 uWind; uniform vec3 uCam; uniform vec4 uRange; uniform vec3 uSunDir;
varying vec2 vVUv; varying vec4 vVeg; // layer, kind, ao, hue
varying vec2 vVeg2; // tint, height above ground
varying vec2 vVeg3; // whitewash, angle round the trunk
float vegCull = 0.0;
`;
const VERT_BEGIN = /* glsl */`
	vec3 transformed;
	{
		float cr = cos( iB.x ), sr = sin( iB.x ), sc = iA.w; vec3 q = position * sc;
		vec3 o = iA.xyz; vec3 wo = o + modelMatrix[ 3 ].xyz;
		q = vec3( cr * q.x + sr * q.z, q.y, - sr * q.x + cr * q.z );
		float d = distance( wo, uCam ); float fIn = uRange.y > 0.0 ? smoothstep( uRange.x, uRange.y, d ) : 1.0, fOut = smoothstep( uRange.z, uRange.w, d );
		vegCull = 0.0; vec3 co = aC.xyz * 3.0 * sc;
		if ( iB.w > 15.5 ) q *= 1.0 - fOut; // grass sinks into the ground
		else if ( dot( co, co ) > 1e-5 ) {
			// level of detail changes card by card: the new level grows in first, then the old one shrinks away; never a pixel pattern.
			// A card about to touch the lens shrinks as well, sooner the larger it is.
			co = vec3( cr * co.x + sr * co.z, co.y, - sr * co.x + cr * co.z ); float r0 = aA.w / 255.0 * 0.7;
			float s = smoothstep( r0, r0 + 0.3, fIn * 2.0 ) * ( 1.0 - smoothstep( r0, r0 + 0.3, fOut * 2.0 - 1.0 ) ) * smoothstep( 0.35, 1.0, distance( wo + q - co, uCam ) / ( 2.8 * length( co ) ) );
			q -= co * ( 1.0 - s ); if ( s <= 0.0 ) vegCull = 1.0;
		} else if ( fIn < 0.5 || fOut >= 0.5 ) vegCull = 1.0;
		float slimmed = mod( floor( iB.w / 8.0 + 0.01 ), 2.0 ); q.xz *= mix( 1.0, 0.68, slimmed * smoothstep( 1.6, 3.2, q.y ) );
		float sway = aA.z / 255.0, ph = aA.w / 255.0, leaf = aA.y / 255.0; float w = length( uWind );
		float gust = 0.55 + 0.45 * sin( uTime * 0.31 + dot( wo.xz, vec2( 0.013, 0.017 ) ) );
		float sl = sin( uTime * 0.95 + wo.x * 0.21 + wo.z * 0.17 );
		q.xz += uWind * ( 0.5 + 0.5 * sl ) * gust * sway * sway * min( 0.05 * position.y, 0.65 );
		float t2 = uTime * ( 2.2 + 1.6 * ph ) + ph * 37.0 + dot( position, vec3( 1.3, 0.9, 1.7 ) );
		q += leaf * w * gust * ( 0.25 + sway ) * vec3( sin( t2 ), 0.6 * sin( t2 * 1.31 + 1.0 ), cos( t2 * 0.87 ) ) * 0.05;
		transformed = o + q;
		vVUv = uv; vVeg = vec4( aA.x, leaf, aB.x / 255.0, aB.y / 255.0 );
		vVeg2 = vec2( iB.y, position.y * sc ); if ( fIn <= 0.0 || fOut >= 1.0 ) vegCull = 1.0;
		vVeg3 = iB.w > 15.5 ? vec2( 2.0, iB.z ) : vec2( mod( iB.w, 2.0 ), atan( position.z, position.x ) );
	}
`;
const VERT_NORMAL = /* glsl */`
	vec3 objectNormal; { float cr = cos( iB.x ), sr = sin( iB.x ); objectNormal = vec3( cr * normal.x + sr * normal.z, normal.y, - sr * normal.x + cr * normal.z ); }
`;
const FRAG_PARS = /* glsl */`
uniform highp sampler2DArray uLayers; uniform float uSoft, uNight;
varying vec2 vVUv; varying vec4 vVeg; varying vec2 vVeg2; varying vec2 vVeg3;
${NOISE}
vec4 vegTexel() {
	vec4 tx = texture( uLayers, vec3( vVUv, floor( vVeg.x + 0.5 ) ) );
	if ( vVeg.y > 0.5 ) { vec2 dx = dFdx( vVUv ) * ${LAYER_SIZE}.0, dy = dFdy( vVUv ) * ${LAYER_SIZE}.0; float mip = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) ); tx.a = min( 1.0, tx.a * ( 1.0 + mip * 0.22 ) ); }
	if ( vVeg.y < 0.5 ) { // two offset copies of the bark, so its patches never repeat up the trunk
		vec4 t2 = texture( uLayers, vec3( vVUv * 0.83 + vec2( 0.37, 0.53 ) + vVeg2.x, floor( vVeg.x + 0.5 ) ) ); tx = mix( tx, t2, smoothstep( 0.3, 0.7, vegNoise( vec2( vVUv.x * 1.7 + vVeg2.x * 31.0, vVeg2.y * 0.85 ) ) ) );
	}
	return tx;
}
`;

/** Leaves let sunlight through; the sun's shadow term is already inside directLight.color. */
const RE_VEG = /* glsl */`
void RE_Direct_Veg( const in IncidentLight dl, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial material, inout ReflectedLight rl ) {
	if ( vegLeaf > 0.5 ) {
		float ndl = dot( gn, dl.direction ); float wrap = saturate( ndl * 0.72 + 0.28 );
		rl.directDiffuse += dl.color * wrap * BRDF_Lambert( material.diffuseColor );
		float through = pow( saturate( dot( - gv, dl.direction ) ), 5.0 ); vec3 tc = material.diffuseColor * vec3( 1.16, 1.34, 0.62 ) + vec3( 0.008, 0.011, 0.002 );
		vec3 sun = dl.color;
		#if NUM_DIR_LIGHTS > 0
			sun = mix( dl.color, directionalLights[ 0 ].color, 0.16 * vegThin ); // some light always finds its way down through the crown
		#endif
		rl.directDiffuse += sun * tc * RECIPROCAL_PI * vegThin * ( 1.0 - uNight ) * ( 0.5 * saturate( 0.4 - ndl * 0.6 ) + 0.95 * through );
	} else RE_Direct_Physical( dl, gp, gn, gv, gc, material, rl );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Veg
`;

const WARM = `#include <lights_fragment_end>
        if ( vegLeaf > 0.5 ) {
          reflectedLight.indirectDiffuse *= vec3( 1.16, 1.07, 0.8 ); // skylight filtered through leaves
          // At night the post pass reads this colour back as albedo and multiplies lamp light into it: the outer leaves are
          // lifted and warmed (thin leaves let the lamp through), the inside of a crown is held back.
          vec3 nk = mix( vec3( 1.0 ), vec3( 1.5, 1.47, 1.05 ) * mix( 0.45, 1.0, vegOuter ), uNight );
          reflectedLight.indirectDiffuse *= nk; reflectedLight.directDiffuse *= nk;
        }`;

export interface PlantOpts { range: [number, number, number, number]; name: string }

export function plantMaterials(ctx: GameContext, o: PlantOpts) {
  const uRange = { value: new THREE.Vector4(...o.range) };
  const g = ctx.gfx.uniforms;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 });
  m.alphaToCoverage = ctx.settings.quality !== 'low';
  m.name = 'veg-' + o.name;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uRange, uCam: vegUniforms.uCam, uLayers: vegUniforms.uLayers, uSoft: vegUniforms.uSoft, uTime: g.uTime, uWind: g.uWind, uSunDir: g.uSunDir, uNight: g.uNight });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <beginnormal_vertex>', VERT_NORMAL)
      .replace('#include <begin_vertex>', VERT_BEGIN)
      .replace('#include <project_vertex>', '#include <project_vertex>\n if ( vegCull > 0.5 ) gl_Position = vec4( 2.0, 2.0, 0.5, 1.0 );')
      // look up the sun shadow a little nearer the sun, so a leaf is shaded by the crown above it and not by its own clump
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        #if defined( USE_SHADOWMAP ) || defined( USE_ENVMAP )
        worldPosition.xyz += uSunDir * ( aA.y / 255.0 ) * uSoftV;
        #endif`).replace('attribute vec4 aA;', 'uniform float uSoftV;\nattribute vec4 aA;');
    s.uniforms.uSoftV = vegUniforms.uSoft;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#define ATMO_SHADOW_NDL -2.0\n#include <common>\n' + FRAG_PARS + 'float vegLeaf = 1.0, vegThin = 1.0, vegH = 0.0, vegOuter = 1.0;\n')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + RE_VEG)
      .replace('#include <map_fragment>', /* glsl */`
        vegLeaf = step( 0.5, vVeg.y );
        vec4 vt = vegTexel(); vec3 vc = vt.rgb;
        if ( vegLeaf > 0.5 ) {
          vc *= mix( vec3( 0.88, 0.97, 0.93 ), vec3( 1.13, 1.04, 0.9 ), saturate( vVeg.w * 0.6 + 0.2 ) ); vc = vegGrade( vc, vVeg2.x );
          vegThin = 0.35 + 0.65 * vVeg.z; vegOuter = vVeg.z;
          vec3 fn = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ); // cards seen edge-on melt away
          if ( vVeg3.x > 1.5 ) { // a tuft takes the colour of the ground it stands on (terrain/classes.ts), a little darker at the root
            vegThin = 0.2;
            vec3 gc = vVeg3.y < 4.5 ? vec3( 0.445, 0.361, 0.156 ) : vVeg3.y < 5.5 ? vec3( 0.238, 0.254, 0.091 ) : vVeg3.y < 11.5 ? vec3( 0.238, 0.231, 0.091 ) : vec3( 0.319, 0.283, 0.125 );
            vc = gc * mix( 0.74, 1.12, vVUv.y ) * ( 0.8 + 0.35 * fract( vVeg2.x * 17.0 ) ) * ( vVeg2.x > 0.5 ? vec3( 1.1, 1.03, 0.92 ) : vec3( 0.9, 1.0, 0.84 ) );
          }
          diffuseColor.a = vt.a * smoothstep( 0.1, 0.34, abs( dot( fn, normalize( vViewPosition ) ) ) );
        } else {
          diffuseColor.a = 1.0; vegH = vt.a;
          // whitewashed trunk base: lime, brushed on up to about chest height
          float edge = 1.18 + 0.1 * sin( vVeg3.y * 3.0 + vVeg2.x * 40.0 ) + 0.09 * vegNoise( vec2( vVeg3.y * 9.0, vVeg2.x * 60.0 ) );
          float lime = vVeg3.x * ( 1.0 - smoothstep( edge - 0.03, edge + 0.02, vVeg2.y ) );
          float worn = smoothstep( 0.16, 0.44, vegNoise( vVUv * vec2( 26.0, 22.0 ) ) * 0.75 + vegH * 0.45 ) * smoothstep( 0.0, 0.16, vVeg2.y + 0.05 * vegH );
          vc = mix( vc, vec3( 0.80, 0.785, 0.73 ) * ( 0.86 + 0.14 * vegH ), lime * mix( 0.25, 0.97, worn ) );
        }
        diffuseColor.rgb *= vc * vVeg.z;`)
      .replace('#include <lights_fragment_end>', WARM)
      .replace('#include <normal_fragment_begin>', /* glsl */`#include <normal_fragment_begin>
        if ( vegLeaf > 0.5 ) normal = normalize( vNormal );
        else {
          vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ); vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx ); float det = dot( sx, r1 ) * faceDirection;
          float k = 0.02 * smoothstep( 40.0, 8.0, length( vViewPosition ) ); vec3 gr = sign( det ) * ( dFdx( vegH ) * r1 + dFdy( vegH ) * r2 ) * k;
          normal = normalize( abs( det ) * normal - gr );
        }`);
  };
  m.customProgramCacheKey = () => 'veg-plant-16';
  ctx.gfx.prepMaterial(m);

  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide, alphaTest: 0.5 });
  d.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uRange: { value: new THREE.Vector4(0, 0, 1e8, 2e8) }, uCam: vegUniforms.uCam, uLayers: vegUniforms.uLayers, uSoft: vegUniforms.uSoft, uTime: g.uTime, uWind: g.uWind, uSunDir: g.uSunDir, uNight: g.uNight });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS + FLECK_V).replace('#include <begin_vertex>', VERT_BEGIN + 'vLP = vegSunPlane( transformed + modelMatrix[ 3 ].xyz );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS + FLECK_F).replace('#include <map_fragment>', 'if ( vVeg.y > 0.5 ) { diffuseColor.a = vegTexel().a; if ( vegGap() ) diffuseColor.a = 0.0; }');
  };
  d.customProgramCacheKey = () => 'veg-plant-depth-10';
  return { material: m, depth: d, uRange };
}

// ───────────────────────────────────────────────────────────── impostors
export const TIERS = [4, 32, 66]; // degrees of elevation at which the crowns were painted
export const AZ = 4;
const IMP_VERT_PARS = /* glsl */`
attribute vec4 iA; attribute vec4 iB;
uniform vec3 uCam; uniform vec4 uRange; uniform vec3 uSunDir; uniform vec4 uSlots[ ${MAX_SLOTS} ]; uniform vec4 uImpGrid; uniform float uThin; uniform vec2 uWind; uniform float uTime;
varying vec2 vF0; varying vec2 vF1; varying vec2 vQ; varying vec4 vImp; // azimuth blend, tint, fadeIn, fadeOut
varying vec2 vRot; varying float vHgt;
float vegCull = 0.0; vec3 impUp;
vec2 impCell( float slot, float tier, float az ) { float i = slot * ${(TIERS.length * AZ).toFixed(1)} + tier * ${AZ.toFixed(1)} + mod( az + ${AZ.toFixed(1)}, ${AZ.toFixed(1)} ); return vec2( mod( i, uImpGrid.x ), floor( i / uImpGrid.x ) ); }
`;
const IMP_BEGIN = (sun: boolean) => /* glsl */`
	vec3 transformed;
	{
		vec4 S = uSlots[ int( iB.z + 0.5 ) ]; float sc = iA.w; vec3 o = iA.xyz; vec3 wo = o + modelMatrix[ 3 ].xyz;
		float d = distance( wo, uCam );
		vImp = vec4( 0.0, iB.y, uRange.y > 0.0 ? smoothstep( uRange.x, uRange.y, d ) : 1.0, smoothstep( uRange.z, uRange.w, d ) );
		vegCull = ( vImp.z <= 0.0 || vImp.w >= 1.0 || ( S.w > 0.0 && d > S.w ) ) ? 1.0 : 0.0;
		vec3 v = ${sun ? 'normalize( uSunDir )' : 'normalize( uCam - ( wo + vec3( 0.0, S.y * 0.5 * sc, 0.0 ) ) )'};
		float el = asin( clamp( v.y, -1.0, 1.0 ) ) * 57.29578 + ( iB.y - 0.5 ) * 7.0;
		float tier = el < 18.0 ? 0.0 : el < 49.0 ? 1.0 : 2.0; float te = ( tier < 0.5 ? ${TIERS[0]}.0 : tier < 1.5 ? ${TIERS[1]}.0 : ${TIERS[2]}.0 ) * 0.01745329;
		vec3 right = normalize( vec3( v.z, 0.0, - v.x ) + vec3( 1e-5, 0.0, 0.0 ) ); impUp = cross( v, right );
		// card height that matches what the bake camera framed at this tier
		float hw = S.x * uThin * mix( 1.0, 0.68, mod( floor( iB.w / 8.0 + 0.01 ), 2.0 ) ), hh = ( 0.5 * S.y * cos( te ) + S.x * sin( te ) ) * ( 0.75 + 0.25 * uThin );
		float az = ( atan( v.x, v.z ) - iB.x ) / 6.2831853 * ${AZ.toFixed(1)}; float a0 = floor( az ); vImp.x = az - a0;
		vF0 = impCell( iB.z, tier, a0 ); vF1 = impCell( iB.z, tier, a0 + 1.0 ); vQ = uv;
		vec3 c = o + vec3( 0.0, S.y * 0.5 * iA.w, 0.0 );
		transformed = c + right * ( position.x * hw * sc ) + impUp * ( position.y * hh * sc );
		transformed.xz += uWind * ( 0.5 + 0.5 * sin( uTime * 0.95 + wo.x * 0.21 + wo.z * 0.17 ) ) * 0.25 * ( uv.y * uv.y );
		vRot = vec2( cos( iB.x ), sin( iB.x ) ); vHgt = uv.y;
	}
`;
const IMP_FRAG_PARS = /* glsl */`
uniform sampler2D uImpA; uniform sampler2D uImpN; uniform vec4 uImpGrid; uniform float uNight;
varying vec2 vF0; varying vec2 vF1; varying vec2 vQ; varying vec4 vImp; varying vec2 vRot; varying float vHgt;
${NOISE}
vec2 impUv() { float n = vegHash( floor( gl_FragCoord.xy ) ); vec2 c = n < smoothstep( 0.25, 0.75, vImp.x ) ? floor( vF1 + 0.5 ) : floor( vF0 + 0.5 ); return ( c + clamp( vQ, 0.012, 0.988 ) ) * uImpGrid.zw; }
`;

export function impostorMaterials(ctx: GameContext, o: { range: [number, number, number, number]; thin: number; name: string }) {
  const g = ctx.gfx.uniforms; const uRange = { value: new THREE.Vector4(...o.range) }, uThin = { value: o.thin };
  const uni = { uRange, uThin, uCam: vegUniforms.uCam, uSlots: vegUniforms.uSlots, uImpGrid: vegUniforms.uImpGrid, uImpA: vegUniforms.uImpA, uImpN: vegUniforms.uImpN, uSunDir: g.uSunDir, uWind: g.uWind, uTime: g.uTime, uNight: g.uNight };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.4 });
  m.name = 'veg-imp-' + o.name;
  m.alphaToCoverage = ctx.settings.quality !== 'low';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + IMP_VERT_PARS)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );')
      .replace('#include <begin_vertex>', IMP_BEGIN(false))
      .replace('#include <project_vertex>', '#include <project_vertex>\n if ( vegCull > 0.5 ) gl_Position = vec4( 2.0, 2.0, 0.5, 1.0 );')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        #if defined( USE_SHADOWMAP ) || defined( USE_ENVMAP )
        worldPosition.xyz += uSunDir * 4.5;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#define ATMO_SHADOW_NDL -2.0\n#include <common>\n' + IMP_FRAG_PARS + 'float vegLeaf = 1.0, vegThin = 0.3, vegOuter = 0.85; vec3 vegN = vec3( 0.0, 1.0, 0.0 );\n')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + RE_VEG)
      .replace('#include <map_fragment>', /* glsl */`
        { float n = clamp( vegNoise( vQ * 26.0 + vImp.y * 90.0 ) * 1.3 - 0.15, 0.0, 0.999 ); if ( n >= vImp.z + 0.001 || n < vImp.w ) discard; }
        vec2 iu = impUv(); vec2 gx = dFdx( vQ ) * uImpGrid.zw, gy = dFdy( vQ ) * uImpGrid.zw;
        vec4 ia = textureGrad( uImpA, iu, gx, gy ); vec4 nn = textureGrad( uImpN, iu, gx, gy );
        float cov = max( ia.a, 0.02 ); vec2 px = dFdx( vQ ) * 128.0; float mip = max( 0.0, 0.5 * log2( max( dot( px, px ), 1e-6 ) ) );
        vec3 ic = ia.rgb / cov; ic *= ic; // stored as sqrt
        vegLeaf = step( 0.5, nn.a / cov ); vegN = nn.rgb / cov * 2.0 - 1.0; vegN = normalize( vec3( vRot.x * vegN.x + vRot.y * vegN.z, vegN.y, - vRot.y * vegN.x + vRot.x * vegN.z ) + 1e-4 );
        diffuseColor.a = min( 1.0, ia.a * ( 1.0 + mip * 0.16 ) );
        if ( vegLeaf > 0.5 ) ic = vegGrade( ic, vImp.y ) * 0.94;
        diffuseColor.rgb *= ic;`)
      .replace('#include <lights_fragment_end>', WARM)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( ( viewMatrix * vec4( vegN, 0.0 ) ).xyz );');
  };
  m.customProgramCacheKey = () => 'veg-imp-15';
  ctx.gfx.prepMaterial(m);
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide, alphaTest: 0.5 });
  d.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni, { uRange: { value: new THREE.Vector4(0, 0, 1e8, 2e8) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + IMP_VERT_PARS + FLECK_V).replace('#include <begin_vertex>', IMP_BEGIN(true) + 'vLP = vegSunPlane( transformed + modelMatrix[ 3 ].xyz );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + IMP_FRAG_PARS + FLECK_F).replace('#include <map_fragment>', 'diffuseColor.a = texture2D( uImpA, ( ( vImp.x < 0.5 ? floor( vF0 + 0.5 ) : floor( vF1 + 0.5 ) ) + clamp( vQ, 0.012, 0.988 ) ) * uImpGrid.zw ).a * 1.1; if ( vQ.y > 0.3 && vegGap() ) diffuseColor.a = 0.0; ');
  };
  d.customProgramCacheKey = () => 'veg-imp-depth-10';
  return { material: m, depth: d, uRange, uThin };
}

/** Material that writes tree-space albedo / normal for the impostor atlas. */
export function bakeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uLayers: vegUniforms.uLayers },
    vertexShader: /* glsl */`in vec4 aA; in vec4 aB; out vec2 vU; out vec4 vV; out vec3 vN;
      void main() { vU = uv; vV = vec4( aA.x, aA.y / 255.0, aB.x / 255.0, aB.y / 255.0 ); vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: /* glsl */`precision highp sampler2DArray; uniform sampler2DArray uLayers; in vec2 vU; in vec4 vV; in vec3 vN; layout( location = 0 ) out vec4 o0; layout( location = 1 ) out vec4 o1;
      void main() { vec4 t = texture( uLayers, vec3( vU, floor( vV.x + 0.5 ) ), -0.6 ); vec3 c = t.rgb;
        if ( vV.y > 0.5 ) { vec2 dx = dFdx( vU ) * ${LAYER_SIZE}.0; float mip = max( 0.0, 0.5 * log2( max( dot( dx, dx ), 1e-6 ) ) ); if ( t.a * ( 1.0 + 0.2 * mip ) < 0.42 ) discard; c *= mix( vec3( 0.88, 0.97, 0.93 ), vec3( 1.13, 1.04, 0.9 ), saturate( vV.w * 0.6 + 0.2 ) ); }
        c *= vV.z; o0 = vec4( sqrt( clamp( c, 0.0, 1.0 ) ), 1.0 ); o1 = vec4( normalize( vN ) * 0.5 + 0.5, step( 0.5, vV.y ) ); }`.replace('saturate(', 'min( 1.0, '),
  });
}
export const BARK_COUNT = BARK.length;
