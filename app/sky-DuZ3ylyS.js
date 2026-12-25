import{$t as s,A as i,C as a,Ct as e,F as t,Gt as n,I as o,St as r,W as c,Z as l,bn as u,en as d,g as f,gn as p,h,ln as g,m,mt as _,nt as ee,ot as v,rt as te,w,wt as b,xn as ne,z as re,zt as ie}from"./index-CJoQp6-a.js";var x=new Float32Array(112),S={value:x};function ae(e,t,n,r,i){let a=e*4;x[a]=t,x[a+1]=n,x[a+2]=r,x[a+3]=i}var C=`
#ifndef ATMO_COMMON
#define ATMO_COMMON
uniform vec4 uAtmo[28];
// 0 true sun dir, night | 1 haze density /m, 1/scale height, rayleigh scale, max fog | 2..9 horizon colour by sqrt(azimuth from sun)
// 10 ambient up | 11 ambient down | 12 ambient toward the sun azimuth | 13 ambient away | 14 sun azimuth xz, shadow filter scale, env specular
// 15 light colour (sun or moon, pre-exposed) | 16 ambient luminance, golden-hour factor, passages in use, 0 | 17 shadow taps (0: one, 1: four, 2: nine), direction to the light in use (sun or moon)
// 18.. carriage passages, two each: centre xz, unit axis xz | half length, half width, ceiling y, strength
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
	#if 4 > 0
	for ( int i = 0; i < 4; i ++ ) {
		if ( float( i ) >= uAtmo[16].z ) break;
		vec4 a = uAtmo[ 18 + i * 2 ], b = uAtmo[ 19 + i * 2 ];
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
`,oe=`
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
					if ( ATMO_SHADOW_NDL > -1.0 && uAtmo[ 26 ][ i ] > 0.0 )   // leaves skip it: a crown shading itself needs no penumbra
						h = atmoSoftShadow( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, directionalLightShadows[ i ].shadowBias, directionalLightShadows[ i ].shadowRadius, c, h, uAtmo[ 26 ][ i ], uAtmo[ 27 ][ i ] );
					lit -= w * ( 1.0 - h );
					remain -= w;
				}
			}
		}
		#pragma unroll_loop_end
		return lit;
	}
#endif
`,se=`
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
`,y=!1;function ce(){if(y)return;y=!0;let e=m;e.fog_pars_vertex=`
#ifdef USE_FOG
	varying vec3 vAtmoView;
#endif
`,e.fog_vertex=`
#ifdef USE_FOG
	vAtmoView = mvPosition.xyz;
#endif
`,e.fog_pars_fragment=`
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
	${C}
#endif
`,e.fog_fragment=`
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
`;let t={...f.fog,uAtmo:S};f.fog.uAtmo=t.uAtmo;for(let e of Object.values(h))e.uniforms&&(e.uniforms.uAtmo=S);e.lights_pars_begin=`${C}
${e.lights_pars_begin}`,e.shadowmap_pars_fragment=`${e.shadowmap_pars_fragment}
${oe}`;let n=e.shadowmap_vertex;n=n.replace(/#ifdef HAS_NORMAL[\s\S]*?#endif/,`vec3 shadowWorldNormal = ( vec4( transformedNormal, 0.0 ) * viewMatrix ).xyz;
	{ float atmoL = dot( shadowWorldNormal, shadowWorldNormal ); shadowWorldNormal = atmoL > 1e-12 ? shadowWorldNormal * inversesqrt( atmoL ) : vec3( 0.0 ); }`),!(n=n.replace(`shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );`,`shadowWorldPosition = worldPosition + vec4( atmoShadowPush( shadowWorldNormal, directionalShadowMatrix[ i ], directionalLightShadows[ i ].shadowNormalBias ), 0.0 );`)).includes(`atmoShadowPush`)||n.includes(`HAS_NORMAL`)?console.error(`[atmosphere] shadowmap_vertex layout changed`):(e.shadowmap_vertex=n,e.shadowmap_pars_vertex=`${e.shadowmap_pars_vertex}
${se}`);let r=e.lights_fragment_begin;((e,t,n)=>{let i=r.indexOf(e),a=r.indexOf(t,i);i<0||a<0?console.error(`[atmosphere] shader chunk layout changed:`,e):r=r.slice(0,i)+n+r.slice(a)})(`#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`,`#if ( NUM_RECT_AREA_LIGHTS > 0 )`,`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	getDirectionalLightInfo( directionalLights[ 0 ], directLight );
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
		if ( receiveShadow && dot( geometryNormal, directLight.direction ) > ATMO_SHADOW_NDL ) directLight.color *= atmoSunShadow();
	#endif
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif

`),r=r.replace(/(getPointLightInfo\( pointLight, geometryPosition, directLight \);[\s\S]*?)(RE_Direct\( directLight[^;]*;)/,`$1if ( directLight.visible ) { vec3 atmoKeep = reflectedLight.directDiffuse, atmoSpec = reflectedLight.directSpecular; $2 reflectedLight.directDiffuse = atmoKeep;
#ifdef STANDARD
 reflectedLight.directSpecular = mix( reflectedLight.directSpecular, atmoSpec, smoothstep( 0.35, 0.65, material.roughness ) );
#endif
 }`),r=r.replace(`vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );`,`vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	float atmoOpen = atmoOpenSky( cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz );
	irradiance += atmoOpen * atmoAmbient( normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz ) );`),e.lights_fragment_begin=`#ifndef ATMO_SHADOW_NDL
