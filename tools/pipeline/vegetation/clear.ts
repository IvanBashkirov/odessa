// What a crown must leave free: bridge decks, lamp heads, signals, billboards, and the views of the landmarks.
import fs from 'node:fs';
import { decodeTile, T, LAMP_INFO, TILE as ITILE } from '../../../src/systems/infra/format.ts';
import { rand01 } from '../../../src/shared/rng.ts';
import { SPECIES, FLAG, SLIM, SCALE_MIN, SCALE_MAX, crownBaseOf } from '../../../src/systems/vegetation/species.ts';

export interface Plant { x: number; z: number; sp: number; s: number; fl?: number; pr: number; /** crowns meet over the road: give way only to a head deep inside the crown */ vault?: boolean }
export type Verdict = 'ok' | 'slim' | 'short' | 'lift' | 'drop';

// ───────────────────────── views: from the obvious approach to the main front. `hw` = half the width of the front that should be seen
interface View { id: string; ex: number; ez: number; tx: number; tz: number; hw: number; /** a street row: slim it, take out a few, never empty it */ row?: boolean }
export const VIEWS: View[] = [
  { id: 'station: from the square', ex: -11.5, ez: 2112, tx: -31, tz: 2258, hw: 24 },
  { id: 'station: from the tram stop', ex: -24, ez: 2170, tx: -31, tz: 2258, hw: 34 },
  { id: 'opera: Rishelievska', ex: 19, ez: 412, tx: 8.8, tz: 320, hw: 24 },
  { id: 'opera: Lanzheronivska west', ex: -62, ez: 362, tx: 0, tz: 315, hw: 18 },
  { id: 'cathedral: Soborna square', ex: -699, ez: 472, tx: -756, tz: 531, hw: 20 },
  { id: 'cathedral: west front', ex: -858, ez: 527, tx: -792, tz: 535, hw: 18 },
  { id: 'kirche: Novoselskoho', ex: -1228.5, ez: 583.6, tx: -1301.7, tz: 567, hw: 15 },
  { id: 'kirche: photo spot', ex: -1262, ez: 541, tx: -1301.7, tz: 567, hw: 14 },
  { id: 'philharmonic: corner', ex: 124.4, ez: 793.6, tx: 166.8, tz: 830, hw: 18 },
  { id: 'philharmonic: photo spot', ex: 158, ez: 794.5, tx: 166.8, tz: 832, hw: 18 },
  { id: 'passage: Deribasivska', ex: -522, ez: 400, tx: -612, tz: 410, hw: 14 },
  { id: 'passage: Soborna corner', ex: -668, ez: 402, tx: -630, tz: 420, hw: 16 },
  { id: 'vorontsov colonnade: palace side', ex: -168.9, ez: -272.3, tx: -196, tz: -312, hw: 16 },
  { id: 'vorontsov colonnade: from the bridge', ex: -262, ez: -278, tx: -205, tz: -300, hw: 16 },
  { id: 'privoz: Pryvozna gate', ex: -414.6, ez: 2025.4, tx: -500, tz: 2037, hw: 12, row: true },
  { id: 'privoz: east gate', ex: -330, ez: 2235, tx: -369.6, tz: 2212.9, hw: 10 },
];
/** 0 = outside every view, 1 = on its edge, 2 = in the middle */
export function viewAt(x: number, z: number, reach: number): number {
  let best = 0;
  for (const v of VIEWS) {
    const dx = v.tx - v.ex, dz = v.tz - v.ez, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, q = (x - v.ex) * ux + (z - v.ez) * uz; if (q < -4 || q > L + 6) continue;
    const lat = Math.abs(-(x - v.ex) * uz + (z - v.ez) * ux), half = 2.5 + (v.hw - 2.5) * Math.max(0, Math.min(1, q / L));
    if (lat < half + reach * 0.35 && (!v.row || rand01(x, z, 94) < 0.3)) return 2; if (lat < half + reach) best = 1;
  }
  return best;
}

