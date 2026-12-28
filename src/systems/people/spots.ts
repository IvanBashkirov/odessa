// People who belong to a place in the data: benches, kiosks, stops, playgrounds, domino tables, arches, piers.
import type { PropsApi, SitSpot, Stop, VendorSpot } from '@/systems/props/api';
import type { BuildingsApi } from '@/systems/buildings/api';
import { fetchJson } from '@/core/net';
import { pick, rand01, rngFor, hashStr, type Rng } from '@/shared/rng';
import type { Person } from './person';
import { dress, type Scenes, steps, touches } from './scenes';
import { Vector3 } from 'three';
import type { Place } from './places';
import type { Range } from './bake';
import { along, type Pt } from './geo';
import { atHour } from './mix';
import { local, rr, within, yawOf } from './util';
import type { World } from './world';

const RG: Range = { lo: 0, hi: 0, road: false, shut: false }, PT: Pt = { x: 0, z: 0, tx: 1, tz: 0 }, EYE = new Vector3(), DIR = new Vector3();
const YARD = /khrushchyovka|panel|stalinist|moldavanka|old_suburb|modern|private/;
export interface Slot { id: string; x: number; z: number; people: Person[]; hours?: [number, number]; live: boolean; gone: (() => void)[] }
export class Spots {
  /** spots published by other layers (places.ts) */
  places: Place[] = [];
  private slots = new Map<string, Slot>(); private t = 9; private t2 = -1; private first = true; private phase = 0; private edges = new Set<number>(); private vendorsBusy = new Map<string, number>();
  constructor(private w: World, private scenes: Scenes) {
    void w.ctx.busy.track(fetchJson<{ passages: { osmId: number; width: number; pts: number[] }[] }>('/data/roads/passages.json').then((d) => { for (const p of d?.passages ?? []) this.arch(p); })).catch(() => {});
    void fetchJson<{ piers: { id: string; top: number; fishers: number[][]; jump: number[][] }[] }>('/data/beach/spots/piers.json').then((d) => { for (const p of d?.piers ?? []) this.piers.push(p); }).catch(() => {});
  }
  private piers: { id: string; top: number; fishers: number[][]; jump: number[][] }[] = [];
  private get props() { return this.w.ctx.use<PropsApi>('props'); }
  private kind(x: number, z: number) { return this.w.gaz?.districtAt(x, z)?.kind ?? 'soviet'; }
  private get R() { return 125 * Math.max(0.6, Math.min(1.15, this.w.ctx.settings.viewScale)); }

  /** lads in a carriage arch: in a row along one wall, so that you can still get past them */
  private arches: { id: string; x: number; z: number; h: number; w: number; u: number }[] = [];
  private arch(p: { osmId: number; width: number; pts: number[] }) { const n = p.pts.length, i = Math.floor(n / 4) * 2, k = Math.min(n - 4, Math.max(0, i - (i >= n - 2 ? 2 : 0))), ax = p.pts[k], az = p.pts[k + 1], bx = p.pts[k + 2], bz = p.pts[k + 3], x = (ax + bx) / 2, z = (az + bz) / 2; if (p.width < 2.4) return; const hd = (Math.atan2(bx - ax, -(bz - az)) * 180) / Math.PI + 90, q = local(x, z, hd, 0, -(p.width / 2 - 0.85)); this.arches.push({ id: 'arch' + p.osmId, x: q.x, z: q.z, h: hd, w: p.width, u: rand01(p.osmId, 5) }); }
  private archSites() { if (this.w.ctx.use('courtyards')) return; const f = this.w.ctx.focus; for (let i = this.arches.length - 1; i >= 0; i--) { const a = this.arches[i]; if (Math.abs(a.x - f.x) > 260 || Math.abs(a.z - f.z) > 260) continue; this.arches.splice(i, 1); const k = this.kind(a.x, a.z), p = k === 'moldavanka' || k === 'old_suburb' ? 0.3 : k === 'historic_center' ? 0.14 : 0.16; if (a.u < p) this.scenes.site({ id: a.id, kind: 'gopniki', x: a.x, z: a.z, h: a.h, snap: 3, drive: true }); else if (a.u > 0.9) this.scenes.site({ id: a.id, kind: 'neighbours', x: a.x + 3, z: a.z + 3, h: a.h + 90, snap: 9 }); } }

