// Volumetric clouds for the price of a texture fetch. A panorama (azimuth × √elevation) is ray-marched a few tiles per
// frame into a back buffer; when complete it cross-fades with the front one. The dome samples only the two panoramas.
// Texel: r sunlight scattered, g ambient scattered (both premultiplied by opacity), b mean distance (0..1 = 0..60 km) × a, a opacity
import * as THREE from 'three';

const NOISE_N = 64;
const FSQ = new THREE.PlaneGeometry(2, 2);

const NOISE_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv; uniform float uZ;
vec3 h3( vec3 p ) { uvec3 q = uvec3( ivec3( p ) ) * uvec3( 1597334673u, 3812015801u, 2798796415u ); uint n = q.x ^ q.y ^ q.z; uvec3 r = n * uvec3( 1597334673u, 3812015801u, 2798796415u ); r ^= r >> 15u; return vec3( r ) / 4294967295.0; }
float worley( vec3 p, float f ) { p *= f; vec3 i = floor( p ), w = fract( p ); float d = 1.0;
	for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) for ( int z = -1; z <= 1; z ++ ) { vec3 o = vec3( x, y, z ); vec3 r = o + h3( mod( i + o, f ) ) - w; d = min( d, dot( r, r ) ); }
	return 1.0 - clamp( sqrt( d ), 0.0, 1.0 ); }
float grad( vec3 i, vec3 w, vec3 o, float f ) { vec3 g = h3( mod( i + o, f ) ) * 2.0 - 1.0; return dot( normalize( g + 1e-3 ), w - o ); }
float perlin( vec3 p, float f ) { p *= f; vec3 i = floor( p ), w = fract( p ); vec3 u = w * w * w * ( w * ( w * 6.0 - 15.0 ) + 10.0 );
	return mix( mix( mix( grad( i, w, vec3( 0, 0, 0 ), f ), grad( i, w, vec3( 1, 0, 0 ), f ), u.x ), mix( grad( i, w, vec3( 0, 1, 0 ), f ), grad( i, w, vec3( 1, 1, 0 ), f ), u.x ), u.y ),
		mix( mix( grad( i, w, vec3( 0, 0, 1 ), f ), grad( i, w, vec3( 1, 0, 1 ), f ), u.x ), mix( grad( i, w, vec3( 0, 1, 1 ), f ), grad( i, w, vec3( 1, 1, 1 ), f ), u.x ), u.y ), u.z ); }