// ───────────────────────── bridge decks
interface Seg { ax: number; az: number; bx: number; bz: number; ya: number; yb: number; w: number }
const CELL = 32, decks = new Map<string, Seg[]>(); let nSeg = 0;
const addSeg = (s: Seg) => { nSeg++; const m = s.w + 10; for (let c = Math.floor((Math.min(s.ax, s.bx) - m) / CELL); c <= Math.floor((Math.max(s.ax, s.bx) + m) / CELL); c++) for (let r = Math.floor((Math.min(s.az, s.bz) - m) / CELL); r <= Math.floor((Math.max(s.az, s.bz) + m) / CELL); r++) { const k = c + '_' + r; let l = decks.get(k); if (!l) decks.set(k, (l = [])); l.push(s); } };
const path = (pts: number[], ys: (number | null)[], w: number) => { for (let i = 0; i + 1 < ys.length; i++) { const a = ys[i], b = ys[i + 1]; if (a == null || b == null) continue; addSeg({ ax: pts[i * 2], az: pts[i * 2 + 1], bx: pts[i * 2 + 2], bz: pts[i * 2 + 3], ya: a, yb: b, w: w / 2 + 0.3 }); } };
export function loadClear(heightAt: (x: number, z: number) => number) {
  const J = (f: string) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
  for (const b of J('public/data/roads/bridges.json')?.bridges ?? []) path(b.pts, b.ys, b.width);
  for (const d of J('public/data/roads/decks.json')?.decks ?? []) path(d.pts, d.ys, d.width);
  { // Teshchyn bridge is a landmark model: deck 1.2 m above the ground at both ends (src/landmarks/teshchyn-bridge)
    const A = [-216.7, -279.3], B = [-351.9, -273.6], ya = heightAt(A[0], A[1]) + 1.2, yb = heightAt(B[0], B[1]) + 1.2, pts: number[] = [], ys: number[] = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t); ys.push(ya + (yb - ya) * t); } path(pts, ys, 6);
  }
  return nSeg;
}
/** a tree or bush next to, under or on a deck */
export function deckVerdict(c: Plant, ground: number): Verdict {
  const l = decks.get(Math.floor(c.x / CELL) + '_' + Math.floor(c.z / CELL)); if (!l) return 'ok';
  const sp = SPECIES[c.sp]; let v: Verdict = 'ok', s = c.s;
  for (const g of l) {
    const dx = g.bx - g.ax, dz = g.bz - g.az; let t = ((c.x - g.ax) * dx + (c.z - g.az) * dz) / (dx * dx + dz * dz || 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const gap = Math.hypot(c.x - g.ax - dx * t, c.z - g.az - dz * t) - g.w, y = g.ya + (g.yb - g.ya) * t, rise = y - ground;
    const r = sp.r * s * ((c.fl ?? 0) & FLAG.slim ? SLIM : 1); if (gap > r + 0.4) continue; // lateral clearance
    if (rise < 0.6) { if (gap < 0.4) return 'drop'; continue; } // at grade: an ordinary roadside tree, but not on the carriageway
    if (ground + sp.h * s < y - 0.9) continue;                                                       // whole tree below the deck
    if (gap > 0.8 && ground + crownBaseOf(c.sp) * s > y + 4.2) continue;                               // crown passes over it, high enough
    if (gap > 0.8 && sp.cls === 'tree' && sp.r * s * SLIM < gap + 0.2) { c.fl = (c.fl ?? 0) | FLAG.slim; v = 'slim'; continue; }
    const fit = (rise - 1.1) / sp.h; if (fit < Math.max(SCALE_MIN, 0.42 * c.s)) return 'drop'; s = c.s = Math.min(s, fit); v = 'short';
  }
  return v;
}

// ───────────────────────── lamp heads, signals, billboards
interface Head { x: number; z: number; y0: number; y1: number; r: number; board: boolean }
const heads = new Map<string, Head[]>(), done = new Set<string>(); export let nHeads = 0;
const addHead = (h: Head) => { nHeads++; const m = 10; for (let c = Math.floor((h.x - m) / CELL); c <= Math.floor((h.x + m) / CELL); c++) for (let r = Math.floor((h.z - m) / CELL); r <= Math.floor((h.z + m) / CELL); r++) { const k = c + '_' + r; let l = heads.get(k); if (!l) heads.set(k, (l = [])); l.push(h); } };
/** read the infra tiles that touch a vegetation tile (same 512 m grid) */
export function loadHeads(cx: number, cz: number) {
  for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) {
    const k = a + '_' + b; if (done.has(k)) continue; done.add(k); const f = `public/data/infra/tiles/${k}.bin`; if (!fs.existsSync(f)) continue;
    const u = fs.readFileSync(f); const t = decodeTile(a, b, u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer); if (!t || ITILE !== 512) continue;
    for (const i of t.inst) {
      const h = (i.hdg * Math.PI) / 180, ax = Math.sin(h), az = -Math.cos(h), L = LAMP_INFO[i.type];
      if (L && i.type !== T.LAMP_WALL && i.type !== T.LAMP_ENTRANCE) for (const s of L.two ? [1, -1] : [1]) addHead({ x: i.x + ax * L.arm * s, z: i.z + az * L.arm * s, y0: L.h - 0.7, y1: L.h + 0.7, r: 0.5, board: false });
      else if (i.type === T.SIG_HEAD || i.type === T.SIG_ARM || i.type === T.SIG_PED) addHead({ x: i.x, z: i.z, y0: Math.max(2, i.y - 0.6), y1: Math.max(3.4, i.y + 1.2), r: 0.5, board: false });
      else if (i.type === T.BIGBOARD) for (const q of [-2, 0, 2]) addHead({ x: i.x - az * q, z: i.z + ax * q, y0: 4, y1: 8, r: 1.4, board: true });
    }
  }
}
export function headVerdict(c: Plant): Verdict {
  const sp = SPECIES[c.sp]; if (sp.cls !== 'tree') return 'ok'; const l = heads.get(Math.floor(c.x / CELL) + '_' + Math.floor(c.z / CELL)); if (!l) return 'ok'; let v: Verdict = 'ok';
  const hit = (h: Head) => { const r = sp.r * c.s * ((c.fl ?? 0) & FLAG.slim ? SLIM : 1) * 0.92 + h.r; return (h.x - c.x) ** 2 + (h.z - c.z) ** 2 < r * r && h.y1 > crownBaseOf(c.sp) * c.s - 0.1 && h.y0 < sp.h * c.s; };
  for (const h of l) {
    if (!hit(h) || (c.vault && !h.board && (h.x - c.x) ** 2 + (h.z - c.z) ** 2 > 3.2 * 3.2)) continue; const base = crownBaseOf(c.sp);
    const up = (h.y1 + 0.15) / base; if (up <= Math.min(SCALE_MAX, c.s * 1.3)) { c.s = up; v = 'lift'; continue; }              // low lantern or signal: a taller tree clears it
    if (!((c.fl ?? 0) & FLAG.slim)) { c.fl = (c.fl ?? 0) | FLAG.slim; v = 'slim'; if (!hit(h)) continue; }
    if (h.board && c.pr >= 2) return 'drop'; const dn = (h.y0 - 0.2) / sp.h; if (dn >= Math.max(0.55, c.s * 0.72)) { c.s = dn; v = 'short'; }
  }
  return v;
}
