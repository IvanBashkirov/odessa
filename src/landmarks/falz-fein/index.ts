// Будинок з Атлантами — the income house of the Falz-Feins (L. Vlodek, S. Landesman, c. 1899–1901), Hoholia 7.
// OSM w160454359; the artwork node n5137663351 marks the corner where two giants hold the starry globe under the bay window.
// World-aligned frame (x east, z south), y = 0 the pavement at that corner. The street climbs about a metre to the south.
import type { GameContext } from '@/core/api';
import { Frame, Mason, sculpt, type LandmarkModule, type V3 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, figures, assemble, edges, ground, nextFrame, outward, shrink, type Edge, type Op } from '../hist_lib/lib';
import { GLOBE, GLOBE_R, atlas } from './atlas';

const WALL = 0xa9b8b4, PALE = 0xb9c6c0, TRIM = 0xf1ede1, RUST = 0xc3cac3, SCULPT = 0xd9d6c9, ROOF = 0x7d8488;
const FL = [4.7, 4.0, 3.9, 3.7], TOP = 16.3, BASE = -4, CUT = 3.0;
const raw = outward((osm as any).w160454359.polygons[0].outer as number[]);
/** ring with the north-west corner cut off */
const RING = (() => { const o: number[] = [], n = raw.length / 2; for (let i = 0; i < n; i++) { const x = raw[i * 2], z = raw[i * 2 + 1]; if (Math.hypot(x + 407.97, z + 193.69) < 0.3) { for (const j of [(i + n - 1) % n, (i + 1) % n]) { const dx = raw[j * 2] - x, dz = raw[j * 2 + 1] - z, L = Math.hypot(dx, dz); o.push(x + (dx / L) * CUT, z + (dz / L) * CUT); } } else o.push(x, z); } return o; })();
const E = edges(RING), CORNER = E.find((e) => e.nx < -0.5 && e.nz < -0.5)!, WEST = E.filter((e) => e.nx < -0.95 && e.x < -400), NORTH = E.find((e) => e.nz < -0.95 && e.L > 20)!;
const S = 1.55, PED = 0.64, GY = PED + GLOBE[1] * S, GZ = 1.02, AX = -GLOBE[0] * S;

