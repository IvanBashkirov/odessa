// Global shader patches: every built-in material gets (1) one sun with N shadow cascades picked by shadow-space
// position, (2) a sky-driven ambient cube, (3) aerial perspective. No per-material work is needed because the shared
// data travels in one Float32Array uniform: three clones uniform *objects* per material but passes typed arrays by reference.
import * as THREE from 'three';

/** index of the first passage record and how many there are */
export const TUNNEL0 = 18, TUNNELS = 4;
/** shadow scales of cascades 0..3: map widths per metre (0 = no soft far shadows in that cascade), then depth per metre toward the light */
export const SHADOW_SCALE = TUNNEL0 + TUNNELS * 2;
export const ATMO_VEC4 = SHADOW_SCALE + 2;
/** see layout in GLSL below */
export const atmoData = new Float32Array(ATMO_VEC4 * 4);
export const uAtmo = { value: atmoData };
export function setAtmo(i: number, x: number, y: number, z: number, w: number) {
  const o = i * 4; atmoData[o] = x; atmoData[o + 1] = y; atmoData[o + 2] = z; atmoData[o + 3] = w;
}

/** Declarations + functions shared by materials, the dome and post passes. */
export const ATMO_GLSL = /* glsl */`
#ifndef ATMO_COMMON
#define ATMO_COMMON
uniform vec4 uAtmo[${ATMO_VEC4}];
// 0 true sun dir, night | 1 haze density /m, 1/scale height, rayleigh scale, max fog | 2..9 horizon colour by sqrt(azimuth from sun)
// 10 ambient up | 11 ambient down | 12 ambient toward the sun azimuth | 13 ambient away | 14 sun azimuth xz, shadow filter scale, env specular
// 15 light colour (sun or moon, pre-exposed) | 16 ambient luminance, golden-hour factor, passages in use, 0 | 17 shadow taps (0: one, 1: four, 2: nine), direction to the light in use (sun or moon)
// ${TUNNEL0}.. carriage passages, two each: centre xz, unit axis xz | half length, half width, ceiling y, strength
vec3 atmoHorizon( vec3 d ) {
	vec2 h = d.xz / max( 1e-4, length( d.xz ) );
	float c = clamp( dot( h, uAtmo[14].xy ), -1.0, 1.0 );
	float x = sqrt( acos( c ) * 0.31830989 ) * 7.0;
	int i = int( min( x, 6.0 ) );
	return mix( uAtmo[ 2 + i ].rgb, uAtmo[ 3 + i ].rgb, clamp( x - float( i ), 0.0, 1.0 ) );
}
// transmittance of dist metres of air along d (unit, world), starting at height camY
vec3 atmoTransmittance( vec3 d, float dist, float camY ) {
	float k = uAtmo[1].y;
	float dy = clamp( d.y * dist * k, -30.0, 30.0 );
	float f = abs( dy ) < 1e-3 ? 1.0 : ( 1.0 - exp( - dy ) ) / dy;
	float od = uAtmo[1].x * dist * exp( - max( camY, -20.0 ) * k ) * min( f, 50.0 );
	return exp( - ( od * vec3( 0.94, 1.0, 1.08 ) + uAtmo[1].z * dist * vec3( 5.8e-6, 13.5e-6, 33.1e-6 ) ) );
}
vec3 atmoFog( vec3 color, vec3 d, float dist, float camY ) {
	vec3 T = atmoTransmittance( d, dist, camY );
	return color * T + atmoHorizon( d ) * ( 1.0 - T );
}
vec3 atmoAmbient( vec3 n ) {
	vec3 q = n * n;
	float s = 0.5 + 0.5 * dot( n.xz, uAtmo[14].xy ) / max( 1e-3, length( n.xz ) );
	return q.y * ( n.y > 0.0 ? uAtmo[10].rgb : uAtmo[11].rgb ) + ( q.x + q.z ) * mix( uAtmo[13].rgb, uAtmo[12].rgb, s );
}
// How much of the open sky's ambient reaches world point p: 1 outside, falling with the distance from the mouths inside an arch.
// Each mouth counts as a disc of the passage's half width seen from inside (form factor), so narrow and long means dark.
float atmoOpenSky( vec3 p ) {
	float k = 1.0;
	#if ${TUNNELS} > 0
	for ( int i = 0; i < ${TUNNELS}; i ++ ) {
		if ( float( i ) >= uAtmo[16].z ) break;
		vec4 a = uAtmo[ ${TUNNEL0} + i * 2 ], b = uAtmo[ ${TUNNEL0 + 1} + i * 2 ];
		vec2 q = p.xz - a.xy; float u = abs( dot( q, a.zw ) ), v = abs( q.x * a.w - q.y * a.z );
		if ( v > b.y || u > b.x + 2.5 || p.y > b.z || p.y < b.z - 7.0 ) continue;
		vec2 e = vec2( b.x - u, b.x + u ) - 0.3;   // depth behind the nearer and the farther mouth
		vec2 f = 0.5 - 0.5 * e / sqrt( e * e + b.y * b.y );
		float o = min( 1.0, f.x + f.y + 0.045 );
		o = mix( o, 1.0, smoothstep( 0.4, 2.5, u - b.x ) );
		k = min( k, mix( 1.0, o, b.w ) );
	}
	#endif
	return k;
}
#endif
`;

