// Fountain water for the Opera quarter: jets as ballistic droplets on the GPU + a rippling basin surface.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { rngFor } from '@/shared/rng';

export interface Jet { x: number; y: number; z: number; /** horizontal velocity */ vx: number; vz: number; /** launch speed at full power */ vy: number; /** program channel 0..3 */ ch: number; n: number; /** spread */ s?: number; size?: number }

/** channels: strength 0..1 per ring, tint: night colour per ring */
export class Jets {
  readonly mesh: THREE.Mesh; readonly power = [1, 1, 1, 1]; readonly tint = [0, 1, 2, 3].map(() => new THREE.Color(0xfff0d8));
  private mat: THREE.MeshStandardMaterial; private u: Record<string, THREE.IUniform>;
  constructor(ctx: GameContext, jets: Jet[], key: string) {
    const rng = rngFor(key), g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('normal', q.attributes.normal); g.setAttribute('uv', q.attributes.uv);
    const n = jets.reduce((a, j) => a + j.n, 0), O = new Float32Array(n * 4), V = new Float32Array(n * 4), P = new Float32Array(n * 3); let k = 0; const box = new THREE.Box3();
    for (const j of jets) { box.expandByPoint(new THREE.Vector3(j.x, j.y, j.z)); for (let i = 0; i < j.n; i++, k++) { const s = j.s ?? 0.12, t = (2 * j.vy) / 9.81; O.set([j.x, j.y, j.z, j.ch], k * 4); V.set([j.vx + (rng() - 0.5) * s * 2, j.vy * (0.97 + rng() * 0.05), j.vz + (rng() - 0.5) * s * 2, t], k * 4); P.set([(i + rng()) / j.n, (j.size ?? 0.07) * (0.6 + rng() * 0.8), rng()], k * 3); } }
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(O, 4)); g.setAttribute('aV', new THREE.InstancedBufferAttribute(V, 4)); g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 3)); g.instanceCount = n;
    g.boundingSphere = box.expandByScalar(8).getBoundingSphere(new THREE.Sphere()); q.dispose();
    this.u = { uPw: { value: new THREE.Vector4(1, 1, 1, 1) }, uT0: { value: this.tint[0] }, uT1: { value: this.tint[1] }, uT2: { value: this.tint[2] }, uT3: { value: this.tint[3] }, uTm: ctx.gfx.uniforms.uTime, uNt: ctx.gfx.uniforms.uNight, uWd: ctx.gfx.uniforms.uWind };
    const m = (this.mat = new THREE.MeshStandardMaterial({ color: 0xf4faff, roughness: 0.35, transparent: true, depthWrite: false })); const u = this.u;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aO; attribute vec4 aV; attribute vec3 aP; uniform vec4 uPw; uniform float uTm; uniform vec2 uWd; uniform vec3 uT0; uniform vec3 uT1; uniform vec3 uT2; uniform vec3 uT3; varying vec3 vTn; varying vec2 vQ; varying float vFd;`)
        .replace('#include <begin_vertex>', `
float pw = aO.w < 0.5 ? uPw.x : aO.w < 1.5 ? uPw.y : aO.w < 2.5 ? uPw.z : uPw.w; pw = max(pw, 0.03); float sp = sqrt(pw);
float T = aV.w * sp; float f = fract(aP.x + uTm / max(T, 0.05)); float t = f * T;
vec3 c = aO.xyz + vec3(aV.x * sp, aV.y * sp, aV.z * sp) * t + vec3(0.0, -4.905 * t * t, 0.0) + vec3(uWd.x, 0.0, uWd.y) * 0.18 * t * t; 
vec3 vel = vec3(aV.x, aV.y - 9.81 * t / sp, aV.z) * sp;
vec3 toC = normalize(cameraPosition - (modelMatrix * vec4(c, 1.0)).xyz); vec3 up = normalize(vel + vec3(0.0, 0.001, 0.0)); vec3 rt = normalize(cross(up, toC));
float sz = aP.y * (0.7 + 1.3 * f); vec3 transformed = c + rt * position.x * sz + up * position.y * sz * (1.6 + 0.22 * length(vel));
vTn = aO.w < 0.5 ? uT0 : aO.w < 1.5 ? uT1 : aO.w < 2.5 ? uT2 : uT3; vQ = position.xy * 2.0; vFd = smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.86, 1.0, f)) * step(0.05, pw) * (0.55 + 0.45 * aP.z);`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNt; varying vec3 vTn; varying vec2 vQ; varying float vFd;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFd * 0.62 * (1.0 - smoothstep(0.35, 1.0, dot(vQ, vQ)));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vTn * uNt * 0.75;');
    };
    ctx.gfx.prepMaterial(m); this.mesh = new THREE.Mesh(g, m); this.mesh.renderOrder = 5; this.mesh.name = 'jets';
  }
  sync() { this.u.uPw.value.set(this.power[0], this.power[1], this.power[2], this.power[3]); }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}
/** Rippling water surface for a flat ring (local coordinates). glow = colour of the under-water lamps */
export function basinWater(ctx: GameContext, ring: number[], y: number, color = 0x34676a): { mesh: THREE.Mesh; glow: THREE.Color; dispose(): void } {
  const sh = new THREE.Shape(); for (let i = 0; i < ring.length; i += 2) i ? sh.lineTo(ring[i], -ring[i + 1]) : sh.moveTo(ring[0], -ring[1]);
  const g = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2); g.translate(0, y, 0); const glow = new THREE.Color(0xffd9a0), n = ctx.gfx.uniforms;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uTm: n.uTime, uNt: n.uNight, uGl: { value: glow } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTm; uniform float uNt; uniform vec3 uGl;\nvec2 wv(vec2 p){ vec2 r = vec2(0.0); float a = 1.0; for (int i = 0; i < 5; i++) { float an = float(i) * 2.4 + 0.5; vec2 d = vec2(cos(an), sin(an)); float f = 2.2 + float(i) * 1.9; r += d * cos(dot(p, d) * f + uTm * (1.6 + float(i) * 0.7)) * a; a *= 0.8; } return r; }')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 w = wv(vWp.xz) * 0.055; normal = normalize((viewMatrix * vec4(normalize(vec3(-w.x, 1.0, -w.y)), 0.0)).xyz); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uGl * uNt * (0.22 + 0.16 * max(0.0, wv(vWp.xz * 1.7).x));'); };
  ctx.gfx.prepMaterial(m); const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return { mesh, glow, dispose() { g.dispose(); m.dispose(); } };
}
