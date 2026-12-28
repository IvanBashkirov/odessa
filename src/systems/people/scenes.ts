// Set pieces: small looping vignettes of Odessa life. Local frame: x = right, z = forward (the scene's heading). f = facing relative to it.
import * as THREE from 'three';
import type { Emitter } from '@/systems/audio/api';
import { rngFor, type Rng, pick } from '@/shared/rng';
import type { CharacterSpec } from '@/systems/characters/api';
import type { Person, Step } from './person';
import type { Things, Thing } from './things';
import { heading, inHours, local, ri, rr, wrap, yawOf } from './util';
import type { LightsApi } from '@/systems/atmosphere/api';
import type { World } from './world';

export interface Cast { a: string; x: number; z: number; f: number; c: string; /** seat height; person sits */ seat?: number; seed?: number; tag?: string; watch?: boolean; group?: string | null; v?: number }
export interface SceneDef { hours?: [number, number][]; cast: Cast[]; things?: [string, number, number, number, number?][]; group?: string; clear?: number; /** more ground that must be free */ pts?: [number, number][]; live?: (s: Scene, dt: number, w: World) => void; start?: (s: Scene, w: World) => void; sound?: [string, Record<string, unknown>] }
export interface Site { id: string; kind: string; x: number; z: number; h: number; y?: number; hours?: [number, number][]; r?: number; /** search for free ground around */ snap?: number; seed?: number; /** inside a carriage arch: the driveway is the floor */ drive?: boolean }

const HAND = /^(phone|phone_talk|cigarette|seeds|coffee|beer|broom|rod|newspaper|icecream|tray|guitar|accordion|violin|chessboard|bouquet|fish)$/;
/** a person dressed for exactly the clips they will play: hand props are part of the body */
export function dress(w: World, arch: string, r: Rng, clips: string[]): { spec: CharacterSpec; clips: string[] } {
  let s = w.ch.randomSpec(arch, r); if (arch === 'gopnik') for (let k = 0; k < 8 && !s.wear.some((q) => q.part === 'tracktop'); k++) s = w.ch.randomSpec(arch, r); // no lad without the jacket
  let need: string | undefined; const ok = clips.filter((c) => { const p = w.ch.clips[c]?.prop; if (!w.ch.clips[c]) return false; if (!p) return true; need ??= p; return p === need; });
  const props = s.props.filter((p) => !HAND.test(p.part) || p.part === need); if (need && !props.some((p) => p.part === need)) props.push({ part: need }); const list = ok.length ? ok : ['idle'];
  return { spec: { ...s, props, style: { ...s.style, idle: list[0] } }, clips: list };
}
const DUR = (w: World, c: string): Step => { const d = w.ch.clips[c]?.duration ?? 6, one = d < 4.5 && !w.ch.clips[c]?.tags.includes('locomotion'); return one ? [c, d * 0.95, d * (c === 'laugh' || c === 'shrug' || c === 'point' || c === 'greet' || c === 'wave' ? 1 : 3)] : [c, d * 0.8, d * 2.2]; };
export const steps = (w: World, clips: string[]) => clips.map((c) => DUR(w, c));

const C = (a: string, x: number, z: number, f: number, c: string, o: Partial<Cast> = {}): Cast => ({ a, x, z, f, c, ...o });
const EVE: [number, number][] = [[17, 25.5]], DAY: [number, number][] = [[9, 21]];
const ring = (n: number, R: number, r: Rng, f: (i: number, x: number, z: number, face: number) => Cast): Cast[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + rr(r, -0.18, 0.18), k = R * rr(r, 0.92, 1.12), x = Math.sin(a) * k, z = Math.cos(a) * k; return f(i, x, z, ((a * 180) / Math.PI + 180 + rr(r, -14, 14)) % 360); });