  // ───────────────────────────────────────── helpers
  put(slot: Slot, arch: string, clips: string[], x: number, z: number, h: number, seed: string, o: { y?: number; seat?: number; group?: string | null; fixed?: boolean; tag?: string; watch?: boolean; ref?: number; props?: string[] } = {}): Person {
    const w = this.w, d = dress(w, arch, rngFor(seed), clips); if (o.props) d.spec.props = o.props.map((part) => ({ part })) as typeof d.spec.props; let y = o.y ?? w.ctx.collision.groundAt(x, z, o.ref, 0.5), full = false; if (o.seat) full = w.people.some((q) => q.seat > 0 && Math.abs(q.x - x) < 0.42 && Math.abs(q.z - z) < 0.42 && Math.abs(q.y - y) < 1); else { const at = this.outOfHouse(x, z, y) ?? w.stand(x, z, y); if (!at || (at.x === x && at.z === z && this.inHouse(x, z, y))) full = true; else if (at.x !== x || at.z !== z) { x = at.x; z = at.z; if (o.y === undefined) y = w.ctx.collision.groundAt(x, z, o.ref, 0.5); } }
    const p = w.add(d.spec, x, y, z, h, d.clips[0], 'spot'); p.fixedY = !!o.fixed; p.scene = slot; p.group = o.group === undefined ? null : o.group; p.tag = o.tag ?? ''; p.solid = true; if (o.watch) p.watch = 'player';
    w.stay(p, steps(w, d.clips), { seat: o.seat }); slot.people.push(p); p.onGone = () => { const i = slot.people.indexOf(p); if (i >= 0) slot.people.splice(i, 1); }; /* no room: nobody */ if (full) w.remove(p); return p;
  }
  private sitter(slot: Slot, s: SitSpot, arch: string, clips: string[], seed: string, group: string | null, watch = false) { const q = local(s.x, s.z, s.heading, 0, 0.27), p = this.put(slot, arch, clips, q.x, q.z, s.heading, seed, { y: s.y - 0.45, fixed: true, seat: 0.45, group, watch }); if (!p.alive) return p; s.taken = p; const g = p.onGone; p.onGone = () => { s.taken = undefined; g?.(); }; p.tag = 'sit'; return p; }
  private open(id: string, x: number, z: number, hours?: [number, number]): Slot | null { if (this.slots.has(id)) return null; const s: Slot = { id, x, z, people: [], hours, live: true, gone: [] }; this.slots.set(id, s); return s; }
  private clear(x: number, z: number, y: number, R = 0.28) { let ok = true; this.w.ctx.collision.query(x, z, R, (o) => { if ('kind' in o ? o.y1 > y + 0.4 && o.y0 < y + 1.6 && touches(o, x, z, R) : o.solid && o.tag !== 'player' && Math.hypot(o.x - x, o.z - z) < R + o.r) ok = false; }); return ok; }
  /** how often the building test below has moved or dropped somebody, and how long the first fill waited for the walls */
  readonly houses = { moved: 0, dropped: 0, held: 0, swept: 0, puts: 0, log: [] as string[] };
  /** inside the footprint of a house (yards are holes in it; a house with a carriage arch registers walls instead, so the arch stays open). Asked once per placement */
  inHouse(x: number, z: number, y: number) { let hit = false; this.w.ctx.collision.query(x, z, 0.05, (o) => { if ('kind' in o && o.tag === 'building' && o.y1 > y + 0.3 && o.y0 < y + 1.5 && touches(o, x, z, 0)) hit = true; }); return hit; }
  /** open ground for loiterers without a way beside them: no wall within 2.5 m to stand at with their noses */
  private open2(x: number, z: number) { const y = this.w.ctx.collision.groundAt(x, z); let ok = true; this.w.ctx.collision.query(x, z, 2.5, (o) => { if ('kind' in o && o.kind !== 'circle' && o.y1 > y + 1.2 && o.y0 < y + 2.5 && touches(o, x, z, 2.5)) ok = false; }); return ok; }
  /** null = not in a house, or no clear ground within 2 m */
  private outOfHouse(x: number, z: number, y: number, me?: Person) {
    this.houses.puts++; if (!this.inHouse(x, z, y)) return null; const c = this.w.ctx.collision;
    for (let r = 0.25; r <= 2.01; r += 0.25) for (let k = 0; k < 16; k++) { const a = x + Math.sin(k * 0.3927) * r, b = z + Math.cos(k * 0.3927) * r; if (!this.clear(a, b, y, 0.3) || !this.dry(a, b) || Math.abs(c.groundAt(a, b, y + 0.4, 0.4) - y) > 0.4) continue; const at = this.w.stand(a, b, y, (p) => p === me, 0.3); if (at && !this.inHouse(at.x, at.z, y)) { this.houses.moved++; return at; } }
    this.houses.dropped++; return null;
  }
  /** once per arrival, when everything has loaded: walls that came after somebody was placed */
  private sweep() { for (const s of this.slots.values()) for (const p of [...s.people]) { if (p.seat || p.fixedY || p.mode !== 'stay' || !this.inHouse(p.x, p.z, p.y)) continue; this.houses.swept++; if (this.houses.log.length < 24) this.houses.log.push(`${s.id} ${p.arch} ${p.x.toFixed(1)} ${p.z.toFixed(1)} ${(this.w.ctx.elapsed - this.w.jumpAt).toFixed(0)}s`); const at = this.outOfHouse(p.x, p.z, p.y, p); if (!at) { this.w.remove(p); continue; } p.x = at.x; p.z = at.z; p.body.place(p.x, p.y, p.z, p.yaw); } }
  /** nobody is placed before the walls of the neighbourhood stand; where the town ends there are none to wait for */
  private walled() { const w = this.w, B = w.ctx.use<BuildingsApi>('buildings'), f = w.ctx.focus, ju = w.ctx.elapsed - w.jumpAt; if (!B?.collisionReady || !this.first || ju > 12 || (ju > 5 && w.ctx.busy.count === 0)) return true; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (!B.collisionReady(f.x + i * 128, f.z + j * 128)) return false; return true; }
  private dry(x: number, z: number) { const q = this.w.roads?.surfaceAt(x, z).zone; return q !== 'carriageway' && q !== 'tracks'; }

