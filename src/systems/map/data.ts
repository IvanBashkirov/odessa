// Runtime map data: decodes the baked vector files into Path2D batches, streams detail tiles, answers "which street is this".
import type { GameContext } from '@/core/api';
import { fetchBin, fetchJson } from '@/core/net';
import type { PlaceNames } from '@/systems/ui/api';
import { distToSegSq, pointInRing, ringBounds } from '@/shared/geom';
import { decode, isArea, L, TILE, type Feature } from './format';
import type { Sight } from './api';
import type { Place } from '@/systems/gazetteer/api';

export interface Batch { layer: number; path: Path2D; x0: number; z0: number; x1: number; z1: number }
export interface LabelLine { layer: number; name: number; pts: Float32Array; len: number; x0: number; z0: number; x1: number; z1: number }
export interface LabelArea { layer: number; name: number; x: number; z: number; size: number }
export interface Tile { batches: Batch[]; nums: { x: number; z: number; t: string }[] }
export interface District { id: string; kind: string; names: PlaceNames; ring: number[]; x: number; z: number; area: number; b: ReturnType<typeof ringBounds> }
const CELL = 2048, SEG = 128;
export const short = (s: string) => s.replace('вулиця', 'вул.').replace('провулок', 'пров.').replace('проспект', 'просп.').replace('бульвар', 'бульв.').replace('площа', 'пл.');

export class MapData {
  ready = false;
  names: PlaceNames[] = []; over: Batch[] = []; lines: LabelLine[] = []; areas: LabelArea[] = []; trams: LabelLine[] = [];
  sights: Sight[] = []; districts: District[] = []; tiles = new Map<string, Tile | 'loading'>(); private known = new Set<string>();
  /** bumped whenever something drawable arrives */
  version = 0;
  private seg = new Map<number, number[]>();