export const SCENES: Record<string, (r: Rng) => SceneDef> = {
  gopniki: (r) => { const n = r() < 0.35 ? 2 : 3, t: SceneDef['things'] = [['bottle', 0.42, 0.3, 0], ['husks', -0.55, 0.42, 0], ['husks', 0.75, 0.45, 80]]; const c = [C('gopnik', -0.62, 0, 14, 'squatSeeds', { watch: true }), C('gopnik', 0.55, -0.05, -20, 'squatTalk squat', { watch: true })]; if (n > 2) c.push(r() < 0.5 ? C('gopnik', 1.75, 0.15, -55, 'eatSeeds', { watch: true }) : C('gopnik', 1.6, 0.35, -62, 'squatSmoke', { watch: true })); return { hours: [[17.3, 26.5]], cast: c, things: t, group: 'gopnik', clear: 0.3 }; },
  chess: (r) => ({ hours: [[10, 21.5]], group: 'chess', things: [['chess', 0, 0, 0], ['stool', 0, -0.88, 0], ['stool', 0, 0.88, 0]], cast: [C('chess_player', 0, -0.68, 0, 'chess', { seat: 0.45 }), C('chess_player', 0, 0.68, 180, 'chess sitForward', { seat: 0.45 }), C('dedushka', 0.95, 0.25, -105, 'idleCane idleElder'), C('uncle', 1.0, -0.65, -58, 'idleBehind argue'), ...(r() < 0.7 ? [C('intellectual', -0.98, 0.1, 95, 'idleBehind idleCrossed')] : []), ...(r() < 0.6 ? [C('uncle', -1.05, -0.75, 55, 'explain idleAkimbo shrug')] : [])] }),
  football: (r) => ({ hours: [[11, 21]], group: 'football', cast: ring(7, 1.35, r, (i, x, z, f) => C(['uncle', 'dedushka', 'uncle', 'man', 'taxi_driver', 'uncle', 'intellectual'][i], x, z, f, ['argue explain', 'idleCane', 'explain shrug talk', 'listen laugh', 'argue point', 'idleAkimbo argue', 'listen talkCalm'][i])) }),
  accordion: (r) => ({ hours: [[10, 21]], group: 'musician', things: [['crate', 0, -0.05, 0], ['case', 0, 1.15, 0]], cast: [C('musician', 0, 0, 0, 'playAccordion'), ...listeners(r, 4)] }),
  violin: (r) => ({ hours: [[16.5, 23]], group: 'musician', things: [['case', 0.1, 1.05, 4]], cast: [C('musician', 0, 0, 0, 'playViolin'), ...listeners(r, 5)] }),
  guitar: (r) => ({ hours: [[18, 26]], group: 'musician', things: [['case', 0, 1.1, 0]], cast: [C('student', 0, 0, 0, 'playGuitar'), ...listeners(r, 4)] }),
  klezmer: (r) => ({ hours: [[12, 22]], group: 'musician', things: [['case', 0, 1.2, 0]], cast: [C('musician', -0.6, 0, 8, 'playAccordion'), C('musician', 0.65, -0.05, -8, 'playViolin'), ...listeners(r, 7), C('matron', -1.5, 2.6, 160, 'waltz clap'), C('uncle', 1.9, 2.9, 195, 'clap laugh idleAkimbo')] }),
  artist: () => ({ hours: [[11, 23]], group: 'tourist', things: [['easel', 0, 0.55, 180], ['stool', 0, -0.22, 0], ['stool', 0.3, 2.1, 180], ['portraits', -1.5, 0.3, 0]], cast: [C('intellectual', 0, 0, 0, 'sitForward', { seat: 0.45 }), C('tourist', 0.3, 1.9, 180, 'sit', { seat: 0.45 }), C('tourist', 0.95, -0.55, -20, 'idleCrossed laugh'), C('woman', -0.75, -0.75, 20, 'idleLook idleOneHip')] }),
  souvenirs: (r) => ({ hours: [[9, 22.5]], group: 'tourist', things: [['souvenirs', 0, 0, 0], ['stool', 1.35, -0.6, 0]], cast: [C('matron', 0, -0.85, 0, 'sell idleAkimbo beckon', { group: 'pryvoz_sell' }), C('tourist', -0.35, 0.85, 180, 'idleLook point'), ...(r() < 0.6 ? [C('tourist', 0.5, 0.95, 172, 'talk idleCrossed')] : [])] }),
  wedding: () => ({ hours: [[11, 19.5]], group: 'lovers', things: [['shoes', -2.3, 2.2, 20], ['flowers', 1.35, 2.4, 0]], cast: [C('groom', -0.32, 0, 12, 'idle idleBehind'), C('bride', 0.32, 0, -10, 'idle laugh'), C('man', 0.1, 3.6, 180, 'takePhoto'), C('uncle', -2.0, 2.4, 135, 'point explain idleAkimbo'), C('matron', 1.75, 2.1, 215, 'clap laugh idleCrossed'), C('woman', 2.35, 1.55, 235, 'clap idleOneHip'), C('teen', -2.5, 1.2, 100, 'idlePhone')] }),
  photo: (r) => ({ hours: [[9, 22.5]], group: 'tourist', cast: [C('tourist', 0, 0, 0, r() < 0.5 ? 'idleOneHip wave' : 'idleAkimbo cheer'), C('tourist', 0.2, 2.9, 180, 'takePhoto'), ...(r() < 0.4 ? [C('tourist', 0.62, 0.05, -8, 'idle laugh')] : [])] }),
  tour: (r) => ({ hours: [[10, 19.5]], group: 'tourist', cast: [C('intellectual', 0, 0, 0, 'explain point talk'), ...Array.from({ length: 7 }, (_, i) => { const a = -1.0 + (i / 6) * 2.0, d = 1.75 + (i % 2) * 0.75; return C(i % 3 === 2 ? 'matron' : 'tourist', Math.sin(a) * d, Math.cos(a) * d, 180 + (a * 180) / Math.PI, ['listen', 'idleLook', 'takePhoto', 'idleCrossed', 'listen laugh', 'idleBehind', 'idleLook'][i]); }), ...(r() < 0.3 ? [C('child', 0.9, 1.1, 215, 'idleLook')] : [])] }),
  hatch: () => ({ hours: [[10, 23]], group: 'tourist', cast: [C('tourist', 0, 0, 0, 'laugh point idleLook'), C('tourist', 0.75, 0.05, -8, 'takePhoto'), C('uncle', -0.8, 0.1, 25, 'explain laugh')] }),
  sweeper: () => ({ hours: [[4.8, 8.3]], group: 'courtyard', cast: [C('janitor', 0, 0, 0, 'sweep')], live: (s, dt) => { const p = s.people[0]; if (!p) return; s.t += dt; const k = Math.sin(s.t * 0.07) * 6, q = local(s.x, s.z, s.h, k, 0); if (p.mode === 'stay') { p.x = q.x; p.z = q.z; p.face = yawOf(s.h + (Math.cos(s.t * 0.07) > 0 ? 65 : -65)); p.body.place(p.x, p.y, p.z, p.yaw); } } }),
  patrol: () => ({ hours: [[8, 26]], group: 'police', cast: [C('police', -0.42, 0, 10, 'idleAkimbo idleLook'), C('police', 0.45, 0.05, -14, 'idleCrossed talkCalm')] }),
  smokers: (r) => ({ hours: [[9, 19]], group: 'general', cast: [C('office_woman', -0.45, 0, 60, 'smoke'), C('businessman', 0.45, 0.1, -65, 'smoke'), ...(r() < 0.5 ? [C('worker', 0.05, 0.85, 180, 'listen laugh')] : [])] }),
  station: () => ({ hours: [[6, 22]], group: 'station', cast: [C('babushka', 0, 0, 0, 'idleElder', { tag: 'sign', watch: true })] }),
  taxi: () => ({ hours: [[5, 27]], group: 'taxi', clear: 0.45, pts: [[-0.75, -2], [-0.75, 0], [-0.75, 2], [0.75, -2], [0.75, 0], [0.75, 2]], cast: [C('taxi_driver', -1.05, 0.5, -90, 'leanWall', { watch: true }), C('taxi_driver', -2.3, 0.1, 70, 'talk idleCrossed', { watch: true })], start: (s, w) => {
    void w.ctx.when<{ spawn(t: string, o: object): { dispose(): void } }>('vehicles').then((V) => { if (!s.alive) return; const v = V.spawn(pick(s.r, ['lanos', 'saloon', 'zhiguli', 'samara']), { x: s.x, z: s.z, heading: s.h, mode: 'parked', taxi: true, seed: s.seed }); s.gone.push(() => v.dispose()); }).catch((e) => console.warn('[people] taxi', e)); } }),
  lovers: () => ({ hours: [[17, 26]], group: 'lovers', cast: [C('man', -0.3, 0, 6, 'leanRail'), C('woman', 0.32, 0, -6, 'leanRail')] }),
  rail: (r) => ({ hours: [[8, 24]], group: 'general', cast: [C(pick(r, ['tourist', 'woman', 'intellectual', 'man']), 0, 0, 0, 'leanRail')] }),
  neighbours: () => ({ hours: [[8, 21.5]], group: 'courtyard', cast: [C('matron', -0.55, 0, 82, 'argue idleAkimbo talk'), C('babushka', 0.6, 0.05, -80, 'talk shrug idleElder'), C('uncle', 0.1, 1.6, 178, 'smoke')] }),
  jam: () => ({ hours: [[9, 20]], group: 'courtyard', things: [['bucket', 0.5, 0.4, 0], ['crate', 0, 0.75, 20]], cast: [C('babushka', 0, 0, 0, 'sitForward sitTalk', { seat: 0.45 }), C('matron', 1.0, 0.7, -110, 'talk idleAkimbo')] }),
  kidsball: (r) => ({ hours: [[9, 21]], group: 'mothers', things: [['football', 0, 0, 0]], cast: ring(4, 2.4, r, (i, x, z, f) => C(i < 3 ? 'child' : 'schoolchild', x, z, f, ['idleLook cheer', 'jump idleAkimbo', 'wave idleLook', 'cheer idleAkimbo'][i])), live: (s, dt) => { s.t += dt; const b = s.things[0], n = s.people.length; if (!b || n < 2) return; const u = s.t / 1.5, i = Math.floor(u), f = u - i, a = s.people[(i * 7) % n], c = s.people[((i + 1) * 7) % n]; if (a && c) { const x = a.x + (c.x - a.x) * f, z = a.z + (c.z - a.z) * f; b.set(x, a.y + (c.y - a.y) * f + 0.25 * Math.sin(f * Math.PI), z, s.t * 6); } } }),
  volleyball: () => ({ hours: [[9.5, 20.5]], group: 'beach_people', things: [['ball', 0, 0, 0]], cast: [[-2, 3], [2, 3.4], [0, 6.2], [-2, -3.2], [2.1, -3], [0.2, -6]].map(([x, z]) => C('beachgoer', x, z, z > 0 ? 180 : 0, 'idleAkimbo')), live: (s, dt) => {
    const b = s.things[0], n = s.people.length; if (!b || n < 6) return; s.t += dt; const T = 1.55, i = Math.floor(s.t / T), f = s.t / T - i, who = (k: number) => s.people[(Math.floor(((k * 2654435761) >>> 0) / 4294967296 * 3) + (k % 3 ? (Math.floor(k / 3) % 2) * 3 : ((Math.floor(k / 3) + 1) % 2) * 3)) % 6], a = who(i), c = who(i + 1); if (!a || !c) return;
    b.set(a.x + (c.x - a.x) * f, a.y + 2.0 + 2.6 * 4 * f * (1 - f) * 0.9, a.z + (c.z - a.z) * f, s.t * 3); if (f > 0.72 && s.mark !== i) { s.mark = i; c.busyTalk = 1.1; c.body.play('jump', 0.12); c.body.gesture('cheer'); } } }),
  dance: () => ({ hours: [[21, 28.5]], group: 'general', cast: Array.from({ length: 12 }, (_, i) => C(i % 2 ? 'woman' : 'man', Math.sin(i * 2.4) * (0.6 + i * 0.27), Math.cos(i * 2.4) * (0.6 + i * 0.27), i * 71, i % 3 ? 'dance' : 'danceArmsUp')) }),
  bookseller: () => ({ hours: [[9, 18]], group: 'general', things: [['souvenirs', 0, 0, 0], ['stool', 0.2, -0.95, 0]], cast: [C('intellectual', 0.2, -0.73, 0, 'sitPaper', { seat: 0.45 }), C('student', -0.4, 0.85, 180, 'idleLook')] }),
};
function listeners(r: Rng, n: number): Cast[] { return Array.from({ length: n }, (_, i) => { const a = -1.05 + (2.1 * (i + 0.5)) / n + rr(r, -0.12, 0.12), d = rr(r, 2.3, 3.6); return C(pick(r, ['tourist', 'woman', 'man', 'matron', 'babushka', 'uncle', 'student', 'mother']), Math.sin(a) * d, Math.cos(a) * d, 180 + (a * 180) / Math.PI, pick(r, ['idleLook', 'clap listen', 'idleCrossed', 'listen', 'idleOneHip', 'takePhoto', 'idleBehind'])); }); }