  // ───────────────────────────────────────── benches
  private benches() {
    const w = this.w, f = w.ctx.focus, P = this.props; if (!P) return; const h = w.hour, by = new Map<string, SitSpot[]>(); for (const s of P.sitsNear(f.x, f.z, this.R)) { const l = by.get(s.prop.id); if (l) l.push(s); else by.set(s.prop.id, [s]); }
    for (const [id, l] of by) {
      if (this.slots.has('b' + id)) continue; const b = l[0].prop, r = rngFor('bench', id, Math.floor(h / 3)), k = this.kind(b.x, b.z), u = r(); if (!this.vacant(b.x, b.y, b.z)) continue; const slot = this.open('b' + id, b.x, b.z); if (!slot || w.banned(b.x, b.z)) continue; if (l.some((s) => s.taken)) continue;
      const den = w.ctx.settings.density, seat = (i: number) => l[Math.min(l.length - 1, i)], S = (i: number, a: string, c: string[], g: string | null, wt = false) => this.sitter(slot, seat(i), a, c, id + i, g, wt); const t = b.type as string; if (w.isSombre(b.x, b.z)) { if (u < 0.08) S(0, 'dedushka', ['sitElder'], null); continue; }
      if (t === 'cafe_set') { const lvl = [0, 0.1, 0.35, 0.45, 0.7, 0.3][h < 8 ? 0 : h < 10 ? 1 : h < 13 ? 2 : h < 17 ? 3 : h < 23.5 ? 4 : 5] * den; if (u > lvl) continue; const pair = r() < 0.75, a = Math.floor(r() * l.length), who = ['woman', 'man', 'tourist', 'student', 'matron', 'uncle', 'office_woman']; S(a, pick(r, who), r() < 0.5 ? ['sitDrink'] : ['sitTalk', 'sitForward'], 'cafe'); if (pair) S((a + 2) % l.length, pick(r, who), r() < 0.35 ? ['sitDrink'] : ['sitCrossed', 'sitTalk', 'sitForward'], 'cafe'); if (pair && r() < 0.3) S((a + 1) % l.length, pick(r, who), ['sitRelaxed', 'sitTalk'], 'cafe'); continue; }
      if (t === 'domino') { const on = within(h, 16.5, 23) ? 0.6 : within(h, 10, 16.5) ? 0.18 : 0; if (u > on * den) continue; const n = Math.min(l.length, r() < 0.7 ? 4 : 2); for (let i = 0; i < n; i++) S(i, pick(r, ['uncle', 'dedushka', 'uncle', 'taxi_driver', 'telnyashka']), i % 2 ? ['chess', 'sitTalk'] : ['chess', 'sitForward', 'sitTalk'], 'chess'); this.tableTop(b.x, b.y, b.z, b.heading, slot); for (const [x, z, c] of [[1.35, 0.4, 'idleBehind argue'], [-1.3, -0.6, 'idleAkimbo laugh']] as const) if (r() < 0.55) { const q = local(b.x, b.z, b.heading, x, z); if (this.clear(q.x, q.z, b.y)) this.put(slot, pick(r, ['uncle', 'dedushka']), c.split(' '), q.x, q.z, (Math.atan2(b.x - q.x, -(b.z - q.z)) * 180) / Math.PI, id + x, { group: 'chess' }); } continue; }
      if (/shelter|picnic/.test(t)) { if (u < 0.4 * den * Math.min(1, atHour([1, 0.8, 1, 0.2], h))) S(Math.floor(r() * l.length), pick(r, ['babushka', 'matron', 'student', 'woman', 'dedushka']), pick(r, [['sitPhone'], ['sitElder', 'sit'], ['sitCrossed']]), 'general'); continue; }
      const yard = YARD.test(k), gran = within(h, 8.5, 12.5) || within(h, 16.5, 22.2), night = within(h, 21, 26.5);
      if (yard) {
        if (gran && u < 0.55 * den) { const n = Math.min(l.length, r() < 0.55 ? 3 : 2); for (let i = 0; i < n; i++) S(i, i === 1 && r() < 0.3 ? 'matron' : 'babushka', [['sitElder', 'sitTalk'], ['sitTalk', 'sitElder'], ['sitElder', 'sit']][i % 3], 'bench', true); if (r() < 0.35) { const q = local(b.x, b.z, b.heading, -0.4, 1.25); if (this.clear(q.x, q.z, b.y)) this.put(slot, 'matron', ['talk', 'idleAkimbo', 'listen'], q.x, q.z, b.heading + 175, id + 's', { group: 'courtyard' }); } }
        else if (within(h, 9, 21) && u < 0.68 * den) S(1, 'dedushka', r() < 0.5 ? ['sitPaper'] : ['sitElder'], 'courtyard', true);
        else if (night && u > 0.8) { S(0, 'teen', ['sitPhone'], 'general'); S(1, 'teen', ['sitTalk', 'sitForward'], 'general'); if (r() < 0.6) S(2, r() < 0.5 ? 'gopnik' : 'teen', ['sitSeeds'], 'gopnik'); }
      } else { // boulevards, parks, squares
        const lv = Math.min(1, atHour([0.35, 0.5, 0.85, 0.4], h)) * den; if (u > lv) continue; const v = r(), eve = h > 18 || h < 3;
        if (v < (eve ? 0.4 : 0.15)) { S(0, 'man', ['sitRelaxed', 'sitTalk'], 'lovers'); S(1, 'woman', ['sitCrossed', 'sitTalk'], 'lovers'); } else if (v < 0.5) S(1, pick(r, ['intellectual', 'dedushka', 'uncle']), h < 21 ? ['sitPaper'] : ['sitElder'], 'general'); else if (v < 0.65) { S(0, 'babushka', ['sitElder', 'sitTalk'], 'bench', true); S(1, 'babushka', ['sitTalk', 'sitElder'], 'bench', true); } else if (v < 0.8) S(2, pick(r, ['student', 'woman', 'teen', 'tourist']), ['sitPhone'], 'general'); else if (v < 0.9 && h < 21) S(1, 'mother', ['sit', 'sitCrossed'], 'mothers'); else { S(0, 'student', ['sitDrink'], 'ukrainian'); S(2, 'student', ['sitTalk', 'sitForward'], 'ukrainian'); }
      }
    }
  }
  private tableTop(x: number, y: number, z: number, h: number, slot: Slot) { const t = this.scenes.things.add('dominoes', x, y + 0.765, z, yawOf(h)), p = slot.people[0]; if (!p) { t.remove(); return; } const g = p.onGone; p.onGone = () => { t.remove(); g?.(); }; }
  /** after boot nobody materialises in front of you */
  private vacant(x: number, y: number, z: number) { return this.first || this.w.hidden(x, y, z); }

