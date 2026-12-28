// Props: walls, fences, gates, benches, bins, shelters, kiosks, playgrounds, yard life, monuments.
// Per 128 m chunk one merged mesh per material (solid / cut-out / glass) + sign quads; built in workers from public/data/props.
// Debug:  propsgallery=1 lays out every model at the camera;  propstats=1 prints triangle counts.
import * as THREE from 'three';
import type { GameContext, StaticShape, System } from '@/core/api';
import { ChunkStreamer, type ChunkHandle } from '@/core/streamer';
import { WorkerPool } from '@/core/workers';
import { fetchJson } from '@/core/net';
import type { LandmarksApi } from '@/systems/landmarks/api';
import type { TexturesApi, SignStyle } from '@/systems/textures/api';
import type { PlayerApi } from '@/systems/player/api';
import type { Playground, PropsApi, PropSpot, SitSpot, Stop, VendorKind, VendorSpot } from './api';
import { B_THICK, B, CATALOG, TYPES, type PropDef, type PropType } from './catalog';
import type { Mesh, TextSlot } from './geo';
import { SUB, TILE, type ChunkData, type PropsIndex, type TileFile } from './format';
import { createMaterials, type PropMaterials } from './material';
import { TEX_LAYERS } from './textures';
import type { ChunkIn, ChunkOut, PropIn } from './worker';
import type { BarrierRec, GateRec } from './barriers';

const LODS = [130, 380, 900];
const VENDOR: Partial<Record<PropType, [VendorKind, boolean]>> = {
  kiosk_bread: ['bread', true], kiosk_press: ['press', true], kiosk_shawarma: ['shawarma', true], kiosk_coffee: ['coffee', true], kiosk_food: ['food', true], kiosk_flowers: ['flowers', true],
  kvass: ['kvass', false], icecream: ['icecream', false], melons: ['melons', false], corn: ['corn', false], lottery: ['lottery', false], coffee_van: ['coffee', false], fruit_stall: ['fruit', false],
};
/** seller / customer offsets in local space: [x, z, faces +Z?] */
const SELL: Partial<Record<PropType, [number, number, number, number]>> = { kvass: [1.75, -0.45, 1.7, 1.1], icecream: [0, -0.7, 0, 1.0], melons: [1.75, -0.45, 1.6, 1.2], corn: [0, -0.6, 0, 0.9], lottery: [0, -0.65, 0, 0.9], coffee_van: [-1.0, 2.2, 0.2, 2.9], fruit_stall: [0, -0.95, 0.2, 1.1] };
const D2R = Math.PI / 180;
const yawToHeading = (r: number) => ((180 - r / D2R) % 360 + 360) % 360; // local +Z → (sin r, cos r) in (x,z); north = −z

interface Spots { spots: PropSpot[]; sits: SitSpot[]; vendors: VendorSpot[] }

