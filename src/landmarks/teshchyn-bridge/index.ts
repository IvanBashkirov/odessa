// Тещин міст — the slender 1968 footbridge over Viiskovyi Descent, its railings heavy with lovers' padlocks, and the Heart.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import { Mason, Frame, disposeTree, landmarkMaterial, type LandmarkModule, type V3 } from '@/systems/landmarks/kit';
import { rngFor, range, pick } from '@/shared/rng';
import { registerLamps } from '../primorsky_lib/parts';

const A = { x: -216.71, z: -279.32 }, B = { x: -351.87, z: -273.62 }, HEART = { x: -377.5, z: -280.1 };
const L = Math.hypot(B.x - A.x, B.z - A.z), HW = 2.9;
const KNEE = [48, 83], FOOT = [40, 91];
const LOCK_COLORS = [0xc9a24a, 0xb8903c, 0xd8d8d6, 0xa9adb0, 0xb03a30, 0xc7657a, 0x3f6fa0, 0x77736b, 0x8a5a3a, 0xd9c27a];
/** girder depth along the bridge: thin at the ends and the middle, deep over the raking legs */
function depth(s: number): number {
  const k = (c: number) => Math.exp(-(((s - c) / 11) ** 2));
  return 0.95 + 1.75 * Math.min(1, k(KNEE[0]) + k(KNEE[1]));
}

