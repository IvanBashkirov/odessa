// Which family is this building, how many storeys, how tall? Tags win; everything else is inferred from use, footprint,
// district and tagged neighbours.
import type { Family, RoofShape } from '../../../src/systems/buildings/format.ts';
import type { Kind } from './district.ts';
import { parseLength, type Tags } from '../../../tools/lib/osm.ts';

export interface Feat {
  id: number; key: string; t: Tags;
  x: number; z: number; area: number; L: number; W: number; fill: number; nv: number; round: boolean;
  kind: Kind; land: string; ground: string;           // landuse around, school/hospital grounds around
  party: number;                                      // share of the perimeter touching neighbours
  street: boolean;                                    // some wall faces a street
  nbLevels: number | null;                            // weighted tagged storeys of similar neighbours
  nbSmall: number;                                    // similar tiny neighbours (garage rows)
  tagLevels: number | null; tagHeight: number | null;
}
export interface Look { fam: Family; levels: number; H: number; roof: RoofShape; roofH: number }

export function parseLevels(v?: string): number | null {
  if (!v) return null;
  const ns = v.split(/[;,]/).map((s) => parseFloat(s.replace(',', '.'))).filter((n) => isFinite(n) && n > 0 && n < 60);
  return ns.length ? Math.max(1, Math.round(Math.max(...ns))) : null;
}

const RES = new Set(['apartments', 'residential', 'dormitory', 'terrace', 'yes', 'house', 'detached', 'semidetached_house', 'bungalow']);
const PUBLIC = new Set(['school', 'hospital', 'kindergarten', 'college', 'university', 'public', 'civic', 'government', 'clinic', 'train_station', 'transportation', 'museum', 'theatre', 'sports_hall', 'fire_station', 'sports_centre', 'stadium']);
const oldKind = (k: Kind) => k === 'historic_center' || k === 'moldavanka';

/** storey height, plinth and parapet by family */
export const STOREY: Record<string, [number, number, number]> = { // storey, plinth, attic (above the last ceiling to the eaves)
  historic: [4.2, 0.6, 0.7], moldavanka: [3.4, 0.35, 0.35], stalinka: [3.35, 0.9, 0.8], khrushchyovka: [2.7, 0.8, 0.45], panel9: [2.8, 0.9, 0.6],
  panel16: [2.8, 0.9, 0.8], brick_block: [2.85, 0.8, 0.7], modern_tower: [3.05, 0.6, 1.0], private_house: [2.85, 0.4, 0.15], dacha: [2.6, 0.3, 0.1],
  garage: [2.4, 0, 0.1], industrial: [4.6, 0.2, 0.7], warehouse: [5.5, 0.1, 0.5], port_shed: [7.5, 0.1, 0.5], kiosk: [2.7, 0.05, 0.15], retail_box: [4.4, 0.2, 0.8],
  public_soviet: [3.4, 0.9, 0.6], church: [7, 0.6, 0.6], sanatorium: [3.3, 0.8, 0.6], shed: [2.3, 0, 0.05], roof: [3.2, 0, 0.1], service: [3.3, 0.2, 0.3],
  tank: [6, 0, 0], greenhouse: [2.4, 0.2, 0], ruin: [3.2, 0.2, 0.3], chimney: [30, 0, 0], office: [3.5, 0.5, 0.9],
  stadium: [9, 0, 0], grandstand: [6, 0, 0], sports_hall: [6.4, 0.4, 0.9], prayer_house: [5, 0.5, 0.5], synagogue: [5.6, 0.8, 1], mosque: [5.6, 0.6, 0.8], train_station: [4.8, 0.6, 0.8],
};

