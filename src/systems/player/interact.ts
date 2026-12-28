// "Press E to …": registry of usable things, spatially hashed so benches by the thousand cost nothing.
import * as THREE from 'three';
import type { GameContext, InputAction } from '@/core/api';
import type { InteractApi, Interaction, PlayerApi } from './api';

const CELL = 12;
const k = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);

export class Interact implements InteractApi {
  private all = new Map<string, Interaction>();
  private grid = new Map<number, Interaction[]>();
  private big: Interaction[] = [];     // static but with a radius larger than a cell
  private moving = new Set<Interaction>();
  private hints = new Map<InputAction, { it: Interaction; text: string; off: () => void }>();
  current: Interaction | null = null;

  add(i: Interaction) {
    this.remove(i.id);
    this.all.set(i.id, i);
    if (typeof i.position === 'function') this.moving.add(i);
    else if (i.radius > CELL) this.big.push(i);
    else { const key = k(i.position.x, i.position.z), l = this.grid.get(key); if (l) l.push(i); else this.grid.set(key, [i]); }
    return () => { if (this.all.get(i.id) === i) this.remove(i.id); };
  }
  remove(id: string) {
    const i = this.all.get(id);
    if (!i) return;
    this.all.delete(id); this.moving.delete(i);
    if (typeof i.position !== 'function') {
      const b = this.big.indexOf(i); if (b >= 0) this.big.splice(b, 1);
      const key = k(i.position.x, i.position.z), l = this.grid.get(key), n = l ? l.indexOf(i) : -1;
      if (n >= 0) { l!.splice(n, 1); if (!l!.length) this.grid.delete(key); }
    }
  }

  private clearHints(keep?: Set<InputAction>) { for (const [a, h] of [...this.hints]) if (!keep?.has(a)) { h.off(); this.hints.delete(a); } }

  update(ctx: GameContext, player: PlayerApi, eye: { heading: number }, extra: Interaction[]) {
    if (ctx.input.captured || player.frozen || player.teleporting || player.mode === 'cutscene') { this.clearHints(); this.current = null; return; }
    const p = player.position, h = (eye.heading * Math.PI) / 180, fx = Math.sin(h), fz = -Math.cos(h);
    const best = new Map<InputAction, { it: Interaction; score: number }>();
    const consider = (i: Interaction) => {
      if (player.mounted && !i.whileMounted) return;
      let q: THREE.Vector3;
      try { q = typeof i.position === 'function' ? i.position() : i.position; } catch { return; }
      if (!q) return;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d > i.radius || Math.abs(q.y - p.y) > 2.2) return;
      try { if (i.canUse && !i.canUse(ctx)) return; } catch { return; }
      // nearer and more in view is better; priority dominates
      const facing = d > 0.4 ? (dx * fx + dz * fz) / d : 1;
      if (facing < -0.5 && d > 1.2) return;
      const score = (i.priority ?? 0) * 100 - d + facing * 1.2, a = i.action ?? 'interact', b = best.get(a);
      const sticky = this.hints.get(a)?.it === i ? 0.35 : 0; // do not flicker between two equals
      if (!b || score + sticky > b.score) best.set(a, { it: i, score: score + sticky });
    };
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) { const l = this.grid.get(x * 65536 + z); if (l) for (const i of l) consider(i); }
    for (const i of this.big) consider(i);
    for (const i of this.moving) consider(i);
    for (const i of extra) consider(i);

    this.clearHints(new Set(best.keys()));
    this.current = null;
    for (const [a, b] of best) {
      const text = typeof b.it.label === 'function' ? b.it.label(ctx) : b.it.label, cur = this.hints.get(a);
      if (cur?.it !== b.it || cur.text !== text) { cur?.off(); this.hints.set(a, { it: b.it, text, off: ctx.ui.hint(a, text) }); }
      if (!this.current || a === 'interact') this.current = b.it;
    }
    for (const [a, b] of best) if (ctx.input.pressed(a)) {
      try { b.it.onUse(ctx); } catch (e) { console.error(`[interact] ${b.it.id} failed`, e); }
      return true; // one use per press
    }
    return false;
  }
}