  // ───────────────────────────────────────── kiosks and summer trade
  private vendors() {
    const w = this.w, f = w.ctx.focus, h = w.hour; for (const v of this.props?.vendorsNear(f.x, f.z, this.R) ?? []) {
      const id = 'v' + v.id; if (this.slots.has(id) || !this.vacant(v.x, v.y, v.z)) continue; const hrs: [number, number] = v.kind === 'coffee' ? [7, 23] : v.kind === 'shawarma' || v.kind === 'food' ? [8, 25.5] : v.kind === 'bread' || v.kind === 'press' ? [7, 20] : [8, 22]; if (!within(h, ...hrs)) continue; const slot = this.open(id, v.x, v.z, hrs)!; this.vendor(slot, v, rngFor(id)); }
  }
  private vendor(slot: Slot, v: VendorSpot, r: Rng) {
    const w = this.w, arch = v.kind === 'shawarma' ? 'chef' : v.kind === 'coffee' || v.kind === 'icecream' ? 'student' : v.kind === 'melons' ? 'uncle' : v.kind === 'fruit' || v.kind === 'corn' ? 'market_seller' : 'matron', grp = /fruit|melons|corn/.test(v.kind) ? 'pryvoz_sell' : 'cafe';
    this.put(slot, arch, v.booth ? ['serve', 'idleCrossed', 'idle'] : ['sell', 'idleAkimbo', 'idleCrossed'], v.seller.x, v.seller.z, v.seller.heading, slot.id, { y: v.seller.y, fixed: v.booth, group: grp });
    const n = Math.min(4, Math.floor(r() * (v.kind === 'kvass' ? 4.6 : /icecream|shawarma|coffee/.test(v.kind) ? 3.2 : 2.2) * Math.min(1, atHour([0.5, 0.8, 1, 0.4], w.hour)))), c = v.customer, back = (c.heading + 180) % 360;
    for (let i = 0; i < n; i++) { const q = local(c.x, c.z, back, rr(r, -0.14, 0.14) + i * 0.12, i * 0.82), y = w.ctx.collision.groundAt(q.x, q.z, v.y + 0.5, 0.4); if (Math.abs(y - v.y) > 0.6 || !this.clear(q.x, q.z, y) || !this.dry(q.x, q.z)) break; const p = this.put(slot, pick(r, ['woman', 'man', 'matron', 'uncle', 'student', 'tourist', 'teen', 'shopper']), i === 0 ? ['talkCalm', 'point', 'idle'] : pick(r, [['idlePhone'], ['idleLook'], ['idleCrossed', 'idleLook'], ['idleOneHip']]), q.x, q.z, c.heading + rr(r, -12, 12), slot.id + 'q' + i, { group: 'general' }); p.tag = 'queue'; }
  }

  // ───────────────────────────────────────── stops
  private stops() {
    const w = this.w, f = w.ctx.focus, h = w.hour; for (const s of this.props?.stopsNear(f.x, f.z, 150) ?? []) { const id = 'st' + s.id; if (this.slots.has(id) || !this.vacant(s.x, w.ctx.terrain.heightAt(s.x, s.z), s.z)) continue; const slot = this.open(id, s.x, s.z)!, r = rngFor(id, Math.floor(h)), mk = Math.hypot(s.x + 415, s.z - 2110) < 260 && h > 6 && h < 20.5; this.waiters(slot, s, Math.round((mk ? rr(r, 6, 13) : rr(r, 0.6, s.mode === 'tram' ? 7 : 5.5)) * Math.min(1, atHour([1, 0.7, 1, 0.3], h)) * w.ctx.settings.density), r); }
  }
  private waiters(slot: Slot, s: Stop, n: number, r: Rng) {
    const w = this.w, k = this.kind(s.x, s.z); for (let i = 0, t = 0; i < n && t < n * 6; t++) { const q = local(s.x, s.z, s.heading, rr(r, -5.5, 5.5), rr(r, -1.6, 0.9)), y = w.ctx.collision.groundAt(q.x, q.z, undefined, 0.4); if (!this.dry(q.x, q.z) || !this.clear(q.x, q.z, y, 0.34)) continue; i++;
      const a = pick(r, k === 'beach' || k === 'resort' ? ['beachgoer', 'tourist', 'mother', 'teen', 'matron', 'woman'] : ['woman', 'man', 'babushka', 'shopper', 'student', 'office_woman', 'uncle', 'teen', 'matron', 'schoolchild']), p = this.put(slot, a, pick(r, [['idlePhone'], ['idleLook', 'idle'], ['idleCrossed', 'idleLook'], ['idlePockets', 'idleLook'], ['idleOneHip', 'idleLook']]), q.x, q.z, s.heading + rr(r, -70, 35), slot.id + i, { group: 'general' }); p.tag = 'stop'; }
  }

