// ?vehtest=1 — drives every kind of vehicle through a scripted course on the current ground and logs the numbers (window.__vehtest).
import type { GameContext } from '@/core/api';
import type { VehicleService } from './service';
import type { LiveVehicle } from './vehicle';
export async function runTest(ctx: GameContext, S: VehicleService) {
  const X = 60000, Z = 60000; // beyond the map: flat, empty, asphalt-free ground decided by the stubs below
  const C = ctx.collision as any, g0 = C.groundAt; C.groundAt = (x: number, z: number, y?: number, u?: number) => (x > 50000 ? (z < Z - 400 && z > Z - 404 ? 0.15 : 0) : g0.call(C, x, z, y, u));
  const w0 = ctx.terrain.waterAt; (ctx.terrain as any).waterAt = (x: number, z: number) => (x > 50000 ? 0 : w0.call(ctx.terrain, x, z));
  const R = ctx.use<any>('roads'); if (R) { const s0 = R.surfaceAt.bind(R); R.surfaceAt = (x: number, z: number) => (x > 50000 ? { kind: 'asphalt', zone: 'carriageway', lift: 0 } : s0(x, z)); }
  const out: Record<string, any> = {}; const dt = 1 / 60;
  for (const type of ['zhiguli', 'volga', 'lanos', 'saloon', 'suv', 'van', 'citybus', 'scooter']) {
    const mk = (): LiveVehicle => S.spawn(type, { x: X, z: Z, heading: 0, seed: 3, mode: 'physics' }); const r: any = {}; let maxTilt = 0, bad = 0; const run = (v: LiveVehicle, secs: number, c: any, each?: (t: number) => any) => { for (let t = 0; t < secs; t += dt) { v.setControls(typeof c === 'function' ? c(t) : c); v.update(dt, true); const o = v.object; o.updateMatrix(); maxTilt = Math.max(maxTilt, Math.acos(Math.min(1, o.matrix.elements[5]))); if (!Number.isFinite(v.x + v.z + v.y + v.speed)) bad++; if (each?.(t)) return t; } return secs; };
    let v = mk(); r.t60 = +run(v, 60, { throttle: 1, steer: 0, brake: 0, handbrake: false }, () => v.speed * 3.6 >= 60).toFixed(1); run(v, 40, { throttle: 1 }); r.vmax = Math.round(v.speed * 3.6); const z1 = v.z, s1 = v.speed; run(v, 20, { throttle: 0, brake: 1 }, () => v.speed < 0.1); r.brakeFrom = Math.round(s1 * 3.6); r.brakeDist = +(z1 - v.z).toFixed(1); r.drift = +(v.x - X).toFixed(2); run(v, 4, { throttle: -1, brake: 0 }); r.reverse = +(v.speed * 3.6).toFixed(1); v.dispose();
    v = mk(); run(v, 30, { throttle: 1 }, () => v.speed > 15); let lat = 0; run(v, 8, (t: number) => ({ throttle: 0.5, steer: Math.sin(t * 2.4) }), () => { lat = Math.max(lat, Math.abs(v.latAcc)); }); r.slalomLatG = +(lat / 9.81).toFixed(2); run(v, 5, { throttle: 0.4, steer: 1 }); r.circleKmh = Math.round(v.speed * 3.6); v.dispose();
    v = mk(); run(v, 60, { throttle: 0.45 }, () => v.z < Z - 415); r.afterKerb = { y: +v.object.position.y.toFixed(2), kmh: Math.round(v.speed * 3.6) }; v.dispose();
    C.addStatic('vehtest', [{ kind: 'segment', ax: X - 40, az: Z - 130, bx: X + 40, bz: Z - 130, thickness: 0.6, y0: -2, y1: 5, tag: 'wall' }]); v = mk(); let top = 0; run(v, 25, { throttle: 1 }, () => { top = Math.max(top, v.speed); return v.speed < top * 0.5; }); r.wall = { at: Math.round(top * 3.6), stopped: +(Z - 130 - (v.z - v.info.length / 2)).toFixed(2), through: v.z < Z - 130 }; run(v, 2, { throttle: 1 }); r.wall.through ||= v.z < Z - 130; v.dispose(); C.removeGroup('vehtest');
    r.maxTiltDeg = +((maxTilt * 180) / Math.PI).toFixed(1); r.nan = bad; out[type] = r;
  }
  (window as any).__vehtest = out; console.log('[vehtest]', JSON.stringify(out));
}