/** who prays here decides the shape */
function worship(t: Tags): Family {
  const r = t.religion ?? '', d = (t.denomination ?? '') + ' ' + (t.name ?? '').toLowerCase(), b = t.building;
  if (r === 'jewish' || b === 'synagogue') return 'synagogue'; if (r === 'muslim' || b === 'mosque') return 'mosque'; if (r && r !== 'christian') return 'prayer_house';
  return /catholic|lutheran|anglican|protestant|baptist|evangelical|pentecostal|adventist|mormon|jehovah|methodist|presbyter|reformed|charismatic|баптист|євангел|еванг|адвент|костел|костьол|кірха|кирха|молитов|свідк/.test(d) && !/greek_catholic|orthodox/.test(d) ? 'prayer_house' : 'church';
}
/** generator hint stored with the volume (format.ts `g`) */
export function hintOf(t: Tags, fam: Family): number {
  const d = (t.denomination ?? '') + ' ' + (t.name ?? '').toLowerCase();
  if (fam === 'church') return t.building === 'bell_tower' || t.man_made === 'bell_tower' || /дзвіниц|колокольн/.test(d) ? 3 : 0;
  if (fam === 'prayer_house') return /roman_catholic|lutheran|anglican|костел|костьол|кірха|кирха/.test(d) ? 1 : (t.religion && t.religion !== 'christian') || /mormon|jehovah|свідк/.test(d) ? 2 : 0;
  return 0;
}

