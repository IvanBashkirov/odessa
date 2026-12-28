// `lights` service. Every lamp is (1) a glow sprite in the scene and (2) an instanced screen-space light volume which
// the post pipeline shades from the depth buffer, so it falls on whatever is really there. A few real PointLights
// follow the nearest lamps for specular glints only (see lights chunk patch).
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { DynamicLight, Lamp, LampRole, LightsApi } from './api';
import { ATMO_GLSL, uAtmo } from './chunks';

const STRIDE = 16;
/** shader class (0 downward, 1 omnidirectional, 2 soft spill, 3 sprite only) and defaults for what a caller leaves out */
const KINDS: Record<string, { c: 0 | 1 | 2 | 3; size: number; range: number; intensity: number }> = {
  street: { c: 0, size: 1.5, range: 22, intensity: 1 }, bulb: { c: 1, size: 0.9, range: 14, intensity: 0.8 }, sign: { c: 2, size: 0.6, range: 10, intensity: 0.7 },
  glow: { c: 3, size: 1.2, range: 0, intensity: 1 }, facade: { c: 2, size: 0.01, range: 16, intensity: 0.9 }, shop: { c: 2, size: 0.5, range: 9, intensity: 0.7 },
};
const DEFAULT_COLOR = 0xffc88c;
// Public lighting by what it is, not by what the caller painted it: high-pressure sodium (≈ 2100 K), LED (≈ 4500 K), historic globes and doorway bulbs (≈ 2700 K)
const SODIUM = 0xff9836, LED = 0xf0f3f6, GLOBE = 0xffc283;
const ROLE: Record<LampRole, number> = { heritage: GLOBE, park: GLOBE, arterial: SODIUM, street: SODIUM, lane: SODIUM, yard: GLOBE, entrance: GLOBE };
/** how far the eye adapts to the lamp: just enough to keep faces and clothes readable */
const ADAPT = 0.12;
const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
const tmp = new THREE.Color(), WARM = new THREE.Color(1, 0.86, 0.66);

function instanced(max: number, usage: THREE.Usage) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(quad, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const b = new THREE.InstancedInterleavedBuffer(new Float32Array(max * STRIDE), STRIDE, 1); b.setUsage(usage);
  g.setAttribute('aPos', new THREE.InterleavedBufferAttribute(b, 4, 0));
  g.setAttribute('aCol', new THREE.InterleavedBufferAttribute(b, 4, 4));
  g.setAttribute('aDir', new THREE.InterleavedBufferAttribute(b, 4, 8));
  g.setAttribute('aMisc', new THREE.InterleavedBufferAttribute(b, 4, 12));
  g.instanceCount = 0;
  return { g, b, max };
}
// aMisc: x switch-on threshold (0 = always on), y glow size, z seed, w how far the eye has adapted to the lamp colour (0..1)
const LAMP_ON = /* glsl */`
attribute vec4 aPos, aCol, aDir, aMisc; uniform float uTime;
float lampOn() {
	if ( aMisc.x <= 0.0 ) return 1.0;
	float n = uAtmo[0].w, k = smoothstep( aMisc.x, aMisc.x + 0.06, n );
	// a tired sodium tube here and there
	if ( aMisc.z > 0.988 ) k *= 0.55 + 0.45 * step( 0.12, fract( sin( floor( uTime * 7.0 ) * 12.9 + aMisc.z * 78.2 ) * 43758.5 ) );
	return k;
}`;

export const gbufUniforms = {
  uGBuf: { value: null as THREE.Texture | null },
  uProj: { value: new THREE.Vector4() },            // P00, P11, P20, P21
  uCamWorld: { value: new THREE.Matrix4() },
};
export const GBUF_GLSL = /* glsl */`
uniform sampler2D uGBuf; uniform vec4 uProj; uniform mat4 uCamWorld;
vec3 octDecode( vec2 e ) { vec3 n = vec3( e, 1.0 - abs( e.x ) - abs( e.y ) ); if ( n.z < 0.0 ) n.xy = ( 1.0 - abs( n.yx ) ) * vec2( n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0 ); return normalize( n ); }
vec3 viewPos( vec2 uv, float z ) { vec2 p = uv * 2.0 - 1.0; return vec3( ( p + uProj.zw ) / uProj.xy, -1.0 ) * z; }
`;