let SEQ = 1;
export class Scene {
  people: Person[] = []; things: Thing[] = []; gone: (() => void)[] = []; t = 0; mark = -1; alive = true; readonly key = 'v' + SEQ++; x: number; z: number; h: number; seed: number; r: Rng;
  constructor(readonly w: World, th: Things, readonly site: Site, readonly def: SceneDef, x: number, z: number, y: number | undefined) {
    this.x = x; this.z = z; this.h = site.h; this.seed = site.seed ?? 0; this.r = rngFor('scene', site.id, this.seed);
    const gy = (a: number, b: number) => w.ctx.collision.groundAt(a, b, y !== undefined ? y + 0.6 : undefined, 0.5);
    def.cast.forEach((c, i) => {
      const q0 = local(x, z, this.h, c.x, c.z), q = (c.seat ? null : w.stand(q0.x, q0.z, gy(q0.x, q0.z), (o) => o.scene === this)) ?? q0, { spec, clips } = dress(w, c.a, rngFor('cast', site.id, i, c.seed ?? 0), c.c.split(' ')), g = gy(q.x, q.z), p = w.add(spec, q.x, g, q.z, this.h + c.f, clips[0], 'scene');
      p.scene = this; p.group = c.group !== undefined ? c.group : def.group ?? null; p.tag = c.tag ?? ''; p.solid = true; w.stay(p, steps(w, clips), { seat: c.seat }); if (c.watch) p.watch = 'player'; this.people.push(p); p.onGone = () => { const k = this.people.indexOf(p); if (k >= 0) this.people.splice(k, 1); };
    });
    for (const [k, tx, tz, f] of def.things ?? []) { const q = local(x, z, this.h, tx, tz); this.things.push(th.add(k, q.x, gy(q.x, q.z) + (k === 'dominoes' ? 0.76 : 0), q.z, yawOf(this.h + f))); }
    for (const p of this.people) if (p.tag === 'sign') { const m = th.sign(ri(this.r, 0, 3)), s = Math.sin(p.yaw), c = Math.cos(p.yaw), k = p.spec.height; m.position.set(p.x + s * (0.2 + 0.1 * p.spec.shape.fat), p.y + k * 0.66, p.z + c * (0.2 + 0.1 * p.spec.shape.fat)); m.rotation.set(0, p.yaw, 0); m.rotateX(-0.1); w.ctx.scene.add(m); this.gone.push(() => m.removeFromParent()); }
    // the one bare bulb every carriage arch has
    if (site.drive && site.kind === 'gopniki') { const L = w.ctx.use<LightsApi>('lights'), q = local(x, z, this.h, 0.6, 0.7), y0 = gy(q.x, q.z) + 2.95, g = 'people:' + site.id; if (L) { L.addGroup(g, [{ x: q.x, y: y0, z: q.z, color: 0xffc27d, range: 8, intensity: 0.32, kind: 'bulb', size: 0.5 }]); this.things.push(th.add('bulb', q.x, y0, q.z, 0)); this.gone.push(() => L.removeGroup(g)); } }
    def.start?.(this, w);
    if (def.sound) { const e = w.ctx.use<{ emitter(k: string, a: THREE.Vector3, p?: object): Emitter }>('audio')?.emitter(def.sound[0], new THREE.Vector3(x, gy(x, z) + 1.2, z), def.sound[1]); if (e) this.gone.push(() => e.stop()); }
  }
  dispose() { if (!this.alive) return; this.alive = false; for (const p of [...this.people]) if (p.scene === this) this.w.remove(p); for (const t of this.things) t.remove(); for (const g of this.gone) g(); }
}

