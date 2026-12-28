// What the main thread needs to know about each prop type (no geometry here): collision, LOD, tags.
// Shared with the pipeline. Local space: Y up, origin on the ground, FRONT = +Z.

export type Col =
  | { k: 'c'; r: number; h: number; x?: number; z?: number }                 // circle
  | { k: 'b'; w: number; d: number; h: number; x?: number; z?: number; y0?: number }; // oriented box
export interface PropDef {
  /** number of deterministic variants */
  n: number;
  /** highest lod index at which it is still drawn (0 = near only, 1 = to ~350 m, 2 = to ~900 m) */
  far: 0 | 1 | 2;
  col?: Col[];
  tag?: string;
  /** seat positions for `sits`: local x, seat height, local z (faces +Z) */
  seats?: ([number, number, number] | [number, number, number, number])[];
  /** stands level even on slopes (default true). false = lies with the slope */
  slope?: boolean;
  /** ambient light at night: local x,y,z, colour, range, intensity */
  light?: [number, number, number, number, number, number];
}
const b = (w: number, d: number, h: number, x = 0, z = 0): Col => ({ k: 'b', w, d, h, x, z });
const c = (r: number, h: number, x = 0, z = 0): Col => ({ k: 'c', r, h, x, z });
const seat = (n: number, step: number, y: number, z = 0.05): [number, number, number][] => Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * step, y, z]);
const WARM = 0xffc98a, COLD = 0xdfeaff;

