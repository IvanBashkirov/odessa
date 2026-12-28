// OSM + curated texts -> public/data/places.json
import fs from 'node:fs';
import { loadOsm, toPolygons, project, round, type OsmElement } from '../../lib/osm.ts';
import { geoToWorld, worldToGeo } from '../../../src/shared/coords.ts';
import { pointInRing, ringCentroid } from '../../../src/shared/geom.ts';
import type { DistrictIndex } from '../../../src/systems/gazetteer/index-lib.ts';
import type { Place, PlaceType } from '../../../src/systems/gazetteer/api.ts';
import { CURATED } from './places-data.ts';

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 48);
/** church jurisdictions do not belong on banners or signs */
const tidy = (s: string) => s.replace(/\s*\(?(УПЦ МП|УПЦ КП|УПЦ|ПЦУ|РПЦЗ|РПЦ)\)?/g, '').trim();
const SKIP = /демонтован|Захисник|прикордонник|загибл|Полеглим|жертв|Жертв|розстріл|Протистояння|2014|2023|Воїн|воїн|гармат|Гармат|танк|Т-34|ЗіС|МіГ|зеніт|Дарта|ДСВ|шпиталь|Військ|військ|Леніну|Дзержинськ/;

/** type, English word, factual sentence for a tagged feature without curated text */
function classify(t: Record<string, string>): [PlaceType, string, Place['rank']] | null {
  if (t.amenity === 'place_of_worship' || (t.building && /church|chapel|cathedral/.test(t.building) && t.name)) return t.religion === 'jewish' ? ['synagogue', 'Synagogue', 4] : t.religion === 'muslim' ? ['mosque', 'Muslim prayer house', 4] : ['church', 'Church', 4];
  if (t.amenity === 'monastery') return ['monastery', 'Monastery', 4];
  if (t.tourism === 'museum') return ['museum', 'Museum', 4];
  if (t.tourism === 'gallery') return ['gallery', 'Gallery', 4];
  if (t.amenity === 'theatre') return ['theatre', 'Theatre', 4];
  if (t.amenity === 'cinema') return ['cinema', 'Cinema', 4];
  if (t.amenity === 'marketplace') return ['market', 'Market', 4];
  if (t.amenity === 'hospital') return ['hospital', 'Hospital', 5];
  if (t.amenity === 'university') return ['university', 'University building', 4];
  if (t.amenity === 'fountain') return ['fountain', 'Fountain', 4];
  if (t.natural === 'beach') return ['beach', 'Beach', 3];
  if (t.railway === 'station') return ['station_rail', 'Railway station', 4];
  if (t.railway === 'halt') return ['station_rail', 'Railway halt', 5];
  if (t.leisure === 'stadium') return ['stadium', 'Stadium', 4];
  if (t.leisure === 'park') return ['park', 'Park or square', 4];
  if (t.landuse === 'cemetery') return ['cemetery', 'Cemetery', 5];
  if (t.man_made === 'adit') return ['catacombs', 'Catacomb entrance', 4];
  if (t.tourism === 'viewpoint') return ['viewpoint', 'Viewpoint', 4];
  if (t.tourism === 'artwork') return t.artwork_type === 'mural' || t.artwork_type === 'painting' ? ['sculpture', 'Mural', 5] : ['sculpture', 'City sculpture', 4];
  if (t.historic === 'memorial' && (t.memorial === 'statue' || t.memorial === 'bust')) return ['monument', t.memorial === 'bust' ? 'Bust' : 'Monument', 4];
  if (t.historic === 'heritage') return ['building', 'Protected historic building', 5];
  if (t.tourism === 'attraction') return /Оголовок/.test(t.name ?? '') ? ['courtyard', 'Carved limestone well or cistern head in a courtyard', 4] : ['building', 'Local curiosity', 5];
  if (t.place === 'square') return ['square', 'Square', 4];
  return null;
}

