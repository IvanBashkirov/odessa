// Shape of src/landmarks/<id>/osm.json written by extract-osm.ts. Everything is already in world metres.
export interface OsmFeature {
  id: string;
  tags: Record<string, string>;
  /** closed ways and multipolygons; outer ring signed area > 0 (math orientation in x,z), holes < 0 */
  polygons?: { outer: number[]; holes: number[][] }[];
  /** open ways */
  line?: number[];
  /** nodes */
  x?: number; z?: number;
}
export type OsmExtract = Record<string, OsmFeature>;
