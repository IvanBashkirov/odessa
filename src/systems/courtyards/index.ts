// Odessa courtyards: galleries, washing, tables, sheds, everything a yard gathers in a hundred years.
// One BatchedMesh draws the whole kit, one merged mesh the paving, sign / decal quads merge per atlas page, a third batch casts proxy shadows.
import * as THREE from 'three';
import type { GameContext, System } from '@/core/api';
import { fetchJson } from '@/core/net';
import { ChunkStreamer } from '@/core/streamer';
import { WorkerPool } from '@/core/workers';
import type { TexturesApi, SignStyle } from '@/systems/textures/api';
import type { InteractApi, PlayerApi } from '@/systems/player/api';
import type { VegetationApi, Planting } from '@/systems/vegetation/api';
import type { CourtyardsApi } from './api';
import { TILE, TINTS, type YardIndex, type YardTile } from './format';
import { ITEMS, ITEM_NAMES } from './items';
import type { KitMesh } from './kit';
import { createMaterials } from './material';
import { LAYERS } from './textures';
import { Life } from './life';
import { inside, YardRt, type Item } from './yard';

const MAXI = 16384, R0 = 26, R1 = 95, R2 = 330, SH = 40;
/** «М'ясоїдівська вулиця» → «на М'ясоїдівській» */
export function locative(s: string) { const m = s.match(/^(.*?)\s*(вулиця|провулок|узвіз|проспект|бульвар|площа)\s*(.*)$/i); if (!m) return 'на ' + s; const n = (m[1] || m[3]).trim(), t = m[2].toLowerCase(), LOC: Record<string, string> = { вулиця: 'вулиці', провулок: 'провулку', узвіз: 'узвозі', проспект: 'проспекті', бульвар: 'бульварі', площа: 'площі' }; if (t === 'вулиця' && /а$/.test(n) && !/ /.test(n)) return 'на ' + n.replace(/ка$/, 'кій').replace(/а$/, 'ій'); if (t !== 'вулиця' && t !== 'площа' && /ий$/.test(n)) return `на ${n.replace(/ий$/, 'ому')} ${LOC[t]}`; return m[1] ? `на ${n.replace(/а$/, 'ій')} ${LOC[t]}` : `на ${LOC[t]} ${n}`; }