const SHADOW_FN = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	// 3×3 bilinear taps with tent weights (≈ 5×5 texels): smooth, noise-free, stable
	float atmoTap( sampler2DShadow m, vec2 uv, float z ) { return texture( m, vec3( uv, z ) ); }
	float atmoShadow( sampler2DShadow m, vec2 size, float bias, float radius, vec3 c ) {
		#ifdef USE_REVERSED_DEPTH_BUFFER
			c.z -= bias;
		#else
			c.z += bias;
		#endif
		vec2 o = radius / size;
		if ( uAtmo[17].x < 0.5 ) return atmoTap( m, c.xy, c.z );
		if ( uAtmo[17].x < 1.5 ) { o *= 0.62; return 0.25 * ( atmoTap( m, c.xy + o, c.z ) + atmoTap( m, c.xy - o, c.z ) + atmoTap( m, c.xy + vec2( o.x, - o.y ), c.z ) + atmoTap( m, c.xy + vec2( - o.x, o.y ), c.z ) ); }
		float s = 4.0 * atmoTap( m, c.xy, c.z );
		s += 2.0 * ( atmoTap( m, c.xy + vec2( o.x, 0.0 ), c.z ) + atmoTap( m, c.xy - vec2( o.x, 0.0 ), c.z ) + atmoTap( m, c.xy + vec2( 0.0, o.y ), c.z ) + atmoTap( m, c.xy - vec2( 0.0, o.y ), c.z ) );
		s += atmoTap( m, c.xy + o, c.z ) + atmoTap( m, c.xy - o, c.z ) + atmoTap( m, c.xy + vec2( o.x, - o.y ), c.z ) + atmoTap( m, c.xy + vec2( - o.x, o.y ), c.z );
		return s * 0.0625;
	}
	#else
	float atmoShadow( sampler2D m, vec2 size, float bias, float radius, vec3 c ) { return 1.0; }
	#endif
	#ifndef ATMO_SHADOW_NDL
	#define ATMO_SHADOW_NDL 0.0
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
	// The sun is a disc: the farther the caster, the softer its edge, and a gap between leaves lands as a round spot. hard is the contact filter's answer.
	// The map can only answer 'is something in the way?', so the distance is probed by asking again from points moved toward the sun.
	const vec2 ATMO_DISC[ 12 ] = vec2[ 12 ]( vec2( 0.2041, 0.0000 ), vec2( -0.2607, 0.2388 ), vec2( 0.0399, -0.4547 ), vec2( 0.3286, 0.4286 ), vec2( -0.6030, -0.1067 ), vec2( 0.5712, -0.3634 ), vec2( -0.1910, 0.7108 ), vec2( -0.3644, -0.7016 ), vec2( 0.7906, 0.2887 ), vec2( -0.8224, 0.3395 ), vec2( 0.3964, -0.8472 ), vec2( 0.2930, 0.9341 ) );
	float atmoSoftShadow( sampler2DShadow m, vec2 size, float bias, float radius, vec3 c, float hard, float uvm, float zm ) {
		float cot = clamp( sqrt( max( 0.0, 1.0 - uAtmo[17].z * uAtmo[17].z ) ) / max( uAtmo[17].z, 0.05 ), 1.5, 12.0 );   // a wide kernel on slanted ground must not hit the ground itself
		const float R = 0.22;   // metres, for casters about 12 m away and more
		float z = c.z + ( 0.6 + R * cot ) * zm, far = 0.0, k = 0.0, soft = 0.0;
		for ( int i = 0; i < 12; i += 2 ) far += 1.0 - atmoTap( m, c.xy + ATMO_DISC[ i ] * ( uvm * R ), z );
		if ( far < 0.01 ) return hard;
		if ( far > 5.99 && hard < 0.01 ) return 0.0;
		for ( int i = 0; i < 12; i += 4 ) k += 2.0 - atmoTap( m, c.xy + ATMO_DISC[ i ] * ( uvm * R ), z + 8.0 * zm ) - atmoTap( m, c.xy - ATMO_DISC[ i ] * ( uvm * R ), z + 8.0 * zm );
		float rho = mix( 0.05, R, clamp( k / far, 0.0, 1.0 ) );
		z = c.z + ( 0.6 + rho * cot ) * zm;
		// a small turn that differs from pixel to pixel melts the steps between the twelve discs
		float turn = 0.5 * ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 );
		vec2 e0 = vec2( 1.0 - 0.5 * turn * turn, turn ) * ( rho * uvm * ( 1.0 + 0.3 * turn ) ), e1 = vec2( - e0.y, e0.x );
		for ( int i = 0; i < 12; i ++ ) soft += atmoTap( m, c.xy + ATMO_DISC[ i ].x * e0 + ATMO_DISC[ i ].y * e1, z );
		// what the contact filter sees and the same filter from farther out does not is a caster close by: it keeps its crisp edge
		float near = max( 0.0, atmoShadow( m, size, bias, radius, vec3( c.xy, z ) ) - hard );
		return min( soft / 12.0, 1.0 - near );
	}
	#else
	float atmoSoftShadow( sampler2D m, vec2 size, float bias, float radius, vec3 c, float hard, float uvm, float zm ) { return hard; }
	#endif
	// 1 = lit. Walks the cascades from the finest; near a cascade's border blends into the next; beyond the last = lit.
	float atmoSunShadow() {
		float lit = 1.0, remain = 1.0, e, w, h;
		vec3 c;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			if ( remain > 0.004 ) {
				c = vDirectionalShadowCoord[ i ].xyz;
				e = max( abs( c.x * 2.0 - 1.0 ), abs( c.y * 2.0 - 1.0 ) );
				w = ( c.z < 0.0 || c.z > 1.0 ) ? 0.0 : remain * ( 1.0 - smoothstep( 0.84, 0.97, e ) );
				if ( w > 0.0 ) {
					h = atmoShadow( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, directionalLightShadows[ i ].shadowBias, directionalLightShadows[ i ].shadowRadius, c );
					if ( ATMO_SHADOW_NDL > -1.0 && uAtmo[ ${SHADOW_SCALE} ][ i ] > 0.0 )   // leaves skip it: a crown shading itself needs no penumbra
						h = atmoSoftShadow( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, directionalLightShadows[ i ].shadowBias, directionalLightShadows[ i ].shadowRadius, c, h, uAtmo[ ${SHADOW_SCALE} ][ i ], uAtmo[ ${SHADOW_SCALE+1} ][ i ] );
					lit -= w * ( 1.0 - h );
					remain -= w;
				}
			}
		}
		#pragma unroll_loop_end
		return lit;
	}