float pfbm( vec3 p, float f ) { return 0.5 + 0.75 * ( perlin( p, f ) + 0.5 * perlin( p + 0.31, f * 2.0 ) + 0.25 * perlin( p + 0.67, f * 4.0 ) ); }
void main() {
	vec3 p = vec3( vUv, uZ );
	float w1 = worley( p, 4.0 ) * 0.625 + worley( p, 8.0 ) * 0.25 + worley( p, 16.0 ) * 0.125;
	float w2 = worley( p + 0.5, 8.0 ) * 0.625 + worley( p + 0.5, 16.0 ) * 0.25 + worley( p + 0.5, 32.0 ) * 0.125;
	float pf = pfbm( p, 4.0 );
	float pw = clamp( ( pf - ( 1.0 - w1 ) * 0.55 ) / ( 1.0 - ( 1.0 - w1 ) * 0.55 ), 0.0, 1.0 );
	gl_FragColor = vec4( pw, w2, clamp( pfbm( p + 0.2, 3.0 ), 0.0, 1.0 ), clamp( pfbm( p + 0.8, 8.0 ), 0.0, 1.0 ) );
}`;

const MARCH_FRAG = /* glsl */`
precision highp float; precision highp sampler3D;
varying vec2 vUv;
uniform sampler3D uNoise; uniform vec3 uSun; uniform vec2 uDrift; uniform float uCover, uGloom, uSteps;
const float R = 6360000.0; 
float remap01( float v, float a, float b ) { return clamp( ( v - a ) / ( b - a ), 0.0, 1.0 ); }
float base0, top0;
float density( vec3 p, float alt, bool fine ) {
	float h = ( alt - base0 ) / ( top0 - base0 );
	if ( h <= 0.0 || h >= 1.0 ) return 0.0;
	vec2 q = p.xz + uDrift;
	float field = texture( uNoise, vec3( q / 21000.0, 0.13 ) ).b * 0.62 + texture( uNoise, vec3( q / 6200.0, 0.57 ) ).b * 0.38;
	float cover = remap01( field, 0.69 - uCover * 0.52, 0.90 - uCover * 0.40 );
	if ( cover <= 0.0 ) return 0.0;
	// a mound per cell: flat base, height follows coverage, surface broken into billows on billows
	float b1 = texture( uNoise, vec3( q.x, alt * 1.1, q.y ) / 7600.0 ).g;
	float room = cover * 1.05 - h * mix( 0.95, 0.45, uGloom );
	if ( room < 0.0 ) return 0.0;
	float d = room - ( 1.0 - b1 ) * 0.62;
	if ( fine ) d -= ( 1.0 - texture( uNoise, vec3( q.y, alt * 1.1, q.x ) / 2300.0 ).g ) * 0.30 - 0.10 + ( 1.0 - texture( uNoise, vec3( q.x + 700.0, alt, q.y ) / 830.0 ).g ) * 0.17 - 0.07;
	else d -= 0.06;
	d = clamp( d * 5.0, 0.0, 1.0 ) * smoothstep( 0.0, 0.05, h );
	return d;
}
float hg( float c, float g ) { float g2 = g * g; return 0.0795775 * ( 1.0 - g2 ) / pow( 1.0 + g2 - 2.0 * g * c, 1.5 ); }
float shellDist( float y, float alt ) { float r = R + 2.0; return - r * y + sqrt( max( 0.0, r * r * ( y * y - 1.0 ) + ( R + alt ) * ( R + alt ) ) ); }
void main() {
	float az = vUv.x * 6.2831853, el = vUv.y * vUv.y * 1.5707963;
	vec3 d = vec3( cos( az ) * cos( el ), sin( el ), sin( az ) * cos( el ) );
	base0 = mix( 1250.0, 800.0, uGloom ); top0 = mix( 2750.0, 3800.0, uGloom );
	float t0 = shellDist( d.y, base0 ), t1 = min( shellDist( d.y, top0 ), t0 + 14000.0 );
	float c = dot( d, uSun );
	float phase = mix( hg( c, - 0.18 ), hg( c, 0.72 ), 0.42 ) * 12.566;
	float phase2 = mix( hg( c, - 0.1 ), hg( c, 0.4 ), 0.5 ) * 12.566;
	float dt = ( t1 - t0 ) / uSteps, T = 1.0, S = 0.0, A = 0.0, D = 0.0, W = 0.0;
	float jitter = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
	float sigma = 0.020 + 0.02 * uGloom;
	vec3 sd = normalize( vec3( uSun.x, max( uSun.y, 0.06 ), uSun.z ) );
	if ( t0 < 90000.0 ) for ( float i = 0.0; i < uSteps; i ++ ) {
		float t = t0 + ( i + 0.3 + jitter * 0.4 ) * dt;
		vec3 p = d * t; float alt = length( p + vec3( 0.0, R, 0.0 ) ) - R;
		float den = density( p, alt, true );
		if ( den > 0.001 ) {
			float od = 0.0, ls = 70.0, lt = 0.0;
			for ( int j = 0; j < 5; j ++ ) { lt += ls; vec3 lp = p + sd * lt; od += density( lp, alt + sd.y * lt, false ) * ls; ls *= 1.75; }
			od *= sigma;
			// three octaves of Beer's law ≈ multiple scattering: glowing edges, soft grey hearts
			float sun = exp( - od ) * phase + 0.55 * exp( - od * 0.28 ) * phase2 + 0.22 * exp( - od * 0.07 );
			sun *= 0.35 + 0.65 * ( 1.0 - exp( - den * 9.0 ) );
			float h = ( alt - base0 ) / ( top0 - base0 );
			float amb = 0.42 + 0.58 * smoothstep( 0.0, 0.5, h );
			float st = exp( - den * sigma * dt );
			S += T * ( 1.0 - st ) * sun; A += T * ( 1.0 - st ) * amb; D += T * ( 1.0 - st ) * t; W += T * ( 1.0 - st );
			T *= st; if ( T < 0.01 ) { T = 0.0; break; }
		}
	}
	float a = 1.0 - T, dist = W > 0.0 ? D / W : 0.0;
	// cirrus, 9 km up: combed filaments
	float tc = shellDist( d.y, 9000.0 ); vec2 q = d.xz * tc + uDrift * 1.6;
	vec2 r = vec2( q.x * 0.86 + q.y * 0.5, - q.x * 0.5 + q.y * 0.86 );
	float warp = texture( uNoise, vec3( r / 42000.0, 0.31 ) ).b;
	r += ( warp - 0.5 ) * vec2( 9000.0, 2600.0 );
	float fil = texture( uNoise, vec3( r.x / 52000.0, r.y / 7000.0, 0.77 ) ).b * 0.6 + texture( uNoise, vec3( r.x / 17000.0, r.y / 2300.0, 0.4 ) ).a * 0.4;
	float ci = smoothstep( 0.50, 0.92, fil ) * smoothstep( 0.40, 0.72, texture( uNoise, vec3( q / 60000.0, 0.9 ) ).b ) * 0.42;
	ci *= smoothstep( 0.02, 0.12, d.y );
	float cp = ( 0.55 * hg( c, 0.6 ) * 12.566 + 0.5 );
	S += ( 1.0 - a ) * ci * cp * 0.75; A += ( 1.0 - a ) * ci * 0.9;
	float na = a + ( 1.0 - a ) * ci;
	dist = na > 0.0 ? ( dist * a + min( tc, 60000.0 ) * ( 1.0 - a ) * ci ) / na : 0.0;
	gl_FragColor = vec4( S, A, clamp( dist / 60000.0, 0.0, 1.0 ) * na, na );
}`;

const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.5, 1.0 ); }`;

