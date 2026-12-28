// Shared by the browser runtime AND the node pipeline (run with tsx). Keep dependency-free.
//
// WORLD SPACE: metres, right-handed, Y up.
//   +X = east, +Z = south  (so north is -Z),  Y = height above mean sea level (Black Sea = 0).
// The origin is the top of the Potemkin Stairs (Duke de Richelieu monument).
// Heading (compass): degrees clockwise from north. 0 = north (-Z), 90 = east (+X).

export const ORIGIN = { lat: 46.488, lon: 30.741 } as const;

/** Geographic extent of the whole game world (matches tools/fetch/osm.mjs BBOX). */
export const WORLD_BBOX = { south: 46.32, west: 30.6, north: 46.62, east: 30.84 } as const;

const D2R = Math.PI / 180;
const phi = ORIGIN.lat * D2R;
/** metres per degree of latitude / longitude at the origin (WGS84 series expansion). */
export const M_PER_DEG_LAT = 111132.954 - 559.822 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi);
export const M_PER_DEG_LON = 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi) + 0.118 * Math.cos(5 * phi);

export function geoToWorld(lat: number, lon: number): { x: number; z: number } {
  return { x: (lon - ORIGIN.lon) * M_PER_DEG_LON, z: -(lat - ORIGIN.lat) * M_PER_DEG_LAT };
}
export function lonToX(lon: number): number { return (lon - ORIGIN.lon) * M_PER_DEG_LON; }
export function latToZ(lat: number): number { return -(lat - ORIGIN.lat) * M_PER_DEG_LAT; }

export function worldToGeo(x: number, z: number): { lat: number; lon: number } {
  return { lat: ORIGIN.lat - z / M_PER_DEG_LAT, lon: ORIGIN.lon + x / M_PER_DEG_LON };
}

/** World-space rectangle of the playable world (metres). */
export const WORLD_BOUNDS = {
  minX: lonToX(WORLD_BBOX.west),
  maxX: lonToX(WORLD_BBOX.east),
  minZ: latToZ(WORLD_BBOX.north),
  maxZ: latToZ(WORLD_BBOX.south),
} as const;

/** Base streaming chunk edge in metres. Layers may use multiples (512, 1024, 2048). */
export const CHUNK = 256;

export function chunkOf(v: number, size: number = CHUNK): number { return Math.floor(v / size); }
export function chunkKey(cx: number, cz: number): string { return cx + '_' + cz; }
/** Chunk index range covering the world for a given chunk size. */
export function worldChunkRange(size: number = CHUNK) {
  return {
    minCx: chunkOf(WORLD_BOUNDS.minX, size), maxCx: chunkOf(WORLD_BOUNDS.maxX, size),
    minCz: chunkOf(WORLD_BOUNDS.minZ, size), maxCz: chunkOf(WORLD_BOUNDS.maxZ, size),
  };
}

/** Compass heading (deg, clockwise from north) -> unit direction in XZ. */
export function headingToDir(deg: number): { x: number; z: number } {
  const r = deg * D2R;
  return { x: Math.sin(r), z: -Math.cos(r) };
}
export function dirToHeading(x: number, z: number): number {
  return ((Math.atan2(x, -z) / D2R) + 360) % 360;
}

/** A few anchor places for quick teleports/screenshots. The full gazetteer lives in public/data/places.json. */
export const ANCHORS: Record<string, { lat: number; lon: number; note: string }> = {
  duke: { lat: 46.48838, lon: 30.74125, note: 'Duke de Richelieu monument, top of the Potemkin Stairs' },
  opera: { lat: 46.48545, lon: 30.74125, note: 'Opera and Ballet Theatre' },
  deribasivska: { lat: 46.48432, lon: 30.7356, note: 'Deribasivska St at the City Garden (on the pedestrian way centreline, OSM way 103145385)' },
  sobor: { lat: 46.4831, lon: 30.7311, note: 'Soborna Square / Transfiguration Cathedral' },
  privoz: { lat: 46.4690, lon: 30.7335, note: 'Privoz market' },
  vokzal: { lat: 46.4664, lon: 30.7405, note: 'Odesa-Holovna railway station' },
  morvokzal: { lat: 46.4925, lon: 30.7465, note: 'Sea terminal (Morvokzal) at the port' },
  lanzheron: { lat: 46.4760, lon: 30.7640, note: 'Lanzheron beach' },
  arcadia: { lat: 46.4305, lon: 30.7625, note: 'Arcadia beach and promenade' },
  moldavanka: { lat: 46.4760, lon: 30.7170, note: 'Moldavanka courtyards' },
  cheremushki: { lat: 46.4370, lon: 30.7170, note: 'Cheryomushki khrushchyovka district' },
  tairova: { lat: 46.3990, lon: 30.7180, note: 'Tairova panel-block district' },
  kotovsky: { lat: 46.5800, lon: 30.7900, note: 'Poselok Kotovskogo (Suvorovsky) panel-block district' },
};