export default function create(): System {
  let ctx: GameContext, streamer: ChunkStreamer | null = null, index: YardIndex | null = null, batch: THREE.BatchedMesh | null = null, shadow: THREE.BatchedMesh | null = null, mats: ReturnType<typeof createMaterials>, dead = false;
  const yards = new Set<YardRt>(), group = new THREE.Group(); group.name = 'courtyards'; const geo: number[][] = []; let box = -1; const tris: number[][] = [];
  const tint = TINTS.map((h) => { const c = new THREE.Color(h); return new THREE.Vector4(c.r, c.g, c.b, 1); }), v4 = new THREE.Vector4(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let life: Life | null = null; let merged: THREE.Mesh[] = [], mergeKey = '', used = 0, lampSet = new Set<YardRt>(), cur: YardRt | null = null; const lastPos = new THREE.Vector3(1e9, 0, 0); let tick = 0, lodK = 1;
  const api: CourtyardsApi & { version: number } = { version: 0, stats: {}, near: (x, z, r) => [...yards].map((y) => [y.distTo(x, z), y] as const).filter((e) => e[0] <= r).sort((a, b) => a[0] - b[0]).map((e) => e[1]), at: (x, z) => { for (const y of yards) if (x >= y.bb[0] && x <= y.bb[2] && z >= y.bb[1] && z <= y.bb[3] && inside(y.ring, x, z)) return y; return null; } };

  function setLod(y: YardRt, o: Item, lod: number) {
    if (o.lod === lod || !batch) return; const g = lod < 0 ? -1 : geo[o.it][lod]; if (lod < 0 || g === undefined) { if (o.id >= 0) { batch.deleteInstance(o.id); used--; } o.id = -1; o.lod = -1; return; }
    if (o.id < 0) { if (used >= MAXI) return; o.id = batch.addInstance(g); used++; Q.setFromAxisAngle(UP, o.yaw); batch.setMatrixAt(o.id, M.compose(P.set(o.x, o.y, o.z), Q, S.set(o.sx, o.sy, 1))); const t = tint[o.tint] ?? tint[0]; batch.setColorAt(o.id, v4.set(t.x, t.y, t.z, o.seed)); } else batch.setGeometryIdAt(o.id, g); o.lod = lod;
  }
  function setShadow(o: Item, on: boolean) {
    if (!shadow || on === o.sid >= 0) return; if (!on) { shadow.deleteInstance(o.sid); o.sid = -1; return; } const s = ITEMS[ITEM_NAMES[o.it]].sh; if (!s) return; o.sid = shadow.addInstance(box); const [w, h, d, y0 = 0, z0 = 0] = s; Q.setFromAxisAngle(UP, o.yaw); P.set(0, (y0 + h / 2) * o.sy, z0).applyQuaternion(Q); shadow.setMatrixAt(o.sid, M.compose(P.set(o.x + P.x, o.y + P.y, o.z + P.z), Q, S.set(w * o.sx, h * o.sy, d)));
  }
  /** can the camera look into this yard? */
  function sees(y: YardRt, c: THREE.Vector3, d: number) {
    if (y.kind === 'soviet') return d < 170 || c.y > y.center[1] + 9; if (d < 2.5) return true; if (c.y > y.eaves - 1) return (c.y - y.eaves + 3) / d > 0.02;
    for (const m of y.mouths) { const h = m.out * (Math.PI / 180), nx = Math.sin(h), nz = -Math.cos(h), dx = c.x - m.x, dz = c.z - m.z, a = dx * nx + dz * nz, l = Math.abs(dx * -nz + dz * nx); if (a < -0.5 || a > (indoors ? 32 : 60)) continue; const w = m.width / 2; if (l < w + 1 + (m.kind === 'gap' ? a * 2.2 : m.tunnel < 0.5 ? a * 2 : Math.max(0, a - m.tunnel) * (m.width / m.tunnel) * 1.3)) return true; } return false;
  }
  /** the camera stands in a yard closed by houses: other yards show only through a mouth close by */
  let indoors = false;
  function refresh() {
    const c = ctx.camera.position; { const y = api.at(c.x, c.z) as YardRt | null; indoors = !!y && y.kind !== 'soviet' && c.y < y.eaves - 1; } let any = 0; const key: string[] = []; let nI = 0; const T: Record<string, number> = { tris: 0, shadows: 0, yards: 0, seen: 0 }; const tightI: [number, YardRt, Item][] = [];
    for (const y of yards) {
      const d = (y.dist = y.distTo(c.x, c.z)); const vs = ctx.settings.viewScale || 1; const vis = d < R2 * vs && sees(y, c, d); any++; if (!vis) { if (y.visible) { for (const o of y.items) { setLod(y, o, -1); setShadow(o, false); } y.visible = false; } continue; } y.visible = true; T.seen++; if (d < 130 * vs) key.push(y.id); if (batch) for (const o of y.items) { const e = Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z) / vs * lodK, k = o.lod === 0 ? 1.08 : 1; const l = e < R0 * k ? 0 : e < R1 ? 1 : 2; setLod(y, o, l <= o.far ? l : o.far === 0 && e < R0 * 1.35 ? 0 : -1); setShadow(o, e < SH && o.lod >= 0); if (o.lod >= 0) { nI++; T.tris += tris[o.it][o.lod]; } if (o.sid >= 0) T.shadows += 12; }
    }
    void tightI; T.yards = any; T.instances = nI; T.lodK = lodK; Object.assign(api.stats, T); if (T.tris > 230000 && lodK < 4) { lodK *= Math.min(1.35, Math.sqrt(T.tris / 215000)); lastPos.set(1e9, 0, 0); } else if (T.tris < 150000 && lodK > 1) lodK = Math.max(1, lodK / 1.1); const k = key.sort().join(); if (k !== mergeKey) { mergeKey = k; remerge([...yards].filter((y) => key.includes(y.id))); }
    // lamps, collision and interactions follow the player
    const lights = ctx.use<any>('lights'); for (const y of yards) { const want = y.dist < 160; if (lights?.addGroup && want !== lampSet.has(y)) { if (want) { lights.addGroup('courtyards:' + y.id, (y.rec.l ?? []).map((l) => { const x = y.ox + l[0] / 100, z = y.oz + l[1] / 100; return { x, z, y: y.Y(x, z, l[2], l[3]), color: 0xffa24e, range: l[4] === 1 ? 6 : l[4] === 3 ? 10 : l[4] === 4 ? 7 : 8, intensity: l[4] === 1 ? 0.2 : l[4] === 3 ? 0.42 : l[4] === 4 ? 0.32 : 0.36, kind: 'bulb', role: l[4] === 1 ? 'entrance' : 'yard' }; })); lampSet.add(y); } else { lights.removeGroup('courtyards:' + y.id); lampSet.delete(y); } } const f = y.distTo(ctx.focus.x, ctx.focus.z); if (f < 45 && !y.colliding) collide(y); else if (f > 60 && y.colliding) uncollide(y); }
  }
  function collide(y: YardRt) {
    y.colliding = true; const { statics, surfaces } = y.collision(), k = 'courtyards:' + y.id; ctx.collision.addStatic(k, statics); ctx.collision.addSurfaces(k, surfaces); y.offs.push(() => ctx.collision.removeGroup(k)); const it = ctx.use<InteractApi>('interact'); const audio = () => ctx.use<any>('audio');
    if (it?.add) {
      y.spots('pump').forEach((p, i) => y.offs.push(it.add({ id: `${k}:pump${i}`, position: new THREE.Vector3(p.x, p.y + 0.8, p.z), radius: 1.5, label: 'Попить из колонки', onUse: () => { audio()?.oneShot?.('water_pour', p); ctx.ui.toast('Холодная — аж зубы сводит. (So cold it makes your teeth ache.)'); } })));
      y.spots('bicycle').forEach((p, i) => y.offs.push(it.add({ id: `${k}:bike${i}`, position: new THREE.Vector3(p.x, p.y, p.z), radius: 1.3, label: 'Дзынькнуть звонком', onUse: () => audio()?.oneShot?.('bicycle_bell', p) })));
      const seats = y.spots('seat'); y.spots('table').forEach((p, i) => y.offs.push(it.add({ id: `${k}:table${i}`, position: new THREE.Vector3(p.x, p.y, p.z), radius: 1.9, priority: 1, label: 'Присесть к столу', canUse: () => seats.some((s) => !s.occupied), onUse: () => { const f = ctx.player.position, free = seats.filter((s) => !s.occupied && Math.hypot(s.x - p.x, s.z - p.z) < 1.6); if (!free.length) { ctx.ui.toast('Местов нет — сейчас доиграют. (No room: they are finishing the game.)'); return; } const s = free.reduce((a, b) => (Math.hypot(b.x - f.x, b.z - f.z) < Math.hypot(a.x - f.x, a.z - f.z) ? b : a)); (ctx.player as PlayerApi).sit?.(new THREE.Vector3(s.x, s.y, s.z), s.heading); } })));
    }
    const wl = y.spots('radio')[0]; if (wl && audio()?.emitter) { const e = audio().emitter('radio', wl, { gain: 0.35 }); y.offs.push(() => e?.remove?.()); }
    const pump = y.spots('pump')[0]; if (pump && audio()?.emitter) { const e = audio().emitter('loop', pump, { name: 'tap_drip' }); y.offs.push(() => e?.remove?.()); }
  }
  function uncollide(y: YardRt) { y.colliding = false; for (const f of y.offs) try { f(); } catch { /* the other system may be gone */ } y.offs.length = 0; }

  function remerge(list: YardRt[]) {
    for (const m of merged) { group.remove(m); m.geometry.dispose(); } merged = []; if (!list.length) return; const [ox, , oz] = list[0].center, oy = list[0].center[1]; const add = (g: THREE.BufferGeometry, m: THREE.Material, n: string, o: number) => { const x = new THREE.Mesh(g, m); x.name = 'courtyards-' + n; x.position.set(ox, oy, oz); x.updateMatrixWorld(); x.receiveShadow = true; x.renderOrder = o; if (n === 'ground') x.renderOrder = -2; g.computeBoundingSphere(); group.add(x); merged.push(x); };
    { let nv = 0, ni = 0; const gs = list.map((y) => (y.ground ??= y.buildGround())).filter((g) => !!g); for (const g of gs) { nv += g.pos.length / 3; ni += g.idx.length; } if (nv) { const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), mat = new Uint8Array(nv * 4), idx = new Uint32Array(ni); let a = 0, b = 0; for (const g of gs) { for (let i = 0; i < g.pos.length; i += 3) { pos[a * 3 + i] = g.pos[i] - ox; pos[a * 3 + i + 1] = g.pos[i + 1] - oy; pos[a * 3 + i + 2] = g.pos[i + 2] - oz; } mat.set(g.mat, a * 4); nor.set(g.nor, a * 3); col.set(g.col, a * 3); uv.set(g.uv, a * 2); for (let i = 0; i < g.idx.length; i++) idx[b + i] = g.idx[i] + a; a += g.pos.length / 3; b += g.idx.length; } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.BufferAttribute(col, 3)); G.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); G.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, true)); G.setIndex(new THREE.BufferAttribute(idx, 1)); add(G, mats.ground, 'ground', 0); api.stats.groundTris = ni / 3; } }
    const T = ctx.use<TexturesApi>('textures'); if (!T?.text) return; const by = new Map<THREE.Material, { p: number[]; n: number[]; u: number[]; i: number[] }>(); const quad = (m: THREE.Material, cs: number[][], n: number[], s: any) => { let b = by.get(m); if (!b) by.set(m, (b = { p: [], n: [], u: [], i: [] })); const k = b.p.length / 3; for (const c of cs) { b.p.push(c[0] - ox, c[1] - oy, c[2] - oz); b.n.push(n[0], n[1], n[2]); } b.u.push(s.u0, s.v0, s.u1, s.v0, s.u1, s.v1, s.u0, s.v1); b.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (const y of list) {
      if (y.dist > 80) continue;
      for (const t of y.rec.t ?? []) { try { const s = T.text(t[1], t[0] as SignStyle), x = y.ox + t[2] / 100, z = y.oz + t[3] / 100, yy = y.Y(x, z, t[4], t[5]), a = (t[6] / 10) * (Math.PI / 180); let h = t[7] / 100, w = h * s.aspect; if (w > t[8] / 100) { w = t[8] / 100; h = w / s.aspect; } const c = Math.cos(a) * w / 2, q = -Math.sin(a) * w / 2; quad(T.signMaterial(s), [[x - c, yy - h / 2, z - q], [x + c, yy - h / 2, z + q], [x + c, yy + h / 2, z + q], [x - c, yy + h / 2, z - q]], [Math.sin(a), 0, Math.cos(a)], s); } catch { /* unknown style */ } }
      for (const d of y.rec.d ?? []) { try { const s: any = T.decal(d[0] as any); if (!s) continue; const x = y.ox + d[1] / 100, z = y.oz + d[2] / 100, a = (d[5] / 10) * (Math.PI / 180), k = d[7] / 100, w = (s.width * k) / 2, h = (s.height * k) / 2, c = Math.cos(a), q = Math.sin(a); if (d[6]) { const yy = y.Y(x, z, d[3], d[4]); quad(T.signMaterial(s), [[x - c * w, yy - h, z + q * w], [x + c * w, yy - h, z - q * w], [x + c * w, yy + h, z - q * w], [x - c * w, yy + h, z + q * w]], [q, 0, c], s); } else { const P2 = (u: number, v: number) => { const px = x + u * c + v * q, pz = z - u * q + v * c; return [px, ctx.terrain.heightAt(px, pz) + 0.065, pz]; }; quad(T.signMaterial(s), [P2(-w, h), P2(w, h), P2(w, -h), P2(-w, -h)], [0, 1, 0], s); } } catch { /* unknown decal */ } }
    }
    for (const [m, b] of by) { const G = new THREE.BufferGeometry(), n = b.p.length / 3; G.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); G.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); G.setIndex(b.i); add(G, m, 'signs', 1); }
  }

  async function loadKit() {
    const pool = new WorkerPool<any, any>(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), 2), step = Math.ceil(LAYERS / 2);
    const [kit, ...tx] = await Promise.all([pool.run({ kind: 'kit' }) as Promise<KitMesh[]>, ...[0, step].map((f) => pool.run({ kind: 'tex', from: f, to: f + step }))]); (pool as any).dispose?.(); if (dead) return;
    const n = tx.reduce((a, t) => a + t.albedo.length, 0), A = new Uint8Array(n), N = new Uint8Array(n); let o = 0; for (const t of tx) { A.set(t.albedo, o); N.set(t.nrm, o); o += t.albedo.length; } mats.setTextures(A, N);
    let nv = 0, ni = 0; for (const m of kit) { nv += m.pos.length / 3; ni += m.idx.length; } const b = new THREE.BatchedMesh(MAXI, nv, ni, mats.kit); b.name = 'courtyards-kit'; b.frustumCulled = false; b.perObjectFrustumCulled = true; b.sortObjects = false; b.receiveShadow = true; b.castShadow = false; b.matrixAutoUpdate = false;
    for (const m of kit) { const g = new THREE.BufferGeometry(); const nn = new Int8Array((m.nor.length / 4) * 3); for (let i = 0, j = 0; i < m.nor.length; i += 4) { nn[j++] = m.nor[i]; nn[j++] = m.nor[i + 1]; nn[j++] = m.nor[i + 2]; } g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(m.col, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(m.uv, 2)); g.setAttribute('aMat', new THREE.BufferAttribute(m.mat, 4, true)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); (geo[m.item] ??= [])[m.lod] = b.addGeometry(g); (tris[m.item] ??= [])[m.lod] = m.idx.length / 3; }
    const bg = new THREE.BoxGeometry(1, 1, 1), sh = new THREE.BatchedMesh(4096, 24, 36, new THREE.MeshStandardMaterial()); box = sh.addGeometry(bg); const Z = sh as any; Z.onBeforeRender = () => { Z._multiDrawCount = 0; }; Z.onBeforeShadow = (r: any, _o: any, _c: any, sc: any, g: any, dm: any) => { if (sc.isOrthographicCamera && sc.right > 75) { Z._multiDrawCount = 0; return; } THREE.BatchedMesh.prototype.onBeforeRender.call(sh, r, null as any, sc, g, dm, null as any); }; sh.name = 'courtyards-shadow'; sh.castShadow = true; sh.frustumCulled = false; sh.matrixAutoUpdate = false;
    group.add(b, sh); batch = b; shadow = sh; for (const y of yards) y.visible = false; refresh();
  }
  function start() {
    streamer?.reset(); streamer = new ChunkStreamer(ctx, { name: 'courtyards', chunkSize: TILE, lods: [R2 + 20], maxConcurrent: 3, load: async (cx, cz, _l, signal) => {
      if (!index!.tiles.includes(cx + '_' + cz)) return null; const t = await fetchJson<YardTile>(`data/courtyards/t/${cx}_${cz}.json`, signal); if (!t || signal.aborted) return null; const mine: YardRt[] = [], plants: Planting[] = []; let n = 0;
      for (const r of t.y) { try { const y = new YardRt(ctx, r, cx * TILE, cz * TILE, index!.items); mine.push(y); for (const v of r.v ?? []) plants.push({ species: v[0] as any, x: y.ox + v[1] / 100, z: y.oz + v[2] / 100, scale: v[3] / 100, rot: (v[4] / 10) * (Math.PI / 180), whitewash: !!(v[5] & 1) }); } catch (e) { console.warn('[courtyards] yard', r.i, e); } if (++n % 12 === 0) { await new Promise((q) => setTimeout(q)); if (signal.aborted) return null; } }
      const veg = ctx.use<VegetationApi>('vegetation'), k = `courtyards:${cx}_${cz}`; if (plants.length) veg?.addPlanting?.(k, plants); for (const y of mine) yards.add(y); api.version++; lastPos.set(1e9, 0, 0);
      return { object: null, dispose() { ctx.use<VegetationApi>('vegetation')?.removePlanting?.(k); for (const y of mine) { for (const o of y.items) { setLod(y, o, -1); setShadow(o, false); } life?.clear(y); if (y.colliding) uncollide(y); if (lampSet.delete(y)) ctx.use<any>('lights')?.removeGroup?.('courtyards:' + y.id); if (cur === y) cur = null; yards.delete(y); } api.version++; lastPos.set(1e9, 0, 0); } };
    } });
  }
  return {
    name: 'courtyards', order: 150,
    init(c) { ctx = c; life = new Life(c, (id, x, y, z, yaw, k) => { const g = geo[ITEM_NAMES.indexOf('kidbike')]?.[0]; if (!batch || g === undefined) return -1; if (id < 0) { if (used >= MAXI) return -1; id = batch.addInstance(g); used++; batch.setColorAt(id, v4.set(1, 1, 1, 0.5)); } batch.setMatrixAt(id, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.set(k, k, k))); return id; }, (id) => { if (id >= 0 && batch) { batch.deleteInstance(id); used--; } }); ctx.scene.add(group); mats = createMaterials(ctx); ctx.provide<CourtyardsApi>('courtyards', api); ctx.busy.track((async () => { index = await fetchJson<YardIndex>('data/courtyards/index.json'); if (!index) return; const kit = loadKit().catch((e) => console.error('[courtyards] kit', e)); if (!ctx.terrain.ready) await ctx.when('terrain'); if (dead) return; start(); ctx.bus.on('terrain:ready', () => start()); await kit; })().catch((e) => console.error('[courtyards]', e)), 'courtyards'); },
    update(dt: number) {
      try { life?.tick(dt); if (tick % 24 === 12) life?.update(yards); } catch (e) { console.warn('[courtyards] life', e); life = null; }
      streamer?.update(); const c = ctx.camera.position; tick++; if (lastPos.distanceToSquared(c) > 1.2 || tick % 90 === 0) { lastPos.copy(c); refresh(); }
      if (tick % 15 === 0) { const p = ctx.player?.position; const y = p ? (api.at(p.x, p.z) as YardRt | null) : null; if (y !== cur) { if (cur) ctx.bus.emit('courtyards:leave', { yard: cur }); cur = y; if (y) { ctx.bus.emit('courtyards:enter', { yard: y }); if (y.address && y.kind !== 'soviet' && !ctx.debug.freeCam && ctx.player.mode === 'foot') ctx.ui.banner(`двір ${locative(y.address.street)}, ${y.address.number}`, 'одеський дворик · an Odessa courtyard'); } } }
    },
    dispose() { dead = true; life?.dispose(); streamer?.reset(); for (const m of merged) m.geometry.dispose(); batch?.dispose(); shadow?.dispose(); ctx.scene.remove(group); },
  };
}