/** free, level, dry ground for the whole cast near the wish */
export function settle(w: World, def: SceneDef, s: Site): { x: number; z: number } | null {
  const c = w.ctx.collision, rd = w.roads, lim = s.snap ?? 6; const ok = (x: number, z: number) => {
    let y0 = NaN; for (const p of [...def.cast.map((k) => [k.x, k.z]), ...(def.things ?? []).filter((t) => t[0] !== 'husks').map((t) => [t[1], t[2]]), ...(def.pts ?? [])]) { const q = local(x, z, s.h, p[0], p[1]), y = c.groundAt(q.x, q.z, s.y !== undefined ? s.y + 0.6 : undefined, 0.5); if (Number.isNaN(y0)) y0 = y; if (Math.abs(y - y0) > 0.45) return false; if (w.ctx.terrain.waterAt(q.x, q.z) && y < 0.3) return false; const u = rd?.surfaceAt(q.x, q.z).zone; if (!s.drive && (u === 'carriageway' || u === 'tracks')) return false;
      let hit = false; c.query(q.x, q.z, def.clear ?? 0.32, (o) => { if ('kind' in o ? o.y1 > y + 0.35 && o.y0 < y + 1.7 && touches(o, q.x, q.z, def.clear ?? 0.32) : o.solid && o.tag !== 'player' && Math.hypot(o.x - q.x, o.z - q.z) < 0.4 + o.r) hit = true; }); if (hit) return false; }
    return true; };
  // never through a wall: buildings with an arch are hollow to the collision world
  const reach = (x: number, z: number) => { const d = Math.hypot(x - s.x, z - s.z), o = new THREE.Vector3(s.x, c.groundAt(s.x, s.z, s.y) + 1.1, s.z); return !c.raycast(o, new THREE.Vector3((x - s.x) / d, 0, (z - s.z) / d), d + 0.3); };
  if (ok(s.x, s.z)) return { x: s.x, z: s.z }; for (let R = 1; R <= lim; R += 1) for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283 + R, x = s.x + Math.sin(a) * R, z = s.z + Math.cos(a) * R; if (ok(x, z) && reach(x, z)) return { x, z }; } return null;
}
import { touches } from './shapes';
export { touches };