#endif
`;

const SHADOW_PUSH = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	// reach = world radius of one filter footprint in this cascade. The light's direction is the depth row of its own matrix, so a map that is a few frames old stays consistent
	vec3 atmoShadowPush( vec3 n, mat4 m, float reach ) {
		vec3 l = normalize( vec3( m[ 0 ][ 2 ], m[ 1 ][ 2 ], m[ 2 ][ 2 ] ) );
		#ifndef USE_REVERSED_DEPTH_BUFFER
			l = - l;
		#endif
		float d = dot( n, l ), c = abs( d ), s = sqrt( max( 0.0, 1.0 - c * c ) );
		if ( dot( n, n ) < 0.5 ) return l * reach * 2.0;   // no normal known: toward the light
		// a normal pointing away means it is the back of a two-sided sheet that is lit: push that side out
		return n * ( d < 0.0 ? - reach * s : reach * s ) + l * ( reach * 0.12 * min( s / max( c, 0.05 ), 5.0 ) );
	}
#endif
`;

let done = false;
export function patchShaderChunks() {
  if (done) return; done = true;
  const C = THREE.ShaderChunk as Record<string, string>;

  // ── fog
  C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
	varying vec3 vAtmoView;
#endif
`;
  C.fog_vertex = /* glsl */`
#ifdef USE_FOG
	vAtmoView = mvPosition.xyz;
#endif
`;
  C.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying vec3 vAtmoView;
	#define vFogDepth ( - vAtmoView.z )
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
	${ATMO_GLSL}
#endif
`;
  // additive things (glows) must fade out instead of receiving haze: define ATMO_FOG_ADDITIVE
  C.fog_fragment = /* glsl */`
#ifdef USE_FOG
	{
		float atmoDist = length( vAtmoView );
		vec3 atmoDir = ( vec4( vAtmoView / max( atmoDist, 1e-4 ), 0.0 ) * viewMatrix ).xyz;
		#ifdef ATMO_FOG_ADDITIVE
			gl_FragColor.rgb *= atmoTransmittance( atmoDir, atmoDist, cameraPosition.y );
		#else
			vec3 atmoT = atmoTransmittance( atmoDir, atmoDist, cameraPosition.y );
			vec3 atmoIn = atmoHorizon( atmoDir ) * ( 1.0 - atmoT );
			#ifdef PREMULTIPLIED_ALPHA
				atmoIn *= gl_FragColor.a;
			#endif
			gl_FragColor.rgb = gl_FragColor.rgb * atmoT + atmoIn;
		#endif
	}
#endif
`;
  const f = { ...THREE.UniformsLib.fog, uAtmo } as any;
  (THREE.UniformsLib as any).fog.uAtmo = f.uAtmo;
  for (const lib of Object.values(THREE.ShaderLib) as any[]) if (lib.uniforms) lib.uniforms.uAtmo = uAtmo;

  // ── lighting
  C.lights_pars_begin = `${ATMO_GLSL}\n${C.lights_pars_begin}`;
  C.shadowmap_pars_fragment = `${C.shadowmap_pars_fragment}\n${SHADOW_FN}`;

  // Receiver offset. three pushes every receiver by a constant along its normal, and only when the geometry HAS a normal attribute; the terrain and
  // everything else that computes normals in its vertex shader got none at all and striped under a low sun. Here every receiver moves
  // by (filter reach in world metres = shadowNormalBias, per cascade) × sin(angle to the light): exactly what the filter footprint needs, nothing on walls that
  // face the sun. The slope term along the light covers casters that are coarser than their receiver.
  let V = C.shadowmap_vertex;
  V = V.replace(/#ifdef HAS_NORMAL[\s\S]*?#endif/, `vec3 shadowWorldNormal = ( vec4( transformedNormal, 0.0 ) * viewMatrix ).xyz;
	{ float atmoL = dot( shadowWorldNormal, shadowWorldNormal ); shadowWorldNormal = atmoL > 1e-12 ? shadowWorldNormal * inversesqrt( atmoL ) : vec3( 0.0 ); }`);
  V = V.replace('shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );', `shadowWorldPosition = worldPosition + vec4( atmoShadowPush( shadowWorldNormal, directionalShadowMatrix[ i ], directionalLightShadows[ i ].shadowNormalBias ), 0.0 );`);
  if (!V.includes('atmoShadowPush') || V.includes('HAS_NORMAL')) console.error('[atmosphere] shadowmap_vertex layout changed'); else {
    C.shadowmap_vertex = V;
    C.shadowmap_pars_vertex = `${C.shadowmap_pars_vertex}\n${SHADOW_PUSH}`;
  }

  let L = C.lights_fragment_begin;
  const cut = (startMark: string, endMark: string, repl: string) => {
    const a = L.indexOf(startMark), b = L.indexOf(endMark, a);
    if (a < 0 || b < 0) { console.error('[atmosphere] shader chunk layout changed:', startMark); return; }
    L = L.slice(0, a) + repl + L.slice(b);
  };
  // directional lights: all cascades are the same sun → shade once
  cut('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', '#if ( NUM_RECT_AREA_LIGHTS > 0 )', /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	getDirectionalLightInfo( directionalLights[ 0 ], directLight );
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
		if ( receiveShadow && dot( geometryNormal, directLight.direction ) > ATMO_SHADOW_NDL ) directLight.color *= atmoSunShadow();
	#endif
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif

`);
  // point lights belong to the lamp pool: specular glints only (their diffuse is deferred, see lamps.ts); skip when out of range
  L = L.replace(/(getPointLightInfo\( pointLight, geometryPosition, directLight \);[\s\S]*?)(RE_Direct\( directLight[^;]*;)/, '$1if ( directLight.visible ) { vec3 atmoKeep = reflectedLight.directDiffuse, atmoSpec = reflectedLight.directSpecular; $2 reflectedLight.directDiffuse = atmoKeep;\n#ifdef STANDARD\n reflectedLight.directSpecular = mix( reflectedLight.directSpecular, atmoSpec, smoothstep( 0.35, 0.65, material.roughness ) );\n#endif\n }');
  L = L.replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );',
    'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );\n\tfloat atmoOpen = atmoOpenSky( cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz );\n\tirradiance += atmoOpen * atmoAmbient( normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz ) );');
  // foliage and other translucent materials may want the sun on their back side: keep shadows there
  C.lights_fragment_begin = `#ifndef ATMO_SHADOW_NDL\n#define ATMO_SHADOW_NDL 0.0\n#endif\n${L}`;

  // environment = specular only; diffuse ambient comes from the ambient cube (same for Standard, Lambert, Phong)
  C.lights_fragment_maps = C.lights_fragment_maps
    .replace('irradiance += getIBLIrradiance( geometryNormal );', '')
    .replace('radiance += iblRadiance;', `
		// reflections sinking below the horizon see the lit ground, rough ones are mostly occluded by the street
		radiance += iblRadiance * atmoOpen * uAtmo[14].w * mix( 1.0, 0.30, smoothstep( 0.25, 0.8, material.roughness ) );`);
  if (C.lights_fragment_maps.includes('getIBLIrradiance')) console.error('[atmosphere] lights_fragment_maps layout changed');

  // ── tone mapping used when the post system is absent (post applies the same curve itself)
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }', `${GRADE_GLSL}\nvec3 CustomToneMapping( vec3 color ) { return odessaGrade( color * toneMappingExposure ); }`);
}

