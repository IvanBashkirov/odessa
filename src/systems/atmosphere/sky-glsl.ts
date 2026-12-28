// Sky lookup shared by dome, stars, environment capture, and (through the `sky` service) water.
export const SKY_FN = /* glsl */`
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
`;
