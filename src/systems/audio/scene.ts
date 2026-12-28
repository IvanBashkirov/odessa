// What the published data says is around the listener: open stalls, bathers, platforms, trains, bell towers, buskers.
// Read once, kept as flat arrays; nothing here runs per frame.
import type { GameContext } from '@/core/api';
import { clamp, smooth } from './dsp/core';
import type { EmitterImpl, Emitters } from './emitters';
import type { Pos } from './engine';

type XZ = { x: number; z: number };
const R = Math.random;
export class Scene {
  /** stalls [x, z, until, …] */
  stalls: Float32Array = new Float32Array(0); stallsOpen = 0; stallsNear = 0; packing = 0;
  platforms: [number, number][][] = []; hall: [number, number][] = []; concourse: [number, number][] = []; coaches: XZ[] = [];
  kirche: XZ | null = null; monastery: XZ | null = null; gangway: XZ | null = null;
  beach: { id: string; water: number[][]; land: number[][]; castles: number[][]; courts: number[][]; vendor: number[][]; kiosks: number[][] } | null = null; bathers = 0; beachK = 0; beachD = 1e9;
  private asked = new Set<string>(); private music: { e: EmitterImpl; x: number; z: number }[] = []; private barMusic: EmitterImpl | null = null; private barFor = '';
  constructor(private ctx: GameContext, private em: Emitters, private ground: (x: number, z: number) => number) {}

  private async json(name: string): Promise<any> { try { const r = await fetch(`/data/landmarks/${name}.json`); return r.ok ? await r.json() : null; } catch { return null; } }
  private player(p: XZ, piece: string, from: number, to: number, gain: number, h = 1.2) { const y = this.ground(p.x, p.z) + h, q = { x: p.x, y, z: p.z }, e = this.em.add('musician', () => { const t = this.ctx.time.hours; q.y = t >= from && t < to ? y : 5000; return q; }, { piece, gain }); this.music.push({ e, x: p.x, z: p.z }); }

