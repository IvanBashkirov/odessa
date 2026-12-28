// Named people of the stories. They exist only while the player is near, and never stand in a wall.
import * as THREE from 'three';
import type { DynamicBody } from '@/core/api';
import type { Character, CharacterSpec, CharactersApi } from '@/systems/characters/api';
import { rngFor } from '@/shared/rng';
import type { Game } from './game';
import type { Tx } from '../api';
import { L } from './text';

export interface Part {
  id: string; who: string; name: string; x: number; z: number; y?: number; heading: number;
  /** idle clips, cycled */
  clips?: string[];
  /** seat height above the floor; `clips` must be seated ones */
  seat?: number;
  talk?: { label: Tx; fn: () => void; when?: () => boolean };
  /** looked at from this far (default 70 m) */
  range?: number;
  /** asked when they appear: a better place than x, z if the world offers one */
  snap?: () => { x: number; y: number; z: number; heading?: number } | null;
  /** behind a counter: stands at x, z whatever is around */
  exact?: boolean;
  /** true while what they stand on is still loading */
  wait?: () => boolean;
  spec?: (s: CharacterSpec) => void;
  /** hours when they are out, e.g. [8, 22] */
  hours?: [number, number];
}
export class Actor {
  me: Character | null = null; body: DynamicBody | null = null;
  x: number; z: number; y: number; heading: number; gone = false;
  private off: (() => void) | null = null; private clipT = 0; private ci = 0; private goal: { x: number; z: number; v: number; done: () => void } | null = null; private placed = false; private raised = -1e9;
  readonly anchor = new THREE.Vector3();
  constructor(private g: Game, readonly p: Part) { this.x = p.x; this.z = p.z; this.y = p.y ?? 0; this.heading = p.heading; }
  get name() { return this.p.name; }
  private settle() {
    const s = this.p.snap?.(); if (s) { this.x = s.x; this.z = s.z; this.heading = s.heading ?? this.heading; }
    if (this.p.seat === undefined && !this.p.exact) { const c = this.g.stand(this.x, this.z, s?.y ?? this.p.y); this.x = c.x; this.z = c.z; this.y = c.y; } else this.y = this.g.ground(this.x, this.z, this.p.y); this.placed = true; this.anchor.set(this.x, this.y, this.z);
  }
  /** straight-line stroll; for a few metres only */
  walkTo(x: number, z: number, v = 1.2): Promise<void> { return new Promise((done) => { this.goal = { x, z, v, done }; }); }
  gesture(c: string) { const k = this.g.ctx.use<CharactersApi>('characters')?.clips; if (k?.[c]) this.me?.play(c, { layer: 'upper', loop: false }); }
  play(c: string, loop = true) { const k = this.g.ctx.use<CharactersApi>('characters')?.clips; if (k?.[c]) { this.me?.play(c, { loop, fade: 0.35 }); this.clipT = 1e9; } }
  idle() { this.clipT = 0; }
  update(dt: number) {
    const q = this.g.pos, d = Math.hypot(q.x - this.x, q.z - this.z), R = this.p.range ?? 70, t = this.g.ctx.time.hours, H = this.p.hours;
    const out = !H || (H[0] < H[1] ? t >= H[0] && t < H[1] : t >= H[0] || t < H[1]);
    const chars = this.g.ctx.use<CharactersApi>('characters');
    if (!this.me) {
      if (d > R || !out || !chars || this.g.player.teleporting || !this.g.ctx.terrain.ready || (this.p.wait?.() && d > 6)) return;
      this.settle();
      const s = chars.randomSpec(chars.archetypes.includes(this.p.who) ? this.p.who : 'man', rngFor('gp', this.p.id)); this.p.spec?.(s);
      this.me = chars.create(s); this.g.ctx.scene.add(this.me.object); this.clipT = 0;
      if (this.p.seat === undefined) { this.body = { x: this.x, z: this.z, r: 0.3, y0: this.y, y1: this.y + 1.75, tag: 'person', ref: this, solid: true }; this.g.ctx.collision.addDynamic(this.body); }
      if (this.p.talk) { const T = this.p.talk; this.off = this.g.interact(`talk:${this.p.id}`, () => this.anchor, 2.6, () => L(T.label), () => T.fn(), { priority: 4, canUse: T.when }); }
    }
    if (d > R + 20 || !out && d > 25) { this.hide(); return; }
    const me = this.me!;
    if (this.goal) {
      const dx = this.goal.x - this.x, dz = this.goal.z - this.z, l = Math.hypot(dx, dz), st = this.goal.v * dt;
      if (l <= st + 0.05) { const f = this.goal.done; this.goal = null; me.setLocomotion(0); this.clipT = 0; f(); } else {
        this.x += dx / l * st; this.z += dz / l * st; this.y = this.g.ground(this.x, this.z, this.y + 0.3);
        const w = (Math.atan2(dx, -dz) * 180) / Math.PI; this.heading += (((w - this.heading + 540) % 360) - 180) * Math.min(1, dt * 7); me.setLocomotion(this.goal.v);
      }
      this.anchor.set(this.x, this.y, this.z);
    } else if ((this.clipT -= dt) <= 0) {
      const C = this.p.clips ?? [me.spec.style.idle, ...me.spec.style.extra.filter((c) => !chars!.clips[c]?.tags.some((q) => /seat|wall|rail|lying|water/.test(q))).slice(0, 2)];
      const c = C[this.ci++ % C.length], ok = chars!.clips[c] ? c : 'idle'; me.play(ok, { fade: 0.5 }); this.clipT = Math.max(5, (chars!.clips[ok]?.duration ?? 5) * 2);
    }
    if (this.body) { this.body.x = this.x; this.body.z = this.z; this.body.y0 = this.y; this.body.y1 = this.y + 1.75; }
    me.object.position.set(this.x, this.y, this.z); me.object.rotation.y = Math.PI - (this.heading * Math.PI) / 180;
    me.lookAt(d < 5 && this.p.who !== 'chess_player' ? tmp.copy(q).setY(q.y + 1.6) : null);
    if (d < 45 || this.g.ctx.frame % 3 === 0) me.update(d < 45 ? dt : dt * 3);
  }
  hide() { if (!this.me) return; this.off?.(); this.off = null; if (this.body) this.g.ctx.collision.removeDynamic(this.body); this.body = null; this.me.object.removeFromParent(); this.me.dispose(); this.me = null; }
  remove() { this.gone = true; this.goal = null; this.hide(); this.g.cast.drop(this); }
}
const tmp = new THREE.Vector3();
export class Cast {
  private all = new Set<Actor>();
  constructor(private g: Game) {}
  add(p: Part): Actor { const a = new Actor(this.g, p); this.all.add(a); return a; }
  drop(a: Actor) { this.all.delete(a); }
  update(dt: number) { for (const a of this.all) a.update(dt); }
}
