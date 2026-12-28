// Street lighting along the road network, parks, promenades, yards.
import { loadOsm } from '../../lib/osm.ts';
import { lonToX, latToZ, dirToHeading, geoToWorld } from '../../../src/shared/coords.ts';
import { roads, paths, validPole, edgePole, inArch, zoneAt, inPark, wallFree, wallRay, wallSeg, roadSeg, MAJOR, polylineLen, onRoad, occupied, type Road } from './world.ts';
import { put, T, lampNear } from './out.ts';
import { buildChains } from './net.ts';
import { lampVariant } from './ohl.ts';
import { onWay, offWay, level, inView, inFront, inRing, levelOk } from './levels.ts';
import { rngFor } from '../../../src/shared/rng.ts';
import { pointAlong } from '../../../src/shared/geom.ts';

const SHOW = /^(Дерибасівська|Ланжеронівська|Гоголя)|вулиця (Дерибасівська|Ланжеронівська|Гоголя)|(Дерибасівська|Ланжеронівська|Гоголя|Приморський|Театральний|Катерининська площа|Театральна площа|Воронцовський|Думська)/;
const ORN_BOX = (() => { const a = geoToWorld(46.4905, 30.7345), b = geoToWorld(46.4815, 30.7480); return { x0: a.x, x1: b.x, z0: a.z, z1: b.z }; })();
const inOrn = (x: number, z: number) => x > ORN_BOX.x0 && x < ORN_BOX.x1 && z > ORN_BOX.z0 && z < ORN_BOX.z1;
export const lampAt = (x: number, z: number, hx: number, hz: number, type: number, v = 0) => put(type, x, z, dirToHeading(hx, hz), { v });

// mapped lamps first
let mapped = 0;
for (const n of loadOsm('nodes') as any[]) if (n.tags?.highway === 'street_lamp') {
  const x = lonToX(n.lon), z = latToZ(n.lat); if (lampNear(x, z, 7) || occupied.near(x, z, 1.05).length) continue; let hx = 0, hz = -1, bd = 1e9, qx = 0, qz = 0, ux = 1, uz = 0; roadSeg.near(x, z, 20, (_r, d, i) => { if (d < bd) { bd = d; const dx = roadSeg.bx[i] - roadSeg.ax[i], dz = roadSeg.bz[i] - roadSeg.az[i], l = Math.hypot(dx, dz) || 1; const s = (x - roadSeg.ax[i]) * -dz + (z - roadSeg.az[i]) * dx > 0 ? -1 : 1; hx = -dz / l * s; hz = dx / l * s; ux = dx / l; uz = dz / l; qx = x + hx * d; qz = z + hz * d; } });
  if (bd < 1e9) onWay(qx, qz, ux, uz); if (!levelOk(x, z) || inRing(x, z) || inArch(x, z, 0.35, 5) || (level() === null && onRoad(x, z, 0.1))) { offWay(); continue; } const pk = inPark(x, z) || bd > 14 || n.tags.lamp_mount === 'straight_mast'; lampAt(x, z, hx, hz, inOrn(x, z) ? T.ORNATE3 : pk ? T.LAMP_PARK : T.LAMP_STEEL, /led/i.test(n.tags.light_source || '') ? 1 : 0); offWay(); mapped++;
}
/** step outward from the axis to the kerb strip */
function kerb(x: number, z: number, nx: number, nz: number, hw: number, max = 5.5): { x: number; z: number } | null {
  for (let d = hw * 0.7; d < hw + max; d += 0.25) { const px = x + nx * d, pz = z + nz * d; if (validPole(px, pz, { road: 0.4, occ: 1.6 })) return { x: px, z: pz }; } return level() === null ? null : edgePole(x, z, nx, nz, hw + 8);
}
function hasDual(p: number[], name: string | undefined): boolean { const m = Math.max(2, (p.length >> 2) << 1); const tx = p[m] - p[m - 2], tz = p[m + 1] - p[m - 1]; let d2 = false; roadSeg.near(p[m], p[m + 1], 34, (r, d, i) => { if (d > 4 && r.oneway && r.name === name && ((roadSeg.bx[i] - roadSeg.ax[i]) * tx + (roadSeg.bz[i] - roadSeg.az[i]) * tz) * r.oneway < 0) d2 = true; }); return d2; }

