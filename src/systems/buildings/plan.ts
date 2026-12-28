// Facade layout: which bay is a window, a balcony column, a stairwell, a shop, a door… One plan per wall, shared by all LODs.
import type { Bldg, Wall } from './bldg';
import { rngOf, gAt } from './bldg';
import { Frame } from './kit/buf';
import type { Style } from './style';
import { storeys } from './style';
import type { TileShop } from './format';
import { rand01 } from '@/shared/rng';

export const COL = { WIN: 0, BLANK: 1, BALC: 2, STAIR: 3, LOGGIA: 4, BAYWIN: 5 } as const;
export const GND = { WIN: 0, BLANK: 1, DOOR: 2, SHOP: 3, ARCH: 4, GARAGE: 5, SHOPDOOR: 6 } as const;

export interface Arch { /** opening in wall x */ x0: number; x1: number; h: number; pass: number; end: 0 | 1 }
export interface ShopRun { c0: number; c1: number; x0: number; x1: number; door: number; name: string; kind: string }
export interface WallPlan {
  w: Wall; /** nothing visible (fully covered by a neighbour) */ hidden: boolean; /** openings allowed */ open: boolean;
  /** the wall is only visible above this world height (party walls) */ yFrom: number;
  n: number; m: number; bw: number; // bays, margin in bay units, bay width
  col: Uint8Array; gnd: Uint8Array; arches: Arch[]; shops: ShopRun[];
  /** wall index salt for window hashes (0..255) */ seed: number;
}
export interface Plan { walls: WallPlan[]; y0: number; /** floor of storey 0 */ yF: number; L: number; /** world y of storey k's floor */ fy(k: number): number; yAttic: number; /** main facade wall index */ main: number; /** arch mouths of neighbours to keep clear (x 0..len) */ mouths: Frame[]; /** any arch in or right beside this building */ arched: boolean; /** walls that carry a wooden gallery */ gal: boolean[]; /** other buildings' walls and galleries the stair must miss */ obst: { g: Frame; d: number }[] }

const CIVIC = new Set(['sports_hall', 'prayer_house', 'synagogue', 'mosque', 'train_station']);
const MARG = 0.15;
export const bayX = (p: WallPlan, c: number) => (p.m + c) * p.bw; // left edge of bay c

