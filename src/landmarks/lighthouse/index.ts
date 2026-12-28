// Воронцовський маяк (1955, cast iron, 27.2 m) at the end of the Raid mole. Fl(3) R 12 s; fog signal: Morse «О» (three long blasts).
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { LandmarkModule } from '@/systems/landmarks/api';
import type { DynamicLight, LightsApi } from '@/systems/atmosphere/api';
import { MB, type V3 } from '../port_lib/mesh';
import { bake, disposeGroup, registerLamps } from '../port_lib/mats';

declare module '@/core/api' { interface Events { 'port:foghorn': { x: number; y: number; z: number } } }

const X = 1457, Z = -948.5, Y0 = 2.6, WHITE = 0xf4f1e8, RED = 0xb8322a, HL = 27; // light 27 m above the sea
const RING = [1.9, 1.86, 1.82, 1.78, 1.74, 1.7, 1.66, 1.62];

function build(m: MB, low: boolean) {
  const s = low ? 14 : 36; m.push(0, 0, 0);
  // stone caisson and round plinth
  m.mat('granite', 0xb9b1a4).cyl(0, -3, 0, 7.4, 6.9, 3 + 1.9, s, { ao: 0.6 }); m.color(0xd0c8ba).cyl(0, 1.9, 0, 7.15, 7.15, 0.35, s); m.cyl(0, 2.2, 0, 4.4, 4.2, 0.5, s); m.cyl(0, Y0, 0, 3.6, 3.5, 0.5, s);
  // flared foot, tubular tower assembled of flanged iron rings
  m.mat('paint', WHITE).lathe(0, 0, [[3.05, Y0 + 0.5], [2.95, Y0 + 0.7], [2.5, Y0 + 1.5], [2.2, Y0 + 2.5], [2.02, Y0 + 3.6], [1.92, Y0 + 4.6]], s); let y = Y0 + 4.6; const step = 2.3;
  for (let k = 0; k < 7; k++) { m.color(WHITE, 0.99 - (k % 2) * 0.015).cyl(0, y, 0, RING[k], RING[k + 1], step, s, { top: false }); if (!low) { m.color(0xe2ddd0).cyl(0, y + step - 0.09, 0, RING[k + 1] + 0.11, RING[k + 1] + 0.11, 0.18, s, { bottom: true }); for (let b = 0; b < 18; b++) { const a = b / 18 * 6.2832; m.box(Math.cos(a) * (RING[k + 1] + 0.05), y + step - 0.16, Math.sin(a) * (RING[k + 1] + 0.05), 0.07, 0.32, 0.07, { bottom: true }); } } y += step; }
  // y ≈ 23.3: corbelled gallery
  const G = y; m.color(WHITE).lathe(0, 0, [[1.62, G - 0.6], [1.75, G - 0.35], [2.35, G + 0.1], [2.75, G + 0.2], [2.75, G + 0.38]], s); m.mat('paint', 0x8a2a24).disc(0, G + 0.38, 0, 2.75, s); if (!low) for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; m.mat('paint', WHITE).beam([Math.cos(a) * 1.65, G - 1.3, Math.sin(a) * 1.65], [Math.cos(a) * 2.6, G + 0.12, Math.sin(a) * 2.6], 0.12, 0.16); }
  const rr: number[] = []; for (let i = 0; i <= 16; i++) rr.push(Math.cos(i / 16 * 6.2832) * 2.62, Math.sin(i / 16 * 6.2832) * 2.62); m.mat('paint', RED).railing(rr, G + 0.38, 1.1, low ? 3 : 0.9, low ? 2 : 4, 0.055);
  // red lantern: drum, diagonal astragals, cupola, vane
  m.color(RED).cyl(0, G + 0.38, 0, 1.5, 1.5, 1.25, s); const g0 = G + 1.63, g1 = g0 + 2.5; m.color(0x7a221c).cyl(0, g0 - 0.02, 0, 1.6, 1.6, 0.1, s); m.color(RED); const nb = low ? 6 : 12; for (let k = 0; k < nb; k++) { const a = k / nb * 6.2832, b = (k + 1) / nb * 6.2832, P = (t: number, yy: number): V3 => [Math.cos(t) * 1.45, yy, Math.sin(t) * 1.45]; m.beam(P(a, g0), P(b, g1), 0.06); m.beam(P(b, g0), P(a, g1), 0.06); m.beam(P(a, g0), P(b, g0 + 0.001), 0.06); }
  m.color(RED).cyl(0, g1, 0, 1.68, 1.6, 0.22, s, { bottom: true }); m.lathe(0, 0, [[1.72, g1 + 0.2], [1.55, g1 + 0.55], [1.1, g1 + 1.1], [0.5, g1 + 1.45], [0.3, g1 + 1.55], [0.3, g1 + 1.85], [0.36, g1 + 1.95], [0.2, g1 + 2.15], [0, g1 + 2.2]], s); m.mat('metal', 0xb9bec0).beam([0, g1 + 2.1, 0], [0, g1 + 3.7, 0], 0.06); if (!low) { m.mat('paint', RED).beam([-0.5, g1 + 3.1, 0], [0.6, g1 + 3.1, 0], 0.05); m.quad([0.3, g1 + 2.95, 0], [0.7, g1 + 2.9, 0], [0.7, g1 + 3.3, 0], [0.3, g1 + 3.15, 0]); m.quad([0.7, g1 + 2.9, 0], [0.3, g1 + 2.95, 0], [0.3, g1 + 3.15, 0], [0.7, g1 + 3.3, 0]); }
  // door, portholes up the stair, fog-signal hut, ladder and bollards
  m.push(0, 0, 0, 2.2); m.mat('paint', 0x7a221c).box(0, Y0 + 0.5, 2.55, 1.05, 2.2, 0.7); m.color(WHITE).box(0, Y0 + 2.7, 2.6, 1.5, 0.2, 1.1, { bottom: true }); m.mat('win', 0xffd9a0, 0.6); for (let k = 0; k < 4; k++) { m.push(0, Y0 + 6 + k * 4.2, 0, k * 1.5); m.mat('paint', 0xd8d2c4).box(0, 0, 1.72, 0.62, 0.9, 0.24); m.mat('win', 0xffd9a0, 0.55).box(0, 0.12, 1.8, 0.4, 0.66, 0.14); m.pop(); } m.pop();
  if (!low) { m.mat('plaster', 0xeee8da).box(5.0, 2.2, 1.2, 2.2, 2.3, 2.4, { ao: 0.8 }); m.mat('paint', RED).box(5.0, 4.5, 1.2, 2.6, 0.16, 2.8, { bottom: true }); m.mat('paint', 0x55595c); for (const z of [0.7, 1.7]) { m.push(6.1, 3.7, z, 0, 0, -Math.PI / 2); m.cyl(0, 0, 0, 0.12, 0.34, 0.6, 10); m.pop(); } const q: number[] = []; for (let i = 3; i <= 29; i++) q.push(Math.cos(i / 32 * 6.2832 + 0.8) * 6.9, Math.sin(i / 32 * 6.2832 + 0.8) * 6.9); m.mat('paint', WHITE).railing(q, 2.25, 1.05, 1.6, 3, 0.05); m.mat('paint', 0x33363a); for (const a of [2.4, 3.6, 5.2]) m.cyl(Math.cos(a) * 6.3, 2.25, Math.sin(a) * 6.3, 0.25, 0.2, 0.55, 8); }
  m.pop(); return { g0, g1 };
}

