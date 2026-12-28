// Готель «Брістоль» (A. Bernardazzi, 1898–99), Pushkinska 15, across Bunina from the Philharmonic: dark pink and white Baroque, caryatids at the door, corner turret.
// Outline from OSM r5758628. World-aligned frame, y = 0 the pavement at the door on Pushkinska (west); Bunina falls 6.6 m to the east, so a basement storey opens there.
import type { GameContext } from '@/core/api';
import { Frame, Mason, alongPath, sculpt, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, apron, assemble, edges, figures, nextFrame, outward, shrink, type Op } from '../hist_lib/lib';
import { caryatid } from './caryatid';

const PO = (osm as any).r5758628.polygons[0], RING = outward(PO.outer as number[]), HOLE = PO.holes[0] as number[];
const PINK = 0xc98c86, DEEP = 0xbb7b76, TRIM = 0xf6f0e6, YARD = 0xdcc6a6, ROOF = 0x7a4a3f, FL = [5.0, 4.6, 4.3, 3.3], TOP = 17.2, BASE = -9;
const Es = edges(RING), DOOR = { x: 144.05, z: 751.6 }, CORNER = { x: 141.2, z: 775.3 }, WRY = Math.atan2(-0.9935, -0.114);

export async function hotel(H: House, gy: (x: number, z: number) => number) {
  const { b, lod } = H; H.trim = TRIM; H.frame = 0xf0ebe0; H.glow = 0xffd99c;
  for (const e of Es) {
    await H.rest(); const west = e.nx < -0.9 && e.L > 10, south = e.nz > 0.9, street = west || south, n = e.L < 5 ? 1 : Math.round(e.L / 3.75), h = e.L / 2, w = e.L / n;
    b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
      const W = (x: number) => ({ x: e.x + x * Math.cos(e.ry), z: e.z - x * Math.sin(e.ry) });
      H.front(e.L, FL, BASE, n, (f, x, i, y): Op[] => {
        if (!street) return f < 2 || i % 2 ? [] : [{ x, y: y + 1, w: 1.2, h: 2.1, t: 0, lit: 0.5 }];
        const p = W(x); if (Math.hypot(p.x - DOOR.x, p.z - DOOR.z) < 5.2 || Math.hypot(p.x - CORNER.x, p.z - CORNER.z) < 3.9) return [];
        if (f === 0) { const g = gy(p.x + e.nx, p.z + e.nz), o: Op[] = [{ x, y: 1.15, w: 1.7, h: 3.0, k: 'round', t: 0.2, key: true, lit: 0.7 }]; if (g < -2.9) o.push({ x, y: Math.max(g + 1.0, -5.2), w: 1.5, h: Math.min(2.3, -1.1 - Math.max(g + 1.0, -5.2)), k: 'seg', rise: 0.25, t: 0.14, lit: 0.5 }); return o; }
        if (f === 1) return [{ x, y: y + 0.75, w: 1.35, h: 2.75, t: 0.22, head: i % 2 ? 'pediment' : 'cornice', lit: 0.6 }];
        if (f === 2) return [{ x, y: y + 0.7, w: 1.35, h: 2.5, k: 'seg', rise: 0.2, t: 0.2, key: true, lit: 0.6 }]; return [{ x, y: y + 0.65, w: 1.25, h: 1.85, k: 'seg', rise: 0.25, t: 0.16, lit: 0.5 }];
      }, (f) => ({ mat: !street ? 'hist_worn' : f ? 'plaster' : 'rustic', c: !street ? YARD : f ? PINK : DEEP, depth: street ? 0.34 : 0.2 }));
      if (!street || lod) return;
      for (let i = 0; i <= n; i++) { const x = Math.max(-h + 0.35, Math.min(h - 0.35, -h + w * i)), p = W(x); if (Math.hypot(p.x - DOOR.x, p.z - DOOR.z) < 4.9 || Math.hypot(p.x - CORNER.x, p.z - CORNER.z) < 3.2) continue; H.col('ionic', x, FL[0] + 0.35, 0, FL[1] + FL[2] - 0.55, 0.56, { pilaster: true, depth: 0.16 }); b.mat('stone', TRIM); b.box(x - 0.3, FL[0] + FL[1] + FL[2] + 0.25, 0, x + 0.3, TOP - 0.55, 0.1, 'bt'); }
      // stucco wreaths under the attic windows, balconies every third bay
      for (let i = 0; i < n; i++) { const x = -h + w * (i + 0.5), p = W(x); if (Math.hypot(p.x - DOOR.x, p.z - DOOR.z) < 5.2 || Math.hypot(p.x - CORNER.x, p.z - CORNER.z) < 4.2) continue; if (i % 6 === 1) { H.balcony(x, FL[0] + 0.62, 0, 2.3); } b.mat('stone', TRIM); const y = FL[0] + FL[1] + 0.32; if (i % 4 === 1) for (let k = 0; k < 5; k++) { const t = (k - 2) / 2; b.ellipsoid(x + t * 0.6, y - 0.02 - 0.2 * (1 - t * t) + 0.12, 0.03, 0.18, 0.1, 0.07, 5, 3); } }
    });
  }
  { const yard = outward([...HOLE]); for (const e of edges(yard)) { await H.rest(); b.at({ x: e.x, z: e.z, ry: e.ry + Math.PI }, () => { const n = Math.max(1, Math.round(e.L / 3.8)), ops: Op[] = []; if (!lod) for (let i = 0; i < n; i++) for (const y of [10, 14.2]) if (i % 2 === 0) ops.push({ x: -e.L / 2 + (e.L / n) * (i + 0.5), y, w: 1.1, h: 1.9, t: 0 }); H.wall(-e.L / 2, e.L / 2, BASE, TOP, 0, ops, { mat: 'hist_worn', c: YARD, depth: 0.2 }); }); } }
  await H.rest(); b.mat('granite', 0x86827b); b.sweep([[0.14, BASE], [0.14, 0.75], [0, 0.95]], RING, 0, { closed: true }); H.string(RING, FL[0] - 0.22, 0.45, 0.28, TRIM, true); H.string(RING, FL[0] + FL[1] + FL[2] - 0.1, 0.34, 0.2, TRIM, true);
  await H.rest(); H.cornice(RING, TOP - 0.35, 0.95, 0.8, { closed: true });
  if (!lod) for (const e of Es) if ((e.nx < -0.9 || e.nz > 0.9) && e.L > 5) { await H.rest(); b.mat('stone', TRIM); alongPath([e.a[0], e.a[1], e.b[0], e.b[1]], 1.25, false, false, (x, z, ry) => b.at({ x, y: TOP - 0.35, z, ry }, () => b.box(-0.15, -0.5, 0, 0.15, 0.34, 0.58, 't'))); }
  b.mat('tin', ROOF); b.cap([RING, HOLE], TOP + 0.55); if (!lod) b.sweep([[-0.9, 0], [-4.8, 2.0], [-9.4, 0.4]], RING, TOP + 0.55, { closed: true });
  // roof balustrade with urns on the two streets
  const top = outward([...RING]), run = edges(top).filter((e) => e.nx < -0.9 || e.nz > 0.9);
  for (const e of run) { await H.rest(); const p = [e.a[0], e.a[1], e.b[0], e.b[1]], y = TOP + 0.6; b.mat('stone', TRIM); b.sweep([[0.12, 0], [0.12, 0.18], [-0.2, 0.18], [-0.2, 0]], p, y); b.sweep([[0.14, 0.86], [0.14, 1.0], [-0.22, 1.0], [-0.22, 0.86]], p, y); if (lod) { b.sweep([[0, 0], [0, 0.9], [-0.1, 0.9], [-0.1, 0]], p, y); continue; }
    let i = 0; alongPath(p, 0.56, false, false, (x, z, ry) => { i++; b.at({ x, y: y + 0.18, z, ry }, () => { if (i % 8 === 4) { b.box(-0.24, 0, -0.26, 0.24, 0.95, 0.2, 'b'); b.lathe([[0.1, 0.95], [0.07, 1.05], [0.24, 1.35], [0.2, 1.5], [0.05, 1.56], [0, 1.72]], 8, { cz: -0.03 }); } else b.lathe([[0.06, 0], [0.1, 0.22], [0.045, 0.5], [0.075, 0.68]], 4, { cz: -0.03 }); }); }); }
  await H.rest(); await door(H); await H.rest(); turret(H);
}
/** the projecting middle of the Pushkinska front: caryatids, balcony, double columns, broken gable */
async function door(H: House) {
  const { b, lod } = H, A = caryatid();
  b.at({ x: DOOR.x, z: DOOR.z, ry: WRY }, () => {
    const W = 4.6, z = 0.75; H.wall(-W, W, BASE, FL[0], z, [{ x: 0, y: 0.3, w: 2.3, h: 3.7, k: 'round', f: 'door', frame: 0x4b2f22, t: 0.24, key: true }, ...[-3.45, 3.45].map((x): Op => ({ x, y: 1.3, w: 0.95, h: 2.6, k: 'round', t: 0.16, lit: 1, cols: 1 }))], { mat: 'rustic', c: DEEP, depth: 0.6 });
    H.wall(-W, W, FL[0], TOP + 0.1, z, [-2.7, 0, 2.7].flatMap((x): Op[] => [{ x, y: FL[0] + 0.55, w: x ? 1.2 : 1.6, h: 3.0, k: 'round', t: 0.2, key: true, lit: 0.9 }, { x, y: FL[0] + FL[1] + 0.6, w: x ? 1.2 : 1.6, h: 2.6, k: 'seg', rise: 0.2, t: 0.2, key: true, lit: 0.8 }, { x, y: FL[0] + FL[1] + FL[2] + 0.65, w: 1.15, h: 1.85, k: 'round', t: 0.16, key: true }]), { mat: 'plaster', c: PINK, depth: 0.4 });
    for (const s of [-1, 1]) b.at({ x: s * W, z: z - 0.6, ry: (s * Math.PI) / 2 }, () => H.wall(-0.65, 0.65, BASE, TOP, 0, [], { mat: 'plaster', c: PINK }));
    b.mat('granite', 0x86827b); b.box(-W, BASE, 0, -1.75, 0.8, z + 0.12, 'bn'); b.box(1.75, BASE, 0, W, 0.8, z + 0.12, 'bn'); b.box(-1.7, BASE, 0, 1.7, 0.15, z + 1.0, 'bn'); b.box(-1.5, 0.15, 0, 1.5, 0.3, z + 0.55, 'bn');
    // giant double columns over the balcony
    for (const x of [-4.15, -1.38, 1.38, 4.15]) H.col('ionic', x, FL[0] + 0.3, z + 0.22, FL[1] + FL[2] - 0.35, 0.58, { segs: 10 });
    b.mat('stone', TRIM); const ye = FL[0] + FL[1] + FL[2] - 0.05; H.cornice([W + 0.1, z - 0.5, W + 0.1, z + 0.45, -W - 0.1, z + 0.45, -W - 0.1, z - 0.5], ye, 0.5, 0.3); H.cornice([W, -0.5, W, z, -W, z, -W, -0.5], TOP - 0.35, 1.0, 0.8, { dentils: lod ? undefined : 0.16 });
    // gable with an oval window, volutes and a shell on top
    const y = TOP + 0.65; H.wall(0, 0, 0, 0, z - 0.1, [{ x: 0, y: y + 0.9, w: 1.3, h: 1.3, k: 'circle', f: 'glazed', t: 0.2, lit: 1 }], { mat: 'plaster', c: PINK, outer: [[-3.6, y], [3.6, y], [3.3, y + 0.9], [2.1, y + 1.5], [1.7, y + 2.8], [0.8, y + 3.5], [-0.8, y + 3.5], [-1.7, y + 2.8], [-2.1, y + 1.5], [-3.3, y + 0.9]], depth: 0.25 }); b.mat('stone', TRIM); const c: V2[] = [[3.7, 0], [3.4, 0.95], [2.2, 1.55], [1.8, 2.9], [0.85, 3.6]]; for (const s of [-1, 1]) for (let i = 0; i < c.length - 1; i++) b.bar([s * c[i][0], y + c[i][1], z - 0.15], [s * c[i + 1][0], y + c[i + 1][1], z - 0.15], 0.3, 0.42); b.bar([-0.95, y + 3.62, z - 0.15], [0.95, y + 3.62, z - 0.15], 0.34, 0.46); b.box(-3.5, y - 0.1, z - 1.1, 3.5, y + 0.8, z - 0.12, 'bs');
    if (!lod) { for (let i = 0; i < 7; i++) { const a = ((i - 3) / 3) * 1.15; b.at({ y: y + 3.75, z: z - 0.1, rz: -a }, () => b.ellipsoid(0, 0.42, 0, 0.11, 0.44, 0.1, 6, 5)); } for (const s of [-1, 1]) b.lathe([[0.16, y + 0.9], [0.1, y + 1.05], [0.3, y + 1.5], [0.24, y + 1.7], [0.05, y + 1.78], [0, y + 2]], 10, { cx: s * 3.35, cz: z - 0.2 }); }
    // balcony carried by the two women, standing on pedestals either side of the door
    b.mat('stone', TRIM); b.box(-2.7, FL[0] - 0.32, z, 2.7, FL[0] + 0.02, z + 1.55, ''); H.cornice([2.7, z, 2.7, z + 1.55, -2.7, z + 1.55, -2.7, z], FL[0] - 0.5, 0.3, 0.12);
    if (!lod) { for (let i = 0; i <= 15; i++) { const x = -2.5 + i / 3; b.lathe([[0.06, 0], [0.1, 0.2], [0.045, 0.46], [0.07, 0.62]].map(([r, v]) => [r, v + FL[0] + 0.1] as V2), 6, { cx: x, cz: z + 1.4 }); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.lathe([[0.06, 0], [0.1, 0.2], [0.045, 0.46], [0.07, 0.62]].map(([r, v]) => [r, v + FL[0] + 0.1] as V2), 6, { cx: s * 2.55, cz: z + 0.15 + i * 0.34 }); } b.box(-2.65, FL[0] + 0.72, z + 1.28, 2.65, FL[0] + 0.86, z + 1.53, ''); for (const s of [-1, 1]) b.box(s * 2.55 - 0.12, FL[0] + 0.72, z, s * 2.55 + 0.12, FL[0] + 0.86, z + 1.4, '');
  });
  for (const s of [-1, 1]) { await H.rest(); b.at({ x: DOOR.x, z: DOOR.z, ry: WRY }, () => { const z = 1.6, S = (FL[0] - 0.5 - 1.3) / 1.86; b.mat('granite', 0x9a958c); b.block(s * 2.05, BASE, z, 0.98, -BASE + 0.2, 0.98, 0.03); b.block(s * 2.05, 0.2, z, 0.84, 0.95, 0.84, 0.03); b.block(s * 2.05, 1.15, z, 0.98, 0.15, 0.98, 0.03, true); b.mat('stone', TRIM); if (lod) { b.lathe([[0.4, 1.3], [0.3, 3.2], [0.25, 4.5]], 6, { cx: s * 2.05, cz: z }); return; } b.at({ x: s * 2.05, y: 1.35, z: z - 0.02, sx: -s * S, sy: S, sz: S }, () => { sculpt(b, A.f, A.bounds, 0.034); }); }); }
}
/** round corner tower with a bell-shaped dome */
function turret(H: House) {
  const { b, lod } = H, R = 2.75, N = 8, k = Math.tan(Math.PI / N) * R * 2, x = CORNER.x + 0.9, z = CORNER.z - 0.8;
  b.at({ x, z, ry: -Math.PI / 4 }, () => {
    for (let i = 0; i < N; i++) b.at({ ry: (i * Math.PI * 2) / N }, () => { const out = i < 3 || i > 5; const at = (y: number, w: number, h: number, o: Partial<Op> = {}): Op => ({ x: 0, y, w, h, t: 0.15, lit: 0.8, ...o });
      H.wall(-k / 2, k / 2, BASE, FL[0], R, out ? [at(1.15, 1.2, 3.0, { k: 'round', key: true })] : [], { mat: 'rustic', c: DEEP, depth: 0.3 });
      H.wall(-k / 2, k / 2, FL[0], TOP + 0.2, R, out ? [at(FL[0] + 0.75, 1.2, 2.75, { head: 'cornice' }), at(FL[0] + FL[1] + 0.7, 1.2, 2.5, { k: 'seg', rise: 0.2, key: true }), at(TOP - 2.65, 1.1, 1.85, { k: 'round', key: true })] : [], { mat: 'plaster', c: PINK, depth: 0.3 }); H.wall(-k / 2, k / 2, TOP + 0.2, TOP + 3.6, R, out ? [at(TOP + 1.25, 1.0, 1.7, { k: 'round', key: true, lit: 0.5 })] : [], { mat: 'plaster', c: PINK, depth: 0.3 }); });
    b.mat('stone', TRIM); for (const [y, h, p] of [[FL[0] - 0.22, 0.45, 0.28], [FL[0] + FL[1] + FL[2] - 0.1, 0.34, 0.2], [TOP - 0.35, 0.95, 0.75], [TOP + 3.3, 0.6, 0.5]]) H.facet([[R, y], [R + p * 0.4, y + h * 0.35], [R + p, y + h * 0.7], [R + p, y + h], [R, y + h + 0.06]], N); b.mat('granite', 0x86827b); H.facet([[R + 0.14, BASE], [R + 0.14, 0.75], [R, 0.95]], N);
    b.mat('tin', 0x6d7f79); H.facet([[R + 0.35, TOP + 3.9], [R + 0.1, TOP + 4.7], [R - 0.15, TOP + 5.7], [R - 0.75, TOP + 6.9], [1.0, TOP + 7.8], [0.78, TOP + 8.1]], N * (lod ? 1 : 2)); b.mat('stone', TRIM); H.facet([[0.72, TOP + 8.0], [0.72, TOP + 9.3], [0.95, TOP + 9.45]], N); b.mat('tin', 0x6d7f79); H.facet([[0.98, TOP + 9.45], [0.6, TOP + 10.1], [0.12, TOP + 10.6], [0.05, TOP + 12.4]], N); if (!lod) { b.mat('paint', 0xc9a250); b.ellipsoid(0, TOP + 11.2, 0, 0.2, 0.2, 0.2, 9, 6); }
  });
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    await figures(); const y0 = ctx.terrain.heightAt(DOOR.x - 2, DOOR.z) + 0.1, f = new Frame(0, y0, 0, 180), gy = (x: number, z: number) => ctx.terrain.heightAt(x, z) - y0;
    const full = new Mason('stone', TRIM); await hotel(new House(full, 0, rngFor('bristol')), gy); await nextFrame(); const low = new Mason('stone', TRIM); await hotel(new House(low, 1, rngFor('bristol')), gy);
    const D = new Frame(DOOR.x, y0, DOOR.z, 180 - (WRY * 180) / Math.PI), W = (x: number, z: number) => D.toWorld(x, z);
    const p = new Mason('plaster'); p.prism(shrink(RING, 0.3), BASE, TOP + 1.2, { holes: [HOLE] }); p.lathe([[2.6, BASE], [2.6, TOP + 3.8], [2.4, TOP + 5.8], [0.8, TOP + 8], [0.8, TOP + 9.8], [0, TOP + 11]], 8, { cx: CORNER.x + 0.9, cz: CORNER.z - 0.8 }); p.at({ x: DOOR.x, z: DOOR.z, ry: WRY }, () => { p.box(-4.4, BASE, -0.5, 4.4, TOP + 0.4, 0.6); p.box(-2.6, FL[0] - 0.3, 0.6, 2.6, FL[0] + 0.7, 2.2, ''); p.box(-1.8, TOP, -0.2, 1.8, TOP + 3.6, 0.5); for (const s of [-1, 1]) { p.box(s * 2.05 - 0.4, 0, 1.2, s * 2.05 + 0.4, 1.3, 2.0); p.lathe([[0.36, 1.3], [0.24, 3.2], [0.22, 4.5]], 6, { cx: s * 2.05, cz: 1.6 }); } });
    const V = (x: number, y: number, z: number, i: number, r: number, kind = 'bulb') => { const q = W(x, z); return { x: q.x, y, z: q.z, color: 0xffd29a, range: r, intensity: i, kind }; }, S = (x: number, z: number) => ({ ...W(x, z), ry: WRY });
    return assemble(ctx, { id: 'bristol', f, full, low, proxy: p, statics: [f.poly(RING, BASE, TOP), f.circle(CORNER.x + 0.9, CORNER.z - 0.8, 2.85, BASE, TOP), D.rect(-4.6, -1, 4.6, 0.8, BASE, TOP), ...[-1, 1].map((s) => D.circle(s * 2.05, 1.6, 0.56, BASE, 4.6, 'stone'))],
      lamps: [V(-1.1, 4.1, 1.5, 1, 10), V(1.1, 4.1, 1.5, 1, 10), V(-6.5, 0.5, 3, 0.8, 16, 'facade'), V(6.5, 0.5, 3, 0.8, 16, 'facade')], signs: [{ t: 'Готель «Брістоль»', style: 'plaque', ...S(3.45, 0.79), y: 4.45, h: 0.3 }, { t: '15\nвул. Пушкінська', style: 'house_number', ...S(-3.45, 0.79), y: 4.45, h: 0.32 }] });
  },
};
export default mod; void apron;