export function planOf(b: Bldg, s: Style, ox: number, oz: number): Plan {
  const L = storeys(b); const y0 = b.yMin ?? b.base; const yF = y0 + s.plinth; const fy = (k: number) => (k <= 0 ? yF : yF + s.h0 + (k - 1) * s.hs);
  const r = rngOf(b, 2); const walls: WallPlan[] = [];
  const raised = b.yMin != null && b.rec.m! > 25;
  let main = 0, ms = -1;
  b.walls.forEach((w, i) => { const sc = w.f.len * (w.cls === 'S' ? 3 : w.cls === 'Y' ? 1.5 : w.cls === 'C' ? 1 : 0) * (w.ring ? 0.2 : 1); if (sc > ms) { ms = sc; main = i; } });
  const noWin = s.win === 0;
  b.walls.forEach((w, i) => {
    const len = w.f.len; const cover = w.nh >= 0 ? b.base + w.nh : -Infinity; const hidden = w.nh >= b.H - 0.35;
    const p: WallPlan = { w, hidden, open: w.nh < 0 && !noWin && len > 1.5, yFrom: cover, n: 0, m: 0, bw: 1, col: E, gnd: E, arches: [], shops: [], seed: (b.seed + i * 37) & 255 };
    walls.push(p);
    // blind gable ends
    const end = isEnd(b, i);
    if (p.open) switch (b.fam) {
      case 'khrushchyovka': case 'panel9': case 'panel16': if (end && len < 16) p.open = b.fam !== 'khrushchyovka' && rand01(b.seed, 3) < 0.35; break;
      case 'historic': if (w.cls === 'C' && w.ring === 0 && len > 5 && rand01(b.seed, i, 5) < 0.12) p.open = false; break; // blind firewall
      case 'moldavanka': if (w.cls === 'C' && rand01(b.seed, i, 5) < 0.25) p.open = false; break;
      case 'garage': case 'shed': case 'service': case 'greenhouse': case 'tank': case 'chimney': case 'roof': case 'ruin': case 'stadium': case 'grandstand': p.open = false; break;
      case 'kiosk': if (w.cls === 'C' && i !== main) p.open = false; break;
      case 'retail_box': if (w.cls !== 'S' && i !== main && b.rec.t !== 'mall') p.open = rand01(b.seed, i, 5) < 0.35; break;
      case 'private_house': case 'dacha': if (len < 2.2) p.open = false; else if (w.cls === 'C' && rand01(b.seed, i, 5) < 0.18) p.open = false; break;
    }
    if (s.win === 0) p.open = false;
    let n = p.open ? Math.max(1, Math.round((len - 2 * MARG * s.bay) / s.bay)) : Math.max(1, Math.round(len / s.bay));
    if (len < s.winW + 0.7) p.open = false;
    if (n > 200) n = 200;
    p.n = n; p.m = MARG; p.bw = len / (n + 2 * MARG); p.col = new Uint8Array(n); p.gnd = new Uint8Array(n);
    if (!p.open) { p.col.fill(COL.BLANK); p.gnd.fill(GND.BLANK); }
    if (raised) p.gnd.set(p.col.map((c) => (c === COL.BLANK ? GND.BLANK : GND.WIN)));
  });
  const P: Plan = { walls, y0, yF, L, fy, yAttic: fy(L), main, mouths: (b.rec.Q ?? []).map((q) => new Frame(q[0] / 100 + ox, q[1] / 100 + oz, q[2] / 100 + ox, q[3] / 100 + oz)), arched: !!(b.rec.P || b.rec.Q), gal: [], obst: (b.rec.J ?? []).map((q) => ({ g: new Frame(q[0] / 100 + ox, q[1] / 100 + oz, q[2] / 100 + ox, q[3] / 100 + oz), d: q[4] / 100 })) };
  const at = (p: WallPlan, x: number) => Math.max(0, Math.min(p.n - 1, Math.floor(x / p.bw - p.m)));
  const outer = (e: number) => walls[e]; // ring 0 comes first, wall index = edge index
  if (raised) return P;

  // ── carriage arches
  (b.rec.P ?? []).forEach((q, k) => {
    q.e.forEach((code, end) => {
      const ring = Math.floor(code / 1000), e = code % 1000; const p = walls.find((v) => v.w.ring === ring && v.w.e === e); if (!p) return;
      // q.p is tile-local cm: the builder converts it; here we only need x along the wall (filled by setArch)
      p.arches.push({ x0: NaN, x1: NaN, h: Math.min(q.w > 2.5 ? 3.6 : 2.6, P.fy(1) - b.base - 0.35, Math.max(1.9, b.H - 0.55)), pass: k, end: end as 0 | 1 });
    });
  });
  setArches(b, P, ox, oz);

  // ── shops
  const isShopFam = !['private_house', 'dacha', 'garage', 'shed', 'roof', 'tank', 'church', 'chimney', 'greenhouse', 'ruin', 'stadium', 'grandstand', 'prayer_house', 'synagogue', 'mosque', 'sports_hall'].includes(b.fam) || (b.rec.B?.length ?? 0) > 0;
  if (isShopFam && s.win !== 0) placeShops(b, s, P, at);

  // ── entrances
  const E0 = (b.rec.E ?? []).slice(); const L0 = E0.length;
  const setDoor = (p: WallPlan, x: number, stair: boolean) => { if (!p.w.f.len || p.w.cls === 'P') return; let c = at(p, x); for (const d of [0, 1, -1, 2, -2]) { const q = c + d; if (q >= 0 && q < p.n && (p.gnd[q] === GND.WIN || p.gnd[q] === GND.BLANK)) { c = q; break; } } if (p.gnd[c] === GND.SHOP || p.gnd[c] === GND.ARCH) return; p.gnd[c] = GND.DOOR; if (stair) p.col[c] = COL.STAIR; };
  const soviet = ['khrushchyovka', 'panel9', 'panel16', 'brick_block'].includes(b.fam);
  const stairs = soviet || (b.fam === 'stalinka' && b.L >= 3) || (b.fam === 'modern_tower');
  for (const e of E0) { const p = outer(e.e); if (!p) continue; if (e.k === 'g') { p.gnd[at(p, p.w.f.len - e.t)] = GND.GARAGE; continue; } if (e.k === 'h' ) continue; setDoor(p, p.w.f.len - e.t, stairs && (e.k === 's' || e.k === 'y')); }
  if (!L0 && !['garage', 'shed', 'roof', 'tank', 'chimney', 'greenhouse', 'ruin'].includes(b.fam)) {
    if (soviet) {
      let best = -1, bs = 0; walls.forEach((p, i) => { if (p.w.ring || p.w.nh >= 0 || !p.open && isEnd(b, i)) return; const sc = p.w.f.len * ({ Y: 1.6, C: 1.25, S: 0.8 } as any)[p.w.cls]; if (sc > bs) { bs = sc; best = i; } });
      if (best >= 0) { const p = walls[best]; const len = p.w.f.len; const sec = b.fam === 'khrushchyovka' ? 17.5 : b.fam === 'panel9' ? 21 : 24; const k = Math.max(1, Math.round(len / sec)); for (let q = 0; q < k; q++) setDoor(p, ((q + 0.5) * len) / k, true); }
    } else if (b.fam === 'kiosk') { /* its counter is the front */ }
    else {
      const hasArch = walls.some((p) => p.arches.length && p.w.cls === 'S');
      let best = -1, bs = 0; walls.forEach((p, i) => { if (p.w.ring || p.w.nh >= 0 || p.w.f.len < 2) return; let sc = Math.min(p.w.f.len, 30) * (p.w.cls === 'S' ? 2 : p.w.cls === 'Y' ? 1.6 : 1); if (b.fam === 'private_house' || b.fam === 'dacha' || b.fam === 'moldavanka') sc = Math.min(p.w.f.len, 12) * (p.w.cls === 'S' ? (b.fam === 'moldavanka' ? 1.1 : 0.7) : 1.2); if (sc > bs) { bs = sc; best = i; } });
      if (best >= 0 && !(hasArch && r() < 0.6)) { const p = walls[best]; const f = b.fam === 'public_soviet' || b.fam === 'office' || b.fam === 'church' || b.fam === 'sanatorium' || CIVIC.has(b.fam) ? 0.5 : p.n < 4 ? r() : 0.15 + r() * 0.7; const c = Math.max(0, Math.min(p.n - 1, Math.floor(f * p.n))); if (p.gnd[c] === GND.WIN || p.gnd[c] === GND.BLANK) { p.gnd[c] = GND.DOOR; if (stairs) p.col[c] = COL.STAIR; } else setDoor(p, bayX(p, c + 0.5), stairs); }
    }
  }
  if (b.fam === 'garage') garageDoors(b, s, walls, main);
  if (b.fam === 'service' ) { const p = walls[main]; for (let c = 0; c < p.n; c += 2) p.gnd[c] = GND.GARAGE; }
  if (b.fam === 'warehouse' || b.fam === 'port_shed' || b.fam === 'industrial') { const p = walls[main]; for (let c = Math.floor(p.n / 2) % 3; c < p.n; c += b.fam === 'industrial' ? 6 : 3) p.gnd[c] = GND.GARAGE; }

  // ── balcony / loggia columns
  walls.forEach((p, i) => {
    if (!p.open || p.w.nh >= 0) return; const n = p.n, h = (c: number) => rand01(b.seed, i * 64 + c, 11);
    if (soviet && p.w.ring === 0 && n >= 3) {
      const kind = b.fam === 'khrushchyovka' ? COL.BALC : b.fam === 'brick_block' && rand01(b.seed, 12) < 0.4 ? COL.BALC : COL.LOGGIA; const hasStair = p.col.includes(COL.STAIR);
      const mod = 3 + Math.floor(rand01(b.seed, 13) * 2); const st: number[] = []; p.col.forEach((c, k) => { if (c === COL.STAIR) st.push(k); });
      for (let c = 0; c < n; c++) { if (p.col[c] !== COL.WIN) continue; let bal: boolean; if (hasStair) { let d = 99, sd = 0; for (const q of st) if (Math.abs(q - c) < d) { d = Math.abs(q - c); sd = c - q; } bal = b.fam === 'khrushchyovka' ? d === 2 || (d === 4 && sd > 0 && rand01(b.seed, 14) < 0.4) : d === 1 || d === 3; } else bal = c % mod === 1 || (mod === 4 && c % mod === 2); if (n > 4 && (c === 0 || c === n - 1) && !hasStair) bal = b.fam !== 'khrushchyovka' && rand01(b.seed, 15) < 0.5; if (bal) p.col[c] = kind; }
    } else if (b.fam === 'modern_tower' && p.w.ring === 0 && n >= 2) { const mod = 2 + Math.floor(rand01(b.seed, 13) * 2); for (let c = 0; c < n; c++) if (p.col[c] === COL.WIN && c % mod === 1) p.col[c] = COL.LOGGIA; }
    else if (b.fam === 'stalinka' && b.L >= 3 && n >= 4) { for (let c = 1; c < n - 1; c++) if (p.col[c] === COL.WIN && (c % 4 === 1 || c === n - 2) && h(0) < 0.8) p.col[c] = COL.BALC; }
    else if (b.fam === 'historic' && L >= 2 && n >= 3) {
      const street = p.w.cls === 'S'; const sym = rand01(b.seed, i, 21);
      if (street) { if (n >= 5 && sym < 0.75) { const k = n >= 9 ? 2 : 1; p.col[k] = COL.BALC; p.col[n - 1 - k] = COL.BALC; if (n >= 7 && n % 2) p.col[(n - 1) / 2] = COL.BALC; } else if (sym < 0.9) p.col[Math.floor(n / 2)] = COL.BALC; if (n >= 4 && rand01(b.seed, i, 22) < 0.3) for (let c = 1; c < n - 1; c++) if (h(c) < 0.25) p.col[c] = COL.BALC; } else for (let c = 0; c < n; c++) if (h(c) < 0.1) p.col[c] = COL.BALC;
    } else if (b.fam === 'sanatorium' && n >= 3) { for (let c = 0; c < n; c++) if (p.col[c] === COL.WIN) p.col[c] = COL.BALC; }
  });
  P.gal = walls.map((_, i) => hasGallery(b, P, i));
  return P;
}
/** the rule the family builders follow (historic.ts court(), moldavanka.ts): does wall i carry a first-floor gallery? */
export function hasGallery(b: Bldg, P: Plan, i: number): boolean {
  const p = P.walls[i], L = p.w.f.len; if ((b.fam !== 'historic' && b.fam !== 'moldavanka') || p.w.nh >= 0 || p.w.cls === 'S' || L < 3.5 || P.L < 2) return false;
  const h = rand01((b.seed % 99991) + i * 7.13, 95.37, 1.7); return (b.fam === 'moldavanka' && L > 5 && h < 0.6) || (L > 6 && h < 0.22 && !p.col.includes(COL.BALC));
}
const E = new Uint8Array(0);

