// Pure helpers shared by the runtime system and write-zones.ts (node). No three.js here.
import { geoToWorld } from '../../shared/coords.ts';
import { pointInRing, ringBounds } from '../../shared/geom.ts';
import type { LandmarkManifest } from './api.ts';

export interface ZoneRing { landmark: string; ring: number[]; minX: number; minZ: number; maxX: number; maxZ: number }

export const osmKey = (type: string, id: number) => (type === 'relation' ? 'r' : type === 'node' ? 'n' : 'w') + id;

export function collectSuppressed(ms: LandmarkManifest[]): Set<string> {
  const s = new Set<string>();
  for (const m of ms) for (const o of m.suppressOsm ?? []) s.add(osmKey(o.type, o.id));
  return s;
}

export function collectZones(ms: LandmarkManifest[]): Record<string, ZoneRing[]> {
  const out: Record<string, ZoneRing[]> = {};
  for (const m of ms) for (const [layer, rings] of Object.entries(m.clear ?? {})) for (const r of rings) {
    const ring: number[] = [];
    for (const [lat, lon] of r) { const p = geoToWorld(lat, lon); ring.push(p.x, p.z); }
    if (ring.length < 6) continue;
    (out[layer] ??= []).push({ landmark: m.id, ring, ...ringBounds(ring) });
  }
  return out;
}

export function inZones(zones: ZoneRing[] | undefined, x: number, z: number): boolean {
  if (!zones) return false;
  for (const q of zones) if (x >= q.minX && x <= q.maxX && z >= q.minZ && z <= q.maxZ && pointInRing(x, z, q.ring)) return true;
  return false;
}
