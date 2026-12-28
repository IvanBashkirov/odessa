// Міський сад: bandstand, dancing fountain, lions, the Twelfth Chair, Utyosov, Utochkin, the painters' row.
import * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import type { Lamp } from '@/systems/atmosphere/api';
import { Mason, Frame, sculpt, disposeTree, landmarkMaterial, type LandmarkModule, type V3 } from '@/systems/landmarks/kit';
import { Jets, basinWater, type Jet } from '../opera/water';
import { G, EASELS, off, type Spot } from '../centre_lib/layout';
import { paving, groundPatch, kerbs, castBy, noCast, proxyOf, text, condense, lampGroup, frameAt, terr, dial, hands, LIFT, type Ground } from '../centre_lib/parts';
import * as fig from '../centre_lib/figures';
import { paintingAtlas, uvOf } from '../centre_lib/paintings';
import * as O from './objects';
import groundJson from './ground.json';

const BRONZE = 0x5b4a33, WORN = 0x8a6c3c, IRON = 0x22302b;
/** each ring dances to its own rhythm; the big swell comes every 24 s */
function dance(t: number, j: Jets) {
  const s = (t % 24) / 24, swell = Math.pow(Math.max(0, Math.sin(s * Math.PI)), 1.5);
  j.power[0] = 0.25 + 0.75 * swell; j.power[1] = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.05), 1.3); j.power[2] = s > 0.42 && s < 0.6 ? 0.05 : 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.05 + Math.PI), 1.3); j.power[3] = 0.5 + 0.2 * Math.sin(t * 0.5);
  j.tint[0].setHSL((t * 0.012) % 1, 0.35, 0.72); j.tint[1].setHSL((t * 0.012 + 0.5) % 1, 0.6, 0.55); j.tint[2].setHSL((t * 0.012 + 0.62) % 1, 0.6, 0.55); j.tint[3].setHSL((t * 0.012 + 0.08) % 1, 0.55, 0.6); j.sync();
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const g = groundJson as Ground, H = terr(ctx), object = new THREE.Group(), low = new THREE.Group(), statics: StaticShape[] = [], surfaces: SurfacePatch[] = [groundPatch(ctx, g)], undo: (() => void)[] = [], pause = () => new Promise<void>((r) => setTimeout(r, 0));
    const add = (vis: THREE.Object3D, proxy?: THREE.Object3D) => { if (proxy) object.add(castBy(ctx, vis, proxy)); object.add(vis); return vis; };
    // ground
    const warm = new THREE.Color(0xc3b59f), cool = new THREE.Color(0xaea69b), band = new THREE.Color(0x9b8878), f = G.fountain;
    const tint = (x: number, z: number, c: THREE.Color) => { const d = Math.hypot(x - f.x, z - f.z); c.copy(warm).lerp(cool, 0.5 + 0.5 * Math.sin(x * 0.11 + z * 0.07)); if (d < f.plaza + 1.5) c.lerp(band, 0.25 + 0.25 * Math.cos(d * 1.4)); };
    object.add(paving(ctx, g, tint, 'gorsad')); low.add(paving(ctx, g, tint, 'gorsad-low'));
    const w = new Mason('granite'); kerbs(w, g, H); object.add(noCast(w.build(ctx, { name: 'gorsad-kerbs' })));

    // rotunda
    const rf = frameAt(ctx, G.rotunda), rb = new Mason('stone'); O.rotunda(rb); const rot = new THREE.Group(); rot.add(rb.build(ctx, { frame: rf, name: 'rotunda' }));
    const cb = new Mason('stone'); O.rotundaColumn(cb); const cols = O.rotundaColumns(); rot.add(cb.buildInstanced(ctx, cols.map((c) => new THREE.Matrix4().makeTranslation(c.x, O.ROT.F, c.z)), { frame: rf, name: 'rotunda-columns' }));
    const solid = (): Mason => { const p = new Mason('plaster'); p.lathe([[5.15, -0.3], [5.15, 0.85], [0, 0.85]], 20); p.lathe([[4.7, 5.65], [4.7, 6.5], [4.3, 7], [3.1, 8.6], [0, 9.5]], 20); p.lathe([[0, 5.7], [4.7, 5.65]], 20); for (const c of cols) p.lathe([[0.25, 0.9], [0.22, 5.7]], 6, { cx: c.x, cz: c.z }); return p; };
    add(rot, solid().build(ctx, { frame: rf })); const lb = new Mason('stone'); O.rotunda(lb, true); low.add(lb.build(ctx, { frame: rf, name: 'rotunda-low' }));
    for (const c of cols) statics.push(rf.circle(c.x, c.z, 0.3, 0.9, 5.6));
    surfaces.push(rf.surface(O.circle(5.24, 28), O.ROT.F), rf.surface([-1.5, 4.6, 1.5, 4.6, 1.5, 7.1, -1.5, 7.1], (_x, z) => O.ROT.F * Math.min(1, Math.max(0, 1 - (z - 5.05) / 2.04)), 1.2)); for (const s of [-1, 1]) statics.push(rf.rect(s * 1.7 - 0.2, 4.95, s * 1.7 + 0.2, 6.95, -0.4, 0.64));
    // drum wall for the feet, open at the steps
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, b2 = ((i + 1) / 28) * Math.PI * 2, m = (a + b2) / 2; if (Math.abs(Math.atan2(Math.sin(m), Math.cos(m))) < 0.33) continue; statics.push(rf.segment(Math.sin(a) * 5.12, Math.cos(a) * 5.12, Math.sin(b2) * 5.12, Math.cos(b2) * 5.12, 0.2, -0.5, 0.9)); if (Math.abs(Math.atan2(Math.sin(m), Math.cos(m))) > 0.42) statics.push(rf.segment(Math.sin(a) * 4.4, Math.cos(a) * 4.4, Math.sin(b2) * 4.4, Math.cos(b2) * 4.4, 0.08, 0.9, 1.85)); }
    await pause();

    // fountain
    const ff = frameAt(ctx, { x: f.x, z: f.z, heading: 186 }), fb = new Mason('granite'), R = f.r; fb.color(0x8d8379); fb.lathe([[R + 0.42, -0.6], [R + 0.42, 0.24], [R + 0.38, 0.32], [R - 0.02, 0.34], [R - 0.06, 0.28], [R - 0.06, 0.02]], 72); fb.color(0x6f6a64); fb.lathe([[R + 0.95, 0.02], [R + 0.95, 0.03], [R + 0.4, 0.035]], 72);
    fb.mat('bronze', 0x5a5348); for (const [r, n] of [[1.5, 12], [3.4, 24]]) { fb.at({ y: 0.12 }, () => { fb.tube(Array.from({ length: 41 }, (_, i) => [Math.sin((i / 40) * 6.2832) * r, 0.02, Math.cos((i / 40) * 6.2832) * r] as V3), 0.035, 6, false); }); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; fb.lathe([[0.04, 0.12], [0.03, 0.26], [0.018, 0.27], [0, 0.27]], 7, { cx: Math.sin(a) * r, cz: Math.cos(a) * r }); } } fb.lathe([[0.16, 0.05], [0.1, 0.26], [0, 0.28]], 14);
    add(fb.build(ctx, { frame: ff, name: 'fountain' })); const basin = basinWater(ctx, O.circle(R - 0.05, 48), 0.2, 0x3a7076), wg = new THREE.Group(); wg.applyMatrix4(ff.matrix); wg.add(basin.mesh); const jets: Jet[] = [];
    for (let i = 0; i < 5; i++) { const a = i * 1.2566; jets.push({ x: Math.sin(a) * 0.09, y: 0.26, z: Math.cos(a) * 0.09, vx: Math.sin(a) * 0.22, vz: Math.cos(a) * 0.22, vy: 8.6, ch: 0, n: 130, s: 0.1, size: 0.1 }); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; jets.push({ x: Math.sin(a) * 1.5, y: 0.26, z: Math.cos(a) * 1.5, vx: 0, vz: 0, vy: 5.9, ch: 1, n: 60, s: 0.06, size: 0.075 }); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; jets.push({ x: Math.sin(a) * 3.4, y: 0.26, z: Math.cos(a) * 3.4, vx: -Math.sin(a) * 1.75, vz: -Math.cos(a) * 1.75, vy: 5.2, ch: 2, n: 46, s: 0.05, size: 0.065 }); }
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832; jets.push({ x: Math.sin(a) * 5.1, y: 0.24, z: Math.cos(a) * 5.1, vx: -Math.sin(a) * 1.1, vz: -Math.cos(a) * 1.1, vy: 2.7, ch: 3, n: 14, s: 0.04, size: 0.05 }); }
    const water = new Jets(ctx, jets, 'gorsad-fountain'); wg.add(water.mesh); object.add(wg); statics.push(ff.circle(0, 0, R + 0.35, -0.5, 0.32)); const lw = new Mason('granite', 0x8d8379); lw.lathe([[R + 0.42, -0.6], [R + 0.4, 0.32], [R - 0.05, 0.32], [R - 0.05, 0.2]], 24); lw.mat('paint', 0x47797d); lw.cap([O.circle(R - 0.05, 24)], 0.2); low.add(noCast(lw.build(ctx, { frame: ff, name: 'fountain-low' })));
    await pause();

    // bronzes
    const plinth = (b: Mason, x: number, z: number, h: number, c = 0x7d6f66) => { b.mat('polished', c); b.block(0, -0.4, 0, x + 0.16, 0.5, z + 0.16, 0.03); b.block(0, 0.1, 0, x, h - 0.1, z, 0.03); };
    const beast = (s: Spot, mane: boolean) => { const fr = frameAt(ctx, s), b = new Mason('bronze'); plinth(b, 1.05, 2.7, 0.62); b.mat('bronze', mane ? 0x5e5138 : 0x64543a); const a = fig.bigCat(mane); b.at({ y: 0.6, s: 1.06 }, () => { sculpt(b, a.f, a.bounds, 0.034); }); if (!mane) { b.color(WORN); const c = fig.cub(); for (const [x, z, ry, k] of [[0.36, 0.2, 0.7, 0.88], [-0.32, 0.75, -0.35, 0.8]]) b.at({ x, y: 0.61, z, ry, s: k }, () => { sculpt(b, c.f, c.bounds, 0.027); }); }
      add(b.build(ctx, { frame: fr, name: mane ? 'lion' : 'lioness' }), proxyOf(ctx, fr, (p) => { p.box(-0.5, 0, -1.3, 0.5, 0.58, 1.3); p.box(-0.15, 1.2, -0.75, 0.15, 1.65, 0.6, ''); p.box(-0.16, 1.4, 0.5, 0.16, 2.05, 0.95, ''); for (const x of [-0.14, 0.14]) for (const z of [-0.6, 0.35]) p.box(x - 0.06, 0.6, z - 0.08, x + 0.06, 1.25, z + 0.08); })); statics.push(fr.rect(-0.6, -1.43, 0.6, 1.43, -0.3, 2.0)); };
    beast(G.lion, true); await pause(); beast(G.lioness, false); await pause();
    { const fr = frameAt(ctx, G.chair), b = new Mason('bronze'); b.mat('polished', 0x6d5148); b.block(0, -0.4, 0, 1.5, 0.52, 1.5, 0.03); b.at({ y: 0.12, z: 0.02, s: 1.08 }, () => O.chair(b)); const grp = b.build(ctx, { frame: fr, name: 'twelfth-chair' }); text(ctx, grp.parent ?? object, fr, 'Дванадцятий стілець\nІльф і Петров', 'plaque', 0, 0.125, 0.58, 0.24, { rx: -Math.PI / 2 }); add(grp, proxyOf(ctx, fr, (p) => { p.box(-0.29, 0.6, -0.26, 0.29, 0.7, 0.28, ''); p.box(-0.26, 0.65, -0.4, 0.26, 1.45, -0.34, ''); for (const x of [-0.27, 0.27]) for (const z of [-0.27, 0.27]) p.box(x - 0.02, 0.1, z - 0.02, x + 0.02, 0.65, z + 0.02); }));
      surfaces.push(fr.surface([-0.75, -0.75, 0.75, -0.75, 0.75, 0.75, -0.75, 0.75], 0.12)); statics.push(fr.rect(-0.3, -0.42, 0.3, 0.3, 0, 0.66));
      const p = fr.toWorld(0, 0.08), at = new THREE.Vector3(p.x, fr.y + 0.12 + 0.575, p.z); void ctx.when<any>('interact').then((it) => undo.push(it.add({ id: 'gorsad:chair', position: at, radius: 1.9, label: 'Присісти на дванадцятий стілець', onUse: () => { ctx.use<any>('player')?.sit(at.clone(), G.chair.heading); ctx.ui?.toast?.('Брильянтів немає, а сидіти приємно.'); } }))).catch(() => {}); }
    { const fr = frameAt(ctx, G.utyosov), b = new Mason('bronze'); b.mat('polished', 0x5f5a57); b.block(0, -0.4, 0.05, 2.3, 0.46, 1.5, 0.02); b.at({ y: 0.06 }, () => { O.bronzeBench(b, 0x54462f); b.at({ x: 0.42 }, () => { b.mat('bronze', BRONZE); const a = fig.utyosov(); sculpt(b, a.f, a.bounds, 0.0205); }); }); const grp = b.build(ctx, { frame: fr, name: 'utyosov' }); text(ctx, object, fr, 'Леонід Утьосов\n1895–1982', 'plaque', -0.62, 0.067, 0.55, 0.22, { rx: -Math.PI / 2 });
      add(grp, proxyOf(ctx, fr, (p) => { p.box(-0.92, 0.48, -0.25, 0.92, 0.54, 0.27, ''); p.box(-0.92, 0.6, -0.36, 0.92, 0.95, -0.28, ''); p.box(0.22, 0.5, -0.25, 0.62, 1.15, 0.05, ''); p.box(0.33, 1.15, -0.18, 0.52, 1.5, 0.05, ''); p.box(0.3, 0.05, 0.05, 0.62, 0.7, 0.5, ''); })); statics.push(fr.rect(0.08, -0.38, 0.98, 0.5, 0, 1.45), { ...fr.rect(-0.98, -0.35, 0.05, 0.3, 0, 0.52, 'bench'), ref: { heading: G.utyosov.heading, seatY: fr.y + 0.52 } } as StaticShape);
      const p = fr.toWorld(-0.42, 0.02), at = new THREE.Vector3(p.x, fr.y + 0.525, p.z); void ctx.when<any>('interact').then((it) => undo.push(it.add({ id: 'gorsad:utyosov', position: at, radius: 1.8, priority: 1, label: 'Присісти біля Утьосова', onUse: () => { ctx.use<any>('player')?.sit(at.clone(), G.utyosov.heading); ctx.ui?.toast?.('«Шо, набігались? Сидіть, ша.»'); } }))).catch(() => {}); }
    await pause();
    { const fr = frameAt(ctx, G.utochkin), b = new Mason('bronze'); b.mat('granite', 0x9a948b); for (let i = 0; i < 3; i++) b.block(0, -0.4, 0, 1.7 - i * 0.36, 0.56 + i * 0.17, 1.6 - i * 0.36, 0.02); const y = 0.5; b.mat('bronze', BRONZE); const a = fig.utochkin(); b.at({ y, s: 1.05 }, () => { sculpt(b, a.f, a.bounds, 0.022); }); b.at({ x: -0.45, y: y + 1.97, z: 0.12, rx: -0.3, ry: 0.15, s: 1.3 }, () => O.plane(b)); add(b.build(ctx, { frame: fr, name: 'utochkin' }), proxyOf(ctx, fr, (p) => { p.box(-0.65, 0, -0.6, 0.65, 0.45, 0.6); p.box(-0.2, 0.5, -0.12, 0.2, 2.2, 0.15); p.box(-0.5, 1.95, -0.05, -0.38, 2.45, 0.08, ''); })); text(ctx, object, fr, 'Сергій Уточкін', 'plaque', 0, 0.02, 0.812, 0.14); statics.push(fr.rect(-0.7, -0.7, 0.7, 0.7, -0.3, 2.3)); }

    // pear tree in its little iron fence, street clock, kvass, piano
    { const fr = frameAt(ctx, { ...G.pear, heading: 186 }), b = new Mason('iron', IRON); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.39, c = ((i + 1) / 8) * 6.2832 + 0.39, P = (t: number, h: number): V3 => [Math.cos(a) * 1.05 * (1 - t) + Math.cos(c) * 1.05 * t, h, Math.sin(a) * 1.05 * (1 - t) + Math.sin(c) * 1.05 * t]; b.bar(P(0, 0), P(0, 0.72), 0.04); b.bar(P(0, 0.6), P(1, 0.6), 0.03); b.bar(P(0, 0.12), P(1, 0.12), 0.025); for (let k = 1; k < 5; k++) b.bar(P(k / 5, 0.12), P(k / 5, 0.7), 0.014); } b.mat('paint', 0x4a3a2c); b.cap([O.circle(1.0, 16)], 0.03); object.add(noCast(b.build(ctx, { frame: fr, name: 'pear-fence' }))); statics.push(fr.circle(0, 0, 1.05, 0, 0.8)); void ctx.when<any>('vegetation').then((v) => { const sp = ['pear', 'apple', 'cherry_plum', 'linden'].find((s) => v.species?.includes(s)) ?? v.species?.[0]; if (sp) { v.addPlanting('gorsad', [{ x: G.pear.x, z: G.pear.z, species: sp, scale: 0.75 }]); undo.push(() => v.removePlanting('gorsad')); } }).catch(() => {}); }
    const cf = frameAt(ctx, G.clock), kb = new Mason('iron'); O.clockPost(kb); const dials: { m: THREE.Matrix4; r: number }[] = []; for (const s of [0, Math.PI]) kb.at({ y: 3.1, ry: s }, () => { kb.at({ z: 0.1 }, () => dial(kb, 0.43)); }); for (const s of [0, Math.PI]) dials.push({ m: cf.matrix.clone().multiply(new THREE.Matrix4().makeRotationY(s).setPosition(0, 3.1, 0)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.1)), r: 0.43 });
    add(kb.build(ctx, { frame: cf, name: 'odesa-time' }), proxyOf(ctx, cf, (p) => { p.box(-0.07, 0, -0.07, 0.07, 2.6, 0.07); p.box(-0.48, 2.65, -0.1, 0.48, 3.55, 0.1, ''); })); const clock = hands(ctx, dials); object.add(clock.object); text(ctx, object, cf, 'Одеський час', 'plaque', 0, 0.06, 0.51, 0.16); statics.push(cf.circle(0, 0, 0.45, -0.2, 3.9));
    { const fr = frameAt(ctx, G.kvass), b = new Mason('paint'); O.kvass(b); add(b.build(ctx, { frame: fr, name: 'kvass' }), proxyOf(ctx, fr, (p) => { p.box(-1.25, 0.6, -0.5, 1.25, 1.72, 0.5, ''); p.box(-0.45, 0, -0.55, 0.15, 0.6, 0.55); })); text(ctx, object, fr, 'КВАС', 'shop_soviet', 0, 1.2, 0.625, 0.44); text(ctx, object, fr, 'Квас 25 грн', 'chalk_price', -0.75, 0.78, 0.62, 0.2); statics.push(fr.rect(-1.3, -0.6, 1.3, 0.65, -0.2, 1.8)); }
    { const fr = frameAt(ctx, G.piano), b = new Mason('wood'); O.piano(b); add(b.build(ctx, { frame: fr, name: 'street-piano' }), proxyOf(ctx, fr, (p) => { p.box(-0.7, 0.05, -0.05, 0.7, 1.24, 0.24); p.box(-0.7, 0.6, -0.33, 0.7, 0.68, 0, ''); })); text(ctx, object, fr, 'Грай, як умієш!', 'cardboard_sign', 0.2, 0.98, 0.285, 0.26); statics.push(fr.rect(-0.76, -0.36, 0.76, 0.3, 0, 1.25)); }
    // painters' row
    { const b = new Mason('wood'); O.easel(b); const M = EASELS.map((e) => new Frame(e.x, H(e.x, e.z) + 0.03, e.z, e.heading).matrix); add(b.buildInstanced(ctx, M, { name: 'easels' })); const atlas = paintingAtlas(), pos: number[] = [], uv: number[] = [], nor: number[] = [], ix: number[] = [], v = new THREE.Vector3(), tilt = new THREE.Matrix4().makeRotationX(-0.15).setPosition(0, 0.73, 0.12);
      M.forEach((m, k) => { const q = m.clone().multiply(tilt), u = uvOf(k), o = pos.length / 3; for (const [x, y, s, t] of [[-0.4, 0.06, u.u0, u.v0], [0.4, 0.06, u.u1, u.v0], [0.4, 0.64, u.u1, u.v1], [-0.4, 0.64, u.u0, u.v1]]) { v.set(x, y, 0.004).applyMatrix4(q); pos.push(v.x, v.y, v.z); uv.push(s, t); v.set(0, 0, 1).transformDirection(q); nor.push(v.x, v.y, v.z); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); });
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(ix); const pm = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.7 }); ctx.gfx.prepMaterial(pm); const mesh = new THREE.Mesh(pg, pm); mesh.name = 'paintings'; mesh.receiveShadow = true; object.add(mesh); undo.push(() => { pm.dispose(); atlas.dispose(); });
      for (const e of EASELS) statics.push({ kind: 'circle', x: e.x, z: e.z, r: 0.42, y0: H(e.x, e.z), y1: H(e.x, e.z) + 1.7, tag: 'easel' } as StaticShape); object.add(castBy(ctx, new THREE.Group(), (() => { const p = new Mason('plaster'); p.box(-0.45, 0.75, -0.02, 0.45, 1.42, 0.05, ''); return p.buildInstanced(ctx, M, { name: 'p' }); })())); }

    const y = (o: { x: number; z: number }) => H(o.x, o.z) + LIFT, warmC = 0xffd6a0; const lamps: Lamp[] = [{ x: rf.x, y: rf.y + 4.6, z: rf.z, color: warmC, range: 15, intensity: 1.3, kind: 'bulb', size: 0.7 }];
    for (const c of [cols[0], cols[7], cols[2], cols[5]]) { const p = rf.toWorld(c.x * 1.32, c.z * 1.32); lamps.push({ x: p.x, y: rf.y + 0.35, z: p.z, color: 0xffcf96, range: 8, intensity: 0.7, kind: 'sign', size: 0.3 }); }
    for (let i = 0; i < 4; i++) { const a = i * 1.5708; lamps.push({ x: f.x + Math.sin(a) * 2.5, y: ff.y + 0.6, z: f.z + Math.cos(a) * 2.5, color: 0xbfe0ff, range: 13, intensity: 0.7, kind: 'sign', size: 0.4 }); }
    for (const s of [G.lion, G.lioness, G.chair, G.utyosov, G.utochkin]) { const p = off(s, 0.7, 1.7); lamps.push({ x: p.x, y: y(p) + 0.3, z: p.z, color: 0xffdcae, range: 6.5, intensity: 0.7, kind: 'sign', size: 0.18 }); }
    undo.push(lampGroup(ctx, 'gorsad', lamps));
    let t = 0;
    condense(object); condense(low);
    return { object, low, collision: { statics, surfaces }, update(dt) { t += dt; dance(t, water); basin.glow.copy(water.tint[3]).multiplyScalar(0.3); clock.set(ctx.time.hours); }, dispose() { undo.forEach((u) => { try { u(); } catch { /* the owner may be gone */ } }); water.dispose(); basin.dispose(); disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
void landmarkMaterial;
