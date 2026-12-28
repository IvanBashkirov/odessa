// Theatre Square, east garden: the musical fountain, its ring of flower parterres, and Max Blondat's "Youth" fountain by the museum.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { LightsApi, DynamicLight } from '@/systems/atmosphere/api';
import { Mason, PROFILES, defineMaterial, disposeTree, placement, castIronLamp, stats, type LandmarkModule, type OsmExtract } from '@/systems/landmarks/kit';
import { ringCentroid } from '@/shared/geom';
import { rngFor } from '@/shared/rng';
import { loadSculptures, sculptMaterial } from '../opera/index';
import { offsetRing } from '../opera/plan';
import { Jets, basinWater, type Jet } from '../opera/water';
import { bench, flowers, hedge } from '../opera/garden';
import osm from './osm.json';

defineMaterial('hedge', { tex: ['hedge', 'foliage', 'plaster'], roughness: 0.95 });
const O = osm as unknown as OsmExtract, ring = (id: string) => O[id].polygons![0].outer;
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const T = (x: number, z: number) => ctx.terrain.heightAt(x, z), object = new THREE.Group(), basin = ring('w187865614'), c = ringCentroid(basin);
    let hi = -1e9; for (let i = 0; i < basin.length; i += 2) hi = Math.max(hi, T(basin[i], basin[i + 1])); const y0 = hi + 0.12, wy = y0 + 0.3;
    const L = (r: number[]) => r.map((v, i) => v - (i % 2 ? c.z : c.x));
    object.position.set(c.x, 0, c.z); const b = new Mason('granite', 0xa79f96), B = L(basin);
    // basin: outer kerb wall, coping, floor, inner tier with a bowl
    b.sweep([[0.06, -1.6], [0.06, 0.02], [0.0, 0.06], [0, 0.34], [0.09, 0.38], [0.1, 0.46], [0.04, 0.5], [-0.36, 0.5], [-0.4, 0.46], [-0.4, -0.3]], B, y0, { closed: true });
    b.color(0x3d6f78); b.cap([offsetRing(B, -0.35)], y0 - 0.18, 1); b.mat('granite', 0xb3aaa0);
    const el = (kx: number, kz: number, n = 40) => { const r: number[] = []; for (let i = 0; i < n; i++) { const a = -(i / n) * Math.PI * 2; r.push(Math.cos(a) * kx, -Math.sin(a) * kz); } return r; };
    b.lathe([[2.0, y0 - 0.2], [2.0, y0 + 0.42], [2.12, y0 + 0.5], [2.12, y0 + 0.6], [1.86, y0 + 0.62], [1.8, y0 + 0.5], [0, y0 + 0.46]], 40); b.lathe([[0.5, y0 + 0.4], [0.32, y0 + 0.7], [0.26, y0 + 1.1], [0.55, y0 + 1.35], [1.15, y0 + 1.55], [1.2, y0 + 1.65], [1.08, y0 + 1.66], [0.4, y0 + 1.5], [0, y0 + 1.5]], 32);
    b.mat('bronze', 0x5f7f6a); const jets: Jet[] = []; const noz = (x: number, z: number, y: number) => b.lathe([[0.07, 0], [0.05, 0.12], [0.03, 0.2], [0, 0.2]], 8, { cx: x, cz: z, y });
    jets.push({ x: 0, y: y0 + 1.7, z: 0, vx: 0, vz: 0, vy: 11.4, ch: 0, n: 420, s: 0.2, size: 0.13 }); noz(0, 0, y0 + 1.5);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; jets.push({ x: Math.cos(a) * 1.5, y: y0 + 0.65, z: Math.sin(a) * 1.5, vx: -Math.cos(a) * 0.15, vz: -Math.sin(a) * 0.15, vy: 7.2, ch: 1, n: 70, s: 0.12, size: 0.09 }); }
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, x = Math.cos(a) * 5.4, z = Math.sin(a) * 8.6; noz(x, z, wy - 0.1); jets.push({ x, y: wy + 0.1, z, vx: -Math.cos(a) * 2.1, vz: -Math.sin(a) * 3.2, vy: 6.6, ch: 2, n: 62, s: 0.09, size: 0.075 }); }
    for (let i = 0; i < 20; i++) { const a = ((i + 0.5) / 20) * Math.PI * 2, x = Math.cos(a) * 3.8, z = Math.sin(a) * 6; noz(x, z, wy - 0.1); jets.push({ x, y: wy + 0.1, z, vx: 0, vz: 0, vy: 5.2, ch: 3, n: 46, s: 0.1, size: 0.08 }); }
    void el; const low = new THREE.Group(); low.position.copy(object.position); const main = b.build(ctx, { name: 'fountain' }); object.add(main); low.add(main.clone());
    await new Promise((r) => setTimeout(r));
    const J = new Jets(ctx, jets, 'opera-fountain'); J.mesh.geometry.boundingSphere!.radius += 6; object.add(J.mesh);
    const W = basinWater(ctx, offsetRing(B, -0.37), wy), W2 = basinWater(ctx, el(1.84, 1.84), y0 + 0.56), W3 = basinWater(ctx, el(1.1, 1.1, 28), y0 + 1.62); object.add(W.mesh, W2.mesh, W3.mesh);
    // parterres: boxwood edging and carpets of summer flowers
    const g = new THREE.Group(); object.add(g); g.position.set(-c.x, 0, -c.z);
    const h = new Mason('hedge', 0x4d6b38), beds = ['w423035495', 'w423035496', 'w423035497', 'w423035498', 'w423035499', 'w423035500'].map(ring), gy = (x: number, z: number) => T(x, z) + 0.12;
    const soil = new Mason('granite', 0x4a3b2c); for (const r of beds) { hedge(h, offsetRing(r, -0.22), 0.4, 0.36, gy); soil.color(0x4f6a34); soil.cap([offsetRing(r, -0.1)], (x, z) => T(x, z) + 0.14, 1); }
    const hg = h.build(ctx, { name: 'parterre-hedges' }); g.add(hg, soil.build(ctx, { name: 'parterre-soil' })); const lg = new THREE.Group(); lg.position.copy(g.position); const bl = new Mason('plaster', 0xa8402e); for (const r of beds) bl.cap([offsetRing(r, -0.4)], (x, z) => T(x, z) + 0.32, 1); lg.add(hg.clone(), bl.build(ctx, { name: 'parterre-low' })); low.add(lg);
    await new Promise((r) => setTimeout(r));
    const pal = [0xc8203a, 0xf2b21b, 0xf6f1e6, 0xd94f8c, 0x7a3fa0];
    await new Promise((r) => setTimeout(r));
    const fl = flowers(ctx, beds.map((r) => offsetRing(r, -0.45)), 13, rngFor('opera-parterre'), (x, z) => T(x, z) + 0.12, (x, z, _k, e) => { const a = Math.atan2(z - c.z, x - c.x); if (e < 0.32) return pal[2]; const w = Math.sin(a * 9) * 0.55 + 1.55; return e > w ? pal[0] : e > w - 0.45 ? pal[1] : Math.sin(a * 18) > 0.3 ? pal[3] : pal[4]; }); g.add(fl);
    // ── "Молодість"
    const geos = await loadSculptures(), mat = sculptMaterial(ctx, 0x6d7f70, 'bronze', 0.5), yc = ring('w770571744'), yy = Math.max(...yc.filter((_, i) => i % 2 === 0).map((x, i) => T(x, yc[i * 2 + 1]))) + 0.1, q = ringCentroid(yc), y = new Mason('granite', 0x9c958c);
    const Y = yc.map((v, i) => v - (i % 2 ? q.z : q.x)); y.sweep([[0.04, -1.2], [0.04, 0.3], [0.1, 0.36], [0.08, 0.44], [-0.28, 0.44], [-0.3, 0.38], [-0.3, 0]], Y, yy, { closed: true }); y.color(0x46686a); y.cap([offsetRing(Y, -0.28)], yy + 0.02, 1); y.color(0xaba398); y.lathe([[0.62, yy], [0.55, yy + 0.4], [0.5, yy + 0.75], [0.62, yy + 0.85], [0.6, yy + 0.95], [0, yy + 0.95]], 20);
    const yg = new THREE.Group(); yg.position.set(q.x - c.x, 0, q.z - c.z); yg.add(y.build(ctx, { name: 'youth' })); object.add(yg);
    const W4 = basinWater(ctx, offsetRing(Y, -0.28), yy + 0.26); yg.add(W4.mesh);
    const add = (n: string, ms: THREE.Matrix4[]) => { const ge = geos.get(n); if (!ge) return; const im = new THREE.InstancedMesh(ge, mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); yg.add(im); };
    add('molodist', [placement({ y: yy + 0.93, ry: -Math.PI / 2, s: 1.25 })]); const fr = [0, 1, 2, 3].map((i) => { const a = i * 1.57 + 0.6; return { x: Math.cos(a) * 1.05, z: Math.sin(a) * 0.95, ry: -a - Math.PI / 2 }; }); add('frog', fr.map((p) => placement({ ...p, y: yy + 0.24, s: 1.25 })));
    const J2 = new Jets(ctx, fr.map((p): Jet => ({ x: p.x, y: yy + 0.5, z: p.z, vx: -p.x * 0.75, vz: -p.z * 0.75, vy: 3.6, ch: 0, n: 50, s: 0.05, size: 0.05 })), 'youth'); yg.add(J2.mesh);
    await new Promise((r) => setTimeout(r));
    // benches and candelabra round the ring walk
    const bs: THREE.Matrix4[] = [], bw: { x: number; z: number; h: number }[] = [], lampM = new Mason('iron', 0x22302b), lamps: Parameters<LightsApi['addGroup']>[1] = [];
    for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * Math.PI * 2, x = c.x + Math.cos(a) * 15.6, z = c.z + Math.sin(a) * 22.4; if (i === 4 || i === 5) continue; const ry = Math.atan2(c.x - x, c.z - z); bs.push(placement({ x: x - c.x, y: T(x, z) + 0.1, z: z - c.z, ry })); bw.push({ x, z, h: 0 }); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.26, x = c.x + Math.cos(a) * 15.4, z = c.z + Math.sin(a) * 22.2, ly = T(x, z) + 0.05; lampM.at({ x: x - c.x, y: ly, z: z - c.z }, () => { for (const p of castIronLamp(lampM, { globes: 3, h: 3.9, arm: 0.45 })) if (Math.hypot(p[0], p[2]) < 0.1) lamps.push({ x, y: ly + p[1], z, color: 0xffd9a0, range: 15, intensity: 0.8, kind: 'bulb', role: 'heritage', size: 1.2 }); }); bw.push({ x, z, h: 1 }); }
    const bm = new Mason('wood'); bench(bm); object.add(bm.buildInstanced(ctx, bs, { name: 'benches' }), lampM.build(ctx, { name: 'candelabra' }));
    let lit = false, dyn: DynamicLight[] = []; const col = new THREE.Color();
    console.log('[opera-fountain]', JSON.stringify(stats(object)));
    const statics: StaticShape[] = [{ kind: 'poly', ring: basin, y0: y0 - 1, y1: y0 + 0.55, tag: 'fountain' }, { kind: 'poly', ring: yc, y0: yy - 1, y1: yy + 1.6, tag: 'fountain' }, ...bw.map((p): StaticShape => p.h ? { kind: 'circle', x: p.x, z: p.z, r: 0.3, y0: T(p.x, p.z) - 1, y1: T(p.x, p.z) + 4, tag: 'lamp' } : { kind: 'circle', x: p.x, z: p.z, r: 0.6, y0: T(p.x, p.z) - 0.5, y1: T(p.x, p.z) + 0.5, tag: 'bench', ref: { heading: (Math.atan2(c.x - p.x, -(c.z - p.z)) * 180) / Math.PI, seatY: T(p.x, p.z) + 0.55 } })];
    return {
      object, low, collision: { statics },
      update(_dt, c2) {
        const Li = c2.use<LightsApi>('lights'); if (!lit && Li?.addGroup) { Li.addGroup('landmark:opera-fountain', lamps); dyn = [0, 1, 2].map((i) => Li.dynamic({ range: 13, intensity: 0, cone: 0, position: new THREE.Vector3(c.x + [0, 0, 0][i], wy + [3.2, 1.2, 1.2][i], c.z + [0, -7, 7][i]) } as any)); lit = true; }
        fl.userData.thin(c2.camera);
        // the waltz: 3/4 pulse at 0.9 Hz bar, slow swells over a two-minute programme
        const t = c2.elapsed, bar = t * 0.9, beat = (k: number) => 0.5 + 0.5 * Math.cos((bar - k / 3) * Math.PI * 2), sw = (p: number, o: number) => 0.5 + 0.5 * Math.sin(t * p + o);
        J.power[0] = 0.35 + 0.65 * sw(0.11, 1) * (0.75 + 0.25 * beat(0)); J.power[1] = 0.25 + 0.75 * sw(0.17, 2.2) * (0.7 + 0.3 * beat(1)); J.power[2] = 0.45 + 0.5 * sw(0.13, 0.3); J.power[3] = 0.2 + 0.8 * beat(2) * sw(0.23, 3.1); J.sync(); J2.sync();
        const n = c2.time.night; for (let i = 0; i < 4; i++) J.tint[i].setHSL((t * 0.018 + i * 0.13) % 1, 0.62, 0.56); W.glow.copy(J.tint[2]).lerp(col.set(0xffe2b0), 0.35); W2.glow.copy(J.tint[1]); W3.glow.copy(J.tint[0]);
        dyn.forEach((d, i) => { d.intensity = n * 0.9; d.color.copy(J.tint[i]); });
      },
      dispose() { disposeTree(object); disposeTree(low); J.dispose(); J2.dispose(); for (const w of [W, W2, W3, W4]) w.dispose(); mat.dispose(); dyn.forEach((d) => d.remove()); if (lit) ctx.use<LightsApi>('lights')?.removeGroup('landmark:opera-fountain'); },
    };
  },
};
export default mod;
void PROFILES;
