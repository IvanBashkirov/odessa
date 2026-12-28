// Solar / lunar / sidereal geometry for Odessa, fixed on 25 August. World axes: +X east, +Y up, +Z south.
import * as THREE from 'three';

const D = Math.PI / 180;
export const LAT = 46.48 * D;
const LON = 30.74;
const TZ = 3; // EEST
const DECL = 10.75 * D;           // sun declination, 25 Aug
const EOT = -2.0 / 60;            // equation of time, hours
const SUN_RA = 154.0 * D;         // right ascension of the sun, 25 Aug
/** local solar time offset: clock hours at which the sun is due south */
export const SOLAR_NOON = 12 + (TZ * 15 - LON) / 15 - EOT;

/** hour angle + declination → unit vector toward the body */
export function horizontal(ha: number, dec: number, out: THREE.Vector3): THREE.Vector3 {
  const sinAlt = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(ha);
  const east = -Math.cos(dec) * Math.sin(ha);
  const north = Math.cos(LAT) * Math.sin(dec) - Math.sin(LAT) * Math.cos(dec) * Math.cos(ha);
  return out.set(east, sinAlt, -north).normalize();
}
export function sunHourAngle(h: number) { return ((h - SOLAR_NOON) * 15) * D; }
export function sunDirection(h: number, out: THREE.Vector3) {
  // refraction + the disc's upper limb put visible sunrise/sunset ~0.83° early/late; lift the last degrees accordingly
  horizontal(sunHourAngle(h), DECL, out);
  const el = Math.asin(out.y) / D;
  const lift = 0.55 * Math.exp(-Math.abs(el) * 0.25) * D;
  const az = Math.atan2(out.x, out.z);
  const e = el * D + lift;
  return out.set(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e));
}
/** A moon two days past full would rise late; we use one a day BEFORE full so it stands over the sea at dusk. */
export function moonDirection(h: number, out: THREE.Vector3) {
  const lag = -168 * D; // hour angle behind the sun
  return horizontal(sunHourAngle(h) + lag, -8 * D, out);
}
/** Local apparent sidereal time (radians): hour angle of the vernal equinox. */
export function siderealTime(h: number) { return sunHourAngle(h) + SUN_RA; }

/** Rotation taking equatorial unit vectors (x→RA 0, y→RA 90°, z→north pole) to world space. */
export function equatorialToWorld(h: number, out: THREE.Matrix3): THREE.Matrix3 {
  const lst = siderealTime(h);
  const v = new THREE.Vector3();
  const col = (ra: number, dec: number) => { horizontal(lst - ra, dec, v); return [v.x, v.y, v.z]; };
  const a = col(0, 0), b = col(Math.PI / 2, 0), c = col(0, Math.PI / 2);
  return out.set(a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]);
}
export function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
