// The wall loop shared by all storeyed families: plinth, ground storey (doors, shops, arches, windows), upper storeys, attic.
import type { Cx } from './types';
import { archOps, balconyAt, band, bayX, blank, COL, door, GND, gAt, mat, onWall, plinth, shopFront, shopOps, sill, steps, tunnels, WIN, winOp, type Opening } from '../kit/facade';
import { foreignCuts, type WallPlan } from '../plan';
import type { Mat, RGB } from '../kit/buf';
import { hex, mul, NOZONE } from '../kit/buf';
import { yardSkin, zoneOf } from '../skin';

export interface WallOpts {
  depth?: number; upper?: Mat; ground?: Mat;
  /** decorate a window (after the hole is cut). k = storey */ win?(p: WallPlan, o: Opening, c: number, k: number, balcony: boolean): void;
  /** change the opening before cutting */ shape?(p: WallPlan, o: Opening, c: number, k: number): void;
  /** balcony of bay c at storey k */ balcony?(p: WallPlan, c: number, k: number): void;
  doorKind?: 'wood' | 'metal'; /** storey door: draws surroundings */ doorway?(p: WallPlan, x0: number, x1: number, y0: number, y1: number, c: number): void; doorW?: number; doorH?: number;
  /** after each wall */ wall?(p: WallPlan, i: number): void; plinthD?: number; shopSigns?: boolean; garage?(p: WallPlan, c: number, x0: number, x1: number): void;
}
const BARE: WallOpts = {};
/** these stand free and are looked at from all sides */
const FREE = new Set(['church', 'prayer_house', 'synagogue', 'mosque', 'train_station']);
export function walls(cx: Cx, o: WallOpts = {}) {
  const { b, s, P, S } = cx; let up = o.upper ?? cx.m.wall, gr = o.ground ?? cx.m.ground; const up0 = up, gr0 = gr; const full = o; const raised = b.yMin != null && b.rec.m! > 25; const top = b.top; const depth = o.depth ?? 0.16; const hasStair = (c: number) => c === COL.STAIR;
  P.walls.forEach((p, i) => {
    const w = p.w, f = w.f; if (f.len < 0.05) return;
    const sk = yardSkin(b, s, i, w); up = sk ?? up0; gr = sk ?? gr0; S.b.zone = zoneOf(p, P, s); o = S.lite && w.cls !== 'S' && !FREE.has(b.fam) ? BARE : full; // from the street nobody sees yard trims beyond the first ring
    if (w.nh >= 0) { if (!p.arches.length) { blank(cx, p, raised ? b.yMin! : Math.min(w.g0, w.g1) - 0.5, top, b.fam === 'historic' || b.fam === 'moldavanka' ? { ...up, w: 1, d: cx.h(i, 9) < 0.45 ? 0 : 0.8, c: cx.h(i, 9) < 0.45 ? [0.95, 0.92, 0.86] : up.c, l: cx.h(i, 9) < 0.45 ? mat('limestone_blocks', [1, 1, 1]).l : up.l } : up); S.b.zone = NOZONE; advert(cx, p, i); return; } }
    // doors first: they cut the plinth
    const doors: { x0: number; x1: number; y0: number; y1: number; c: number }[] = []; const gar: { x0: number; x1: number; c: number }[] = [];
    p.gnd.forEach((g, c) => { const xm = bayX(p, c + 0.5); if (g === GND.DOOR) { const dw = Math.min(o.doorW ?? 1.3, p.bw - 0.3, f.len - 0.3) / 2; const y0 = Math.min(P.yF, gAt(w, xm) + 0.14); doors.push({ x0: xm - dw, x1: xm + dw, y0, y1: Math.min(y0 + (o.doorH ?? 2.3), P.fy(1) - 0.25), c }); } else if (g === GND.GARAGE) { const dw = Math.min(2.7, p.bw - 0.36, f.len - 0.3) / 2; gar.push({ x0: xm - dw, x1: xm + dw, c }); } });
    if (!raised) plinth(cx, p, cx.m.plinth, o.plinthD ?? 0.05, true, [...p.arches, ...doors, ...gar]);
    else S.face(f, 0, f.len, b.yMin!, P.yF, 0, up, P.yF);
    // ground storey
    const ops: Opening[] = [...archOps(p, cx), ...shopOps(cx, p)]; const wins: { q: Opening; c: number }[] = []; const inArch = (x0: number, x1: number) => p.arches.some((a) => x1 > a.x0 - 0.1 && x0 < a.x1 + 0.1);
    for (const d of doors) if (!inArch(d.x0, d.x1)) ops.push({ ...d, st: 0, k: 0, depth: depth + 0.12, empty: true });
    for (const g of gar) ops.push({ x0: g.x0, x1: g.x1, y0: Math.min(P.yF, gAt(w, (g.x0 + g.x1) / 2) + 0.03), y1: Math.min(P.yF + 2.5, P.fy(1) - 0.2), st: 0, c: g.c, k: 0, depth: 0.12, empty: true });
    if (w.nh < 0) p.gnd.forEach((g, c) => { if (g !== GND.WIN) return; const q = winOp(cx, p, c, 0, { depth }); if (inArch(q.x0, q.x1)) return; o.shape?.(p, q, c, 0); ops.push(q); wins.push({ q, c }); });
    band(cx, p, P.yF, P.fy(1), clampOps(ops), gr, 0, f.len, 0, 0.8, 1);
    const fc = P.arched ? foreignCuts(P, p, 0.02, 0.2) : []; const hid = (q: Opening) => fc.some(([x0, x1]) => q.x1 + 0.3 > x0 && q.x0 - 0.3 < x1); // trims that would reach into an arch round the corner
    for (const { q, c } of wins) if (!hid(q)) o.win?.(p, q, c, 0, false);
    if (p.shops.length) shopFront(cx, p, o.shopSigns !== false);
    for (const d of doors) if (!inArch(d.x0, d.x1)) { door(cx, p, d.x0, d.x1, d.y0, d.y1, -(depth + 0.11), s.door, o.doorKind ?? 'wood', cx.h(d.c, i) < 0.4); const n = steps(cx, w, d.x0, d.x1, d.y0, cx.m.concrete); void n; if (onWall(cx, p, (d.x0 + d.x1) / 2, (d.x1 - d.x0) / 2 + (b.fam === 'public_soviet' ? 1.6 : b.fam === 'office' ? 0.6 : 0.3), d.y0, d.y1, false, 1) === (d.x0 + d.x1) / 2) o.doorway?.(p, d.x0, d.x1, d.y0, d.y1, d.c); }
    for (const g of gar) { const y0 = Math.min(P.yF, gAt(w, (g.x0 + g.x1) / 2) + 0.03), y1 = Math.min(P.yF + 2.5, P.fy(1) - 0.2); if (o.garage) o.garage(p, g.c, g.x0, g.x1); else door(cx, p, g.x0, g.x1, y0, Math.min(y1, y0 + 2.45), -0.11, s.door, 'metal'); }
    // upper storeys
    for (let k = 1; k < P.L; k++) {
      const y0 = P.fy(k), y1 = P.fy(k + 1); const up_: Opening[] = []; const deco: { q: Opening; c: number; bal: boolean }[] = [];
      if (w.nh < 0) p.col.forEach((col, c) => {
        if (col === COL.BLANK) return; if (hasStair(col)) return;
        const q = winOp(cx, p, c, k, { depth }); const bal = (col === COL.BALC || col === COL.LOGGIA) && balconyAt(b, p, c, k); if (bal) q.y0 = y0 + 0.06; o.shape?.(p, q, c, k); up_.push(q); deco.push({ q, c, bal });
      });
      band(cx, p, y0, y1, up_, up); for (const d of deco) { o.win?.(p, d.q, d.c, k, d.bal); if (d.bal) o.balcony?.(p, d.c, k); }
    }
    // stairwell windows sit half a storey lower: proud panes in a frame, over the solid band
    p.col.forEach((col, c) => { if (!hasStair(col)) return; const xm = bayX(p, c + 0.5), hw = Math.min(1.5, p.bw * 0.6) / 2; for (let k = 1; k < P.L; k++) { const y = P.fy(k) - 0.5 * s.hs + s.hs * 0.7 , h = s.hs * 0.5; if (y + h > P.yAttic) break; const yy = k === 0 ? y : y; S.box(f, xm - hw - 0.06, xm + hw + 0.06, yy - 0.06, yy + h + 0.06, 0, 0.03, { ...cx.m.trim, c: mul(cx.m.trim.c, 0.9) }, 'flrtb'); const q = cx.G; void q; paneAt(cx, p, xm - hw, xm + hw, yy, yy + h, 0.035, WIN.stair, c, k); } });
    S.face(f, 0, f.len, P.yAttic, top, 0, up, P.yF, 1, 0.9);
    S.b.zone = NOZONE; o.wall?.(p, i);
  });
  if (b.rec.P) tunnels(cx);
}
import { pane, sign } from '../kit/facade';
/** faded painted advertisement high on a blind firewall */
const ADS = ['Одеса', 'Чай · Кава', 'Фотографія', 'Морозиво', 'Ательє мод', 'Годинники', 'Перлина біля моря', 'Соки · Води'];
function advert(cx: Cx, p: WallPlan, i: number) { const { b } = cx, y0 = b.base + p.w.nh; const free = b.top - y0; if (free < 4 || p.w.f.len < 8 || p.w.ring || cx.h(i, 201) > 0.16) return; sign(cx, p.w.f, p.w.f.len / 2, y0 + free * 0.58, 0.03, Math.min(2.2, free * 0.35), p.w.f.len * 0.8, ADS[Math.floor(cx.h(i, 202) * ADS.length)], 'shop_painted', 0.82); }
function paneAt(cx: Cx, p: WallPlan, x0: number, x1: number, y0: number, y1: number, z: number, st: number, c: number, k: number) { pane(cx.G, p.w.f, x0, x1, y0, y1, z, st, c, k, p.seed); }
/** drop openings that would overlap */
function clampOps(ops: Opening[]): Opening[] { ops.sort((a, b) => a.x0 - b.x0); const out: Opening[] = []; for (const o of ops) { const l = out[out.length - 1]; if (l && o.x0 < l.x1 + 0.02) { if (l.empty || !o.empty) continue; out.pop(); } out.push(o); } return out; }
export const withSill = (cx: Cx, m: Mat) => (p: WallPlan, o: Opening) => sill(cx, p, o, m);
export const C = (h: string): RGB => hex(h);
