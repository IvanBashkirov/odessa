// «Моя Одеса»: the places that are on nobody's map.
import type { Pin, PinKind, Tx } from '../api';
import type { Game } from '../core/game';
import { delPic, save, touch } from '../core/save';
import { L, tx } from '../core/text';
import { lookAtWindow } from '../core/window';

export const PIN_KINDS: Record<PinKind, { name: Tx; glyph: string; color: string }> = {
  home: { name: tx('Home', 'Дім', 'Дом'), glyph: '⌂', color: '#a8432e' },
  grandma: { name: tx('Grandma’s', 'У бабусі', 'У бабушки'), glyph: '✿', color: '#c9962e' },
  school: { name: tx('School', 'Школа', 'Школа'), glyph: '✎', color: '#1f4e8c' },
  yard: { name: tx('Our yard', 'Наш двір', 'Наш двор'), glyph: '❧', color: '#4f7a3a' },
  kiss: { name: tx('First kiss', 'Перший поцілунок', 'Первый поцелуй'), glyph: '♥', color: '#b0476a' },
  other: { name: tx('Something else', 'Інше', 'Другое'), glyph: '★', color: '#2f6f7e' },
};
const r1 = (n: number) => Math.round(n * 10) / 10;
export class Pins {
  private greeted = new Set<string>(); private offs = new Map<string, () => void>(); private t = 0;
  constructor(private g: Game) { for (const p of save.pins) this.show(p); }
  add(p: Partial<Pin> & { x: number; z: number; name: string }): Pin {
    const kind = p.kind && p.kind in PIN_KINDS ? p.kind : 'other';
    const o: Pin = { id: p.id ?? `p${Date.now().toString(36)}${save.pins.length}`, kind, name: p.name.trim().slice(0, 80) || L(PIN_KINDS[kind].name), note: (p.note ?? '').slice(0, 600), x: r1(p.x), z: r1(p.z), h: Math.round(p.h ?? this.g.player.lookHeading ?? 0), street: p.street ?? this.g.map?.streetAt(p.x, p.z, 60)?.uk, at: p.at ?? Date.now(), window: p.window };
    save.pins.push(o); touch(); this.greeted.add(o.id); this.show(o); this.g.ctx.bus.emit('gameplay:pin', { id: o.id }); return o;
  }
  update$(p: Pin) { touch(); this.show(p); }
  remove(id: string) { const i = save.pins.findIndex((p) => p.id === id); if (i < 0) return; save.pins.splice(i, 1); void delPic(`pin:${id}`); this.offs.get(id)?.(); this.offs.delete(id); this.g.map?.marker(`pin:${id}`, null); touch(); this.g.ctx.bus.emit('gameplay:pin', { id, removed: true }); }
  private show(p: Pin) {
    this.g.map?.marker(`pin:${p.id}`, { x: p.x, z: p.z, label: p.name, color: PIN_KINDS[p.kind].color }); this.offs.get(p.id)?.();
    if (p.kind === 'home' || p.kind === 'grandma' || p.window) this.offs.set(p.id, this.g.interact(`win:${p.id}`, () => this.g.at(p.x, p.z), 7, () => L(tx('Look at my window', 'Подивитися на моє вікно', 'Посмотреть на моё окно')), () => void lookAtWindow(this.g, p), { priority: -1 }));
  }
  export() { return JSON.stringify({ format: 'odessa-my-places', version: 1, places: save.pins }, null, 1); }
  import(json: string): number {
    const o = JSON.parse(json); if (o?.format !== 'odessa-my-places' || !Array.isArray(o.places)) throw new Error('not a My Odessa file');
    let n = 0;
    for (const p of o.places.slice(0, 500)) {
      if (!Number.isFinite(p?.x) || !Number.isFinite(p?.z) || Math.abs(p.x) > 40000 || Math.abs(p.z) > 40000 || typeof p.name !== 'string') continue;
      if (save.pins.some((q) => q.name === p.name && Math.hypot(q.x - p.x, q.z - p.z) < 3)) continue;
      const w = p.window && Number.isFinite(p.window.floor) && Number.isFinite(p.window.along) ? { floor: p.window.floor, along: p.window.along } : undefined;
      this.add({ kind: p.kind, name: p.name, note: typeof p.note === 'string' ? p.note : '', x: p.x, z: p.z, h: Number(p.h) || 0, street: typeof p.street === 'string' ? p.street : undefined, at: Number(p.at) || Date.now(), window: w }); n++;
    }
    return n;
  }
  /** coming back to a place of one's own says so, once a visit */
  update(dt: number) {
    if ((this.t += dt) < 0.7) return; this.t = 0; const q = this.g.pos; if (!this.g.free) return;
    for (const p of save.pins) {
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d < 16 && !this.greeted.has(p.id)) { this.greeted.add(p.id); this.g.ui.banner(p.name, p.note.split('\n')[0].slice(0, 120) || L(PIN_KINDS[p.kind].name)); this.g.ctx.bus.emit('ui:discovery', {}); } else if (d > 120) this.greeted.delete(p.id);
    }
  }
}
