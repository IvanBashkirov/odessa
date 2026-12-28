// The Odesa funicular beside the stairs: two independent glass cabins (2005), an upper and a lower station, and a ride with a view of the port.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { Mountable, PlayerApi } from '@/systems/player/api';
import { Mason, Frame, disposeTree, placement, type LandmarkModule, type V3 } from '@/systems/landmarks/kit';
import { ringCentroid } from '@/shared/geom';
import osm from './osm.json';
import { DUKE } from '../primorsky_lib/site';
import { insetRing } from '../primorsky_lib/facade';
import { plaque, registerLamps } from '../primorsky_lib/parts';

const O = osm as any, LINE = O.w38138374.line as number[];
const A = { x: LINE[0], z: LINE[1] }, Z = { x: LINE[6], z: LINE[7] };
const D = Math.hypot(Z.x - A.x, Z.z - A.z), HEAD = (Math.atan2(Z.x - A.x, -(Z.z - A.z)) * 180) / Math.PI;
const TRACKS = [0.9, -3.5], S0 = 5.6, S1 = D - 4.4, DWELL = 24, TRAVEL = 78, CYCLE = 2 * (DWELL + TRAVEL), DROP = 0.72;
const WALL = 0xeadfc4, WHITE = 0xf2eee4, FRAME = 0x3a4a50;

/** keep the part of a ring where s*sign <= lim*sign */
function clip(r: number[], lim: number, sign: 1 | -1): number[] {
  const o: number[] = [], n = r.length / 2, f = (i: number) => (r[i * 2 + 1] - lim) * sign;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = f(i), c = f(j); if (a <= 0) o.push(r[i * 2], r[i * 2 + 1]); if (a * c < 0) { const t = a / (a - c); o.push(r[i * 2] + (r[j * 2] - r[i * 2]) * t, lim); } }
  return o;
}
type Edge = 'glass' | 'door' | 'portal';
function station(b: Mason, ring: number[], floor: number, base: number, pit: [number, number], sea: 1 | -1, kind: (i: number) => Edge, lod: 0 | 1) {
  const n = ring.length / 2, c = ringCentroid(ring), xs = ring.filter((_, i) => !(i % 2)), x0 = Math.min(...xs) + 0.15, x1 = Math.max(...xs) - 0.15, H = 4.1;
  const hall = clip(ring, sea > 0 ? pit[0] : pit[1], sea);
  b.mat('ashlar', 0xcdbf9d); b.prism(hall, base, floor, { top: false });
  b.mat('tiles', 0xb3aca1); b.cap([hall], floor, 1);
  const half = 1.3, cuts = [x0, TRACKS[1] - half, TRACKS[1] + half, TRACKS[0] - half, TRACKS[0] + half, x1];
  for (let i = 0; i < 6; i += 2) { b.mat('ashlar', 0xcdbf9d); b.box(cuts[i], base, pit[0], cuts[i + 1], floor - 0.02, pit[1], 'bt'); b.mat('tiles', 0xb3aca1); b.quad([cuts[i], floor, pit[1]], [cuts[i + 1], floor, pit[1]], [cuts[i + 1], floor, pit[0]], [cuts[i], floor, pit[0]]); }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let a = [ring[i * 2], ring[i * 2 + 1]], e = [ring[j * 2], ring[j * 2 + 1]];
    const ry0 = Math.atan2(-(e[1] - a[1]), e[0] - a[0]), nx = Math.sin(ry0), nz = Math.cos(ry0);
    if (((a[0] + e[0]) / 2 - c.x) * nx + ((a[1] + e[1]) / 2 - c.z) * nz < 0) [a, e] = [e, a];
    const L = Math.hypot(e[0] - a[0], e[1] - a[1]), k = kind(i);
    b.at({ x: a[0], y: floor, z: a[1], ry: Math.atan2(-(e[1] - a[1]), e[0] - a[0]) }, () => {
      b.mat('plaster', WALL); b.box(0, 3.15, -0.28, L, H, 0, '');
      if (k === 'portal') return;
      b.box(-0.02, 0, -0.28, 0.22, 3.15, 0, 'bt'); b.box(L - 0.22, 0, -0.28, L + 0.02, 3.15, 0, 'bt');
      b.mat('paint', FRAME);
      if (k === 'glass') { b.mat('plaster', WALL); b.box(0.22, 0, -0.28, L - 0.22, 0.5, 0, 'b'); b.mat('paint', FRAME); }
      const y0 = k === 'glass' ? 0.5 : 0, m = Math.max(1, Math.round((L - 0.44) / 1.5));
      if (!lod) for (let q = 0; q <= m; q++) { const x = 0.24 + ((L - 0.48) * q) / m; if (k === 'door' && q > 0 && q < m) continue; b.box(x - 0.035, y0, -0.18, x + 0.035, 3.15, -0.08, 'bt'); }
      b.box(0.22, 2.42, -0.17, L - 0.22, 2.5, -0.09, '');
      b.mat('clearglass', 0xd5e6ea); b.quad([0.22, k === 'door' ? 2.5 : y0, -0.13], [L - 0.22, k === 'door' ? 2.5 : y0, -0.13], [L - 0.22, 3.15, -0.13], [0.22, 3.15, -0.13]);
    });
  }
  b.mat('stone', WHITE); b.prism(insetRing(ring, -0.45), floor + H, floor + H + 0.28, { bottom: true });
  b.mat('tin', 0x9aa5a8); const up = insetRing(ring, 1.8); b.prism(insetRing(ring, 0.6), floor + H + 0.28, floor + H + 0.75, { top: false }); b.cap([insetRing(ring, 0.6)], floor + H + 0.75, 1); b.mat('clearglass', 0xd5e6ea); b.prism(insetRing(up, 0.5), floor + H + 0.75, floor + H + 1.3);
}

