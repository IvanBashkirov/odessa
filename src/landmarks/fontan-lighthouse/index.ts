// Одеський маяк on the cape of Velykyi Fontan, beside the monastery wall. OSM w843698439: 6.5 m square foot, 42 m high; light Fl(3) W 12 s (1.5 s on, three times, 3 s apart), about 84 m above the sea.
// White round tower on a square stone foot, two galleries, glazed lantern: the division of the tower is interpretation.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { DynamicLight, LightsApi } from '@/systems/atmosphere/api';
import { Frame, Mason, disposeTree, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, assemble, edges, nextFrame, outward } from '../hist_lib/lib';
import { railing, seat, strip } from '../hist_lib/iron';

const WHITE = 0xf3f1ea, TRIM = 0xe2ddd0, ROOF = 0x47625a, S = 3.23, LY = 37.7;
const R = (y: number) => 2.62 - (y - 5.2) * 0.0285;
export async function tower(H: House) {
  const { b, lod } = H, seg = lod ? 10 : 36; H.trim = TRIM; H.glow = 0xffd79a; H.frame = 0xdfe2de;
  // rain and rust run down from the gallery, salt darkens the sea side
  const worn = (x: number, y: number, z: number) => { const a = Math.atan2(x, z), n = Math.sin(a * 9.3) * Math.sin(a * 23.7 + 1.3) * 0.5 + Math.sin(a * 41) * 0.2, d = Math.max(0, Math.min(1, (y - 21) / 12)); return 1 - Math.max(0, n) * 0.26 * d - 0.05 * (0.5 + 0.5 * Math.sin(y * 1.7 + a * 2)) - (y < 7.5 ? 0.08 * (7.5 - y) / 2.3 : 0); };
  for (let i = 0; i < 4; i++) { await H.rest(); b.at({ ry: (i * Math.PI) / 2 }, () => { H.wall(-S, S, -2, 4.4, S, i === 0 ? [{ x: 0, y: 0.32, w: 1.25, h: 2.75, k: 'round', f: 'door', frame: 0x3f5a4c, t: 0.24, tp: 0.1, key: true }] : lod ? [] : [{ x: 0, y: 1.5, w: 0.9, h: 1.7, k: 'round', t: 0.2, tp: 0.08, lit: i === 1 ? 1 : 0.3 }], { mat: 'hist_ashlar', c: 0xe7dfcc, depth: 0.45 }); if (!lod) { b.mat('stone', TRIM); for (const s of [-1, 1]) for (let j = 0; j < 7; j++) { const w = j % 2 ? 0.34 : 0.52; b.box(s > 0 ? S - w : -S - 0.05, 0.6 + j * 0.52, S - 0.02, s > 0 ? S + 0.05 : -S + w, 0.6 + j * 0.52 + 0.47, S + 0.05, 'n'); } } }); }
  await H.rest(); const sq = outward([-S, -S, S, -S, S, S, -S, S]); if (!lod) { b.mat('granite', 0x9d978b); b.sweep([[0.16, -2], [0.16, 0.5], [0, 0.62]], sq, 0, { closed: true }); b.box(-0.95, -0.6, S, 0.95, 0.3, S + 0.85, 'b'); b.box(-1.2, -0.6, S, 1.2, 0.15, S + 1.2, 'b'); }
  H.cornice(sq, 4.1, 0.5, 0.34, { closed: true }); b.mat('tin', 0x8c9791); b.cap([sq], 4.55); b.mat('plaster', WHITE); b.lathe([[3.1, 4.5], [3.1, 4.75], [2.85, 5.0], [R(5.2), 5.2]], seg);
  // shaft
  const rows = lod ? [5.2, 32.6] : [5.2, 8.6, 12, 15.4, 18.8, 22.2, 25.6, 29, 32.6]; for (let k = 0; k < rows.length - 1; k++) { await H.rest(); b.mat('plaster', WHITE); b.shade(worn, () => { const p: V2[] = [], n = lod ? 1 : 3; for (let j = 0; j <= n; j++) { const y = rows[k] + ((rows[k + 1] - rows[k]) * j) / n; p.push([R(y), y]); } b.lathe(p, lod ? 12 : 48); }); if (!lod && k && k % 2 === 0) { b.mat('stone', TRIM); const y = rows[k], q = R(y); b.lathe([[q, y - 0.16], [q + 0.1, y - 0.1], [q + 0.1, y + 0.06], [q, y + 0.14]], 36); } }
  // stair windows climbing round
  if (!lod) for (let i = 0; i < 7; i++) { await H.rest(); const y = 7.6 + i * 3.55, q = R(y); b.at({ ry: i * 1.62 }, () => { b.at({ z: q - 0.28 }, () => { b.mat('stone', TRIM); b.box(-0.42, y - 0.14, 0, 0.42, y, 0.42, ''); b.box(-0.42, y, 0, -0.29, y + 1.25, 0.36, 'b'); b.box(0.29, y, 0, 0.42, y + 1.25, 0.36, 'b'); b.box(-0.46, y + 1.25, 0, 0.46, y + 1.4, 0.42, ''); }); H.fill({ x: 0, y, w: 0.58, h: 1.25, lit: 0.85, cols: 2, rows: 2, sill: false }, q + 0.02, 0.0); }); }
  // corbelled gallery, watch room, upper gallery
  await H.rest(); const g = 32.6, r0 = R(g); b.mat('plaster', WHITE); b.lathe([[r0, g - 0.9], [r0 + 0.12, g - 0.75], [r0 + 0.12, g - 0.5]], seg); if (!lod) { b.mat('stone', TRIM); for (let i = 0; i < 16; i++) b.at({ ry: (i / 16) * 6.28319 }, () => { b.box(-0.1, g - 0.5, r0 - 0.1, 0.1, g + 0.02, r0 + 0.86, 'n'); b.box(-0.1, g - 0.95, r0 - 0.1, 0.1, g - 0.5, r0 + 0.42, 'n'); }); }
  b.mat('stone', TRIM); b.lathe([[r0, g], [r0 + 1.02, g], [r0 + 1.06, g + 0.08], [r0 + 1.06, g + 0.2], [1.5, g + 0.24]], seg); b.mat('plaster', WHITE); b.lathe([[1.72, g + 0.2], [1.72, 35.5]], seg); b.mat('stone', TRIM); b.lathe([[1.72, 35.3], [1.98, 35.45], [2.3, 35.5], [2.34, 35.68], [1.3, 35.72]], seg);
  if (!lod) { b.at({ y: g + 0.24, z: 1.7 }, () => { b.mat('paint', 0x3f5a4c); b.box(-0.36, 0, -0.06, 0.36, 1.85, 0.05, 'b'); }); for (let i = 1; i < 6; i++) b.at({ ry: i * 1.047 }, () => H.fill({ x: 0, y: g + 1.1, w: 0.5, h: 0.7, k: 'circle', lit: 1, sill: false }, 1.73, 0)); }
  const rail = (q: number, y: number, n: number) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.28319, c = ((i + 1) / n) * 6.28319, A: V2 = [Math.sin(a) * q, Math.cos(a) * q], C: V2 = [Math.sin(c) * q, Math.cos(c) * q]; if (lod) { b.mat('paint', 0x4a5450); b.bar([A[0], y + 1, A[1]], [C[0], y + 1, C[1]], 0.06); continue; } b.mat('paint', 0x4a5450); for (const h of [0.35, 0.7, 1.05]) b.bar([A[0], y + h, A[1]], [C[0], y + h, C[1]], h > 1 ? 0.05 : 0.026); b.box(A[0] - 0.022, y, A[1] - 0.022, A[0] + 0.022, y + 1.08, A[1] + 0.022, 'b'); } };
  await H.rest(); rail(r0 + 0.96, g + 0.22, lod ? 8 : 22); rail(2.2, 35.7, lod ? 8 : 18);
  // lantern: iron drum, glass between diagonal bars, cupola with ball and vane
  await H.rest(); b.mat('paint', WHITE); b.lathe([[1.42, 35.7], [1.42, 36.4], [1.5, 36.44], [1.5, 36.52], [1.36, 36.54]], seg); b.lathe([[1.36, 38.9], [1.56, 38.95], [1.62, 39.1]], seg); if (!lod) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28319, c = ((i + 1) / 12) * 6.28319, q = 1.38; b.bar([Math.sin(a) * q, 36.5, Math.cos(a) * q], [Math.sin(c) * q, 38.95, Math.cos(c) * q], 0.045); b.bar([Math.sin(c) * q, 36.5, Math.cos(c) * q], [Math.sin(a) * q, 38.95, Math.cos(a) * q], 0.045); }
  await H.rest(); b.mat('glass').color(0xfff0c8, lod ? 0.35 : 0.22); b.lathe([[0.62, 36.55], [0.8, 37.0], [0.88, LY], [0.8, 38.4], [0.62, 38.85]], lod ? 8 : 20);
  b.mat('tin', ROOF); b.lathe([[1.62, 39.1], [1.66, 39.2], [1.5, 39.55], [1.12, 40.1], [0.62, 40.5], [0.34, 40.62], [0.34, 40.86], [0.42, 40.92], [0.2, 41.1]], lod ? 10 : 28); b.mat('paint', 0x4a5450); if (!lod) b.ellipsoid(0, 41.2, 0, 0.17, 0.17, 0.17, 10, 7); b.box(-0.025, 41.2, -0.025, 0.025, 42, 0.025, 'b'); if (!lod) { b.box(-0.3, 41.68, -0.01, 0.42, 41.72, 0.01, ''); b.box(0.2, 41.58, -0.01, 0.42, 41.84, 0.01, ''); }
}