export async function buildPlaces(index: DistrictIndex) {
  const els = new Map<string, OsmElement>(), buildings = new Map<string, number[]>();
  for (const f of ['nodes', 'areas', 'highways', 'rail', 'buildings'] as const) for (const e of loadOsm(f)) {
    const k = e.type[0] + e.id; if (!els.has(k) || f === 'buildings') els.set(k, e);
    if (f === 'buildings') for (const p of toPolygons(e)) if (!buildings.has(k)) buildings.set(k, p.outer);
  }
  // building lookup grid for point places
  const grid = new Map<string, string[]>(), C = 60;
  for (const [k, r] of buildings) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(z0 / C); b <= Math.floor(z1 / C); b++) { const g = a + '_' + b; (grid.get(g) ?? grid.set(g, []).get(g)!).push(k); } }
  const buildingAt = (x: number, z: number) => grid.get(Math.floor(x / C) + '_' + Math.floor(z / C))?.find((k) => pointInRing(x, z, buildings.get(k)!));

  const locate = (k: string): { x: number; z: number; r: number } | null => {
    const e = els.get(k) as any; if (!e) return null;
    if (e.type === 'node') return { ...geoToWorld(e.lat, e.lon), r: 8 };
    const p = toPolygons(e).sort((a, b) => b.outer.length - a.outer.length)[0];
    if (p) { const c = ringCentroid(p.outer); let r = 0; for (let i = 0; i < p.outer.length; i += 2) r = Math.max(r, Math.hypot(p.outer[i] - c.x, p.outer[i + 1] - c.z)); return { x: c.x, z: c.z, r }; }
    const g = e.geometry ?? e.members?.flatMap((m: any) => m.geometry ?? []); if (!g?.length) return null;
    const l = project(g); const m = (l.length >> 2) * 2; let r = 8; for (let i = 0; i < l.length; i += 2) r = Math.max(r, Math.hypot(l[i] - l[m], l[i + 1] - l[m + 1])); return { x: l[m], z: l[m + 1], r };
  };

  const places: Place[] = [], ids = new Set<string>(), usedOsm = new Set<string>(), missing: string[] = [];
  const add = (p: Omit<Place, 'id' | 'lat' | 'lon' | 'district' | 'building'>, idHint: string) => {
    let id = slug(idHint) || p.osm!; if (ids.has(id)) { let n = 2; while (ids.has(id + '_' + n)) n++; id += '_' + n; } ids.add(id);
    const g = worldToGeo(p.x, p.z);
    const b = p.osm && buildings.has(p.osm) ? p.osm : /^(monument|sculpture|square|park|garden|beach|station_tram|street|nature|suburb|fountain|port|cemetery)$/.test(p.type) ? undefined : buildingAt(p.x, p.z);
    places.push({ id, ...p, x: round(p.x, 1), z: round(p.z, 1), lat: round(g.lat, 6), lon: round(g.lon, 6), r: Math.round(Math.max(8, p.r)), ...(b ? { building: b } : {}), district: index.at(p.x, p.z)?.id });
    if (p.osm) usedOsm.add(p.osm);
  };
  const STABLE: Record<string, string> = { w837004076: 'duke', r9432108: 'potemkin_stairs', w28850133: 'opera', w187172483: 'pryvoz', w391034396: 'vokzal', w187865612: 'duma', w810076096: 'teshchyn_bridge', n703128124: 'vorontsov_lighthouse', w207147731: 'arcadia_beach', w210718728: 'lanzheron_beach', n2540877543: 'fontan_3', '@46.40150,30.75200': 'fontan_13', '@46.57100,30.74300': 'kuialnyk_liman', '@46.56000,30.66000': 'khadzhybei_liman' };

  for (const line of CURATED.trim().split('\n')) {
    const [key, type, rank, uk, ru, en, nick, about, look, flags = ''] = line.split('|');
    let at: { x: number; z: number; r: number } | null;
    if (key.startsWith('@')) { const [la, lo] = key.slice(1).split(',').map(Number); at = { ...geoToWorld(la, lo), r: 10 }; } else at = locate(key);
    if (!at || !look) { missing.push(key + ' ' + en); continue; }
    add({ type: type as PlaceType, uk, ru, en, ...(nick ? { nick } : {}), x: at.x, z: at.z, ...(key[0] !== '@' ? { osm: key } : {}), r: at.r, about, look, rank: +rank as Place['rank'], ...(flags.includes('gone') ? { gone: true } : {}), ...(flags.includes('approx') ? { approx: true } : {}) }, STABLE[key] ?? en);
  }
  const curated = places.length;

  // tram stops: one place per name and neighbourhood
  const stops = new Map<string, { n: number; x: number; z: number; uk: string; ru: string; osm: string }>();
  for (const f of ['nodes', 'rail', 'routes'] as const) for (const e of loadOsm(f) as any[]) {
    const t = e.tags; if (e.type !== 'node' || !t?.name || !(t.railway === 'tram_stop' || t.tram === 'yes')) continue;
    if (/вимогу\)?$/.test(t.name) && t.name.length < 12) continue;
    const w = geoToWorld(e.lat, e.lon); const nm = t.name.replace(/\s*\(на вимогу\)/, '').replace(/ст\s+Ф/, 'ст. Ф').replace('станцiя', 'станція').trim();
    const hit = [...stops.values()].find((s) => s.uk === nm && Math.hypot(s.x / s.n - w.x, s.z / s.n - w.z) < 500);
    if (usedOsm.has('n' + e.id)) continue;
    if (hit) { hit.n++; hit.x += w.x; hit.z += w.z; } else stops.set(nm + e.id, { n: 1, x: w.x, z: w.z, uk: nm, ru: (t['name:ru'] ?? '').replace(/\s*\(по требованию\)/, '') || nm, osm: 'n' + e.id });
  }
  const FONTAN: Record<number, string> = {
    1: 'Start of the count: from here people live "on the Fontan".', 2: 'Shevchenka avenue crosses here; Polytechnic students get off.', 3: 'Under the TV tower, by the Arboretum side.', 4: 'Hippodrome and the law academy; a ticket inspector\'s favourite.', 5: 'Admiralskyi avenue, military-town shade.', 6: 'Loop, small market, and the first smell of the sea.', 7: 'Turn here for Arcadia by the back way.', 8: 'Old gardens squeezed between towers.', 9: 'Europa on her bull; Chornomorskyi walks begin.', 10: 'Chaika beach, long stairs down, Sea Baths.', 11: 'Terminus of the 17. The 18 goes on alone.', 12: 'The sea appears between houses.', 13: 'The one station the tram no longer serves by name.', 14: 'Dacha lanes and walnut trees.', 15: 'Almost there; children start asking.', 16: 'Zolotyi Bereh: fish, bulbs on strings, monastery bells.',
  };
  for (const s of stops.values()) {
    const x = s.x / s.n, z = s.z / s.n, f = /^(\d+)-а ст.*Фонтан/.exec(s.uk), l = /^(\d+)-а ст.*Люст/.exec(s.uk), n = f ? +f[1] : 0;
    const en = f ? `Fontan station ${f[1]}` : l ? `Liustdorfska station ${l[1]}` : `Tram stop: ${s.uk}`;
    add({ type: 'station_tram', uk: s.uk, ru: s.ru, en, x, z, osm: s.osm, r: 25, ...(f ? { nick: `${f[1]}-я Фонтана` } : l ? { nick: `${l[1]}-я Люстдорфской` } : {}), about: f ? FONTAN[n] : l ? `Numbered stop of Liustdorfska Road, the way to Chornomorka.` : 'Tram stop.', ...(f ? { look: 'Short platform in the grass beside a single or double track, small shelter, kiosk, acacia shade, watermelon cage in August.' } : { auto: true }), rank: f ? 2 : 5 }, f ? `fontan_${f[1]}` : l ? `liustdorfska_${l[1]}` : `stop_${s.osm}`);
  }

  // everything else that is tagged
  for (const [k, e] of els) {
    const t = e.tags; if (!t?.name || usedOsm.has(k) || SKIP.test(t.name)) continue;
    const c = classify(t); if (!c) continue;
    const at = locate(k); if (!at || places.some((p) => p.type === c[0] && (p.uk === tidy(t.name!) || !p.auto) && Math.hypot(p.x - at.x, p.z - at.z) < (p.uk === tidy(t.name!) ? 300 : 12))) continue;
    const d = index.at(at.x, at.z), addr = t['addr:street'] ? ` ${t['addr:street']}${t['addr:housenumber'] ? ' ' + t['addr:housenumber'] : ''}.` : '';
    add({ type: c[0], uk: tidy(t.name), ru: tidy(t['name:ru'] ?? t.name), en: tidy(t['name:en'] ?? t.name), x: at.x, z: at.z, osm: k, r: at.r, about: `${c[1]}${d ? ', ' + d.nameEn : ''}.${addr}`, rank: c[2], auto: true }, t['name:en'] ?? `${c[0]}_${k}`);
  }

  if (missing.length) console.log('places NOT FOUND in OSM:', missing);
  fs.writeFileSync('public/data/places.json', JSON.stringify({ version: 1, places }));
  const by: Record<string, number> = {}; for (const p of places) by[p.type] = (by[p.type] ?? 0) + 1;
  console.log(`places.json: ${places.length} (${curated} written by hand, ${places.filter((p) => p.auto).length} auto), no district: ${places.filter((p) => !p.district).length}, ${(fs.statSync('public/data/places.json').size / 1024) | 0} KB`);
  console.log(by);
}