async function house(H: House) {
  const { b, lod } = H; H.trim = TRIM; H.frame = 0xe9e4d6;
  const skin = (street: boolean) => (f: number) => (f === 0 ? { mat: street ? 'rustic' : 'plaster', c: RUST, depth: 0.34 } : { mat: street ? 'hist_worn' : 'plaster', c: f === 3 ? PALE : WALL });
  const street = (f: number, x: number, i: number, y: number): Op[] => f === 0 ? [{ x, y: 1.5, w: 1.35, h: 2.35, k: 'seg', rise: 0.24, key: true, t: 0.16, lit: 0.4 }]
    : f === 1 ? [{ x, y: y + (i % 2 ? 0.1 : 0.85), w: 1.25, h: i % 2 ? 3.0 : 2.25, t: 0.2, head: i % 2 ? 'pediment' : 'cornice', sill: !(i % 2), lit: 0.6 }]
    : f === 2 ? [{ x, y: y + (i % 2 ? 0.1 : 0.8), w: 1.25, h: i % 2 ? 2.9 : 2.2, t: 0.18, k: 'seg', rise: 0.16, key: true, sill: !(i % 2), lit: 0.6 }] : [{ x, y: y + 0.7, w: 1.2, h: 2.15, k: 'round', t: 0.18, key: true, lit: 0.5 }];
  await H.rest(); for (const e of E) {
    if (e.L < 1.5 && e.x > -400) { b.at({ x: e.x, z: e.z, ry: e.ry }, () => H.wall(-e.L / 2, e.L / 2, BASE, TOP, 0, [], { mat: 'plaster', c: WALL })); continue; }
    b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
      const h = e.L / 2;
      if (e === CORNER) {
        H.wall(-h, h, BASE, TOP, 0, [{ x: 0, y: 0.32, w: 1.3, h: 2.75, k: 'round', f: 'door', frame: 0x4c3324, t: 0.22, key: true }], { mat: 'plaster', c: RUST, depth: 0.35 }); b.mat('granite', 0x8e8b84); b.box(-0.8, BASE, 0, 0.8, 0.16, 0.85, 'b'); b.box(-0.8, 0.16, 0, 0.8, 0.32, 0.45, 'b'); return;
      }
      if (e.nx < -0.95 && e.x < -400) {
        if (e.L < 4) { // carriage arch into the yard, at the uphill end
          H.front(e.L, FL, BASE, 1, (f, x, _i, y) => (f === 0 ? [{ x, y: 0.95, w: 2.05, h: 3.2, k: 'seg', rise: 0.5, f: 'door', frame: 0x4d3a2a, t: 0.22, key: true }] : [{ x, y: y + 0.8, w: 1.3, h: f === 3 ? 2.1 : 2.3, k: f === 3 ? 'round' : 'rect', t: 0.18, head: f === 1 ? 'cornice' : undefined }]), skin(true)); return;
        }
        H.front(e.L, FL, BASE, 5, street, skin(true));
        const w = e.L / 5; for (const i of [1, 3]) for (const y of [FL[0] + 0.1, FL[0] + FL[1] + 0.1]) H.balcony(-h + w * (i + 0.5), y, 0, 2.3);
        if (!lod) for (let i = 0; i <= 5; i++) { const x = Math.max(-h + 0.32, Math.min(h - 0.32, -h + w * i)); H.col('ionic', x, FL[0] + 0.3, 0, FL[1] + FL[2] - 0.5, 0.52, { pilaster: true, depth: 0.14 }); }
        H.gutter(h - 0.15, 0, 1, TOP); return;
      }
      if (e === NORTH) { H.front(e.L, FL, BASE, 7, (f, x, i, y) => street(f, x, f === 0 ? 0 : i % 3 === 1 ? 1 : 0, y).map((o) => ({ ...o, head: f === 1 ? 'cornice' : undefined })), skin(true)); const w = e.L / 7; for (const i of [1, 4]) for (const y of [FL[0] + 0.1, FL[0] + FL[1] + 0.1]) H.balcony(-h + w * (i + 0.5), y, 0, 2.1); H.gutter(-h + 0.2, 0, -1, TOP); H.gutter(h - 0.2, 0, 1, TOP); return; }
      const party = e.nz > 0.95 && e.z > -172.5; if (party) { H.wall(-h, h, BASE, TOP, 0, [], { mat: 'plaster', c: 0xe4d6b8 }); return; }
      H.front(e.L, FL, BASE, Math.max(1, Math.round(e.L / 3.4)), (_f, x, _i, y) => [{ x, y: y + 1, w: 1.15, h: 2, t: 0, lit: 0.5 }], () => ({ mat: 'hist_worn', c: 0xcfc7ab, depth: 0.2 }));
    });
  }
  // courses round the two street fronts; the corner bay swallows them
  const wA = WEST.slice().sort((p, q) => p.z - q.z), path = [wA[wA.length - 1], ...[]] as Edge[]; void path;
  const south = Math.max(...WEST.map((e) => Math.max(e.a[1], e.b[1]))), pW = [-408.09, south, -408.0, CORNER.z + CUT / 2, CORNER.x + CUT / 2, NORTH.z, -378.45, -193.42];
  const pathOut = (() => { const t = [...pW]; const dx = t[2] - t[0], dz = t[3] - t[1]; return dz / Math.hypot(dx, dz) < 0 && true ? t : t; })();
  // Mason.sweep puts mouldings to the side (dz,-dx): going north along the west front that is −x, outside
  await H.rest(); b.mat('granite', 0x85837d); b.sweep([[0.12, BASE], [0.12, 0.95], [0.02, 1.08], [0, 1.08]], pathOut, 0); H.string(pathOut, FL[0] - 0.28, 0.42, 0.26); H.string(pathOut, FL[0] + FL[1] + FL[2] - 0.12, 0.3, 0.18);
  await H.rest(); if (!lod) { b.mat('stone', 0xdfe2d8); b.sweep([[0.03, 0], [0.03, 0.5]], pathOut, TOP - 0.62); }
  await H.rest(); H.cornice(RING, TOP - 0.1, 1.0, 0.8, { closed: true, brackets: lod ? undefined : 1.05 }); H.tinRoof(RING, TOP + 0.86, 0.78, 4, 1.7, ROOF);
  // attic gablet over the carriage arch
  await H.rest(); b.at({ x: -408, z: south - 1.5, ry: -Math.PI / 2 }, () => { H.wall(0, 0, 0, 0, 0.02, [{ x: 0, y: TOP + 1.35, w: 0.95, h: 0.95, k: 'circle', f: 'glazed', t: 0.16 }], { mat: 'plaster', c: PALE, outer: [[-1.45, TOP + 0.85], [1.45, TOP + 0.85], [1.45, TOP + 2], [0.7, TOP + 2.9], [-0.7, TOP + 2.9], [-1.45, TOP + 2]] }); b.mat('stone', TRIM); for (const [p, q] of [[[-1.6, 2], [-0.75, 3]], [[-0.8, 3], [0.8, 3]], [[0.75, 3], [1.6, 2]]]) b.bar([p[0], TOP + p[1], 0], [q[0], TOP + q[1], 0], 0.4, 0.2); b.mat('tin', ROOF); b.box(-1.4, TOP + 0.9, -1.8, 1.4, TOP + 2.4, -0.02, 'bs'); });
  await H.rest(); for (const [x, z] of [[-398, -186], [-386, -188], [-398, -177]]) H.chimney(x, z, TOP + 2.5);
  await corner(H);
}
/** bay turret on the corbel, globe, giants */
async function corner(H: House) {
  const { b, lod } = H;
  await H.rest(); b.at({ x: CORNER.x, z: CORNER.z, ry: CORNER.ry }, () => {
    const R = 1.85, cz = 0.1, k = Math.tan(Math.PI / 8) * R * 2, y0 = 5.05;
    // corbel growing out of the globe
    b.mat('stone', TRIM); H.facet([[0.5, GY + GLOBE_R * S - 0.12], [0.62, GY + GLOBE_R * S + 0.1], [0.62, GY + GLOBE_R * S + 0.2]], 8, 0, GZ - 0.45); b.shade(() => 0.86, () => { const P = (r: number, y: number, z: number, a: number): V3 => [Math.sin(a) * r / Math.cos(Math.PI / 8), y, z + Math.cos(a) * r / Math.cos(Math.PI / 8)]; const lv: [number, number, number][] = [[0.6, GY + GLOBE_R * S + 0.15, GZ - 0.45], [0.95, GY + GLOBE_R * S + 0.32, 0.45], [1.45, y0 - 0.45, 0.25], [R, y0 - 0.08, cz], [R + 0.14, y0, cz], [R + 0.14, y0 + 0.2, cz], [R, y0 + 0.26, cz]]; for (let j = 0; j < lv.length - 1; j++) for (let i = 0; i < 8; i++) { const a = ((i - 0.5) / 8) * Math.PI * 2, c = a + Math.PI / 4, [r, y, z] = lv[j], [r2, y2, z2] = lv[j + 1]; b.quad(P(r, y, z, a), P(r, y, z, c), P(r2, y2, z2, c), P(r2, y2, z2, a)); } });
    const fl = [[y0 + 0.26, FL[0] + FL[1] + 0.1], [FL[0] + FL[1] + 0.1, FL[0] + FL[1] + FL[2]], [FL[0] + FL[1] + FL[2], TOP], [TOP, TOP + 2.3]];
    for (const i of [-2, -1, 0, 1, 2]) b.at({ x: 0, z: cz, ry: (i * Math.PI) / 4 }, () => { fl.forEach(([a, c], f) => { const h = c - a; H.wall(-k / 2, k / 2, a, c, R, f === 3 ? [{ x: 0, y: a + 0.8, w: 0.7, h: 1.2, k: 'round', t: 0.12, cols: 1, lit: 0.4 }] : [{ x: 0, y: a + (f ? 0.75 : 0.5), w: 0.98, h: h - (f ? 1.4 : 1.15), k: f === 2 ? 'round' : 'rect', t: 0.13, head: undefined, key: f > 0, lit: 0.8 }], { mat: 'plaster', c: f === 2 ? PALE : WALL, depth: 0.2 }); if (f && !lod) { b.mat('stone', TRIM); b.box(-0.45, a + 0.12, R, 0.45, a + 0.55, R + 0.05); } }); });
    for (const i of [3, 4, 5]) b.at({ x: 0, z: cz, ry: (i * Math.PI) / 4 }, () => H.wall(-k / 2, k / 2, TOP, TOP + 2.3, R, [], { mat: 'plaster', c: WALL }));
    b.mat('stone', TRIM); for (const [y, h, p] of [[fl[1][0] - 0.12, 0.26, 0.13], [fl[2][0] - 0.12, 0.28, 0.15], [TOP - 0.12, 0.8, 0.5], [TOP + 2.2, 0.35, 0.3]]) H.facet([[R, y], [R + p * 0.4, y + h * 0.3], [R + p, y + h * 0.7], [R + p, y + h], [R, y + h + 0.05]], 8, 0, cz);
    b.mat('tin', 0x66757b); H.facet([[R + 0.32, TOP + 2.55], [1.35, TOP + 3.8], [0.85, TOP + 5.6], [0.34, TOP + 8.2], [0.05, TOP + 10.4]], 8, 0, cz); b.mat('paint', 0x2b3230); b.bar([0, TOP + 10.3, cz], [0, TOP + 12, cz], 0.05); b.ellipsoid(0, TOP + 10.6, cz, 0.16, 0.16, 0.16, 8, 6);
    // plinth of the giants
    b.mat('granite', 0x9a978f); b.grounded(BASE + 3.4, 1.2, 0.7, () => { for (const s of [-1, 1]) { b.block(s * AX, BASE, 0.5, 1.12, -BASE + 0.18, 1.5, 0.03); b.block(s * AX, 0.18, 0.5, 0.96, PED - 0.32, 1.32, 0.03); b.block(s * AX, PED - 0.14, 0.5, 1.1, 0.14, 1.46, 0.03, true); } });
    // globe
    b.mat('stone', 0x7f93a0); const G = GLOBE_R * S; b.ellipsoid(0, GY, GZ - 0.45, G, G, G, lod ? 10 : 36, lod ? 6 : 22);
    if (!lod) { b.mat('stone', 0xf3efe2); const N = 46; for (let i = 0; i < N; i++) { const y = 1 - ((i + 0.5) / N) * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y), n: V3 = [Math.cos(a) * r, y, Math.sin(a) * r]; if (n[2] < -0.45) continue; star(b, [n[0] * G, GY + n[1] * G, GZ - 0.45 + n[2] * G], n, i % 3 ? 0.082 : 0.12); } b.color(0xe6e0cf); b.at({ y: GY, z: GZ - 0.45, rz: 0.4, rx: 0.15 }, () => b.lathe([[G + 0.002, -0.035], [G + 0.03, -0.03], [G + 0.03, 0.03], [G + 0.002, 0.035]], 40)); }
    const A = atlas(); b.mat('stone', SCULPT); for (const s of [1, -1]) b.at({ x: s * AX, y: PED, z: GZ - 0.45 - GLOBE[2] * S, sx: s * S, sy: S, sz: S }, () => { if (lod) { b.tube([[0, 0, 0.05], [0, 0.9, 0], [0.04, 1.45, 0], [0.1, 1.75, 0.1]], [0.17, 0.17, 0.21, 0.11], 6); } else sculpt(b, A.f, A.bounds, 0.024); });
  });
}
function star(b: Mason, p: V3, n: V3, r: number) {
  const h = Math.hypot(n[0], n[2]) || 1, u: V3 = [n[2] / h, 0, -n[0] / h], v: V3 = [n[1] * u[2], n[2] * u[0] - n[0] * u[2], -n[1] * u[0]], P = (i: number): V3 => { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; return [0, 1, 2].map((c) => p[c] + (u[c] * Math.cos(a) + v[c] * Math.sin(a)) * q + n[c] * 0.004) as V3; }, t: V3 = [p[0] + n[0] * 0.035, p[1] + n[1] * 0.035, p[2] + n[2] * 0.035];
  for (let i = 0; i < 10; i++) b.quad(t, P(i), P(i + 1), P(i + 1));
}

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    await figures();
    const y0 = ctx.terrain.heightAt(-408.6, -194.2) + 0.14, f = new Frame(0, y0, 0, 180); void ground;
    const full = new Mason('stone', TRIM); await house(new House(full, 0, rngFor('falz-fein'))); await nextFrame();
    const low = new Mason('stone', TRIM); await house(new House(low, 1, rngFor('falz-fein')));
    const p = new Mason('plaster'); p.prism(shrink(RING, 0.3), BASE, TOP + 0.6); p.at({ x: CORNER.x, z: CORNER.z, ry: CORNER.ry }, () => { const h = new House(p, 1, rngFor('x')); h.facet([[0.6, 4.6], [1.6, 5.1], [1.6, TOP + 2.4], [1.9, TOP + 2.6], [0.8, TOP + 5.6], [0.05, TOP + 10.4]], 8, 0, 0.1); p.ellipsoid(0, GY, GZ - 0.45, 0.6, 0.6, 0.6, 8, 6); for (const s of [-1, 1]) { p.box(s * AX - 0.45, BASE, 0, s * AX + 0.45, PED, 1.1); p.tube([[s * AX, PED, 0.6], [s * AX, 2, 0.55], [s * (AX + 0.08), 3, 0.6]], [0.2, 0.24, 0.12], 6); } });
    const C = (x: number, y: number, z: number, i: number, r: number, kind = 'bulb') => { const n = CORNER; const X = n.x + n.nx * z - n.nz * x, Z = n.z + n.nz * z + n.nx * x; return { x: X, y, z: Z, color: 0xffd19a, range: r, intensity: i, kind }; };
    return assemble(ctx, { id: 'falz-fein', f, full, low, proxy: p, statics: [f.poly(RING, BASE, TOP), ...[-1, 1].map((s) => { const q = C(s * AX, 0, 0.5, 0, 0); return f.circle(q.x, q.z, 0.72, BASE, 3.2, 'stone'); })],
      lamps: [C(0, 2.95, 0.55, 0.9, 7), C(-2.6, 0.6, 3.4, 0.9, 9, 'facade'), C(2.6, 0.6, 3.4, 0.9, 9, 'facade')],
      signs: [{ t: '7\nвул. Гоголя', style: 'house_number', x: -408.2, y: 3.1, z: -187.35, h: 0.34, ry: -Math.PI / 2 }, { t: 'Прибутковий будинок Фальц-Фейнів\nархітектори Л. Влодек, С. Ландесман\nпам’ятка архітектури', style: 'plaque', x: -408.2, y: 2.35, z: -187.35, h: 0.46, ry: -Math.PI / 2, w: 0.75 }] });
  },
};
export default mod;