/** level glass cabin; −z is downhill; origin on the floor */
function cabin(b: Mason, slope: number) {
  const w = 1.12, l = 1.75, h = 2.45;
  b.mat('paint', 0x8b8f92); b.box(-w + 0.05, -0.02, -l + 0.05, w - 0.05, 0.03, l - 0.05, '');
  b.mat('paint', 0xf0efe9); b.box(-w, -0.18, -l, w, 0, l, '');
  for (const s of [-1, 1]) { b.box(s * w - 0.03, 0, -l, s * w + 0.03, 0.72, l, 'b'); b.box(-w, 0, s * l - 0.03, w, 0.72, s * l + 0.03, 'b'); }
  b.mat('paint', 0x1f5a8c); for (const s of [-1, 1]) { b.box(s * (w + 0.035) - 0.008, 0.2, -l, s * (w + 0.035) + 0.008, 0.42, l, ''); b.box(-w, 0.2, s * (l + 0.035) - 0.008, w, 0.42, s * (l + 0.035) + 0.008, ''); }
  b.mat('paint', 0x2f3a40);
  for (const x of [-w, w]) for (const z of [-l, -0.55, 0.55, l]) b.box(x - 0.035, 0.7, z - 0.035, x + 0.035, h, z + 0.035, 'bt');
  for (const x of [-0.02]) for (const z of [-l, l]) b.box(x, 0.7, z - 0.025, x + 0.04, h, z + 0.025, 'bt');
  b.mat('paint', 0xf0efe9); b.block(0, h, 0, 2 * w + 0.24, 0.2, 2 * l + 0.24, 0.07, true); b.block(0, h + 0.2, 0, 1.2, 0.16, 1.8, 0.05);
  b.mat('lampglass', 0xfff2dc); b.box(-0.12, h - 0.03, -l + 0.4, 0.12, h, l - 0.4, 't');
  b.mat('wood', 0x9a6b42); b.box(-w + 0.1, 0.42, l - 0.5, w - 0.1, 0.47, l - 0.08, ''); b.mat('iron', 0x9aa0a2); for (const x of [-0.8, 0.8]) b.box(x - 0.03, 0, l - 0.35, x + 0.03, 0.42, l - 0.25, '');
  for (const s of [-1, 1]) b.bar([s * (w - 0.08), 0.98, -l + 0.1], [s * (w - 0.08), 0.98, l - 0.5], 0.03);
  b.bar([-w + 0.1, 0.98, -l + 0.08], [w - 0.1, 0.98, -l + 0.08], 0.03);
  b.mat('clearglass', 0xcfe4ea); for (const s of [-1, 1]) { b.quad(...((s > 0 ? [[w, 0.72, l], [w, 0.72, -l], [w, h, -l], [w, h, l]] : [[-w, 0.72, -l], [-w, 0.72, l], [-w, h, l], [-w, h, -l]]) as [V3, V3, V3, V3])); b.quad(...((s > 0 ? [[-w, 0.72, l], [w, 0.72, l], [w, h, l], [-w, h, l]] : [[w, 0.72, -l], [-w, 0.72, -l], [-w, h, -l], [w, h, -l]]) as [V3, V3, V3, V3])); }
  // undercarriage following the rails
  b.mat('iron', 0x33383a); for (const x of [-0.62, 0.62]) { b.bar([x, -DROP + 0.22 - slope * 1.6, -1.6], [x, -DROP + 0.22 + slope * 1.6, 1.6], 0.12, 0.16); for (const z of [-1.3, 1.3]) { b.at({ x, y: -DROP + 0.17 + slope * z, z, rz: Math.PI / 2 }, () => b.lathe([[0, -0.05], [0.17, -0.05], [0.17, 0.05], [0, 0.05]], 14)); if (-DROP + 0.3 + slope * z < -0.2) b.box(x - 0.05, -DROP + 0.25 + slope * z, z - 0.05, x + 0.05, -0.17, z + 0.05, 'bt'); } }
}
const ease = (t: number) => { const a = 0.12, v = 1 / (1 - a); return t < a ? (v * t * t) / (2 * a) : t > 1 - a ? 1 - (v * (1 - t) ** 2) / (2 * a) : v * (t - a / 2); };
/** 0 = top, 1 = bottom */
function phase(t: number): { u: number; docked: 0 | 1 | -1; left: number } {
  t = ((t % CYCLE) + CYCLE) % CYCLE;
  if (t < DWELL) return { u: 0, docked: 0, left: DWELL - t }; t -= DWELL;
  if (t < TRAVEL) return { u: ease(t / TRAVEL), docked: -1, left: 0 }; t -= TRAVEL;
  if (t < DWELL) return { u: 1, docked: 1, left: DWELL - t }; t -= DWELL;
  return { u: 1 - ease(t / TRAVEL), docked: -1, left: 0 };
}