const VOL_VERT = /* glsl */`
${ATMO_GLSL}
${LAMP_ON}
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
}`;
const VOL_FRAG = /* glsl */`
precision highp float;
${GBUF_GLSL}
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
}`;

const GLOW_VERT = /* glsl */`
${LAMP_ON.replace('uniform float uTime;', 'uniform float uTime, uPxH;')}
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
}`.replace('attribute vec4 aPos', `${ATMO_GLSL}\nattribute vec4 aPos`);
const GLOW_FRAG = /* glsl */`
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
}`;

export class Lamps implements LightsApi {
  private groups = new Map<string, Float32Array>();
  private count = 0; private dirty = false;
  private still = instanced(4096, THREE.StaticDrawUsage);
  private moving = instanced(512, THREE.DynamicDrawUsage);
  private dyn = new Set<DynamicLight>();
  private glow: THREE.Mesh;
  private volStill: THREE.Mesh; private volMove: THREE.Mesh;
  private volMat: THREE.ShaderMaterial; private glowMat: THREE.ShaderMaterial;
  /** rendered by the post pipeline into the lamp buffer */
  readonly volumes = new THREE.Scene();
  private real: THREE.PointLight[] = [];
  private emissive = new Map<THREE.Material, { n: number; d: number }>();
  private lastEm = -1; private lastPick = new THREE.Vector3(1e9, 0, 0);
  private picks: { o: number; g: Float32Array; d: number }[] = [];
  private ctx: GameContext;
  private warned = new Set<string>();
  private warn(key: string, text: string) { if (!this.warned.has(key)) { this.warned.add(key); console.warn('[lights] ' + text); } }

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    const uTime = ctx.gfx.uniforms.uTime;
    this.volMat = new THREE.ShaderMaterial({
      vertexShader: VOL_VERT, fragmentShader: VOL_FRAG, uniforms: { uAtmo, uTime, ...gbufUniforms } as any,
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
    });
    this.glowMat = new THREE.ShaderMaterial({
      vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uAtmo, uTime, uPxH: { value: 900 } } as any,
      depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
    });
    this.glow = new THREE.Mesh(this.still.g, this.glowMat); this.glow.frustumCulled = false; this.glow.renderOrder = 900; this.glow.name = 'lamp-glows';
    ctx.scene.add(this.glow);
    this.volStill = new THREE.Mesh(this.still.g, this.volMat); this.volMove = new THREE.Mesh(this.moving.g, this.volMat);
    this.volStill.frustumCulled = this.volMove.frustumCulled = false;
    this.volumes.add(this.volStill, this.volMove);
    this.rebuildReal();
  }
  get lampCount() { return this.count; }
  get active() { return this.ctx.time.night > 0.02 && (this.count > 0 || this.dyn.size > 0); }

  rebuildReal() {
    const n = this.ctx.settings.quality === 'high' || this.ctx.settings.quality === 'ultra' ? 4 : 0;
    while (this.real.length > n) this.real.pop()!.removeFromParent();
    while (this.real.length < n) { const l = new THREE.PointLight(0xffffff, 0, 20, 2); l.name = 'lamp-specular'; this.real.push(l); this.ctx.scene.add(l); }
  }

  addGroup(group: string, lamps: Lamp[]) {
    this.removeGroup(group);
    if (!lamps?.length) return;
    const who = group.split(':').slice(0, group.startsWith('landmark') ? 2 : 1).join(':');
    let a = new Float32Array(lamps.length * STRIDE), n = 0;
    for (const l of lamps) {
      const name = l.kind ?? 'street'; let K = Object.hasOwn(KINDS, name) ? KINDS[name] : undefined;
      if (!K) { this.warn('kind:' + name + who, `unknown lamp kind "${name}" from ${who}: treated as "bulb"`); K = KINDS.bulb; }
      const range = l.range ?? K.range, power = l.intensity ?? K.intensity, size = l.size ?? K.size;
      if (!Number.isFinite(l.x + l.y + l.z) || !Number.isFinite(range + power + size) || power <= 0 || size < 0 || range < 0 || (range === 0 && K.c !== 3)) {
        this.warn('bad:' + who, `dropped a lamp from ${who}: x ${l.x} y ${l.y} z ${l.z} range ${l.range} intensity ${l.intensity} size ${l.size}`); continue;
      }
      const o = n++ * STRIDE;
      tmp.set(l.led ? LED : l.role && ROLE[l.role] !== undefined ? ROLE[l.role] : l.color ?? DEFAULT_COLOR);
      if (!Number.isFinite(tmp.r + tmp.g + tmp.b)) { this.warn('colour:' + who, `bad lamp colour ${l.color} from ${who}`); tmp.set(DEFAULT_COLOR); }
      const top = Math.max(tmp.r, tmp.g, tmp.b, 1); tmp.setRGB(Math.max(0, tmp.r) / top, Math.max(0, tmp.g) / top, Math.max(0, tmp.b) / top);
      const h = Math.sin(l.x * 12.9898 + l.z * 78.233) * 43758.5453, seed = h - Math.floor(h);
      const I = power * 5;
      a[o] = l.x; a[o + 1] = l.y; a[o + 2] = l.z; a[o + 3] = range;
      a[o + 4] = tmp.r * I; a[o + 5] = tmp.g * I; a[o + 6] = tmp.b * I; a[o + 7] = K.c;
      a[o + 11] = -2;
      a[o + 12] = l.nightOnly === false ? 0 : 0.30 + seed * 0.22; a[o + 13] = size; a[o + 14] = seed; a[o + 15] = ADAPT;
    }
    if (!n) return; if (n < lamps.length) a = a.slice(0, n * STRIDE);
    this.groups.set(group, a); this.count += n; this.dirty = true;
  }
  removeGroup(group: string) {
    const g = this.groups.get(group); if (!g) return;
    this.groups.delete(group); this.count -= g.length / STRIDE; this.dirty = true;
  }
  dynamic(init: Partial<Omit<DynamicLight, 'remove'>> = {}): DynamicLight {
    const l: DynamicLight = {
      position: init.position ?? new THREE.Vector3(), direction: init.direction ?? new THREE.Vector3(0, 0, -1), color: init.color ?? new THREE.Color(1, 1, 1),
      intensity: init.intensity ?? 0, range: init.range ?? 20, cone: init.cone ?? 0, remove: () => { this.dyn.delete(l); },
    };
    this.dyn.add(l); return l;
  }
  nightEmissive<T extends THREE.Material>(m: T, night = 1, day = 0): T {
    this.emissive.set(m, { n: night, d: day }); this.lastEm = -1;
    m.addEventListener('dispose', () => this.emissive.delete(m)); return m;
  }

  update() {
    const { ctx } = this;
    this.glowMat.uniforms.uPxH.value = ctx.renderer.domElement.height;
    if (this.dirty) {
      this.dirty = false;
      if (this.count > this.still.max) {
        this.still.g.dispose(); this.still = instanced(Math.ceil(this.count * 1.5), THREE.StaticDrawUsage);
        this.glow.geometry = this.volStill.geometry = this.still.g;
      }
      let o = 0; const arr = this.still.b.array as Float32Array;
      for (const g of this.groups.values()) { arr.set(g, o); o += g.length; }
      this.still.b.clearUpdateRanges(); this.still.b.addUpdateRange(0, o); this.still.b.needsUpdate = true;
      this.still.g.instanceCount = this.count; this.lastPick.x = 1e9;
    }
    const night = ctx.time.night;
    this.glow.visible = this.count > 0;
    // moving lights
    let n = 0; const a = this.moving.b.array as Float32Array, f = ctx.focus;
    for (const l of this.dyn) {
      if (!(l.intensity > 0) || !(l.range > 0) || n >= this.moving.max || !Number.isFinite(l.position.x + l.position.y + l.position.z + l.color.r + l.color.g + l.color.b)) continue;
      if (Math.abs(l.position.x - f.x) > 900 || Math.abs(l.position.z - f.z) > 900) continue;
      const o = n++ * STRIDE, I = l.intensity * 2.2 * Math.min(1, 0.15 + night);
      a[o] = l.position.x; a[o + 1] = l.position.y; a[o + 2] = l.position.z; a[o + 3] = l.range;
      a[o + 4] = l.color.r * I; a[o + 5] = l.color.g * I; a[o + 6] = l.color.b * I; a[o + 7] = 1;
      a[o + 8] = l.direction.x; a[o + 9] = l.direction.y; a[o + 10] = l.direction.z; a[o + 11] = l.cone > 0 ? Math.cos(l.cone) : -2;
      a[o + 12] = 0; a[o + 13] = 0; a[o + 14] = 0; a[o + 15] = 0.15;
    }
    this.moving.g.instanceCount = n;
    if (n) { this.moving.b.clearUpdateRanges(); this.moving.b.addUpdateRange(0, n * STRIDE); this.moving.b.needsUpdate = true; }
    this.volMove.visible = n > 0;

    if (Math.abs(night - this.lastEm) > 0.004) {
      this.lastEm = night;
      for (const [m, e] of this.emissive) (m as THREE.MeshStandardMaterial).emissiveIntensity = e.d + (e.n - e.d) * night;
    }
    this.pickReal(night);
  }

  /** measurements only (?trace=1): lamps whose volume reaches the screen, by registering system, and how many full screens their rectangles cover */
  inPass(cam: THREE.PerspectiveCamera) {
    const v = new THREE.Vector3(), P = cam.projectionMatrix.elements, night = this.ctx.time.night, by: Record<string, number> = {}; let n = 0, cover = 0;
    for (const [k, g] of this.groups) for (let o = 0; o < g.length; o += STRIDE) {
      const R = g[o + 3]; if (g[o + 7] > 2.5 || R <= 0 || (g[o + 12] > 0 && night <= g[o + 12])) continue;
      v.set(g[o], g[o + 1], g[o + 2]).applyMatrix4(cam.matrixWorldInverse); if (v.z > R || v.length() > 2600) continue;
      if ((P[0] * Math.abs(v.x) + v.z) / Math.hypot(P[0], 1) > R || (P[5] * Math.abs(v.y) + v.z) / Math.hypot(P[5], 1) > R) continue;
      let area = 1; const zn = -v.z - R, zf = -v.z + R;
      if (zn > 0.2) {
        const c = (lo: number, hi: number, p: number) => [Math.max(-1, Math.min((lo * p) / zn, (lo * p) / zf)), Math.min(1, Math.max((hi * p) / zn, (hi * p) / zf))];
        const x = c(v.x - R, v.x + R, P[0]), y = c(v.y - R, v.y + R, P[5]); if (x[0] >= x[1] || y[0] >= y[1]) continue; area = (x[1] - x[0]) * (y[1] - y[0]) / 4;
      }
      const s = k.startsWith('infra:flood') ? 'flood' : k.split(':')[0]; by[s] = (by[s] ?? 0) + 1; n++; cover += area;
    }
    return { registered: this.count, inPass: n, moving: this.moving.g.instanceCount, screens: +cover.toFixed(1), by };
  }

  /** specular glints from the nearest lamps, cross-faded by distance to the first lamp that did not make it */
  private pickReal(night: number) {
    const N = this.real.length; if (!N) return;
    if (night < 0.25 || !this.count) { for (const l of this.real) l.intensity = 0; return; }
    const c = this.ctx.camera.position;
    if (this.lastPick.distanceToSquared(c) > 0.25) {
      this.lastPick.copy(c);
      const best = this.picks; best.length = 0;
      for (const g of this.groups.values()) {
        const dx0 = g[0] - c.x, dz0 = g[2] - c.z; if (dx0 * dx0 + dz0 * dz0 > 640000) continue;
        for (let o = 0; o < g.length; o += STRIDE) {
          if (g[o + 7] > 1.5) continue;
          const dx = g[o] - c.x, dy = g[o + 1] - c.y, dz = g[o + 2] - c.z, d = dx * dx + dy * dy + dz * dz;
          if (d > 6400 || (best.length > N && d >= best[best.length - 1].d)) continue;
          let i = best.length; while (i > 0 && best[i - 1].d > d) i--;
          best.splice(i, 0, { o, g, d }); if (best.length > N + 1) best.pop();
        }
      }
    }
    const lim = this.picks.length > N ? Math.sqrt(this.picks[N].d) : 80;
    this.real.forEach((l, i) => {
      const p = this.picks[i]; if (!p) { l.intensity = 0; return; }
      const { o, g } = p, m = Math.max(g[o + 4], g[o + 5], g[o + 6], 1e-3) * 0.5;
      l.position.set(g[o], g[o + 1], g[o + 2]); l.color.setRGB(g[o + 4], g[o + 5], g[o + 6]).multiplyScalar(0.5 / m).lerp(WARM, 0.2);
      l.distance = g[o + 3] * 1.4;
      const th = g[o + 12], on = th <= 0 ? 1 : Math.min(1, Math.max(0, (night - th) / 0.06));
      l.intensity = 50 * m * on * Math.min(1, Math.max(0, (lim - Math.sqrt(p.d)) / 5));
    });
  }
}
