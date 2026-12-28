// Yacht club basin, the white liner at berth 15, harbour passenger boats, and the boardable катер «Морвокзал – Ланжерон – Аркадія».
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { LandmarkModule } from '@/systems/landmarks/api';
import type { InteractApi, Mountable, PlayerApi } from '@/systems/player/api';
import type { SeaApi } from '@/systems/sea/api';
import { rngFor } from '@/shared/rng';
import { MB } from '../port_lib/mesh';
import { bake, disposeGroup, instanced, registerLamps, setInst, type Inst } from '../port_lib/mats';
import { append } from '../port_lib/area';
import { cruiseFerry, kater, motorboat, yacht } from '../port_lib/ships';
import { letters, MoleKit, MRY, QUAY, w } from '../port_lib/mole';

const FERRY = { x: 2, z: 57 + 12.6 };
const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const kit = new MoleKit(), rng = rngFor('marina'), hi = kit.group(), lo = kit.group(), yachts: Inst[] = [], boats: Inst[] = [], COVER = [0x2a4d74, 0x2a4d74, 0xf0ece0, 0x8a2f2c, 0x3f6a4f, 0x2f7f8f, 0xc9a25a];
    for (const [pz, dir, x0, x1] of [[-40.6, 1, 216, 372], [43.4, -1, 218, 384]]) for (let x = x0; x < x1; ) {
      const big = rng(), s = 0.82 + rng() * 0.62, mb = big < 0.22; if (rng() < 0.16) { x += 4.5; continue; } const len = (mb ? 10 : 11) * s, i: Inst = { x: x + 2.2 * s, y: 0, z: pz + dir * (len / 2 + 1.1), ry: dir > 0 ? -Math.PI / 2 : Math.PI / 2, sx: s, sy: s, sz: s, color: COVER[Math.floor(rng() * COVER.length)] }; (mb ? boats : yachts).push(i); x += 3.6 * s + 1.1; }
    const yi = instanced(ctx, yacht(), yachts, { name: 'yacht', tint: 'matte' }), bi = instanced(ctx, motorboat(), boats, { name: 'motorboat', tint: 'matte' }); for (const im of [...yi, ...bi]) { im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.userData.moving = true; } hi.add(...yi, ...bi); lo.add(...instanced(ctx, yacht(), yachts, { name: 'yacht-low', cast: false, tint: 'matte' }));
    // liner
    const F = cruiseFerry(false), Fl = cruiseFerry(true), ship = new THREE.Group(), shipL = new THREE.Group(); for (const [g, f] of [[ship, F], [shipL, Fl]] as const) { const nm = f.mb; for (const s of [-1, 1]) { nm.push(59, 6.2, s * 7.2, s > 0 ? 0.32 : Math.PI - 0.32); letters(nm, 'ОДЕСА', 1.15, 0.2, 0.08, 'paint', 0x24487c); nm.pop(); } g.add(...bake(ctx, nm, { name: 'liner', cast: g === ship }).children); g.position.set(FERRY.x, 0, FERRY.z); } ship.userData.moving = true; /* rocks at her berth */ hi.add(ship); lo.add(shipL);
    for (const l of F.lamps) kit.lamp(FERRY.x + l.x, l.y, FERRY.z + l.z, l);
    // static moored katers + quay fittings
    const m = new MB(), ml = new MB(); for (const [x, z, ry, a, b] of [[60, -57.6, 0, 0xf2f0e8, 0xb8452f], [94, -57.6, Math.PI, 0xf4f1e6, 0x2f7f6a]] as number[][]) { append(m, kater(a, b), x, 0, z, ry); append(ml, kater(a, b, true), x, 0, z, ry); kit.lamp(x, 5, z, { color: 0xffd8a0, range: 9, intensity: 0.5, size: 0.6 }); }
    // gangways, ticket booths, fenders
    m.mat('metal', 0xccd2d5).beam([-10, QUAY + 0.2, 55], [-10, 8.2, 59], 1.2, 0.15); m.railing([-10.6, 55, -10.6, 59], (_x, z) => QUAY + 0.2 + (z - 55) / 4 * 6, 1, 1, 2, 0.05); m.railing([-9.4, 55, -9.4, 59], (_x, z) => QUAY + 0.2 + (z - 55) / 4 * 6, 1, 1, 2, 0.05);
    for (const [x, z] of [[71, -50.3], [104, -50.3]]) { m.mat('paint', 0xf0eee6).box(x, QUAY, z, 3, 2.7, 2.2); m.color(0x2d5f86).box(x, QUAY + 2.7, z, 3.8, 0.3, 3, { bottom: true }); m.mat('win', 0xffd9a8, 0.8).box(x, QUAY + 1.1, z - 1.1, 1.6, 1, 0.08); m.mat('paint', 0x2d5f86).box(x + 3.2, QUAY + 0.5, z, 0.1, 1.8, 1.4, { bottom: true }); for (const q of [-0.6, 0.6]) m.box(x + 3.2, QUAY, z + q, 0.09, 0.5, 0.07); m.color(0xf2ead6); for (const q of [-0.07, 0.07]) for (let k = 0; k < 6; k++) m.box(x + 3.2 + q, QUAY + 0.72 + k * 0.23, z + (k === 5 ? 0 : -0.12), 0.02, k === 5 ? 0.16 : 0.07, k === 5 ? 1.1 : 0.85, { bottom: true }); m.color(0xc8322c).box(x, QUAY + 0.35, z, 3.04, 0.12, 2.24); kit.rect(x - 1.5, z - 1.1, x + 1.5, z + 1.1, QUAY, QUAY + 3); for (const s of [-1, 1]) { m.push(x, QUAY + 3.02, z + s * 1.2, s < 0 ? Math.PI : 0); m.mat('paint', 0x2d5f86).box(0, 0, -0.06, 4.6, 0.92, 0.1); m.push(0, 0.5, 0); letters(m, 'МОРСЬКІ', 0.32, 0.06, 0.05, 'paint', 0xf6f1e2); m.pop(); m.push(0, 0.08, 0); letters(m, 'ПРОГУЛЯНКИ', 0.32, 0.06, 0.05, 'paint', 0xf6f1e2); m.pop(); m.pop(); } }
    m.mat('matte', 0xa98a62).beam([60, QUAY + 0.1, -52.8], [60, 2.35, -55.2], 1.1, 0.08); m.mat('metal', 0xccd2d5); for (const s of [-0.5, 0.5]) m.railing([60 + s, -52.9, 60 + s, -55.1], (_x, z) => QUAY + 0.15 + (-52.8 - z) / 2.4 * 0.15, 0.95, 1.1, 2, 0.04);
    // bollards, tyres and ladders on the quay edge are drawn by the coast system
    hi.add(...bake(ctx, m, { name: 'quayside' }).children); lo.add(...bake(ctx, ml, { name: 'katers', cast: false }).children);
    // mooring lines
    // boardable kater (berth 19): takes the player for a ride
    const boat = new THREE.Group(), [bx, bz] = w(130, -57.8); boat.add(...bake(ctx, kater(0xf4f2ea, 0x2a5f8f), { name: 'kater' }).children); boat.position.set(bx, 0, bz);
    // the player's convention is front = local −Z; the hull is modelled along +X
    const hull = new THREE.Group(); hull.add(...boat.children.slice()); hull.rotation.y = Math.PI / 2; const root = new THREE.Group(); root.add(hull); root.position.copy(boat.position); const homeRy = MRY - Math.PI / 2; root.rotation.y = homeRy; root.name = 'kater-morvokzal'; root.userData.moving = true;
    const holder = new THREE.Group(); holder.add(hi, root); const lowG = lo;
    let speed = 0, mounted = false, removeIt: (() => void) | null = null, body: any = null; const seat = new THREE.Object3D(); seat.position.set(0, 4.05, -3.2); root.add(seat);
    const sea = () => ctx.use<SeaApi>('sea'), fwd = () => ({ x: -Math.sin(root.rotation.y), z: -Math.cos(root.rotation.y) }), afloat = (x: number, z: number) => { const s = sea(); return s ? s.depthAt(x, z) > 0.8 : ctx.terrain.waterAt(x, z) === 1; };
    const mount: Mountable = { kind: 'boat', label: 'Катер «Одеса – Ланжерон»', pose: 'stand', cannotExitText: 'Сначала подойди к причалу', object: root, seat, camera: { distance: 26, height: 9, firstPerson: new THREE.Vector3(0, 5.2, -4) }, get speed() { return speed; },
      drive(dt, input) { const t = input.moveY; speed += (t * (t > 0 ? 9 : 4) - speed) * Math.min(1, dt * 0.35); if (input.down('brake')) speed *= 1 - Math.min(1, dt * 1.2); root.rotation.y -= input.moveX * dt * 0.32 * Math.min(1, Math.abs(speed) / 3) * Math.sign(speed || 1); const f = fwd(), nx = root.position.x + f.x * speed * dt, nz = root.position.z + f.z * speed * dt, s = Math.sign(speed || 1), hx = nx + f.x * 13 * s, hz = nz + f.z * 13 * s; if (afloat(hx, hz) && afloat(hx + f.z * 3, hz - f.x * 3) && afloat(hx - f.z * 3, hz + f.x * 3)) { root.position.x = nx; root.position.z = nz; } else speed *= -0.15; },
      exitPoint() { if (Math.abs(speed) > 1.2) return null; const f = fwd(); for (let d = 4; d < 12; d += 1) for (const s of [1, -1]) for (const a of [0, 5, -5, 10]) { const x = root.position.x + f.z * d * s + f.x * a, z = root.position.z - f.x * d * s + f.z * a; const y = ctx.collision.groundAt(x, z, 6, 0.5); if (y > 0.5) return new THREE.Vector3(x, y, z); } return null; },
      onEnter() { mounted = true; }, onExit() { mounted = false; } } as Mountable;
    void ctx.when<InteractApi>('interact').then((it) => { if (gone) return; removeIt = it.add({ id: 'port:kater', position: () => BOARD.set(root.position.x, 1.6, root.position.z), radius: 9, action: 'enterExit', label: 'Сесть на катер', onUse: () => { (ctx.player as PlayerApi).mount(mount); } } as any) as any; });
    let gone = false, acc = 0; const [fx, fz] = w(FERRY.x, FERRY.z); kit.statics.push({ kind: 'poly', ring: box(FERRY.x, FERRY.z, 146, 21), y0: -3, y1: 24, tag: 'ship' }); for (const x of [60, 94]) kit.statics.push({ kind: 'poly', ring: box(x, -57.6, 26, 5.6), y0: -2, y1: 5, tag: 'ship' }); void fx; void fz;
    kit.floor([-10.6, 55, -9.4, 55, -9.4, 59.1, -10.6, 59.1], (_x, z) => QUAY + 0.35 + Math.max(0, Math.min(1, (z - 55) / 4)) * (8.35 - QUAY - 0.35), 'granite', 0.4); kit.wall([-10.65, 55, -10.65, 59.1], QUAY, 9.4, 'fence', 0.08); kit.wall([-9.35, 55, -9.35, 59.1], QUAY, 9.4, 'fence', 0.08); // the ship's rail itself is the ship's poly
    kit.floor([59.45, -52.7, 60.55, -52.7, 60.55, -55.2, 59.45, -55.2], 2.33, 'granite', 0.2); for (const s of [-0.55, 0.55]) kit.wall([60 + s, -52.8, 60 + s, -55.2], QUAY, 3.4, 'fence', 0.08);
    const off = registerLamps(ctx, 'lm:port_marina', kit.lamps);
    return {
      object: holder, low: lowG, collision: { statics: kit.statics, surfaces: kit.surfaces },
      update(dt, c) {
        const t = c.elapsed; if (!mounted) speed *= 1 - Math.min(1, dt * 0.6); const h = sea()?.levelAt(root.position.x, root.position.z); root.position.y += ((h ?? 0) - root.position.y) * Math.min(1, dt * 1.5); hull.rotation.x = Math.sin(t * 0.9) * 0.012; hull.rotation.z = Math.sin(t * 0.7 + 1) * 0.008;
        if (!holder.visible) return; ship.rotation.x = Math.sin(t * 0.35) * 0.0022; ship.position.y = Math.sin(t * 0.42) * 0.05; acc += dt; if (acc < 0.033 || Math.hypot(c.focus.x - root.position.x, c.focus.z - root.position.z) > 700) return; acc = 0; // masts sway
        const sway = (list: Inst[], ims: THREE.InstancedMesh[], k: number) => { list.forEach((a, i) => { M4.makeRotationX(Math.sin(t * 0.9 + a.x * 0.7) * k).setPosition(0, Math.sin(t * 0.8 + a.x * 0.31) * 0.045, 0); for (const im of ims) { setInst(im, i, a); im.getMatrixAt(i, M5); im.setMatrixAt(i, M5.multiply(M4)); } }); for (const im of ims) im.instanceMatrix.needsUpdate = true; };
        sway(yachts, yi, 0.028); sway(boats, bi, 0.035); void body;
      },
      dispose() { gone = true; off(); removeIt?.(); disposeGroup(holder); disposeGroup(lowG); },
    };
  },
};
const BOARD = new THREE.Vector3(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4();
const box = (x: number, z: number, L: number, B: number) => { const o: number[] = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) o.push(...w(x + a * L / 2, z + b * B / 2)); return o; };
export default mod;
