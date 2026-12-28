// Привоз. Buildings to their OSM footprints, ~1090 stalls in rows, three-level LOD for everything that is sold.
import * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import type { LandmarkInstance, LandmarkModule } from '@/systems/landmarks/api';
import type { LightsApi, Lamp } from '@/systems/atmosphere/api';
import { rngFor } from '@/shared/rng';
import { Builder, rectRing } from './builder';
import { type Stall, F, FP, FISH_U1, GATES, SX, VALLEYS_E, VALLEYS_W, layoutSteps, toJson } from './layout';
import { buildIdle, buildStall, farStall, IDLE, PROPS, VARIANTS, type TagSpec } from './goods';
import { bigRoofs, fruitPassage, gates, ground, halls, novyi, openCovers, RINGS, YARD, type LampPt } from './market';
import { kiosks, KIOSKS, LITTER, SPILL } from './spill';
import { disposeGroup, signsA, slicer, toGroupA, type Sign } from './mats';

export interface PrivozApi { data: ReturnType<typeof toJson>; ready: true }
const LIFT = 0.055;

/** goods vertices are packed: position in 1/32767 of ±SPAN m, normal in bytes, colour in 16 bits with the gloss as its fourth value (20 bytes instead of 40) */
const SPAN = 3;
function goodsMaterial(ctx: GameContext) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.86, 0.2, vColor.a);'); };
  m.customProgramCacheKey = () => 'pz-goods4';
  return ctx.gfx.prepMaterial(m);
}
function packGoods(b: Builder): THREE.BufferGeometry {
  const s = b.buf('m'), n = s.p.length / 3, P = new Int16Array(n * 4), N = new Int8Array(n * 4), C = new Uint16Array(n * 4); const u = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 65535);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, s.p[i * 3 + k] / SPAN)) * 32767); N[i * 4 + k] = Math.round(s.n[i * 3 + k] * 127); C[i * 4 + k] = u(s.c[i * 3 + k]); } C[i * 4 + 3] = u(s.g[i]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setIndex(new THREE.Uint32BufferAttribute(s.i, 1)); return g;
}
/** one buffer of goods: small enough to reach the graphics card within one frame */
interface Lot { geo: THREE.BufferGeometry[]; nv: number; ni: number; n: number; batch: THREE.BatchedMesh; id: number[] }
const LOT = 100000;