  async load(_ctx: GameContext) {
    const [bin, meta, dis] = await Promise.all([fetchBin('data/map/overview.bin'), fetchJson('data/map/names.json'), fetchJson('data/districts.json')]);
    if (!bin || !meta) return;
    this.names = meta.names.map((n: any[]) => ({ uk: n[0], ru: n[1] ?? undefined, en: n[2] ?? undefined, old: n[3] ?? undefined }));
    this.known = new Set(meta.tiles);
    const fs = decode(new Uint8Array(bin));
    this.over = batch(fs, CELL);
    for (const f of fs) {
      if (f.name < 0) continue;
      const p = f.parts[0] as Float32Array, b = ringBounds(p);
      if (isArea(f.layer)) { this.areas.push({ layer: f.layer, name: f.name, x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, size: Math.min(b.maxX - b.minX, (b.maxZ - b.minZ) * 2) }); continue; }
      let len = 0; for (let i = 2; i < p.length; i += 2) len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      const ln: LabelLine = { layer: f.layer, name: f.name, pts: p, len, x0: b.minX, z0: b.minZ, x1: b.maxX, z1: b.maxZ };
      if (f.layer === L.tram) { this.trams.push(ln); continue; }
      const id = this.lines.push(ln) - 1;
      for (let i = 2; i < p.length; i += 2) {
        // register the segment in every grid cell its bounds touch
        const cx0 = Math.floor(Math.min(p[i - 2], p[i]) / SEG), cx1 = Math.floor(Math.max(p[i - 2], p[i]) / SEG), cz0 = Math.floor(Math.min(p[i - 1], p[i + 1]) / SEG), cz1 = Math.floor(Math.max(p[i - 1], p[i + 1]) / SEG);
        for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) { const k = cx * 4096 + cz; let a = this.seg.get(k); if (!a) this.seg.set(k, (a = [])); a.push(id, i); }
      }
    }
    this.lines.sort(() => 0);
    this.sights = meta.sights.map((s: any[]) => ({ x: s[0], z: s[1], kind: s[2], rank: s[3], names: { uk: s[4][0], ru: s[4][1] ?? undefined, en: s[4][2] ?? undefined } }));
    this.districts = (dis?.districts ?? []).filter((d: any) => d.ring?.length > 5).map((d: any) => {
      const b = ringBounds(d.ring); return { id: d.id, kind: d.kind, names: { uk: d.name, ru: d.nameRu, en: d.nameEn }, ring: d.ring, area: d.area ?? (b.maxX - b.minX) * (b.maxZ - b.minZ), x: d.center?.x ?? d.center?.[0] ?? (b.minX + b.maxX) / 2, z: d.center?.z ?? d.center?.[1] ?? (b.minZ + b.maxZ) / 2, b };
    });
    this.ready = true; this.version++;
    void this.loadPlaces();
  }
  /** the gazetteer's landmarks replace the raw OSM ones where they exist */
  private async loadPlaces() {
    const g = await fetchJson('data/places.json').catch(() => null); const list: any[] = Array.isArray(g) ? g : g?.places ?? [];
    if (!list.length) return;
    const add: Sight[] = [];
    for (const p of list as Place[]) {
      if (typeof p.x !== 'number' || !p.uk || p.gone || /^(street|suburb|courtyard|tram_shelter|station_tram|shop)$/.test(p.type)) continue;
      const ic = /theatre|museum|gallery|church|synagogue|mosque|monastery|cinema|palace/.test(p.type) ? 'culture' : p.type === 'market' ? 'shop' : p.type === 'beach' ? 'beach' : /park|garden|nature|cemetery/.test(p.type) ? 'park' : /station|airport|port/.test(p.type) ? 'tram' : /monument|sculpture|fountain/.test(p.type) ? 'monument' : /university|school/.test(p.type) ? 'school' : 'place';
      add.push({ x: p.x, z: p.z, names: { uk: p.uk, ru: p.ru, en: p.en }, kind: ic, rank: p.auto ? Math.max(3, p.rank) : Math.min(4, p.rank) });
    }
    this.sights = [...add, ...this.sights.filter((s) => !add.some((a) => Math.hypot(a.x - s.x, a.z - s.z) < 45))];
    this.version++;
  }
  tile(cx: number, cz: number): Tile | null {
    const k = cx + '_' + cz, t = this.tiles.get(k);
    if (t) return t === 'loading' ? null : t;
    if (!this.known.has(k)) return null;
    this.tiles.set(k, 'loading');
    void Promise.all([fetchBin(`data/map/t/${k}.bin`), fetchJson<string[]>(`data/map/t/${k}.json`)]).then(([b, n]) => {
      if (!b) { this.known.delete(k); this.tiles.delete(k); return; }
      const fs = decode(new Uint8Array(b));
      this.tiles.set(k, { batches: batch(fs.filter((f) => f.layer !== L.number), 512), nums: fs.filter((f) => f.layer === L.number).map((f) => ({ x: f.parts[0][0], z: f.parts[0][1], t: n?.[f.name] ?? '' })) });
      // keep at most ~120 tiles (Map keeps insertion order)
      if (this.tiles.size > 120) this.tiles.delete(this.tiles.keys().next().value!);
      this.version++;
    }).catch(() => { this.tiles.delete(k); });
    return null;
  }
  streetAt(x: number, z: number, max = 45): PlaceNames | null {
    let bd = max * max, b = -1; const r = Math.ceil(max / SEG), cx = Math.floor(x / SEG), cz = Math.floor(z / SEG);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const a = this.seg.get((cx + i) * 4096 + cz + j); if (!a) continue;
      for (let k = 0; k < a.length; k += 2) { const p = this.lines[a[k]].pts, q = a[k + 1], d = distToSegSq(x, z, p[q - 2], p[q - 1], p[q], p[q + 1]).d2; if (d < bd) { bd = d; b = a[k]; } }
    }
    return b < 0 ? null : this.names[this.lines[b].name];
  }
  hoodAt(x: number, z: number): District | null {
    let b: District | null = null;
    for (const d of this.districts) if ((!b || d.area < b.area) && d.kind !== 'water' && x >= d.b.minX && x <= d.b.maxX && z >= d.b.minZ && z <= d.b.maxZ && pointInRing(x, z, d.ring)) b = d;
    return b;
  }
}
function batch(fs: Feature[], cell: number): Batch[] {
  const m = new Map<string, Batch>();
  for (const f of fs) {
    const p = f.parts[0]; if (p.length < 4) continue;
    const b = ringBounds(p), k = f.layer === L.land ? 'land' : `${f.layer}|${Math.floor((b.minX + b.maxX) / 2 / cell)}|${Math.floor((b.minZ + b.maxZ) / 2 / cell)}`;
    let q = m.get(k); if (!q) m.set(k, (q = { layer: f.layer, path: new Path2D(), x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }));
    for (const r of f.parts) { q.path.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) q.path.lineTo(r[i], r[i + 1]); if (isArea(f.layer)) q.path.closePath(); }
    q.x0 = Math.min(q.x0, b.minX); q.z0 = Math.min(q.z0, b.minZ); q.x1 = Math.max(q.x1, b.maxX); q.z1 = Math.max(q.z1, b.maxZ);
  }
  return [...m.values()].sort((a, b) => a.layer - b.layer);
}
