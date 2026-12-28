// ?playertest=1 — deterministic controller test on a platform 500 m above the city, stepped synchronously at 60 Hz.
// Result: window.__playertest = { pass, results: [...] }.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { CollisionApiEx } from '@/systems/collision/api';
import { RADIUS, Walker, type Intent } from './controller';

const Y = 500, X = 1000, Z = -3000;
interface Res { name: string; ok: boolean; info: Record<string, unknown> }

export async function run(ctx: GameContext, _live: Walker) {
  const col = ctx.collision as unknown as CollisionApiEx, out: Res[] = [];
  const box = (x0: number, z0: number, x1: number, z1: number) => [X + x0, Z + z0, X + x1, Z + z0, X + x1, Z + z1, X + x0, Z + z1];
  const flat = (h: number) => () => Y + h;
  col.addSurfaces('ptest', [
    { ring: box(-100, -100, 100, 100), heightAt: flat(0), thickness: 1, tag: 'floor' },
    { ring: box(20, 0, 30, 4), heightAt: (x) => Y + (x - X - 20) * 0.3, thickness: 4, tag: 'ramp' },               // 16.7° ramp up to 3 m
    { ring: box(29.95, 0, 40, 4), heightAt: flat(3), thickness: 4, tag: 'deck' },
    { ring: box(20, 10, 26, 14), heightAt: (x) => Y + Math.min(20, Math.floor((x - X - 20) / 0.3) + 1) * 0.15, thickness: 4, tag: 'stairs' }, // 20 treads
    { ring: box(25.95, 10, 36, 14), heightAt: flat(3), thickness: 4, tag: 'deck' },
    { ring: box(0, 40, 40, 50), heightAt: flat(0.15), thickness: 0.3, tag: 'kerb' },
    { ring: box(0, 60, 40, 70), heightAt: flat(5), thickness: 0.6, tag: 'bridge' },
  ]);
  const st: StaticShape[] = [
    { kind: 'poly', ring: box(-60, -10, -50, 10), y0: Y, y1: Y + 8, tag: 'building' },
    { kind: 'segment', ax: X - 40, az: Z - 20, bx: X - 40, bz: Z + 20, thickness: 0.1, y0: Y, y1: Y + 2.4, tag: 'fence' },
    { kind: 'poly', ring: box(-20, -20, -10, -10), y0: Y, y1: Y + 8, tag: 'box' },
    { kind: 'segment', ax: X - 30, az: Z + 30, bx: X - 20, bz: Z + 30, thickness: 0.4, y0: Y, y1: Y + 3, tag: 'wallA' },
    { kind: 'segment', ax: X - 20, az: Z + 30, bx: X - 20, bz: Z + 20, thickness: 0.4, y0: Y, y1: Y + 3, tag: 'wallB' },
    { kind: 'poly', ring: box(50, -2, 52, 2), y0: Y, y1: Y + 1, tag: 'low' },
  ];
  col.addStatic('ptest', st);
  const w = new Walker(ctx, () => null);
  const I = (o: Partial<Intent>): Intent => ({ x: 0, z: 0, sprint: false, jump: false, jumpHeld: false, face: null, ...o });
  interface Tr { x: number; y: number; z: number; vy: number; }
  const go = (x: number, z: number, secs: number, f: (t: number) => Partial<Intent>, y = 0) => {
    w.place(X + x, Y + y, Z + z, 0); w.events.length = 0; w.stepLength = 0;
    const tr: Tr[] = []; const n = Math.round(secs * 60);
    for (let i = 0; i < n; i++) { w.update(1 / 60, I(f(i / 60))); tr.push({ x: w.pos.x - X, y: w.pos.y - Y, z: w.pos.z - Z, vy: w.pos.y - Y + w.yOff }); }
    return tr;
  };
  /** largest second difference of the horizontal track = jitter (m per frame²) */
  const jerk = (tr: Tr[], from = 0) => { let m = 0; for (let i = Math.max(2, from); i < tr.length; i++) m = Math.max(m, Math.hypot(tr[i].x - 2 * tr[i - 1].x + tr[i - 2].x, tr[i].z - 2 * tr[i - 1].z + tr[i - 2].z)); return +m.toFixed(5); };
  const vis = (tr: Tr[]) => { let m = 0; for (let i = 1; i < tr.length; i++) m = Math.max(m, Math.abs(tr[i].vy - tr[i - 1].vy)); return +m.toFixed(4); };
  const add = (name: string, ok: boolean, info: Record<string, unknown>) => { out.push({ name, ok, info }); };
  const last = (tr: Tr[]) => tr[tr.length - 1];
  const r3 = (v: number) => +v.toFixed(3);

  { // 1 straight walk, jog, sprint: speeds and smoothness
    const a = go(0, 0, 4, () => ({ x: 1 })), b = go(-90, -60, 5, () => ({ x: 1, sprint: true }));
    const va = (last(a).x - a[a.length - 61].x), vb = (last(b).x - b[b.length - 61].x);
    add('walk/sprint', Math.abs(va - 1.95) < 0.02 && Math.abs(vb - 6.7) < 0.05 && jerk(a) < 0.005 && jerk(b) < 0.005, { walk: r3(va), sprint: r3(vb), jerkWalk: jerk(a), jerkSprint: jerk(b), z: r3(last(a).z) });
  }
  { // 2 wall at 45°: slides, does not enter, no jitter
    const t = go(-46, -8, 4, () => ({ x: -0.7071, z: 0.7071 })), minX = Math.min(...t.map((p) => p.x)), e = last(t), slide = e.z - t[t.length - 61].z;
    add('wall 45°', minX >= -50 + RADIUS - 0.002 && slide > 1.0 && jerk(t, 180) < 0.002, { minX: r3(minX), slidePerSec: r3(slide), jerk: jerk(t, 180) });
  }
  { // 3 head-on sprint into a 10 cm fence
    const t = go(-30, 0, 4, () => ({ x: -1, sprint: true })), minX = Math.min(...t.map((p) => p.x));
    add('thin fence sprint', minX >= -39.95 + RADIUS - 0.002, { minX: r3(minX) });
  }
  { // 4 cars at 60 m/s with 10 fps frames against the same fence
    const m = col.moveCircle(X - 30, Z, X - 36, Z, 0.9, Y + 0.3, Y + 1.5), n = col.moveCircle(m.x, m.z, X - 48, Z, 0.9, Y + 0.3, Y + 1.5);
    add('driving speed', n.hit && n.x - X >= -39.95 + 0.9 - 0.002, { x: r3(n.x - X), nx: n.nx, tag: n.tag });
  }
  { // 5 concave corner: comes to rest
    const t = go(-24, 26, 4, () => ({ x: 0.7071, z: 0.7071 })), e = last(t), tail = t.slice(-60), wob = Math.max(...tail.map((p) => Math.hypot(p.x - e.x, p.z - e.z)));
    add('inner corner', e.x <= -20.2 - RADIUS + 0.003 && e.z <= 29.8 - RADIUS + 0.003 && wob < 0.002, { x: r3(e.x), z: r3(e.z), wobble: +wob.toFixed(5) });
  }
  { // 6 around a box: steer at the far corner, wall contact on the way
    const goal = [[-8, -8], [-8, -22], [-22, -22], [-22, -8]]; let g = 0, inside = 0; // CCW round trip hugging the walls
    w.place(X - 15, Y, Z - 8);
    let steps = 0, maxStep = 0;
    for (; steps < 60 * 60 && g < goal.length; steps++) {
      const dx = goal[g][0] - (w.pos.x - X), dz = goal[g][1] - (w.pos.z - Z), l = Math.hypot(dx, dz);
      if (l < 0.4) { g++; continue; }
      const ox = w.pos.x, oz = w.pos.z; w.update(1 / 60, I({ x: dx / l, z: dz / l })); maxStep = Math.max(maxStep, Math.hypot(w.pos.x - ox, w.pos.z - oz));
      const x = w.pos.x - X, z = w.pos.z - Z; if (x > -20 && x < -10 && z > -20 && z < -10) inside++;
    }
    add('round the box', g === 4 && inside === 0 && maxStep < 0.04, { corners: g, seconds: r3(steps / 60), inside, maxStep: r3(maxStep) });
  }
  { // 7 ramp up
    const t = go(17, 2, 9, () => ({ x: 1 })), e = last(t);
    add('ramp', Math.abs(e.y - 3) < 0.001 && vis(t) < 0.02 && jerk(t) < 0.006, { endY: r3(e.y), endX: r3(e.x), visualStep: vis(t), jerk: jerk(t) });
  }
  { // 8 stairs up, then down again (visual height must stay smooth although treads are 15 cm)
    const t = go(18, 12, 8, () => ({ x: 1 })), d = go(28, 12, 8, () => ({ x: -1 }), 3), air = d.filter((_, i) => i > 0 && d[i].y > d[i - 1].y + 1e-6).length;
    add('stairs', Math.abs(last(t).y - 3) < 0.001 && vis(t) < 0.05 && Math.abs(last(d).y) < 0.001 && vis(d) < 0.05 && air === 0, { up: r3(last(t).y), visUp: vis(t), down: r3(last(d).y), visDown: vis(d) });
  }
  { // 9 stairs from the side are a wall where they are high, a step where they are low
    const hi = go(24, 8, 3, () => ({ z: 1 })), lo = go(20.4, 8, 3, () => ({ z: 1 }));
    add('stair side', last(hi).z <= 10 - RADIUS + 0.01 && Math.abs(last(hi).y) < 0.001 && last(lo).z > 11 && last(lo).y > 0.1, { high: [r3(last(hi).z), r3(last(hi).y)], low: [r3(last(lo).z), r3(last(lo).y)] });
  }
  { // 10 kerb
    const t = go(10, 38, 2.5, () => ({ z: 1 })); add('kerb', Math.abs(last(t).y - 0.15) < 1e-6 && vis(t) < 0.05, { y: r3(last(t).y), visualStep: vis(t) });
  }
  { // 11 off a ledge: falls, lands, event
    const t = go(38, 2, 2.2, () => ({ x: 1 }), 3), land = w.events.find((e) => e.t === 'land') as any;
    add('ledge', Math.abs(last(t).y) < 0.001 && !!land && w.grounded, { y: r3(last(t).y), impact: land && r3(land.speed) });
  }
  { // 12 under and over a bridge
    const u = go(10, 57, 8, () => ({ z: 1 })), o = go(10, 62, 3, () => ({ x: 1 }), 5);
    add('bridge', last(u).z > 71 && Math.max(...u.map((p) => p.y)) < 0.001 && Math.abs(last(o).y - 5) < 0.001, { under: r3(last(u).z), over: r3(last(o).y) });
  }
  { // 13 jump height, and climbing onto a 1 m block
    const j = go(0, 0, 1.5, (t) => ({ jump: t < 0.01, jumpHeld: true })), apex = Math.max(...j.map((p) => p.y));
    const m = go(46, 0, 3.5, (t) => ({ x: 1, jump: t > 1.9 && t < 1.92, jumpHeld: t > 1.9 })), top = Math.max(...m.map((p) => p.y));
    add('jump/mantle', apex > 0.7 && apex < 0.9 && Math.abs(last(j).y) < 1e-6 && Math.abs(top - 1) < 0.25 && w.events.some((e) => e.t === 'mantle'), { apex: r3(apex), top: r3(top), end: r3(last(m).x) });
  }
  { // 14 frame-rate independence
    const run = (dt: number) => { w.place(X, Y, Z); for (let t = 0; t < 3 - 1e-6; t += dt) w.update(dt, I({ x: 1, sprint: true })); return w.pos.x + w.vel.x * w.lead - X; };
    const a = run(1 / 60), b = run(1 / 144), c = run(1 / 30); add('dt independence', Math.max(Math.abs(a - b), Math.abs(a - c)) < 0.08, { hz60: r3(a), hz144: r3(b), hz30: r3(c) });
  }
  { // 14b walking pace and jump height at 30, 60 and 120 Hz
    const r = [30, 60, 120].map((hz) => {
      w.place(X, Y, Z); for (let i = 0; i < 2 * hz; i++) w.update(1 / hz, I({ x: 1 })); const v = w.speed, x = w.pos.x + w.vel.x * w.lead - X;
      w.place(X, Y, Z); let top = 0; for (let i = 0; i < hz; i++) { w.update(1 / hz, I({ jump: i === 0, jumpHeld: true })); top = Math.max(top, w.pos.y - Y); }
      return { hz, v: r3(v), x: r3(x), top: r3(top) };
    });
    add('30/60/120 Hz', r.every((q) => Math.abs(q.v - r[1].v) < 0.01 && Math.abs(q.x - r[1].x) < 0.04 && Math.abs(q.top - r[1].top) < 0.03), Object.fromEntries(r.map((q) => [q.hz, [q.v, q.x, q.top]])));
  }
  { // 14c a trench 1.1 m deep (railway platform): step down, then out again just by walking; and a riser inside one patch
    col.addSurfaces('ptest2', [{ ring: box(60, 20, 70, 30), heightAt: flat(1.1), thickness: 1.1, tag: 'platform' }, { ring: box(72, 20, 82, 30), heightAt: flat(1.1), thickness: 1.1, tag: 'platform' },
      { ring: box(60, 40, 80, 50), heightAt: (x) => Y + (x - X > 70 ? 1 : 0.1), thickness: 0.2, tag: 'wood' }]);
    const t = go(68, 25, 5, () => ({ x: 1 }), 1.1), low = Math.min(...t.map((p) => p.y)), t2 = go(66, 45, 4, () => ({ x: 1 }), 0.1);
    add('platform trench', low < 0.01 && last(t).x > 73 && Math.abs(last(t).y - 1.1) < 0.01, { low: r3(low), endX: r3(last(t).x), endY: r3(last(t).y) });
    add('riser inside a patch', last(t2).x > 70.5 && Math.abs(last(t2).y - 1) < 0.01, { endX: r3(last(t2).x), endY: r3(last(t2).y) });
    col.removeGroup('ptest2');
  }
  { // 15 rays
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const h = col.raycast(V(X, Y + 1, Z), V(-1, 0, 0), 100), d = col.raycast(V(X, Y + 3, Z), V(0, -1, 0), 10), up = col.raycast(V(X + 10, Y + 1, Z + 65), V(0, 1, 0), 10), miss = col.raycast(V(X, Y + 1, Z), V(0, 0, -1), 50);
    add('raycast', !!h && Math.abs(h.distance - 39.95) < 0.01 && !!d && Math.abs(d.distance - 3) < 0.01 && !!up && Math.abs(up.distance - 3.4) < 0.02 && up.normal.y < 0 && !miss, { fence: h && r3(h.distance), floor: d && r3(d.distance), under: up && r3(up.distance), miss: !miss });
  }
  col.removeGroup('ptest');
  { // 16 speed with 20k shapes: dense city around the walker
    const shapes: StaticShape[] = [];
    for (let i = 0; i < 100; i++) for (let j = 0; j < 100; j++) {
      const x = X + (i - 50) * 14, z = Z + (j - 50) * 14;
      shapes.push({ kind: 'poly', ring: [x, z, x + 10, z, x + 10, z + 4, x + 6, z + 4, x + 6, z + 10, x, z + 10], y0: Y, y1: Y + 12 }, { kind: 'circle', x: x + 12, z: z + 12, r: 0.3, y0: Y, y1: Y + 5 });
    }
    let t0 = performance.now(); col.addStatic('perf', shapes); col.addSurfaces('perf', [{ ring: box(-800, -800, 800, 800), heightAt: flat(0), tag: 'floor' }]); const tAdd = performance.now() - t0;
    w.place(X + 12, Y, Z + 5); t0 = performance.now(); const N = 6000;
    for (let i = 0; i < N; i++) w.update(1 / 60, I({ x: Math.sin(i / 200), z: Math.cos(i / 200), sprint: true }));
    const tMove = (performance.now() - t0) / N; t0 = performance.now();
    const o = new THREE.Vector3(), d = new THREE.Vector3(); for (let i = 0; i < 2000; i++) { o.set(X + 12, Y + 1.5, Z + 5); d.set(Math.sin(i), 0.1, Math.cos(i)); col.raycast(o, d, 60); }
    const tRay = (performance.now() - t0) / 2000; t0 = performance.now(); col.removeGroup('perf'); const tDel = performance.now() - t0;
    add('perf 20k shapes', tMove < 0.2, { msPerWalkerTick: +tMove.toFixed(4), msPerRay60m: +tRay.toFixed(4), addMs: r3(tAdd), removeMs: r3(tDel), left: col.stats() });
  }
  const pass = out.every((r) => r.ok);
  (window as any).__playertest = { pass, results: out };
  for (const r of out) console.log(`[playertest] ${r.ok ? 'ok  ' : 'FAIL'} ${r.name} ${JSON.stringify(r.info)}`);
  console.log(`[playertest] ${pass ? 'ALL PASS' : 'FAILURES'}`);
}