const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const root = new THREE.Group(), hi = new MB(), lo = new MB(), { g0 } = build(hi, false); build(lo, true); const H = bake(ctx, hi, { name: 'lighthouse' }), L = bake(ctx, lo, { name: 'lighthouse-low', cast: false }); L.visible = false; H.userData.moving = L.userData.moving = true; /* update() switches them */ root.add(H, L); root.position.set(X, 0, Z);
    const ly = g0 + 1.25; // light centre
    // optic (fresnel drum) + lantern glass
    const opt = new MB('metal'); opt.mat('metal', 0xd9b46a); for (let k = 0; k < 6; k++) opt.cyl(0, -0.9 + k * 0.34, 0, 0.6 - Math.abs(k - 2.5) * 0.06, 0.6 - Math.abs(k - 2.5) * 0.06, 0.06, 16, { bottom: true }); const optic = bake(ctx, opt, { cast: false }); optic.userData.moving = true; optic.position.y = ly; root.add(optic);
    const U = ctx.gfx.uniforms, uA = { value: 0 }, uP = { value: new THREE.Vector3(X, ly, Z) }, uOn = { value: 0 };
    const add = (vs: string, fs: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA, uP, uOn, uTime: U.uTime }, vertexShader: vs, fragmentShader: fs });
    // three beams 30° apart, each one ribbon turned to the eye about its own axis: three flashes, then dark for the rest of the 12 s turn
    const bp: number[] = [], bu: number[] = [], bi: number[] = [], N = 12; for (let b = 0; b < 3; b++) for (let k = 0; k <= N; k++) { const t = (k / N) ** 2; for (const e of [-1, 1]) { bp.push(t, e, b * Math.PI / 6); bu.push(t, e); } if (k) { const i0 = bp.length / 3 - 4; bi.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3); } }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2)); bg.setIndex(bi);
    const beamM = add(`varying vec3 vU; varying float vK; uniform float uA; uniform vec3 uP;
      void main(){ float az = uA + position.z, t = position.x; vec3 d = vec3(cos(az), 0., sin(az)); vec3 P = uP + d * t * 1700.; vec3 V = P - cameraPosition; vec3 s = cross(d, V); float sl = length(s); s /= max(sl, 1e-3);
        vK = smoothstep(2., 30., sl); float wd = 0.9 + t * 60. + length(V) * .0012; vU = vec3(t, position.y * wd, wd); P += s * position.y * wd; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
      'varying vec3 vU; varying float vK; uniform float uOn; void main(){ float t = vU.x, e = min(1., abs(vU.y / vU.z)); float a = exp(-e*e*5.) * (1.-e) * (1.-t)*(1.-t) / (0.35 + t*4.0); gl_FragColor = vec4(vec3(1.0,.42,.30) * a * .2 * vK * uOn, 1.); }');
    const beams = new THREE.Mesh(bg, beamM); beams.frustumCulled = false; beams.renderOrder = 20; root.add(beams);
    // glare: camera-facing disc that swells when a beam sweeps the eye; at least a few pixels wide however far away
    const glare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), add(`varying vec2 vP; varying float vF; uniform float uA; uniform vec3 uP;
      void main(){ vP = position.xy; vec4 c = viewMatrix * vec4(uP,1.); vec3 d = cameraPosition - uP; float az = atan(d.z, d.x), f = 0.; for (int i=0;i<3;i++){ float q = az - (uA + float(i)*0.5235988); f = max(f, cos(q)); } vF = pow(max(f,0.), 260.); float dist = length(c.xyz); float s = max(1.3, dist*0.0042) * (1. + 7.*vF); c.xyz += normalize(-c.xyz)*2.2; c.xy += position.xy*s; gl_Position = projectionMatrix * c; }`,
      'varying vec2 vP; varying float vF; uniform float uOn; void main(){ float r = length(vP); float a = pow(max(0.,1.-r),3.5) + 0.5*exp(-r*r*60.); a += vF * 0.35 * exp(-abs(vP.y)*26.) * max(0.,1.-abs(vP.x)); gl_FragColor = vec4(mix(vec3(1.,.22,.12), vec3(1.,.75,.6), exp(-r*r*50.)) * a * (0.35 + 5.*vF) * uOn, 1.); }'));
    glare.frustumCulled = false; glare.renderOrder = 21; beams.userData.moving = glare.userData.moving = true; root.add(glare); ctx.gfx.prepMaterial(beamM); ctx.gfx.prepMaterial(glare.material as THREE.Material);
    let spots: DynamicLight[] = [], dead = false; void ctx.when<LightsApi>('lights').then((l) => { if (dead) return; for (let b = 0; b < 3; b++) spots.push(l.dynamic({ color: new THREE.Color(0xff6a4a), range: 420, cone: 0.05, intensity: 0 })); });
    const off = registerLamps(ctx, 'lm:lighthouse', [{ x: X + 3, y: Y0 + 3.4, z: Z + 2.4, color: 0xffd2a0, range: 16, intensity: 0.9, kind: 'bulb', size: 0.8 }, { x: X, y: ly, z: Z, color: 0xff7a5a, range: 14, intensity: 1.2, kind: 'bulb', size: 1.5 }]);
    let horn = 0, k = 0; const ring: number[] = []; for (let i = 0; i < 24; i++) ring.push(X + Math.cos(i / 24 * 6.2832) * 7.1, Z + Math.sin(i / 24 * 6.2832) * 7.1);
    return {
      object: root,
      collision: { surfaces: [{ ring, heightAt: () => 2.25, thickness: 5, tag: 'granite' }], statics: [{ kind: 'circle', x: X, z: Z, r: 3, y0: 0, y1: 6, tag: 'building' }, { kind: 'circle', x: X, z: Z, r: 1.95, y0: 6, y1: 31, tag: 'building' }, { kind: 'poly', ring: [X + 3.9, Z, X + 6.1, Z, X + 6.1, Z + 2.4, X + 3.9, Z + 2.4], y0: 2, y1: 4.6, tag: 'building' }] },
      update(dt, c) {
        const d = Math.hypot(c.camera.position.x - X, c.camera.position.z - Z); H.visible = d < 700; L.visible = !H.visible; const n = c.time.night, fog = (c.use<any>('weather')?.fog ?? 0) as number; uOn.value = Math.max(0, Math.min(1, Math.max(n * 1.25 - 0.1, fog)));
        const a = (c.elapsed / 12) * Math.PI * 2; uA.value = a; optic.rotation.y = -a; beams.visible = glare.visible = uOn.value > 0.01;
        spots.forEach((s, i) => { const q = a + i * Math.PI / 6; s.position.set(X, ly, Z); s.direction.set(Math.cos(q), -0.05, Math.sin(q)).normalize(); s.intensity = uOn.value * 2.2; });
        horn -= dt; if (fog > 0.5 && horn <= 0) { k++; horn = k % 3 ? 4 : 28; const at = { x: X, y: 6, z: Z }; c.bus.emit('port:foghorn', at); (c.bus.emit as any)('audio:play', { kind: 'foghorn', at: new THREE.Vector3(X, 6, Z) }); }
      },
      dispose() { dead = true; off(); spots.forEach((s) => s.remove()); disposeGroup(root); beamM.dispose(); (glare.material as THREE.Material).dispose(); },
    };
  },
};
void HL;
export default mod;