export default function create(): System {
  let streamer: ChunkStreamer | null = null, mats: PropMaterials, pool: WorkerPool<any, any>, index: PropsIndex | null = null, typeMap: number[] = [];
  const tiles = new Map<string, Promise<TileFile | null>>(), have = new Set<string>(), loaded = new Map<string, Spots>();

  function tile(tx: number, tz: number): Promise<TileFile | null> {
    const k = tx + '_' + tz; if (!have.has(k)) return Promise.resolve(null);
    let p = tiles.get(k); if (p) { tiles.delete(k); tiles.set(k, p); return p; }
    p = fetchJson<TileFile>(`data/props/t/${k}.json`).catch(() => null); tiles.set(k, p);
    if (tiles.size > 40) tiles.delete(tiles.keys().next().value!);
    return p;
  }
  function geometry(m: Mesh): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(m.col, 4, true));
    g.setAttribute('aUv', new THREE.BufferAttribute(m.uv, 2)); g.setAttribute('aMat', new THREE.BufferAttribute(m.mat, 4, true));
    g.setIndex(new THREE.BufferAttribute(m.pos.length / 3 < 65536 ? new Uint16Array(m.idx) : m.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).onUpload(function (this: any) { this.array = null; });
    return g;
  }
  function signs(ctx: GameContext, texts: TextSlot[], parent: THREE.Group, geos: THREE.BufferGeometry[]) {
    const T = ctx.use<TexturesApi>('textures'); if (!T?.text || !texts.length) return;
    const by = new Map<THREE.Material, number[][]>();
    for (const t of texts) {
      let s; try { s = t.style.startsWith('decal:') ? T.decal(t.style.slice(6)) : T.text(t.text, t.style as SignStyle); } catch { continue; }
      let w = t.w, h = t.w / s.aspect; if (h > t.h) { h = t.h; w = h * s.aspect; }
      const mat = T.signMaterial(s), c = Math.cos(t.rot), q = Math.sin(t.rot); let a = by.get(mat); if (!a) by.set(mat, (a = []));
      a.push([t.p[0], t.p[1], t.p[2], c, q, w / 2, h / 2, s.u0, s.v0, s.u1, s.v1]);
    }
    for (const [mat, list] of by) {
      const n = list.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 12).fill(1), idx: number[] = [];
      list.forEach(([x, y, z, c, q, hw, hh, u0, v0, u1, v1], i) => {
        [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]].forEach(([a, b, u, v], k) => { const o = i * 4 + k; pos.set([x + a * hw * c + q * 0.006, y + b * hh, z - a * hw * q + c * 0.006], o * 3); nor.set([q, 0, c], o * 3); uv.set([u, v], o * 2); });
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'props-signs'; parent.add(m); geos.push(g);
    }
  }
  let focus = { x: 0, z: 0 };
  function assemble(ctx: GameContext, r: ChunkOut, ox: number, oz: number, lod: number) {
    const grp = new THREE.Group(); grp.position.set(ox, 0, oz); const geos: THREE.BufferGeometry[] = [];
    const put = (m: Mesh | null, mat: THREE.Material, cast: boolean) => { if (!m) return; const g = geometry(m), o = new THREE.Mesh(g, mat); o.castShadow = cast; o.receiveShadow = true; if (cast) { const n = g.index!.count; // ours are low things: only the close cascades take their shadows, and only from the nearest chunks
      o.onBeforeShadow = (_r, _o, _c, sc) => { const f = focus, b = g.boundingBox!, dx = Math.max(b.min.x + ox - f.x, 0, f.x - b.max.x - ox), dz = Math.max(b.min.z + oz - f.z, 0, f.z - b.max.z - oz); g.setDrawRange(0, (sc as THREE.OrthographicCamera).right > 95 || dx * dx + dz * dz > 3600 ? 0 : n); };
      o.onAfterShadow = () => { g.setDrawRange(0, Infinity); }; } o.name = mat.name; if (mat.transparent) o.renderOrder = 5; grp.add(o); geos.push(g); };
    put(r.solid, mats.solid, lod === 0); put(r.cut, mats.cut, false); put(r.glass, mats.glass, false);
    if (lod === 0) signs(ctx, r.texts, grp, geos);
    grp.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); }); grp.updateMatrixWorld(true);
    return { grp, geos };
  }

  async function load(ctx: GameContext, cx: number, cz: number, lod: number, signal: AbortSignal): Promise<ChunkHandle | null> {
    const ox = cx * SUB, oz = cz * SUB, tf = await tile(Math.floor(ox / TILE), Math.floor(oz / TILE)), key = cx + '_' + cz, d: ChunkData | undefined = tf?.c[key];
    if (!d || signal.aborted) return null;
    const lm = ctx.use<LandmarksApi>('landmarks'), T = ctx.terrain;
    const skip = (id: string | 0 | undefined, x: number, z: number) => !!lm && ((!!id && lm.suppressed.has(String(id))) || lm.cleared('props', x, z));
    const H = (x: number, z: number) => T.heightAt(x, z);
    const near = lod === 0, group = 'props:' + key, shapes: StaticShape[] = [], sp: Spots = { spots: [], sits: [], vendors: [] };
    const lights: { x: number; y: number; z: number; color: number; range: number; intensity: number; kind: string }[] = [];
    const props: PropIn[] = [], barriers: BarrierRec[] = [], gates: GateRec[] = [], fountains: ChunkIn['fountains'] = [];

    d.p?.forEach((q, i) => {
      const t = typeMap[q[0]], type = TYPES[t], def = CATALOG[type] as PropDef; if (!def || lod > def.far) return;
      const lx = q[2] / 100, lz = q[3] / 100, x = ox + lx, z = oz + lz; if (skip(q[6], x, z)) return;
      const r = q[4] * D2R, s = Math.sin(r), c = Math.cos(r); let y = H(x, z) + q[5] / 100, sx = 0, sz = 0;
      if (def.slope === false) { sx = (H(x + 1.5, z) - H(x - 1.5, z)) / 3; sz = (H(x, z + 1.5) - H(x, z - 1.5)) / 3; }
      else { let lo = y; const b = def.col?.[0]; if (b && b.k === 'b' && b.w > 1.4) { for (const a of [-1, 1]) lo = Math.min(lo, H(x + a * c * b.w * 0.45, z - a * s * b.w * 0.45) + q[5] / 100); y = Math.max(lo, y - 0.25); } }
      props.push({ t, v: q[1], x: lx, y, z: lz, r, sx, sz, b: 0.93 + ((q[2] * 7 + q[3] * 13) % 100) / 700, text: q[7] || undefined });
      if (def.light) { const [a, b, e, col, rg, it] = def.light; lights.push({ x: x + a * c + e * s, y: y + b, z: z - a * s + e * c, color: col, range: rg, intensity: it, kind: 'shop' }); }
      if (!near) return;
      const id = q[6] || `p${key}_${i}`, hd = yawToHeading(r), spot: PropSpot = { id: String(id), type, x, y, z, heading: hd }; sp.spots.push(spot);
      const W = (a: number, b: number) => ({ x: x + a * c + b * s, z: z - a * s + b * c });
      def.seats?.forEach(([a, h, b, turn = 0], k) => { const p = W(a, b); sp.sits.push({ id: id + ':' + k, x: p.x, y: y + h, z: p.z, heading: (hd - turn + 360) % 360, prop: spot }); });
      const vn = VENDOR[type]; if (vn) { const [a, b, e, f] = SELL[type] ?? [0, 0.1, 0, (def.col![0] as any).d / 2 + 0.75], S = W(a, b), C = W(e, f); sp.vendors.push({ ...spot, kind: vn[0], booth: vn[1], seller: { ...S, y: y + (vn[1] ? 0.12 : 0), heading: hd }, customer: { ...C, y, heading: (hd + 180) % 360 } }); }
      for (const o of def.col ?? []) {
        const p = W(o.x ?? 0, o.z ?? 0);
        if (o.k === 'c') shapes.push({ kind: 'circle', x: p.x, z: p.z, r: o.r, y0: y - 0.3, y1: y + o.h, tag: def.tag });
        else { const hw = o.w / 2, hd2 = o.d / 2, ring: number[] = []; for (const [a, b] of [[-hw, -hd2], [hw, -hd2], [hw, hd2], [-hw, hd2]]) { const v = W((o.x ?? 0) + a, (o.z ?? 0) + b); ring.push(v.x, v.z); }
          shapes.push({ kind: 'poly', ring, y0: y + (o.y0 ?? -0.3), y1: y + o.h, tag: def.tag, ref: def.tag === 'bench' ? { heading: hd, seatY: y + def.seats![0][1] } : spot }); }
      }
    });
    d.b?.forEach((q) => {
      const p = q[5], n = p.length / 2, P = new Float32Array(n * 2), Y = new Float32Array(n); if (q[4] && (lm?.suppressed.has(String(q[4])) || d.f?.some((f) => f[5] === q[4]))) return; // OSM maps some basins as a wall too: the fountain model is that wall
      let bad = 0; for (let i = 0; i < n; i++) { P[i * 2] = p[i * 2] / 100; P[i * 2 + 1] = p[i * 2 + 1] / 100; const x = ox + P[i * 2], z = oz + P[i * 2 + 1]; Y[i] = H(x, z); if (lm?.cleared('props', x, z)) bad++; }
      const h = q[1] / 100, emit = (a: number, b: number, g0: boolean, g1: boolean, e1 = false) => {
        if (b - a < 1) return; barriers.push({ k: q[0], h, s: q[2], p: P.slice(a * 2, b * 2 + 2), y: Y.slice(a, b + 1), g0, g1, e1 });
        if (near) for (let i = a + (g0 ? 1 : 0); i < b - (g1 ? 1 : 0); i++) shapes.push({ kind: 'segment', ax: ox + P[i * 2], az: oz + P[i * 2 + 1], bx: ox + P[i * 2 + 2], bz: oz + P[i * 2 + 3], thickness: B_THICK[q[0]], y0: Math.min(Y[i], Y[i + 1]) - 0.4, y1: Math.max(Y[i], Y[i + 1]) + h, tag: q[0] === B.retaining || q[0] === B.concrete_low ? 'wall' : 'fence' });
      };
      if (!bad) emit(0, n - 1, !!(q[3] & 1), !!(q[3] & 2), !!(q[3] & 8));
      else { let a = -1; for (let i = 0; i < n; i++) { const c = lm!.cleared('props', ox + P[i * 2], oz + P[i * 2 + 1]); if (!c && a < 0) a = i; if ((c || i === n - 1) && a >= 0) { emit(a, c ? i - 1 : i, a === 0 && !!(q[3] & 1), i === n - 1 && !c && !!(q[3] & 2), i === n - 1 && !c && !!(q[3] & 8)); a = -1; } } }
    });
    if (lod < 2) d.g?.forEach((q) => {
      const lx = q[1] / 100, lz = q[2] / 100, x = ox + lx, z = oz + lz; if (skip(q[8], x, z)) return;
      const r = q[3] * D2R, w = q[4] / 100, h = q[5] / 100, c = Math.cos(r), s = Math.sin(r), ya = H(x - (c * w) / 2, z + (s * w) / 2), yb = H(x + (c * w) / 2, z - (s * w) / 2), y = Math.max(H(x, z), Math.min(ya, yb) + Math.abs(ya - yb) * 0.6), open = q[7] / 100;
      gates.push({ k: q[0], x: lx, z: lz, rot: r, w, h, s: q[6], open, y, ya, yb, num: q[9] || undefined, note: q[10] || undefined });
      if (!near) return; const P = (a: number, b = 0) => [x + c * a + s * b, z - s * a + c * b];
      const seg = (a: number[], b: number[], t = 0.07) => shapes.push({ kind: 'segment', ax: a[0], az: a[1], bx: b[0], bz: b[1], thickness: t, y0: y - 0.4, y1: y + h, tag: 'gate' });
      if (open < 0.2) seg(P(-w / 2), P(w / 2)); else if (q[0] !== 7) { const L = q[0] === 4 || q[0] === 5 ? w : w / 2, A = open * 1.45; seg(P(-w / 2), P(-w / 2 + Math.cos(A) * L, Math.sin(A) * L)); if (L < w && open > 0.5) seg(P(w / 2), P(w / 2 - Math.cos(A) * L, Math.sin(A) * L)); }
    });
    if (lod < 2) d.f?.forEach((q) => {
      const lx = q[0] / 100, lz = q[1] / 100; if (skip(q[5], ox + lx, oz + lz)) return; const y = H(ox + lx, oz + lz) + q[4] / 100, r = q[2] / 100;
      fountains.push({ x: lx, y, z: lz, r, s: q[3] }); if (near) shapes.push({ kind: 'circle', x: ox + lx, z: oz + lz, r: r + 0.12, y0: y - 0.5, y1: y + 0.56, tag: 'fountain' });
    });
    if (!props.length && !barriers.length && !gates.length && !fountains.length) return null;
    const res: ChunkOut = await pool.run({ kind: 'chunk', lod, props, barriers, gates, fountains } satisfies ChunkIn, [], signal);
    if (signal.aborted) return null;
    const { grp, geos } = assemble(ctx, res, ox, oz, lod);
    const LS = ctx.use<any>('lights');
    if (near) { ctx.collision.removeGroup(group); ctx.collision.addStatic(group, shapes); loaded.set(key, sp); ctx.bus.emit('props:chunk', { cx, cz, loaded: true }); }
    if (lod < 2 && lights.length) try { LS?.addGroup?.(group + ':' + lod, lights); } catch { /* optional */ }
    return { object: grp, dispose() {
      for (const g of geos) g.dispose();
      if (lights.length) try { LS?.removeGroup?.(group + ':' + lod); } catch { /* optional */ }
      if (near) { ctx.collision.removeGroup(group); loaded.delete(key); ctx.bus.emit('props:chunk', { cx, cz, loaded: false }); }
    } };
  }

  const within = <T extends { x: number; z: number }>(a: readonly T[], x: number, z: number, r: number) => a.filter((p) => (p.x - x) ** 2 + (p.z - z) ** 2 <= r * r).sort((p, q) => (p.x - x) ** 2 + (p.z - z) ** 2 - (q.x - x) ** 2 - (q.z - z) ** 2);
  const all = <K extends keyof Spots>(k: K, x: number, z: number, r: number): Spots[K] => { const o: any[] = []; for (let cz = Math.floor((z - r) / SUB); cz <= Math.floor((z + r) / SUB); cz++) for (let cx = Math.floor((x - r) / SUB); cx <= Math.floor((x + r) / SUB); cx++) { const s = loaded.get(cx + '_' + cz); if (s) o.push(...s[k]); } return within(o, x, z, r) as Spots[K]; };
  const api: PropsApi = {
    ready: false, stops: [] as Stop[], playgrounds: [] as Playground[],
    stopsNear: (x, z, r) => within(api.stops, x, z, r), playgroundsNear: (x, z, r) => within(api.playgrounds, x, z, r),
    sitsNear: (x, z, r) => all('sits', x, z, r), vendorsNear: (x, z, r) => all('vendors', x, z, r),
    find: (x, z, r, type) => { const s = all('spots', x, z, r); if (!type) return s; const t = new Set(Array.isArray(type) ? type : [type]); return s.filter((p) => t.has(p.type)); },
  };

  async function gallery(ctx: GameContext) {
    const only = ctx.debug.params.get('propsgallery')!, sel = only === '1' ? TYPES : TYPES.filter((t) => only.split(',').some((o) => t.startsWith(o))), props: PropIn[] = [], barriers: BarrierRec[] = [], gates: GateRec[] = [];
    let x = -30, z = 0; const y = H0(ctx); const vs = only === '1' ? 1 : 6;
    for (const t of sel) { const def = CATALOG[t] as PropDef; for (let v = 0; v < Math.min(vs, def.n); v++) { const b = def.col?.[0], w = Math.max(1.8, b ? (b.k === 'b' ? Math.max(b.w, b.d) : b.r * 2) + 1.4 : 2) + (t === 'goal_big' ? 7 : t === 'laundry' || t === 'volley' || t === 'playset' || t === 'shelter_kiosk' ? 5 : t === 'lift_gate' || t === 'height_bar' ? 4 : 0); x += w / 2; props.push({ t: TYPES.indexOf(t), v, x, y, z, r: 0, sx: 0, sz: 0, b: 1, text: t.startsWith('m_') ? 'Бабелю Ісааку Еммануїловичу\nписьменнику' : 'Вулиця Старопортофранківська' }); x += w / 2; if (x > 30) { x = -30; z -= 7; } } }
    if (only === '1' || only.includes('barrier')) { z -= 8; for (const k of Object.values(B)) for (let s = 0; s < (only === '1' ? 1 : 3); s++) { const h = [2.2, 1.9, 1.9, 1.8, 2, 2, 0.5, 0.7, 2.1, 1.1, 3, 0.5, 2, 1.8, 1.8, 0.7, 1.7, 0.7][k], P: number[] = []; for (let i = 0; i <= 4; i++) P.push(-34 + s * 22 + i * 4, z); P.push(-34 + s * 22 + 16, z - 3); barriers.push({ k, h, s: 7919 * (s * 5 + k + 1), p: P, y: P.filter((_, i) => i % 2 === 0).map(() => y) }); if (s === 2 || only === '1') { z -= 5; } } }
    if (only === '1' || only.includes('gate')) { z -= 6; for (let k = 0; k < 9; k++) for (let s = 0; s < 3; s++) gates.push({ k, x: -30 + k * 7, z: z - s * 6, rot: 0, w: k === 4 || k === 5 ? 1.05 : k === 1 ? 4.6 : 3.6, h: k === 3 ? 3 : 1.95, s: 977 * (k * 3 + s + 1), open: s === 2 ? 1 : 0, y, ya: y, yb: y, num: '4' + k, note: s === 1 ? 'Обережно, злий собака' : undefined }); }
    const r = await pool.run({ kind: 'chunk', lod: Number(ctx.debug.params.get('propslod') ?? 0), props, barriers, gates, fountains: only.includes('fount') || only === '1' ? [{ x: 0, y, z: 14, r: 4, s: 0 }, { x: 12, y, z: 14, r: 1.6, s: 1 }] : [] } satisfies ChunkIn);
    const { grp } = assemble(ctx, r, ctx.camera.position.x, ctx.camera.position.z - 12, 0); ctx.scene.add(grp);
  }
  const H0 = (ctx: GameContext) => ctx.terrain.heightAt(ctx.camera.position.x, ctx.camera.position.z);

  return {
    name: 'props', order: 140,
    init(ctx) {
      pool = new WorkerPool(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), 3);
      mats = createMaterials(ctx); ctx.provide<PropsApi>('props', api);
      ctx.busy.track((async () => {
        const half = TEX_LAYERS / 2; const parts = await Promise.all([pool.run({ kind: 'tex', from: 0, to: half }), pool.run({ kind: 'tex', from: half, to: TEX_LAYERS })]);
        const cat = (k: 'albedo' | 'nrm') => { const o = new Uint8Array(parts[0][k].length * 2); o.set(parts[0][k]); o.set(parts[1][k], parts[0][k].length); return o; };
        mats.setTextures(cat('albedo'), cat('nrm'));
      })().catch((e) => console.error('[props] textures', e)));
      if (ctx.debug.params.has('propstats')) ctx.busy.track(pool.run({ kind: 'stats' }).then((r) => { (window as any).__propstats = r; }));
      if (ctx.debug.params.has('propsgallery')) { ctx.busy.track(gallery(ctx)); if (ctx.debug.params.get('propsonly')) return; }
      ctx.busy.track((async () => {
        index = await fetchJson<PropsIndex>('data/props/index.json'); if (!index) { console.warn('[props] no data yet'); return; }
        typeMap = index.types.map((t) => TYPES.indexOf(t)); for (const t of index.tiles) have.add(t);
        (api as any).stops = index.stops; (api as any).playgrounds = index.playgrounds; api.ready = true;
        streamer = new ChunkStreamer(ctx, { name: 'props', chunkSize: SUB, lods: LODS, maxConcurrent: 4, load: (cx, cz, lod, sig) => load(ctx, cx, cz, lod, sig) });
      })().catch((e) => console.error('[props] index', e)));
      ctx.bus.on('terrain:ready', () => streamer?.reset());
      ctx.bus.on('service:provided', (e) => { if (e.name === 'textures' || e.name === 'collision' || e.name === 'lights') streamer?.reset(); });
      void (null as unknown as PlayerApi);
    },
    update(_dt, ctx) { focus = ctx.focus as any; streamer?.update(); },
    dispose() { streamer?.reset(); pool.dispose(); },
  };
}
