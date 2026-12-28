import { ATMO_GLSL, GRADE_GLSL } from '../atmosphere/chunks';
import { GBUF_GLSL } from '../atmosphere/lamps';

export const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.5, 1.0 ); }`;

/** depth → half-res view normal (octahedral) + linear depth */
export const GBUF = /* glsl */`
precision highp float;
uniform sampler2D uDepth; uniform vec4 uProj; uniform vec2 uP2; varying vec2 vUv;
float lin( ivec2 p ) {
	float d = texelFetch( uDepth, clamp( p, ivec2( 0 ), textureSize( uDepth, 0 ) - 1 ), 0 ).r;
	#ifndef REVERSED
		d = d * 2.0 - 1.0;
	#endif
	return uP2.y / ( d + uP2.x );
}
vec3 pos( ivec2 p, float z ) { vec2 uv = ( vec2( p ) + 0.5 ) / vec2( textureSize( uDepth, 0 ) ) * 2.0 - 1.0; return vec3( ( uv + uProj.zw ) / uProj.xy, -1.0 ) * z; }
void main() {
	// top-left texel of the 2×2 block; composite upsamples with depth weights
	ivec2 p = ivec2( gl_FragCoord.xy ) * 2;
	float z = lin( p );
	if ( z > 5000.0 ) { gl_FragColor = vec4( 0.0, 0.0, z, 1.0 ); return; }
	vec3 c = pos( p, z );
	float l = lin( p - ivec2( 1, 0 ) ), r = lin( p + ivec2( 1, 0 ) ), b = lin( p - ivec2( 0, 1 ) ), t = lin( p + ivec2( 0, 1 ) );
	float l2 = lin( p - ivec2( 2, 0 ) ), r2 = lin( p + ivec2( 2, 0 ) ), b2 = lin( p - ivec2( 0, 2 ) ), t2 = lin( p + ivec2( 0, 2 ) );
	// pick the side whose slope extrapolates to us: crisp normals at silhouettes
	vec3 dx = abs( 2.0 * l - l2 - z ) < abs( 2.0 * r - r2 - z ) ? c - pos( p - ivec2( 1, 0 ), l ) : pos( p + ivec2( 1, 0 ), r ) - c;
	vec3 dy = abs( 2.0 * b - b2 - z ) < abs( 2.0 * t - t2 - z ) ? c - pos( p - ivec2( 0, 1 ), b ) : pos( p + ivec2( 0, 1 ), t ) - c;
	vec3 n = normalize( cross( dx, dy ) );
	n /= abs( n.x ) + abs( n.y ) + abs( n.z );
	vec2 e = n.z >= 0.0 ? n.xy : ( 1.0 - abs( n.yx ) ) * vec2( n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0 );
	gl_FragColor = vec4( e, z, 1.0 );
}`;

/** horizon-based AO with cosine weighting (GTAO), two scales folded into one search */
export const AO = /* glsl */`
precision highp float;
${GBUF_GLSL}
varying vec2 vUv; uniform vec2 uRes, uFull; uniform float uRadius, uWaterTop;
// The buffer holds the depth of one exact full-resolution pixel. Rebuild the point through THAT pixel: pairing its depth with the uv we asked for tilts
// the ground by up to a pixel, and at grazing angles a pixel is a metre: horizontal bands on every flat surface.
vec3 at( vec2 uv ) { vec2 q = clamp( floor( uv * uRes ), vec2( 0.0 ), uRes - 1.0 ); return viewPos( ( q * 2.0 + 0.5 ) / uFull, texelFetch( uGBuf, ivec2( q ), 0 ).z ); }
void main() {
	vec4 g = texture2D( uGBuf, vUv );
	if ( g.z > 220.0 ) { gl_FragColor = vec4( 1.0 ); return; }
	vec3 P = at( vUv ), V = normalize( - P ), N = octDecode( g.xy );
	// open water: wave backs must not occlude each other
	float wy = ( uCamWorld * vec4( P, 1.0 ) ).y;
	float water = wy > -2.5 && wy < uWaterTop ? max( smoothstep( 0.35, 0.6, ( mat3( uCamWorld ) * N ).y ), smoothstep( 25.0, 45.0, g.z ) ) : 0.0;   // far away the half-res normal of a crest is noise
	if ( water > 0.99 ) { gl_FragColor = vec4( 1.0 ); return; }
	P += N * g.z * 0.0012;
	ivec2 ip = ivec2( gl_FragCoord.xy );
	float n0 = float( ( ( ( ip.x + ip.y ) & 3 ) << 2 ) + ( ip.x & 3 ) ) / 16.0, n1 = float( ( ip.y - ip.x ) & 3 ) / 4.0;
	float R = uRadius * ( 1.0 + g.z * 0.012 );
	// close to the camera six steps cannot fill a wide circle (blotches inside an umbrella): shorten the reach in the world with it
	float rpx = clamp( R * uProj.y * 0.5 * uRes.y / g.z, 3.0, uRes.y * 0.12 );
	R = min( R, 2.0 * rpx * g.z / ( uProj.y * uRes.y ) + 0.05 );
	float thin = 0.85 * ( 1.0 - smoothstep( 7.0, 13.0, g.z ) );
	float vis = 0.0;
	for ( int s = 0; s < SLICES; s ++ ) {
		float ph = ( float( s ) + n0 ) * 3.14159265 / float( SLICES );
		vec2 dir = vec2( cos( ph ), sin( ph ) );
		vec3 D = vec3( dir, 0.0 ), O = D - dot( D, V ) * V, A = cross( D, V );
		vec3 pn = N - A * dot( N, A ) / max( 1e-6, dot( A, A ) ); float pl = length( pn );
		float cn = clamp( dot( pn, V ) / max( pl, 1e-5 ), 0.0, 1.0 );
		float n = sign( dot( O, pn ) ) * acos( cn );
		vec2 hc = vec2( cos( n - 1.5707963 ), cos( n + 1.5707963 ) ), h0 = hc;
		for ( int i = 0; i < STEPS; i ++ ) {
			float t = ( float( i ) + 0.15 + n1 * 0.85 ) / float( STEPS ); t *= t;
			vec2 o = dir * ( 1.0 + t * rpx ) / uRes;
			vec2 ua = vUv - o, ub = vUv + o;
			vec3 a = at( ua ) - P, b = at( ub ) - P;
			float la = max( length( a ), 1e-4 ), lb = max( length( b ), 1e-4 );
			float ea = smoothstep( 0.015, 0.10, dot( a, N ) / la ), eb = smoothstep( 0.015, 0.10, dot( b, N ) / lb );
			// back on (or behind) our own surface: what stood in between was thin (an umbrella rib, a cane, a rail) and hides next to nothing
			hc = mix( hc, h0, thin * ( 1.0 - vec2( ea, eb ) ) );
			hc.x = max( hc.x, mix( h0.x, dot( a, V ) / la, clamp( 1.6 - 1.6 * la / R, 0.0, 1.0 ) * ea ) );
			hc.y = max( hc.y, mix( h0.y, dot( b, V ) / lb, clamp( 1.6 - 1.6 * lb / R, 0.0, 1.0 ) * eb ) );
		}
		float ha = - acos( clamp( hc.x, -1.0, 1.0 ) ), hb = acos( clamp( hc.y, -1.0, 1.0 ) );
		ha = n + max( ha - n, -1.5707963 ); hb = n + min( hb - n, 1.5707963 );
		vis += pl * 0.25 * ( ( cn + 2.0 * ha * sin( n ) - cos( 2.0 * ha - n ) ) + ( cn + 2.0 * hb * sin( n ) - cos( 2.0 * hb - n ) ) );
	}
	vis = clamp( vis / float( SLICES ), 0.0, 1.0 );
	gl_FragColor = vec4( mix( vis, 1.0, max( water, smoothstep( 120.0, 220.0, g.z ) ) ) );
}`;

export const AO_BLUR = /* glsl */`
precision highp float;
${GBUF_GLSL}
uniform sampler2D uAo; varying vec2 vUv;
void main() {
	ivec2 p = ivec2( gl_FragCoord.xy ), m = textureSize( uAo, 0 ) - 1;
	vec4 g = texelFetch( uGBuf, p, 0 ); float s = 0.0, w = 0.0;
	// weight by distance from this pixel's PLANE, not by depth: seen flat, the next row of ground is metres away, and dropping it left the 4×4 noise as stripes
	vec3 n = octDecode( g.xy ), r0 = viewPos( vUv, 1.0 ), rx = vec3( 2.0 / ( float( m.x + 1 ) * uProj.x ), 0.0, 0.0 ), ry = vec3( 0.0, 2.0 / ( float( m.y + 1 ) * uProj.y ), 0.0 );
	float c = dot( n, r0 ) * g.z, tol = 0.03 + 0.006 * g.z;
	for ( int y = -2; y <= 1; y ++ ) for ( int x = -2; x <= 1; x ++ ) {
		ivec2 q = clamp( p + ivec2( x, y ), ivec2( 0 ), m );
		float k = max( 0.001, 1.0 - abs( texelFetch( uGBuf, q, 0 ).z * dot( n, r0 + rx * float( x ) + ry * float( y ) ) - c ) / tol );
		s += texelFetch( uAo, q, 0 ).r * k; w += k;
	}
	gl_FragColor = vec4( s / w );
}`;

/** light shafts: two radial passes of 8 taps (= 64 smooth taps toward the sun), first one also builds the open-sky mask */
export const SHAFTS = /* glsl */`
precision highp float;
uniform sampler2D uSrc; uniform vec2 uSunUv; uniform float uAspect, uPass; varying vec2 vUv;
void main() {
	vec2 a = vec2( uAspect, 1.0 ), d = uSunUv - vUv;
	float len = length( d * a ); d *= 0.85 / ( 0.85 + len );
	float s = 0.0;
	for ( int i = 0; i < 8; i ++ ) {
		vec2 uv = vUv + d * ( float( i ) + 0.5 ) / ( uPass < 0.5 ? 64.0 : 8.0 );
		vec4 t = texture2D( uSrc, clamp( uv, 0.001, 0.999 ) );
		s += uPass < 0.5 ? smoothstep( 1500.0, 6000.0, t.z ) * exp( - length( ( uSunUv - uv ) * a ) * 3.6 ) : t.r;
	}
	gl_FragColor = vec4( s / 8.0 );
}`;

export const BLOOM_DOWN = /* glsl */`
precision highp float;
uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv;
vec3 s( float x, float y ) { return texture2D( uSrc, vUv + vec2( x, y ) * uTexel ).rgb; }
vec3 k( vec3 c ) { return c / ( 1.0 + max( c.r, max( c.g, c.b ) ) * uFirst ); }
void main() {
	vec3 a = s( -2., 2. ), b = s( 0., 2. ), c = s( 2., 2. ), d = s( -2., 0. ), e = s( 0., 0. ), f = s( 2., 0. ), g = s( -2., -2. ), h = s( 0., -2. ), i = s( 2., -2. );
	vec3 j = s( -1., 1. ), l = s( 1., 1. ), m = s( -1., -1. ), n = s( 1., -1. );
	vec3 o = k( ( j + l + m + n ) * 0.25 ) * 0.5 + ( k( ( a + b + d + e ) * 0.25 ) + k( ( b + c + e + f ) * 0.25 ) + k( ( d + e + g + h ) * 0.25 ) + k( ( e + f + h + i ) * 0.25 ) ) * 0.125;
	if ( uFirst > 0.0 ) {
		o = min( o / max( 1e-3, 1.0 - min( 0.94, max( o.r, max( o.g, o.b ) ) ) ), vec3( 14.0 ) );
		float m2 = max( o.r, max( o.g, o.b ) ); o *= smoothstep( 0.9, 3.0, m2 ) * 0.92 + 0.08 * smoothstep( 0.35, 1.0, m2 );
	}
	gl_FragColor = vec4( max( o, vec3( 0.0 ) ), 1.0 );
}`;
export const BLOOM_UP = /* glsl */`
precision highp float;
uniform sampler2D uSrc, uAdd; uniform vec2 uTexel; uniform float uSpread; varying vec2 vUv;
vec3 s( float x, float y ) { return texture2D( uSrc, vUv + vec2( x, y ) * uTexel ).rgb; }
void main() {
	vec3 u = ( s( -1., 1. ) + s( 1., 1. ) + s( -1., -1. ) + s( 1., -1. ) + 2.0 * ( s( 0., 1. ) + s( 0., -1. ) + s( 1., 0. ) + s( -1., 0. ) ) + 4.0 * s( 0., 0. ) ) / 16.0;
	gl_FragColor = vec4( texture2D( uAdd, vUv ).rgb + u * uSpread, 1.0 );
}`;

export const DOF = /* glsl */`
precision highp float;
uniform sampler2D uSrc, uDepth; uniform vec2 uP2, uRes; uniform vec3 uDof; varying vec2 vUv;
float lin( vec2 uv ) {
	float d = texture2D( uDepth, uv ).r;
	#ifndef REVERSED
		d = d * 2.0 - 1.0;
	#endif
	return uP2.y / ( d + uP2.x );
}
float coc( float z ) { return clamp( abs( 1.0 / uDof.x - 1.0 / z ) * uDof.y * 60.0, 0.0, 1.0 ) * uDof.z; }
void main() {
	float z = lin( vUv ), c0 = coc( z ); vec3 col = texture2D( uSrc, vUv ).rgb; float w = 1.0;
	float phi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.283;
	for ( int i = 1; i < 72; i ++ ) {
		float r = sqrt( float( i ) / 72.0 ) * uDof.z, a = float( i ) * 2.3999632 + phi;
		vec2 uv = vUv + vec2( cos( a ), sin( a ) ) * r / uRes;
		float zs = lin( uv ), cs = coc( zs ); if ( zs > z ) cs = min( cs, c0 * 1.5 );
		float k = smoothstep( r - 1.5, r + 0.5, cs );
		vec3 s = min( texture2D( uSrc, uv ).rgb, vec3( 12.0 ) );
		k *= 1.0 + dot( s, vec3( 0.25 ) ); col += s * k; w += k;
	}
	gl_FragColor = vec4( col / w, 1.0 );
}`;

export const COMPOSITE = /* glsl */`
precision highp float;
uniform sampler2D uSrc, uDepth, uAo, uLamp, uBloom, uShafts;
uniform vec2 uP2; uniform vec4 uOn; uniform vec4 uLook, uLook2; uniform vec3 uShaftCol; uniform float uFrame;
varying vec2 vUv;
${ATMO_GLSL}
${GBUF_GLSL}
${GRADE_GLSL}
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
void main() {
	vec3 col = texture2D( uSrc, vUv ).rgb;
	if ( ! ( col.r + col.g + col.b < 1e5 ) ) col = vec3( 0.0 ); // NaN / Inf guard
	if ( uOn.x + uOn.y > 0.0 ) {
		ivec2 fp = ivec2( gl_FragCoord.xy );
		float d = texelFetch( uDepth, fp, 0 ).r;
		#ifndef REVERSED
			d = d * 2.0 - 1.0;
		#endif
		float z = uP2.y / ( d + uP2.x );
		if ( z < 5000.0 ) {
			// joint bilateral upsample of the half-res buffers
			vec2 hs = vec2( textureSize( uGBuf, 0 ) ), h = ( vec2( fp ) - 0.0 ) * 0.5; ivec2 b = ivec2( floor( h ) ); vec2 f = fract( h );
			vec4 bw = vec4( ( 1.0 - f.x ) * ( 1.0 - f.y ), f.x * ( 1.0 - f.y ), ( 1.0 - f.x ) * f.y, f.x * f.y ) + 0.004;
			float ao = 0.0, w = 0.0, edge = 0.0; vec3 lamp = vec3( 0.0 ), n = vec3( 0.0 );
			for ( int i = 0; i < 4; i ++ ) {
				ivec2 q = min( b + ivec2( i & 1, i >> 1 ), ivec2( hs ) - 1 );
				vec4 g = texelFetch( uGBuf, q, 0 );
				float k = bw[ i ] / ( 0.0008 + abs( g.z - z ) / z );
				w += k; if ( g.z > 5000.0 ) edge = 1.0;
				if ( uOn.x > 0.0 ) ao += k * texelFetch( uAo, q, 0 ).r;
				if ( uOn.y > 0.0 ) { lamp += k * texelFetch( uLamp, q, 0 ).rgb; n += k * octDecode( g.xy ); }
			}
			float L = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
			if ( uOn.y > 0.0 ) {
				// recover albedo: at night the scene holds albedo × (known) ambient, so lamps can light it after the fact
				lamp /= w;
				lamp /= 1.0 + 0.13 * dot( lamp, vec3( 0.2126, 0.7152, 0.0722 ) );   // clusters of bulbs saturate gently
				vec3 nw = normalize( mat3( uCamWorld ) * n + 1e-5 );
				vec3 vd = viewPos( vUv, z ); float dist = length( vd );
				float open = atmoOpenSky( ( uCamWorld * vec4( vd, 1.0 ) ).xyz );
				vec3 amb = atmoAmbient( nw ) * open + uAtmo[15].rgb * ( 0.05 + 0.28 * max( 0.0, dot( nw, uAtmo[17].yzw ) ) );
				vec3 alb = max( col * 3.14159265 / max( amb, vec3( 0.02 ) ), vec3( 0.0 ) );
				// foliage (green, little blue): thin leaves glow green-gold right by the lamp and fall back to dark quickly, never a flat yellow card.
				// edge: a pixel shared with the sky has the sky's colour mixed in and would read as a very pale surface (sparkling leaf rims)
				float leaf = smoothstep( 0.05, 0.25, ( alb.g - 1.6 * alb.b ) / max( alb.g, 1e-3 ) ) * ( 1.0 - smoothstep( 1.0, 1.12, alb.r / max( alb.g, 1e-3 ) ) );
				float ll = dot( lamp, vec3( 0.2126, 0.7152, 0.0722 ) );
				lamp = mix( lamp, mix( lamp, ll * vec3( 1.05, 1.0, 0.55 ), 0.4 ) * ll / ( ll + 0.7 ), leaf );
				alb *= mix( vec3( 1.0 ), vec3( 0.80, 1.0, 0.60 ), leaf );
				alb *= min( 1.0, mix( mix( 0.30, 0.80, open ), 0.17, max( leaf, edge ) ) / max( 1e-4, max( alb.r, max( alb.g, alb.b ) ) ) );   // moonlight and glints overshoot: cap without losing the hue
				alb = mix( alb, vec3( dot( alb, vec3( 0.33333 ) ) ), 0.12 );
				vec3 add = alb * 0.9 * lamp;
				add /= 1.0 + dot( add, vec3( 0.16 ) );
				col += add * atmoTransmittance( mat3( uCamWorld ) * ( vd / dist ), dist, uCamWorld[3].y );
			}
			if ( uOn.x > 0.0 ) {
				ao = clamp( ao / w, 0.0, 1.0 );
				float k = mix( 1.0, 0.45, smoothstep( 0.45, 1.8, L ) );   // sunlit surfaces keep most of their light
				vec3 a = pow( vec3( ao ), vec3( 0.92, 1.0, 1.06 ) * k * 1.15 );
				float T = exp( - uAtmo[1].x * z );
				col *= mix( vec3( 1.0 ), a, T );
			}
		}
	}
	if ( uOn.z > 0.0 ) col += texture2D( uBloom, vUv ).rgb * uLook2.x;
	if ( uOn.w > 0.0 ) col += uShaftCol * texture2D( uShafts, vUv ).r;
	// look: exposure, white balance, saturation
	col *= uLook.x * vec3( 1.0 + 0.10 * uLook.z, 1.0, 1.0 - 0.14 * uLook.z );
	vec2 q = vUv * 2.0 - 1.0; float v = dot( q, q ) * 0.5;
	col *= 1.0 - uLook.y * smoothstep( 0.25, 1.15, v );
	col = odessaGrade( col );
	float l = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
	col = clamp( mix( vec3( l ), col, uLook.w ), 0.0, 1.0 );
	col = mix( 12.92 * col, 1.055 * pow( max( col, vec3( 1e-6 ) ), vec3( 0.41666 ) ) - 0.055, step( 0.0031308, col ) );
	col += ( hash( gl_FragCoord.xy + uFrame * 17.0 ) - 0.5 ) * ( 1.0 / 255.0 + uLook2.y * ( 1.0 - 0.6 * l ) );
	gl_FragColor = vec4( col, 1.0 );
}`;
