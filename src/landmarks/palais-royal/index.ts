// Пале-Рояль: the hushed garden beside the Opera — round basin with the nymph on her coquina rock, Cupid and Psyche, benches under old trees,
// and the arcaded shop galleries (Torricelli, 1840s) that close it on the north and south.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { LightsApi } from '@/systems/atmosphere/api';
import { Mason, PROFILES, Frame, castIronLamp, column, defineMaterial, disposeTree, placement, stats, windowFill, type LandmarkModule, type Opening, type OsmExtract } from '@/systems/landmarks/kit';
import { ringCentroid } from '@/shared/geom';
import { rngFor } from '@/shared/rng';
import { loadSculptures, sculptMaterial } from '../opera/index';
import { archivolt } from '../opera/facade';
import { offsetRing } from '../opera/plan';
import { Jets, basinWater, type Jet } from '../opera/water';
import { along, away, bench, flowers, hoop } from '../opera/garden';
import osm from './osm.json';

defineMaterial('hedge', { tex: ['hedge', 'foliage', 'plaster'], roughness: 0.95 });
const O = osm as unknown as OsmExtract, ring = (id: string) => O[id].polygons![0].outer;
const LAWNS = ['w442866026', 'w442866027', 'w442866028', 'w442866029', 'w442866030', 'w442866031'];
const HOUSES = Object.keys(O).filter((k) => O[k].tags.building || O[k].tags['addr:housenumber']);
const PAINT = [0xe9d9ae, 0xf0e6cf, 0xddb98d, 0xe4cfa0, 0xd9c7a6, 0xecd9bd];

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const T = (x: number, z: number) => ctx.terrain.heightAt(x, z), object = new THREE.Group(), basin = ring('w442856358'), c = ringCentroid(basin), rng = rngFor('palais-royal');
    object.position.set(c.x, 0, c.z); const loc = (r: number[]) => r.map((v, i) => v - (i % 2 ? c.z : c.x)), B = loc(basin); const y0 = T(c.x, c.z) + 0.1, wy = y0 + 0.24;
    const b = new Mason('granite', 0xa29a90), lamps: Parameters<LightsApi['addGroup']>[1] = [], statics: StaticShape[] = [];
    b.sweep([[0.05, -1.2], [0.05, 0.26], [0.12, 0.3], [0.12, 0.38], [0.06, 0.42], [-0.3, 0.42], [-0.34, 0.38], [-0.34, -0.2]], B, y0, { closed: true }); b.color(0x4a6f6c); b.cap([offsetRing(B, -0.3)], y0 - 0.1, 1);
    b.mat('stone', 0xc9b78f); for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2, r = 1.25 + 0.35 * rng(); b.at({ x: Math.cos(a) * r, y: y0 - 0.1, z: Math.sin(a) * r, ry: a * 2, rz: 0.2 * rng() }, () => b.block(0, 0, 0, 0.7 + rng() * 0.4, 0.35 + rng() * 0.35, 0.6 + rng() * 0.3, 0.12)); }
    // pedestal of Cupid and Psyche
    const cp = O['n3903490660'], px = cp.x! - c.x, pz = cp.z! - c.z, py = T(cp.x!, cp.z!) + 0.05; b.mat('granite', 0x8e867c); b.at({ x: px, y: py, z: pz, ry: Math.PI / 2 }, () => { b.block(0, -0.4, 0, 2.1, 0.62, 2.1, 0.04); b.mat('stone', 0xe8dec8); b.block(0, 0.22, 0, 1.5, 0.16, 1.5, 0.05); b.block(0, 0.38, 0, 1.2, 0.95, 1.2, 0.03); b.sweep(PROFILES.cornice(0.2, 0.14), [0.6, -0.6, 0.6, 0.6, -0.6, 0.6, -0.6, -0.6], 1.3, { closed: true }); b.box(-0.6, 1.3, -0.6, 0.6, 1.5, 0.6); });
    statics.push({ kind: 'poly', ring: basin, y0: y0 - 1, y1: y0 + 1.9, tag: 'fountain' }, { kind: 'circle', x: cp.x!, z: cp.z!, r: 1.1, y0: py - 1, y1: py + 3.5, tag: 'landmark' });

    // ── arcaded galleries: a stone screen of arches in front of the garden side of every house
    const pil: THREE.Matrix4[] = []; let hi = 0;
    for (const id of HOUSES) {
      await new Promise((r) => setTimeout(r));
      const r = ring(id), k = ringCentroid(r), n = r.length / 2; hi++;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1], l = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2; if (l < 5) continue;
        let nx = (bz - az) / l, nz = -(bx - ax) / l; if (nx * (mx - k.x) + nz * (mz - k.z) < 0) { nx = -nx; nz = -nz; }
        const south = mz > c.z; if (Math.abs(nz) < 0.8 || (south ? nz > 0 : nz < 0) || mx < -120 || mx > -15) continue; if (south ? mz > 319.5 : mz < 240) continue;
        const f = Frame.edge(ax, az, bx, bz, k), m = placement({ x: f.x - c.x, z: f.z - c.z, ry: Math.PI - (f.heading * Math.PI) / 180 }); const g0 = Math.min(T(ax, az), T(bx, bz), T(mx, mz)), gy = Math.max(T(ax, az), T(bx, bz)) + 0.14, cnt = Math.max(1, Math.round(l / 3.35)), w = l / cnt, H = 4.9, paint = PAINT[hi % PAINT.length], Z = 0.62;
        b.at(m, () => b.at({ y: gy }, () => {
          const ops: Opening[] = []; for (let q = 0; q < cnt; q++) ops.push({ x: -l / 2 + (q + 0.5) * w, y: 0, w: w - 0.95, h: 3.75, arch: true });
          b.mat('plaster', paint).grounded(0, 1.2, 0.7, () => b.wall(-l / 2, l / 2, -1.5, H, Z, ops, 0.42)); for (const s of [-1, 1]) b.quad([s * l / 2, -1.5, s > 0 ? Z : 0], [s * l / 2, -1.5, s > 0 ? 0 : Z], [s * l / 2, H, s > 0 ? 0 : Z], [s * l / 2, H, s > 0 ? Z : 0]);
          b.mat('stone', 0xf1e9d8); b.sweep(PROFILES.cornice(0.42, 0.34), [l / 2, Z, -l / 2, Z], H - 0.05); b.sweep(PROFILES.string(0.16, 0.08), [l / 2, Z, -l / 2, Z], H - 0.6); b.mat('tin', 0x8c9196); b.quad([-l / 2, H + 0.37, Z + 0.34], [l / 2, H + 0.37, Z + 0.34], [l / 2, H + 0.75, 0], [-l / 2, H + 0.75, 0]); b.quad([-l / 2, H + 0.33, Z + 0.3], [l / 2, H + 0.33, Z + 0.3], [l / 2, H + 0.37, Z + 0.34], [-l / 2, H + 0.37, Z + 0.34]);
          ops.forEach((o, q) => { b.at({ z: Z }, () => { b.mat('stone', 0xf1e9d8); archivolt(b, o, 0, 0.2, 0.08, 10, 0.001); b.box(o.x - 0.12, o.h - 0.02, 0, o.x + 0.12, o.h + 0.34, 0.16, ''); const shop = (q + hi) % 3; const doorway = shop === 0;
              const jo = [0x5a3a24, 0x2f4a3e, 0x6b2f2a, 0x3b4756][(q * 7 + hi) % 4]; windowFill(b, { ...o, y: doorway ? 0.05 : 0.55, h: doorway ? o.h - 0.05 : o.h - 0.55 }, 0, { depth: 0.42, surround: 0, sill: false, frame: jo, rows: doorway ? 1 : 1, cols: doorway ? 2 : 3, rng, lit: 0.8, trimMat: 'stone', trim: 0xf1e9d8 }); if (!doorway) { b.mat('wood', jo); b.box(o.x - o.w / 2, 0, -0.42, o.x + o.w / 2, 0.55, -0.3, 'bn'); }
              if (rng() < 0.42) { b.mat('cloth', [0x8d3b34, 0x2f5a48, 0xc9a25e, 0x3d5876][Math.floor(rng() * 4)]); const a = o.w / 2 + 0.1; b.quad([o.x - a, 2.55, 1.15], [o.x + a, 2.55, 1.15], [o.x + a, 3.15, 0.09], [o.x - a, 3.15, 0.09]); b.quad([o.x + a, 2.53, 1.14], [o.x - a, 2.53, 1.14], [o.x - a, 3.13, 0.08], [o.x + a, 3.13, 0.08], 0.6); b.quad([o.x - a, 2.33, 1.16], [o.x + a, 2.33, 1.16], [o.x + a, 2.55, 1.15], [o.x - a, 2.55, 1.15], 0.92); } }); });
          for (let q = 0; q <= cnt; q++) pil.push(m.clone().multiply(placement({ x: Math.max(-l / 2 + 0.2, Math.min(l / 2 - 0.2, -l / 2 + q * w)), y: gy, z: Z })));
          b.mat('granite', 0x8d857b); b.box(-l / 2, -1.5, 0, l / 2, 0.02, Z + 0.35, 'bn');
        }));
        statics.push(new Frame(f.x, gy, f.z, f.heading).rect(-l / 2, -0.2, l / 2, Z, -2, H)); if (rng() < 0.8) { const p = f.toWorld(0, 1.5); lamps.push({ x: p.x, y: gy + 3.1, z: p.z, color: 0xffc27a, range: 8, intensity: 0.45, kind: 'facade', size: 0.01 }); } void g0;
      }
    }
    // four-globe candelabra round the basin and at the path ends
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4 + 0.12, x = Math.cos(a) * 8.9, z = Math.sin(a) * 8.9, ly = T(c.x + x, c.z + z); b.at({ x, y: ly, z }, () => { for (const p of castIronLamp(b, { globes: 3, h: 3.7, arm: 0.45 })) if (Math.hypot(p[0], p[2]) < 0.1) lamps.push({ x: c.x + x, y: ly + p[1], z: c.z + z, color: 0xffcf90, range: 14, intensity: 0.75, kind: 'bulb', role: 'heritage', size: 1.1 }); }); statics.push({ kind: 'circle', x: c.x + x, z: c.z + z, r: 0.3, y0: ly - 1, y1: ly + 4, tag: 'lamp' }); }
    await new Promise((r) => setTimeout(r));
    const main = b.build(ctx, { name: 'palais-royal' }), low = new THREE.Group(); object.add(main); low.position.copy(object.position); low.add(main.clone());
    const pm = new Mason('stone', 0xf1e9d8); column(pm, 'doric', { H: 4.3, D: 0.4, pilaster: true, depth: 0.1 }); object.add(pm.buildInstanced(ctx, pil, { name: 'pilasters' }));

    // hoop fences along the lawns, benches facing the fountain
    // one mesh per lawn, gone when a bar is thinner than half a pixel
    const hoops: THREE.InstancedMesh[] = [];
    for (const id of LAWNS) { const hp = along(offsetRing(ring(id), -0.12), 0.5).map((p) => placement({ x: p.x - c.x, y: T(p.x, p.z) + 0.12, z: p.z - c.z, ry: p.ry })), hm = new Mason('iron'); hoop(hm); const q = hm.buildInstanced(ctx, hp, { name: 'hoops', shadow: false }); q.userData.moving = true; q.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) hoops.push(o as THREE.InstancedMesh); }); object.add(q); await new Promise((r) => setTimeout(r)); }
    const bn: THREE.Matrix4[] = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26, x = c.x + Math.cos(a) * 9.7, z = c.z + Math.sin(a) * 9.7; if (i % 3 === 2) continue; const h = Math.atan2(c.x - x, c.z - z); bn.push(placement({ x: x - c.x, y: T(x, z) + 0.12, z: z - c.z, ry: h })); statics.push({ kind: 'circle', x, z, r: 0.55, y0: T(x, z) - 0.5, y1: T(x, z) + 0.5, tag: 'bench', ref: { heading: (Math.atan2(c.x - x, -(c.z - z)) * 180) / Math.PI, seatY: T(x, z) + 0.57 } }); }
    for (const s of [-1, 1]) { const x = cp.x! + 3.4, z = cp.z! + s * 2.6; bn.push(placement({ x: x - c.x, y: T(x, z) + 0.1, z: z - c.z, ry: -Math.PI / 2 - s * 0.5 })); }
    const bm = new Mason('wood'); bench(bm); object.add(bm.buildInstanced(ctx, bn, { name: 'benches' }));

    // flowers: ring round the basin and a bed round Cupid and Psyche
    const annulus = (cx: number, cz: number, r0: number, r1: number) => { const o: number[][] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, d = ((i + 1) / 16) * Math.PI * 2; o.push([cx + Math.cos(a) * r0, cz + Math.sin(a) * r0, cx + Math.cos(a) * r1, cz + Math.sin(a) * r1, cx + Math.cos(d) * r1, cz + Math.sin(d) * r1, cx + Math.cos(d) * r0, cz + Math.sin(d) * r0]); } return o; };
    await new Promise((r) => setTimeout(r));
    const fl = flowers(ctx, [...annulus(c.x, c.z, 3.95, 4.75), ...annulus(cp.x!, cp.z!, 1.55, 2.5)], 26, rng, (x, z) => T(x, z) + 0.1, (x, z, k) => { const d = Math.hypot(x - c.x, z - c.z); return d < 4.25 ? 0xf6f1e6 : d < 6 ? (k % 3 ? 0xd94f8c : 0xc8203a) : k % 2 ? 0xe9a2b8 : 0xf6f1e6; }); fl.position.set(-c.x, 0, -c.z); object.add(fl);
    // sculptures
    const geos = await loadSculptures(), marble = sculptMaterial(ctx, 0xf0ebe0, 'marble', 0.55), tuff = sculptMaterial(ctx, 0xddd0b4, 'stone', 0.85); const put = (n: string, m: THREE.Material, t: THREE.Matrix4) => { const g = geos.get(n); if (!g) return; const q = new THREE.Mesh(g, m); q.applyMatrix4(t); q.castShadow = q.receiveShadow = true; q.name = n; object.add(q); };
    put('nymph', tuff, placement({ y: y0 - 0.05, ry: 0.5, s: 1.35 })); put('cupidpsyche', marble, placement({ x: px, y: py + 1.48, z: pz, ry: Math.PI / 2, s: 0.98 }));
    const jets: Jet[] = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; jets.push({ x: Math.cos(a) * 2.9, y: wy + 0.05, z: Math.sin(a) * 2.9, vx: -Math.cos(a) * 1.0, vz: -Math.sin(a) * 1.0, vy: 4.1, ch: 0, n: 44, s: 0.05, size: 0.055 }); }
    const J = new Jets(ctx, jets, 'palais-royal'), W = basinWater(ctx, offsetRing(B, -0.31), wy); object.add(J.mesh, W.mesh); W.glow.set(0x6a4d28); J.tint[0].set(0x9a7a50);
    lamps.push({ x: c.x, y: wy + 0.4, z: c.z + 2.4, color: 0xffd9a0, range: 5, intensity: 0.7, kind: 'facade', size: 0.01 }, { x: cp.x! + 2.2, y: py + 0.5, z: cp.z!, color: 0xffd9a0, range: 6, intensity: 0.8, kind: 'facade', size: 0.01 });
    console.log('[palais-royal]', JSON.stringify(stats(object))); let lit = false;
    return { object, low, collision: { statics }, update(_d, c2) { const L = c2.use<LightsApi>('lights'); if (!lit && L?.addGroup) { L.addGroup('landmark:palais-royal', lamps); lit = true; } J.sync(); fl.userData.thin(c2.camera); for (const h of hoops) h.visible = away(h, c2.camera) < 36; },
      dispose() { disposeTree(object); disposeTree(low); J.dispose(); W.dispose(); marble.dispose(); tuff.dispose(); if (lit) ctx.use<LightsApi>('lights')?.removeGroup('landmark:palais-royal'); } };
  },
};
defineMaterial('cloth', { tex: ['canvas', 'plaster'], roughness: 0.9 });
export default mod;
