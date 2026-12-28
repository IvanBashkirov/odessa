// Палац Потоцьких (1824–28), since 1899 the Fine Arts Museum, Sofiivska 5-А: pale yellow, a six-column Corinthian portico at the back of a green court, quarter-circle galleries running out to the wings.
// Outlines from OSM: the whole w424509788, the higher middle r6483194, the portico roof w436640708. World-aligned frame, y = 0 the court at the portico; the hill drops 6 m behind.
// Window divisions, the wreath in the pediment and the height split are interpretation. The mapped light court of the middle block is roofed over here.
import type { GameContext, StaticShape } from '@/core/api';
import { Frame, Mason, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, assemble, edges, nextFrame, outward, shrink, type Op } from '../hist_lib/lib';

const RAW = outward((osm as any).w424509788.polygons[0].outer as number[]), MAIN = outward((osm as any).r6483194.polygons[0].outer as number[]);
const YEL = 0xecd9a2, WHITE = 0xf8f3e6, BASE = -8, LOW = 5.9, TOP = 12.4, FLOOR = 0.75, P0 = { x: -950.55, z: -586.75, ry: Math.atan2(-0.761, 0.649) }, PW = 7.75, PD = 4.35, CH = 9.35;
const inside = (r: number[], x: number, z: number) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
const nearMain = (x: number, z: number) => edges(MAIN).some((e) => { const dx = e.b[0] - e.a[0], dz = e.b[1] - e.a[1], t = Math.max(0, Math.min(1, ((x - e.a[0]) * dx + (z - e.a[1]) * dz) / (e.L * e.L))); return Math.hypot(x - e.a[0] - dx * t, z - e.a[1] - dz * t) < 0.5; });

