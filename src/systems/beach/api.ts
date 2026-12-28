// Public types of the beach layer. ctx.use<BeachApi>('beach')
export interface BeachInfo { id: string; osm?: number; name: string; x: number; z: number; fame: number; area: number; shore?: number; box?: number[] }
export interface BeachSpots {
  id: string; name: string; fame: number;
  /** [x, z, yaw, raised 0|1, backrest angle rad]; yaw = direction the feet point (rad, three.js rotation.y with +Z forward). Raised: never lie flat (docs/contracts/beach.md) */
  loungers: number[][]; /** [x, z, yaw] */ towels: number[][]; /** [x, z, yaw, metres from the waterline] people standing / bobbing in the sea */ water: number[][];
  /** [x, z, yaw, w, d] ground taken by beds, poles, huts: nobody stands inside */ solids?: number[][];
  /** [x, z] children building sandcastles */ castles: number[][]; /** [x, z, yaw] on the wet sand, facing roughly the sea */ stand: number[][];
  /** [x, z, yaw] café tables */ tables: number[][]; /** [x, z, yaw] lifeguard towers (deck 2.75 m up) */ tower: number[][]; /** [x, z, yaw] net centre; players on the ±Z halves, 8 × 16 m */ courts: number[][];
  /** polylines [x,z,x,z,…] along the waterline: «Пахлава мидовая!» */ vendor: number[][];
  /** [x,z,yaw] pole */ parasols: number[][]; /** [x,z,yaw] changing cabins, door toward -yaw side */ cabins: number[][]; /** [x,z,yaw] food kiosks; counter on the +Z side, customers stand 2.6 m out */ kiosks: number[][]; /** [x,z,yaw] plastic chairs, seat 0.455 m up */ seats: number[][];
}
export interface BeachApi {
  readonly list: readonly BeachInfo[];
  /** nearest beach whose box is within `max` metres */
  nearest(x: number, z: number, max?: number): BeachInfo | null;
  spots(id: string): Promise<BeachSpots | null>;
}