export const CATALOG = {
  // ── seating & bins
  bench_soviet: { n: 6, far: 0, col: [b(1.9, 0.62, 0.5)], tag: 'bench', seats: seat(3, 0.58, 0.46), slope: false },
  bench_modern: { n: 4, far: 0, col: [b(1.8, 0.62, 0.5)], tag: 'bench', seats: seat(3, 0.55, 0.45), slope: false },
  bench_plain: { n: 4, far: 0, col: [b(1.7, 0.42, 0.45)], tag: 'bench', seats: seat(3, 0.52, 0.45, 0), slope: false },
  bench_bulvar: { n: 2, far: 0, col: [b(3.0, 0.75, 0.5)], tag: 'bench', seats: seat(5, 0.56, 0.45), slope: false },
  bin_tip: { n: 5, far: 0, col: [c(0.25, 0.8)], tag: 'bin' },
  bin_vase: { n: 3, far: 0, col: [c(0.28, 0.7)], tag: 'bin' },
  bin_modern: { n: 3, far: 0, col: [c(0.25, 0.95)], tag: 'bin' },
  dumpster: { n: 6, far: 1, col: [b(1.36, 1.05, 1.35)], tag: 'dumpster' },
  dump_junk: { n: 3, far: 0, slope: false },
  pet_cage: { n: 2, far: 1, col: [b(1.2, 1.0, 1.5)], tag: 'dumpster' },
  // ── stops
  shelter_soviet: { n: 4, far: 2, col: [b(4.2, 0.25, 2.5, 0, -0.7), b(0.25, 1.3, 2.5, -2.0, -0.1), b(0.25, 1.3, 2.5, 2.0, -0.1), b(2.9, 0.4, 0.45, 0, -0.35)], tag: 'shelter', seats: seat(4, 0.6, 0.47, -0.3) },
  shelter_glass: { n: 3, far: 2, col: [b(4.0, 0.12, 2.3, 0, -0.68), b(0.16, 1.3, 2.3, 2.0, -0.05), b(2.4, 0.38, 0.45, -0.4, -0.38)], tag: 'shelter', seats: seat(4, 0.55, 0.46, -0.35), light: [0, 2.2, 0, COLD, 7, 0.5] },
  shelter_steel: { n: 4, far: 2, col: [b(3.6, 0.1, 2.3, 0, -0.68), b(2.8, 0.38, 0.45, 0, -0.38)], tag: 'shelter', seats: seat(4, 0.6, 0.47, -0.35) },
  shelter_kiosk: { n: 3, far: 2, col: [b(2.3, 2.0, 2.8, 2.2, -0.1), b(3.6, 0.12, 2.3, -0.9, -0.75), b(2.6, 0.38, 0.45, -0.9, -0.42)], tag: 'shelter', seats: [[-1.7, 0.47, -0.38], [-1.1, 0.47, -0.38], [-0.4, 0.47, -0.38]], light: [2.2, 1.1, 1.8, WARM, 5, 0.4] },
  stop_sign: { n: 4, far: 0, col: [c(0.06, 2.6)], tag: 'stop' },
  // ── kiosks & trade
  kiosk_bread: { n: 2, far: 2, col: [b(2.6, 2.1, 2.7)], tag: 'kiosk', light: [0, 1.1, 2.0, WARM, 5, 0.4] },
  kiosk_press: { n: 2, far: 2, col: [b(2.7, 1.9, 2.7)], tag: 'kiosk', light: [0, 1.1, 1.9, COLD, 5, 0.3] },
  kiosk_shawarma: { n: 2, far: 2, col: [b(3.0, 2.2, 2.7)], tag: 'kiosk', light: [0, 1.1, 2.1, WARM, 5, 0.5] },
  kiosk_coffee: { n: 3, far: 2, col: [b(2.2, 2.0, 2.8)], tag: 'kiosk', light: [0, 1.1, 2.0, WARM, 5, 0.5] },
  kiosk_food: { n: 4, far: 2, col: [b(3.2, 2.3, 2.7)], tag: 'kiosk', light: [0, 1.1, 2.1, WARM, 5, 0.4] },
  kiosk_flowers: { n: 2, far: 2, col: [b(2.6, 2.0, 2.7)], tag: 'kiosk', light: [0, 1.1, 1.9, COLD, 5, 0.3] },
  kvass: { n: 3, far: 1, col: [b(2.3, 1.5, 1.9)], tag: 'stall', slope: false },
  icecream: { n: 3, far: 1, col: [b(1.5, 0.8, 1.0), c(0.05, 2.4, 0.95, 0.1)], tag: 'stall' },
  melons: { n: 2, far: 1, col: [b(2.6, 1.5, 1.3)], tag: 'stall' },
  cafe_set: { n: 5, far: 1, col: [b(0.95, 0.95, 0.76), c(0.05, 2.9)], tag: 'table', seats: [[0, 0.46, 0.8, 180], [0.8, 0.46, 0, 270], [0, 0.46, -0.8, 0], [-0.8, 0.46, 0, 90]] },
  corn: { n: 2, far: 0, col: [b(0.95, 0.6, 1.0)], tag: 'stall' },
  lottery: { n: 2, far: 0, col: [b(1.1, 0.65, 0.8)], tag: 'stall' },
  coffee_van: { n: 3, far: 1, col: [b(1.75, 4.1, 1.85, 0, -0.4)], tag: 'stall', light: [0, 1.6, 2.2, WARM, 5, 0.5] },
  fruit_stall: { n: 3, far: 1, col: [b(2.2, 1.1, 1.0)], tag: 'stall' },
  crates: { n: 4, far: 0, col: [c(0.6, 1.0)], tag: 'crates' },
  tarp_pile: { n: 3, far: 0, col: [b(1.9, 1.2, 0.9)], tag: 'crates' },
  guard_booth: { n: 3, far: 1, col: [b(1.7, 1.5, 2.5)], tag: 'booth', light: [0, 1.8, 0.9, WARM, 5, 0.4] },
  parcel_locker: { n: 2, far: 1, col: [b(3.0, 0.65, 2.3)], tag: 'locker', light: [0, 2.0, 0.6, COLD, 5, 0.5] },
  pay_terminal: { n: 2, far: 0, col: [b(0.6, 0.5, 1.6)], tag: 'terminal' },
  vending: { n: 2, far: 0, col: [b(0.95, 0.8, 1.9)], tag: 'terminal', light: [0, 1.3, 0.6, COLD, 3.5, 0.4] },
  water_kiosk: { n: 2, far: 1, col: [b(1.1, 1.0, 2.2)], tag: 'terminal' },
  // ── playgrounds & sport
  swing: { n: 4, far: 1, col: [b(0.12, 1.5, 2.2, -1.5, 0), b(0.12, 1.5, 2.2, 1.5, 0)], tag: 'play' },
  slide: { n: 3, far: 1, col: [b(0.7, 3.4, 1.6)], tag: 'play' },
  sandbox: { n: 3, far: 1, col: [c(0.12, 2.2)], tag: 'play' },
  seesaw: { n: 3, far: 0, col: [b(2.6, 0.4, 0.6)], tag: 'play' },
  dome: { n: 3, far: 1, col: [c(1.45, 1.6)], tag: 'play' },
  rocket: { n: 2, far: 2, col: [c(0.85, 4)], tag: 'play' },
  carousel: { n: 3, far: 0, col: [c(0.95, 0.8)], tag: 'play' },
  playset: { n: 3, far: 2, col: [b(1.5, 1.5, 2.6, -1.3, 0), b(1.5, 1.5, 2.6, 1.3, 0)], tag: 'play' },
  spring: { n: 3, far: 0, col: [c(0.3, 0.8)], tag: 'play' },
  ladder_wall: { n: 3, far: 1, col: [b(2.6, 0.12, 2.3)], tag: 'play' },
  goal: { n: 2, far: 1, col: [c(0.07, 2, -1.5, 0), c(0.07, 2, 1.5, 0)], tag: 'sport' },
  goal_big: { n: 1, far: 2, col: [c(0.08, 2.4, -3.66, 0), c(0.08, 2.4, 3.66, 0)], tag: 'sport' },
  hoop: { n: 3, far: 1, col: [c(0.1, 3, 0, -0.9)], tag: 'sport' },
  volley: { n: 1, far: 1, col: [c(0.07, 2.5, -4.75, 0), c(0.07, 2.5, 4.75, 0)], tag: 'sport' },
  tennis_net: { n: 1, far: 1, col: [b(11, 0.1, 1)], tag: 'sport' },
  pullup: { n: 2, far: 1, col: [c(0.07, 2.5, -1.2, 0), c(0.07, 2.5, 0, 0), c(0.07, 2.5, 1.2, 0)], tag: 'sport' },
  trainer: { n: 5, far: 0, col: [c(0.45, 1.4)], tag: 'sport' },
  pingpong: { n: 2, far: 0, col: [b(2.74, 1.52, 0.76)], tag: 'table' },
  picnic: { n: 2, far: 0, col: [b(1.9, 1.5, 0.76)], tag: 'table', seats: [[-0.4, 0.45, -0.62], [0.4, 0.45, -0.62], [-0.4, 0.45, 0.62, 180], [0.4, 0.45, 0.62, 180]] },
  // ── yard life
  laundry: { n: 8, far: 1, col: [c(0.06, 2.2, -2.6, 0), c(0.06, 2.2, 2.6, 0)], tag: 'laundry' },
  carpet: { n: 4, far: 0, col: [c(0.05, 1.8, -1.1, 0), c(0.05, 1.8, 1.1, 0)], tag: 'yard' },
  domino: { n: 3, far: 0, col: [b(1.3, 0.75, 0.75), b(1.3, 0.3, 0.45, 0, 0.72), b(1.3, 0.3, 0.45, 0, -0.72)], tag: 'table', seats: [[-0.35, 0.46, -0.72], [0.35, 0.46, -0.72], [-0.35, 0.46, 0.72, 180], [0.35, 0.46, 0.72, 180]] },
  tyre_tub: { n: 6, far: 0, col: [c(0.33, 0.45)], tag: 'yard' },
  tyre_swan: { n: 3, far: 0, col: [c(0.35, 0.7)], tag: 'yard' },
  shed: { n: 6, far: 1, col: [b(2.4, 1.9, 2.1)], tag: 'shed' },
  pigeonry: { n: 3, far: 2, col: [b(2.0, 2.0, 5)], tag: 'golubyatnya' },
  pump: { n: 3, far: 0, col: [c(0.16, 1.1)], tag: 'pump' },
  // ── small street things
  bollard_ball: { n: 2, far: 0, col: [c(0.26, 0.45)], tag: 'bollard' },
  bollard_mush: { n: 2, far: 0, col: [c(0.24, 0.55)], tag: 'bollard' },
  bollard_post: { n: 3, far: 0, col: [c(0.07, 0.85)], tag: 'bollard' },
  block_fbs: { n: 4, far: 1, col: [b(1.8, 0.45, 0.6)], tag: 'block' },
  bike_rack: { n: 2, far: 0, col: [b(2.2, 0.5, 0.7)], tag: 'rack' },
  postbox: { n: 2, far: 0, col: [b(0.5, 0.4, 1.3)], tag: 'postbox' },
  flagpole: { n: 4, far: 1, col: [c(0.09, 8)], tag: 'flag' },
  cabinet: { n: 3, far: 0, col: [b(0.9, 0.4, 1.3)], tag: 'cabinet' },
  planter: { n: 4, far: 0, col: [c(0.45, 0.6)], tag: 'planter' },
  drinking: { n: 2, far: 0, col: [c(0.25, 0.95)], tag: 'pump' },
  height_bar: { n: 1, far: 1, col: [c(0.08, 2.4, -2.1, 0), c(0.08, 2.4, 2.1, 0)], tag: 'gate' },
  // ── memory
  m_bust: { n: 5, far: 1, col: [b(0.85, 0.85, 2.6)], tag: 'monument' },
  m_statue: { n: 5, far: 1, col: [b(1.4, 1.4, 4)], tag: 'monument' },
  m_stele: { n: 5, far: 1, col: [b(1.7, 0.7, 2.6)], tag: 'monument' },
  m_stone: { n: 4, far: 1, col: [c(0.8, 1.4)], tag: 'monument' },
  m_slab: { n: 3, far: 1, col: [b(2.8, 0.9, 1.6)], tag: 'monument' },
  m_obelisk: { n: 3, far: 2, col: [b(2.0, 2.0, 7)], tag: 'monument' },
  m_anchor: { n: 2, far: 1, col: [b(1.8, 1.0, 1.8)], tag: 'monument' },
  m_cannon: { n: 2, far: 1, col: [b(1.2, 2.2, 1.1)], tag: 'monument' },
  m_cross: { n: 2, far: 1, col: [c(0.4, 3)], tag: 'monument' },
  m_art: { n: 6, far: 1, col: [c(0.6, 2)], tag: 'monument' },
  m_lion: { n: 2, far: 1, col: [b(0.8, 1.9, 1.7)], tag: 'monument' },
  m_plaque: { n: 2, far: 0, col: [b(0.7, 0.4, 1.0)], tag: 'monument' },
  wall_plaque: { n: 3, far: 0, tag: 'plaque' },
  grave: { n: 10, far: 1, col: [b(1.5, 0.35, 0.9, 0, -0.85)], tag: 'grave' },
  // ── gates (opening width is a parameter: see barriers.ts); fountains (radius)
  lift_gate: { n: 2, far: 1, col: [b(0.4, 0.4, 1.1)], tag: 'liftgate' },
  // ── against the wall (aprons), entrances, blocks. New types go at the END: tiles store the index
  a_board: { n: 5, far: 0, col: [b(0.55, 0.4, 0.95)], tag: 'board' },
  doormat: { n: 5, far: 0, slope: false },
  cellar_hatch: { n: 4, far: 0, slope: false },
  flower_tub: { n: 6, far: 0, col: [c(0.24, 0.6)], tag: 'planter' },
  door_chair: { n: 5, far: 0, col: [b(0.44, 0.44, 0.45)], tag: 'chair', seats: [[0, 0.46, 0.03]] },
  notice_board: { n: 4, far: 0, col: [c(0.05, 1.9, -0.55, 0), c(0.05, 1.9, 0.55, 0)], tag: 'board' },
  transformer: { n: 4, far: 2, col: [b(3.4, 3.0, 2.9)], tag: 'transformer' },
} satisfies Record<string, PropDef>;

