// Activities are written as plain async functions against a `Run`: every wait is polled from the game loop, so pausing the
// loop pauses the story, and stopping the activity rejects whatever it is waiting for and undoes everything it set up.
import * as THREE from 'three';
import type { Line, Tx } from '../api';
import type { InputAction } from '@/core/api';
import type { Game } from './game';
import { L } from './text';
import { clearLine, yardPath } from './path';

export class Stopped extends Error { constructor() { super('stopped'); } }
type Poll = { fn: (dt: number) => any; ok: (v: any) => void; no: (e: any) => void };

export class Run {
  alive = true;
  /** set by the activity when it ended well */
  done = false; score: number | undefined;
  private polls: Poll[] = [];
  private ticks = new Set<(dt: number) => void>();
  private ends: (() => void)[] = [];
  private marks = new Set<string>();
  constructor(readonly g: Game, readonly id: string) {}

  /** resolves with the first truthy value of fn */
  until<T>(fn: (dt: number) => T | false | null | undefined | 0 | ''): Promise<T> {
    if (!this.alive) return Promise.reject(new Stopped());
    return new Promise((ok, no) => this.polls.push({ fn, ok, no }));
  }
  wait(s: number) { let t = 0; return this.until((dt) => (t += dt) >= s); }
  /** every frame while the activity runs; returns stop() */
  tick(fn: (dt: number) => void) { this.ticks.add(fn); return () => { this.ticks.delete(fn); }; }
  onEnd(fn: () => void) { if (this.alive) this.ends.push(fn); else fn(); return fn; }

  update(dt: number) {
    for (const f of [...this.ticks]) { try { f(dt); } catch (e) { console.error(`[gameplay] ${this.id} tick`, e); this.ticks.delete(f); } }
    for (const p of [...this.polls]) {
      let v: any; try { v = p.fn(dt); } catch (e) { this.polls.splice(this.polls.indexOf(p), 1); p.no(e); continue; }
      if (v) { const i = this.polls.indexOf(p); if (i >= 0) this.polls.splice(i, 1); p.ok(v); }
    }
  }
  close() {
    if (!this.alive) return; this.alive = false;
    for (const p of this.polls.splice(0)) p.no(new Stopped());
    this.ticks.clear();
    for (const f of this.ends.reverse()) { try { f(); } catch (e) { console.error(`[gameplay] ${this.id} cleanup`, e); } }
    for (const m of this.marks) this.g.map?.marker(m, null);
    this.g.goal(null);
  }

  // ── the player's to-do line and the map
  goal(title: Tx | string, detail?: Tx | string, progress?: string) { this.g.goal({ title: L(title), detail: detail ? L(detail) : undefined, progress }); }
  mark(key: string, p: { x: number; z: number } | null, label?: Tx | string, color = '#c9962e') {
    const id = `act:${this.id}:${key}`;
    if (p) { this.marks.add(id); this.g.map?.marker(id, { x: p.x, z: p.z, label: label ? L(label) : undefined, color }); } else { this.marks.delete(id); this.g.map?.marker(id, null); }
  }
  /** GPS line on the map; cleared when the activity ends or with null */
  lead(p: { x: number; z: number; name?: Tx | string } | null) {
    const m = this.g.map; if (!m) return;
    if (p) { m.setWaypoint({ x: p.x, z: p.z, name: p.name ? L(p.name) : undefined }); this.onEnd(() => { if (m.waypoint?.x === p.x && m.waypoint?.z === p.z) m.setWaypoint(null); }); } else m.setWaypoint(null);
  }
  /** the last metres, off the street map: the compass mark sits on the next corner until the person can be reached in a straight line */
  corner(key: string, to: { x: number; z: number }, label: Tx | string) {
    let t = 0, way: { x: number; z: number }[] | null = null, wt = 0;
    const off = this.tick((dt) => {
      if ((t -= dt) > 0) return; t = 0.5; wt -= 0.5; const q = this.g.pos; if (this.dist(to) > 48) { this.mark(key, to, label); return; }
      if (clearLine(this.g, q, to, q.y)) { this.mark(key, to, label); way = null; return; }
      if (!way || wt <= 0) { way = yardPath(this.g, q, to); wt = 4; } let p: { x: number; z: number } = to; if (way) for (let i = way.length - 1; i >= 0; i--) if (Math.hypot(way[i].x - q.x, way[i].z - q.z) > 1.2 && clearLine(this.g, q, way[i], q.y)) { p = way[i]; break; }
      this.mark(key, p, label);
    });
    return () => { off(); this.mark(key, null); };
  }
  /** wait until the player is within r metres */
  near(p: { x: number; z: number }, r: number, o: { onFoot?: boolean } = {}) {
    return this.until(() => { const q = this.g.pos; return Math.hypot(q.x - p.x, q.z - p.z) < r && !this.g.player.teleporting && (!o.onFoot || this.g.player.mode !== 'vehicle'); });
  }
  dist(p: { x: number; z: number }) { const q = this.g.pos; return Math.hypot(q.x - p.x, q.z - p.z); }
  /** offer "E — …" at a place and wait for it */
  use(p: THREE.Vector3 | (() => THREE.Vector3), radius: number, label: Tx | string, o: { action?: InputAction; mounted?: boolean; when?: () => boolean } = {}): Promise<void> {
    let hit = false;
    const off = this.g.interact(`${this.id}:use${Math.floor(this.g.ctx.elapsed * 1000)}`, p, radius, () => L(label), () => { hit = true; }, { priority: 5, action: o.action, whileMounted: o.mounted, canUse: o.when });
    this.onEnd(off);
    return this.until(() => hit).then(() => { off(); });
  }
  /** a spoken line; waits until it has been read */
  async say(who: string, line: Line, pause = 0.25) {
    const s = this.g.say(who, line) / 1000 + pause; let t = 0; this.g.skipped();
    await this.until((dt) => (t += dt) >= s || this.g.skipped());
  }
  /** a reply to choose; −1 never comes back: dismissing counts as `fallback` */
  async ask(who: string, line: Line, options: Line[], fallback = options.length - 1): Promise<number> {
    if (!this.alive) throw new Stopped();
    this.g.voice(who);
    const i = await this.g.ui.choices(who, line[0], line[1], options.map((o) => ({ text: o[0], gloss: o[1] })));
    if (!this.alive) throw new Stopped();
    return i < 0 ? fallback : i;
  }
  /** E belongs to this game for a while: nobody standing near answers it. `hit()` is true once per press */
  button(label: () => string) {
    let n = 0; const off = this.g.interact(`${this.id}:button`, () => this.g.pos, 3, label, () => { n++; }, { priority: 50 }); this.onEnd(off);
    return { hit: () => { const v = n > 0; n = 0; return v; }, off };
  }
  press(a: InputAction) { return this.until(() => this.g.ctx.input.pressed(a)); }
}