/** three white beams a quarter turn apart and a dark quarter: Fl(3) every 12 s. Drawn as ribbons turned to the eye; plus a glare that swells as a beam passes. */
function beacon(P: THREE.Vector3) {
  const uA = { value: 0 }, uP = { value: P }, uOn = { value: 0 }, mat = (vs: string, fs: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA, uP, uOn }, vertexShader: vs, fragmentShader: fs });
  const p: number[] = [], ix: number[] = [], N = 12; for (let k = 0; k < 3; k++) for (let i = 0; i <= N; i++) { for (const e of [-1, 1]) p.push((i / N) ** 2, e, (k * Math.PI) / 2); if (i) { const a = p.length / 3 - 4; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const bm = mat(`varying vec3 vU; varying float vK; uniform float uA; uniform vec3 uP;
void main(){ float az = uA + position.z, t = position.x; vec3 d = vec3(cos(az), -0.004, sin(az)), Q = uP + d * t * 1900., V = Q - cameraPosition, s = cross(d, V); float sl = length(s); s /= max(sl, 1e-3);
vK = smoothstep(2., 34., sl); float w = 0.8 + t * 62. + length(V) * .0012; vU = vec3(t, position.y * w, w); gl_Position = projectionMatrix * viewMatrix * vec4(Q + s * position.y * w, 1.); }`,
    'varying vec3 vU; varying float vK; uniform float uOn; void main(){ float t = vU.x, e = min(1., abs(vU.y / vU.z)), a = exp(-e*e*5.) * (1.-e) * (1.-t)*(1.-t) / (0.35 + t*4.); gl_FragColor = vec4(vec3(1.,.93,.76) * a * .1 * vK * uOn, 1.); }');
  const gm = mat(`varying vec2 vP; varying float vF; uniform float uA; uniform vec3 uP;
void main(){ vP = position.xy; vec4 c = viewMatrix * vec4(uP, 1.); vec3 d = cameraPosition - uP; float az = atan(d.z, d.x), f = 0.; for (int i = 0; i < 3; i++) f = max(f, cos(az - uA - float(i) * 1.5707963)); vF = pow(max(f, 0.), 220.); float s = max(1.2, length(c.xyz) * .004) * (1. + 6. * vF); c.xyz += normalize(-c.xyz) * 2.; c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
    'varying vec2 vP; varying float vF; uniform float uOn; void main(){ float r = length(vP), a = pow(max(0., 1.-r), 3.5) + .5 * exp(-r*r*60.); a += vF * .3 * exp(-abs(vP.y)*26.) * max(0., 1.-abs(vP.x)); gl_FragColor = vec4(mix(vec3(1.,.82,.5), vec3(1.,.96,.86), exp(-r*r*50.)) * a * (.3 + 4.5*vF) * uOn, 1.); }');
  const beams = new THREE.Mesh(g, bm), glare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), gm); for (const m of [beams, glare]) { m.frustumCulled = false; m.userData.moving = true; m.userData.shadow = 'none'; m.renderOrder = 20; m.visible = false; } beams.name = 'fontan-lighthouse:beams'; glare.name = 'fontan-lighthouse:glare';
  return { uA, uOn, beams, glare };
}

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const ring = outward((osm as any).w843698439.polygons[0].outer as number[]), e = edges(ring).sort((p, q) => p.nz - q.nz)[0], cx = (ring[0] + ring[2] + ring[4] + ring[6]) / 4, cz = (ring[1] + ring[3] + ring[5] + ring[7]) / 4;
    const y0 = ctx.terrain.heightAt(cx + e.nx * 3.6, cz + e.nz * 3.6) + 0.04, f = new Frame(cx, y0, cz, 180 - (e.ry * 180) / Math.PI);
    const full = new Mason('stone', TRIM), H = new House(full, 0, rngFor('fontan-lighthouse')); await tower(H); await nextFrame(); const low = new Mason('stone', TRIM); await tower(new House(low, 1, rngFor('fontan-lighthouse')));
    // the keeper's yard: flags to the service road, whitewashed stones, a bench, a low railing to the slope
    const Y = (x: number, z: number) => { const p = f.toWorld(x, z); return ctx.terrain.heightAt(p.x, p.z) - y0; }, surfaces = strip(ctx, full, f, (() => { const q = f.toLocal(503.2, 12274.6); return [[0, S + 1.1], [0, 8], [q.x * 0.45, 8 + (q.z - 8) * 0.55], [q.x, q.z]] as V2[]; })(), 1.5, { c: 0xc9bfa9, edge: 0xf4f2ea }); await H.rest();
    full.at({ x: -2.1, y: Y(-2.1, 4.3), z: 4.3 }, () => seat(full, 1.7, 0x4d6a78)); railing(full, [-4.6, 5.4], [-4.6, -5.4], Y, { h: 1.0, gap: 0.3, c: 0xe9e9e2 }); await H.rest(); railing(full, [-4.6, -5.4], [4.6, -5.4], Y, { h: 1.0, gap: 0.3, c: 0xe9e9e2 }); await H.rest(); railing(full, [4.6, -5.4], [4.6, 5.4], Y, { h: 1.0, gap: 0.3, c: 0xe9e9e2 });
    const p = new Mason('plaster'); p.box(-S, -1, -S, S, 4.5, S); p.lathe([[2.6, 4.5], [1.85, 32.6], [2.9, 32.7], [1.7, 32.9], [1.7, 35.6], [1.4, 35.7], [1.4, 39], [0, 41]], 10);
    const statics: StaticShape[] = [f.rect(-S, -S, S, S, -2, 4.6), f.circle(0, 0, 2.7, 4.6, 40), f.segment(-4.6, 5.4, -4.6, -5.4, 0.1, -1, 1.1, 'fence'), f.segment(-4.6, -5.4, 4.6, -5.4, 0.1, -1, 1.1, 'fence'), f.segment(4.6, -5.4, 4.6, 5.4, 0.1, -1, 1.1, 'fence'), f.rect(-2.95, 4.0, -1.25, 4.6, -0.5, Y(-2.1, 4.3) + 0.46, 'bench')];
    surfaces.push(f.surface([-0.95, S, 0.95, S, 0.95, S + 0.85, -0.95, S + 0.85], () => 0.3, 1, 'granite'), f.surface([-1.2, S + 0.85, 1.2, S + 0.85, 1.2, S + 1.2, -1.2, S + 1.2], () => 0.15, 1, 'granite'));
    const pos = new THREE.Vector3(cx, y0 + LY, cz), B = beacon(pos); let dead = false; const spots: DynamicLight[] = [];
    void ctx.when<LightsApi>('lights').then((l) => { if (!dead) for (let i = 0; i < 3; i++) spots.push(l.dynamic({ color: new THREE.Color(0xfff0cc), range: 420, cone: 0.05, intensity: 0 })); });
    const inst = await assemble(ctx, { id: 'fontan-lighthouse', f, full, low, proxy: p, statics, surfaces, lamps: [{ x: 0.95, y: 3.35, z: S + 0.35, color: 0xffd2a0, range: 14, intensity: 1, kind: 'bulb' }, { x: 0, y: LY, z: 0, color: 0xfff0cc, range: 12, intensity: 1, kind: 'glow' }],
      signs: [{ t: 'Одеський маяк\nВеликий Фонтан', style: 'plaque', x: -1.75, y: 1.95, z: S + 0.07, h: 0.5 }] });
    // the light belongs to both versions: it is what one sees from the beaches
    const holder = new THREE.Group(); holder.name = 'fontan-lighthouse:light'; holder.add(B.beams, B.glare); holder.userData.moving = true; for (const m of [B.beams, B.glare]) ctx.gfx.prepMaterial(m.material as THREE.Material); ctx.scene.add(holder);
    const off = inst.dispose.bind(inst);
    inst.update = (_dt, c) => { const n = c.time.night; B.uOn.value = Math.max(0, Math.min(1, (n - 0.25) * 2.4)); const a = (c.elapsed / 12) * Math.PI * 2; B.uA.value = a; const on = B.uOn.value > 0.01 && Math.hypot(c.camera.position.x - cx, c.camera.position.z - cz) < 3300; B.beams.visible = B.glare.visible = on; for (let i = 0; i < spots.length; i++) { const s = spots[i], q = a + (i * Math.PI) / 2; s.position.copy(pos); s.direction.set(Math.cos(q), -0.05, Math.sin(q)).normalize(); s.intensity = B.uOn.value * 2; } };
    inst.dispose = () => { dead = true; for (const s of spots) s.remove(); ctx.scene.remove(holder); disposeTree(holder); off(); };
    return inst;
  },
};
export default mod;
