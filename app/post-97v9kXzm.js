import{$t as e,A as t,En as n,Et as r,G,It as a,Jt as o,L as ee,W,Z as c,_n as l,bn as b,en as d,gn as te,jt as ne,mt as _,w,wt as m,xn as h,yn as g}from"./index-CJoQp6-a.js";import{f,m as v,p,u,v as x}from"./sky-DuZ3ylyS.js";var S={name:`FXAAShader`,uniforms:{tDiffuse:{value:null},resolution:{value:new g(1/1024,1/512)}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec2 resolution;
		varying vec2 vUv;

		#define EDGE_STEP_COUNT 6
		#define EDGE_GUESS 8.0
		#define EDGE_STEPS 1.0, 1.5, 2.0, 2.0, 2.0, 4.0
		const float edgeSteps[ EDGE_STEP_COUNT ] = float[ EDGE_STEP_COUNT ]( EDGE_STEPS );

		float _ContrastThreshold = 0.0312;
		float _RelativeThreshold = 0.063;
		float _SubpixelBlending = 1.0;

		vec4 Sample( sampler2D tex2D, vec2 uv ) {

			return textureLod( tex2D, uv, 0.0 );

		}

		float SampleLuminance( sampler2D tex2D, vec2 uv ) {

			return dot( Sample( tex2D, uv ).rgb, vec3( 0.3, 0.59, 0.11 ) );

		}

		float SampleLuminance( sampler2D tex2D, vec2 texSize, vec2 uv, float uOffset, float vOffset ) {

			uv += texSize * vec2( uOffset, vOffset );
			return SampleLuminance( tex2D, uv );

		}

		struct LuminanceData {

			float m, n, e, s, w;
			float ne, nw, se, sw;
			float highest, lowest, contrast;

		};

		LuminanceData SampleLuminanceNeighborhood( sampler2D tex2D, vec2 texSize, vec2 uv ) {

			LuminanceData l;
			l.m = SampleLuminance( tex2D, uv );
			l.n = SampleLuminance( tex2D, texSize, uv, 0.0, 1.0 );
			l.e = SampleLuminance( tex2D, texSize, uv, 1.0, 0.0 );
			l.s = SampleLuminance( tex2D, texSize, uv, 0.0, - 1.0 );
			l.w = SampleLuminance( tex2D, texSize, uv, - 1.0, 0.0 );

			l.ne = SampleLuminance( tex2D, texSize, uv, 1.0, 1.0 );
			l.nw = SampleLuminance( tex2D, texSize, uv, - 1.0, 1.0 );
			l.se = SampleLuminance( tex2D, texSize, uv, 1.0, - 1.0 );
			l.sw = SampleLuminance( tex2D, texSize, uv, - 1.0, - 1.0 );

			l.highest = max( max( max( max( l.n, l.e ), l.s ), l.w ), l.m );
			l.lowest = min( min( min( min( l.n, l.e ), l.s ), l.w ), l.m );
			l.contrast = l.highest - l.lowest;
			return l;

		}

		bool ShouldSkipPixel( LuminanceData l ) {

			float threshold = max( _ContrastThreshold, _RelativeThreshold * l.highest );
			return l.contrast < threshold;

		}

		float DeterminePixelBlendFactor( LuminanceData l ) {

			float f = 2.0 * ( l.n + l.e + l.s + l.w );
			f += l.ne + l.nw + l.se + l.sw;
			f *= 1.0 / 12.0;
			f = abs( f - l.m );
			f = clamp( f / l.contrast, 0.0, 1.0 );

			float blendFactor = smoothstep( 0.0, 1.0, f );
			return blendFactor * blendFactor * _SubpixelBlending;

		}

		struct EdgeData {

			bool isHorizontal;
			float pixelStep;
			float oppositeLuminance, gradient;

		};

		EdgeData DetermineEdge( vec2 texSize, LuminanceData l ) {

			EdgeData e;
			float horizontal =
				abs( l.n + l.s - 2.0 * l.m ) * 2.0 +
				abs( l.ne + l.se - 2.0 * l.e ) +
				abs( l.nw + l.sw - 2.0 * l.w );
			float vertical =
				abs( l.e + l.w - 2.0 * l.m ) * 2.0 +
				abs( l.ne + l.nw - 2.0 * l.n ) +
				abs( l.se + l.sw - 2.0 * l.s );
			e.isHorizontal = horizontal >= vertical;

			float pLuminance = e.isHorizontal ? l.n : l.e;
			float nLuminance = e.isHorizontal ? l.s : l.w;
			float pGradient = abs( pLuminance - l.m );
			float nGradient = abs( nLuminance - l.m );

			e.pixelStep = e.isHorizontal ? texSize.y : texSize.x;

			if ( pGradient < nGradient ) {

				e.pixelStep = - e.pixelStep;
				e.oppositeLuminance = nLuminance;
				e.gradient = nGradient;

			} else {

				e.oppositeLuminance = pLuminance;
				e.gradient = pGradient;

			}

			return e;

		}

		float DetermineEdgeBlendFactor( sampler2D tex2D, vec2 texSize, LuminanceData l, EdgeData e, vec2 uv ) {

			vec2 uvEdge = uv;
			vec2 edgeStep;
			if ( e.isHorizontal ) {

				uvEdge.y += e.pixelStep * 0.5;
				edgeStep = vec2( texSize.x, 0.0 );

			} else {

				uvEdge.x += e.pixelStep * 0.5;
				edgeStep = vec2( 0.0, texSize.y );

			}

			float edgeLuminance = ( l.m + e.oppositeLuminance ) * 0.5;
			float gradientThreshold = e.gradient * 0.25;

			vec2 puv = uvEdge + edgeStep * edgeSteps[ 0 ];
			float pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
			bool pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

			for ( int i = 1; i < EDGE_STEP_COUNT && ! pAtEnd; i++ ) {

				puv += edgeStep * edgeSteps[ i ];
				pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
				pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

			}

			if ( ! pAtEnd ) {

				puv += edgeStep * EDGE_GUESS;

			}

			vec2 nuv = uvEdge - edgeStep * edgeSteps[ 0 ];
			float nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
			bool nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

			for ( int i = 1; i < EDGE_STEP_COUNT && ! nAtEnd; i++ ) {

				nuv -= edgeStep * edgeSteps[ i ];
				nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
				nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

			}

			if ( ! nAtEnd ) {

				nuv -= edgeStep * EDGE_GUESS;

			}

			float pDistance, nDistance;
			if ( e.isHorizontal ) {

				pDistance = puv.x - uv.x;
				nDistance = uv.x - nuv.x;

			} else {

				pDistance = puv.y - uv.y;
				nDistance = uv.y - nuv.y;

			}

			float shortestDistance;
			bool deltaSign;
			if ( pDistance <= nDistance ) {

				shortestDistance = pDistance;
				deltaSign = pLuminanceDelta >= 0.0;

			} else {

				shortestDistance = nDistance;
				deltaSign = nLuminanceDelta >= 0.0;

			}

			if ( deltaSign == ( l.m - edgeLuminance >= 0.0 ) ) {

				return 0.0;

			}

			return 0.5 - shortestDistance / ( pDistance + nDistance );

		}

		vec4 ApplyFXAA( sampler2D tex2D, vec2 texSize, vec2 uv ) {

			LuminanceData luminance = SampleLuminanceNeighborhood( tex2D, texSize, uv );

			if ( ! ShouldSkipPixel( luminance ) ) {

				float pixelBlend = DeterminePixelBlendFactor( luminance );
				EdgeData edge = DetermineEdge( texSize, luminance );
				float edgeBlend = DetermineEdgeBlendFactor( tex2D, texSize, luminance, edge, uv );
				float finalBlend = max( pixelBlend, edgeBlend );

				if ( edge.isHorizontal ) {

					uv.y += edge.pixelStep * finalBlend;

				} else {

					uv.x += edge.pixelStep * finalBlend;

				}

			}

			return Sample( tex2D, uv );

		}

		void main() {

			gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );

		}`},C=`varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.5, 1.0 ); }`,y=`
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
}`,re=`
precision highp float;
${u}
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
}`,ie=`
precision highp float;
${u}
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
}`,ae=`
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
}`,oe=`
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
}`,se=`
precision highp float;
uniform sampler2D uSrc, uAdd; uniform vec2 uTexel; uniform float uSpread; varying vec2 vUv;
vec3 s( float x, float y ) { return texture2D( uSrc, vUv + vec2( x, y ) * uTexel ).rgb; }
void main() {
	vec3 u = ( s( -1., 1. ) + s( 1., 1. ) + s( -1., -1. ) + s( 1., -1. ) + 2.0 * ( s( 0., 1. ) + s( 0., -1. ) + s( 1., 0. ) + s( -1., 0. ) ) + 4.0 * s( 0., 0. ) ) / 16.0;
	gl_FragColor = vec4( texture2D( uAdd, vUv ).rgb + u * uSpread, 1.0 );
}`,ce=`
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
}`,le=`
precision highp float;
uniform sampler2D uSrc, uDepth, uAo, uLamp, uBloom, uShafts;
uniform vec2 uP2; uniform vec4 uOn; uniform vec4 uLook, uLook2; uniform vec3 uShaftCol; uniform float uFrame;
varying vec2 vUv;
${p}
${u}
${v}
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
}`,ue=c,de={low:{SLICES:1,STEPS:4},medium:{SLICES:1,STEPS:4},high:{SLICES:1,STEPS:6},ultra:{SLICES:3,STEPS:6}};function T(){let c,v,p=0,u=0,T=-1,et=!1,E,D=null,O,k,A,j,M,N,P=null,F=[],I=[],tt=new e,nt=new a(-1,1,1,-1,0,1),rt=new w;rt.setAttribute(`position`,new W([-1,-1,0,3,-1,0,-1,3,0],3)),rt.setAttribute(`uv`,new W([0,0,2,0,0,2],2));let it=new m(rt);it.frustumCulled=!1,tt.add(it);let L={value:new g},R={value:null},at={value:null},z=(e,t,n={})=>new d({vertexShader:C,fragmentShader:e,uniforms:t,defines:n,depthTest:!1,depthWrite:!1,blending:0,toneMapped:!1}),ot,B,V,H,U,s,i,K,q,J=new b,st=new t(0,0,0),ct=new t,Y={dof:{enabled:!1,focus:10,aperture:.5},exposureBias:0,vignette:.26,saturation:1,warmth:0,bloom:.55,grain:.006,warm:e=>en(e)},X=new Set,Z=-1,lt=new g,Q=(e,t)=>{it.material=e,v.setRenderTarget(t),v.render(tt,nt)},$=(e,t,r={})=>{let G=new n(Math.max(1,e|0),Math.max(1,t|0),{depthBuffer:!1,type:ue,minFilter:_,magFilter:_,...r});return G.texture.generateMipmaps=!1,G},ut=new Map,dt=e=>{let t=e.shadowSide??(e.side===2?2:e.side===1?0:1),n=e.alphaTest>0&&!!(e.map||e.alphaMap),G=t+(n?e.uuid:``),a=ut.get(G);return a||(a=new r,a.side=t,n&&(a.map=e.map,a.alphaMap=e.alphaMap,a.alphaTest=e.alphaTest),ut.set(G,a)),a};async function en(e){if(!D)return;let t=v.getRenderTarget(),n=[],r=[];try{v.setRenderTarget(D),r.push(v.compileAsync(e,c.camera,c.scene)),e.traverse(e=>{e.isMesh&&e.castShadow&&e.material&&n.push([e,e.material])});for(let[e,t]of n)e.material=e.customDepthMaterial??dt(Array.isArray(t)?t[0]:t);n.length&&r.push(v.compileAsync(e,c.camera,c.scene))}catch(e){console.warn(`[post] warm`,e)}finally{for(let[e,t]of n)e.material=t;v.setRenderTarget(t)}await Promise.all(r).catch(()=>{})}let tn=!1;function nn(){v.info.reset();let e=v.getDrawingBufferSize(lt),t=c.camera,n=c.settings.post;e.x===p&&e.y===u&&D||(p=e.x,u=e.y,function(){if(D){D.depthTexture?.dispose();for(let e of[D,O,k,A,j,M,E,N,P,...F,...I])e?.dispose();D=null,P=null,F=[],I=[]}let e=c.settings.quality;T=Z>=0?Z:e===`low`?0:e===`medium`?2:4;let t=new ee(p,u,G);D=$(p,u,{depthBuffer:!0,samples:T,depthTexture:t}),R.value=t;let n=Math.ceil(p/2),r=Math.ceil(u/2),a={minFilter:ne,magFilter:ne};O=$(n,r,{type:G,...a}),k=$(n,r,{type:l,format:o,...a}),A=$(n,r,{type:l,format:o,...a}),j=$(n,r,a),M=$(n/2,r/2,{format:o}),E=$(n/2,r/2,{format:o}),N=$(p,u,{type:l});let W=n,b=r;for(let t=0;t<(e===`ultra`?6:e===`high`?5:4)&&b>8;t++)F.push($(W,b)),t&&I.push($(F[t-1].width,F[t-1].height)),W=Math.ceil(W/2),b=Math.ceil(b/2);f.uGBuf.value=O.texture,B.uniforms.uRes.value.set(n,r),B.uniforms.uFull.value.set(p,u),q.uniforms.resolution.value.set(1/p,1/u)}()),v.getClearColor(ct);let r=v.getClearAlpha();v.setClearColor(st,1),!tn&&c.busy.count===0&&c.frame>30&&function(){tn=!0;let e=performance.now(),t=v.info.programs?.length??0;en(c.scene),c.debug.params.has(`trace`)&&(c.debug.warm={blockedMs:performance.now()-e,before:t,after:v.info.programs?.length})}(),v.setRenderTarget(D),v.render(c.scene,t);let a=t.projectionMatrix.elements;f.uProj.value.set(a[0],a[5],a[8],a[9]),f.uCamWorld.value.copy(t.matrixWorld),L.value.set(a[10],a[14]);let W=c.use(`lights`),b=c.use(`sky`),d=!!W?.active;J.copy(b?b.sun:c.time.sunDir);let te=-(J.x*t.matrixWorld.elements[8]+J.y*t.matrixWorld.elements[9]+J.z*t.matrixWorld.elements[10]),_=n&&te>.05&&J.y>-.03?1:0,w=.5,m=.5,h=0;if(_){J.multiplyScalar(1e3).add(t.position).project(t),w=J.x*.5+.5,m=J.y*.5+.5;let e=Math.max(Math.abs(J.x),Math.abs(J.y));h=Math.max(0,1-Math.max(0,e-1)/.8)}let g=v.autoClear;v.autoClear=!1,(n||d)&&Q(ot,O),B.uniforms.uWaterTop.value=.8+1.1*(c.use(`sea`)?.state??.3),n&&!X.has(`ao`)&&(Q(B,k),V.uniforms.uAo.value=k.texture,Q(V,A)),d&&!X.has(`lamps`)&&(v.setRenderTarget(j),v.setClearColor(st,0),v.clear(!0,!1,!1),v.render(W.volumes,t)),h>0&&!X.has(`shafts`)&&(H.uniforms.uSunUv.value.set(w,m),H.uniforms.uAspect.value=p/u,H.uniforms.uSrc.value=O.texture,H.uniforms.uPass.value=0,Q(H,E),H.uniforms.uSrc.value=E.texture,H.uniforms.uPass.value=1,Q(H,M));let S=D.texture;if(Y.dof.enabled&&(P??=$(p,u),i.uniforms.uSrc.value=S,i.uniforms.uRes.value.set(p,u),i.uniforms.uDof.value.set(Math.max(.3,Y.dof.focus),Y.dof.aperture,u*.022*(.4+Y.dof.aperture)),Q(i,P),S=P.texture),n&&!X.has(`bloom`)){for(let e=0;e<F.length;e++){let t=e?F[e-1]:null;U.uniforms.uSrc.value=t?t.texture:S,U.uniforms.uTexel.value.set(1/(t?t.width:p),1/(t?t.height:u)),U.uniforms.uFirst.value=+!e,Q(U,F[e])}let e=F[F.length-1];for(let t=F.length-2;t>=0;t--)s.uniforms.uSrc.value=e.texture,s.uniforms.uAdd.value=F[t].texture,s.uniforms.uTexel.value.set(1/e.width,1/e.height),s.uniforms.uSpread.value=.85,Q(s,I[t]),e=I[t];K.uniforms.uBloom.value=e.texture}let C=K.uniforms;C.uSrc.value=S,C.uAo.value=A.texture,C.uLamp.value=j.texture,C.uShafts.value=M.texture,C.uOn.value.set(n&&!X.has(`ao`)?1:0,+!!d,+!!n,+(h>0)),C.uLook.value.set(2**Y.exposureBias,Y.vignette,Y.warmth+.28*x.value[65],Y.saturation),C.uLook2.value.set(Y.bloom/6,Y.grain,0,0),C.uFrame.value=c.debug.shot?0:c.frame%64;let y=c.gfx.uniforms.uSunColor.value,re=Math.min(2,x.value[4]/155e-6);C.uShaftCol.value.set(y.r,y.g*.92,y.b*.8).multiplyScalar(c.time.night<.9&&b&&b.elevation>-2?.1*h*re*(1-Math.min(.8,Math.max(0,b.elevation-12)/45)):0),T>=4||X.has(`fxaa`)?Q(K,null):(Q(K,N),q.uniforms.tDiffuse.value=N.texture,Q(q,null)),v.autoClear=g,v.setClearColor(ct,r)}return{name:`post`,order:5,init(e){if(c=e,v=c.renderer,!c.has(`gfx`)){console.warn(`[post] needs the atmosphere system; idle`);return}et=v.capabilities.reversedDepthBuffer;let t=et?{REVERSED:1}:{},n=c.settings.quality,r=f;ot=z(y,{uDepth:R,uProj:r.uProj,uP2:L},t),B=z(re,{...r,uRes:{value:new g},uFull:{value:new g},uRadius:{value:1.7},uWaterTop:{value:.9}},de[n]),V=z(ie,{uAo:{value:null},...r}),H=z(ae,{uSrc:{value:null},uPass:{value:0},uSunUv:{value:new g},uAspect:{value:1}}),U=z(oe,{uSrc:{value:null},uTexel:{value:new g},uFirst:{value:0}}),s=z(se,{uSrc:{value:null},uAdd:{value:null},uTexel:{value:new g},uSpread:{value:1}}),i=z(ce,{uSrc:{value:null},uDepth:R,uP2:L,uRes:{value:new g},uDof:{value:new b}},t),K=z(le,{uAtmo:x,...r,uSrc:at,uDepth:R,uP2:L,uAo:{value:null},uLamp:{value:null},uBloom:{value:null},uShafts:{value:null},uOn:{value:new h},uLook:{value:new h},uLook2:{value:new h},uShaftCol:{value:new b},uFrame:{value:0}},t),q=new d({...S,uniforms:te.clone(S.uniforms),depthTest:!1,depthWrite:!1,blending:0,toneMapped:!1}),c.bus.on(`settings:changed`,e=>{e.key===`quality`&&(p=0,B.defines={...de[c.settings.quality]},B.needsUpdate=!0)}),c.gfx.render=nn,c.provide(`post`,Y),c.debug.params.has(`trace`)&&Object.assign(c.debug,{postSkip:X,postSamples:e=>{Z=e,p=0},lampCost:(e=40)=>{let t=c.use(`lights`);if(!t||!j)return null;let n=new Uint16Array(4),r=v.autoClear,G=()=>v.readRenderTargetPixels(j,0,0,1,1,n);v.autoClear=!1;let a=e=>{G();let n=performance.now();for(let n=0;n<e;n++)v.setRenderTarget(j),v.render(t.volumes,c.camera);return G(),performance.now()-n};a(4);let o=(a(e+1)-a(1))/e;return v.setRenderTarget(null),v.autoClear=r,{ms:+o.toFixed(3),...t.inPass(c.camera)}}})}}}export{T as default};