export function classify(f: Feat, r: (n: number) => number): Look {
  const t = f.t, b = t.building || t['building:part'] || 'yes', am = t.amenity || '', shop = t.shop || '', mm = t.man_made || '';
  let L = f.tagLevels; const A = f.area; const k = f.kind;
  const nb = f.nbLevels;
  let fam: Family | null = null;
  const indLand = f.land === 'industrial' || f.land === 'port' || f.land === 'railway' || k === 'port' || k === 'industrial';

  // ── unambiguous uses
  if (mm === 'storage_tank' || mm === 'tank' || mm === 'silo' || mm === 'gasometer' || b === 'storage_tank' || b === 'silo' || b === 'gasometer' || mm === 'reservoir_covered') fam = 'tank';
  else if (mm === 'chimney') fam = 'chimney';
  else if (b === 'church' || b === 'chapel' || b === 'cathedral' || b === 'temple' || b === 'bell_tower' || am === 'place_of_worship' || b === 'synagogue' || b === 'mosque') fam = worship(t);
  else if (b === 'stadium') fam = A > 3000 ? 'stadium' : 'grandstand';
  else if (b === 'stands' || b === 'grandstand' || b === 'tribune') fam = 'grandstand';
  else if (b === 'train_station' || ((t.railway === 'station' || t.railway === 'halt') && (L ?? 1) <= 2) || (b === 'transportation' && t.public_transport === 'station')) fam = 'train_station';
  else if (b === 'sports_hall' || b === 'riding_hall' || ((b === 'sports_centre' || ['sports_centre', 'sports_hall', 'ice_rink', 'stadium'].includes(t.leisure ?? '')) && A > 300 && (L ?? 1) <= 2 && !(oldKind(k) && f.party > 0.15))) fam = 'sports_hall';
  else if (b === 'roof' || b === 'carport' || am === 'shelter' || (am === 'fuel' && !L)) fam = 'roof';
  else if (b === 'greenhouse') fam = 'greenhouse';
  else if (b === 'ruins' || t.ruins === 'yes' || b === 'collapsed') fam = 'ruin';
  else if (b === 'garage' || b === 'garages' || b === 'boathouse') fam = 'garage';
  else if (b === 'shed' || b === 'container' || b === 'barn' || b === 'workshop_shed' || b === 'hut' || b === 'cabin' || b === 'stable' || b === 'farm_auxiliary' || b === 'toilets' || am === 'toilets') fam = am === 'toilets' ? 'service' : 'shed';
  else if (b === 'kiosk' || shop === 'kiosk' || b === 'guardhouse' || b === 'gatehouse' || am === 'checkpoint') fam = 'kiosk';
  else if (b === 'service' || b === 'transformer_tower' || t.power || t.substation || mm === 'pumping_station' || b === 'boiler_house' || b === 'bunker' || b === 'substation') fam = A < 400 ? 'service' : 'industrial';
  else if (b === 'warehouse' || b === 'hangar') fam = k === 'port' || f.land === 'port' ? 'port_shed' : 'warehouse';
  else if (am === 'fuel') fam = A < 22 ? 'kiosk' : 'retail_box';
  else if (b === 'parking' || (am === 'parking' && b === 'yes')) fam = A > 700 ? 'warehouse' : 'garage';
  else if (b === 'industrial' || b === 'workshop' || b === 'manufacture' || b === 'factory' || b === 'farm' || b === 'digester') fam = (k === 'port' || f.land === 'port') && A > 600 ? 'port_shed' : A > 1500 && f.fill > 0.8 && !L ? 'warehouse' : 'industrial';
  else if (PUBLIC.has(b) || ['school', 'hospital', 'clinic', 'kindergarten', 'college', 'university', 'police', 'townhall', 'courthouse', 'library', 'theatre', 'fire_station', 'community_centre', 'prison', 'post_office', 'doctors', 'arts_centre', 'public_building', 'cinema'].includes(am)) fam = oldKind(k) && (L ?? 3) <= 4 && b !== 'kindergarten' && A < 2600 ? 'historic' : 'public_soviet';
  else if (b === 'supermarket' || shop === 'supermarket' || shop === 'mall' || ((b === 'retail' || shop || am === 'marketplace' || am === 'car_wash' || am === 'fast_food' || am === 'cafe' || am === 'restaurant' || b === 'commercial') && !(oldKind(k) && (L ?? nb ?? 2) >= 2 && A > 120)))
    fam = A < 22 ? 'kiosk' : (b === 'commercial' && (L ?? 1) >= 3) ? 'office' : 'retail_box';
  else if (b === 'office') fam = oldKind(k) && (L ?? 3) <= 4 ? 'historic' : (L ?? 3) >= 12 ? 'modern_tower' : 'office';
  else if (b === 'hotel' || t.tourism === 'hotel') fam = oldKind(k) && (L ?? 3) <= 5 ? 'historic' : (L ?? 5) > 11 ? 'modern_tower' : 'sanatorium';
  else if (b === 'construction') fam = (L ?? 3) > 6 || A > 500 ? 'modern_tower' : 'private_house';

  // ── housing and plain building=yes
  if (!fam) {
    const apart = b === 'apartments' || b === 'residential' || b === 'dormitory';
    const housey = b === 'house' || b === 'detached' || b === 'semidetached_house' || b === 'terrace' || b === 'bungalow';
    const slab = f.W >= 8.5 && f.W <= 20 && f.L >= 34 && f.fill > 0.62;           // the footprint of a Soviet block
    if (L == null) {
      if (apart) {
        if (oldKind(k)) L = Math.max(k === 'historic_center' ? 2 : 1, Math.min(4, Math.round(nb ?? (k === 'historic_center' ? 3 : 2))));
        else if (nb != null && (A > 250 || nb < 4)) L = Math.round(nb);
        else L = k === 'panel' ? 9 : slab ? 5 : A > 300 ? 5 : 2;
        if (L > 5 && A < 150) L = 2;
      } else if (housey) L = A > 125 && r(3) < 0.3 ? 2 : 1;
      else {
        // building=yes, no storeys
        if (A < 26 && !(f.street && oldKind(k))) { fam = f.nbSmall >= 3 && f.fill > 0.9 ? 'garage' : 'shed'; L = 1; }
        else if (A < 48 && f.fill > 0.88 && f.nbSmall >= 4 && !oldKind(k)) { fam = 'garage'; L = 1; }
        else if (f.L / Math.max(1, f.W) > 5 && f.W < 7.5 && f.L > 22 && !oldKind(k)) { fam = 'garage'; L = 1; }
        else if (indLand) { fam = k === 'port' && A > 900 ? 'port_shed' : A > 1100 && f.fill > 0.82 ? 'warehouse' : A < 60 ? 'service' : 'industrial'; L = A > 260 && r(5) < 0.35 ? 2 : 1; }
        else if (f.ground === 'school' || f.ground === 'kindergarten' || f.ground === 'hospital') { fam = A < 130 ? 'service' : oldKind(k) ? 'historic' : 'public_soviet'; L = A < 130 ? 1 : A > 500 ? 3 : 2; if (f.ground === 'kindergarten') L = Math.min(2, L); }
        else if (f.land === 'retail' || f.land === 'commercial') { fam = A < 24 ? 'kiosk' : 'retail_box'; L = A > 700 && r(5) < 0.4 ? 2 : 1; }
        else if (f.land === 'garages') { fam = 'garage'; L = 1; }
        else if (k === 'historic_center') { L = A < 60 ? 1 : f.street ? Math.max(2, Math.round((nb ?? 2.6) + (r(4) - 0.5) * 0.8)) : A < 130 ? (r(4) < 0.5 ? 1 : 2) : Math.max(1, Math.round((nb ?? 2) - 0.3)); L = Math.min(L, 4); }
        else if (k === 'moldavanka') L = A > 130 && f.street && r(4) < 0.45 ? 2 : A > 700 && nb ? Math.max(1, Math.min(4, Math.round(nb))) : 1;
        else if (slab && f.land !== 'allotments' && k !== 'private' && k !== 'village' && f.L > 40 && A > 420) L = Math.max(2, Math.round(nb ?? (k === 'panel' ? 9 : 5)));
        else if (A > 900 && k !== 'private' && k !== 'village') { fam = 'retail_box'; L = 1; }
        else if (A > 340) { L = nb && nb < 4 ? Math.max(1, Math.round(nb)) : 2; fam = 'office'; }
        else L = A > 130 && r(4) < 0.22 ? 2 : 1;
      }
    }
    if (!fam) {
      if (L >= 17) fam = 'modern_tower';
      else if (L >= 12) fam = k === 'panel' && L >= 14 && L <= 16 && A < 900 ? 'panel16' : k === 'panel' || k === 'khrushchyovka' ? (r(7) < 0.5 ? 'panel16' : 'modern_tower') : L <= 13 && r(7) < 0.35 ? 'brick_block' : 'modern_tower';
      else if (L >= 8) fam = L === 9 ? (r(7) < (k === 'panel' ? 0.82 : 0.5) ? 'panel9' : 'brick_block') : k === 'panel' && L === 10 ? 'panel9' : 'brick_block';
      else if (L >= 6) fam = oldKind(k) || k === 'stalinist' ? 'stalinka' : f.t.building === 'yes' ? 'office' : 'brick_block';
      else if (L === 5) fam = oldKind(k) || k === 'stalinist' ? (slab && r(7) < 0.3 ? 'khrushchyovka' : 'stalinka') : A > 260 ? 'khrushchyovka' : 'private_house';
      else if (oldKind(k)) fam = L >= 2 && (k === 'historic_center' || L >= 3 || A > 420) ? 'historic' : L === 1 && k === 'historic_center' && f.street && A > 140 && r(8) < 0.5 ? 'historic' : 'moldavanka';
      else if (L >= 3) fam = A > 260 && (apart || slab) ? (L === 4 && slab ? (r(7) < 0.6 ? 'khrushchyovka' : 'stalinka') : 'stalinka') : A > 500 ? 'office' : 'private_house';
      else if (k === 'old_suburb' || k === 'stalinist') fam = L === 2 && A > 260 ? 'stalinka' : f.street && A > 90 && r(8) < 0.55 && !housey ? 'moldavanka' : 'private_house';
      else if (apart && L === 2 && A > 260) fam = 'stalinka';
      else if (A < 34 && !housey) fam = 'shed';
      else if (f.land === 'allotments' || (k === 'village' && A < 60) || (k === 'resort' && A < 110) || (k === 'beach')) fam = 'dacha';
      else if (A > 700 && !housey) fam = 'retail_box';
      else fam = 'private_house';
    }
  }
  if (L == null) {
    switch (fam) {
      case 'historic': L = Math.max(2, Math.min(4, Math.round(nb ?? 3))); break;
      case 'public_soviet': L = am === 'kindergarten' || b === 'kindergarten' ? 2 : A < 160 ? 1 : A < 500 ? 2 : b === 'hospital' || b === 'university' ? 4 : 3; break;
      case 'office': L = Math.max(2, Math.min(5, Math.round(nb ?? 3))); break;
      case 'sanatorium': L = A < 200 ? 2 : 4; break;
      case 'modern_tower': L = Math.max(10, Math.round(nb ?? 14)); break;
      case 'industrial': L = A > 260 && r(5) < 0.3 ? 2 : 1; break;
      case 'retail_box': L = A > 3000 ? 2 : 1; break;
      case 'synagogue': L = A > 160 ? 2 : 1; break;
      case 'stadium': L = 2; break;
      default: L = 1;
    }
  }
  // ── height
  const [sh, pl, at] = STOREY[fam];
  let H = pl + L * sh + at;
  if (fam === 'historic') { const s = L === 1 ? 4.6 : L === 2 ? 4.35 : L >= 4 ? 3.95 : 4.15; H = pl + L * s + at; }
  if (fam === 'moldavanka' && k !== 'moldavanka' && L === 2) H += 0.4;
  if (fam === 'warehouse' || fam === 'port_shed') H = Math.min(16, sh * 0.8 + Math.sqrt(A) * 0.09) + (L > 1 ? (L - 1) * 3.4 : 0);
  if (fam === 'industrial' && L === 1) H = 4.2 + Math.min(5, Math.sqrt(A) * 0.07) + r(6) * 0.8;
  if (fam === 'retail_box' && L === 1) H = A < 90 ? 3.5 : 4 + Math.min(4.5, Math.sqrt(A) * 0.06);
  if (fam === 'roof') H = am === 'fuel' ? 5.4 : b === 'carport' || A < 40 ? 2.6 : A > 900 ? 7 : 3.4;
  if (fam === 'grandstand') H = Math.max(3, Math.min(11, f.W * 0.62));
  if (L > 1 && ['prayer_house', 'synagogue', 'mosque', 'train_station', 'sports_hall'].includes(fam)) H = pl + at + L * (fam === 'synagogue' ? 4.3 : fam === 'train_station' ? 4 : 3.7);
  if (fam === 'sports_hall' && L === 1) H = Math.max(6, Math.min(12, 5 + f.W * 0.16));
  if (fam === 'prayer_house' && L === 1) H = Math.max(4.4, Math.min(8, 3.4 + Math.sqrt(A) * 0.2));
  if (fam === 'church') H = Math.max(5, Math.min(14, 3.5 + Math.sqrt(A) * 0.38));
  if (fam === 'tank') H = mm === 'silo' || b === 'silo' ? Math.max(14, Math.min(34, f.W * 3)) : Math.max(4, Math.min(16, 3 + f.W * 0.5));
  if (fam === 'chimney') H = 45;
  if (fam === 'shed') H = 2.1 + r(6) * 0.6;
  if (fam === 'ruin') H = 1.4 + L * 2.0;

  if (fam === 'church' || fam === 'mosque' || fam === 'prayer_house') L = Math.max(1, Math.min(L, Math.round(H / 5.5)));

  // ── roof
  let roof: RoofShape = 'flat', roofH = 0;
  const span = f.W;
  const pitch = (s: number) => (span / 2) * s;
  switch (fam) {
    case 'historic': roof = 'hipped'; roofH = Math.min(3.8, Math.max(1.3, pitch(0.42))); break;
    case 'moldavanka': roof = f.party > 0.3 && A < 60 ? 'skillion' : r(9) < 0.55 ? 'gabled' : 'hipped'; roofH = Math.min(3.2, Math.max(0.9, pitch(0.5))); break;
    case 'stalinka': roof = 'hipped'; roofH = Math.min(3.4, Math.max(1.4, pitch(0.42))); break;
    case 'private_house': roof = r(9) < 0.62 ? 'gabled' : 'hipped'; roofH = Math.min(4.2, Math.max(1.2, pitch(0.66))); break;
    case 'dacha': roof = r(9) < 0.75 ? 'gabled' : 'skillion'; roofH = Math.min(3.2, Math.max(0.8, pitch(0.7))); break;
    case 'khrushchyovka': if (r(9) < 0.12) { roof = 'hipped'; roofH = 2; } break; // some got a slate roof
    case 'public_soviet': if (L <= 3 && (k === 'stalinist' || r(9) < 0.25)) { roof = 'hipped'; roofH = 2.4; } break;
    case 'warehouse': case 'port_shed': if (f.fill > 0.85 && f.nv <= 6) { roof = 'gabled'; roofH = Math.min(3.5, pitch(0.22)); } break;
    case 'industrial': if (f.fill > 0.85 && span < 20 && r(9) < 0.5) { roof = 'gabled'; roofH = Math.min(3, pitch(0.35)); } break;
    case 'shed': roof = r(9) < 0.7 ? 'skillion' : 'gabled'; roofH = Math.min(1, 0.25 + span * 0.12); break;
    case 'garage': if (A > 26 && f.nbSmall < 2 && r(9) < 0.4) { roof = 'gabled'; roofH = 1.2; } break;
    case 'church': roof = 'hipped'; roofH = Math.min(3, pitch(0.45)); break;
    case 'prayer_house': if (f.fill > 0.62) { roof = 'gabled'; roofH = Math.min(6, Math.max(1.6, pitch(0.85))); } else { roof = 'hipped'; roofH = Math.min(3.2, pitch(0.5)); } break;
    case 'synagogue': roof = 'hipped'; roofH = Math.min(3.4, Math.max(1.4, pitch(0.4))); break;
    case 'train_station': roof = 'hipped'; roofH = Math.min(3.2, Math.max(1.4, pitch(0.42))); break;
    case 'sports_hall': if (f.fill > 0.85 && f.nv <= 8) { roof = 'gabled'; roofH = Math.min(3, pitch(0.2)); } break;
    case 'greenhouse': roof = 'gabled'; roofH = Math.min(2, pitch(0.5)); break;
    case 'service': if (r(9) < 0.25) { roof = 'hipped'; roofH = Math.min(1.8, pitch(0.45)); } break;
    case 'roof': if (f.round) { roof = 'cone'; roofH = 0.8; } else if (A < 60 && r(9) < 0.6) { roof = 'gabled'; roofH = 0.8; } break;
    case 'tank': roof = 'cone'; roofH = f.W * 0.08; break;
  }
  const rs = t['roof:shape'];
  if (rs && fam !== 'stadium' && fam !== 'grandstand' && fam !== 'church' && fam !== 'mosque') {
    const m: Record<string, RoofShape> = { gabled: 'gabled', flat: 'flat', hipped: 'hipped', 'half-hipped': 'hipped', pyramidal: 'pyramidal', skillion: 'skillion', dome: 'dome', round: 'round', mansard: 'mansard', gambrel: 'mansard', onion: 'onion', many: 'hipped', pitched: 'gabled', saltbox: 'gabled', double_saltbox: 'gabled', quadruple_saltbox: 'hipped' };
    const v = m[rs] ?? (rs.startsWith('more') ? 'hipped' : null);
    if (v) { roof = v; if (v === 'flat') roofH = 0; else if (!roofH) roofH = v === 'dome' ? span / 2 : v === 'onion' ? span * 0.9 : v === 'mansard' ? 3 : Math.min(4, Math.max(1, pitch(0.5))); if (v === 'dome') roofH = Math.max(roofH, span * 0.45); }
  }
  const rl = parseLevels(t['roof:levels']); if (rl && roof !== 'flat') roofH = Math.max(roofH, Math.min(rl * 2.7, 9));
  const rh = parseLength(t['roof:height']); if (rh && rh < 60 && roof !== 'flat') roofH = rh;
  // a tag like height=2 on a three-storey house is a slip (somebody typed the levels again): trust the storeys
  if (f.tagHeight) { const lv = parseLevels(t['building:levels']); if (lv && lv >= 2 && f.tagHeight < lv * 2) f.tagHeight = null; }
  if (f.tagHeight != null && f.tagHeight > 0.8 && f.tagHeight < 260) {
    if (roof !== 'flat' && roofH > f.tagHeight * 0.75) roofH = f.tagHeight * 0.4;
    H = Math.max(0.6, f.tagHeight - (roof === 'flat' ? 0 : roofH));
    if (f.tagLevels == null) L = Math.max(1, Math.round((H - pl - at) / sh));
  }
  return { fam, levels: Math.max(1, L), H, roof, roofH };
}
