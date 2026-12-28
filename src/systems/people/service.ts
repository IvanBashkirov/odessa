// The published `people` service.
import * as THREE from 'three';
import { rngFor } from '@/shared/rng';
import type { CharacterSpec } from '@/systems/characters/api';
import type { PeopleApi, PersonHandle, SpawnOpts, VignetteHandle } from './api';
import type { Person } from './person';
import { dress, SCENES, type Scenes, steps } from './scenes';
import { heading, headingOf, yawOf } from './util';
import type { Voice } from './voice';
import type { World } from './world';

export function makeService(w: World, scenes: Scenes, voice: Voice): PeopleApi {
  const handles = new WeakMap<Person, PersonHandle>(), P = (p: Person): PersonHandle => { let h = handles.get(p); if (!h) handles.set(p, (h = wrapPerson(p))); return h; };
  const own = (p: Person) => { p.gone2++; p.origin = 'api'; p.scene = null; p.after = null; p.kerb = null; p.then = null; p.leader = null; if (p.arrived) { const a = p.arrived; p.arrived = null; a(false); } p.route = null; };
  function wrapPerson(p: Person): PersonHandle {
    return {
      id: p.id, spec: p.spec, archetype: p.arch, get x() { return p.x; }, get y() { return p.y; }, get z() { return p.z; }, get heading() { return headingOf(p.yaw); }, get alive() { return p.alive; }, get name() { return voice.name(p); }, set name(v) { p.name = v; },
      stay(clips, hd) { if (!p.alive) return; own(p); w.stay(p, steps(w, clips?.length ? clips : [p.spec.style.idle]), { face: hd === undefined ? undefined : yawOf(hd), seat: clips?.some((c) => w.ch.clips[c]?.tags.includes('seat')) ? 0.45 : 0 }); },
      walk() { if (!p.alive) return; own(p); w.leave(p); },
      goTo(x, z, o) { return new Promise<boolean>((res) => {
        const R = w.roads, st = w.street; if (!p.alive) return res(false); own(p); const tok = ++p.gone2; p.fixedY = false; p.seat = 0; const direct = Math.hypot(x - p.x, z - p.z); if (o?.run) { p.v = 2.9; p.hurry = 1e9; } const end = (ok: boolean) => { if (!p.alive || p.gone2 !== tok || (!ok && Math.hypot(x - p.x, z - p.z) > 60)) return res(false); w.walkTo(p, x, z, () => { p.hurry = 0; w.stay(p, steps(w, [p.spec.style.idle])); res(Math.hypot(p.x - x, p.z - z) < 2.5); }); };
        const o3 = new THREE.Vector3(p.x, p.y + 0.6, p.z), clear = direct < 60 && !w.ctx.collision.raycast(o3, new THREE.Vector3(x - p.x, 0, z - p.z).normalize(), Math.max(0.1, direct - 0.5)); const r = direct > 14 && !clear && R && st ? R.walk.route(p, { x, z }) : null; if (!r || !st) { if (direct > 60) return res(false); return end(true); }
        const n = R!.walk.nearest(p.x, p.z, 400)!; w.walkTo(p, n.x, n.z, () => { const f = r.edges[0]; w.mover.start(p, st, f.edge, n.s, f.dir); p.origin = 'api'; p.route = r.edges.slice(1).map((e) => ({ edge: e.edge, dir: e.dir })); p.arrived = end; }); }); },
      follow(on) { if (!p.alive) return; own(p); if (on) follow.add(p); else { follow.delete(p); w.stay(p, steps(w, [p.spec.style.idle])); } },
      gesture(c) { if (!p.alive) return; if (p.mode === 'stay' && !p.seat) { p.busyTalk = w.ch.clips[c]?.duration ?? 2; p.body.play(c, 0.25); } else p.body.gesture(c); },
      look(at) { p.watch = at === null ? null : at === 'player' ? 'player' : new THREE.Vector3(at.x, at.y, at.z); },
      say(t, g, ms) { if (p.alive) voice.say(p, t, g, ms); }, onTalk(fn, label) { p.talkFn = fn ? () => fn(P(p)) : null; p.talkLabel = label ?? null; },
      remove() { follow.delete(p); w.remove(p); },
    };
  }
  const follow = new Set<Person>();
  /** followers walk to a spot beside the player */
  const tick = () => { const pl = w.ctx.player.position; for (const p of follow) { if (!p.alive) { follow.delete(p); continue; } const d = Math.hypot(pl.x - p.x, pl.z - p.z); if (d > 2.4) { const k = 1.5 / d; p.mode = 'goto'; p.gx = pl.x + (p.x - pl.x) * k; p.gz = pl.z + (p.z - pl.z) * k; p.gt = 0; p.hurry = d > 5 ? 0.5 : 0; p.then = () => w.stay(p, steps(w, [p.spec.style.idle]), { face: yawOf(heading(pl.x - p.x, pl.z - p.z)) }); if (d > 45) { p.x = pl.x + 2; p.z = pl.z; p.y = pl.y; } } } };
  const api: PeopleApi & { tick(): void } = {
    tick,
    spawn(who: string | CharacterSpec, o: SpawnOpts) {
      const clips = o.clips ?? [], r = rngFor('api', o.seed ?? o.x, o.z), d = typeof who === 'string' ? clips.length ? dress(w, who, r, clips) : { spec: w.ch.randomSpec(who, r), clips: [] as string[] } : { spec: who, clips }; const list = d.clips.length ? d.clips : [d.spec.style.idle], y = w.ctx.collision.groundAt(o.x, o.z, o.y !== undefined ? o.y + 0.6 : undefined, 0.5), seat = list.some((c) => w.ch.clips[c]?.tags.includes('seat')) ? o.seat ?? 0.45 : 0;
      const p = w.add(d.spec, o.x, y + (seat ? seat - 0.45 : 0), o.z, o.heading ?? 0, list[0], o.persistent === false ? 'ambient' : 'api'); p.name = o.name ?? null; p.group = o.group ?? null; p.solid = true; p.fixedY = !!seat && Math.abs(seat - 0.45) > 0.01; w.stay(p, steps(w, list), { seat }); const h = P(p); if (o.onTalk) h.onTalk(o.onTalk, o.talkLabel); if (o.behavior === 'walk') h.walk(); if (o.behavior === 'goto' && o.goal) void h.goTo(o.goal.x, o.goal.z); return h;
    },
    vignette(kind, at): VignetteHandle | null { if (!SCENES[kind]) return null; const id = `api:${kind}:${Math.round(at.x * 10)}:${Math.round(at.z * 10)}`, s = scenes.make({ id, kind, x: at.x, z: at.z, h: at.heading, y: at.y, seed: at.seed }, true); if (!s) return null; return { id, kind, get people() { return s.people.map(P); }, get alive() { return s.alive; }, remove() { scenes.kill(id); } }; },
    get vignettes() { return Object.keys(SCENES); },
    near(x, z, r, a) { return w.people.filter((p) => (!a || p.arch === a) && Math.hypot(p.x - x, p.z - z) < r).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z)).map(P); },
    keepClear: (x, z, r = 1.5, ms = 5000) => w.keep(x, z, x, z, r, ms),
    keepClearLine: (a, b, r = 0.7, ms = 5000) => w.keep(a.x, a.z, b.x, b.z, r, ms),
    exclude: (x, z, r) => w.exclude(x, z, r),
    board(x, z, door, n) { const l = w.people.filter((p) => p.tag === 'stop' && p.mode === 'stay' && Math.hypot(p.x - x, p.z - z) < 14).slice(0, n); l.forEach((p, i) => { p.tag = ''; p.origin = 'ambient'; w.stay(p, steps(w, ['idle']), { for: 0.2 + i * 0.5, then: () => w.walkTo(p, door.x, door.z, () => w.remove(p)) }); }); return l.length; },
    alight(door, n) { const r = w.rng, A = ['woman', 'man', 'shopper', 'student', 'matron', 'uncle', 'babushka', 'teen']; for (let i = 0; i < n; i++) setTimeout(() => { const a = (door.heading * Math.PI) / 180, p = w.add(w.make(A[Math.floor(r() * A.length)], rngFor('alight', w.ctx.frame, i)), door.x, w.ctx.collision.groundAt(door.x, door.z), door.z, door.heading, 'walk', 'ambient'); w.walkTo(p, door.x + Math.sin(a) * 2 + r() - 0.5, door.z - Math.cos(a) * 2 + r() - 0.5, () => w.leave(p)); }, i * 650); },
    get stats() { return w.stats; },
  };
  return api;
}
