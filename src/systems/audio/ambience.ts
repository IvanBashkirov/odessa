// What Odessa sounds like from where you stand: beds that swell and fade, and a throng of small events around the listener.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { ZoneOverride } from './api';
import { clamp, lerp, smooth } from './dsp/core';
import { emitMusician } from './spots';
import type { EmitterImpl, Emitters } from './emitters';
import { SPACES, type Engine, type Pos, type Voice } from './engine';
import { ARCADIA, BOULEVARD, CABLECAR, CATHEDRAL, CITY_HALL, DERYBASIVSKA, FOUNTAINS, MARKETS, PARKS, PASSAGE, PORT, STATION } from './places';
import { RECIPES } from './recipes/index';
import { Scene } from './scene';

const R = Math.random, rr = (a: number, b: number) => a + (b - a) * R();
/** 1 inside the daily window [a,b] with soft shoulders of f hours; wraps past midnight */
export function win(h: number, a: number, b: number, f = 1) { const L = (b - a + 24) % 24 || 24, x = (h - a + 24) % 24, y = x > L ? Math.min(x - L, 24 - x) : 0; return clamp(1 - y / f, 0, 1); }
const GREEN: Record<string, number> = { park: 1, private: 0.8, resort: 0.9, khrushchyovka: 0.75, moldavanka: 0.5, historic_center: 0.45, stalinist: 0.6, old_suburb: 0.5, panel: 0.5, village: 0.9, beach: 0.25, modern: 0.3, port: 0.08, industrial: 0.15, water: 0 };
const HUM: Record<string, number> = { historic_center: 0.8, moldavanka: 0.7, stalinist: 0.8, khrushchyovka: 0.7, panel: 0.75, old_suburb: 0.7, modern: 0.75, port: 0.6, industrial: 0.7, resort: 0.4, private: 0.35, park: 0.4, beach: 0.18, village: 0.15, water: 0.1 };
const LIVED: Record<string, number> = { moldavanka: 1, historic_center: 0.75, khrushchyovka: 0.8, private: 0.75, old_suburb: 0.8, stalinist: 0.7, panel: 0.65, village: 0.5, modern: 0.35, resort: 0.15 };
const ROAD: Record<string, number> = { trunk: 1, primary: 0.95, secondary: 0.8, tertiary: 0.55, link: 0.5, unclassified: 0.3, residential: 0.2, living_street: 0.1 };

export interface Env { h: number; day: number; night: number; kind: string; green: number; coast: number; shore: Pos | null; tx: number; tz: number; hard: number; sea: number; expo: number; traffic: number; road: Pos | null; ped: number; market: number; fish: number; park: number; encl: number; roof: number; alt: number; low: number; wind: number; rain: number; fog: number; port: number }
const CHIME_SEC = 21;
type Bed = { v: Voice[]; g: number; t: number; idle: number; loading: boolean };

export class Ambience {
  env: Env = { h: 12, day: 1, night: 0, kind: 'historic_center', green: 0.4, coast: -999, shore: null, tx: 1, tz: 0, hard: 0, sea: 0.35, expo: 1, traffic: 0.3, road: null, ped: 0, market: 0, fish: 0, park: 0, encl: 0.4, roof: 0, alt: 1.7, low: 1, wind: 0.4, rain: 0, fog: 0, port: 0 };
  beds = new Map<string, Bed>(); zones = new Map<string, ZoneOverride>(); log: { t: number; k: string; d: number }[] = [];
  private tEnv = 0; private tEv = 0; private tWave = 1; private rays = new Float32Array(9).fill(40); private ri = 0; private o = new THREE.Vector3(); private dv = new THREE.Vector3(); private fixed: EmitterImpl[] = []; private roam: { e: EmitterImpl; kind: string; x: number; z: number }[] = []; private owl = { n: 0, t: 0, p: { x: 0, y: 0, z: 0 } as Pos }; private lastHalf = -1; private lastBell = -1e9; private lastChime = -1e9; private weatherT = 5; private wasRain = 0;
  scene: Scene; private table: ReturnType<Ambience['rules']> = []; private tTable = 0; private lastPing = 0;
  constructor(private E: Engine, private em: Emitters, private ctx: GameContext) { this.scene = new Scene(ctx, em, (x, z) => this.ground(x, z)); }