/** short end wall of a slab block? */
export function isEnd(b: Bldg, i: number): boolean {
  const w = b.walls[i]; if (w.ring) return false; const a = b.walls[w.il], c = b.walls[w.ir]; const adj = Math.max(a.f.len, c.f.len); return w.f.len < 18 && adj > w.f.len * 1.9 && w.tl > 0.8 && w.tr > 0.8;
}

function garageDoors(b: Bldg, _s: Style, walls: WallPlan[], main: number) {
  // a row of garages opens along its long side; a single garage at a short one
  let k = main; if (b.area < 45) { let bs = -1; walls.forEach((p, i) => { if (p.w.nh >= 0) return; const l = p.w.f.len; const sc = (l > 2.4 && l < 4.6 ? 3 : 1) * (p.w.cls === 'Y' ? 1.5 : p.w.cls === 'S' ? 1.3 : 1); if (sc > bs) { bs = sc; k = i; } }); }
  const p = walls[k]; if (p.w.f.len > 2.3) p.gnd.fill(GND.GARAGE);
}

const SMALL = new Set(['kiosk', 'tobacco', 'bureau_de_change', 'ticket', 'newsagent', 'office:notary', 'mobile_phone', 'pawnbroker']);
function placeShops(b: Bldg, s: Style, P: Plan, at: (p: WallPlan, x: number) => number) {
  const by = new Map<number, TileShop[]>(); for (const q of b.rec.B ?? []) { const l = by.get(q.e); if (l) l.push(q); else by.set(q.e, [q]); }
  for (const [e, list] of by) {
    const p = P.walls[e]; if (!p || p.w.nh >= 0 || p.w.f.len < 1.7) continue;
    if (!p.open) { p.gnd.fill(GND.WIN); }
    list.sort((x, y) => y.t - x.t); // left to right as seen from outside
    const taken = new Uint8Array(p.n); p.gnd.forEach((g, c) => { if (g === GND.ARCH || g === GND.DOOR) taken[c] = 1; });
    list.forEach((q, qi) => {
      const x = p.w.f.len - q.t; let c = at(p, x); let ok = -1; for (let d = 0; d < p.n && ok < 0; d++) { if (c + d < p.n && !taken[c + d]) ok = c + d; else if (c - d >= 0 && !taken[c - d]) ok = c - d; if (d > 4 && qi > 0) break; }
      if (ok < 0) return; c = ok; const want = SMALL.has(q.k) ? 1 : b.fam === 'retail_box' && list.length === 1 ? p.n : p.n > list.length * 2 ? (['supermarket', 'bank', 'restaurant', 'furniture'].includes(q.k) ? 4 : 2) : 1;
      let c0 = c, c1 = c; while (c1 - c0 + 1 < want) { const l = c0 > 0 && !taken[c0 - 1], rr = c1 < p.n - 1 && !taken[c1 + 1]; if (!l && !rr) break; if (rr && (!l || (c1 - c) <= (c - c0))) c1++; else c0--; }
      for (let k = c0; k <= c1; k++) { taken[k] = 1; p.gnd[k] = GND.SHOP; }
      const door = c0 === c1 ? c0 : c0 + ((qi + b.seed) % (c1 - c0 + 1)); p.gnd[door] = GND.SHOPDOOR;
      p.shops.push({ c0, c1, x0: bayX(p, c0), x1: bayX(p, c1 + 1), door, name: q.n, kind: q.k });
    });
    if (!p.open) p.gnd.forEach((g, c) => { if (g === GND.WIN) p.gnd[c] = GND.BLANK; });
  }
  void s;
}
/** put the arches at their true position; pt = tile-local cm -> mesh-local metres offset */
function setArches(b: Bldg, P: Plan, ox: number, oz: number) {
  for (const p of P.walls) for (const a of p.arches) {
    const q = b.rec.P![a.pass]; const x = q.p[a.end * 2] / 100 + ox, z = q.p[a.end * 2 + 1] / 100 + oz; const f = p.w.f; const wx = (x - f.ox) * f.rx + (z - f.oz) * f.rz;
    const hw = Math.min(q.w / 2, f.len / 2 - 0.1); const c = Math.max(hw + 0.08, Math.min(f.len - hw - 0.08, wx)); a.x0 = c - hw; a.x1 = c + hw;
    for (let k = 0; k < p.n; k++) if (bayX(p, k + 1) > a.x0 - 0.15 && bayX(p, k) < a.x1 + 0.15) { p.gnd[k] = GND.ARCH; }
  }
}
export { gAt };

