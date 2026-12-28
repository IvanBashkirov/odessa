// `map` service: the 2D plan of the city, waypoint + GPS route, current street / district. See docs/contracts/ui.md
import type { PlaceNames } from '@/systems/ui/api';
export interface Waypoint { x: number; z: number; name?: string }
export interface Sight { x: number; z: number; names: PlaceNames; kind: string; rank: number }
export interface MapApi {
  readonly ready: boolean;
  /** nearest named street within maxDist metres */
  streetAt(x: number, z: number, maxDist?: number): PlaceNames | null;
  /** neighbourhood (Молдаванка, Аркадія…) and administrative district */
  localityAt(x: number, z: number): { hood: PlaceNames | null; raion: PlaceNames | null };
  readonly waypoint: Waypoint | null;
  setWaypoint(w: Waypoint | null): void;
  /** GPS polyline [x,z,…] to the waypoint and its remaining length in metres */
  readonly route: { pts: ArrayLike<number>; length: number } | null;
  /** landmarks drawn on the map */
  readonly sights: Sight[];
  /** extra markers (missions, friends). Same id replaces; null removes. */
  marker(id: string, m: { x: number; z: number; label?: string; color?: string } | null): void;
  /** fly to an address / place: teleport with banner and recents */
  goTo(o: { x: number; z: number; heading?: number; title: string; sub?: string; tx?: number; tz?: number }): void;
  /** minimap painter used by the HUD */
  drawMini(canvas: HTMLCanvasElement, x: number, z: number, heading: number, rotate: boolean, scale: number): void;
}