export async function palace(H: House) {
  const { b, lod } = H; H.trim = WHITE; H.glow = 0xffdf9f; H.frame = 0xf1ebdc;
  // ── galleries and wings, one tall storey
  for (const e of edges(RAW)) {
    if (nearMain(e.x, e.z)) continue; await H.rest(); const n = e.L < 1.55 ? 0 : Math.max(1, Math.round(e.L / 3.3)), w = e.L / Math.max(1, n), curved = e.L < 2.9, court = curved || e.nx * -0.761 + e.nz * 0.649 > 0.4;
    b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
      const ops: Op[] = []; for (let i = 0; i < n; i++) { const x = -e.L / 2 + w * (i + 0.5); ops.push(court || curved ? { x, y: 0.9, w: curved ? Math.min(1.25, w * 0.62) : 1.35, h: 3.4, k: 'round', t: 0.14, tp: 0.08, key: !curved, lit: 0.8, cols: 2, rows: 3 } : { x, y: 1.4, w: 1.2, h: 2.4, t: 0.15, lit: 0.5 }); }
      H.wall(-e.L / 2, e.L / 2, BASE, LOW, 0, ops, { mat: 'plaster', c: YEL, depth: 0.35 }); if (lod) return;
      if (court) { b.mat('stone', WHITE); for (const s of curved ? [1] : [-1, 1]) { const x = s * (e.L / 2 - (curved ? 0 : 0.35)); b.box(x - 0.2, 0.5, 0, x + 0.2, LOW - 0.75, 0.14, ''); b.box(x - 0.27, LOW - 1.05, 0, x + 0.27, LOW - 0.72, 0.2, ''); } }
    });
  }
  await H.rest(); H.cornice(RAW, LOW - 0.6, 0.7, 0.5, { closed: true }); if (!lod) { b.mat('granite', 0x9d978b); b.sweep([[0.12, BASE], [0.12, 0.4], [0, 0.55]], RAW, 0, { closed: true }); } b.mat('tin', 0x6f8f7c); b.cap([RAW], LOW + 0.12); if (!lod) b.sweep([[-0.1, 0], [-2.6, 1.0], [-5, 0.2]], RAW, LOW + 0.12, { closed: true });
  // ── the middle block, two storeys and an attic
  for (const e of edges(MAIN)) {
    await H.rest(); const free = !inside(RAW, e.x + e.nx * 0.7, e.z + e.nz * 0.7), front = e.nx * -0.761 + e.nz * 0.649 > 0.9, behind = front && Math.hypot(e.x - P0.x, e.z - P0.z) < 2, n = e.L < 2.4 ? 0 : behind ? 5 : Math.max(1, Math.round(e.L / 3.4)), w = e.L / Math.max(1, n), ops: Op[] = [];
    for (let i = 0; i < n; i++) { const x = -e.L / 2 + w * (i + 0.5); if (behind) ops.push(i === 2 ? { x, y: FLOOR, w: 2.0, h: 3.9, k: 'round', f: 'door', frame: 0x5a3b24, t: 0.26, tp: 0.12, key: true } : { x, y: FLOOR + 0.75, w: 1.45, h: 3.0, k: 'round', t: 0.2, tp: 0.1, key: true, lit: 1 }, { x, y: 6.35, w: 1.45, h: 2.9, t: 0.2, lit: 1 }); else { if (free) ops.push({ x, y: 1.0, w: 1.35, h: 2.9, k: 'round', t: 0.18, tp: 0.09, key: true, lit: 0.7 }); ops.push({ x, y: 6.75, w: 1.4, h: 2.7, t: 0.2, head: free && !front ? undefined : i % 2 ? 'cornice' : 'pediment', lit: 0.75 }); } }
    b.at({ x: e.x, z: e.z, ry: e.ry }, () => { H.wall(-e.L / 2, e.L / 2, BASE, TOP, 0, ops, { mat: 'plaster', c: YEL, depth: 0.42 }); if (lod || e.L < 2.4) return; b.mat('stone', WHITE); if (behind) for (let i = 0; i <= 5; i++) { const x = Math.max(-e.L / 2 + 0.45, Math.min(e.L / 2 - 0.45, -e.L / 2 + w * i)); H.col('corinthian', x, FLOOR, 0, CH, 0.86, { pilaster: true, depth: 0.2 }); } else for (const s of [-1, 1]) for (let y = 0.6, i = 0; y < TOP - 1.3; y += 0.6, i++) { const q = i % 2 ? 0.55 : 0.75; b.box(s > 0 ? e.L / 2 - q : -e.L / 2, y, 0, s > 0 ? e.L / 2 : -e.L / 2 + q, y + 0.54, 0.07, 'n'); } });
  }
  await H.rest(); if (!lod) { H.string(MAIN, 5.95, 0.32, 0.2, WHITE, true); } H.cornice(MAIN, TOP - 0.7, 0.9, 0.75, { closed: true, dentils: lod ? undefined : 0.26 }); H.tinRoof(MAIN, TOP + 0.18, 0.4, 5.6, 2.2, 0x6f8f7c);
  await H.rest(); if (!lod) for (const [x, z] of [[-938, -596], [-931, -590], [-949, -602]]) { b.mat('hist_worn', 0xd8c7a0); b.box(x - 0.4, TOP + 1, z - 0.4, x + 0.4, TOP + 3.4, z + 0.4); b.mat('stone', 0xc9c2b4); b.box(x - 0.48, TOP + 3.4, z - 0.48, x + 0.48, TOP + 3.55, z + 0.48, ''); }
  // ── the portico
  const P = async (fn: () => void) => { await H.rest(); b.at({ x: P0.x, z: P0.z, ry: P0.ry }, fn); };
  await P(() => { b.mat('granite', 0xb0aa9d); for (let i = 0; i < (lod ? 1 : 5); i++) b.box(-PW - 0.7 - i * 0.34, BASE, -0.1, PW + 0.7 + i * 0.34, FLOOR - i * 0.15, PD + 0.75 + i * 0.34, 'bn'); });
  for (let i = 0; i < 6; i++) await P(() => H.col('corinthian', -PW + (2 * PW * i) / 5, FLOOR, PD, CH, 0.95, { segs: 14, flutes: lod ? undefined : 16 }));
  for (const s of [-1, 1]) await P(() => H.col('corinthian', s * PW, FLOOR, PD * 0.42, CH, 0.95, { segs: 14 }));
  await P(() => {
    const y = FLOOR + CH, hw = PW + 0.5, zf = PD + 0.5; b.mat('stone', WHITE); b.box(-hw, y, PD - 0.45, hw, y + 1.15, zf, ''); for (const s of [-1, 1]) b.box(s * hw, y, 0, s * (hw - 0.95), y + 1.15, PD - 0.4, ''); b.box(-hw + 0.9, y + 0.75, -0.05, hw - 0.9, y + 1.1, PD - 0.4, 't');
    H.cornice([hw, 0, hw, zf, -hw, zf, -hw, 0], y + 0.95, 0.75, 0.75, { dentils: lod ? undefined : 0.24 }); const yp = y + 1.72, rise = 3.0; H.wall(0, 0, 0, 0, zf - 0.12, [], { mat: 'plaster', c: YEL, outer: [[-hw, yp], [hw, yp], [0, yp + rise]] }); b.mat('stone', WHITE); for (const s of [-1, 1]) { b.bar([s * (hw + 0.72), yp + 0.05, zf + 0.22], [0, yp + rise + 0.33, zf + 0.22], 1.0, 0.36); b.bar([s * (hw + 0.4), yp - 0.12, zf + 0.02], [0, yp + rise + 0.08, zf + 0.02], 0.6, 0.2); }
    b.mat('tin', 0x6f8f7c); for (const s of [-1, 1]) { const c: [number, number, number][] = [[s * (hw + 0.7), yp + 0.12, zf + 0.6], [s * (hw + 0.7), yp + 0.12, -5], [0, yp + rise + 0.45, -5], [0, yp + rise + 0.45, zf + 0.6]]; if (s < 0) c.reverse(); b.quad(c[0], c[1], c[2], c[3]); }
    if (lod) return; b.mat('stone', WHITE); for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; b.at({ x: Math.sin(a) * 0.85, y: yp + 1.18 + Math.cos(a) * 0.85, z: zf - 0.08, rz: -a + 0.5 * (i % 2 ? 1 : -1) }, () => b.ellipsoid(0, 0, 0, 0.21, 0.08, 0.07, 5, 3)); } b.ellipsoid(0, yp + 1.18, zf - 0.1, 0.42, 0.5, 0.12, 12, 6); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.at({ x: s * (1.3 + i * 0.52), y: yp + 0.72 - i * 0.045, z: zf - 0.08, rz: s * (i % 2 ? 0.9 : 0.35) }, () => b.ellipsoid(0, 0, 0, 0.3, 0.1, 0.07, 5, 3));
    for (const s of [-1, 1]) { b.mat('paint', 0x23262a); b.bar([s * 1.55, y - 0.2, PD * 0.5], [s * 1.55, 5.6, PD * 0.5], 0.025); b.lathe([[0.02, 5.6], [0.3, 5.45], [0.34, 5.38], [0.24, 5.3]], 8, { cx: s * 1.55, cz: PD * 0.5 }); b.mat('glass').color(0xffe6b4, 1); b.lathe([[0.001, 4.82], [0.16, 4.85], [0.24, 5.3]], 8, { cx: s * 1.55, cz: PD * 0.5 }); }
    // lions' place is empty; two stone urns on the end blocks of the steps
    for (const s of [-1, 1]) { b.mat('granite', 0xb0aa9d); b.box(s * (PW + 1.5) - 0.55, BASE, PD + 0.9, s * (PW + 1.5) + 0.55, 1.0, PD + 2.0, 'b'); b.mat('stone', WHITE); b.lathe([[0.36, 1.0], [0.36, 1.1], [0.14, 1.25], [0.12, 1.42], [0.42, 1.8], [0.52, 2.1], [0.44, 2.16], [0.5, 2.28], [0.4, 2.28], [0.3, 2.1], [0.001, 2.05]], 14, { cx: s * (PW + 1.5), cz: PD + 1.45 }); }
  });
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const g = new Frame(P0.x, 0, P0.z, 180 - (P0.ry * 180) / Math.PI), g0 = g.toWorld(0, PD + 3.2), y0 = ctx.terrain.heightAt(g0.x, g0.z) + 0.1, f = new Frame(0, y0, 0, 180), Q = new Frame(P0.x, y0, P0.z, 180 - (P0.ry * 180) / Math.PI);
    const full = new Mason('stone', WHITE); await palace(new House(full, 0, rngFor('fine-arts'))); await nextFrame(); const low = new Mason('stone', WHITE); await palace(new House(low, 1, rngFor('fine-arts')));
    const p = new Mason('plaster'); p.prism(shrink(RAW, 0.2), BASE, LOW + 0.1); p.prism(shrink(MAIN, 0.3), LOW, TOP + 0.8); p.at({ x: P0.x, z: P0.z, ry: P0.ry }, () => { p.box(-PW - 0.4, FLOOR + CH + 0.1, 0, PW + 0.4, FLOOR + CH + 1.6, PD + 0.4, ''); const y = FLOOR + CH + 1.6; p.quad([-PW, y, PD], [PW, y, PD], [0, y + 3, PD], [0, y + 3, PD]); for (let i = 0; i < 6; i++) p.lathe([[0.45, 0.6], [0.4, FLOOR + CH]], 6, { cx: -PW + (2 * PW * i) / 5, cz: PD }); });
    const statics: StaticShape[] = [f.poly(RAW, BASE, LOW), f.poly(MAIN, BASE, TOP)]; for (let i = 0; i < 6; i++) statics.push(Q.circle(-PW + (2 * PW * i) / 5, PD, 0.52, BASE, FLOOR + CH, 'stone')); for (const s of [-1, 1]) statics.push(Q.circle(s * PW, PD * 0.42, 0.52, BASE, FLOOR + CH, 'stone'), Q.rect(s > 0 ? PW + 0.95 : -PW - 2.05, PD + 0.9, s > 0 ? PW + 2.05 : -PW - 0.95, PD + 2.0, BASE, 1.0));
    const V = (x: number, y: number, z: number, i: number, r: number, kind = 'bulb') => { const q = Q.toWorld(x, z); return { x: q.x, y, z: q.z, color: 0xffd9a0, range: r, intensity: i, kind }; }, S = (x: number, z: number) => { const q = Q.toWorld(x, z); return { x: q.x, z: q.z, ry: P0.ry }; }, e = PW + 0.7, st = (v: number) => Math.max(0, Math.min(5, Math.ceil(v / 0.34)));
    return assemble(ctx, { id: 'fine-arts', f, full, low, proxy: p, statics, surfaces: [Q.surface([-e - 1.4, 0, e + 1.4, 0, e + 1.4, PD + 2.15, -e - 1.4, PD + 2.15], (x, z) => FLOOR - st(Math.max(Math.abs(x) - e, z - PD - 0.75)) * 0.15, 1, 'stone')],
      lamps: [V(-1.55, 5.1, PD * 0.5, 1, 12), V(1.55, 5.1, PD * 0.5, 1, 12), V(-11, 0.5, 2.5, 0.9, 18, 'facade'), V(11, 0.5, 2.5, 0.9, 18, 'facade')],
      signs: [{ t: 'Одеський національний\nхудожній музей', style: 'plaque', ...S(1.62, 0.06), y: 2.6, h: 0.5 }, { t: '5-А\nвул. Софіївська', style: 'house_number', ...S(-1.62, 0.06), y: 3.3, h: 0.32 }] });
  },
};
export default mod; void (0 as unknown as V2);