  // ───────────────────────────────────────── playgrounds
  private playgrounds() {
    const w = this.w, f = w.ctx.focus, h = w.hour; for (const g of this.props?.playgroundsNear(f.x, f.z, this.R + 20) ?? []) { const id = 'pg' + g.id, y0 = w.ctx.terrain.heightAt(g.x, g.z); if (this.slots.has(id) || !this.vacant(g.x, y0, g.z)) continue; const slot = this.open(id, g.x, g.z)!, r = rngFor(id); if (rand01(hashStr(g.id), 3) < 0.4) this.scenes.site({ id: 'gop' + g.id, kind: 'gopniki', x: g.x + g.r * 0.6, z: g.z, h: r() * 360, snap: 9, hours: [[20, 26.5]] });
      const lvl = within(h, 9, 21.3) ? (h > 16 ? 1 : 0.55) : 0, n = Math.round(rr(r, 3, 8) * lvl * w.ctx.settings.density); for (let i = 0, t = 0; i < n && t < 40; t++) { const a = r() * 6.28, d = Math.sqrt(r()) * Math.max(4, g.r * 0.85), x = g.x + Math.sin(a) * d, z = g.z + Math.cos(a) * d, y = w.ctx.collision.groundAt(x, z); if (!this.clear(x, z, y, 0.3) || !this.dry(x, z) || Math.abs(y - y0) > 1.2) continue; const kid = i % 3 !== 2; i++; this.put(slot, kid ? (r() < 0.7 ? 'child' : 'schoolchild') : pick(r, ['mother', 'babushka', 'mother']), kid ? pick(r, [['jump', 'idleLook'], ['cheer', 'idleAkimbo'], ['wave', 'idleLook'], ['squat', 'idle'], ['dance']]) : ['idleCrossed', 'idleLook', 'talkCalm'], x, z, r() * 360, id + i, { group: kid ? null : 'mothers' }); }
      if (lvl > 0.9 && r() < 0.4) this.scenes.site({ id: 'kb' + g.id, kind: 'kidsball', x: g.x - g.r, z: g.z + 3, h: 0, snap: 10 }); }
  }
  // ───────────────────────────────────────── anglers and jumpers
  private pierLife() {
    const w = this.w, f = w.ctx.focus, h = w.hour, fish = within(h, 4.6, 10) ? 0.85 : within(h, 17, 23) ? 0.6 : 0.2; for (const p of this.piers) p.fishers.forEach((s, i) => { const x = s[0], z = s[1]; if (Math.abs(x - f.x) > 190 || Math.abs(z - f.z) > 190) return; const id = 'f' + p.id + '_' + i; if (this.slots.has(id) || w.ctx.collision.groundAt(x, z, p.top + 0.4, 0.4) < p.top - 0.35 || !this.vacant(x, p.top, z)) return; const slot = this.open(id, x, z)!, r = rngFor(id); if (r() > fish) return; const hd = 180 - (s[2] * 180) / Math.PI, on = (lx: number, lz: number) => { const o = local(x, z, hd, lx, lz); return w.ctx.collision.groundAt(o.x, o.z, p.top + 0.4, 0.4) > p.top - 0.35 ? o : null; }, q = on(0.7, -0.4) ?? on(-0.7, -0.4) ?? on(0.75, 0) ?? on(-0.75, -0.45) ?? on(0, -0.75); if (!q) return;
      this.put(slot, 'fisherman', r() < 0.75 ? ['fishWait'] : ['fishWait', 'fishReel'], q.x, q.z, hd, id, { ref: p.top + 0.3, group: 'fisherman' }); if (r() < 0.28) { const o = on(-1.1, -0.6) ?? on(1.5, -0.6); if (o) this.put(slot, pick(r, ['uncle', 'dedushka', 'child']), ['idleBehind', 'idleLook'], o.x, o.z, hd, id + 'k', { ref: p.top + 0.3, group: 'fisherman' }); } });
    if (within(h, 10, 20)) for (const p of this.piers) if (p.jump.length && Math.abs(p.jump[0][0] - f.x) < 170 && Math.abs(p.jump[0][1] - f.z) < 170) { const id = 'j' + p.id; if (this.slots.has(id) || w.ctx.collision.groundAt(p.jump[0][0], p.jump[0][1], p.top + 0.4, 0.4) < p.top - 0.35) continue; const slot = this.open(id, p.jump[0][0], p.jump[0][1])!, r = rngFor(id); p.jump.slice(0, 5).forEach((s, i) => { if (r() < 0.45) return; const hd = 180 - (s[2] * 180) / Math.PI, q = local(s[0], s[1], hd, 0, -0.5); this.put(slot, 'beachgoer', pick(r, [['idleAkimbo', 'laugh'], ['idleCrossed'], ['cheer', 'wave'], ['point', 'idleLook']]), q.x, q.z, hd + (r() < 0.6 ? 0 : 180), id + i, { ref: p.top + 0.3, group: 'beach_people' }); }); }
  }
  /** pavement regulars: dawn sweepers, smokers at an office door, yard neighbours */
  private pavement() {
    const w = this.w, W = w.roads?.walk, f = w.ctx.focus; if (!W) return; for (const id of W.edgesIn(f.x, f.z, 170)) { if (this.edges.has(id)) continue; this.edges.add(id); const e = W.edge(id); if (e.length < 18) continue; const u = rand01(id, 77), i = Math.floor(e.pts.length / 4) * 2, x = (e.pts[Math.max(0, i - 2)] + e.pts[i]) / 2, z = (e.pts[Math.max(1, i - 1)] + e.pts[i + 1]) / 2, k = this.kind(x, z), hd = u * 3600;
      if (e.kind === 'sidewalk') { if (u < 0.14) this.scenes.site({ id: 'sw' + id, kind: 'sweeper', x, z, h: hd % 360, snap: 2 }); else if (u > 0.975 && k === 'historic_center') this.scenes.site({ id: 'sm' + id, kind: 'smokers', x, z, h: hd % 360, snap: 4 }); } else if (!w.ctx.use('courtyards') && e.kind === 'street' && u < 0.05 && /moldavanka|historic|soviet|khrush|panel|old_/.test(k)) this.scenes.site({ id: 'nb' + id, kind: u < 0.02 ? 'jam' : 'neighbours', x, z, h: hd % 360, snap: 6 }); }
  }