// ── keeping things off the part of a facade that a carriage arch cuts away
const FOREIGN = new WeakMap<WallPlan, Map<number, [number, number][]>>();
/** parts [x0, x1] of wall p where something standing z0..z1 off the wall would be in front of an arch in another wall of the house (inner corners) or of a neighbour */
export function foreignCuts(P: Plan, p: WallPlan, z0: number, z1: number): [number, number][] {
  const key = Math.round(z0 * 100) * 1000 + Math.round(z1 * 100); let by = FOREIGN.get(p); if (!by) FOREIGN.set(p, (by = new Map())); let o = by.get(key); if (o) return o; o = []; const f = p.w.f, st = 0.05;
  const zones = [...P.walls.filter((q) => q !== p).flatMap((q) => q.arches.map((a) => ({ g: q.w.f, a }))), ...P.mouths.map((g) => ({ g, a: { x0: 0, x1: g.len } }))];
  for (const { g, a } of zones) { const hit = (x: number) => { for (let i = 0; i <= 4; i++) { const z = z0 + ((z1 - z0) * i) / 4, dx = f.X(x, z) - g.ox, dz = f.Z(x, z) - g.oz, d = dx * g.nx + dz * g.nz, u = dx * g.rx + dz * g.rz; if (d > 0 && d < 2.45 && u > a.x0 && u < a.x1) return true; } return false; };
    let from = -1; const n = Math.ceil(f.len / st); for (let i = 0; i <= n + 1; i++) { const h = i <= n && hit(Math.min(f.len, i * st)); if (h && from < 0) from = i * st; else if (!h && from >= 0) { o.push([from - 0.1, i * st + 0.05]); from = -1; } } }
  by.set(key, o); return o;
}
/** nearest x to `x` where something of half width `hw` fits on solid wall; null = nowhere. `cuts` are extra [x0, x1] to avoid */
export function clearX(p: WallPlan, x: number, hw: number, pad = 0.24, cuts: [number, number][] = []): number | null {
  const len = p.w.f.len; const all = [...p.arches.map((a) => [a.x0 - pad, a.x1 + pad] as [number, number]), ...cuts].sort((a, b) => a[0] - b[0]); let best: number | null = null, at = 0.02;
  const free = (a: number, b: number) => { if (b - a < hw * 2) return; const c = Math.max(a + hw, Math.min(b - hw, x)); if (best === null || Math.abs(c - x) < Math.abs(best - x)) best = c; };
  for (const [a, b] of all) { free(at, a); at = Math.max(at, b); } free(at, len - 0.02); return best;
}
export const overArch = (p: WallPlan, x0: number, x1: number, pad = 0.05) => p.arches.some((a) => x1 > a.x0 - pad && x0 < a.x1 + pad);
/** posts under a first-floor gallery that spans [x0, x1]: evenly spaced, moved to the jamb where an arch opens below */
export function galleryPosts(P: Plan, p: WallPlan, x0 = 0.25, x1 = p.w.f.len - 0.25): number[] {
  const fc = foreignCuts(P, p, 1.2, 1.35), n = Math.max(2, Math.round((x1 - x0) / 2.4)), o: number[] = []; for (let i = 0; i <= n; i++) { const x = x0 + 0.06 + ((x1 - x0 - 0.12) * i) / n; const bad = overArch(p, x - 0.06, x + 0.06) || fc.some(([a, b]) => x + 0.06 > a && x - 0.06 < b); const c = bad ? clearX(p, x, 0.06, 0.08, fc) : x; if (c !== null && !o.some((q) => Math.abs(q - c) < 0.15)) o.push(c); } return o;
}
/** does a stair on wall p between x = lo and hi (it stands 1.37..2.3 m off the wall) run into another wall or another wall's gallery? */
export function stairBlocked(P: Plan, p: WallPlan, lo: number, hi: number): boolean {
  const f = p.w.f, hit = (g: Frame, d: number) => { const n = Math.ceil((hi - lo) / 0.2); for (let i = 0; i <= n; i++) for (const z of [1.38, 1.84, 2.3]) { const x = lo + ((hi - lo) * i) / n, dx = f.X(x, z) - g.ox, dz = f.Z(x, z) - g.oz, u = dx * g.rx + dz * g.rz, o = dx * g.nx + dz * g.nz; if (u > -0.02 && u < g.len + 0.02 && o > -1.5 && o < d) return true; } return false; };
  return P.walls.some((q, i) => q !== p && q.w.f.len > 0.05 && hit(q.w.f, P.gal[i] ? 1.4 : 0.05)) || P.obst.some((q) => hit(q.g, q.d ? q.d + 0.05 : 0.05));
}
/** the outside stair of a gallery whose floor is at world height y: starts at xTop, runs towards dir (−1 = smaller x), n steps of `run`.
 *  Starts at one end of the gallery; where an arch, another wall or a gallery round the corner is in the way it goes to the other end or
 *  moves along the wall; null when there is no room. */
export function galleryStair(P: Plan, p: WallPlan, y: number): { xTop: number; dir: 1 | -1; n: number; run: number; rise: number } | null {
  const len = p.w.f.len, run = 0.27, fc = foreignCuts(P, p, 1.37, 2.3);
  for (let s = 0; s <= len; s += 0.45) for (const dir of [-1, 1] as const) {
    const xTop = dir < 0 ? len - 0.35 - s : 0.35 + s; const rise = y - gAt(p.w, Math.max(0, Math.min(len, xTop + dir * 4))), n = Math.max(4, Math.round(rise / 0.19)), end = xTop + dir * n * run; if (end < 0.3 || end > len - 0.3) continue;
    const lo = Math.min(xTop, end), hi = Math.max(xTop, end); if (!overArch(p, lo, hi, 0.1) && !fc.some(([a, b]) => hi > a && lo < b) && !stairBlocked(P, p, lo, hi)) return { xTop, dir, n, run, rise };
  }
  return null;
}
