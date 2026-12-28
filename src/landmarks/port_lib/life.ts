// People of the Sea Terminal: strollers on the upper deck, anglers on the quay edge, the pleasure boat filling up, the yacht club. Mole frame.
// Nobody exists until the player is near; one arrival per tick, hours respected.
import type { GameContext } from '@/core/api';
import { rngFor } from '@/shared/rng';
import type { CharactersApi } from '@/systems/characters/api';
import type { PeopleApi, PersonHandle } from '@/systems/people/api';
import { DECK, MRY, QUAY, w } from './mole';

interface Spot { x: number; z: number; y: number; /** metres along / across the mole to look at, as a direction */ d: [number, number]; h: [number, number]; who?: string; clips?: string[]; scene?: string; group?: string; name?: string; seat?: number; barker?: boolean; keep?: number }
/** compass heading of a direction in the mole frame */
export const headingM = (dx: number, dz: number) => { const X = dx * Math.cos(MRY) + dz * Math.sin(MRY), Z = -dx * Math.sin(MRY) + dz * Math.cos(MRY); return (Math.atan2(X, -Z) * 180 / Math.PI + 360) % 360; };
const N: [number, number] = [0, -1], S: [number, number] = [0, 1], E: [number, number] = [1, 0], W: [number, number] = [-1, 0], DAY: [number, number] = [9, 23.5];

const SPOTS: Spot[] = [
  // the pleasure boat at x = 60: barker, queue at the plank, ticket window
  { x: 66.5, z: -50.4, y: QUAY, d: [0.5, 1], h: [9.5, 21.5], who: 'telnyashka', clips: ['beckon', 'wave', 'point', 'idleAkimbo'], group: 'sailor', name: 'Боцман Гена', barker: true, keep: 1 },
  { x: 60.4, z: -51.9, y: QUAY, d: [-0.2, 1], h: [9.5, 21.5], who: 'sailor', clips: ['idleBehind', 'talkCalm'], group: 'sailor', keep: 1 },
  ...[['mother', 'idle', 0], ['child', 'jump', 0.75], ['uncle', 'idleAkimbo', 1.7], ['matron', 'idleOneHip', 2.5], ['tourist', 'takePhoto', 3.6], ['tourist', 'selfie', 4.5]].map(([who, c, k], i): Spot => ({ x: 58.9 - (k as number) * 0.95, z: -51.4 + (i % 2) * 0.35, y: QUAY, d: i === 4 ? [-0.6, -1] : [1, -0.35], h: [10, 21], who: who as string, clips: [c as string, 'idleLook', i % 2 ? 'talkCalm' : 'idle'], group: 'tourist' })),
  { x: 64, z: -51.5, y: QUAY, d: S, h: [10, 21], who: 'woman', clips: ['idleOneHip', 'handOver'], group: 'tourist' },
  // anglers on the quay edges
  ...([[122, -52.3], [147, -52.3], [150.4, -52.2], [171, -52.3], [184, -52.3], [186.2, -52.2]] as [number, number][]).map(([x, z], i): Spot => ({ x, z, y: QUAY, d: N, h: i % 2 ? [4.6, 21.8] : [16.5, 23], who: 'fisherman', clips: i % 3 === 1 ? ['fishWait', 'fishReel'] : ['fishWait'], group: 'fisherman' })),
  ...([[160, 54.6], [178, 54.6], [181.5, 54.6]] as [number, number][]).map(([x, z], i): Spot => ({ x, z, y: QUAY, d: S, h: i ? [5, 11] : [4.6, 22.5], who: 'fisherman', clips: ['fishWait'], group: 'fisherman' })),
  { x: 148.8, z: -50.7, y: QUAY, d: [0.3, -1], h: [16.5, 22], who: 'dedushka', clips: ['idleBehind', 'talkCalm', 'idleLook'], group: 'fisherman' },
  // yacht club, both sides of the basin
  { x: 226, z: -46.8, y: QUAY, d: S, h: [9, 22], who: 'sailor', clips: ['idleCrossed', 'talkCalm'], group: 'sailor' }, { x: 227.3, z: -46.4, y: QUAY, d: W, h: [9, 22], who: 'man', clips: ['drink', 'laugh', 'idleOneHip'], group: 'sailor' },
  { x: 243, z: -45.8, y: QUAY, d: S, h: [9, 20], who: 'telnyashka', clips: ['idleAkimbo', 'point'], group: 'sailor' }, { x: 262, z: -46.5, y: QUAY, d: S, h: DAY, scene: 'photo' },
  { x: 232, z: 48.2, y: QUAY, d: N, h: [16, 23], who: 'woman', clips: ['drink', 'laugh', 'talkCalm'], group: 'sailor' }, { x: 233.3, z: 47.8, y: QUAY, d: W, h: [16, 23], who: 'man', clips: ['talk', 'drink'], group: 'sailor' },
  // the upper deck
  { x: -166, z: -1, y: DECK, d: E, h: DAY, scene: 'photo' }, { x: -177, z: -13.5, y: DECK, d: E, h: [10, 22], scene: 'photo' }, { x: -134, z: 24, y: DECK, d: W, h: [17, 23], scene: 'accordion' }, { x: -122, z: -27, y: DECK, d: W, h: [9, 22.5], scene: 'souvenirs' }, { x: -148, z: 24.5, y: DECK, d: N, h: [9, 21], scene: 'kidsball' },
  { x: -88, z: 36.5, y: DECK, d: S, h: [17, 24], scene: 'lovers' }, { x: -20, z: 36.5, y: DECK, d: S, h: DAY, scene: 'rail' }, { x: -146, z: 36.5, y: DECK, d: S, h: DAY, scene: 'rail' }, { x: -64, z: -36.5, y: DECK, d: N, h: [17, 24], scene: 'lovers' }, { x: 26, z: -36.5, y: DECK, d: N, h: DAY, scene: 'rail' }, { x: 104, z: 36.5, y: DECK, d: S, h: [17, 24], scene: 'lovers' }, { x: 133, z: -14, y: DECK, d: E, h: [10, 21], scene: 'photo' },
];
/** seated excursion passengers on the launch's upper deck: [x along the hull, side] */
const SEATS: [number, number][] = [[-9, 1], [-9, -1], [-7.7, 1], [-5.1, -1], [-5.1, 1], [-3.8, -1], [-1.2, 1]];
const CRY: [string, string][] = [['Морская прогулка! Отходим через десять минут — и как соберёмся!', 'Sea trip! Leaving in ten minutes — or whenever we fill up!'], ['Морская прогулка! Ланжерон, Отрада, Аркадия!', 'Sea trip! Lanzheron, Otrada, Arcadia!'], ['Мадам, с моря Одесса ещё красивее. Если это вообще возможно!', 'Madam, from the sea Odesa is even more beautiful. If that is possible at all!'], ['Детям скидка, тёще — место у борта!', 'Children half price; mothers-in-law get a seat by the rail!'], ['Не качает! Это вас качает!', "It isn't rolling! It's you who's rolling!"]];