const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const K = new Frame(A.x, 0, A.z, HEAD), gh = (x: number, s: number) => { const p = K.toWorld(x, s); return ctx.terrain.heightAt(p.x, p.z); };
    const up = K.ringLocal(O.w163286014.polygons[0].outer), dn = K.ringLocal(O.w163286011.polygons[0].outer);
    const yU = ctx.terrain.heightAt(DUKE.x, DUKE.z) + 0.1, yL = gh(-1.3, D + 11) + 0.68, // high enough for the rails to stay above ground; three steps lead up to the doors
      slope = (yU - yL) / (S1 - S0), Y = (s: number) => yU - slope * (s - S0), rail = (s: number) => Y(s) - DROP;
    const upEnd = Math.max(...up.filter((_, i) => i % 2)), dnStart = Math.min(...dn.filter((_, i) => i % 2));
    const kU = (i: number): Edge => (i <= 2 ? 'portal' : i === 7 ? 'door' : 'glass'), kD = (i: number): Edge => (i === 14 || i === 15 ? 'portal' : i === 4 || i === 5 ? 'door' : 'glass');
    const steps = (i: number) => clip(insetRing(dn, -0.36 * i), S1 + 5, -1);
    const make = (lod: 0 | 1) => {
      const b = new Mason();
      station(b, up, yU, Math.min(gh(-1.3, upEnd + 1), yU) - 4, [S0 - 1.95, upEnd - 0.02], 1, kU, lod);
      station(b, dn, yL, yL - 3, [dnStart + 0.02, S1 + 1.95], -1, kD, lod);
      b.mat('granite', 0xa39d93); for (let i = 1; i <= 3; i++) b.prism(steps(i), yL - 1.5, yL - i * 0.17);
      // pit floors, beams, rails, sleepers and piers
      const a = S0 - 1.95, z = S1 + 1.95, n = lod ? 8 : 26;
      for (const x of TRACKS) for (let i = 0; i < n; i++) {
        const p = a + ((z - a) * i) / n, q = a + ((z - a) * (i + 1)) / n, w = 1.0;
        b.mat('concrete', 0xb9b4a8); b.quad([x - w, rail(q) - 0.16, q], [x + w, rail(q) - 0.16, q], [x + w, rail(p) - 0.16, p], [x - w, rail(p) - 0.16, p]);
        for (const s of [-1, 1]) { const v: V3[] = [[x + s * w, rail(p) - 0.85, p], [x + s * w, rail(q) - 0.85, q], [x + s * w, rail(q) - 0.16, q], [x + s * w, rail(p) - 0.16, p]]; if (s < 0) b.quad(v[0], v[1], v[2], v[3], [0.7, 0.7, 1, 1]); else b.quad(v[1], v[0], v[3], v[2], [0.7, 0.7, 1, 1]); }
        if (!lod) { b.mat('iron', 0x6d6a66); for (const s of [-0.62, 0.62]) b.bar([x + s, rail(p) - 0.06, p], [x + s, rail(q) - 0.06, q], 0.07, 0.13); b.bar([x, rail(p) - 0.02, p], [x, rail(q) - 0.02, q], 0.03); }
        const g = gh(x, p); if (i % 2 === 0 && p > upEnd && p < dnStart && rail(p) - 0.85 > g - 0.2) { b.mat('concrete', 0xaaa598); b.box(x - 0.8, g - 1, p - 0.3, x + 0.8, rail(p) - 0.8, p + 0.3, 'bt'); }
      }
      if (!lod) {
        b.mat('wood', 0x5d4b3a); for (const x of TRACKS) for (let s = a + 0.5; s < z; s += 1.1) b.box(x - 0.85, rail(s) - 0.18, s - 0.09, x + 0.85, rail(s) - 0.11, s + 0.09);
        // service stair with a handrail between the tracks
        const m = (TRACKS[0] + TRACKS[1]) / 2, c = Math.round((dnStart - upEnd) / 0.62); b.mat('concrete', 0xc4bfb2);
        for (let i = 0; i < c; i++) { const s = upEnd + ((dnStart - upEnd) * (i + 0.5)) / c; b.box(m - 0.45, rail(s) - 0.75, s - 0.33, m + 0.45, rail(s) - 0.3, s + 0.33); }
        b.mat('iron', 0x54605f); for (let s = upEnd + 1; s < dnStart - 2; s += 4) { b.bar([m + 0.45, rail(s) - 0.3, s], [m + 0.45, rail(s) + 0.6, s], 0.04); b.bar([m + 0.45, rail(s) + 0.6, s], [m + 0.45, rail(s + 4) + 0.6, s + 4], 0.045); }
      }
      return b;
    };
    const object = new THREE.Group(), low = new THREE.Group();
    object.add(make(0).build(ctx, { frame: K, name: 'funicular' })); low.add(make(1).build(ctx, { frame: K, name: 'funicular-low', shadow: false }));
    const mid = (r: number[], i: number) => { const n = r.length / 2, j = (i + 1) % n; return [(r[i * 2] + r[j * 2]) / 2, (r[i * 2 + 1] + r[j * 2 + 1]) / 2]; };
    const mu = mid(up, 7), md = [dn[10], dn[11]];
    plaque(ctx, object, K, 'ФУНІКУЛЕР', mu[0], yU + 3.62, mu[1] - 0.03, 0.62, Math.PI);
    { const l = Math.hypot(md[0] + 1.2, md[1] - D); plaque(ctx, object, K, 'ФУНІКУЛЕР', md[0], yL + 3.62, md[1] + 0.32, 0.62, Math.atan2(md[0] + 1.2, md[1] - D) * (l > 0 ? 1 : 0)); }

    // ── cabins
    const cars = TRACKS.map((x, i) => {
      const m = new Mason(); cabin(m, slope); const g = new THREE.Group(); g.name = 'funicular-cabin-' + i; g.userData.moving = true; g.add(m.build(ctx, { name: 'cabin' })); g.rotation.y = (-HEAD * Math.PI) / 180; object.add(g);
      const seat = new THREE.Object3D(); seat.position.set(0.35, 0.47, 1.4); g.add(seat);
      return { x, g, st: phase(0), prev: -2, speed: 0 };
    });
    let t = 6; const put = (dt: number) => cars.forEach((c, i) => {
      const old = c.st.u; c.st = phase(t + (i * CYCLE) / 2); const s = S0 + (S1 - S0) * c.st.u, p = K.toWorld(c.x, s); c.g.position.set(p.x, Y(s), p.z); c.speed = dt > 0 ? ((c.st.u - old) * (S1 - S0)) / dt : 0;
      if (c.prev !== -2 && c.prev !== c.st.docked && c.g.position.distanceToSquared(ctx.player.position) < 3600) (ctx.bus.emit as any)(c.st.docked < 0 ? 'transit:bell' : 'transit:doors', { x: p.x, y: Y(s) + 1, z: p.z, kind: 'funicular' });
      c.prev = c.st.docked;
    });
    put(0);
    const mx = (TRACKS[0] + TRACKS[1]) / 2, dock = (k: 0 | 1) => { const p = K.toWorld(mx, k ? S1 : S0); return new THREE.Vector3(p.x, k ? yL : yU, p.z); };
    const mounts: Mountable[] = cars.map((c) => ({
      kind: 'funicular', object: c.g, seat: c.g.children[1], camera: { distance: 7, height: 2.6, firstPerson: new THREE.Vector3(0, 1.62, -0.5) }, label: 'Фунікулер', cannotExitText: 'Зачекайте, доки кабіна зупиниться',
      get speed() { return c.speed; }, exitPoint: () => (c.st.docked < 0 ? null : dock(c.st.docked as 0 | 1)),
    }));
    let dead = false; const undo: (() => void)[] = [];
    void ctx.when<any>('interact').then((it) => { if (dead) return; cars.forEach((c, i) => { for (const k of [0, 1] as const) { const q = K.toWorld(c.x + (mx > c.x ? 1.3 : -1.3), k ? S1 : S0); undo.push(it.add({ id: `funicular:${i}:${k}`, position: new THREE.Vector3(q.x, (k ? yL : yU) + 1, q.z), radius: 3.2, action: 'enterExit', label: k ? 'Нагору, до Дюка' : 'Донизу, до порту', canUse: () => c.st.docked === k && c.st.left > 1.5, onUse: () => (ctx.player as unknown as PlayerApi).mount(mounts[i]) })); } }); });

    // ── collision
    const statics: StaticShape[] = [];
    const ringWalls = (r: number[], y: number, kind: (i: number) => Edge) => { const n = r.length / 2; for (let i = 0; i < n; i++) { const k = kind(i), j = (i + 1) % n; if (k !== 'door') statics.push(K.segment(r[i * 2], r[i * 2 + 1], r[j * 2], r[j * 2 + 1], 0.25, y - 6, y + (k === 'portal' ? 1.2 : 4), k === 'portal' ? 'fence' : 'building')); } };
    ringWalls(up, yU, kU); ringWalls(dn, yL, kD);
    for (const x of [TRACKS[1] - 1.1, TRACKS[0] + 1.1]) for (let i = 0; i < 8; i++) { const a = upEnd + ((dnStart - upEnd) * i) / 8, c = upEnd + ((dnStart - upEnd) * (i + 1)) / 8; statics.push(K.segment(x, a, x, c, 0.2, rail(c) - 4, rail(a) + 0.4, 'fence')); }
    const surfaces = [K.surface(up, () => yU, 5, 'tiles'), K.surface(dn, () => yL, 1, 'tiles'), ...[1, 2, 3].map((i) => K.surface(steps(i), () => yL - i * 0.17, 1, 'stone')), K.surface(up, () => yU + 4.85, 0.75, 'metal'), K.surface(dn, () => yL + 4.85, 0.75, 'metal')];
    const w = (x: number, s: number, y: number, range: number) => { const p = K.toWorld(x, s); return { x: p.x, y, z: p.z, color: 0xffe2b8, range, intensity: 0.9, kind: 'facade' }; };
    undo.push(registerLamps(ctx, 'landmark:funicular', [w(mx, 1, yU + 3.4, 14), w(mx, S1 + 5, yL + 3.4, 14)]));
    void placement;
    return { object, low, collision: { statics, surfaces }, update(dt) { t += dt; put(dt); }, dispose() { dead = true; if (mounts.includes((ctx.player as any).mounted)) (ctx.player as any).unmount?.(); undo.forEach((f) => f()); disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