const mod: LandmarkModule = {
  async build(ctx: GameContext): Promise<LandmarkInstance> {
    // Everything below runs in slices of ~4 ms: generators pause between parts, loops ask `z.step()`.
    const z = slicer(4); const g = (u: number, v: number) => { const p = F.toWorld(u, v); return ctx.terrain.heightAt(p[0], p[1]); };
    const L = await z.run(layoutSteps()); const object = new THREE.Group(), low = new THREE.Group(); const statics: StaticShape[] = [], surfaces: SurfacePatch[] = [];
    for (const o of [object, low]) { o.position.set(F.ox, 0, F.oz); o.rotation.y = F.ry; }
    const signList: Sign[] = [], cardsA: Sign[] = [], cardsB: Sign[] = []; const lamps: LampPt[] = [];
    // ── architecture, near and far
    const make = async (detail: number, list: Sign[], lp: LampPt[]) => {
      const a = new Builder(); a.detail = detail; const at = (y: number, s: Sign) => { list.push({ ...s, y: s.y + y }); };
      const e = new THREE.Euler(); const sink = { push(s: Sign) { const v = new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(a.m); e.setFromRotationMatrix(a.m, 'YXZ'); list.push({ ...s, x: v.x, y: v.y, z: v.z, ry: s.ry + e.y }); } } as unknown as Sign[];
      for (const it of [fruitPassage(a, g, (_y, fn) => fn(sink)), halls(a, g, at), novyi(a, g, at), bigRoofs(a, g, L, lp, at), openCovers(a, g, L, lp), gates(a, g, list), kiosks(a, g, sink), ...(detail ? [ground(a, g)] : [])]) await z.run(it as Generator<unknown, void>); return a;
    };
    const near = await make(1, signList, lamps); const arch = await toGroupA(ctx, near, 'privoz', z); for (const o of arch.children) o.userData = /corr/.test(o.name) ? {} : /paint|metal|wood/.test(o.name) ? { shadowLevels: 1 } : { shadow: 'none' }; object.add(arch); // posts and trusses: only the nearest cascade
    const far = await make(0, [], []); low.add(await toGroupA(ctx, far, 'privoz-low', z, { cast: false })); { const s = await toGroupA(ctx, far, 'privoz-shade', z); s.userData = { shadow: 'proxy', shadowLevels: 7 }; for (const o of [...s.children] as THREE.Mesh[]) if (/corr/.test(o.name)) { s.remove(o); o.geometry.dispose(); } /* the far roof has no skylights: the real sheets cast */ object.add(s); } // walls, roofs and stall awnings cast into the others

    // ── the goods: one BatchedMesh; four geometry levels per stall variant, three for a stall that packs up or is shut
    const lots: Lot[] = []; const lot = () => { const l = { geo: [], nv: 0, ni: 0, n: 0, id: [] } as unknown as Lot; lots.push(l); return l; }; let cur = lot();
    /** geometry handle: lot * 1000 + number inside it */ const take = (b: Builder) => { const geo = packGoods(b); cur.nv += geo.attributes.position.count; cur.ni += geo.index!.count; return (lots.length - 1) * 1000 + cur.geo.push(geo) - 1; };
    const geos: number[][] = [], tags: TagSpec[][] = [];
    for (const v of VARIANTS) { if (cur.nv > LOT) cur = lot(); const row: number[] = []; for (let q = 0; q < 3; q++) { await z.step(); const { b, tags: t } = buildStall(v, q); if (q === 0) tags.push(t); await z.step(); row.push(take(b)); if (q === 2) row.push(take(farStall(v, b))); } geos.push(row); }
    cur = lot(); const idle: number[][] = []; for (let k = 0; k < IDLE; k++) { await z.step(); const row = [0, 1, 2].map((q) => take(buildIdle(k, q))); idle.push([...row, row[2]]); }
    const pn = Object.keys(PROPS), pg: number[] = []; for (const n of pn) { await z.step(); const b = new Builder(); PROPS[n](b, rngFor('pzprop', n)); pg.push(take(b)); }
    const sg2: Record<string, number[]> = {}; for (const [n, fn] of [...Object.entries(SPILL), ...Object.entries(LITTER)]) for (let i = 0; i < 2; i++) { await z.step(); sg2[n + i] = [0, 1].map((q) => { const b = new Builder(); fn(b, q, rngFor('pzspill', n, i)); return take(b); }); }
    for (const [n, one] of [['crates1', 'stack0'], ['sacks1', 'potatoes0'], ['foam1', 'foam0'], ['cart1', 'cartons0']]) { pn.push(n); pg.push(sg2[one][0]); }

    const LI = lots.length - 1; for (const s of L.stalls) lots[Math.floor(geos[s.variant][0] / 1000)].n++; lots[LI].n += L.stalls.length + L.dress.length + L.spills.length + L.litter.length;
    const loose = [...L.spills, ...L.litter], mat = goodsMaterial(ctx), ball = new THREE.Sphere(new THREE.Vector3(0, 52, 25), 260), cube = new THREE.Box3(new THREE.Vector3(-222, 44, -37), new THREE.Vector3(232, 62, 90));
    for (const l of lots) { await z.step(); const b = (l.batch = new THREE.BatchedMesh(Math.max(1, l.n), l.nv, l.ni, mat)); b.name = 'privoz:goods'; b.sortObjects = false; b.receiveShadow = true; b.castShadow = false; b.userData.moving = true; b.boundingSphere = ball; b.boundingBox = cube; for (const x of l.geo) { await z.step(); l.id.push(b.addGeometry(x)); x.dispose(); } l.geo.length = 0; object.add(b); }
    const place = (lot: number, geo: number, m: THREE.Matrix4, c: THREE.Color) => { const l = lots[lot], id = l.batch.addInstance(l.id[geo % 1000]); l.batch.setMatrixAt(id, m); l.batch.setColorAt(id, c); return id; };
    const m = new THREE.Matrix4(), c = new THREE.Color(), sc = new THREE.Matrix4(); interface Inst { b: THREE.BatchedMesh; ids: number[]; id: number; alt?: number; x: number; z: number; geo: number[]; q: number; far?: number; stall?: number } const insts: Inst[] = [];
    const proxy = new Builder(); const jr = rngFor('pz-jit'); let k = 0; const variants = L.stalls.map((s) => s.variant), pack = L.stalls.map((s) => Math.floor(rngFor('pz-pack', s.id)() * 4)), until = L.stalls.map((s) => s.until);
    /** neighbouring counters are one obstacle */ let row: Stall[] = []; const wallRow = () => { if (!row.length) return; const p = row[0], q = row[row.length - 1], dx = Math.sin(p.a), dz = Math.cos(p.a), L0 = Math.hypot(q.u - p.u, q.v - p.v), sg = L0 ? Math.sign((q.u - p.u) * dz - (q.v - p.v) * dx) : 1, x0 = -p.w / 2 + 0.03, x1 = L0 + q.w / 2 - 0.03, y = g((p.u + q.u) / 2, (p.v + q.v) / 2) + LIFT; const cr: number[] = []; for (const [a, b] of [[x0, -0.56], [x1, -0.56], [x1, 0.56], [x0, 0.56]]) cr.push(...F.toWorld(p.u + a * sg * dz + b * dx, p.v - a * sg * dx + b * dz)); statics.push({ kind: 'poly', ring: cr, y0: y - 0.8, y1: y + 0.9, tag: 'stall', ref: p.id }); };
    for (const s of L.stalls) {
      if (++k % 12 === 0) await z.step();
      const y = g(s.u, s.v) + LIFT + (s.area === 'fish' ? 0.02 : 0); const ry = s.a + (s.cover === 'hall' ? 0 : (jr() - 0.5) * 0.05);
      m.makeRotationY(ry).setPosition(s.u, y, s.v).multiply(sc.makeScale(SX * SPAN, SPAN, SPAN)); const t = 0.9 + jr() * 0.16; c.setRGB(t * (0.98 + jr() * 0.05), t, t * (0.96 + jr() * 0.05)); const li = Math.floor(geos[s.variant][0] / 1000), id = place(li, geos[s.variant][3], m, c), alt = place(LI, idle[0][2], m, c); lots[LI].batch.setVisibleAt(alt, false);
      const p = F.toWorld(s.u, s.v); insts.push({ b: lots[li].batch, ids: lots[li].id, id, alt, x: p[0], z: p[1], geo: geos[s.variant], q: 3, stall: k - 1 });
      const dx = Math.sin(s.a), dz = Math.cos(s.a);
      proxy.at(s.u, y, s.v, ry, () => proxy.box('paint', 0x000000, 0, 0, 0, s.w - 0.2, 0.54, 0.9, 'b'));
      const cards = s.until > 18 ? cardsA : cardsB; for (const tg of tags[s.variant]) { const cs = Math.cos(ry), sn = Math.sin(ry), tx = tg.x * SX; cards.push({ x: s.u + tx * cs + (tg.z + 0.01) * sn, y: y + tg.y, z: s.v - tx * sn + (tg.z + 0.01) * cs, ry: ry + tg.ry, tilt: tg.tilt, h: tg.h, text: tg.text, style: tg.style ?? (jr() < 0.6 ? 'cardboard_sign' : 'chalk_price') }); }
      const last = row.length ? row[row.length - 1] : null; if (last && last.a === s.a && Math.abs((s.u - last.u) * dx + (s.v - last.v) * dz) < 0.01 && Math.abs(Math.hypot(s.u - last.u, s.v - last.v) - (s.w + last.w) / 2) < 0.2) row.push(s); else { wallRow(); row = [s]; }
    }
    wallRow();
    for (const d of L.dress) { if (++k % 16 === 0) await z.step(); const y = g(d.u, d.v) + LIFT, pi = pg[pn.indexOf(d.p)], cat = d.p.includes('cat'); m.makeRotationY(d.ry).setPosition(d.u, y, d.v).multiply(sc.makeScale(SPAN, SPAN, SPAN)); const id = place(LI, pi, m, c.setRGB(1, 1, 1)); const p = F.toWorld(d.u, d.v); insts.push({ b: lots[LI].batch, ids: lots[LI].id, id, x: p[0], z: p[1], geo: [pi, pi], q: 1, far: cat ? 22 : 60 }); if (d.r) statics.push({ kind: 'circle', x: p[0], z: p[1], r: d.r * 0.85, y0: y - 0.2, y1: y + 0.9, tag: 'prop' }); }
    for (const d of loose) { if (++k % 16 === 0) await z.step(); const y = g(d.u, d.v) + LIFT + 0.01; const ge = sg2[d.p]; m.makeRotationY(d.ry).setPosition(d.u, y, d.v).multiply(sc.makeScale(SPAN, SPAN, SPAN)); const t = 0.88 + jr() * 0.2; const id = place(LI, ge[1], m, c.setRGB(t, t, t)); const p = F.toWorld(d.u, d.v); insts.push({ b: lots[LI].batch, ids: lots[LI].id, id, x: p[0], z: p[1], geo: ge, q: 1, far: 26 }); if (d.r) statics.push({ kind: 'circle', x: p[0], z: p[1], r: d.r - 0.04, y0: y - 0.2, y1: y + 0.6, tag: 'prop' }); }
    for (const k of KIOSKS) { const y = g(k.u, k.v), cs = Math.cos(k.a), sn = Math.sin(k.a), ring: number[] = []; for (const [a, b] of [[-k.hw, -k.hd], [k.hw, -k.hd], [k.hw, k.hd], [-k.hw, k.hd]]) ring.push(...F.toWorld(k.u + a * cs + b * sn, k.v - a * sn + b * cs)); statics.push({ kind: 'poly', ring, y0: y - 0.5, y1: y + 2.6, tag: 'building' }); lamps.push({ u: k.u + sn * 1.5, v: k.v + cs * 1.5, y: y + 2.1, color: 0xffd9a0, range: 9, k: 0.8 }); }
    for (const q of GATES) for (const s of [-1, 1]) { const d = s * (q.half + 0.27), u = q.u + Math.cos(q.a) * d, v = q.v - Math.sin(q.a) * d, p = F.toWorld(u, v), y = g(u, v); statics.push({ kind: 'circle', x: p[0], z: p[1], r: 0.3, y0: y - 0.5, y1: y + 4, tag: 'pole' }); }
    await z.step(); const pm = new THREE.Mesh(proxy.geometry('paint'), ctx.gfx.prepMaterial(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))); pm.castShadow = true; pm.name = 'privoz:stall-shadows'; object.add(pm); await z.step();
    object.add(await signsA(ctx, signList, 'privoz', z)); const tagA = await signsA(ctx, cardsA, 'privoz:cards', z), tagB = await signsA(ctx, cardsB, 'privoz:cards-early', z); for (const t of [tagA, tagB]) { t.userData.moving = true; t.traverse((o) => { o.userData.moving = true; }); object.add(t); }

    // ── collision
    await z.step();
    const wall = (u0: number, v0: number, u1: number, v1: number, y0: number, y1: number, t = 0.5) => { const a = F.toWorld(u0, v0), b = F.toWorld(u1, v1); statics.push({ kind: 'segment', ax: a[0], az: a[1], bx: b[0], bz: b[1], thickness: t, y0, y1, tag: 'building' }); };
    const solid = (ring: number[], h: number) => { const y = g(ring[0], ring[1]); statics.push({ kind: 'poly', ring: F.ringW(ring), y0: y - 1, y1: y + h, tag: 'building' }); };
    for (const [n, f] of Object.entries(FP)) if (!/roof|parking/.test(n)) solid(rectRing(f.u0, f.v0, f.u1, f.v1), n.startsWith('pav') ? 10 : /small/.test(n) ? 8.5 : 4.4);
    solid(RINGS.meat, 10); solid(RINGS.dairy, 12.5); solid(RINGS.bent, 4.6); solid([-208.8, -92, -147.9, -92.4, -14.4, -92.7, 80.3, -92.9, 80.6, -47.6, -14.3, -46.8, -147.8, -46.4, -208.3, -45.7], 25);
    { const E = FP.roofE, y = g(62, 37); const arcade = (a: number, e: number, fix: number, along: 'u' | 'v') => { const n = Math.round((e - a) / 4.45), bw = (e - a) / n; for (let i = 0; i <= n; i++) { const p = a + i * bw, s = Math.max(a, p - 0.6), t = Math.min(e, p + 0.6); if (along === 'v') wall(fix, s, fix, t, y - 0.5, y + 4.4); else wall(s, fix, t, fix, y - 0.5, y + 4.4); } }; arcade(E.v0, E.v1, E.u0 + 0.25, 'v'); arcade(E.v0, E.v1, FISH_U1 - 0.25, 'v'); arcade(E.u0, FISH_U1, E.v0 + 0.25, 'u'); arcade(E.u0, FISH_U1, E.v1 - 0.25, 'u');
      const pole = (u: number, v: number) => { const p = F.toWorld(u, v); statics.push({ kind: 'circle', x: p[0], z: p[1], r: 0.2, y0: y - 1, y1: y + 4.5, tag: 'pole' }); }; for (const c of VALLEYS_E.slice(1)) for (let i = 0; i <= 9; i++) if (c > FISH_U1 || (i > 0 && i < 9)) pole(c, E.v0 + (E.v1 - E.v0) * i / 9); for (const c of VALLEYS_W) for (let i = 0; i <= 22; i++) pole(FP.roofW.u0 + (FP.roofW.u1 - FP.roofW.u0) * i / 22, c); }
    // piers of the two passage gates
    for (const [v, s] of [[-30.9, 1], [0.6, -1]]) for (const u of [-137.2, -126.6]) { void s; const y = g(u, v); wall(u - 0.9, v + (v < -10 ? 0.6 : -0.6), u + 0.9, v + (v < -10 ? 0.6 : -0.6), y, y + 8, 1.1); }
    surfaces.push({ ring: F.ringW(YARD), heightAt: (x, z) => ctx.terrain.heightAt(x, z) + LIFT, thickness: 0.3, tag: 'asphalt' });

    // ── lamps
    await z.step();
    const toLamp = (l: LampPt): Lamp => { const p = F.toWorld(l.u, l.v); return { x: p[0], y: l.y, z: p[1], color: l.color, range: l.range, intensity: l.k * 0.65, kind: 'bulb', size: 0.45, nightOnly: l.range < 10 }; };
    void ctx.when<LightsApi>('lights').then((li) => { if (!gone) li.addGroup('landmark:privoz', lamps.map(toLamp)); }); let gone = false;
    await z.step(); let json: PrivozApi['data'] | null = null; const api: PrivozApi = { get data() { return (json ??= toJson(L)); }, ready: true }; ctx.provide('privoz', api);

    // ── level of detail for what lies on the counters
    const last = new THREE.Vector3(1e9, 0, 0); let vs = -1, hq = -1;
    const relod = (x: number, y: number, z: number) => {
      const s = ctx.settings.viewScale; const h = y - (g(0, 20) + 1.7); const R0 = (5.2 * s) ** 2, R1 = (14 * s) ** 2, R2 = (32 * s) ** 2, R3 = ((h < 5 ? 110 : 330) * s) ** 2; /* at eye level the rows hide what is farther */
      for (const i of insts) { const d = (i.x - x) ** 2 + (i.z - z) ** 2 + h * h; const q = i.far ? (d < (7 * s) ** 2 ? 0 : d < (i.far * s) ** 2 ? 1 : -1) : d < R0 ? 0 : d < R1 ? 1 : d < R2 ? 2 : d < R3 ? 3 : -1; if (q === i.q) continue; i.b.setVisibleAt(i.id, q >= 0); if (q >= 0) i.b.setGeometryIdAt(i.id, i.ids[i.geo[q] % 1000]); i.q = q; }
    };
    /** trade until ~16:30 (a third) or ~18:30 (the rest), then an hour and a half of packing, then sheets over the counters until 5:30 */
    const day = (h: number) => {
      for (const i of insts) { if (i.stall === undefined) continue; const n = i.stall, t = until[n], geo = h < 5.5 || h > t + 1.5 ? idle[4 + (n % 2)] : h > t ? idle[pack[n]] : geos[variants[n]]; if (geo === i.geo) continue; i.geo = geo; i.q = -2; const l = lots[Math.floor(geo[0] / 1000)]; if (l.batch !== i.b) { i.b.setVisibleAt(i.id, false); const o = i.id; i.id = i.alt!; i.alt = o; i.b = l.batch; i.ids = l.id; } }
      tagB.visible = h > 5.5 && h < 16.3; tagA.visible = h > 5.5 && h < 18.3; last.set(1e9, 0, 0);
    };
    await z.step(); object.userData.build = z.stat; // slices, longest slice in ms
    performance.mark('privoz:built', { detail: z.stat });
    return {
      object, low, collision: { statics, surfaces },
      update() { if (!object.visible) return; const h = Math.floor(ctx.time.hours * 12); if (h !== hq) { hq = h; day(ctx.time.hours); } const f = ctx.camera.position; if (vs === ctx.settings.viewScale && last.distanceToSquared(f) < 2.2) return; vs = ctx.settings.viewScale; last.copy(f); relod(f.x, f.y, f.z); },
      dispose() { gone = true; ctx.use<LightsApi>('lights')?.removeGroup('landmark:privoz'); disposeGroup(object); disposeGroup(low); mat.dispose(); },
    };
  },
};
export default mod;