  /** no block is without its people: where benches, yards and stops leave a place lifeless, a few of the usual ones stand and sit about. Not scaled by the density setting */
  private company() {
    const w = this.w, f = w.ctx.focus, h = w.hour, W = w.roads?.walk, day = within(h, 7.5, 21), eve = within(h, 21, 24.6), sad = w.isSombre(f.x, f.z), least = sad ? (day ? 3 : 0) : day ? 8 : eve ? 4 : 1; if (!W) return;
    let have = 0; for (const p of w.people) if (p.mode === 'stay' && p.d2 < 4900 && !p.kerb) have++; const t = Math.floor(h / 3); this.blocks(t, day, eve); { const ju = w.ctx.elapsed - w.jumpAt; if (this.t2 !== w.jumpAt && ju > 4 && w.ctx.busy.count === 0) { this.t2 = w.jumpAt; if (ju < 60) { const was = this.first; this.first = true; this.insight(t, day, eve, sad); this.first = was; } } } if (have >= least) return;
    const sits = (this.props?.sitsNear(f.x, f.z, 75) ?? []).filter((s) => !s.taken && !/cafe|domino/.test(s.prop.type as string)).map((s) => ({ s, u: rand01(hashStr(s.id), t) })).sort((a, b) => a.u - b.u); let made = 0;
    for (const { s, u } of sits) { if (have >= least * 0.6 || made > 2) break; if (!this.vacant(s.x, s.y, s.z) || w.banned(s.x, s.z)) continue; const slot = this.open('cs' + s.id, s.x, s.z); if (!slot) continue; const r = rngFor('company', s.id, t), a = day ? pick(r, ['babushka', 'babushka', 'dedushka', 'matron']) : pick(r, ['teen', 'student', 'uncle']); const p = this.sitter(slot, s, a, day ? (u < 0.5 ? ['sitElder', 'sitTalk'] : ['sitElder', 'sit']) : ['sitPhone'], slot.id, day ? 'bench' : 'general', day); if (p.alive) { have++; made++; } if (!this.first && made) return; }
  }
  /** each 36 m of town has somebody standing about: on the pavement, or on open ground where no way leads (a monastery yard, a lawn between houses) */
  private blocks(t: number, day: boolean, eve: boolean) {
    const w = this.w, f = w.ctx.focus, W = w.roads!.walk, B = 36, R = 195, Z = (p: Person) => { const z = w.roads!.surfaceAt(p.x, p.z).zone; return z !== 'none'; }, taken = new Set<string>(); for (const p of w.people) if (p.mode === 'stay' && !p.kerb && p.d2 < 48000 && (Z(p) || !W.edgesIn(p.x, p.z, 20).some((id) => W.edge(id).kind === 'sidewalk'))) taken.add(Math.floor(p.x / B) + '_' + Math.floor(p.z / B)); const t0 = performance.now(); let made = 0;
    for (let i = Math.floor((f.x - R) / B); i <= (f.x + R) / B; i++) for (let j = Math.floor((f.z - R) / B); j <= (f.z + R) / B; j++) {
      const cx = (i + 0.5) * B, cz = (j + 0.5) * B, u = rand01(i * 7919 + j, t + 23), key = 'cb' + i + '_' + j; if (Math.hypot(cx - f.x, cz - f.z) > R || taken.has(i + '_' + j) || this.slots.has(key)) continue; const sad = w.isSombre(cx, cz); if (u > (sad ? (day ? 0.7 : 0) : day ? 0.92 : eve ? 0.4 : 0.1)) continue;
      const E = W.edgesIn(cx, cz, 26).map((id) => ({ id, u: rand01(id, t + 11) * (W.edge(id).kind === 'sidewalk' ? 0.35 : 1) })).sort((a, b) => a.u - b.u); let n = 0, done = false;
      for (const { id, u: v } of E) {
        if (n++ > 8) break; const e = W.edge(id); if (!/^(sidewalk|footway|plaza|street)$/.test(e.kind) || e.length < 6 || w.bake.isBlocked(id)) continue; const sd = e.length * (0.25 + 0.5 * rand01(id, 5)); along(e.pts, sd, PT); if (Math.abs(PT.x - cx) > B / 2 + 4 || Math.abs(PT.z - cz) > B / 2 + 4) continue; const g = w.bake.at(e, sd, RG); if (g && (g.road || g.shut)) continue;
        let side: 1 | -1 = v < 0.5 ? 1 : -1; if (e.road >= 0) { const rp = w.roads!.graph.edge(e.road).pts; let bd = 1e9, bx = 0, bz = 0; for (let k = 0; k < rp.length; k += 2) { const d = Math.hypot(rp[k] - PT.x, rp[k + 1] - PT.z); if (d < bd) { bd = d; bx = rp[k]; bz = rp[k + 1]; } } side = (bx - PT.x) * -PT.tz + (bz - PT.z) * PT.tx > 0 ? -1 : 1; }
        const nar = g ? g.hi - g.lo < 2.2 : e.width < 3.6, walk = e.kind === 'sidewalk'; if (nar && walk && g && g.hi - g.lo < 1.1) continue; const drive = e.kind === 'street' && !e.prom, o = side * (drive ? (e.road >= 0 ? w.roads!.graph.edge(e.road).width : e.width) / 2 + 0.8 : nar && !walk ? e.width / 2 + 0.75 : Math.max(0, g ? (side > 0 ? g.hi : -g.lo) - 0.1 : e.width / 2 - 0.35)), H = ((Math.atan2(PT.tz * side, PT.tx * side) * 180) / Math.PI + 360) % 360; if (this.post(key, PT.x - PT.tz * o, PT.z + PT.tx * o, H, t, day, eve, sad, nar && walk)) { done = true; break; }
      }
      if (!done && (sad || u < 0.7) && W.edgesIn(cx, cz, 95).length) for (let k = 0; k < 5 && !done; k++) { const x = cx + (rand01(i * 31 + j, k + 40) - 0.5) * 34, z = cz + (rand01(i * 31 + j, k + 60) - 0.5) * 34; if (!w.ctx.terrain.waterAt(x, z) && this.open2(x, z)) done = this.post(key, x, z, rand01(i + j * 17, 9) * 360, t, day, eve, sad); }
      if (done) made++; if (!this.first && (made > 1 || performance.now() - t0 > 1.2)) return;
    }
  }
  /** on arrival: in every direction one looks there must be people, and most of them down the street ahead, whatever walls hide the others */
  private insight(t: number, day: boolean, eve: boolean, sad: boolean) {
    const w = this.w, f = w.ctx.focus, C = w.ctx.collision, W = w.roads!.walk, ey = C.groundAt(f.x, f.z) + 1.6; w.ctx.camera.getWorldDirection(DIR); const look = Math.atan2(DIR.x, DIR.z);
    const seen = (x: number, y: number, z: number) => { EYE.set(f.x, ey, f.z); DIR.set(x - f.x, y + 1.3 - ey, z - f.z); const l = DIR.length(); return l < 4 || !C.raycast(EYE, DIR.normalize(), l - 0.8); };
    // six wedges of 60 degrees, the first one straight ahead
    const n = [0, 0, 0, 0, 0, 0], sec = (x: number, z: number) => Math.round((((Math.atan2(x - f.x, z - f.z) - look) / (2 * Math.PI) + 2) % 1) * 6) % 6; for (const p of w.people) if (p.d2 < 4900 && p.d2 > 16) { const s = sec(p.x, p.z); if ((s > 0 || p.d2 < 2000) && seen(p.x, p.y, p.z)) n[s]++; } // straight ahead only those near enough to be made out
    const need = (s: number) => (day ? (s === 0 ? 7 : 2) : eve ? (s === 0 ? 2 : 1) : s === 0 ? 1 : 0), short = (s: number) => n[s] < need(s), ids = W.edgesIn(f.x, f.z, 62), at: { x: number; z: number; h: number; solo: boolean; k: string; u: number }[] = [];
    for (const id of ids) {
      const e = W.edge(id); if (!/^(sidewalk|footway|plaza|street)$/.test(e.kind) || e.length < 4 || w.bake.isBlocked(id) || w.mover.offLevel(id, e, 0)) continue; const drive = e.kind === 'street' && !e.prom;
      for (let s = 3; s < e.length; s += 8) { along(e.pts, s, PT); const d = Math.hypot(PT.x - f.x, PT.z - f.z); const ahead = sec(PT.x, PT.z) === 0; if (d < 9 || d > (ahead ? 44 : 58) || !short(sec(PT.x, PT.z))) continue; const g = w.bake.at(e, s, RG); if (g && (g.road || g.shut)) continue; for (const sd of [1, -1]) { const o = sd * (drive ? (e.road >= 0 ? w.roads!.graph.edge(e.road).width : e.width) / 2 + 0.8 : g ? 0 : e.width / 2 + (e.width < 3.6 ? 0.6 : -0.4)) + (g ? (sd > 0 ? g.hi - 0.1 : g.lo + 0.1) : 0); at.push({ x: PT.x - PT.tz * o, z: PT.z + PT.tx * o, h: ((Math.atan2(PT.tz * sd, PT.tx * sd) * 180) / Math.PI + 360) % 360, solo: !!g && g.hi - g.lo < 2.2, k: 'ci' + id + '_' + Math.round(s) + sd, u: rand01(id * 31 + Math.round(s), t + 71, sd + 2) + Math.max(0, d - (ahead ? 26 : 34)) * 0.02 }); } }
    }
    // no way leads there: open ground (a monastery yard, a park lawn)
    for (let s = 0; s < 6; s++) for (let k = 0; k < 14; k++) { const u = rand01(k + s * 20, t + 5, Math.round(f.x)), a = look + ((s + (rand01(k, s, Math.round(f.z)) - 0.5) * 0.9) * Math.PI) / 3, d = 12 + 38 * u, x = f.x + Math.sin(a) * d, z = f.z + Math.cos(a) * d; if (!w.ctx.terrain.waterAt(x, z) && this.open2(x, z)) at.push({ x, z, h: rand01(k, s + 90) * 360, solo: false, k: 'cg' + Math.round(x) + '_' + Math.round(z), u: 2 + u }); }
    at.sort((a, b) => a.u - b.u); const done: number[] = []; let made = 0;
    for (const c of at) { const s = sec(c.x, c.z); if (made > 16) break; if (!short(s)) continue; let close = false; for (let i = 0; i < done.length; i += 2) if (Math.hypot(done[i] - c.x, done[i + 1] - c.z) < 7) close = true; if (close || !seen(c.x, C.groundAt(c.x, c.z), c.z)) continue; const n0 = w.people.length; if (this.post(c.k, c.x, c.z, c.h, t, day, eve, sad, c.solo)) { n[s] += Math.max(1, w.people.length - n0); made++; done.push(c.x, c.z); } }
  }
  /** round the things of the yards and streets: somebody reading the board, children by the swing, a neighbour with a bucket at the pump */
  private around(day: boolean, eve: boolean) {
    const P = this.props, w = this.w, f = w.ctx.focus, c = w.ctx.collision; if (!P || !(day || eve)) return; let made = 0;
    for (const o of P.find(f.x, f.z, 120, ['notice_board', 'swing', 'seesaw', 'sandbox', 'carousel', 'pump'])) {
      const id = 'pp' + o.id; if (this.slots.has(id) || !this.vacant(o.x, o.y, o.z) || w.banned(o.x, o.z)) continue; const slot = this.open(id, o.x, o.z)!, r = rngFor(id, Math.floor(w.hour / 3)), u = r(), T = o.type as string, on = (a: string, cl: string[], lx: number, lz: number, turn: number, g: string | null) => { const q = local(o.x, o.z, o.heading, lx, lz), y = c.groundAt(q.x, q.z, o.y + 0.5, 0.5); return this.clear(q.x, q.z, y) && this.dry(q.x, q.z) ? this.put(slot, a, cl, q.x, q.z, o.heading + turn, id + lx, { group: g }) : null; };
      if (T === 'notice_board') { if (u < (day ? 0.5 : 0.08)) { on(pick(r, ['uncle', 'man', 'dedushka', 'matron']), ['idleBehind', 'idleLook'], rr(r, -0.3, 0.3), 1.0, 180, 'courtyard'); if (u < 0.14) on('babushka', ['point', 'talk', 'idleElder'], 0.75, 1.15, 200, 'bench'); } }
      else if (T === 'pump') { if (day && u < 0.6) { const p = on(pick(r, ['matron', 'babushka', 'uncle']), ['idleAkimbo', 'idleLook'], 0.35, 0.95, 180, 'courtyard'); if (p?.alive) { const q = local(o.x, o.z, o.heading, -0.15, 0.6), b = this.scenes.things.add('bucket', q.x, c.groundAt(q.x, q.z, o.y + 0.5, 0.5), q.z, 0); slot.gone.push(() => b.remove()); } } }
      else if (day && w.hour > 8.5 && u < 0.62) { on(u < 0.4 ? 'child' : 'schoolchild', T === 'sandbox' ? ['squat'] : pick(r, [['jump', 'cheer'], ['cheer', 'idleLook'], ['wave', 'idleLook']]), T === 'sandbox' ? 1.9 : 0.5, T === 'sandbox' ? 0 : 1.5, 180, null); if (u < 0.35) on(pick(r, ['mother', 'babushka']), ['idleCrossed', 'idleLook'], -0.9, 2.1, 175, 'mothers'); }
      if (!this.first && ++made > 3) return;
    }
  }
  private post(key: string, x: number, z: number, H: number, t: number, day: boolean, eve: boolean, sad: boolean, solo = false): boolean {
    const w = this.w, y = w.ctx.collision.groundAt(x, z); if (!this.vacant(x, y, z) || w.banned(x, z) || !this.dry(x, z) || !this.clear(x, z, y, 0.4)) return false; const slot = this.open(key, x, z); if (!slot) return false; let have = 0;
    const r = rngFor('company', key, t), k = solo ? (r() < 0.5 ? 0.1 : 0.6) : r(), put = (a: string, c: string[], lx: number, lz: number, turn: number, grp: string | null) => { const q = local(x, z, H, lx, lz); if (this.dry(q.x, q.z) && this.clear(q.x, q.z, y)) { const p = this.put(slot, a, c, q.x, q.z, H + turn, key + lx, { group: grp }); if (p.alive) have++; } };
    if (sad) put(pick(r, ['babushka', 'dedushka', 'matron']), ['idleElder', 'idleBehind'], 0, 0, 0, null);
    else if (day) { if (k < 0.24) put(pick(r, ['uncle', 'worker', 'man']), ['smoke', 'idlePockets'], 0, 0, 0, 'courtyard'); else if (k < 0.5) { put('matron', ['talk', 'argue', 'listen'], -0.45, 0, 62, 'courtyard'); put(r() < 0.5 ? 'babushka' : 'shopper', ['listen', 'shrug', 'talkCalm'], 0.5, 0.05, -66, 'bench'); } else if (k < 0.66) put('babushka', ['idleElder', 'idleCane'], 0, 0, 0, 'bench'); else if (k < 0.84) { put('child', ['jump', 'idleLook'], -0.6, 0.1, 50, null); put('schoolchild', ['cheer', 'idleAkimbo'], 0.6, 0, -50, null); if (r() < 0.6) put('mother', ['idlePhone', 'idleLook'], 0.1, -0.7, 0, 'mothers'); } else { put('uncle', ['explain', 'idleAkimbo'], -0.5, 0, 60, 'chess'); put('dedushka', ['listen', 'idleCane'], 0.5, 0, -62, 'courtyard'); } }
    else if (k < 0.4) put(pick(r, ['man', 'uncle', 'taxi_driver']), ['smoke'], 0, 0, 0, 'general'); else if (k < 0.75 && eve) { put('teen', ['laugh', 'talk'], -0.45, 0, 55, 'general'); put('teen', ['idlePhone'], 0.5, 0, -55, 'general'); } else put('student', ['idlePhone', 'phoneCall'], 0, 0, 0, 'general');
    return have > 0;
  }
  reset() { for (const s of this.slots.values()) this.end(s); this.slots.clear(); this.first = true; this.t = 9; }
  private published(R: number) {
    const w = this.w, f = w.ctx.focus; let n = 0; for (const p of this.places) { const dx = p.x - f.x, dz = p.z - f.z, r = Math.min(R, p.r ?? R); if (dx * dx + dz * dz > r * r || this.slots.has('p' + p.id) || (p.hours && !within(w.hour, ...p.hours))) continue; const y = w.ctx.terrain.heightAt(p.x, p.z); if (!this.vacant(p.x, y, p.z)) continue; const s = this.open('p' + p.id, p.x, p.z, p.hours)!; if (w.isSombre(p.x, p.z) || this.w.excludedAt(p.x, p.z)) continue; p.fill(s, rngFor('place', p.id)); if (!this.first && ++n > 6) break; }
  }
  private end(s: Slot) { s.live = false; for (const g of s.gone) g(); s.gone = []; for (const p of [...s.people]) if (p.scene === s) this.w.remove(p); }
  update(dt: number) {
    this.t += dt; if (this.t < (this.first ? 0.5 : 0.22)) return; this.t = 0; if (!this.walled()) { this.houses.held++; return; } const w0 = this.w, f = w0.ctx.focus, all = this.first, k = all ? -1 : this.phase = (this.phase + 1) % 8;
    if (all || k === 0) this.benches(); if (all || k === 1) this.vendors(); if (all || k === 2) this.stops(); if (all || k === 6) this.company(); if (all || k === 7) this.around(within(w0.hour, 7.5, 21), within(w0.hour, 21, 23)); if (all || k === 3) this.playgrounds(); if (all || k === 4) this.pierLife(); if (all || k === 7) this.published(150); if (all || k === 5) { this.archSites(); this.pavement(); }
    if (k === 6) for (const [id, s] of this.slots) { const d = Math.hypot(s.x - f.x, s.z - f.z); if (d > 215 || (s.hours && !within(this.w.hour, ...s.hours) && d > 45 && this.w.hidden(s.x, f.y, s.z))) { this.end(s); this.slots.delete(id); } }
    if (this.w.ctx.elapsed - this.w.jumpAt > 7 && this.w.ctx.busy.count === 0 && this.first) { this.first = false; this.sweep(); }
  }
}
