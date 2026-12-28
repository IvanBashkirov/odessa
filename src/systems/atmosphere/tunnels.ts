// Carriage passages near the camera, handed to every material so arches do not receive open-sky ambient (atmoOpenSky in chunks.ts).
import type { GameContext } from '@/core/api';
import type { BuildingsApi, YardPassage } from '@/systems/buildings/api';
import { atmoData, setAtmo, TUNNEL0, TUNNELS } from './chunks';

const REACH = 75, STEP = 10, CELL = 45;
interface T { x: number; z: number; ax: number; az: number; half: number; w: number; top: number; d: number }

export class Tunnels {
  private list: T[] = []; private x = 1e9; private z = 1e9; private warm = 9; private wait = 0; private age = 0; private ctx: GameContext;
  constructor(ctx: GameContext) { this.ctx = ctx; }

  update() {
    const p = this.ctx.camera.position;
    if (Math.hypot(p.x - this.x, p.z - this.z) > STEP || ++this.age > 600) { this.x = p.x; this.z = p.z; this.warm = 0; this.age = 0; }   // the periodic round picks up tiles that arrived later
    if (this.warm <= 9 && --this.wait < 0) {
      this.wait = 3;
      const b = this.ctx.use<BuildingsApi>('buildings');
      if (!b?.passagesNear || !this.ctx.terrain.ready) this.wait = 60;
      else try {
        // buildings works facts out per house on first request: ask for one 45 m cell at a time, then collect
        if (this.warm < 9) b.passagesNear(this.x + ((this.warm % 3) - 1) * CELL, this.z + (Math.floor(this.warm / 3) - 1) * CELL, 1);
        else this.collect(b.passagesNear(this.x, this.z, REACH));
        this.warm++;
      } catch (e) { console.warn('[atmosphere] passages', e); this.warm = 10; }
    }
    const l = this.list;
    for (const t of l) { const u = Math.max(-t.half, Math.min(t.half, (p.x - t.x) * t.ax + (p.z - t.z) * t.az)); t.d = Math.hypot(p.x - t.x - t.ax * u, p.z - t.z - t.az * u); }
    l.sort(byD);
    const n = Math.min(TUNNELS, l.length), edge = Math.min(REACH - STEP, l.length > n ? l[n].d : 1e9);   // the last one fades out before another takes its slot
    for (let i = 0; i < n; i++) {
      const t = l[i], o = TUNNEL0 + i * 2;
      setAtmo(o, t.x, t.z, t.ax, t.az); setAtmo(o + 1, t.half, t.w, t.top, Math.max(0, Math.min(1, (edge - t.d) / (edge * 0.15 + 0.01))));
    }
    atmoData[16 * 4 + 2] = n;
  }

  private collect(ps: YardPassage[]) {
    const h = this.ctx.terrain;
    this.list = ps.map((p) => {
      const [a, b, c, d] = p.line, L = Math.hypot(c - a, d - b) || 1;
      return { x: (a + c) / 2, z: (b + d) / 2, ax: (c - a) / L, az: (d - b) / L, half: L / 2, w: p.width / 2 + 0.12, top: Math.max(h.heightAt(a, b), h.heightAt(c, d)) + 3.9, d: 0 };
    });
  }
}
const byD = (a: T, b: T) => a.d - b.d;