const mod: LandmarkModule = {
  build(ctx: GameContext) {
    // local frame: origin at the palace end, +x along the bridge to the west, +z to the north (sea side)
    const ux = (B.x - A.x) / L, uz = (B.z - A.z) / L;
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-uz, 0, ux)).setPosition(A.x, 0, A.z);
    const W = (s: number, z: number) => ({ x: A.x + ux * s - uz * z, z: A.z + uz * s + ux * z });
    const H = (s: number, z: number) => { const p = W(s, z); return ctx.terrain.heightAt(p.x, p.z); };
    // the roads layer ramps the approach paths up to a bridge deck 1.2 m above the ground at both ends: meet them there
    const yA = H(-3, 0) + 1.21, yB = H(L + 4, 0) + 1.22;
    const Y = (s: number) => yA + ((yB - yA) * s) / L + 0.55 * Math.sin((Math.PI * Math.min(L, Math.max(0, s))) / L);
    const rng = rngFor('teshchyn');
    const make = (lod: 0 | 1) => {
      const b = new Mason('concrete', 0xc9c5ba), n = lod ? 24 : 64;
      for (let i = 0; i < n; i++) {
        const a = (L * i) / n, c = (L * (i + 1)) / n, ya = Y(a), yc = Y(c), da = ya - depth(a), dc = yc - depth(c), bw = 1.55;
        b.mat('tiles', 0xa9a196); b.quad([a, ya, HW], [c, yc, HW], [c, yc, -HW], [a, ya, -HW]);
        b.mat('concrete', 0xcfcabd);
        for (const s of [1, -1]) {
          const q = (p: V3[], mul: any = 1) => (s > 0 ? b.quad(p[0], p[1], p[2], p[3], mul) : b.quad(p[1], p[0], p[3], p[2], mul));
          q([[a, ya - 0.32, s * (HW + 0.12)], [c, yc - 0.32, s * (HW + 0.12)], [c, yc + 0.12, s * (HW + 0.12)], [a, ya + 0.12, s * (HW + 0.12)]]); // fascia
          q([[a, ya - 0.46, s * bw], [c, yc - 0.46, s * bw], [c, yc - 0.32, s * (HW + 0.12)], [a, ya - 0.32, s * (HW + 0.12)]], 0.75); // slab soffit
          q([[a, da, s * (bw - 0.18)], [c, dc, s * (bw - 0.18)], [c, yc - 0.46, s * bw], [a, ya - 0.46, s * bw]], [0.95, 0.95, 0.68, 0.68]); // web
          q([[a, ya + 0.12, s * (HW + 0.12)], [c, yc + 0.12, s * (HW + 0.12)], [c, yc + 0.12, s * (HW - 0.12)], [a, ya + 0.12, s * (HW - 0.12)]]);
          q([[c, yc, s * (HW - 0.12)], [a, ya, s * (HW - 0.12)], [a, ya + 0.12, s * (HW - 0.12)], [c, yc + 0.12, s * (HW - 0.12)]], 0.9);
        }
        b.quad([a, da, -(bw - 0.18)], [c, dc, -(bw - 0.18)], [c, dc, bw - 0.18], [a, da, bw - 0.18], 0.9);
      }
      // raking legs and their footings
      for (const k of [0, 1]) for (const z of [-0.95, 0.95]) {
        const s0 = FOOT[k], s1 = KNEE[k], g = Math.min(H(s0, z), H(s0 + 1, z)), top = Y(s1) - depth(s1) + 0.4;
        b.mat('concrete', 0xc4bfb2); const hw = 0.42, w0 = 0.5, w1 = 1.05;
        const lo: V3[] = [[s0 - w0, g - 1, z - hw], [s0 + w0, g - 1, z - hw], [s0 + w0, g - 1, z + hw], [s0 - w0, g - 1, z + hw]], hi: V3[] = [[s1 - w1, top, z - hw], [s1 + w1, top, z - hw], [s1 + w1, top, z + hw], [s1 - w1, top, z + hw]];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad(lo[j], lo[i], hi[i], hi[j], [0.75, 0.75, 0.95, 0.95]); }
        b.box(s0 - 1.3, g - 1.5, z - 1.0, s0 + 1.3, g + 0.35, z + 1.0);
      }
      // abutments
      for (const e of [0, 1]) { const s = e ? L : 0, d = e ? 1 : -1; b.mat('ashlar', 0xc8b995); b.box(s - d * 1.6, H(s - d * 6, 0) - 4, -HW - 0.5, s + d * 5, Y(s) - 0.02, HW + 0.5); b.mat('stone', 0xd9cfb6); for (const z of [-1, 1]) if (!lod) { b.block(s + d * 0.3, Y(s), z * (HW + 0.25), 0.7, 1.35, 0.7, 0.05); b.block(s + d * 0.3, Y(s) + 1.35, z * (HW + 0.25), 0.86, 0.14, 0.86, 0.04, true); } }
      // railing
      b.mat('iron', 0x2f4a45);
      const seg = lod ? 24 : 54;
      for (const z of [-HW, HW]) for (let i = 0; i < seg; i++) {
        const a = (L * i) / seg, c = (L * (i + 1)) / seg; b.bar([a, Y(a) + 1.12, z], [c, Y(c) + 1.12, z], 0.075, 0.055); if (lod) continue;
        b.bar([a, Y(a) + 0.98, z], [c, Y(c) + 0.98, z], 0.03); b.bar([a, Y(a) + 0.2, z], [c, Y(c) + 0.2, z], 0.035); b.box(a - 0.03, Y(a) + 0.05, z - 0.03, a + 0.03, Y(a) + 1.12, z + 0.03);
      }
      return b;
    };
    const object = new THREE.Group(), low = new THREE.Group();
    const place = (o: THREE.Object3D) => { o.applyMatrix4(m); return o; };
    object.add(place(make(0).build(ctx, { name: 'teshchyn' }))); low.add(place(make(1).build(ctx, { name: 'teshchyn-low', shadow: false })));
    // vertical bars (instanced)
    const bm = new Mason('iron', 0x2f4a45); bm.box(-0.009, 0, -0.009, 0.009, 0.78, 0.009, 'bt');
    const bars: THREE.Matrix4[] = []; const nb = Math.floor(L / 0.125); for (const z of [-HW, HW]) for (let i = 0; i < nb; i++) { const s = ((i + 0.5) / nb) * L; bars.push(new THREE.Matrix4().makeTranslation(s, Y(s) + 0.2, z)); }
    const barsG = place(bm.buildInstanced(ctx, bars, { name: 'teshchyn-bars' })); barsG.traverse((o) => { o.castShadow = false; }); object.add(barsG);

    // ── padlocks: a body and a shackle, hung in clusters, with colours of brass, steel, paint and rust
    const heart = new Frame(HEART.x, ctx.terrain.heightAt(HEART.x, HEART.z), HEART.z, 170);
    const lk = new Mason('brass', 0xffffff); lk.box(-0.026, -0.055, -0.011, 0.026, 0, 0.011, ''); for (const x of [-0.017, 0.017]) lk.box(x - 0.0035, 0, -0.0035, x + 0.0035, 0.032, 0.0035, 'bt'); lk.box(-0.0205, 0.03, -0.0035, 0.0205, 0.037, 0.0035, '');
    const lg = lk.bucketGeometry('brass')!, locks: { m: THREE.Matrix4; c: number }[] = [], tq = new THREE.Quaternion(), te = new THREE.Euler();
    for (let i = 0; i < 2300; i++) {
      const cl = Math.sin(i * 0.37) * 9, s = Math.min(L - 1, Math.max(1, (i % 3 ? L * (0.5 + (rng() - 0.5) * 0.9) : L * (0.18 + 0.64 * Math.round(rng() * 7) / 7) + (rng() - 0.5) * 3) + cl * 0.05)), z = rng() < 0.6 ? HW : -HW, side = rng() < 0.5 ? 1 : -1;
      const h = rng() < 0.62 ? 0.92 + (rng() - 0.5) * 0.05 : 0.27 + Math.pow(rng(), 1.5) * 0.66, k = range(rng, 0.9, 1.5);
      locks.push({ m: new THREE.Matrix4().copy(m).multiply(new THREE.Matrix4().compose(new THREE.Vector3(s, Y(s) + h, z + side * 0.027), tq.setFromEuler(te.set((rng() - 0.5) * 0.3, (rng() - 0.5) * 1.1, (rng() - 0.5) * 0.7)), new THREE.Vector3(k, k, k))), c: pick(rng, LOCK_COLORS) });
    }
    // ── the Heart: a forged heart on a low bench-plinth, also full of locks
    const heartPt = (t: number, r: number): V3 => { const a = t * Math.PI * 2; return [r * 0.062 * 16 * Math.sin(a) ** 3, 1.62 + r * 0.062 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)), 0]; };
    const hb = new Mason('granite', 0x99928a); hb.grounded(0, 0.4, 0.7, () => { hb.block(0, 0, 0, 2.7, 0.14, 1.5, 0.03); hb.block(0, 0.14, 0, 2.2, 0.32, 0.62, 0.04); }); hb.mat('wood', 0x8a5a38); hb.box(-1.05, 0.46, -0.28, 1.05, 0.51, 0.28, '');
    hb.mat('iron', 0x9c2f2c); const hp: V3[] = []; for (let i = 0; i <= 48; i++) hp.push(heartPt(i / 48, 1)); hb.tube(hp, 0.045, 8, false); const h2: V3[] = []; for (let i = 0; i <= 48; i++) h2.push(heartPt(i / 48, 0.82)); hb.tube(h2, 0.02, 6, false);
    for (let i = 0; i < 40; i++) hb.bar(heartPt(i / 40, 0.82), heartPt(i / 40, 1), 0.012);
    object.add(hb.build(ctx, { frame: heart, name: 'heart' }));
    for (let i = 0; i < 260; i++) { const p = heartPt(rng(), 0.82 + 0.18 * rng()), k = range(rng, 1, 1.9); locks.push({ m: new THREE.Matrix4().copy(heart.matrix).multiply(new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], (rng() - 0.5) * 0.08), tq.setFromEuler(te.set(0, (rng() - 0.5) * 1.4, (rng() - 0.5) * 0.7)), new THREE.Vector3(k, k, k))), c: pick(rng, LOCK_COLORS) }); }
    const im = new THREE.InstancedMesh(lg, landmarkMaterial(ctx, 'brass').mat, locks.length), col = new THREE.Color();
    locks.forEach((q, i) => { im.setMatrixAt(i, q.m); im.setColorAt(i, col.setHex(q.c).multiplyScalar(0.75)); }); im.computeBoundingSphere(); im.receiveShadow = true; im.name = 'padlocks'; object.add(im);

    // lamps on slim posts
    const lb = new Mason('iron', 0x2f4a45), pts: { s: number; z: number }[] = []; for (let i = 0; i < 6; i++) pts.push({ s: 11 + i * 22.6, z: i % 2 ? HW + 0.02 : -HW - 0.02 });
    for (const p of pts) { lb.mat('iron', 0x2f4a45); lb.tube([[p.s, Y(p.s), p.z], [p.s, Y(p.s) + 3.5, p.z]], [0.06, 0.04], 8); lb.mat('lampglass', 0xfff0d6); lb.ellipsoid(p.s, Y(p.s) + 3.66, p.z, 0.19, 0.19, 0.19, 12, 8); }
    object.add(place(lb.build(ctx, { name: 'teshchyn-lamps' })));
    const undo = registerLamps(ctx, 'landmark:teshchyn', pts.map((p) => { const w = W(p.s, p.z); return { x: w.x, y: Y(p.s) + 3.66, z: w.z, color: 0xffd9ac, range: 17, intensity: 0.9, kind: 'park' }; }));

    // ── the tremble when somebody jumps
    let amp = 0, t = 0, off = 0;
    const onDeck = (x: number, z: number) => { const dx = x - A.x, dz = z - A.z, s = dx * ux + dz * uz, q = -dx * uz + dz * ux; return s > 2 && s < L - 2 && Math.abs(q) < HW + 0.3 ? s / L : -1; };
    const un = (ctx.bus.on as any)('player:land', () => { const u = onDeck(ctx.player.position.x, ctx.player.position.z); if (u > 0) amp = Math.min(0.05, amp + 0.022 * Math.sin(Math.PI * u)); }) as () => void;
    const w = (s: number, z: number) => { const p = W(s, z); return [p.x, p.z]; };
    const ringD = [...w(-5, -HW), ...w(L + 5, -HW), ...w(L + 5, HW), ...w(-5, HW)];
    const statics: StaticShape[] = [];
    for (const z of [-HW, HW]) for (let i = 0; i < 9; i++) { const a = W((L * i) / 9, z), c = W((L * (i + 1)) / 9, z), y0 = Math.min(Y((L * i) / 9), Y((L * (i + 1)) / 9)); statics.push({ kind: 'segment', ax: a.x, az: a.z, bx: c.x, bz: c.z, thickness: 0.12, y0: y0 - 0.4, y1: y0 + 1.6, tag: 'fence' }); }
    for (const k of [0, 1]) { const p = W((FOOT[k] + KNEE[k]) / 2, 0); statics.push({ kind: 'circle', x: p.x, z: p.z, r: 1.8, y0: 0, y1: Y(FOOT[k]) - 2.5, tag: 'stone' }); }
    statics.push({ ...heart.rect(-1.1, -0.31, 1.1, 0.31, 0, 0.51, 'bench') });
    const surfaces = [{ ring: ringD, heightAt: (x: number, z: number) => { const s = (x - A.x) * ux + (z - A.z) * uz; return Y(s) + off * Math.sin((Math.PI * Math.min(L, Math.max(0, s))) / L); }, thickness: 1.0, tag: 'bridge' }];
    return {
      object, low, collision: { statics, surfaces },
      update(dt) { if (amp < 0.0004) { if (off) { off = 0; object.position.y = 0; } return; } t += dt; amp *= Math.exp(-dt * 0.9); off = Math.sin(t * 13) * amp; object.position.y = off; },
      dispose() { undo(); un(); disposeTree(object); disposeTree(low); },
    };
  },
};
export default mod;
