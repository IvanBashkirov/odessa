// Public types of the `props` service. Docs: docs/contracts/props.md
import type { PropType } from './catalog';

export interface PropSpot {
  /** stable id: "n<osmId>" / "w<osmId>" for mapped things, "p<cx>_<cz>_<i>" for procedural ones */
  id: string;
  type: PropType;
  x: number; y: number; z: number;
  /** compass heading (deg, clockwise from north) of the prop's front */
  heading: number;
}
export interface SitSpot {
  id: string;
  /** world position of the hips on the seat */
  x: number; y: number; z: number;
  /** compass heading the sitter looks at */
  heading: number;
  prop: PropSpot;
  /** free for consumers: set to true/a token while somebody sits here (not touched by props) */
  taken?: unknown;
}
export type VendorKind = 'bread' | 'press' | 'shawarma' | 'coffee' | 'food' | 'flowers' | 'kvass' | 'icecream' | 'melons' | 'corn' | 'lottery' | 'fruit';
export interface VendorSpot extends PropSpot {
  kind: VendorKind;
  /** where the seller stands / where the first customer stands (world) */
  seller: { x: number; y: number; z: number; heading: number };
  customer: { x: number; y: number; z: number; heading: number };
  /** true when the seller is inside a booth (only head and shoulders visible) */
  booth: boolean;
}
export interface Stop {
  id: string;
  mode: 'tram' | 'bus' | 'trolleybus';
  /** Ukrainian name as signed */
  name: string; nameRu?: string; nameEn?: string;
  x: number; z: number;
  /** compass heading from the waiting area toward the road / rails */
  heading: number;
  shelter: 'none' | 'sign' | 'shelter_soviet' | 'shelter_glass' | 'shelter_steel' | 'shelter_kiosk';
}
export interface Playground { id: string; x: number; z: number; r: number; name?: string; props: number }

export interface PropsApi {
  /** true once the index (stops, playgrounds) is loaded */
  ready: boolean;
  /** every tram / bus stop of the city, always available */
  readonly stops: readonly Stop[];
  readonly playgrounds: readonly Playground[];
  stopsNear(x: number, z: number, r: number): Stop[];
  playgroundsNear(x: number, z: number, r: number): Playground[];
  /** the following see only loaded near chunks (≈ 250 m around ctx.focus) */
  sitsNear(x: number, z: number, r: number): SitSpot[];
  vendorsNear(x: number, z: number, r: number): VendorSpot[];
  find(x: number, z: number, r: number, type?: PropType | PropType[]): PropSpot[];
}

declare module '@/core/api' {
  interface Events {
    /** near content (sit spots, vendors) of a 128 m chunk appeared / vanished */
    'props:chunk': { cx: number; cz: number; loaded: boolean };
  }
}
