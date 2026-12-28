// Everybody there is: spawning, tiers, the frame loop, ambient walkers streamed around the focus.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { hash3, mulberry32, rngFor, type Rng } from '@/shared/rng';
import type { CharactersApi, CharacterSpec } from '@/systems/characters/api';
import type { GazetteerApi } from '@/systems/gazetteer/api';
import type { RoadsApi } from '@/systems/roads/api';
import { density, isMarket, pickArchetype, SOMBRE } from './mix';
import { Bake, type Range } from './bake';
import { type Keep, Mover } from './move';
import { along, Fields, type Net, type Pt, levelOf } from './net';
import { type Origin, Person, type Step } from './person';
import { clamp, heading, headingOf, inHours, ri, rr, wrap, yawOf } from './util';

import { touches } from './shapes';
import { cousin, type Look, lookOf, same, sameOutfit } from './vary';
const RG: Range = { lo: 0, hi: 0, road: false, shut: false };
/** walls and rails: one leans on those */
const LEAN = /building|wall|rail|parapet|fence|water|pier|quay|kerb|steps|stairs|ramp|floor|deck|bridge|platform/;
const CELL = 64, q: Pt = { x: 0, z: 0, tx: 1, tz: 0 }, V = new THREE.Vector3(), W3 = new THREE.Vector3(), S = new THREE.Sphere(), FR = new THREE.Frustum(), PM = new THREE.Matrix4();
interface Cell { edges: { id: number; w: number }[]; total: number; x: number; z: number; sombre: boolean }
export const HERO_CAP: Record<string, number> = { low: 0, medium: 2, high: 4, ultra: 8 };

/** a carried towel cuts through somebody lying on another one */
function tidy(s: CharacterSpec, clip: string): CharacterSpec {
  const flat = /^(sun|sitGround|swim|tread|wade)/.test(clip) && s.props.some((k) => k.part === 'towel'); if (!flat) return s;
  return { ...s, props: s.props.filter((k) => k.part !== 'towel') };
}

export class World {
  people: Person[] = []; readonly fields: Fields; readonly mover: Mover; readonly rng: Rng = mulberry32(0x0de55a); street: Net | null = null; readonly bake: Bake;
  stats = { total: 0, walkers: 0, staying: 0, heroes: 0, scenes: 0, ms: 0 };
  readonly excluded = new Map<number, { x: number; z: number; r: number }>(); private exN = 1;
  private cells = new Map<string, Cell>(); private filled = false; private tick = 0; private slice = 0; private heroes = 0; private counts = new Map<string, number>(); private sombre: { x: number; z: number; r: number }[] | null = null; private lastF = new THREE.Vector3(1e9, 0, 0);
  noAmbient = false; jumpAt = 0; onJump: (() => void) | null = null;
  constructor(readonly ctx: GameContext, readonly ch: CharactersApi) {
    this.fields = new Fields(ctx); this.fields.bake = this.bake = new Bake(ctx);
    this.mover = new Mover(ctx, this.fields, this.rng, () => this.roads, { atNode: (p, n) => this.atNode(p, n), bias: (p, x, z) => this.bias(p, x, z) });
  }
  get roads() { return this.ctx.use<RoadsApi>('roads'); }
  get gaz() { return this.ctx.use<GazetteerApi>('gazetteer'); }
  get R() { return 235 * clamp(this.ctx.settings.viewScale, 0.55, 1.25); }
  get hour() { return this.ctx.time.hours; }