export class Scenes {
  live = new Map<string, Scene>(); private sites = new Map<string, Site>(); private grid = new Map<string, Site[]>(); private failed = new Map<string, number>(); private t = 9; private booted = false;
  constructor(readonly w: World, readonly things: Things) {}
  site(s: Site) { if (this.sites.has(s.id) || !SCENES[s.kind]) return; this.sites.set(s.id, s); const k = Math.floor(s.x / 128) + '_' + Math.floor(s.z / 128), g = this.grid.get(k); if (g) g.push(s); else this.grid.set(k, [s]); }
  drop(id: string) { const s = this.sites.get(id); if (!s) return; this.sites.delete(id); const g = this.grid.get(Math.floor(s.x / 128) + '_' + Math.floor(s.z / 128)); if (g) g.splice(g.indexOf(s), 1); this.kill(id); }
  kill(id: string) { const l = this.live.get(id); if (l) { l.dispose(); this.live.delete(id); } }
  make(s: Site, force = false): Scene | null {
    const def = SCENES[s.kind](rngFor('def', s.id, s.seed ?? 0)); if (!force && !inHours(this.w.hour, s.hours ?? def.hours ?? [[0, 24]])) return null; if (!force && this.w.isSombre(s.x, s.z)) return null;
    const at = s.snap === 0 || force ? { x: s.x, z: s.z } : settle(this.w, def, s); if (!at || (!force && this.w.banned(at.x, at.z))) return null; const sc = new Scene(this.w, this.things, s, def, at.x, at.z, s.y); this.live.set(s.id, sc); this.w.stats.scenes = this.live.size; return sc;
  }
  reset() { for (const id of [...this.live.keys()]) this.kill(id); this.failed.clear(); this.t = 9; this.booted = false; }
  update(dt: number) {
    const w = this.w, f = w.ctx.focus; for (const s of this.live.values()) if (s.def.live && w.dist2(s) < 14400) s.def.live(s, dt, w); this.t += dt; if (this.t < 0.7) return; this.t = 0; const R = 150 * Math.max(0.6, w.ctx.settings.viewScale); let made = 0;
    for (const [id, s] of this.live) { const d = Math.hypot(s.x - f.x, s.z - f.z); if (d > R + 35 || (!inHours(w.hour, s.site.hours ?? s.def.hours ?? [[0, 24]]) && !id.startsWith('api:') && (d > 90 || w.hidden(s.x, f.y, s.z)))) this.kill(id); }
    for (let cz = Math.floor((f.z - R) / 128); cz <= Math.floor((f.z + R) / 128); cz++) for (let cx = Math.floor((f.x - R) / 128); cx <= Math.floor((f.x + R) / 128); cx++) for (const s of this.grid.get(cx + '_' + cz) ?? []) {
      const d = Math.hypot(s.x - f.x, s.z - f.z); if (this.live.has(s.id) || d > (s.r ?? R) || (this.failed.get(s.id) ?? 0) > w.ctx.elapsed) continue; if (this.booted && d < 90 && !w.hidden(s.x, w.ctx.collision.groundAt(s.x, s.z, s.y), s.z)) { this.failed.set(s.id, w.ctx.elapsed + 3); continue; }
      const t0 = performance.now(); if (!this.make(s)) this.failed.set(s.id, w.ctx.elapsed + (this.booted ? 25 : 4)); if (this.booted && (++made > 2 || performance.now() - t0 > 2)) return;
    }
    this.w.stats.scenes = this.live.size; if (this.w.ctx.elapsed - this.w.jumpAt > 7 && this.w.ctx.busy.count === 0) this.booted = true;
  }
  /** turn everybody of a scene toward a point (babushkas follow you with their heads, the rest with their feet) */
  face(s: Scene, x: number, z: number) { for (const p of s.people) if (p.mode === 'stay' && !p.seat) p.face = wrap(yawOf(heading(x - p.x, z - p.z))); }
}