export class Clouds {
  uniforms = { uCloudA: { value: null as THREE.Texture | null }, uCloudB: { value: null as THREE.Texture | null }, uCloudMix: { value: 0 } };
  private noise: THREE.WebGL3DRenderTarget;
  private rts: THREE.WebGLRenderTarget[];
  private mat: THREE.ShaderMaterial;
  private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private W: number; private H: number; private tiles: number;
  private front = 0; private tile = 0; private fade = 1; private wait = 0;
  private drift = new THREE.Vector2(3100, 1700);
  readonly renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer, quality: string) {
    this.renderer = renderer;
    this.W = quality === 'low' ? 1024 : quality === 'medium' ? 2048 : 3072; this.H = this.W / 4;
    this.tiles = quality === 'low' ? 96 : 128;
    this.noise = new THREE.WebGL3DRenderTarget(NOISE_N, NOISE_N, NOISE_N, { depthBuffer: false });
    const nt = this.noise.texture; nt.wrapS = nt.wrapT = nt.wrapR = THREE.RepeatWrapping; nt.minFilter = nt.magFilter = THREE.LinearFilter;
    const nm = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: NOISE_FRAG, uniforms: { uZ: { value: 0 } }, depthTest: false, depthWrite: false });
    const mesh = new THREE.Mesh(FSQ, nm); mesh.frustumCulled = false; this.scene.add(mesh);
    const prev = renderer.getRenderTarget();
    for (let z = 0; z < NOISE_N; z++) { nm.uniforms.uZ.value = (z + 0.5) / NOISE_N; renderer.setRenderTarget(this.noise, z); renderer.render(this.scene, this.cam); }
    renderer.setRenderTarget(prev); nm.dispose();
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: MARCH_FRAG, depthTest: false, depthWrite: false,
      uniforms: { uNoise: { value: nt }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uDrift: { value: new THREE.Vector2() }, uCover: { value: 0.35 }, uGloom: { value: 0 }, uSteps: { value: quality === 'low' ? 48 : quality === 'medium' ? 80 : 128 } },
    });
    mesh.material = this.mat;
    this.rts = [0, 1].map(() => {
      const r = new THREE.WebGLRenderTarget(this.W, this.H, { type: THREE.HalfFloatType, depthBuffer: false });
      r.texture.wrapS = THREE.RepeatWrapping; r.texture.generateMipmaps = false; return r;
    });
    this.uniforms.uCloudA.value = this.uniforms.uCloudB.value = this.rts[0].texture;
  }

  private draw(target: THREE.WebGLRenderTarget, n0: number, n1: number) {
    const r = this.renderer, prev = r.getRenderTarget(), ac = r.autoClear;
    const cols = 16, rows = this.tiles / cols, w = this.W / cols, h = this.H / rows;
    r.autoClear = false;
    target.scissorTest = true;
    for (let n = n0; n < n1; n++) {
      target.scissor.set((n % cols) * w, Math.floor(n / cols) * h, w, h);
      r.setRenderTarget(target); r.render(this.scene, this.cam);
    }
    target.scissorTest = false;
    r.autoClear = ac; r.setRenderTarget(prev);
  }

  private capture(sun: THREE.Vector3, cover: number, gloom: number) {
    const u = this.mat.uniforms; u.uSun.value.copy(sun); u.uDrift.value.copy(this.drift); u.uCover.value = cover; u.uGloom.value = gloom;
  }

  /** Whole panorama now (first frame, time jumps, screenshots). */
  renderNow(sun: THREE.Vector3, cover: number, gloom: number) {
    this.capture(sun, cover, gloom);
    this.draw(this.rts[this.front], 0, this.tiles);
    this.uniforms.uCloudA.value = this.uniforms.uCloudB.value = this.rts[this.front].texture;
    this.uniforms.uCloudMix.value = 0; this.fade = 1; this.tile = 0;
  }

  update(dt: number, sun: THREE.Vector3, cover: number, gloom: number, wind: THREE.Vector2, frozen: boolean) {
    if (frozen) return;
    this.drift.addScaledVector(wind, -dt * 9);
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / 3.0);
      this.uniforms.uCloudMix.value = this.fade;
      if (this.fade >= 1) { this.front = 1 - this.front; this.uniforms.uCloudA.value = this.rts[this.front].texture; this.uniforms.uCloudMix.value = 0; this.wait = 0.2; }
      return;
    }
    if ((this.wait -= dt) > 0) return;
    if (this.tile === 0) this.capture(sun, cover, gloom);
    this.draw(this.rts[1 - this.front], this.tile, this.tile + 1);
    if (++this.tile >= this.tiles) { this.tile = 0; this.fade = 0; this.uniforms.uCloudB.value = this.rts[1 - this.front].texture; }
  }
}