/** promenade beats: polylines walked there and back */
const WALKS: { p: number[]; who: string[][] }[] = [
  { p: [-120, 29.5, 116, 29.5], who: [['man', 'woman'], ['mother'], ['dedushka'], ['tourist', 'tourist'], ['babushka', 'matron'], ['teen', 'teen'], ['jogger']] },
  { p: [116, -29.5, -120, -29.5], who: [['woman', 'child'], ['uncle', 'matron'], ['student'], ['tourist'], ['man', 'woman'], ['intellectual'], ['sailor', 'sailor']] },
  { p: [-176, -4, -167, 9, -152, 14.5, -147, 24, -128, 27], who: [['tourist', 'tourist'], ['schoolchild']] },
  { p: [-196, -34.5, -150, -26, -124, -24], who: [['woman', 'man'], ['businessman']] },
];
interface Walker { path: number; s: number; v: number; off: number; h: ReturnType<CharactersApi['crowd']['add']> | null; who: string; seed: number; dir: 1 | -1 }

export function terminalLife(ctx: GameContext): { update(dt: number): void; dispose(): void } {
  let people: PeopleApi | undefined, chars: CharactersApi | undefined, dead = false, acc = 0, cry = 6, line = 0, was = false;
  void ctx.when<PeopleApi>('people').then((p) => { people = p; }); void ctx.when<CharactersApi>('characters').then((c) => { chars = c; });
  const at = SPOTS.map((s) => w(s.x, s.z)), live: ({ remove(): void } | null)[] = SPOTS.map(() => null), tried = SPOTS.map(() => 0), luck = SPOTS.map((_, i) => rngFor('mole-spot', i)());
  const paths = WALKS.map(({ p }) => { const q: number[] = [], l = [0]; for (let i = 0; i < p.length; i += 2) { q.push(...w(p[i], p[i + 1])); if (i) l.push(l[l.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); } return { q, l, L: l[l.length - 1] }; });
  const walkers: Walker[] = []; WALKS.forEach((wk, k) => wk.who.forEach((g, gi) => { const r = rngFor('mole-walk', k, gi), s = (gi + 0.2 + r() * 0.6) / wk.who.length * paths[k].L, dir: 1 | -1 = r() < 0.5 ? 1 : -1, v = g[0] === 'jogger' ? 2.5 : g.includes('child') || g[0] === 'dedushka' || g[0] === 'babushka' ? 0.72 : 0.95 + r() * 0.3; g.forEach((who, i) => walkers.push({ path: k, s, v, off: (g.length > 1 ? (i - 0.5) * 0.72 : 0) + (r() - 0.5) * (i ? 0 : 1.6) * (g.length > 1 ? 0 : 1), h: null, who, seed: k * 100 + gi * 10 + i, dir })); }));
  const aboard: { x: number; y: number; z: number; yaw: number; who: string }[] = SEATS.map(([a, s], i) => { const [x, z] = w(60 + a + 0.25, -57.6 + s * 1.2); return { x, y: 4, z, yaw: Math.PI - headingM(1, 0) * Math.PI / 180, who: ['tourist', 'woman', 'uncle', 'student', 'mother', 'matron', 'man'][i] }; }), seated: { remove(): void }[] = [];
  let barker: PersonHandle | null = null; const [bx, bz] = w(66.5, -50.4);
  const on = (h: [number, number], t: number) => (t >= h[0] && t < h[1]) || t + 24 < h[1];
  const drop = () => { live.forEach((l, i) => { l?.remove(); live[i] = null; }); for (const k of walkers) { k.h?.remove(); k.h = null; } seated.splice(0).forEach((s) => s.remove()); barker = null; };
  const place = (k: Walker, dt: number) => {
    const { q, l, L } = paths[k.path]; k.s += k.v * dt * k.dir; if (k.s > L) { k.s = L; k.dir = -1; } else if (k.s < 0) { k.s = 0; k.dir = 1; }
    let i = 1; while (i < l.length - 1 && l[i] < k.s) i++; const t = (k.s - l[i - 1]) / (l[i] - l[i - 1]), a = i * 2 - 2, dx = (q[a + 2] - q[a]) / (l[i] - l[i - 1]), dz = (q[a + 3] - q[a + 1]) / (l[i] - l[i - 1]), o = k.off * k.dir;
    k.h!.setTransform(q[a] + (q[a + 2] - q[a]) * t - dz * o, DECK + 0.01, q[a + 1] + (q[a + 3] - q[a + 1]) * t + dx * o, Math.atan2(dx * k.dir, dz * k.dir));
  };
  return {
    update(dt) {
      if (dead) return; const f = ctx.focus, hour = ctx.time.hours, [cx, cz] = [429, -350], far = Math.hypot(f.x - cx, f.z - cz) > 520;
      if (far) { if (was) { drop(); was = false; } return; } was = true;
      for (const k of walkers) if (k.h) place(k, dt);
      if ((acc += dt) < 0.12) { return; } const step = acc; acc = 0; const dens = ctx.settings.density ?? 1; let budget = 1;
      if (people) for (let i = 0; i < SPOTS.length; i++) { const s = SPOTS[i], [x, z] = at[i], d = Math.hypot(x - f.x, z - f.z);
        if (live[i]) { if (d > 175 || !on(s.h, hour)) { live[i]!.remove(); live[i] = null; if (s.barker) barker = null; } continue; }
        if (!budget || d > 140 || !on(s.h, hour) || (!s.keep && luck[i] > 0.35 + dens * 0.65) || ctx.elapsed < tried[i]) continue; budget--; tried[i] = ctx.elapsed + 20;
        const heading = headingM(...s.d);
        if (s.scene) live[i] = people.vignette(s.scene, { x, z, y: s.y, heading, seed: i + 7 });
        else { const p = people.spawn(s.who!, { x, z, y: s.y, heading, clips: s.clips, group: s.group ?? null, name: s.name, seed: 40 + i }); live[i] = p; if (s.barker) { barker = p; p.onTalk((q) => { q.say('Катер «Одеса – Ланжерон» — вон тот, крайний. Садись и рули, я сегодня добрый.', 'The launch is the last one along. Hop in and steer — I am feeling generous today.', 6000); }, 'Спросить про прогулку'); } } }
      if (chars) { const crowd = hour >= 8.5 && hour < 23.8 ? hour > 21.5 ? 0.6 : hour > 16 ? 1 : 0.7 : hour > 6 && hour < 8.5 ? 0.2 : 0; walkers.forEach((k, i) => { const { q } = paths[k.path], d = Math.min(Math.hypot(q[0] - f.x, q[1] - f.z), Math.hypot(q[q.length - 2] - f.x, q[q.length - 1] - f.z)), want = (i * 7 % walkers.length) / walkers.length < crowd * Math.min(1, 0.4 + dens * 0.6) && d < 260; if (want && !k.h && budget > 0) { budget--; const spec = chars!.randomSpec(k.who, rngFor('mole-w', k.seed)), clip = k.v > 2 ? 'jog' : spec.style.walk; k.h = chars!.crowd.add(spec, { x: 0, y: DECK, z: 0, yaw: 0 }, clip); k.h.setSpeed(chars!.rateFor(spec, clip, k.v)); place(k, 0); } else if (!want && k.h) { k.h.remove(); k.h = null; } });
        const sail = on([10, 21], hour) && Math.hypot(bx - f.x, bz - f.z) < 150; if (sail && seated.length < aboard.length && budget > 0) { const a = aboard[seated.length], spec = chars.randomSpec(a.who, rngFor('mole-seat', seated.length)); seated.push(chars.crowd.add(spec, a, ['sitRelaxed', 'sitTalk', 'sit', 'sitPhone'][seated.length % 4])); } else if (!sail && seated.length) seated.splice(0).forEach((s) => s.remove()); }
      if (barker?.alive && (cry -= step) < 0) { const d = Math.hypot(bx - f.x, bz - f.z); if (d < 38) { const [t, g] = CRY[line++ % CRY.length]; barker.gesture('beckon'); barker.say(t, g, 5200); } cry = 13 + (line * 5 % 7); }
    },
    dispose() { dead = true; drop(); },
  };
}
