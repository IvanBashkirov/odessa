// Public API of the `gazetteer` service. See docs/contracts/gazetteer.md
import type { District, DistrictKind, StyleHints } from './index-lib';
export type { District, DistrictKind, StyleHints } from './index-lib';

export type PlaceType =
  | 'theatre' | 'museum' | 'gallery' | 'church' | 'synagogue' | 'mosque' | 'monastery' | 'monument' | 'sculpture' | 'square' | 'park'
  | 'garden' | 'cemetery' | 'market' | 'beach' | 'station_tram' | 'station_rail' | 'station_bus' | 'port' | 'airport' | 'university' | 'hospital'
  | 'stadium' | 'cinema' | 'building' | 'palace' | 'hotel' | 'cafe' | 'courtyard' | 'stairs' | 'bridge' | 'lighthouse' | 'catacombs'
  | 'viewpoint' | 'fountain' | 'street' | 'factory' | 'leisure' | 'nature' | 'suburb' | 'shop' | 'gate' | 'consulate' | 'school' | 'tram_shelter';

export interface Place {
  id: string;
  type: PlaceType;
  /** Ukrainian name (as on signs) */
  uk: string; ru: string; en: string;
  /** what people actually call it */
  nick?: string;
  /** world metres */
  x: number; z: number; lat: number; lon: number;
  /** OSM key "w123" / "r45" / "n67" (same notation as landmarks.suppressed); absent for hand-placed points */
  osm?: string;
  /** OSM key of the building footprint the place stands in, when it is a building */
  building?: string;
  /** rough radius in metres (footprint or area), min 8 */
  r: number;
  district?: string;
  /** what it is and what a native remembers */
  about: string;
  /** modelling note: "must look like" */
  look?: string;
  /** 1 = city icon … 5 = minor; banners use 1–3 */
  rank: 1 | 2 | 3 | 4 | 5;
  /** true when the place no longer exists as it was (nostalgia entry) */
  gone?: boolean;
  /** true when hand-placed and the position is approximate */
  approx?: boolean;
  /** true when text was generated from OSM tags, not written by hand */
  auto?: boolean;
}

export interface GazetteerApi {
  districtAt(x: number, z: number): District | undefined;
  district(id: string): District | undefined;
  readonly districts: readonly District[];
  /** hints of a district id, or of a kind name; falls back to `old_suburb` */
  styleHints(districtId: string): StyleHints;
  readonly places: readonly Place[];
  place(id: string): Place | undefined;
  nearestPlace(x: number, z: number, types?: readonly PlaceType[], maxDist?: number): Place | undefined;
  /** all places within `radius`, nearest first */
  placesNear(x: number, z: number, radius: number, types?: readonly PlaceType[]): Place[];
  /** place lookup by any name (uk/ru/en/nick), case-insensitive substring; best rank first */
  search(text: string, limit?: number): Place[];
}
export interface PlacesFile { version: number; places: Place[] }

declare module '@/core/api' {
  interface Events {
    /** the focus entered another district (debounced 1.2 s; not fired for beach/water slivers crossed in passing) */
    'district:enter': { district: District; previous?: District };
    /** the focus came close to a rank 1–3 place. Each place fires at most once per 5 minutes. */
    'place:near': { place: Place; distance: number };
  }
}
export type { DistrictKind as Kind };