/** Scene-linear → display-linear: filmic curve + "summer memory" grade. */
export const GRADE_GLSL = /* glsl */`
vec3 odessaCurve( vec3 x ) {
	// Hable-style shoulder, tuned: 0.18 → 0.16, soft toe, white at 7
	const float A = 0.26, B = 0.30, C = 0.10, D = 0.22, E = 0.012, F = 0.30, W = 7.0;
	x *= 2.3;
	vec3 v = ( x * ( A * x + C * B ) + D * E ) / ( x * ( A * x + B ) + D * F ) - E / F;
	float w = ( W * 2.3 * ( A * W * 2.3 + C * B ) + D * E ) / ( W * 2.3 * ( A * W * 2.3 + B ) + D * F ) - E / F;
	return v / w;
}
vec3 odessaGrade( vec3 c ) {
	c = max( c, vec3( 0.0 ) );
	// highlights lose saturation the way film does, instead of clipping to pure hue
	float l0 = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c = mix( c, vec3( l0 ), 0.18 * smoothstep( 1.2, 8.0, l0 ) );
	vec3 perChannel = odessaCurve( c );
	float pk = max( c.r, max( c.g, c.b ) ) + 1e-5;
	vec3 hueKept = c / pk * odessaCurve( vec3( pk ) ).r;
	c = clamp( mix( perChannel, hueKept, 0.35 ), 0.0, 1.0 );
	// split tone: warm lights, turquoise-blue shade, slightly lifted (faded) blacks
	float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c *= mix( vec3( 0.985, 1.0, 1.018 ), vec3( 1.03, 1.0, 0.955 ), smoothstep( 0.02, 0.55, l ) );
	c = mix( vec3( l ), c, 1.10 );
	c = c * 0.984 + vec3( 0.0040, 0.0043, 0.0052 );
	return clamp( c, 0.0, 1.0 );
}
`;