export type PropType = keyof typeof CATALOG;
export const TYPES = Object.keys(CATALOG) as PropType[];
export const def = (t: PropType): PropDef => CATALOG[t];

/** Barrier kinds. */
export const B = {
  po2: 0, limestone: 1, corrugated: 2, iron: 3, chain: 4, brick: 5, pipe: 6, picket: 7, plaster: 8, retaining: 9, korobka: 10, concrete_low: 11,
  slab: 12, mesh3d: 13, slate: 14, guard: 15, wood: 16, chainlow: 17,
} as const;
export type BKind = (typeof B)[keyof typeof B];
/** thickness for collision */
export const B_THICK = [0.18, 0.32, 0.08, 0.1, 0.06, 0.26, 0.06, 0.06, 0.3, 0.45, 0.1, 0.3, 0.16, 0.06, 0.06, 0.12, 0.06, 0.05];
/** post / panel pitch */
export const B_PITCH = [4, 3, 2.5, 2.4, 3, 3.5, 2, 1.5, 3, 4, 2, 4, 2, 2.5, 2.2, 4, 2, 2];

/** Gate kinds. */
export const GK = { sheet: 0, sheet_wicket: 1, iron: 2, iron_arch: 3, wicket: 4, wicket_iron: 5, chain: 6, slide: 7, soviet: 8 } as const;
