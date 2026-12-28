// Соборна площа: Vorontsov, the fountain, the flower row on Преображенська, the chess corner, benches and paving.
import * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import type { Lamp } from '@/systems/atmosphere/api';
import { Mason, disposeTree, type LandmarkModule, type V3 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { Jets, basinWater, type Jet } from '../opera/water';
import { bench, chain } from '../primorsky_lib/parts';
import { S as L, STALLS, CHESS, BENCHES } from '../centre_lib/layout';
import { paving, groundPatch, kerbs, castBy, noCast, proxyOf, text, condense, lampGroup, frameAt, terr, benchStatic, type Ground } from '../centre_lib/parts';
import * as O from './objects';
import groundJson from './ground.json';

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const g = groundJson as Ground, H = terr(ctx), object = new THREE.Group(), low = new THREE.Group(), statics: StaticShape[] = [], surfaces: SurfacePatch[] = [groundPatch(ctx, g)], pause = () => new Promise<void>((r) => setTimeout(r, 0)), rng = rngFor('soborna');
    const add = (vis: THREE.Object3D, proxy: THREE.Object3D) => { object.add(castBy(ctx, vis, proxy), vis); };
    const warm = new THREE.Color(0xbfb3a2), cool = new THREE.Color(0xa59e95), red = new THREE.Color(0x9a7264), v = L.vorontsov, fo = L.fountain;
    const tint = (x: number, z: number, c: THREE.Color) => { const d = Math.min(Math.hypot(x - v.x, z - v.z), Math.hypot(x - fo.x, z - fo.z)); c.copy(cool).lerp(warm, 0.5 + 0.5 * Math.sin(x * 0.08 - z * 0.05)); if (d < 13) c.lerp(red, 0.22 + 0.2 * Math.cos(d * 1.2)); };
    object.add(paving(ctx, g, tint, 'soborna')); low.add(paving(ctx, g, tint, 'soborna-low')); const k = new Mason('granite'); kerbs(k, g, H); object.add(noCast(k.build(ctx, { name: 'soborna-kerbs' })));
    // Vorontsov
    const vf = frameAt(ctx, v), vb = new Mason('granite'); O.monument(vb); await pause(); const vm = vb.build(ctx, { frame: vf, name: 'vorontsov-monument' });
    const lowV = () => { const p = new Mason('granite'); O.monument(p, true); return p.build(ctx, { frame: vf, name: 'vorontsov-low' }); }; add(vm, lowV()); low.add(noCast(lowV()));
    text(ctx, object, vf, 'Світлійшому князю\nМихайлу Семеновичу Воронцову\nвдячні співвітчизники\n1863', 'plaque', 0, 2.7, 1.262, 0.95);
    const pb = new Mason('iron'); O.post(pb); const posts: V3[] = []; const q = 4.9; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const t = j / 3, c = [[q, q], [-q, q], [-q, -q], [q, -q]], a = c[i], e = c[(i + 1) % 4]; posts.push([a[0] + (e[0] - a[0]) * t, 0, a[1] + (e[1] - a[1]) * t]); }
    object.add(noCast(pb.buildInstanced(ctx, posts.map((p) => new THREE.Matrix4().makeTranslation(...p)), { frame: vf, name: 'chain-posts' }))); const cb = new Mason('iron', 0x2b322f); posts.forEach((p, i) => { const n = posts[(i + 1) % 12]; chain(cb, [p[0], 0.62, p[2]], [n[0], 0.62, n[2]], 0.2, 0.17, 0.034); statics.push(vf.segment(p[0], p[2], n[0], n[2], 0.1, 0, 0.75)); }); object.add(noCast(cb.build(ctx, { frame: vf, name: 'chains' }))); statics.push(vf.rect(-3.2, -3.2, 3.2, 3.2, -0.5, 0.65), vf.rect(-1.65, -1.65, 1.65, 1.65, 0, 8.4));
    // fountain
    const ff = frameAt(ctx, { ...fo, heading: 0 }), fb = new Mason('granite'); O.fountain(fb, fo.r); add(fb.build(ctx, { frame: ff, name: 'soborna-fountain' }), proxyOf(ctx, ff, (p) => { p.lathe([[fo.r, 0], [fo.r, 0.55], [fo.r - 0.3, 0.55]], 8); p.lathe([[0.35, 0.3], [0.35, 1.5], [1.35, 1.7], [0.15, 1.75], [0.6, 2.65], [0, 2.9]], 10); }));
    const oct = Array.from({ length: 8 }, (_, i) => { const a = -((i + 0.5) / 8) * Math.PI * 2; return [Math.cos(a) * (fo.r - 0.12), -Math.sin(a) * (fo.r - 0.12)]; }).flat(), basin = basinWater(ctx, oct, 0.44, 0x3a6a6c), wg = new THREE.Group(); wg.applyMatrix4(ff.matrix); wg.add(basin.mesh); const jets: Jet[] = [{ x: 0, y: 3.05, z: 0, vx: 0, vz: 0, vy: 4.4, ch: 0, n: 110, s: 0.35, size: 0.07 }];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; jets.push({ x: Math.sin(a) * 1.4, y: 1.76, z: Math.cos(a) * 1.4, vx: Math.sin(a) * 0.5, vz: Math.cos(a) * 0.5, vy: 0.55, ch: 1, n: 16, s: 0.07, size: 0.055 }); jets.push({ x: Math.sin(a) * 3.3, y: 0.46, z: Math.cos(a) * 3.3, vx: -Math.sin(a) * 1.7, vz: -Math.cos(a) * 1.7, vy: 5.2, ch: 2, n: 34, s: 0.05, size: 0.06 }); }
    const water = new Jets(ctx, jets, 'soborna-fountain'); water.power[2] = 0.75; for (const t of water.tint) t.set(0xffe2b8); water.sync(); wg.add(water.mesh); object.add(wg); statics.push(ff.circle(0, 0, fo.r + 0.3, -0.5, 0.62), ff.circle(0, 0, 0.95, 0.5, 3)); { const p = new Mason('granite', 0x9c948a); p.lathe([[fo.r + 0.2, -0.5], [fo.r + 0.2, 0.6], [fo.r - 0.2, 0.6], [fo.r - 0.2, 0.44]], 8); p.mat('paint', 0x44706f); p.lathe([[fo.r - 0.2, 0.44], [0, 0.44]], 8); p.mat('iron', 0x4a5650); p.lathe([[0.4, 0.4], [0.4, 1.5], [1.4, 1.75], [0.2, 1.8], [0.65, 2.7], [0, 2.9]], 8); low.add(noCast(p.build(ctx, { frame: ff, name: 'fountain-low' }))); }
    await pause();
    // flower row
    const SF = STALLS.map((s) => frameAt(ctx, s)), M = SF.map((f) => f.matrix), sb = new Mason('iron'); O.stall(sb); object.add(noCast(sb.buildInstanced(ctx, M, { name: 'flower-stalls' })));
    const ab = new Mason('paint'), PAL = [[0x3f7a55, 0xf4efe0], [0xb8433a, 0xf4efe0], [0x3c6f9a, 0xf4efe0], [0xe0a83a, 0xf7f0dc]]; M.forEach((m, i) => ab.at(m, () => O.awning(ab, PAL[(i * 7 + Math.floor(i / 5)) % 4][0], PAL[(i * 7 + Math.floor(i / 5)) % 4][1]))); object.add(noCast(ab.build(ctx, { name: 'flower-awnings' })));
    const lowA = new Mason('paint'); SF.forEach((f, i) => lowA.at(f.matrix, () => { lowA.color(PAL[(i * 7 + Math.floor(i / 5)) % 4][0], 1.2); lowA.quad([-1.4, 2.02, 1.2], [1.4, 2.02, 1.2], [1.4, 2.6, -0.6], [-1.4, 2.6, -0.6]); lowA.color(O.BLOOM[i % 10]); lowA.box(-1.2, 0.3, -0.5, 0.5, 0.85, 0.5); })); low.add(noCast(lowA.build(ctx, { name: 'stalls-low' })));
    object.add(castBy(ctx, new THREE.Group(), (() => { const p = new Mason('plaster'); p.quad([-1.4, 2.0, 1.2], [1.4, 2.0, 1.2], [1.4, 2.58, -0.6], [-1.4, 2.58, -0.6]); p.quad([-1.4, 1.98, -0.6 + 1.8], [-1.4, 2.56, -0.6], [1.4, 2.56, -0.6], [1.4, 1.98, 1.2]); p.box(-1.25, 0, -0.45, 0.5, 0.7, 0.5); return p.buildInstanced(ctx, M, { name: 'p' }); })()));
    const pots: THREE.Matrix4[] = [], dye: THREE.Color[] = [], lm = new THREE.Matrix4(), c = new THREE.Color(); SF.forEach((f) => { const put = (x: number, y: number, z: number, s: number, col: number) => { pots.push(f.matrix.clone().multiply(lm.makeRotationY(rng() * 6.28).setPosition(x, y, z)).multiply(new THREE.Matrix4().makeScale(s, s * (0.92 + rng() * 0.22), s))); dye.push(c.set(col).clone()); }; for (let r = 0; r < 3; r++) { const col0 = Math.floor(rng() * 10); for (let i = 0; i < 6; i++) put(-1.12 + i * 0.3, 0.24 + (2 - r) * 0.26, -0.32 + r * 0.36, 1, O.BLOOM[(col0 + Math.floor(i / 2)) % 10]); } for (let i = 0; i < 5; i++) put(-1.1 + i * 0.36, 0, 0.82 + (i % 2) * 0.1, 1.15, O.BLOOM[Math.floor(rng() * 10)]); });
    const bb = new Mason('steel'); O.bucket(bb); object.add(noCast(bb.buildInstanced(ctx, pots, { name: 'buckets' }))); const hb = new Mason('paint'); O.blooms(hb); const heads = hb.buildInstanced(ctx, pots, { name: 'blooms' }); for (const im of heads.children as THREE.InstancedMesh[]) dye.forEach((d, i) => im.setColorAt(i, d)); object.add(noCast(heads));
    SF.forEach((f, i) => { statics.push(f.rect(-1.3, -0.5, 0.58, 0.95, -0.2, 0.95), f.circle(-1.3, 0.5, 0.06, 0, 2.2), f.circle(1.3, 0.5, 0.06, 0, 2.2), f.circle(1.3, -0.55, 0.06, 0, 2.5)); if (i % 5 === 2) text(ctx, object, f, 'КВІТИ', 'shop_painted', 0, 2.72, -0.5, 0.42); text(ctx, object, f, ['Троянди 60 грн', 'Півонії 90 грн', 'Ромашки 40 грн', 'Чорнобривці 25 грн', 'Лаванда 50 грн'][i % 5], 'chalk_price', -0.6 + (i % 3) * 0.4, 0.62, 0.62, 0.17, { rx: -0.2 }); });
    // chess corner and benches
    const CF = CHESS.map((s) => frameAt(ctx, s)), tb = new Mason('concrete'); O.chess(tb); object.add(noCast(tb.buildInstanced(ctx, CF.map((f) => f.matrix), { name: 'chess-tables' }))); const men = new Mason('wood'); CF.forEach((f, i) => men.at(f.matrix, () => (i === 3 ? O.dominoes(men) : O.chessmen(men, rng)))); object.add(noCast(men.build(ctx, { name: 'chessmen' }))); for (const f of CF) { statics.push(f.rect(-0.43, -0.43, 0.43, 0.43, -0.2, 0.77)); for (const s of [-1, 1]) statics.push(f.circle(0, s * 0.78, 0.22, -0.2, 0.46)); }
    const eb = new Mason('wood'); bench(eb, 1.9, 0x8a5a35); object.add(noCast(eb.buildInstanced(ctx, BENCHES.map((s) => frameAt(ctx, s).matrix), { name: 'square-benches' }))); for (const s of BENCHES) statics.push(benchStatic(ctx, s));
    object.add(castBy(ctx, new THREE.Group(), (() => { const p = new Mason('plaster'); for (const s of BENCHES) p.at(frameAt(ctx, s).matrix, () => { p.box(-0.93, 0.36, -0.22, 0.93, 0.42, 0.24, ''); p.box(-0.93, 0.5, -0.36, 0.93, 0.86, -0.28, ''); }); for (const f of CF) p.at(f.matrix, () => { p.box(-0.42, 0.68, -0.42, 0.42, 0.75, 0.42, ''); p.box(-0.12, 0, -0.12, 0.12, 0.68, 0.12); }); return p.build(ctx, { name: 'p' }); })()));
    const lamps: Lamp[] = []; SF.forEach((f, i) => { if (i % 2) return; const p = f.toWorld(0, 0.5); lamps.push({ x: p.x, y: f.y + 2.0, z: p.z, color: 0xffdca8, range: 7, intensity: 0.8, kind: 'bulb', size: 0.3 }); }); for (const [x, z] of [[-3, 3.6], [3, 3.6], [0, -4]]) { const p = vf.toWorld(x, z); lamps.push({ x: p.x, y: vf.y + 0.4, z: p.z, color: 0xffe0b4, range: 11, intensity: 1, kind: 'sign', size: 0.25 }); } for (let i = 0; i < 3; i++) lamps.push({ x: fo.x + Math.sin(i * 2.1) * 2.4, y: ff.y + 0.7, z: fo.z + Math.cos(i * 2.1) * 2.4, color: 0xffe2b8, range: 10, intensity: 0.7, kind: 'sign', size: 0.3 });
    const off = lampGroup(ctx, 'soborna', lamps); let gone = false, veg: any = null;
    void ctx.when<any>('vegetation').then((w) => { if (gone) return; veg = w; w.addPlanting('soborna-chess', [[-766.5, 498], [-760, 503.6], [-754.6, 497.3], [-749, 504.6], [-742.5, 498.6]].map(([x, z]) => ({ x, z, species: 'plane', scale: 0.8, pit: true }))); }).catch(() => {});
    condense(object); condense(low);
    return { object, low, collision: { statics, surfaces }, dispose() { gone = true; veg?.removePlanting('soborna-chess'); off(); water.dispose(); basin.dispose(); disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
