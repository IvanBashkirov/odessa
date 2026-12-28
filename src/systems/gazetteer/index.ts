// Gazetteer: district lookup, named places, enter/near events. Data: public/data/districts.json, public/data/places.json
import type { GameContext, System } from '@/core/api';
import { fetchJson } from '@/core/net';
import { DistrictIndex, type District, type DistrictFile, type StyleHints } from './index-lib';
import type { GazetteerApi, Place, PlacesFile, PlaceType } from './api';

const CELL = 400;
const norm = (s: string) => s.toLowerCase().replace(/[’'ʼ`"«»]/g, '').replace(/ё/g, 'е');
const NO_HINTS: StyleHints = { buildings: [['courtyard_low', 1]], storeys: [1, 3], facades: [['#E6CF8E', 1]], roofs: [['#9A9A92', 1]], trees: [['robinia', 1]], pavement: [['asphalt', 1]], cars: [['old_foreign', 1]], lamps: [['sodium_mast', 1]], people: [4, 4, 5, 1], sound: ['street_quiet'], fence: null, wear: 0.5 };

export class Gazetteer implements GazetteerApi {
  readonly places: Place[];
  private index: DistrictIndex;
  private kinds: Record<string, StyleHints>;
  private grid = new Map<string, Place[]>();
  private byId = new Map<string, Place>();
  private keys: string[];
  constructor(d: DistrictFile | null, p: PlacesFile | null) {
    this.index = new DistrictIndex(d ?? { version: 0, kinds: {}, districts: [] });
    this.kinds = d?.kinds ?? {};
    this.places = p?.places ?? [];
    for (const q of this.places) {
      this.byId.set(q.id, q);
      const k = Math.floor(q.x / CELL) + '_' + Math.floor(q.z / CELL);
      const a = this.grid.get(k); if (a) a.push(q); else this.grid.set(k, [q]);
    }
    this.keys = this.places.map((q) => norm([q.uk, q.ru, q.en, q.nick ?? ''].join(' | ')));
  }
  get districts(): readonly District[] { return this.index.list; }
  districtAt(x: number, z: number) { return this.index.at(x, z); }
  district(id: string) { return this.index.byId.get(id); }
  styleHints(id: string): StyleHints { return this.index.byId.get(id)?.hints ?? this.kinds[id] ?? this.kinds.old_suburb ?? NO_HINTS; }
  place(id: string) { return this.byId.get(id); }
  placesNear(x: number, z: number, radius: number, types?: readonly PlaceType[]): Place[] {
    const out: [number, Place][] = [];
    const c0 = Math.floor((x - radius) / CELL), c1 = Math.floor((x + radius) / CELL), r0 = Math.floor((z - radius) / CELL), r1 = Math.floor((z + radius) / CELL);
    for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) for (const p of this.grid.get(c + '_' + r) ?? []) {
      if (types && !types.includes(p.type)) continue;
      const d = Math.hypot(p.x - x, p.z - z); if (d <= radius) out.push([d, p]);
    }
    return out.sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  }
  nearestPlace(x: number, z: number, types?: readonly PlaceType[], maxDist = Infinity): Place | undefined {
    if (maxDist < 4000) return this.placesNear(x, z, maxDist, types)[0];
    let best: Place | undefined, bd = maxDist;
    for (const p of this.places) { if (types && !types.includes(p.type)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  search(text: string, limit = 8): Place[] {
    const q = norm(text.trim()); if (!q) return [];
    const hits: Place[] = []; this.keys.forEach((k, i) => { if (k.includes(q)) hits.push(this.places[i]); });
    return hits.sort((a, b) => a.rank - b.rank).slice(0, limit);
  }
}

export default function create(): System {
  let gaz: Gazetteer | null = null;
  let current: District | undefined, pending: District | undefined, since = 0, timer = 0;
  const seen = new Map<string, number>();
  return {
    name: 'gazetteer',
    order: 15,
    init(ctx: GameContext) {
      const load = async () => {
        const [d, p] = await Promise.all([
          fetchJson<DistrictFile>('/data/districts.json').catch(() => null),
          fetchJson<PlacesFile>('/data/places.json').catch(() => null),
        ]);
        gaz = new Gazetteer(d, p);
        ctx.provide<GazetteerApi>('gazetteer', gaz);
      };
      void ctx.busy.track(load(), 'gazetteer').catch((e) => console.warn('[gazetteer] data not available', e));
    },
    update(dt, ctx) {
      if (!gaz) return;
      timer += dt; if (timer < 0.25) return;
      const step = timer; timer = 0;
      const { x, z } = ctx.focus;
      const d = gaz.districtAt(x, z);
      if (d && d !== current) {
        if (d === pending) since += step; else { pending = d; since = 0; }
        // changing parts of the same district ("beach_x" / "beach_x~2") is not an arrival
        if (since >= 1.2 || !current) { const previous = current; current = d; if (!previous || previous.name !== d.name) ctx.bus.emit('district:enter', { district: d, previous }); }
      } else pending = undefined;
      // the most famous unseen place in reach wins, then the nearest
      let best: Place | undefined, bd = 0;
      for (const p of gaz.placesNear(x, z, 260)) {
        const dist = Math.hypot(p.x - x, p.z - z);
        if (p.rank > 3 || dist > Math.min(p.r, 180) + 30 || ctx.elapsed - (seen.get(p.id) ?? -1e9) < 300) continue;
        if (!best || p.rank < best.rank) { best = p; bd = dist; }
      }
      if (best) { seen.set(best.id, ctx.elapsed); ctx.bus.emit('place:near', { place: best, distance: bd }); }
    },
  };
}