  start() {
    /* heights are asked for again every few seconds: terrain and landmarks arrive late */
    const y = (x: number, z: number, up = 1.5) => { const q = { x, y: 0, z }; let t = -1e9; return () => { if (this.E.now - t > 6) { t = this.E.now; q.y = this.ground(x, z) + up; } return q; }; };
    const F = FOUNTAINS.slice(); for (const p of this.ctx.use<any>('gazetteer')?.places ?? []) if (p?.type === 'fountain' && !F.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 25)) F.push([p.x, p.z, 0.8]);
    for (const [x, z, g] of F) this.fixed.push(this.em.add('fountain', y(x, z), { gain: g }));
    for (const p of PORT) this.fixed.push(this.em.add('loop', { x: p.x, y: 15, z: p.z } as any, { name: 'port_hum' }));
    for (const s of emitMusician(this.ctx, this.em)) this.fixed.push(s);
    // the clubs of Arcadia, heard along the shore after dark
    const club = this.em.add('music', { x: ARCADIA.x + 90, y: 12, z: ARCADIA.z } as any, { piece: 'khvylia', gain: 0, ref: 30, range: 650 }); this.fixed.push(club); this.club = club; void this.scene.load();
  }
  private club: EmitterImpl | null = null;
  ground(x: number, z: number) { const y = this.ctx.collision.groundAt(x, z); return Number.isFinite(y) ? y : 0; }

  // ───────────────────────────────────────── sensing
  private sense() {
    const c = this.ctx, e = this.env, L = this.E.L, sea = c.use<any>('sea'), roads = c.use<any>('roads'), gz = c.use<any>('gazetteer'), w = this.weather();
    e.h = c.time.hours; e.night = clamp(c.time.night, 0, 1); e.day = 1 - e.night;
    e.kind = gz?.districtAt?.(L.x, L.z)?.kind ?? (Math.hypot(L.x, L.z) < 2200 ? 'historic_center' : 'khrushchyovka');
    const gy = this.ground(L.x, L.z); e.alt = Math.max(0, L.y - gy); e.low = clamp(1 - (e.alt - 12) / 70, 0, 1);
    const uw = c.gfx.uniforms.uWind.value; e.wind = clamp(Math.hypot(uw.x, uw.y) * 0.6, 0.1, 1.2);
    const num = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : 0); e.rain = num(w?.rain); e.fog = num(w?.fog); if (w && typeof w.wind === 'number') e.wind = clamp(0.4 * w.wind, 0.1, 1.4);
    // sea
    if (typeof sea?.coastDistance === 'function') {
      const d = (e.coast = num(sea.coastDistance(L.x, L.z))), q = 12, gx = sea.coastDistance(L.x + q, L.z) - sea.coastDistance(L.x - q, L.z), gz2 = sea.coastDistance(L.x, L.z + q) - sea.coastDistance(L.x, L.z - q), m = Math.hypot(gx, gz2); e.sea = typeof sea.state === 'number' ? sea.state : 0.35;
      if (m > 2 && Math.abs(d) < 900) { const nx = gx / m, nz = gz2 / m; const x = L.x - nx * d, z = L.z - nz * d; e.shore = { x, y: 0.2, z }; e.tx = -nz; e.tz = nx; const ox = x + nx * 25, oz = z + nz * 25; e.expo = num(sea.exposureAt?.(ox, oz) ?? 1); const back = gz?.districtAt?.(x - nx * 6, z - nz * 6)?.kind; e.hard = back === 'port' || e.expo < 0.25 ? 1 : 0; } else e.shore = null;
    }
    e.port = Math.max(...PORT.map((p) => smooth(1 - Math.hypot(p.x - L.x, p.z - L.z) / 1500)));
    // roads
    e.traffic = 0; e.road = null; e.ped = 0;
    try { const n = roads?.nearest?.(L.x, L.z, 140, { noService: true }); if (n) { const day = 0.16 + 0.84 * Math.max(win(e.h, 7.5, 20, 2.5) * 0.9, win(e.h, 8, 9.5, 0.7), win(e.h, 17, 19, 1)); if (n.edge.cls === 'pedestrian') e.ped = Math.exp(-n.dist / 45); e.traffic = (ROAD[n.edge.cls] ?? 0.1) * Math.exp(-Math.max(0, n.dist - 6) / 38) * day; e.road = { x: n.x, y: gy + 1, z: n.z }; } } catch { /* roads still loading */ }
    // markets, parks, promenades
    e.market = 0; e.fish = 0; for (const m of MARKETS) { const d = Math.hypot(m.x - L.x, m.z - L.z); if (d > m.r + 130) continue; const k = m.k * smooth(1 - (d - m.r * 0.6) / (m.r * 0.4 + 90)) * win(e.h, m.from, m.to, 1.2); if (k > e.market) e.market = k; if (m.fish) e.fish = Math.max(e.fish, k); }
    this.scene.sense(L, e.h, e.market); if (e.market > 0 && this.scene.stalls.length && Math.hypot(-564 - L.x, 2138 - L.z) < 420) { /* Privoz thins as buyers leave from 17:30 and stalls close */ const buyers = e.h < 17.3 ? 1 : 1 - 0.8 * smooth((e.h - 17.3) / 1.3); e.market *= buyers * (0.25 + 0.75 * this.scene.stallsOpen) / Math.max(0.35, win(e.h, 6, 18, 1.2)) * (e.h > 19.2 ? 0 : 1); e.market = Math.min(1, e.market); }
    e.park = 0; for (const [x, z, r] of PARKS) { const d = Math.hypot(x - L.x, z - L.z); e.park = Math.max(e.park, smooth(1 - (d - r * 0.7) / (r * 0.3 + 40))); } if (e.kind === 'park') e.park = Math.max(e.park, 0.9);
    e.green = Math.max(GREEN[e.kind] ?? 0.4, e.park);
    const strip = (p: { x: number; z: number; r: number }) => smooth(1 - (Math.hypot(p.x - L.x, p.z - L.z) - p.r * 0.5) / (p.r * 0.7)); e.ped = Math.max(e.kind === 'historic_center' || e.kind === 'resort' ? e.ped : e.ped * 0.4, strip(DERYBASIVSKA), strip(ARCADIA));
  }
  private weather(): any { return this.ctx.use<any>('sky')?.weather ?? this.ctx.use<any>('weather'); }
  /** two rays a tick build up a picture of the walls around: courtyard, street canyon, arch or open air */
  private feel() {
    const L = this.E.L; for (let k = 0; k < 2; k++) { const i = this.ri++ % 9; let d = 40; try { if (i < 8) { const a = (i * Math.PI) / 4 + 0.2; this.dv.set(Math.cos(a), 0.06, Math.sin(a)); } else this.dv.set(0.02, 1, 0.02).normalize(); this.o.set(L.x, L.y, L.z); const h = this.ctx.collision.raycast(this.o, this.dv, 40); if (h && !['tree', 'lamp', 'pole', 'player', 'vehicle'].includes(h.tag ?? '')) d = h.distance; } catch { /* stub */ } this.rays[i] = d; }
    let near = 0, sum = 0; for (let i = 0; i < 8; i++) { if (this.rays[i] < 32) near++; sum += Math.min(32, this.rays[i]); } const mean = sum / 8, e = this.env; e.encl += (near / 8 - e.encl) * 0.2; e.roof += ((this.rays[8] < 9 ? 1 : 0) - e.roof) * 0.25;
    let s: ArrayLike<number>; const open = e.coast > -60 && e.encl < 0.3 ? SPACES.beach : SPACES.open;
    if (e.roof > 0.5) s = mean < 7 ? SPACES.arch : SPACES.underpass; else { const k = smooth((e.encl - 0.25) / 0.6), tight = clamp(1 - (mean - 6) / 16, 0, 1), st = SPACES.street, cy = SPACES.courtyard; s = [0, 1, 2, 3].map((i) => lerp(open[i], lerp(st[i], cy[i], tight), k)); }
    if (Math.hypot(PASSAGE.x - this.E.L.x, PASSAGE.z - this.E.L.z) < PASSAGE.r) s = SPACES.hall; if (e.roof > 0.5 && this.scene.hallK(this.E.L) > 0.5) s = SPACES.hall; for (const z of this.zones.values()) if (z.space && this.zoneK(z) > 0.5) s = SPACES[z.space]; this.E.setSpace(s);
  }
  zoneK(z: ZoneOverride) { const d = Math.hypot(z.x - this.E.L.x, z.z - this.E.L.z); return smooth(1 - (d - z.radius) / (z.falloff ?? 15)); }

  // ───────────────────────────────────────── beds
  levels(): Record<string, number> {
    const e = this.env, land = Math.max(0, -e.coast), summer = 1; const liveCars = Math.min(1, this.liveCars / 5), up = 1 - 0.5 * e.low; const seaD = Math.pow(clamp(1 - (land - 15) / 480, 0, 1), 2), wet = 1 - 0.5 * e.rain;
    const o: Record<string, number> = {
      sea_bed: seaD * (0.6 + 1.15 * e.sea) * lerp(0.35, 1, e.expo) * (1 - 0.35 * e.encl),
      traffic_far: (HUM[e.kind] ?? 0.6) * lerp(0.22, 1, win(e.h, 7, 21, 3)) * (1 - 0.45 * e.encl) * (1 - 0.6 * e.market) * (0.75 + 0.5 * up),
      traffic_near: e.traffic * 0.85 * (1 - 0.6 * liveCars) * (1 - 0.5 * smooth((e.encl - 0.6) / 0.4)) * Math.max(0.25, e.low),
      crowd_bed: e.low * Math.max(e.ped * win(e.h, 10, 23, 1.8) * 0.75, 0.6 * this.scene.bathers, 0.75 * this.scene.hallK(this.E.L) * win(e.h, 5, 23.5, 1), 0.3 * this.scene.stationK(this.E.L) * win(e.h, 5, 23.5, 1), 0.18 * (e.kind === 'historic_center' ? 1 : 0) * win(e.h, 9, 22, 2)) * wet,
      market_bed: e.market * lerp(0.35, 1, e.low) * (this.E.now - this.lastPing < 1.6 ? 0.72 : 1), // the murmur leans back while somebody calls
      leaves: e.green * clamp(e.wind, 0.15, 1) * 0.75 * e.low,
      wind: clamp(0.12 * e.wind + smooth((e.alt - 25) / 120) * 0.8 + (e.coast > -120 ? 0.25 * e.wind : 0), 0, 1.1),
      cricket_field_far: summer * e.green * win(e.h, 20.7, 4.5, 0.9) * 0.85 * e.low * wet,
      rain_street: e.rain * (e.roof > 0.5 ? 0.4 : 1), rain_leaves: e.rain * e.green * 0.7, rain_tin: e.rain * (LIVED[e.kind] ?? 0) * 0.6 * smooth(e.encl * 1.5),
    };
    const alias: Record<string, string> = { sea: 'sea_bed', traffic: 'traffic_near', crowd: 'crowd_bed', market: 'market_bed', crickets: 'cricket_field_far', rain: 'rain_street' };
    for (const z of this.zones.values()) if (z.beds) { const k = this.zoneK(z); if (k > 0) for (const b in z.beds) { const n = alias[b] ?? b; o[n] = lerp(o[n] ?? 0, z.beds[b], k); if (b === 'traffic') o.traffic_far = lerp(o.traffic_far, z.beds[b], k); } }
    return o;
  }
  liveCars = 0;
  private runBeds() {
    const want = this.levels();
    for (const n in want) { const g = want[n]; let b = this.beds.get(n); if (!b) { if (g < 0.012 || !RECIPES[n]) continue; b = { v: [], g: 0, t: 0, idle: 0, loading: true }; this.beds.set(n, b); const bed = b;
        void this.E.bank.get(n).then((buf) => { bed.loading = false; if (!buf || this.beds.get(n) !== bed) return; const st = buf.numberOfChannels > 1, off = R() * buf.duration; for (const pan of st ? [undefined] : [-0.75, 0.75]) { const v = this.E.play(buf, { loop: true, bus: 'ambience', gain: 0, send: 0, pan, offset: (off + (pan === 0.75 ? buf.duration * 0.47 : 0)) % buf.duration }); if (v) bed.v.push(v); } }); }
      b.t = g; b.idle = g < 0.006 ? b.idle + 0.25 : 0; for (const v of b.v) v.setGain(b.v.length > 1 ? g * 0.72 : g, 0.6); if (b.idle > 6) { b.v.forEach((v) => v.stop(0.5)); this.beds.delete(n); } }
  }

  // ───────────────────────────────────────── events
  private around(a: number, b: number, h = 1.5, water = false): Pos | null { for (let i = 0; i < 5; i++) { const t = R() * 6.283, d = lerp(a, b, Math.sqrt(R())), x = this.E.L.x + Math.cos(t) * d, z = this.E.L.z + Math.sin(t) * d; if (!water && this.ctx.terrain.waterAt(x, z) === 1) continue; return { x, z, y: this.ground(x, z) + h }; } return null; }
  /** a point on a nearby facade, a few floors up: somebody's window */
  private windowAt(max = 38): Pos | null { const t = R() * 6.283, L = this.E.L; this.o.set(L.x, L.y + 0.5, L.z); this.dv.set(Math.cos(t), 0.02, Math.sin(t)); let h: any = null; try { h = this.ctx.collision.raycast(this.o, this.dv, max); } catch { /* stub */ } if (!h || h.distance < 2.5 || (h.tag && h.tag !== 'building')) return null; return { x: h.point.x - this.dv.x * 0.4, y: h.point.y + rr(0.5, 7), z: h.point.z - this.dv.z * 0.4 }; }
  fire(k: string, at: Pos | null, o: { gain?: number; variant?: number; delay?: number; send?: number } = {}) { if (!at) return; this.log.push({ t: this.E.now, k, d: Math.round(this.E.dist(at)) }); if (this.log.length > 400) this.log.shift(); if (k === 'ship_horn' && R() < 0.55 && !o.delay) { const p = PORT[Math.floor(R() * PORT.length)]; this.fire(k, { x: p.x, y: 18, z: p.z }, { delay: rr(6, 10), gain: 0.8 }); } if (k === 'cry' || k === 'barker') this.lastPing = this.E.now; void this.E.shot(k, { at, bus: 'ambience', patient: true, prio: k === 'cry' || k === 'platform_call' ? 1 : 0, ...o }); }

  /** [kind, expected events per minute here and now, where it happens, gain] */
  private rules(): [string, number, () => Pos | null, number?][] {
    const S = this.scene, P0 = MARKETS[0], mk = smooth(1 - (Math.hypot(P0.x - this.E.L.x, P0.z - this.E.L.z) - 110) / 130), stK = S.stationK(this.E.L), gw = S.gangway ? Math.hypot(S.gangway.x - this.E.L.x, S.gangway.z - this.E.L.z) : 1e9;
    const stall = (a: number, b: number) => () => S.seller(this.E.L, this.env.h, a, b) ?? (S.stalls.length && mk > 0 ? null : this.around(a, b, 1.6)), packer = () => S.packer(this.E.L, this.env.h, 34);
    const e = this.env, L = this.E.L, h = e.h, low = e.low, dry = 1 - 0.85 * clamp(e.rain, 0, 1), lived = (LIVED[e.kind] ?? 0) * low * dry * (0.35 + 0.65 * e.encl) * (1 - e.market), day = win(h, 7, 20.5, 1.2), land = Math.max(0, -e.coast); const near = (a: number, b: number, y?: number) => () => this.around(a, b, y), wnd = () => this.windowAt(); const coastK = clamp(1 - (land - 30) / 600, 0, 1), beach = e.shore && !e.hard && land < 260 ? clamp(1 - land / 260, 0, 1) : 0; const bySea = (off: number, spread: number, y = 1) => () => { const s = e.shore!, t = rr(-spread, spread), w = this.seaward(); return { x: s.x + e.tx * t + w.x * off, y, z: s.z + e.tz * t + w.z * off }; }; const dawn = win(h, 4.6, 7.5, 0.8), dusk = win(h, 18.2, 20.6, 0.8), dark = win(h, 21.5, 4.2, 0.8);
    const portP = () => { const p = PORT.reduce((a, b) => (Math.hypot(a.x - L.x, a.z - L.z) < Math.hypot(b.x - L.x, b.z - L.z) ? a : b)); return { x: p.x + rr(-220, 220), y: 14, z: p.z + rr(-220, 220) }; }; const dSt = Math.hypot(STATION.x - L.x, STATION.z - L.z), stP = () => ({ x: STATION.x + rr(-60, 60), y: this.ground(STATION.x, STATION.z) + 5, z: STATION.z + rr(0, 500) });
    const cars = e.traffic * low; const roadP = () => (e.road ? { x: e.road.x + rr(-30, 30), y: e.road.y, z: e.road.z + rr(-30, 30) } : null); const birds = day * dry * (0.4 + 0.6 * e.green) * (1 - 0.7 * e.market);
    return [
      // air
      ['gull_cry', dry * win(h, 4.8, 20.8, 0.8) * (9 * coastK + 4 * e.port + 7 * e.fish + 0.7 * (e.kind === 'historic_center' ? 1 : 0)), near(20, 110, rr(14, 38))], ['gull_long', win(h, 4.8, 20.5, 0.8) * (1.3 * coastK + 0.8 * e.port + 0.8 * e.fish), near(25, 130, rr(12, 30))],
      ['swifts', dry * Math.max(win(h, 5.2, 9, 0.7), win(h, 17.5, 20.7, 0.7)) * (['historic_center', 'moldavanka', 'stalinist', 'khrushchyovka', 'old_suburb'].includes(e.kind) ? 7 : 1.2), near(10, 70, rr(18, 40))],
      ['dove', dry * (5 * dawn + 2.2 * day) * clamp(e.green + 0.2, 0, 1), near(12, 70, rr(6, 14))], ['pigeon', day * dry * low * (e.kind === 'historic_center' || e.kind === 'moldavanka' ? 3 : 1.2) * (0.4 + e.encl), wnd], ['wings', day * low * (e.kind === 'historic_center' ? 1.6 : 0.4), near(4, 22, 4)],
      ['sparrow', 11 * birds, near(5, 40, rr(2, 7))], ['tit', 2.4 * birds * e.green, near(8, 60, 7)], ['chaffinch', 1.8 * birds * e.park, near(10, 70, 8)], ['magpie', 1.1 * birds * e.green, near(15, 80, 9)], ['blackbird', dry * e.green * (5 * Math.max(dawn, dusk) + 0.5 * day), near(12, 70, 8)],
      // home life
      ['kids', lived * 2.6 * win(h, 10, 21, 1.2), near(14, 60)], ['ball', lived * 1.3 * win(h, 11, 20.5, 1), near(12, 45)], ['dishes', lived * 2.4 * Math.max(win(h, 7, 9, 0.6), win(h, 12.5, 14.5, 0.7), win(h, 18, 21.5, 0.8)), wnd], ['argument', lived * 0.55 * win(h, 9, 23, 1), wnd], ['carpet', lived * 0.5 * win(h, 9, 13, 0.7), near(18, 60)], ['cat', lived * (0.5 + 1.2 * dark), near(4, 28, 0.4)], ['dog', low * (LIVED[e.kind] ?? 0.15) * (0.8 * day + 1.8 * dark), dark > 0.5 ? near(70, 260) : near(25, 120)], ['broom', low * dry * (LIVED[e.kind] ?? 0) * 3.2 * win(h, 5.2, 7.6, 0.4), near(12, 55, 0.2)], ['haggle', (e.ped * 2.2 * win(h, 9, 23, 1) + lived * 0.8 * day) * low, near(5, 18)],
      ['bicycle_bell', low * e.ped * 0.8 * day, near(6, 30)], ['car_far_horn', (HUM[e.kind] ?? 0.4) * 1.1 * win(h, 7, 22, 2), near(80, 260)], ['door_marsh', cars * 1.5, roadP, 0.5], ['door_car', (cars * 1.2 + lived * 0.5) * lerp(0.3, 1, day), near(15, 55), 0.55],
      // the things in docs/ODESSA.md that nobody writes down
      ['domino', ['khrushchyovka', 'moldavanka', 'stalinist', 'panel'].includes(e.kind) ? low * dry * 2.2 * win(h, 17.5, 22, 0.6) : 0, near(14, 60, 0.9)], ['mother_call', lived * 1.6 * win(h, 19.3, 21.2, 0.4), wnd], ['swing', (LIVED[e.kind] ?? 0) * low * dry * 0.9 * Math.max(0.35 * win(h, 10, 20, 1), win(h, 20, 21.8, 0.5)), near(18, 65, 1)], ['bad_violin', lived * 0.9 * win(h, 15.3, 17.2, 0.4), wnd], ['singer', (e.kind === 'historic_center' ? 0.35 : 0.05) * low * dry * win(h, 11, 19, 1), wnd], ['rooster', ['old_suburb', 'private', 'village', 'moldavanka'].includes(e.kind) ? 2.4 * win(h, 4.2, 7.5, 0.7) + 0.25 * day : 0, near(60, 260)], ['apricot', e.kind === 'private' || e.kind === 'old_suburb' || e.kind === 'moldavanka' ? low * dry * 0.8 : 0, near(6, 25, 3)], ['car_alarm', (LIVED[e.kind] ?? 0) * 0.12, near(70, 220)],
      ['port_speaker', Math.max(smooth(1 - (Math.hypot(BOULEVARD.x - L.x, BOULEVARD.z - L.z) - 200) / 300), e.port) * 1.4 * win(h, 6, 22, 1), portP], ['announcer', dSt < 330 ? 1.2 : 0, stP], ['cable_knock', win(h, 10, 19, 0.5) * (Math.hypot(CABLECAR.x - L.x, CABLECAR.z - L.z) < CABLECAR.r + 60 ? 4 : 0), () => { const x = CABLECAR.x + rr(-200, 200), z = CABLECAR.z + (x - CABLECAR.x) * 0.125; return { x, y: this.ground(x, z) + 9, z }; }], ['nogi', e.market * low * 1.6, near(4, 20, 1.6)], ['watermelon', e.market * low * 2, near(2, 8, 1)],
      // markets
      ['cry', e.market * low * 18, stall(5, 34)], ['haggle', e.market * low * 13, stall(2, 14)], ['scale', e.market * low * 10, stall(2, 20)], ['cleaver', e.market * low * (4 + 4 * e.fish), stall(6, 34)], ['crate', e.market * low * 6, stall(4, 28)], ['cart', e.market * low * 5, near(3, 18, 0.3)],
      ['tarp', S.packing * mk * 16, packer], ['crate', S.packing * mk * 22, packer], ['handtruck', S.packing * mk * 9, near(4, 32, 0.3)], ['roller_shutter', S.packing * mk * 5, packer],
      // the station
      ['platform_call', stK * 1.5 * win(h, 4.8, 23.8, 0.3), () => S.tannoy(L)], ['suitcase', stK * 9 * win(h, 5, 23.5, 0.7), () => S.traveller(L)],
      // the pleasure boat's plank
      ['gangway', gw < 60 ? 7 * low : 0, () => S.gangway && { x: S.gangway.x, y: 2.8, z: S.gangway.z }],
      ['tram_far', (HUM[e.kind] ?? 0.4) * 0.9 * Math.max(win(h, 20.8, 23.6, 0.4), win(h, 5.2, 6.6, 0.4)), near(260, 480)],
      ['coins', e.market * low * 5, near(1.5, 5, 1.1)],
      // the beach
      ...(e.shore ? [['beach_kids', (S.beach ? S.beachK : beach * win(h, 9.5, 19.5, 1)) * dry * 10, S.beach ? () => S.of(R() < 0.65 ? S.beach?.water : S.beach?.castles, L, 130, 0.8) : bySea(14, 120)], ['splash_play', S.beach ? S.beachK * dry * 13 : 0, () => S.of(S.beach?.water, L, 90, 0.2)], ['beach_vendor', (S.beach ? S.beachK * win(h, 9.5, 19.4, 0.5) : beach * win(h, 10, 19, 0.8)) * dry * 2.2, S.beach ? () => S.line(S.beach?.vendor, L, 75) : bySea(-14, 70, 1.6)], ['volley', (S.beach ? S.beachK * win(h, 9.5, 20.4, 0.3) * 6 : 0) * dry, () => S.of(S.beach?.courts, L, 110, 1.5)]] as [string, number, () => Pos | null][] : []),
      ...(e.shore && e.hard && Math.abs(e.coast) < 90 ? [['quay_slap', 26 * clamp(1 - Math.abs(e.coast) / 60, 0, 1) * (0.5 + e.sea), bySea(0.5, 22, 0.3)], ['rigging', 5 * e.wind, bySea(10, 60, 5)]] as [string, number, () => Pos | null][] : []),
      // port, ships, trains
      ['ship_horn', Math.hypot(L.x, L.z) < 6500 ? 0.2 + 0.25 * e.fog : 0, () => ({ x: rr(400, 2600), y: 18, z: rr(-3400, -700) })], ['tug_horn', 0.13 * clamp(e.port * 2, 0, 1), portP], ['fog_horn', e.fog > 0.5 && L.x * L.x + L.z * L.z < 4e7 ? 1.6 : 0, () => ({ x: 1180, y: 12, z: -820 })], ['crane_clank', e.port * lerp(1.6, 3.4, dark), portP], ['shunting', (e.port * 0.5 + (dSt < 2500 ? 0.25 : 0)) * lerp(0.6, 1.8, dark), e.port > 0.2 ? portP : stP], ['crane_alarm', e.port * 0.5, portP],
      ['train_horn', dSt < 4500 ? lerp(0.12, 0.28, dark) : 0, stP], ['train_roll', dSt < 900 ? 0.35 : 0, stP], ['trolley_arc', cars * 0.5 * (0.4 + e.night), roadP],
    ];
  }
  private seaward() { const e = this.env, s = e.shore!, L = this.E.L, dx = s.x - L.x, dz = s.z - L.z, m = Math.hypot(dx, dz) || 1, k = e.coast > 0 ? -1 : 1; return { x: (dx / m) * k, z: (dz / m) * k }; }

  private waves(dt: number) {
    const e = this.env; if (!e.shore || e.hard || Math.abs(e.coast) > 300) return; this.tWave -= dt; if (this.tWave > 0) return; this.tWave = lerp(3.1, 1.7, e.sea) * rr(0.6, 1.4);
    const spread = 18 + Math.abs(e.coast) * 0.8, t = rr(-spread, spread); this.fire('wave', { x: e.shore.x + e.tx * t, y: 0.2, z: e.shore.z + e.tz * t }, { gain: (0.45 + 1.1 * e.sea) * lerp(0.4, 1, e.expo) * rr(0.7, 1.1), variant: Math.min(5, Math.floor(e.sea * 5 + rr(0, 3))) });
  }
  /** crickets, cicadas, frogs, a television: found once and left in place until you walk away */
  private roamers() {
    const e = this.env, L = this.E.L, want: Record<string, number> = { tree_cricket: win(e.h, 20.3, 4.3, 0.7) * e.low > 0.5 && e.green > 0.2 ? Math.round(1 + 3 * e.green) : 0, field_cricket: win(e.h, 20.5, 3, 0.5) > 0.5 && e.green > 0.4 ? 2 : 0, cicada: win(e.h, 11, 17.5, 0.7) > 0.5 && e.green > 0.55 && e.rain < 0.1 ? 2 : 0, tv_window: win(e.h, 17.5, 23.3, 0.5) > 0.5 && (LIVED[e.kind] ?? 0) > 0.5 && e.low > 0.5 ? 2 : win(e.h, 9, 17, 0.5) > 0.5 && (LIVED[e.kind] ?? 0) > 0.7 ? 1 : 0, aircon: e.kind === 'historic_center' && win(e.h, 10, 22, 1) > 0.5 ? 1 : 0, frogs: win(e.h, 20.5, 5, 0.6) > 0.5 ? 1 : 0 };
    for (const r of [...this.roam]) { const far = Math.hypot(r.x - L.x, r.z - L.z) > (r.kind === 'frogs' ? 520 : 85); if (far || !want[r.kind]) { r.e.stop(1.5); this.roam.splice(this.roam.indexOf(r), 1); } }
    for (const k in want) { if (this.roam.filter((r) => r.kind === k).length >= want[k]) continue; let p: Pos | null = null; if (k === 'tv_window' || k === 'aircon') p = this.windowAt(30); else if (k === 'frogs') { const a = R() * 6.283, d = rr(20, 420), x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d; if (this.ctx.terrain.waterAt(x, z) === 2) p = { x, y: this.ground(x, z) + 0.3, z }; } else p = this.around(7, 45, k === 'field_cricket' ? 0.1 : rr(2.5, 6)); if (!p) continue; const at = p; this.roam.push({ kind: k, x: p.x, z: p.z, e: this.em.add('loop', () => at, { name: k, gain: k === 'tree_cricket' ? rr(0.6, 1) : 1 }) }); }
    // the scops owl keeps its post for a while
    if (this.owl.n <= 0 && win(e.h, 21.3, 3.8, 0.4) > 0.5 && e.green > 0.5 && R() < 0.02) { const p = this.around(35, 140, 8); if (p) { this.owl = { n: 12 + Math.floor(R() * 16), t: 0, p }; } }
  }
  /** The town-hall clock (an original waltz; the hour struck after it on the hour). Refuses to play twice within 90 s, so a landmark and the clock here can both call it. */
  duma(hour = -1) { const now = this.E.now; if (now - this.lastChime < 90) return; this.lastChime = now; const n = hour >= 0 ? ((Math.floor(hour) + 11) % 12) + 1 : 0; if (Math.hypot(CITY_HALL.x - this.E.L.x, CITY_HALL.z - this.E.L.z) > 900) return; this.ctx.bus.emit('audio:chime', { place: 'cityhall', strikes: n }); this.fire('city_chime', CITY_HALL); const T = CHIME_SEC; for (let i = 0; i < n; i++) this.fire('bell_small', CITY_HALL, { variant: 0, delay: T + i * 1.9 }); }
  cathedral(hour: number) { this.lastBell = -1e9; this.strike(Math.floor(hour), 0); }
  private bells() {
    const h = this.ctx.time.hours, half = Math.floor(h * 2); if (this.lastHalf < 0 || Math.abs(half - this.lastHalf) > 1) { this.lastHalf = half; return; } if (half === this.lastHalf) return; const L = this.E.L;
    this.lastHalf = half; const H0 = (half / 2) % 24; if (H0 >= 7 && H0 <= 23) this.duma(half % 2 ? -1 : H0); if (half % 2 === 0 && H0 >= 7 && H0 <= 21) { const S = this.scene, ear = (p: { x: number; z: number } | null, r: number) => !!p && Math.hypot(p.x - L.x, p.z - L.z) < r; if (ear(S.monastery, 1700)) this.fire('monastery', { x: S.monastery!.x, y: this.ground(S.monastery!.x, S.monastery!.z) + 18, z: S.monastery!.z }); if (ear(S.kirche, 1500)) this.fire('kirche_bell', { x: S.kirche!.x, y: this.ground(S.kirche!.x, S.kirche!.z) + 30, z: S.kirche!.z }, { delay: 6 }); }
    if (half % 2 === 0) this.strike(H0, Math.hypot(CITY_HALL.x - L.x, CITY_HALL.z - L.z) < 900 ? 45 : 0);
  }
  /** the Transfiguration cathedral; waits for the town hall when both can be heard */
  private strike(H: number, wait: number) {
    const now = this.E.now, L = this.E.L; { const big = H === 12 || H === 18 || H === 8; if (H < 6 || H > 22 || (now - this.lastBell < 150 && !big)) return; this.lastBell = now; const n = ((H + 11) % 12) + 1; if (Math.hypot(CATHEDRAL.x - L.x, CATHEDRAL.z - L.z) > 2600) return; this.ctx.bus.emit('audio:chime', { place: 'cathedral', strikes: n }); let t = wait;
      if (big) for (let r = 0; r < 3; r++) [5, 4, 3, 2, 1].forEach((v) => { this.fire('bell_small', CATHEDRAL, { variant: v, delay: t, gain: 0.8 }); t += 0.42; }); else [3, 2, 1, 0].forEach((v) => { this.fire('bell_small', CATHEDRAL, { variant: v, delay: t, gain: 0.7 }); t += 0.75; }); t += 1.4; for (let i = 0; i < n; i++) this.fire('bell_hour', CATHEDRAL, { delay: t + i * 2.7 });

    }
  }

  update(dt: number) {
    this.tEnv -= dt; if (this.tEnv <= 0) { this.tEnv = 0.33; this.sense(); this.feel(); this.runBeds(); this.roamers(); this.bells(); if (this.club) this.club.p.gain = 1.1 * win(this.ctx.time.hours, 21, 3, 0.7); }
    this.tEv -= dt; if (this.tEv <= 0) { const step = 0.2; this.tEv = step; if ((this.tTable -= step) <= 0) { this.tTable = 1; this.table = this.rules(); } for (const [k, perMin, where, gain] of this.table) if (perMin > 0 && R() < 1 - Math.exp((-perMin * step) / 60)) this.fire(k, where(), { gain }); const o = this.owl; if (o.n > 0) { o.t -= step; if (o.t <= 0) { o.t = 2.6 + rr(-0.05, 0.05); o.n--; this.fire('scops_owl', o.p, { variant: 0 }); } } }
    this.waves(dt); this.weatherT -= dt; const w = this.weather(), storm = Math.min(Number(w?.gloom) || 0, Number(w?.rain) || 0) || Number(w?.thunder) || 0; if (storm > 0.4 && this.weatherT <= 0) { this.weatherT = rr(12, 45); this.thunder(rr(400, 5000)); }
    if (this.env.rain > 0.12 && this.wasRain <= 0.12) for (let i = 0; i < 4; i++) this.fire('shutter_slam', this.windowAt() ?? this.around(10, 40, 5), { delay: rr(0, 9) }); this.wasRain = this.env.rain; // the first minute of a storm: every shutter in the street
  }
  thunder(dist = 2500) { const a = R() * 6.283, L = this.E.L; void this.E.shot('thunder', { at: { x: L.x + Math.cos(a) * dist, y: 300, z: L.z + Math.sin(a) * dist }, ref: 1200, range: 9000, bus: 'ambience', patient: true, variant: dist < 1200 ? Math.floor(R() * 2) : 2 + Math.floor(R() * 2), send: 0 }); }
}