  // ───────────────────────────────────────── birth and death
  /** the same trade, but not the double of anybody within R metres; a companion also differs from `lead` at first sight. null = nobody like that found */
  unlike(spec: CharacterSpec, x: number, z: number, R: number, lead?: CharacterSpec, me?: Person): CharacterSpec | null {
    const L = this.looks, D = this.gaps; L.length = D.length = 0; for (const p of this.people) if (p !== me && Math.abs(p.x - x) < R && Math.abs(p.z - z) < R) { L.push(lookOf(p.spec)); D.push(Math.hypot(p.x - x, p.z - z)); }
    // the same outfit is seen from far, the same face only side by side
    const a = lead ? lookOf(lead) : null, clash = (s: CharacterSpec, most: number) => { const k = lookOf(s); let n = a && k.cut === a.cut ? 3 : 0; for (let i = 0; i < L.length && n < most; i++) if (D[i] < (me ? 18 : 13) ? same(k, L[i]) : sameOutfit(k, L[i])) n += D[i] < 6 ? 2 : 1; return n; };
    let best: CharacterSpec | null = null, bn = clash(spec, 99); if (!bn) return spec; const was = bn, salt = hash3(Math.round(x * 2), Math.round(z * 2), 7);
    // first the bodies the crowd already has, then new ones
    for (let pass = 0; pass < 2; pass++) for (let n = 1; n < 17; n++) { const c = cousin(spec, n, salt); if (this.worn.has(lookOf(c).mesh) === (pass > 0)) continue; const k = clash(c, bn); if (k < bn) { bn = k; best = c; if (!k) return c; } }
    return bn < was ? best : null;
  }
  private gaps: number[] = [];
  private looks: Look[] = []; /** meshes that are surely loaded */ private worn = new Map<string, number>(); restyled = 0;
  /** has the crowd build a body before somebody wears it */
  private warm(s: CharacterSpec, mesh: string) { this.worn.set(mesh, this.ctx.elapsed); const f = this.ctx.focus, h = this.ch.crowd.add(s, { x: f.x, y: f.y - 300, z: f.z, yaw: 0 }, s.style.idle, 0); h.setVisible(false); setTimeout(() => h.remove(), 9000); }
  /** whoever is about to meet his double changes, unseen: out of view, or far off and into a body that is already there */
  private mingle() {
    const P = this.people, t = this.ctx.elapsed, C = 15, G = this.mesh2, step = this.ctx.frame % 24, id = (x: number, z: number) => Math.floor(x / C) * 65536 + Math.floor(z / C); if (step === 0) { for (const l of G.values()) l.length = 0; if (G.size > 600) G.clear(); for (const p of P) if (p.d2 < 19600) { const k = id(p.x, p.z); let l = G.get(k); if (!l) G.set(k, (l = [])); l.push(p); } }
    for (let i = step; i < P.length; i += 24) {
      const p = P[i]; if (p.d2 > 12100 || t < p.mixT || p.origin === 'api' || p.body.isHero || p.body.busy || p.talkFn || p.tag === 'sign' || p.busyTalk > 0) continue; const seen = p.vis || p.d2 < 64; if (seen && p.d2 < 1764) continue; const a = lookOf(p.spec), walks = p.mode !== 'stay';
      let hit = false; for (let u = -2; u <= 2 && !hit; u++) for (let v = -2; v <= 2 && !hit; v++) { const l = G.get(id(p.x + u * C, p.z + v * C)); if (l) for (const o of l) { if (o === p || !o.alive) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d > 38 || (!walks && o.mode === 'stay' && d > 13)) continue; if (d < (walks || o.mode !== 'stay' ? 20 : 13) ? same(a, lookOf(o.spec)) : sameOutfit(a, lookOf(o.spec))) { hit = true; break; } } }
      if (!hit) continue; p.mixT = t + 3 + p.v2 * 3; const s = this.unlike(p.base, p.x, p.z, walks ? 36 : 16, p.leader?.spec ?? p.mates[0]?.spec, p); if (!s) continue; const m = lookOf(s).mesh; if (seen && !(t - (this.worn.get(m) ?? t) > 4)) { if (!this.worn.has(m)) this.warm(s, m); p.mixT = t + 5; return; }
      const extra = p.spec.props.filter((k) => /^(phone|phone_talk|cigarette)$/.test(k.part) && !s.props.some((q) => q.part === k.part)); p.restyle(extra.length ? { ...s, props: [...s.props, ...extra] } : s); this.restyled++; return;
    }
  }
  private mesh2 = new Map<number, Person[]>();
  add(spec: CharacterSpec, x: number, y: number, z: number, h: number, clip: string, origin: Origin, lead?: CharacterSpec): Person { if (origin !== 'api') spec = this.unlike(tidy(spec, clip), x, z, origin === 'ambient' ? 26 : 13, lead) ?? spec; const p = new Person(this.ctx, this.ch, spec, x, y, z, h, clip, this.rng()); p.origin = origin; const mesh = lookOf(spec).mesh; if (!this.worn.has(mesh)) this.worn.set(mesh, this.ctx.elapsed); p.d2 = this.dist2(p); this.people.push(p); return p; }
  make(arch: string, r: Rng) { const s = this.ch.randomSpec(arch, r); return arch === 'dogwalker' ? { ...s, props: s.props.filter((p) => p.part !== 'lead') } : s; }
  remove(p: Person) { if (!p.alive) return; p.alive = false; if (p.dyn) { this.ctx.collision.removeDynamic(p.dyn); p.dyn = null; } p.arrived?.(false); p.arrived = null; p.body.dispose(); p.onGone?.(); for (const m of p.mates) if (m.leader === p) { m.leader = null; m.leaving = true; if (p.net && p.edge >= 0 && m.mode === 'follow') this.mover.start(m, p.net, p.edge, p.s, p.dir); } const i = this.people.indexOf(p); if (i >= 0) { this.people[i] = this.people[this.people.length - 1]; this.people.pop(); } }
  clear(origin?: Origin) { for (const p of [...this.people]) if (!origin || p.origin === origin) this.remove(p); if (!origin || origin === 'ambient') this.filled = false; }
  exclude(x: number, z: number, r: number) { const id = this.exN++; this.excluded.set(id, { x, z, r }); for (const p of [...this.people]) if (p.origin !== 'api' && Math.hypot(p.x - x, p.z - z) < r) this.remove(p); return () => { this.excluded.delete(id); }; }
  excludedAt(x: number, z: number) { for (const e of this.excluded.values()) if (Math.hypot(e.x - x, e.z - z) < e.r) return true; return false; }
  banned(x: number, z: number) { for (const e of this.excluded.values()) if (Math.hypot(e.x - x, e.z - z) < e.r) return true; return !!this.ctx.use<{ cleared(l: string, x: number, z: number): boolean }>('landmarks')?.cleared('people', x, z); }
  /** Room for somebody who will stand: >= 0.58 m from everyone who stands or sits, >= 0.9 m from the player; else the nearest such place, always the same one. null = too crowded here. */
  stand(x: number, z: number, y: number, mine?: (p: Person) => boolean, reach = 1.3, taken?: (x: number, z: number) => boolean): { x: number; z: number } | null {
    const L: Person[] = [], pl = this.ctx.player.position, foot = !this.ctx.debug.freeCam, c = this.ctx.collision; for (const p of this.people) if (p.mode === 'stay' && Math.abs(p.x - x) < 2.1 && Math.abs(p.z - z) < 2.1 && Math.abs(p.y - y) < 1.6 && !mine?.(p)) L.push(p);
    const ok = (a: number, b: number) => (!foot || Math.hypot(pl.x - a, pl.z - b) > 0.9) && !L.some((p) => Math.hypot(p.x - a, p.z - b) < 0.58) && !taken?.(a, b); if (ok(x, z)) { let hit = false; c.query(x, z, 0.27, (o) => { if ('kind' in o && o.y1 > y + 0.3 && o.y0 < y + 1.5 && !(o.tag && LEAN.test(o.tag)) && touches(o, x, z, 0.27)) hit = true; }); if (!hit) return { x, z }; }
    for (let r = 0.25; r <= reach; r += 0.25) for (let k = 0; k < 8; k++) { const t = k * 0.785 + r * 3.1, a = x + Math.sin(t) * r, b = z + Math.cos(t) * r; if (!ok(a, b)) continue; let hit = Math.abs(c.groundAt(a, b, y + 0.3, 0.3) - y) > 0.22; const u = this.roads?.surfaceAt(a, b).zone; if (u === 'carriageway' || u === 'tracks') hit = true; if (!hit) c.query(a, b, 0.26, (o) => { if ('kind' in o && o.y1 > y + 0.35 && o.y0 < y + 1.6 && touches(o, a, b, 0.26)) hit = true; }); if (!hit) return { x: a, z: b }; }
    return null;
  }
  /** walkers go round, loiterers step aside */
  keep(ax: number, az: number, bx: number, bz: number, r: number, ms: number) {
    const k: Keep = { ax, az, bx, bz, r, until: this.ctx.elapsed + ms / 1000 }, m = this.mover; m.keeps = m.keeps.filter((q) => q.until > this.ctx.elapsed); m.keeps.push(k); const cx = (ax + bx) / 2, cz = (az + bz) / 2, R = Math.hypot(bx - ax, bz - az) / 2 + r + 1;
    for (const p of this.people) if (p.mode === 'stay' && !p.seat && !p.fixedY && p.origin === 'spot' && (p.tag === '' || p.tag === 'queue') && Math.hypot(p.x - cx, p.z - cz) < R && m.kept(p.x, p.z, 0.1)) { let best: { x: number; z: number } | null = null; for (let d = 0.6; d < r + 1.6 && !best; d += 0.4) for (let i = 0; i < 8 && !best; i++) { const a = p.x + Math.sin(i * 0.785) * d, b = p.z + Math.cos(i * 0.785) * d; if (!m.kept(a, b, 0.2)) best = this.stand(a, b, p.y, (o) => o === p, 0.3); } if (best) { const L = p.list, f = p.face; this.walkTo(p, best.x, best.z, () => this.stay(p, L, { face: f })); } }
    return () => { k.until = -1; };
  }
  isSombre(x: number, z: number) {
    if (!this.sombre) { const g = this.gaz; if (!g) return false; this.sombre = g.places.filter((p) => p.type === 'cemetery' || ((p.type === 'monument' || p.type === 'park' || p.type === 'square') && SOMBRE.test(p.id + ' ' + p.en + ' ' + p.about))).map((p) => ({ x: p.x, z: p.z, r: clamp(p.r + 12, 25, 420) })); }
    for (const s of this.sombre) if (Math.abs(s.x - x) < s.r && Math.hypot(s.x - x, s.z - z) < s.r) return true; return false;
  }
  dist2(p: { x: number; z: number }) { const f = this.ctx.focus, dx = p.x - f.x, dz = p.z - f.z; return dx * dx + dz * dz; }
  /** may somebody pop in or out here unnoticed? */
  hidden(x: number, y: number, z: number): boolean {
    const c = this.ctx.camera; S.center.set(x, y + 0.9, z); S.radius = 1.2; if (!FR.intersectsSphere(S)) return Math.hypot(x - c.position.x, z - c.position.z) > 14;
    const d = c.position.distanceTo(S.center); if (d > 170) return true; if (d < 22) return false;
    V.copy(S.center).sub(c.position).normalize(); W3.copy(c.position); const h = this.ctx.collision.raycast(W3, V, d - 1); return !!h;
  }

  // ───────────────────────────────────────── ambient
  private cell(cx: number, cz: number): Cell {
    const k = cx + '_' + cz; let c = this.cells.get(k); if (c) return c; const w = this.roads!.walk, x = (cx + 0.5) * CELL, z = (cz + 0.5) * CELL; c = { edges: [], total: 0, x, z, sombre: this.isSombre(x, z) };
    for (const id of w.edgesIn(x, z, CELL * 0.72)) {
      const e = w.edge(id); if (e.kind === 'crossing' || e.kind === 'corner' || e.length < 3 || this.bake.isBlocked(id)) continue; along(e.pts, e.length / 2, q); if (Math.floor(q.x / CELL) !== cx || Math.floor(q.z / CELL) !== cz) continue;
      if (this.bake.isProm(id)) e.prom = true; else if (e.kind === 'plaza' && e.width >= 6.9 && !this.bake.has(e) && !e.prom) { e.prom = true; e.width = 11; } let k2 = e.kind === 'sidewalk' ? 0.5 : e.kind === 'plaza' ? 5 : e.kind === 'footway' ? (e.width < 1.5 ? 0.15 : 0.45) : e.kind === 'steps' ? 0.6 : 0.14; if (e.width > 6) k2 *= 1.4; if (e.kind === 'sidewalk' && Math.abs(q.x + 400) < 190 && Math.abs(q.z - 2050) < 110) k2 *= 3; /* the street of the market */
      if (e.kind === 'street') { const rd = e.road >= 0 ? this.roads!.graph.edge(e.road) : null; if (rd?.cls === 'pedestrian' || rd?.cls === 'living_street') { k2 = rd.cls === 'pedestrian' ? 3 : 1.1; if (rd.cls === 'pedestrian' && !e.prom && !this.bake.has(e)) { e.prom = true; e.width = Math.max(e.width, Math.min(6.4, rd.width - 1)); } } else if (rd && rd.cls !== 'service' && rd.cls !== 'track') k2 = 0.4; }
      const L = (e.length / 100) * k2; c.edges.push({ id, w: L }); c.total += L;
    }
    this.cells.set(k, c); return c;
  }
  /** how many walkers there must be within some 125 m */
  floor(x: number, z: number) {
    const k = this.gaz?.districtAt(x, z)?.kind ?? 'soviet', h = this.hour, busy = /historic|resort|beach/.test(k), quiet = /port|industrial|village/.test(k), t = h >= 8 && h < 21 ? 1 : h >= 21 || h < 0.5 ? 0.55 : h >= 6.5 ? 0.45 : 0.18; if (this.isSombre(x, z)) return Math.round(14 * (t > 0.9 ? 1 : t * 0.4));
    return Math.max(2, Math.round((busy ? 34 : quiet ? 7 : 22) * t));
  }
  private want(c: Cell) { if (c.sombre) return Math.min(3, density(this.gaz, c.x, c.z, this.hour).n * c.total * 0.2); return density(this.gaz, c.x, c.z, this.hour).n * c.total * this.ctx.settings.density; }
  /** one more passer-by (or a couple, a family) in a cell; false = found no good place */
  private walkerIn(c: Cell, any: boolean): boolean {
    if (!c.edges.length) return false; const r = this.rng; let t = r() * c.total, e = c.edges[0]; for (const k of c.edges) { t -= k.w; if (t <= 0) { e = k; break; } }
    const net = this.street!, ed = net.edge(e.id), s = r() * ed.length; along(ed.pts, s, q); const x = q.x, z = q.z, d = Math.sqrt(this.dist2(q)); if (d > this.R || this.banned(x, z) || this.mover.full(e.id, ed) || this.mover.offLevel(e.id, ed, d * d)) return false; for (const o of this.people) if (Math.abs(o.x - x) < 2.2 && Math.abs(o.z - z) < 2.2) return false; const rg = this.bake.at(ed, s, RG); if (rg && (rg.road || rg.shut)) return false;
    const lv = levelOf(ed, s, x, z, (a, b) => this.ctx.collision.groundAt(a, b)), y = Number.isNaN(lv) ? this.ctx.terrain.heightAt(x, z) : lv; if (this.ctx.terrain.waterAt(x, z) && !ed.ys) return false;
    if (!any && !this.hidden(x, y, z)) return false;
    let f = this.fields.get(net, e.id); if (!f && (d < 110 || !any)) f = this.fields.now(net, e.id); if (f && !f.mask[Math.min(f.n - 1, Math.round(s))]) return false;
    const di = this.gaz?.districtAt(x, z), arch = pickArchetype(r, di?.kind ?? 'soviet', this.hour, isMarket(x, z)); this.mover.load.set(e.id, (this.mover.load.get(e.id) ?? 0) + 1); this.walker(arch, e.id, s, r() < 0.5 ? 1 : -1, f ? f.y[Math.min(f.n - 1, Math.round(s))] : y, di?.kind ?? 'soviet'); return true;
  }
  walker(arch: string, edge: number, s: number, dir: 1 | -1, y: number, kind = 'historic_center', net: Net = this.street!): Person {
    const r = this.rng, e = net.edge(edge); along(e.pts, s, q); const raw = this.make(arch, rngFor('amb', arch, ri(r, 0, 47))), spec = raw.props.some((k) => k.part === 'newspaper') ? { ...raw, props: raw.props.filter((k) => k.part !== 'newspaper') } : raw, p = this.add(spec, q.x, y, q.z, heading(q.tx * dir, q.tz * dir), spec.style.walk, 'ambient');
    p.pref = clamp(0.35 + (r() + r() - 1) * 1.1, -0.95, 0.95); if (e.kind === 'street' && !e.prom) p.pref = r() < 0.5 ? 0.95 : -0.95;
    this.gait(p, r); this.mover.start(p, net, edge, s, dir); along(e.pts, p.s, q); p.x = q.x - q.tz * p.lane; p.z = q.z + q.tx * p.lane; p.body.place(p.x, p.y, p.z, p.yaw); p.body.move(p.v, p.walkClip); p.pauseIn = rr(r, 6, 70);
    // company
    const mate = (a: string, side: number) => { const m = this.add(this.make(a, rngFor('mate', a, ri(r, 0, 31))), p.x - q.tz * side * 0.66 * dir, y, p.z + q.tx * side * 0.66 * dir, headingOf(p.yaw), 'walk', 'ambient', p.spec); m.leader = p; m.side = side; m.mode = 'follow'; m.v = p.v; m.body.move(p.v); p.mates.push(m); return m; };
    const u = r(), sd = r() < 0.5 ? 1 : -1, eve = this.hour > 17.5 || this.hour < 2;
    if ((arch === 'mother' && !spec.props.some((w) => w.part === 'stroller') && u < 0.85) || ((arch === 'matron' || arch === 'dedushka') && u < 0.16)) { mate('child', sd); p.v = Math.min(p.v, 1.0); if (u < 0.2) mate('child', -sd); }
    else if ((arch === 'woman' || arch === 'student' || arch === 'tourist') && u < (eve ? 0.5 : 0.3)) { mate(u < 0.22 ? 'man' : u < 0.36 ? 'woman' : arch, sd); p.v *= 0.86; }
    else if ((arch === 'teen' || arch === 'schoolchild') && u < 0.7) { mate(arch, sd); if (u < 0.3) mate(arch, -sd); }
    else if ((arch === 'babushka' || arch === 'office_woman') && u < 0.28) mate(arch, sd); else if ((arch === 'sailor' || arch === 'police') && u < 0.95) mate(arch, sd); else if (arch === 'gopnik' && u < 0.75) { mate('gopnik', sd); if (u < 0.35) mate('gopnik', -sd); }
    else if ((arch === 'beachgoer' || arch === 'uncle') && u < 0.35) mate(arch === 'uncle' ? 'matron' : 'beachgoer', sd);
    void kind; return p;
  }
  /** how fast, and with what in the hands */
  gait(p: Person, r: Rng) {
    const a = p.arch, natural = this.ch.clips[p.spec.style.walk]?.speed || 1.2; p.v = clamp(natural * rr(r, 0.86, 1.12), 0.55, 1.75); if (a === 'jogger') p.v = rr(r, 2.4, 2.9); if (a === 'cyclist') p.v = rr(r, 3.0, 4.0);
    if (a === 'cyclist') p.walkClip = 'cycle'; else if (!p.spec.props.length && !/babushka|dedushka|child|jogger|police|sailor/.test(a)) { const u = r(); if (u < 0.10) p.walkClip = 'walkPhone'; else if (u < 0.16) p.walkClip = 'walkTalkPhone'; else if (u < 0.21 && /man|uncle|gopnik|worker/.test(a) && a !== 'woman') p.walkClip = 'walkSmoke'; if (p.walkClip === 'walkPhone') { p.v *= 0.85; } const part = p.walkClip === 'walkPhone' ? 'phone' : p.walkClip === 'walkTalkPhone' ? 'phone_talk' : p.walkClip === 'walkSmoke' ? 'cigarette' : ''; if (part) (p.spec.props as { part: string }[]).push({ part }); }
  }
  private bias(p: Person, x: number, z: number) { if (p.goal) return 1; const f = this.ctx.focus, d = Math.hypot(x - f.x, z - f.z); return d > this.R ? 0.25 : 1; }
  private atNode(p: Person, node: number): boolean {
    if (!p.net!.street || p.origin === 'api') return false; const ids = p.net!.edgesAt(node); if (ids.length > 1 && !p.leaving) return false;
    if (p.d2 > 70 * 70 || this.hidden(p.x, p.y, p.z)) { this.vanish(p); return true; } return false;
  }
  vanish(p: Person) { for (const m of [...p.mates]) this.remove(m); this.remove(p); }

  private populate() {
    const w = this.roads?.walk; if (!w || !this.gaz || !this.ctx.terrain.ready || this.noAmbient || !this.bake.ready) return; if (!this.street) this.bake.fits(w.edgeCount);
    this.street ??= { street: true, edge: (i) => w.edge(i), edgesAt: (n) => w.edgesAt(n) };
    const f = this.ctx.focus, R = this.R, first = !this.filled, c0 = Math.floor((f.x - R) / CELL), c1 = Math.floor((f.x + R) / CELL), r0 = Math.floor((f.z - R) / CELL), r1 = Math.floor((f.z + R) / CELL), cap = Math.round(620 * this.ctx.settings.density);
    this.counts.clear(); const load = this.mover.load; load.clear(); let amb = 0; for (const p of this.people) if (p.origin === 'ambient') { amb++; const on = p.leader ? p.leader.edge : p.edge; if (on >= 0) load.set(on, (load.get(on) ?? 0) + 1); const k = Math.floor(p.x / CELL) + '_' + Math.floor(p.z / CELL); this.counts.set(k, (this.counts.get(k) ?? 0) + 1); }
    const list: { c: Cell; k: string; want: number; d: number }[] = []; let sum = 0;
    for (let cz = r0; cz <= r1; cz++) for (let cx = c0; cx <= c1; cx++) { const x = (cx + 0.5) * CELL, z = (cz + 0.5) * CELL, d = Math.hypot(x - f.x, z - f.z); if (d > R) continue; const c = this.cell(cx, cz), want = this.want(c); sum += want; list.push({ c, k: cx + '_' + cz, want, d }); }
    // a floor near the player whatever the district, the hour or the density setting say
    let near = 0, can = 0; for (const l of list) if (l.d < 125 && l.c.total > 0) { near += l.want; can += l.c.total; } const least = this.floor(f.x, f.z); if (can > 0 && near < least) { for (const l of list) if (l.d < 125 && l.c.total > 0) { const w = near > 0 ? l.want * (least / near) * 0.5 + (least * l.c.total / can) * 0.5 : (least * l.c.total) / can; sum += w - l.want; l.want = w; } }
    const k = sum > cap ? cap / sum : 1; let budget = first ? 100000 : 5; const t0 = performance.now(); list.sort((a, b) => a.d - b.d);
    // too many (cells round up, or the quality tier just went down): the farthest go first, where nobody looks
    if (!first && amb > cap * 1.05) { let n = Math.min(40, amb - cap); for (let i = list.length - 1; i >= 0 && n > 0 && list[i].d > 110; i--) for (const p of [...this.people]) { if (n <= 0) break; if (p.origin === 'ambient' && !p.leader && Math.floor(p.x / CELL) + '_' + Math.floor(p.z / CELL) === list[i].k && (p.d2 > 24000 || this.hidden(p.x, p.y, p.z))) { n -= 1 + p.mates.length; this.vanish(p); } } }
    for (const l of list) {
      if (!first && amb >= cap && l.d > 125) break;
      const have = this.counts.get(l.k) ?? 0, want = l.want * k; let miss = Math.floor(want - have + (first ? this.rng() : 0.4));
      for (let tries = 0; miss > 0 && budget > 0 && tries < miss * 3 + 4; tries++) { const n0 = this.people.length; if (this.walkerIn(l.c, first)) { miss -= this.people.length - n0; budget--; } if (!first && performance.now() - t0 > 1.2) return; }
      if (!first && have > want * 1.7 + 3) { let n = Math.ceil(have - want * 1.4); for (const p of this.people) { if (n <= 0) break; if (p.origin === 'ambient' && !p.leader && !p.leaving && Math.floor(p.x / CELL) + '_' + Math.floor(p.z / CELL) === l.k) { p.leaving = true; n--; } } }
    }
    this.filled = true; if (this.cells.size > 900) this.cells.clear(); void amb;
  }

  // ───────────────────────────────────────── standing, sitting, working
  stay(p: Person, list: Step[], o: { seat?: number; face?: number; for?: number; then?: () => void; clipPhase?: number } = {}) { p.mode = 'stay'; p.kerb = null; p.list = list.length ? list : [[p.spec.style.idle, 8, 20]]; p.li = Math.floor(this.rng() * p.list.length); const s = p.list[p.li]; p.hold = rr(this.rng, s[1], s[2]) * rr(this.rng, 0.3, 1); p.lt = 0; p.seat = o.seat ?? 0; if (o.face !== undefined) p.face = o.face; p.until = o.for ?? Infinity; p.after = o.then ?? null; p.body.play(s[0], 0.45, this.rng()); }
  private standing(p: Person, dt: number) {
    if (p.kerb) { this.mover.kerb(p, dt); } if (p.d2 < 100 && !p.seat && !p.fixedY && p.origin !== 'api' && p.origin !== 'scene') this.mover.yieldTo(p, dt);
    p.lt += dt; p.until -= dt; if (p.until <= 0 && p.after) { const a = p.after; p.after = null; p.until = Infinity; a(); return; }
    if (p.lt > p.hold && p.list.length) { p.lt = 0; if (p.list.length > 1) { let i = Math.floor(this.rng() * p.list.length); if (i === p.li) i = (i + 1) % p.list.length; p.li = i; } const s = p.list[p.li]; p.hold = rr(this.rng, s[1], s[2]); if (p.busyTalk <= 0) p.body.play(s[0], 0.5); }
    if (p.busyTalk > 0) { p.busyTalk -= dt; if (p.busyTalk <= 0) { const s = p.list[p.li]; if (s) p.body.play(s[0], 0.5); } }
    if (Math.abs(wrap(p.face - p.yaw)) > 0.01 && p.d2 < 40000) { this.mover.turn(p, p.face, dt, 3.5); p.body.place(p.x, p.y, p.z, p.yaw); }
    if (!p.fixedY && p.d2 < 10000 && (this.ctx.frame + p.id) % 40 === 0) { const y = this.ctx.collision.groundAt(p.x, p.z, p.y + 0.5, 0.6); if (Math.abs(y - p.y) > 0.004 && Math.abs(y - p.y) < 3) { p.y = y; p.body.place(p.x, p.y, p.z, p.yaw); } }
    // the tree, the stall or the bed may have come after us
    if (p.d2 < 10000 && !p.seat && !p.fixedY && p.origin !== 'api') { if ((this.ctx.frame + p.id) % 45 === 0) { p.pinned = false; if (!/^(lean|sit|sun|sleep)/.test(p.body.clip)) for (const o of this.mover.solids(p)) if ((o.tag === 'fence' || !(o.tag && LEAN.test(o.tag))) && touches(o, p.x, p.z, 0.22)) p.pinned = true; } if (p.pinned) { if (this.mover.unhit(p, dt, 0.7) < 0.03) p.pinned = false; p.body.place(p.x, p.y, p.z, p.yaw); } }
    p.speed = 0;
  }
  /** back onto the pavement */
  leave(p: Person) {
    const w = this.roads?.walk, n = w?.nearest(p.x, p.z, 60); p.scene = null; if (!n || !this.street) { p.leaving = true; if (this.hidden(p.x, p.y, p.z)) this.remove(p); else this.stay(p, [[p.spec.style.idle, 5, 9]], { for: 6, then: () => this.leave(p) }); return; }
    if (p.origin === 'spot' || p.origin === 'scene') p.origin = 'ambient'; p.seat = 0; p.fixedY = false; const st = this.street; this.walkTo(p, n.x, n.z, () => { this.gaitOnce(p); this.mover.start(p, st, n.edge.id, n.s, this.rng() < 0.5 ? 1 : -1); });
  }
  private gaitOnce(p: Person) { if (p.v < 0.3 || p.v > 4) p.v = 1.2; p.pauseIn = rr(this.rng, 25, 90); }
  walkTo(p: Person, x: number, z: number, then: () => void) { p.mode = 'goto'; p.kerb = null; p.gx = x; p.gz = z; p.gt = 0; p.push = 0; p.then = then; }

  // ───────────────────────────────────────── the frame
  update(dt: number) {
    const t0 = performance.now(), ctx = this.ctx, cam = ctx.camera, m = this.mover; this.tick += dt;
    cam.updateMatrixWorld(); PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); FR.setFromProjectionMatrix(PM, cam.coordinateSystem, cam.reversedDepth);
    const f = ctx.focus; if (Math.hypot(f.x - this.lastF.x, f.z - this.lastF.z) > 160) { for (const p of [...this.people]) if (p.origin === 'ambient') this.remove(p); this.filled = false; this.tick = 9; this.jumpAt = ctx.elapsed; this.onJump?.(); } this.lastF.copy(f);
    const foot = !ctx.debug.freeCam && ctx.player.mode !== 'cutscene'; const S0 = m.sight; S0.until = m.car.until = -1; const veh = foot && ctx.player.mode === 'vehicle' && m.pvx * m.pvx + m.pvz * m.pvz < 9; if (veh) { const a = (ctx.player.heading * Math.PI) / 180, x = ctx.player.position.x, z = ctx.player.position.z, K = m.car; K.ax = x + Math.sin(a) * 1.3; K.az = z - Math.cos(a) * 1.3; K.bx = x - Math.sin(a) * 1.3; K.bz = z + Math.cos(a) * 1.3; K.until = ctx.elapsed + 1; } if (foot && (veh || ctx.player.mode === 'foot')) { const c = cam.position, P = ctx.player.position, d = Math.hypot(c.x - P.x, c.z - P.z); if (d > 0.3 && d < 9) { S0.ax = c.x; S0.az = c.z; S0.bx = P.x; S0.bz = P.z; S0.until = ctx.elapsed + 1; } } if (foot) { m.px = ctx.player.position.x; m.pz = ctx.player.position.z; m.pvx = ctx.player.velocity.x; m.pvz = ctx.player.velocity.z; m.pfoot = ctx.player.mode === 'foot'; } else { m.px = m.pz = 1e9; }
    this.mingle(); if (this.tick > (this.filled ? 0.45 : 0.1)) { this.tick = 0; this.populate(); }
    this.fields.work(this.filled ? 0.45 : 3);
    // distances, tiers: an eighth of the crowd per frame
    const P = this.people, SL = 8, R2 = Math.pow(this.R + 55, 2); this.slice = (this.slice + 1) % SL; const cap = HERO_CAP[ctx.settings.quality] ?? 5, rH = 6.5; let walkers = 0, heroes = 0;
    // the nearest get the good bodies: a figure right before the camera never waits for one further off
    if (this.heroes >= cap && cap) { let far: Person | null = null, close: Person | null = null; for (const p of P) { if (p.body.isHero) { if (!far || p.d2 > far.d2) far = p; } else if (p.d2 < 49 && p.vis && !p.body.busy && (!close || p.d2 < close.d2)) close = p; } if (far && close && far.d2 > close.d2 * 1.6 + 1) { far.body.demote(); close.body.promote(); } }
    for (let i = this.slice; i < P.length; i += SL) {
      const p = P[i]; p.d2 = this.dist2(p); S.center.set(p.x, p.y + 0.9, p.z); S.radius = 1.6; p.vis = FR.intersectsSphere(S);
      if (p.origin === 'ambient') { if (p.d2 > R2 || (p.leaving && !p.leader && p.d2 > 900 && this.hidden(p.x, p.y, p.z))) { if (p.leader) continue; this.vanish(p); continue; } if (p.net && p.edge >= 0 && p.d2 < 20000 && p.mode === 'walk') { const d = Math.sqrt(p.d2); this.fields.want(p.net, p.edge, d, d < 40 ? 25 : 60); } }
      const d = Math.sqrt(p.d2), near = d < rH && (p.vis || d < 5); if (near && !p.body.isHero && this.heroes < cap) { if (!p.body.busy) { p.body.promote(); this.heroes++; } } else if (p.body.isHero && (d > rH + 2.5 || (!p.vis && d > 5))) p.body.demote();
      if (p.d2 < 400 && p.mode === 'stay' && p.origin === 'ambient' && !p.kerb && p.after && m.kept(p.x, p.z)) p.until = 0;
      if (d < 45 && !p.dyn) { p.dyn = { x: p.x, z: p.z, r: 0.26, y0: p.y, y1: p.y + p.spec.height, tag: 'person', ref: p, solid: p.solid }; ctx.collision.addDynamic(p.dyn); } else if (d > 52 && p.dyn) { ctx.collision.removeDynamic(p.dyn); p.dyn = null; }
    }
    if (ctx.frame & 1) { m.near.clear(); for (let i = 0; i < P.length; i++) if (P[i].d2 < 4900) m.near.add(P[i]); }
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; if (!p) continue; if (p.body.isHero || p.body.busy) heroes++; if (p.mode !== 'stay') walkers++;
      // far people move every 2nd / 4th frame
      const every = p.d2 < 3600 ? 1 : p.d2 < 19600 ? 2 : 4; p.acc += dt; if (every > 1 && (ctx.frame + p.id) % every) continue; const h = Math.min(0.4, p.acc); p.acc = 0;
      if (p.mode === 'walk') { m.walk(p, h); if (p.alive && p.origin === 'ambient') this.think(p, h); } else if (p.mode === 'follow') m.follow(p, h); else if (p.mode === 'goto') m.go(p, h); else this.standing(p, h);
      if (!p.alive) continue; if (p.dyn) { p.dyn.x = p.x; p.dyn.z = p.z; p.dyn.y0 = p.y; p.dyn.y1 = p.y + p.spec.height * (p.seat ? 0.75 : 1); }
      if (p.body.isHero) { if (p.watch === 'player' && foot) { V.copy(ctx.player.position); V.y += ctx.player.mode === 'foot' ? 1.6 : 1.1; const dd = V.distanceToSquared(W3.set(p.x, p.y + 1.4, p.z)); p.body.look(dd < 196 ? V : null); } else if (p.watch && p.watch !== 'player') p.body.look(p.watch); else p.body.look(null); }
      p.body.update(h);
    }
    this.heroes = heroes; const st = this.stats; st.total = P.length; st.walkers = walkers; st.staying = P.length - walkers; st.heroes = heroes; st.ms = st.ms * 0.95 + (performance.now() - t0) * 0.05;
  }

  /** small decisions of somebody walking by */
  private think(p: Person, dt: number) {
    p.pauseIn -= dt; if (p.pauseIn > 0 || p.d2 > 14000) return; p.pauseIn = rr(this.rng, 25, 110); if (this.mover.onCarriageway(p) || p.d2 > 4900 || [p, ...p.mates].some((o) => !this.mover.roomy(o.x, o.z, 0.62, o, p)) || /jogger|cyclist|police/.test(p.arch) || p.net!.edge(p.edge).kind === 'crossing' || p.net!.edge(p.edge).kind === 'steps') return;
    const e = p.net!.edge(p.edge), r = this.rng, u = r(), len = rr(r, 7, 22), back = () => { p.mode = 'walk'; for (const m of p.mates) if (m.alive) m.mode = 'follow'; };
    if (p.d2 < 14 * 14 && u < 0.3) return; for (const o of [p, ...p.mates]) { const z = this.roads?.surfaceAt(o.x, o.z).zone; if (z === 'carriageway' || z === 'tracks') { p.pauseIn = 3; return; } }
    if (p.mates.length) { // stop to talk: face each other
      const m = p.mates[0]; if (!m.alive || m.spec.age === 'child') return; const a = Math.atan2(m.x - p.x, m.z - p.z), t1: Step[] = [['talk', 5, 9], ['listen', 4, 8], ['laugh', 3, 4]], t2: Step[] = [['listen', 4, 8], ['talkCalm', 5, 9], ['shrug', 3, 3.4]];
      this.stay(p, t1, { face: a, for: len, then: back }); this.stay(m, t2, { face: a + Math.PI }); for (const o of p.mates.slice(1)) if (o.alive) this.stay(o, [['idleLook', 5, 9], ['listen', 4, 8]], { face: Math.atan2((p.x + m.x) / 2 - o.x, (p.z + m.z) / 2 - o.z) }); return;
    }
    along(e.pts, p.s, q); let face = p.yaw, list: Step[];
    if (e.road >= 0 && u < 0.45) { // look at a shop window: turn away from the road
      const rd = this.roads?.graph.edge(e.road); if (rd) { let bx = 0, bz = 0, bd = 1e9; for (let i = 0; i < rd.pts.length; i += 2) { const d = Math.hypot(rd.pts[i] - p.x, rd.pts[i + 1] - p.z); if (d < bd) { bd = d; bx = rd.pts[i]; bz = rd.pts[i + 1]; } } const side = (bx - q.x) * -q.tz + (bz - q.z) * q.tx > 0 ? -1 : 1; face = Math.atan2(-q.tz * side, q.tx * side); } list = [['idleBehind', 5, 10], ['idleLook', 5, 9]];
    } else if (p.arch === 'tourist') list = p.spec.props.some((w) => w.part === 'phone') || u < 0.8 ? [['takePhoto', 5, 9], ['idleLook', 4, 7], ['point', 3, 3.4]] : [['selfie', 4, 6]]; else if (/babushka|dedushka/.test(p.arch)) list = [[p.spec.style.idle, 6, 12]]; else if (p.walkClip === 'walkSmoke') list = [['smoke', 8, 16]]; else list = [['idleLook', 6, 12], [p.spec.style.idle, 6, 12]];
    this.stay(p, list, { face, for: len, then: back });
  }
  static yawOf = yawOf; static inHours = inHours;
}