  async load() {
    const [v, h, c] = [await this.json('vokzal'), await this.json('hist'), await this.json('centre')];
    if (v) { this.platforms = (v.platforms ?? []).map((p: any) => p.centre).filter((p: any) => p?.length); this.hall = v.hall?.path ?? []; this.concourse = v.concourse ?? []; for (const t of v.trains ?? []) t.cars.forEach((k: any, i: number) => { if (i % 3 === 0) { this.coaches.push({ x: k.pos[0], z: k.pos[1] }); this.em.add('loop', { x: k.pos[0], y: this.ground(k.pos[0], k.pos[1]) + 2, z: k.pos[1] } as any, { name: 'carriage_hum' }); } }); }
    if (h) { this.kirche = h.front?.kirche ?? null; this.monastery = h.front?.['uspenskyi-monastery'] ?? null; for (const b of h.buskers ?? []) this.player(b, 'violin', 15, 22, 0.9); }
    if (c) { if (c.bandstand) this.player(c.bandstand, 'klezmer', 17, 21.5, 1.25, 1.6); for (const b of c.buskers ?? []) this.player(b, b.id === 'piano' ? 'theme' : 'violin', 15, 23, 0.8, 1); }
    try { const m = await import('@/landmarks/port_lib/mole'); const [x, z] = m.w(60, -50); this.gangway = { x, z }; } catch { /* the port moved its files: no gangway */ }
  }
  private readStalls() {
    if (this.stalls.length || this.asked.has('privoz')) return; const api = this.ctx.use<any>('privoz'); if (!api?.ready) return; this.asked.add('privoz');
    const go = () => { try { const s: any[] = api.data.stalls, a = new Float32Array(s.length * 3); s.forEach((q, i) => { const p = q.seller ?? q.pos; a[i * 3] = p[0]; a[i * 3 + 1] = p[1]; a[i * 3 + 2] = q.until ?? 19; }); this.stalls = a; } catch (e) { console.warn('[audio] stalls', e); } };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 500);
  }
  /** once a second */
  sense(L: Pos, h: number, market: number) {
    if (market > 0) this.readStalls(); const s = this.stalls; let open = 0, near = 0, soon = 0; if (s.length && market > 0) { for (let i = 0; i < s.length; i += 3) { if (s[i + 2] > h) { open++; if (s[i + 2] - h < 0.7) soon++; } if (Math.abs(s[i] - L.x) < 60 && Math.abs(s[i + 1] - L.z) < 60) near++; } this.stallsOpen = open / (s.length / 3); this.stallsNear = near; this.packing = h > 15.8 ? clamp(soon / (s.length / 3) * 2.2, 0, 1) * smooth((h - 15.8) / 0.5) : 0; }
    // the beach: about 500 people at Lanzheron at 18:40, a handful by 21:30
    const B = this.ctx.use<any>('beach'), b = B?.nearest?.(L.x, L.z, 260) ?? null; const day = h < 8 ? 0 : h < 10.5 ? smooth((h - 8) / 2.5) : h < 19 ? 1 : h < 21.7 ? 1 - 0.95 * smooth((h - 19) / 2.6) : 0.03; this.beachK = b ? day * (0.35 + 0.65 * (b.fame ?? 0.3)) : 0; this.beachD = 1e9; this.bathers = 0;
    if (!b) { this.beach = null; } else if (this.beach?.id !== b.id) { this.beach = null; if (!this.asked.has(b.id)) { this.asked.add(b.id); void B.spots(b.id).then((q: any) => { this.asked.delete(b.id); if (q) this.beach = { id: b.id, water: q.water ?? [], land: [...(q.towels ?? []), ...(q.loungers ?? []).filter((_: any, i: number) => i % 3 === 0)], castles: q.castles ?? [], courts: q.courts ?? [], vendor: q.vendor ?? [], kiosks: q.kiosks ?? [] }; }, () => { /* no spots */ }); } }
    if (this.beach) { let n = 0; for (const l of [this.beach.water, this.beach.land]) for (const p of l) { const d = Math.hypot(p[0] - L.x, p[1] - L.z); if (d < this.beachD) this.beachD = d; if (d < 70) n++; } this.bathers = clamp(n / 55, 0, 1) * this.beachK; }
    this.bar(L, h);
  }
  /** a loudspeaker over the nearest beach bar: louder as the crowd goes home */
  private bar(L: Pos, h: number) {
    const k = this.beach?.kiosks; if (!k?.length) { this.barMusic?.stop(2); this.barMusic = null; this.barFor = ''; return; } if (this.barFor !== this.beach!.id) { this.barMusic?.stop(1); let best = k[0], bd = 1e9; for (const q of k) { const d = Math.abs(Math.hypot(q[0] - L.x, q[1] - L.z) - 70); if (d < bd) { bd = d; best = q; } } this.barFor = this.beach!.id; this.barMusic = this.em.add('music', { x: best[0], y: this.ground(best[0], best[1]) + 3, z: best[1] } as any, { piece: 'lanzheron', gain: 0, ref: 14, range: 260 }); }
    this.barMusic!.p.gain = h > 9.5 || h < 1 ? (h > 19 || h < 1 ? 0.75 : 0.35) : 0;
  }
  private out: Pos = { x: 0, y: 0, z: 0 };
  private at(x: number, z: number, up: number): Pos { return { x, y: this.ground(x, z) + up, z }; }
  /** a trader who is still open, between a and b metres away */
  seller(L: Pos, h: number, a: number, b: number): Pos | null { const s = this.stalls, n = s.length / 3; for (let i = 0; i < 40 && n; i++) { const k = Math.floor(R() * n) * 3; if (s[k + 2] <= h) continue; const d = Math.hypot(s[k] - L.x, s[k + 1] - L.z); if (d >= a && d <= b) return this.at(s[k], s[k + 1], 1.55); } return null; }
  /** a stall that has closed, or is about to */
  packer(L: Pos, h: number, b: number): Pos | null { const s = this.stalls, n = s.length / 3; for (let i = 0; i < 60 && n; i++) { const k = Math.floor(R() * n) * 3; if (s[k + 2] - h > 0.7 || h - s[k + 2] > 0.6) continue; if (Math.hypot(s[k] - L.x, s[k + 1] - L.z) <= b) return this.at(s[k], s[k + 1], 0.9); } return null; }
  /** one of a list of [x, z, …] within b metres */
  of(l: number[][] | undefined, L: Pos, b: number, up = 1): Pos | null { if (!l?.length) return null; for (let i = 0; i < 14; i++) { const p = l[Math.floor(R() * l.length)]; if (Math.hypot(p[0] - L.x, p[1] - L.z) <= b) return this.at(p[0], p[1], up); } return null; }
  line(l: number[][] | undefined, L: Pos, b: number, up = 1.5): Pos | null { const w = l?.[0]; if (!w) return null; for (let i = 0; i < 14; i++) { const k = Math.floor(R() * (w.length >> 1)) * 2; if (Math.hypot(w[k] - L.x, w[k + 1] - L.z) <= b) return this.at(w[k], w[k + 1], up); } return null; }
  /** the loudspeaker post nearest to the listener */
  tannoy(L: Pos): Pos | null { let best: [number, number] | null = null, bd = 260; for (const p of this.platforms) for (const q of p) { const d = Math.hypot(q[0] - L.x, q[1] - L.z); if (d < bd) { bd = d; best = q; } } for (const q of this.hall) { const d = Math.hypot(q[0] - L.x, q[1] - L.z); if (d < bd) { bd = d; best = q; } } return best ? { x: best[0], y: L.y + 3.5, z: best[1] } : null; }
  hallK(L: Pos) { let d = 1e9; for (const q of this.hall) d = Math.min(d, Math.hypot(q[0] - L.x, q[1] - L.z)); return smooth(1 - (d - 8) / 14); }
  stationK(L: Pos) { let d = 1e9; for (const l of [this.hall, this.concourse, ...this.platforms]) for (const q of l) d = Math.min(d, Math.hypot(q[0] - L.x, q[1] - L.z)); return smooth(1 - (d - 10) / 60); }
  traveller(L: Pos): Pos | null { const l = R() < 0.6 ? this.hall : R() < 0.5 ? this.concourse : this.platforms[Math.floor(R() * this.platforms.length)]; return this.of(l as number[][], L, 38, 0.2); }
}