#define ATMO_SHADOW_NDL 0.0
#endif
${r}`,e.lights_fragment_maps=e.lights_fragment_maps.replace(`irradiance += getIBLIrradiance( geometryNormal );`,``).replace(`radiance += iblRadiance;`,`
		// reflections sinking below the horizon see the lit ground, rough ones are mostly occluded by the street
		radiance += iblRadiance * atmoOpen * uAtmo[14].w * mix( 1.0, 0.30, smoothstep( 0.25, 0.8, material.roughness ) );`),e.lights_fragment_maps.includes(`getIBLIrradiance`)&&console.error(`[atmosphere] lights_fragment_maps layout changed`),e.tonemapping_pars_fragment=e.tonemapping_pars_fragment.replace(`vec3 CustomToneMapping( vec3 color ) { return color; }`,`${T}
vec3 CustomToneMapping( vec3 color ) { return odessaGrade( color * toneMappingExposure ); }`)}var T=`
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
`,E=16,D={street:{c:0,size:1.5,range:22,intensity:1},bulb:{c:1,size:.9,range:14,intensity:.8},sign:{c:2,size:.6,range:10,intensity:.7},glow:{c:3,size:1.2,range:0,intensity:1},facade:{c:2,size:.01,range:16,intensity:.9},shop:{c:2,size:.5,range:9,intensity:.7}},O=0xffc88c,k=0xff9836,le=0xf0f3f6,A=0xffc283,ue={heritage:A,park:A,arterial:k,street:k,lane:k,yard:A,entrance:A},de=.12,et=new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),j=new i,tt=new i(1,.86,.66);function M(e,t){let n=new ee;n.setAttribute(`position`,new a(et,3)),n.setIndex([0,1,2,0,2,3]);let r=new te(new Float32Array(e*E),E,1);return r.setUsage(t),n.setAttribute(`aPos`,new v(r,4,0)),n.setAttribute(`aCol`,new v(r,4,4)),n.setAttribute(`aDir`,new v(r,4,8)),n.setAttribute(`aMisc`,new v(r,4,12)),n.instanceCount=0,{g:n,b:r,max:e}}var N=`
attribute vec4 aPos, aCol, aDir, aMisc; uniform float uTime;
float lampOn() {
	if ( aMisc.x <= 0.0 ) return 1.0;
	float n = uAtmo[0].w, k = smoothstep( aMisc.x, aMisc.x + 0.06, n );
	// a tired sodium tube here and there
	if ( aMisc.z > 0.988 ) k *= 0.55 + 0.45 * step( 0.12, fract( sin( floor( uTime * 7.0 ) * 12.9 + aMisc.z * 78.2 ) * 43758.5 ) );
	return k;
}`,P={uGBuf:{value:null},uProj:{value:new ne},uCamWorld:{value:new e}},F=`
uniform sampler2D uGBuf; uniform vec4 uProj; uniform mat4 uCamWorld;
vec3 octDecode( vec2 e ) { vec3 n = vec3( e, 1.0 - abs( e.x ) - abs( e.y ) ); if ( n.z < 0.0 ) n.xy = ( 1.0 - abs( n.yx ) ) * vec2( n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0 ); return normalize( n ); }
vec3 viewPos( vec2 uv, float z ) { vec2 p = uv * 2.0 - 1.0; return vec3( ( p + uProj.zw ) / uProj.xy, -1.0 ) * z; }
`,nt=`
${C}
${N}
varying vec3 vL; varying vec4 vC; varying vec4 vD; varying float vR; varying float vK; varying vec2 vUv;
void main() {
	float on = lampOn(), R = aPos.w;
	vec3 c = ( viewMatrix * vec4( aPos.xyz, 1.0 ) ).xyz;
	float dist = length( c );
	on *= 1.0 - smoothstep( 1500.0, 2600.0, dist );
	gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
	vL = aPos.xyz; 
	// chromatic adaptation: under a lantern a blue shirt still looks blue. The glow sprite keeps the lamp's own colour.
	vec3 cl = mix( aCol.rgb, vec3( dot( aCol.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), aMisc.w );
	vC = vec4( cl * on, 1.0 ); vD = aDir; vR = R; vK = aCol.w; vUv = vec2( 0.0 );
	if ( on < 0.004 || aCol.w > 2.5 || c.z > R || R <= 0.0 ) return;
	// sphere against the side planes: a lamp level with the camera but far to the side used to cost a full-screen rectangle
	vec2 pk = vec2( projectionMatrix[0][0], projectionMatrix[1][1] );
	if ( any( greaterThan( ( pk * abs( c.xy ) + c.z ) / sqrt( pk * pk + 1.0 ), vec2( R ) ) ) ) return;
	vec4 b = vec4( -1.0, -1.0, 1.0, 1.0 );
	float zn = - c.z - R, zf = - c.z + R;
	if ( zn > 0.2 ) {
		vec2 lo = ( c.xy - R ) * vec2( projectionMatrix[0][0], projectionMatrix[1][1] ), hi = ( c.xy + R ) * vec2( projectionMatrix[0][0], projectionMatrix[1][1] );
		b.xy = min( lo / zn, lo / zf ); b.zw = max( hi / zn, hi / zf );
		if ( b.x > 1.0 || b.y > 1.0 || b.z < -1.0 || b.w < -1.0 ) return;
		b = clamp( b, -1.0, 1.0 );
	}
	vec2 p = mix( b.xy, b.zw, position.xy * 0.5 + 0.5 );
	vUv = p * 0.5 + 0.5;
	gl_Position = vec4( p, 0.5, 1.0 );
}`,rt=`
precision highp float;
${F}
varying vec3 vL; varying vec4 vC; varying vec4 vD; varying float vR; varying float vK; varying vec2 vUv;
void main() {
	vec4 g = texture2D( uGBuf, vUv );
	if ( g.z > 6000.0 ) discard;
	vec3 P = ( uCamWorld * vec4( viewPos( vUv, g.z ), 1.0 ) ).xyz;
	vec3 L = vL - P; float d2 = dot( L, L ), d = sqrt( d2 );
	if ( d > vR ) discard;
	L /= max( d, 1e-3 );
	vec3 n = mat3( uCamWorld ) * octDecode( g.xy );
	float w = d / vR; w = 1.0 - w * w * w * w; w *= w;
	float a = w / ( 1.0 + max( d2, 7.0 ) / ( vK > 0.5 && vK < 1.5 ? 7.0 : 16.0 ) );   // no hot spot closer than ~2.6 m
	float ndl = dot( n, L ), wrap = vK < 0.5 ? 0.12 : 0.25;
	a *= clamp( ( ndl + wrap ) / ( 1.0 + wrap ), 0.0, 1.0 );
	if ( vK < 0.5 && vD.w < -1.5 ) a *= mix( 0.45, 1.0, smoothstep( -0.10, 0.55, L.y ) );   // globe lanterns light the crowns above them too
	if ( vD.w > -1.0 ) {
		float c = dot( - L, vD.xyz );
		a *= smoothstep( vD.w - 0.02, mix( vD.w, 1.0, 0.45 ), c ) * 2.4;
		a *= ( 1.0 + max( d2, 7.0 ) / 7.0 ) / ( 1.0 + d2 / 90.0 );                 // focused beam carries farther
	}
	gl_FragColor = vec4( vC.rgb * a, a );
}`,it=`
${N.replace(`uniform float uTime;`,`uniform float uTime, uPxH;`)}
#include <common>
#include <fog_pars_vertex>
varying vec2 vP; varying vec3 vC; varying float vCore;
void main() {
	float on = lampOn();
	vec4 mvPosition = viewMatrix * vec4( aPos.xyz, 1.0 );
	float dist = length( mvPosition.xyz );
	float size = aMisc.y * 0.5;
	float px = size * projectionMatrix[1][1] * uPxH * 0.5 / max( dist, 0.1 );   // radius in pixels
	float k = max( 1.0, 1.7 / px );                                               // never below 1.7 px
	size *= k;
	mvPosition.xyz *= 1.0 - min( 0.35, dist * 0.2 ) / dist;
	mvPosition.xy += position.xy * size;
	vP = position.xy; vCore = 1.0 / ( k * sqrt( k ) );
	vC = aCol.rgb * on * 0.6;
	#include <fog_vertex>
	gl_Position = on < 0.004 || mvPosition.z > 0.0 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * mvPosition;
}`.replace(`attribute vec4 aPos`,`${C}
attribute vec4 aPos`),at=`
#define ATMO_FOG_ADDITIVE
#include <common>
#include <fog_pars_fragment>
varying vec2 vP; varying vec3 vC; varying float vCore;
void main() {
	float r = length( vP ); if ( r > 1.0 ) discard;
	float e = 1.0 - r;
	// no wide faint skirt: the composite reads scene colour as albedo and would light it up as a disc on leaves behind the lantern (bloom makes the halo)
	float a = ( 0.55 * exp( - r * r * 26.0 ) + 1.6 * exp( - r * r * 170.0 ) ) * smoothstep( 0.0, 0.5, e );
	gl_FragColor = vec4( vC * a * vCore, 1.0 );
	#include <fog_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,ot=class{groups=new Map;count=0;dirty=!1;still=M(4096,g);moving=M(512,re);dyn=new Set;glow;volStill;volMove;volMat;glowMat;volumes=new s;real=[];emissive=new Map;lastEm=-1;lastPick=new u(1e9,0,0);picks=[];ctx;warned=new Set;warn(e,t){this.warned.has(e)||(this.warned.add(e),console.warn(`[lights] `+t))}constructor(e){this.ctx=e;let t=e.gfx.uniforms.uTime;this.volMat=new d({vertexShader:nt,fragmentShader:rt,uniforms:{uAtmo:S,uTime:t,...P},depthTest:!1,depthWrite:!1,transparent:!0,blending:5,blendSrc:201,blendDst:201,side:2}),this.glowMat=new d({vertexShader:it,fragmentShader:at,fog:!0,uniforms:{...p.clone(f.fog),uAtmo:S,uTime:t,uPxH:{value:900}},depthWrite:!1,transparent:!0,blending:2}),this.glow=new b(this.still.g,this.glowMat),this.glow.frustumCulled=!1,this.glow.renderOrder=900,this.glow.name=`lamp-glows`,e.scene.add(this.glow),this.volStill=new b(this.still.g,this.volMat),this.volMove=new b(this.moving.g,this.volMat),this.volStill.frustumCulled=this.volMove.frustumCulled=!1,this.volumes.add(this.volStill,this.volMove),this.rebuildReal()}get lampCount(){return this.count}get active(){return this.ctx.time.night>.02&&(this.count>0||this.dyn.size>0)}rebuildReal(){let e=this.ctx.settings.quality===`high`||this.ctx.settings.quality===`ultra`?4:0;for(;this.real.length>e;)this.real.pop().removeFromParent();for(;this.real.length<e;){let e=new ie(0xffffff,0,20,2);e.name=`lamp-specular`,this.real.push(e),this.ctx.scene.add(e)}}addGroup(e,t){if(this.removeGroup(e),!t?.length)return;let n=e.split(`:`).slice(0,e.startsWith(`landmark`)?2:1).join(`:`),r=new Float32Array(t.length*E),i=0;for(let e of t){let t=e.kind??`street`,a=Object.hasOwn(D,t)?D[t]:void 0;a||=(this.warn(`kind:`+t+n,`unknown lamp kind "${t}" from ${n}: treated as "bulb"`),D.bulb);let o=e.range??a.range,s=e.intensity??a.intensity,c=e.size??a.size;if(!Number.isFinite(e.x+e.y+e.z)||!Number.isFinite(o+s+c)||s<=0||c<0||o<0||o===0&&a.c!==3){this.warn(`bad:`+n,`dropped a lamp from ${n}: x ${e.x} y ${e.y} z ${e.z} range ${e.range} intensity ${e.intensity} size ${e.size}`);continue}let l=i++*E;j.set(e.led?le:e.role&&ue[e.role]!==void 0?ue[e.role]:e.color??O),Number.isFinite(j.r+j.g+j.b)||(this.warn(`colour:`+n,`bad lamp colour ${e.color} from ${n}`),j.set(O));let u=Math.max(j.r,j.g,j.b,1);j.setRGB(Math.max(0,j.r)/u,Math.max(0,j.g)/u,Math.max(0,j.b)/u);let d=Math.sin(e.x*12.9898+e.z*78.233)*43758.5453,f=d-Math.floor(d),p=s*5;r[l]=e.x,r[l+1]=e.y,r[l+2]=e.z,r[l+3]=o,r[l+4]=j.r*p,r[l+5]=j.g*p,r[l+6]=j.b*p,r[l+7]=a.c,r[l+11]=-2,r[l+12]=e.nightOnly===!1?0:.3+f*.22,r[l+13]=c,r[l+14]=f,r[l+15]=de}i&&(i<t.length&&(r=r.slice(0,i*E)),this.groups.set(e,r),this.count+=i,this.dirty=!0)}removeGroup(e){let t=this.groups.get(e);t&&(this.groups.delete(e),this.count-=t.length/E,this.dirty=!0)}dynamic(e={}){let t={position:e.position??new u,direction:e.direction??new u(0,0,-1),color:e.color??new i(1,1,1),intensity:e.intensity??0,range:e.range??20,cone:e.cone??0,remove:()=>{this.dyn.delete(t)}};return this.dyn.add(t),t}nightEmissive(e,t=1,n=0){return this.emissive.set(e,{n:t,d:n}),this.lastEm=-1,e.addEventListener(`dispose`,()=>this.emissive.delete(e)),e}update(){let{ctx:e}=this;if(this.glowMat.uniforms.uPxH.value=e.renderer.domElement.height,this.dirty){this.dirty=!1,this.count>this.still.max&&(this.still.g.dispose(),this.still=M(Math.ceil(this.count*1.5),g),this.glow.geometry=this.volStill.geometry=this.still.g);let e=0,t=this.still.b.array;for(let n of this.groups.values())t.set(n,e),e+=n.length;this.still.b.clearUpdateRanges(),this.still.b.addUpdateRange(0,e),this.still.b.needsUpdate=!0,this.still.g.instanceCount=this.count,this.lastPick.x=1e9}let t=e.time.night;this.glow.visible=this.count>0;let n=0,r=this.moving.b.array,i=e.focus;for(let e of this.dyn){if(!(e.intensity>0)||!(e.range>0)||n>=this.moving.max||!Number.isFinite(e.position.x+e.position.y+e.position.z+e.color.r+e.color.g+e.color.b)||Math.abs(e.position.x-i.x)>900||Math.abs(e.position.z-i.z)>900)continue;let a=n++*E,o=e.intensity*2.2*Math.min(1,.15+t);r[a]=e.position.x,r[a+1]=e.position.y,r[a+2]=e.position.z,r[a+3]=e.range,r[a+4]=e.color.r*o,r[a+5]=e.color.g*o,r[a+6]=e.color.b*o,r[a+7]=1,r[a+8]=e.direction.x,r[a+9]=e.direction.y,r[a+10]=e.direction.z,r[a+11]=e.cone>0?Math.cos(e.cone):-2,r[a+12]=0,r[a+13]=0,r[a+14]=0,r[a+15]=.15}if(this.moving.g.instanceCount=n,n&&(this.moving.b.clearUpdateRanges(),this.moving.b.addUpdateRange(0,n*E),this.moving.b.needsUpdate=!0),this.volMove.visible=n>0,Math.abs(t-this.lastEm)>.004){this.lastEm=t;for(let[e,n]of this.emissive)e.emissiveIntensity=n.d+(n.n-n.d)*t}this.pickReal(t)}inPass(e){let t=new u,n=e.projectionMatrix.elements,r=this.ctx.time.night,i={},a=0,o=0;for(let[s,c]of this.groups)for(let l=0;l<c.length;l+=E){let u=c[l+3];if(c[l+7]>2.5||u<=0||c[l+12]>0&&r<=c[l+12]||(t.set(c[l],c[l+1],c[l+2]).applyMatrix4(e.matrixWorldInverse),t.z>u||t.length()>2600)||(n[0]*Math.abs(t.x)+t.z)/Math.hypot(n[0],1)>u||(n[5]*Math.abs(t.y)+t.z)/Math.hypot(n[5],1)>u)continue;let d=1,f=-t.z-u,p=-t.z+u;if(f>.2){let e=(e,t,n)=>[Math.max(-1,Math.min(e*n/f,e*n/p)),Math.min(1,Math.max(t*n/f,t*n/p))],r=e(t.x-u,t.x+u,n[0]),i=e(t.y-u,t.y+u,n[5]);if(r[0]>=r[1]||i[0]>=i[1])continue;d=(r[1]-r[0])*(i[1]-i[0])/4}let h=s.startsWith(`infra:flood`)?`flood`:s.split(`:`)[0];i[h]=(i[h]??0)+1,a++,o+=d}return{registered:this.count,inPass:a,moving:this.moving.g.instanceCount,screens:+o.toFixed(1),by:i}}pickReal(e){let t=this.real.length;if(!t)return;if(e<.25||!this.count){for(let e of this.real)e.intensity=0;return}let n=this.ctx.camera.position;if(this.lastPick.distanceToSquared(n)>.25){this.lastPick.copy(n);let e=this.picks;e.length=0;for(let r of this.groups.values()){let i=r[0]-n.x,a=r[2]-n.z;if(!(i*i+a*a>64e4))for(let i=0;i<r.length;i+=E){if(r[i+7]>1.5)continue;let a=r[i]-n.x,o=r[i+1]-n.y,s=r[i+2]-n.z,c=a*a+o*o+s*s;if(c>6400||e.length>t&&c>=e[e.length-1].d)continue;let l=e.length;for(;l>0&&e[l-1].d>c;)l--;e.splice(l,0,{o:i,g:r,d:c}),e.length>t+1&&e.pop()}}}let r=this.picks.length>t?Math.sqrt(this.picks[t].d):80;this.real.forEach((t,n)=>{let i=this.picks[n];if(!i){t.intensity=0;return}let{o:a,g:o}=i,s=Math.max(o[a+4],o[a+5],o[a+6],.001)*.5;t.position.set(o[a],o[a+1],o[a+2]),t.color.setRGB(o[a+4],o[a+5],o[a+6]).multiplyScalar(.5/s).lerp(tt,.2),t.distance=o[a+3]*1.4;let c=o[a+12],l=c<=0?1:Math.min(1,Math.max(0,(e-c)/.06));t.intensity=50*s*l*Math.min(1,Math.max(0,(r-Math.sqrt(i.d))/5))})}},I=6360,L=6460,R=[.005802,.013558,.0331],z=8,B=1.2,V=[65e-5,.001881,85e-6],H={sca:.0085,abs:.0011,g:.78},U=96,W=32,G=new Float32Array(9216),K=24,st=8,ct=new Float32Array(576);function lt(e){return[Math.exp(-e/z),Math.exp(-e/B),Math.max(0,1-Math.abs(e-25)/15)]}function q(e,t,n){let r=e*e*(t*t-1)+n*n;return r<0?-1:-e*t+Math.sqrt(r)}function ut(e,t){return t<0&&e*e*(t*t-1)+I*I>=0}var dt=e=>{let t=e*2-1;return Math.sign(t)*t*t*1},en=e=>.5+.5*Math.sign(e)*Math.sqrt(Math.min(1,Math.abs(e))),J=[0,0,0],tn=[0,0,0];function Y(e,t,n){return rn(G,U,W,en(t),Math.sqrt(Math.max(0,e)/100),n)}function nn(e,t,n){return rn(ct,K,st,en(t),Math.sqrt(Math.max(0,e)/100),n)}function rn(e,t,n,r,i,a){let o=Math.min(t-1.001,Math.max(0,r*(t-1))),s=Math.min(n-1.001,Math.max(0,i*(n-1))),c=o|0,l=s|0,u=o-c,d=s-l,f=(l*t+c)*3,p=f+t*3,h=(1-u)*(1-d),g=u*(1-d),m=(1-u)*d,_=u*d;for(let t=0;t<3;t++)a[t]=e[f+t]*h+e[f+3+t]*g+e[p+t]*m+e[p+3+t]*_;return a}function an(){for(let e=0;e<W;e++)for(let t=0;t<U;t++){let n=I+(e/31)**2*100+.001,r=dt(t/95),i=(e*U+t)*3,a=-Math.sqrt(Math.max(0,1-(I/n)**2)),o=Math.min(1,Math.max(0,(r-a+.012)/.018));if(o<=0){G[i]=G[i+1]=G[i+2]=0;continue}let s=Math.max(r,a+1e-4),c=q(n,s,L),l=0,u=0,d=0,f=0;for(let e=0;e<48;e++){let t=c*((e+1)/48)**2,r=(f+t)/2,i=t-f;f=t;let a=lt(Math.max(0,Math.sqrt(n*n+r*r+2*n*r*s)-I));l+=a[0]*i,u+=a[1]*i,d+=a[2]*i}for(let e=0;e<3;e++)G[i+e]=o*Math.exp(-(l*R[e]+u*(H.sca+H.abs)+d*V[e]))}for(let e=0;e<st;e++)for(let t=0;t<K;t++){let n=I+((e/7)**2*100*.98+.01),r=dt(t/23),i=[0,0,0],a=[0,0,0];for(let e=0;e<32;e++){let t=1-2*(e+.5)/32,o=e*2.399963,s=Math.sqrt(1-t*t),c=t*r+s*Math.cos(o)*Math.sqrt(Math.max(0,1-r*r)),l=ut(n,t),u=l?-n*t-Math.sqrt(Math.max(0,n*n*(t*t-1)+I*I)):q(n,t,L),d=[1,1,1],f=0;for(let e=0;e<16;e++){let o=u*((e+1)/16)**1.6,s=(f+o)/2,l=o-f;f=o;let p=Math.sqrt(n*n+s*s+2*n*s*t),h=Math.max(0,p-I),g=lt(h);Y(h,(n*r+s*c)/p,J);for(let e=0;e<3;e++){let t=g[0]*R[e]+g[1]*H.sca,n=t+g[1]*H.abs+g[2]*V[e]+1e-9,r=Math.exp(-n*l),o=(1-r)/n;i[e]+=d[e]*t*J[e]*o*(1/(4*Math.PI)),a[e]+=d[e]*t*o,d[e]*=r}}if(l){let e=I,t=(n*r+u*c)/e;Y(0,t,J);for(let e=0;e<3;e++)i[e]+=d[e]*J[e]*Math.max(0,t)*.25/Math.PI}}let o=(e*K+t)*3;for(let e=0;e<3;e++)ct[o+e]=i[e]/32/(1-Math.min(.95,a[e]/32))}}var on=.12;function sn(e,t,n,r){let i=6360.12,a=Math.sin(e),o=a*n+Math.cos(e)*Math.cos(t)*Math.sqrt(Math.max(0,1-n*n)),s=Math.min(q(i,a,L),900),c=3/(16*Math.PI)*(1+o*o),l=H.g,u=l*l,d=3/(8*Math.PI)*((1-u)*(1+o*o))/((2+u)*Math.max(1e-4,1+u-2*l*o)**1.5),f=1,p=1,h=1;r[0]=r[1]=r[2]=0;let g=0;for(let e=0;e<22;e++){let t=s*((e+1)/22)**2.4,l=g+(t-g)*.45,u=t-g;g=t;let m=Math.sqrt(i*i+l*l+2*i*l*a),_=Math.max(0,m-I),ee=Math.exp(-_/z),v=Math.exp(-_/B),te=Math.max(0,1-Math.abs(_-25)/15),w=(i*n+l*o)/m;Y(_,w,J),nn(_,w,tn);for(let e=0;e<3;e++){let t=ee*R[e],n=v*H.sca,i=t+n+v*H.abs+te*V[e]+1e-9,a=J[e]*(t*c+n*d)+tn[e]*(t+n),o=e===0?f:e===1?p:h,s=Math.exp(-i*u);r[e]+=o*a*(1-s)/i,e===0?f*=s:e===1?p*=s:h*=s}}return r}function cn(e,t){return Y(on,e,t)}var ln=e=>Math.PI*(e/63)**2,un=e=>Math.PI/2*(e/47)**2,dn=class{data=new Float32Array(9216);work=new Float32Array(9216);row=48;sunY=0;start(e){this.sunY=e,this.row=0}get busy(){return this.row<48}step(e){if(this.row>=48)return!1;let t=[0,0,0];for(let n=0;n<e&&this.row<48;n++,this.row++){let e=un(this.row);for(let n=0;n<64;n++){sn(e,ln(n),this.sunY,t);let r=(this.row*64+n)*3;this.work[r]=t[0],this.work[r+1]=t[1],this.work[r+2]=t[2]}}if(this.row<48)return!1;let n=this.data;return this.data=this.work,this.work=n,!0}},X=`
uniform sampler2D uSkyLut, uCloudA, uCloudB;
uniform float uCloudMix;
uniform vec3 uCloudSun, uCloudAmb;
vec3 skyLut( vec3 d ) {
	vec2 h = d.xz / max( 1e-5, length( d.xz ) );
	float phi = acos( clamp( dot( h, uAtmo[14].xy ), -1.0, 1.0 ) );
	float el = asin( clamp( d.y, 0.0, 1.0 ) );
	vec2 uv = vec2( sqrt( phi * 0.31830989 ), sqrt( el * 0.63661977 ) );
	return texture2D( uSkyLut, ( uv * vec2( 63.0, 47.0 ) + 0.5 ) / vec2( 64.0, 48.0 ) ).rgb;
}
vec4 cloudSample( vec3 d ) {
	vec2 uv = vec2( atan( d.z, d.x ) * 0.15915494, sqrt( asin( clamp( d.y, 0.0, 1.0 ) ) * 0.63661977 ) );
	return mix( textureLod( uCloudA, uv, 0.0 ), textureLod( uCloudB, uv, 0.0 ), uCloudMix );
}
/** clouds over sky; keeps the horizon in the same haze that swallows the city */
vec3 applyClouds( vec3 sky, vec3 d, out float cover ) {
	vec4 c = cloudSample( d );
	float fade = smoothstep( 0.004, 0.05, d.y );
	c *= fade; cover = c.a;
	if ( c.a < 0.002 ) return sky;
	vec3 col = c.r * uCloudSun + c.g * uCloudAmb;
	float dist = c.b / c.a * 60000.0;
	vec3 T = exp( - dist * vec3( 1.7e-5, 2.0e-5, 2.6e-5 ) );
	col = col * T + sky * c.a * ( 1.0 - T );
	return sky * ( 1.0 - c.a ) + col;
}
vec3 atmoSky( vec3 d ) {
	d.y = max( d.y, 0.0 );
	vec3 s = mix( atmoHorizon( d ), skyLut( d ), smoothstep( 0.0, 0.035, d.y ) );
	float cv; return applyClouds( s, d, cv );
}
`,Z={uAtmo:S,uSkyLut:{value:null},uCloudA:{value:null},uCloudB:{value:null},uCloudMix:{value:0},uCloudSun:{value:new i},uCloudAmb:{value:new i},uSunDisc:{value:new i},uMoonDir:{value:new u(0,1,0)},uMoonCol:{value:new i},uEq:{value:new r},uTime:{value:0},uGround:{value:new i}},Q=new Uint16Array(12288),$=new t(Q,64,48,n,l);$.minFilter=$.magFilter=_,$.generateMipmaps=!1,Z.uSkyLut.value=$;function er(e){let t=o.toHalfFloat;for(let n=0,r=0;n<e.length;n+=3,r+=4)Q[r]=t(e[n]),Q[r+1]=t(e[n+1]),Q[r+2]=t(e[n+2]),Q[r+3]=15360;$.needsUpdate=!0}var tr=`
varying vec3 vDir;
void main() {
	vec2 p = position.xy;
	vec3 v = vec3( ( p.x + projectionMatrix[2][0] ) / projectionMatrix[0][0], ( p.y + projectionMatrix[2][1] ) / projectionMatrix[1][1], - 1.0 );
	vDir = ( vec4( v, 0.0 ) * viewMatrix ).xyz;
	#ifdef USE_REVERSED_DEPTH_BUFFER
		gl_Position = vec4( p, 0.0, 1.0 );
	#else
		gl_Position = vec4( p, 1.0, 1.0 );
	#endif
}`,nr=`
varying vec3 vDir;
${C}
${X}
uniform vec3 uSunDisc, uMoonDir, uMoonCol, uGround; uniform mat3 uEq; uniform float uTime;
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1.0 ), f.x ), f.y ); }
float fb( vec2 p ) { return vn( p ) * 0.5 + vn( p * 2.1 + 3.1 ) * 0.27 + vn( p * 4.3 + 7.7 ) * 0.15 + vn( p * 8.9 + 1.7 ) * 0.08; }
void main() {
	vec3 d = normalize( vDir );
	#ifdef ENV
		vec3 u = vec3( d.x, abs( d.y ), d.z );
		vec3 sky = atmoSky( u );
		// what a window in a street sees low down: the facades opposite, in the ambient and grazing sun
		float s = 0.5 + 0.5 * dot( normalize( d.xz + 1e-5 ), uAtmo[14].xy );
		float a = atan( d.z, d.x );
		float roof = 0.10 + 0.10 * h21( vec2( floor( a * 9.0 ), 3.0 ) ) ;
		vec3 wall = mix( uAtmo[12].rgb, uAtmo[13].rgb, s ) * 0.22 * vec3( 1.08, 1.0, 0.86 ) + uAtmo[15].rgb * 0.05 * ( 1.0 - s );
		sky = mix( wall, sky, smoothstep( roof, roof + 0.03, d.y ) * 0.65 + 0.35 );
		gl_FragColor = vec4( d.y < 0.0 ? mix( wall, uGround, smoothstep( 0.0, - 0.25, d.y ) ) : sky, 1.0 );
	#else
		vec3 dn = vec3( d.x, max( d.y, 0.0 ), d.z );
		vec3 sky = mix( atmoHorizon( d ), skyLut( dn ), smoothstep( 0.0, 0.035, d.y ) );
		float night = uAtmo[0].w;
		// Milky Way
		if ( night > 0.6 && d.y > 0.0 ) {
			vec3 e = d * uEq; // transpose = inverse: world → equatorial
			const vec3 gp = vec3( -0.8676, -0.1981, 0.4560 ), gc = vec3( -0.0549, -0.8734, -0.4838 );
			float b = dot( e, gp ); vec3 gy = cross( gp, gc );
			float l = atan( dot( e, gy ), dot( e, gc ) );
			float n = fb( vec2( l * 7.0, b * 16.0 ) );
			float band = exp( - b * b * 60.0 ) * ( 0.35 + 0.65 * exp( - l * l * 0.35 ) ) * ( 0.35 + 1.3 * n );
			float rift = smoothstep( 0.52, 0.30, fb( vec2( l * 3.0 + 9.0, b * 14.0 + 2.0 ) ) + abs( b ) * 1.6 );
			sky += vec3( 0.026, 0.028, 0.034 ) * band * ( 1.0 - 0.75 * rift ) * smoothstep( 0.75, 1.0, night ) * smoothstep( 0.08, 0.5, d.y );
		}
		// moon
		float mc = dot( d, uMoonDir );
		if ( mc > 0.9 && uMoonCol.b > 1e-4 ) {
			float haze = smoothstep( - 0.01, 0.2, d.y );
			float ang = acos( clamp( mc, -1.0, 1.0 ) );
			const float MR = 0.0068;
			vec3 mx = normalize( cross( vec3( 0, 1, 0 ), uMoonDir ) ), my = cross( uMoonDir, mx );
			vec2 q = vec2( dot( d, mx ), dot( d, my ) ) / MR;
			float disc = smoothstep( 1.0, 0.90, length( q ) );
			float maria = smoothstep( 0.42, 0.62, fb( q * 1.35 + vec2( 4.3, 1.2 ) ) );
			vec3 mcol = uMoonCol * mix( 1.0, 0.62, maria ) * ( 0.86 + 0.14 * sqrt( max( 0.0, 1.0 - dot( q, q ) ) ) );
			mcol *= mix( vec3( 1.0, 0.62, 0.34 ), vec3( 1.0 ), haze );
			sky = mix( sky, mcol, disc * smoothstep( -0.003, 0.004, d.y ) );
			sky += uMoonCol * ( 0.012 * exp( - ang * 26.0 ) + 0.004 * exp( - ang * 7.0 ) ) * ( 0.3 + 0.7 * haze );
		}
		// sun
		float c = dot( d, uAtmo[0].xyz );
		if ( c > 0.95 ) {
			float ang = acos( min( c, 1.0 ) );
			float r = ang / 0.0060;
			float disc = smoothstep( 1.05, 0.93, r ) * ( 0.55 + 0.45 * sqrt( max( 0.0, 1.0 - r * r ) ) );
			sky += uSunDisc * ( disc + 0.010 * exp( - ang * 45.0 ) + 0.0022 * exp( - ang * 14.0 ) ) * smoothstep( - 0.006, 0.004, d.y );
		}
		float cv; sky = applyClouds( sky, dn, cv );
		gl_FragColor = vec4( sky, 1.0 );
	#endif
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;function rr(e=!1){let t=new w;t.setAttribute(`position`,new c([-1,-1,0,3,-1,0,-1,3,0],3));let n=new d({vertexShader:tr,fragmentShader:nr,uniforms:Z,defines:e?{ENV:1}:{},depthWrite:!1,depthTest:!e,fog:!1,side:2}),r=new b(t,n);return r.frustumCulled=!1,r.renderOrder=1e6,r.name=e?`sky-env`:`sky-dome`,r.matrixAutoUpdate=!1,r}export{ae as _,dn as a,ln as c,ot as d,P as f,ce as g,x as h,X as i,cn as l,T as m,Z as n,an as o,C as p,er as r,un as s,rr as t,F as u,S as v};