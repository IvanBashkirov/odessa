// The dome: full-screen triangle at infinity. Also the environment-map variant (no sun disc, city ground below).
import * as THREE from 'three';
import { ATMO_GLSL, uAtmo } from './chunks';
import { SKY_FN } from './sky-glsl';
import { LUT_H, LUT_W } from './scattering';

export const skyUniforms = {
  uAtmo,
  uSkyLut: { value: null as THREE.DataTexture | null },
  uCloudA: { value: null as THREE.Texture | null }, uCloudB: { value: null as THREE.Texture | null }, uCloudMix: { value: 0 },
  uCloudSun: { value: new THREE.Color() }, uCloudAmb: { value: new THREE.Color() },
  uSunDisc: { value: new THREE.Color() }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonCol: { value: new THREE.Color() },
  uEq: { value: new THREE.Matrix3() }, uTime: { value: 0 }, uGround: { value: new THREE.Color() },
};
const lutArr = new Uint16Array(LUT_W * LUT_H * 4);
export const lutTex = new THREE.DataTexture(lutArr, LUT_W, LUT_H, THREE.RGBAFormat, THREE.HalfFloatType);
lutTex.minFilter = lutTex.magFilter = THREE.LinearFilter; lutTex.generateMipmaps = false;
skyUniforms.uSkyLut.value = lutTex;
export function uploadLut(rgb: Float32Array) {
  const H = THREE.DataUtils.toHalfFloat;
  for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) { lutArr[j] = H(rgb[i]); lutArr[j + 1] = H(rgb[i + 1]); lutArr[j + 2] = H(rgb[i + 2]); lutArr[j + 3] = 15360; }
  lutTex.needsUpdate = true;
}

const VERT = /* glsl */`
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
}`;

const FRAG = /* glsl */`
varying vec3 vDir;
${ATMO_GLSL}
${SKY_FN}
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
}`;

export function makeDome(env = false) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms: skyUniforms as any, defines: env ? { ENV: 1 } : {},
    depthWrite: false, depthTest: !env, fog: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = 1e6; mesh.name = env ? 'sky-env' : 'sky-dome';
  mesh.matrixAutoUpdate = false;
  return mesh;
}