const order = (c: string) => (/trunk|motorway|primary/.test(c) ? 0 : /secondary/.test(c) ? 1 : /tertiary/.test(c) ? 2 : 3);
const main = roads.filter((r) => r.id !== 29180030 && r.id !== 1089903311 && r.cls !== 'service' && r.cls !== 'busway' && r.tags.lit !== 'no');
for (const c of buildChains(main).sort((a, b) => order(a.cls) - order(b.cls))) {
  if (c.len < 18) continue; const rg = rngFor('lamp', c.ids[0]); const maj = MAJOR.test(c.cls), big = order(c.cls) <= 1; const dual = c.oneway && maj && hasDual(c.pts, c.name);
  const mid = pointAlong(c.pts, c.len / 2), zone = zoneAt(mid.x, mid.z); const orn = !!c.name && SHOW.test(c.name) && inOrn(mid.x, mid.z);
  if (zone === 'village' && !maj && c.lit !== 'yes' && rg() < 0.35) continue;
  if (zone === 'other' && !maj && c.lit !== 'yes' && rg() < 0.5) continue;
  if (!maj && (zone === 'private' || zone === 'village' || (zone === 'moldavanka' && c.hw < 4))) continue; // utility.ts strings lamps on the power poles there
  const sp = orn ? 20 : big ? 33 : maj ? 34 : 36; const sides: number[] = dual ? [1] : orn || c.hw > 5.2 ? [1, -1] : [rg() < 0.5 ? 1 : -1]; const stag = !orn && c.hw <= 7 && sides.length > 1;
  sides.forEach((s, k) => { for (let d = 9 + (stag && k ? sp / 2 : 0); d < c.len - 6;) { const p = pointAlong(c.pts, d), nx = -p.tz * s, nz = p.tx * s; onWay(p.x, p.z, p.tx, p.tz); const q = lampNear(p.x + nx * c.hw, p.z + nz * c.hw, sp * 0.62, -nx, -nz) ? null : kerb(p.x, p.z, nx, nz, c.hw); if (!q || inFront(q.x, q.z)) { d += 4; continue; }
    const type = orn || inView(q.x, q.z) ? (rngFor('or', q.x, q.z)() < 0.15 ? T.ORNATE5 : T.ORNATE3) : big ? T.LAMP_STEEL : zone === 'center' ? (rngFor('cs', c.ids[0])() < 0.4 ? T.LAMP_STEEL : T.LAMP_CONC) : T.LAMP_CONC; lampAt(q.x, q.z, -nx, -nz, type, lampVariant(q.x, q.z)); d += sp; } });
  offWay();
}
// pedestrian streets, promenades, parks
for (const c of buildChains(paths.filter((r) => r.id !== 29180030 && r.id !== 1089903311))) { // Траса здоров'я: lamps belong to the beach layer
  if (c.cls === 'steps' || c.len < 24) continue; const mid = pointAlong(c.pts, c.len / 2); const ped = c.cls === 'pedestrian', park = inPark(mid.x, mid.z), lit = c.lit === 'yes'; if (c.lit === 'no' || c.cls === 'path') continue; if (!ped && !park && !lit) continue; if (c.tags.footway === 'sidewalk' || c.tags.footway === 'crossing') continue;
  const orn = inOrn(mid.x, mid.z), sp = ped ? 18 : 24, rg = rngFor('plamp', c.ids[0]), w = ped ? (orn ? 4.2 : 3.2) : 1.5, sd = ped ? [1, -1] : [rg() < 0.5 ? 1 : -1];
  if (!ped && !lit && c.len < 45) continue;
  sd.forEach((s, k) => { for (let d = 6 + k * (orn ? 0 : sp / 2); d < c.len - 3; d += sp) { const p = pointAlong(c.pts, d), nx = -p.tz * s, nz = p.tx * s; onWay(p.x, p.z, p.tx, p.tz); if (lampNear(p.x + nx * w, p.z + nz * w, sp * 0.55)) continue; for (const o of [w, w + 1, w - 0.8]) { const x = p.x + nx * o, z = p.z + nz * o; if (validPole(x, z, { road: 0.3, occ: 1.6, wall: 0.7 })) { lampAt(x, z, -nx, -nz, orn ? (ped && rngFor('o5', x, z)() < 0.2 ? T.ORNATE5 : ped ? T.ORNATE3 : T.ORNATE1) : T.LAMP_PARK, orn ? 0 : rg() < 0.3 ? 1 : 0); break; } } } });
  offWay();
}
// driveways between Soviet blocks: a concrete post every ~45 m; a small lamp above every staircase door
let ent = 0;
for (const r of roads as Road[]) if (r.cls === 'service' && r.len > 40 && r.tags.service !== 'parking_aisle' && r.tags.lit !== 'no') { const m = pointAlong(r.pts, r.len / 2); const z = zoneAt(m.x, m.z); if (z !== 'blocks' && z !== 'industrial') continue; const s = rngFor('dr', r.id)() < 0.5 ? 1 : -1; for (let d = 14; d < r.len - 8;) { const p = pointAlong(r.pts, d), nx = -p.tz * s, nz = p.tx * s; onWay(p.x, p.z, p.tx, p.tz); const q = lampNear(p.x, p.z, 30) ? null : kerb(p.x, p.z, nx, nz, r.hw, 4); if (!q) { d += 6; continue; } lampAt(q.x, q.z, -nx, -nz, T.LAMP_CONC); d += 44; } offWay(); }
for (const n of loadOsm('nodes') as any[]) if (/staircase|main|yes|home/.test(n.tags?.entrance || '')) {
  const x = lonToX(n.lon), z = latToZ(n.lat); let b = 1.2, nx = 0, nz = 0; wallSeg.near(x, z, 1.2, (bl, d, i) => { if (d < b && bl.levels >= 3) { b = d; nx = -(wallSeg.bz[i] - wallSeg.az[i]); nz = wallSeg.bx[i] - wallSeg.ax[i]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const q = wallRay(x + nx * 0.4, z + nz * 0.4, nx, nz, 1); void q; } }); if (!nx && !nz) continue;
  const bl = (await import('./world.ts')).bldgAt(x + nx * 0.5, z + nz * 0.5); if (bl) { nx = -nx; nz = -nz; } if (!wallFree(x, z, 2.75)) continue; put(T.LAMP_ENTRANCE, x + nx * 0.05, z + nz * 0.05, dirToHeading(nx, nz), { y: 2.75 }); ent++;
}
void polylineLen; console.log(`[lamps] mapped ${mapped} entrances ${ent}`);
