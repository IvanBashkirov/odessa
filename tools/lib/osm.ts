// Pipeline helpers for the raw Overpass dumps in data/raw/osm/*.json (run with tsx).
//   buildings.json  ways+relations with building / building:part           (out geom)
//   highways.json   ways with highway / area:highway                        (out geom; ways carry `nodes` ids -> connectivity)
//   rail.json       ways with railway / aerialway                           (out geom)
//   areas.json      landuse, natural, leisure, water, man_made, barrier, amenity, tourism, historic, place, power ... ways+relations
//   nodes.json      EVERY tagged node in the bbox (trees, shops, stops, lamps, crossings, entrances, addresses ...)
//   routes.json     route + route_master relations (members reference way/node ids; no geometry)
//   boundaries.json admin boundaries level 6–10 + place relations           (out geom)
//   coastline.json  natural=coastline ways for a wider bbox                 (out geom)
import fs from 'node:fs';
import path from 'node:path';
import { lonToX, latToZ } from '../../src/shared/coords.ts';

export type Tags = Record<string, string>;
export interface LatLon { lat: number; lon: number }
export interface OsmNode { type: 'node'; id: number; lat: number; lon: number; tags?: Tags }
export interface OsmWay { type: 'way'; id: number; nodes: number[]; geometry: LatLon[]; tags?: Tags; bounds?: any }
export interface OsmMember { type: 'node' | 'way' | 'relation'; ref: number; role: string; geometry?: LatLon[]; lat?: number; lon?: number }
export interface OsmRelation { type: 'relation'; id: number; members: OsmMember[]; tags?: Tags; bounds?: any }
export type OsmElement = OsmNode | OsmWay | OsmRelation;

export const RAW_DIR = path.resolve('data/raw/osm');
export type RawName = 'buildings' | 'highways' | 'rail' | 'areas' | 'nodes' | 'routes' | 'boundaries' | 'coastline';

const cache = new Map<string, OsmElement[]>();
export function loadOsm(name: RawName): OsmElement[] {
  let c = cache.get(name);
  if (!c) {
    c = JSON.parse(fs.readFileSync(path.join(RAW_DIR, `${name}.json`), 'utf8')).elements as OsmElement[];
    cache.set(name, c);
  }
  return c;
}

/** lat/lon list -> flat world ring/polyline [x,z,...]. Drops a duplicated closing point when `close` is true. */
export function project(geom: LatLon[], close = false): number[] {
  const out: number[] = [];
  let n = geom.length;
  if (close && n > 1 && geom[0].lat === geom[n - 1].lat && geom[0].lon === geom[n - 1].lon) n--;
  for (let i = 0; i < n; i++) out.push(lonToX(geom[i].lon), latToZ(geom[i].lat));
  return out;
}

export function isClosedWay(w: OsmWay): boolean {
  const g = w.geometry;
  return !!g && g.length > 3 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
}

export interface Polygon { outer: number[]; holes: number[][] }

function signedArea(r: number[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
  return a / 2;
}
function pointInRing(x: number, z: number, r: number[]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
  }
  return inside;
}

/** Stitch member ways (which may be split into several pieces) into closed rings. */
function assembleRings(pieces: LatLon[][]): number[][] {
  const rings: number[][] = [];
  const open = pieces.filter((p) => p && p.length > 1).map((p) => p.slice());
  const key = (p: LatLon) => p.lat.toFixed(7) + ',' + p.lon.toFixed(7);
  while (open.length) {
    let cur = open.pop()!;
    let guard = 0;
    while (key(cur[0]) !== key(cur[cur.length - 1]) && guard++ < 10000) {
      const tail = key(cur[cur.length - 1]);
      const i = open.findIndex((p) => key(p[0]) === tail || key(p[p.length - 1]) === tail);
      if (i < 0) break;
      let nxt = open.splice(i, 1)[0];
      if (key(nxt[0]) !== tail) nxt = nxt.slice().reverse();
      cur = cur.concat(nxt.slice(1));
    }
    if (cur.length >= 4 && key(cur[0]) === key(cur[cur.length - 1])) rings.push(project(cur, true));
  }
  return rings;
}

/**
 * Area geometry of a closed way or multipolygon relation as world-space polygons.
 * Outer rings are returned counter-clockwise in (x,z) math orientation (signed area > 0), holes clockwise.
 */
export function toPolygons(el: OsmElement): Polygon[] {
  if (el.type === 'way') {
    if (!isClosedWay(el)) return [];
    const r = project(el.geometry, true);
    if (r.length < 6) return [];
    if (signedArea(r) < 0) reverseRing(r);
    return [{ outer: r, holes: [] }];
  }
  if (el.type === 'relation') {
    const outers = assembleRings(el.members.filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry).map((m) => m.geometry!));
    const inners = assembleRings(el.members.filter((m) => m.type === 'way' && m.role === 'inner' && m.geometry).map((m) => m.geometry!));
    const polys: Polygon[] = outers.filter((r) => r.length >= 6).map((r) => { if (signedArea(r) < 0) reverseRing(r); return { outer: r, holes: [] }; });
    for (const h of inners) {
      if (h.length < 6) continue;
      if (signedArea(h) > 0) reverseRing(h);
      const host = polys.find((p) => pointInRing(h[0], h[1], p.outer));
      if (host) host.holes.push(h);
    }
    return polys;
  }
  return [];
}

export function reverseRing(r: number[]): number[] {
  for (let i = 0, j = r.length - 2; i < j; i += 2, j -= 2) {
    const x = r[i], z = r[i + 1];
    r[i] = r[j]; r[i + 1] = r[j + 1];
    r[j] = x; r[j + 1] = z;
  }
  return r;
}

/** "12", "12.5 m", "40'" -> metres, or undefined. */
export function parseLength(v: string | undefined): number | undefined {
  if (!v) return undefined;
  const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*(m|ft|')?/.exec(v);
  if (!m) return undefined;
  const n = parseFloat(m[1].replace(',', '.'));
  return m[2] === 'ft' || m[2] === "'" ? n * 0.3048 : n;
}

/** Best display names. OSM `name` in Odesa is Ukrainian; name:ru / name:en / old_name are often present. */
export function names(t: Tags | undefined) {
  return {
    uk: t?.['name:uk'] || t?.name,
    ru: t?.['name:ru'],
    en: t?.['name:en'] || t?.['int_name'],
    old: t?.['old_name'] || t?.['old_name:ru'] || t?.['old_name:uk'],
  };
}

export function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}
export function round(v: number, digits = 2): number { const k = 10 ** digits; return Math.round(v * k) / k; }
