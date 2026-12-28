// The courtyard kit: every piece the pipeline may place. Shared by node and browser — no three.js here.
// w,d = plan box used when placing (m). far = LOD reach: 0 only near (≈ 34 m), 1 to ≈ 80 m, 2 as long as the yard is drawn.
// col: solid for the player: [halfWidth, halfDepth, height] centred on the piece (offset z), tag.
export interface ItemDef { w: number; d: number; far: 0 | 1 | 2; col?: [number, number, number, number?]; tag?: string; /** casts a (proxy) shadow: box w,h,d,y0,z0 */ sh?: [number, number, number, number?, number?] }
const I = <T extends Record<string, ItemDef>>(t: T) => t;
const RAW = I({
  // galleries: one bay is 2.4 m wide, 1.35 m deep, back edge on the wall (z = 0)
  gal_floor: { w: 2.4, d: 1.35, far: 2, sh: [2.4, 0.16, 1.35, -0.16, 0.675] },
  gal_post: { w: 0.12, d: 0.12, far: 2, sh: [0.12, 2.6, 0.12] },
  gal_sup: { w: 0.2, d: 0.2, far: 2, col: [0.1, 0.1, 1], tag: 'pole', sh: [0.14, 3.4, 0.14] },
  gal_rail_a: { w: 2.4, d: 0.1, far: 2 },
  gal_rail_b: { w: 2.4, d: 0.1, far: 2 },
  gal_rail_c: { w: 2.4, d: 0.1, far: 2 },
  gal_glaz_a: { w: 2.4, d: 0.1, far: 2, sh: [2.4, 2.6, 0.06] },
  gal_glaz_b: { w: 2.4, d: 0.1, far: 2, sh: [2.4, 2.6, 0.06] },
  gal_roof: { w: 2.4, d: 1.6, far: 2, sh: [2.4, 0.08, 1.6, 0.1, 0.8] },
  gal_side: { w: 0.1, d: 1.35, far: 1 },
  stair_l: { w: 5.8, d: 0.95, far: 2, sh: [0.3, 1, 0.95] },
  stair_r: { w: 5.8, d: 0.95, far: 2, sh: [0.3, 1, 0.95] },
  veranda: { w: 2.6, d: 1.7, far: 2, col: [1.3, 0.85, 2.6, 0.85], tag: 'building', sh: [2.6, 2.6, 1.7, 0, 0.85] },
  // washing
  rope: { w: 1, d: 0.1, far: 1 }, pole_t: { w: 1.2, d: 0.12, far: 2, col: [0.06, 0.06, 2.4], tag: 'pole' },
  sheet: { w: 1.7, d: 0.1, far: 2, sh: [1.7, 1.5, 0.03, -1.5] }, sheet_pat: { w: 1.5, d: 0.1, far: 2, sh: [1.5, 1.4, 0.03, -1.4] }, duvet: { w: 1.6, d: 0.1, far: 2, sh: [1.6, 1.6, 0.03, -1.6] },
  towel: { w: 0.6, d: 0.1, far: 2 }, shirt: { w: 0.8, d: 0.1, far: 2 }, vest: { w: 0.55, d: 0.1, far: 1 }, telnyashka: { w: 0.8, d: 0.1, far: 2 }, trousers: { w: 0.5, d: 0.1, far: 2 }, dress: { w: 0.7, d: 0.1, far: 2 }, socks: { w: 0.6, d: 0.1, far: 0 },
  // the table
  table: { w: 1.5, d: 0.8, far: 2, col: [0.75, 0.4, 0.75], tag: 'table', sh: [1.5, 0.08, 0.8, 0.7] },
  bench: { w: 1.5, d: 0.34, far: 2, col: [0.75, 0.17, 0.46], tag: 'bench' },
  bench_back: { w: 1.6, d: 0.5, far: 1, col: [0.8, 0.25, 0.46], tag: 'bench' },
  t_domino: { w: 0.9, d: 0.5, far: 0 }, t_melon: { w: 0.8, d: 0.5, far: 0 }, t_tea: { w: 0.8, d: 0.5, far: 0 },
  grapes: { w: 3.6, d: 3.6, far: 0 }, vine: { w: 1.6, d: 0.3, far: 2 },
  // water
  pump: { w: 0.7, d: 0.9, far: 1, col: [0.14, 0.14, 1.1], tag: 'pump' }, trough: { w: 1.0, d: 0.5, far: 1, col: [0.5, 0.25, 0.4], tag: 'yard' }, cistern: { w: 1.2, d: 1.2, far: 1, col: [0.5, 0.5, 0.85], tag: 'yard', sh: [1, 0.85, 1] },
  // sheds
  shed_a: { w: 1.9, d: 1.6, far: 2, col: [0.95, 0.8, 2.1, 0.8], tag: 'shed', sh: [1.9, 2.1, 1.6, 0, 0.8] }, shed_b: { w: 1.7, d: 1.5, far: 2, col: [0.85, 0.75, 2.0, 0.75], tag: 'shed', sh: [1.7, 2, 1.5, 0, 0.75] }, privy: { w: 1.1, d: 1.2, far: 2, col: [0.55, 0.6, 2.2, 0.6], tag: 'shed', sh: [1.1, 2.2, 1.2, 0, 0.6] },
  coal: { w: 1.4, d: 0.9, far: 2, col: [0.7, 0.45, 0.85, 0.45], tag: 'yard', sh: [1.4, 0.8, 0.9, 0, 0.45] }, loft: { w: 1.9, d: 1.6, far: 2, sh: [1.7, 1.5, 1.4, 0, 0.8] },
  hatch: { w: 1.1, d: 1.2, far: 1, col: [0.55, 0.6, 0.4, 0.6], tag: 'yard' },
  // things people own
  chair: { w: 0.45, d: 0.5, far: 0 }, armchair: { w: 0.8, d: 0.8, far: 1, col: [0.38, 0.38, 0.45], tag: 'yard' }, stool: { w: 0.36, d: 0.36, far: 0 }, pots: { w: 1.0, d: 0.3, far: 0 }, pot: { w: 0.32, d: 0.32, far: 0 }, railpots: { w: 1.1, d: 0.2, far: 1 }, oleander: { w: 0.8, d: 0.8, far: 2, col: [0.26, 0.26, 0.5], tag: 'yard' }, hollyhock: { w: 0.9, d: 0.45, far: 2 },
  tyrebed: { w: 0.8, d: 0.8, far: 2, col: [0.36, 0.36, 0.3], tag: 'yard' }, brickbed: { w: 2.0, d: 0.9, far: 2 }, bathbed: { w: 1.6, d: 0.75, far: 2, col: [0.78, 0.36, 0.5], tag: 'yard' }, treering: { w: 1.8, d: 1.8, far: 2 },
  bicycle: { w: 1.7, d: 0.45, far: 0, col: [0.8, 0.12, 0.9], tag: 'yard' }, basin: { w: 0.6, d: 0.2, far: 0 }, rug: { w: 1.3, d: 0.14, far: 1 }, bucket: { w: 0.32, d: 0.32, far: 0 }, washtub: { w: 0.9, d: 0.6, far: 0 }, broom: { w: 0.4, d: 0.25, far: 0 }, ladder: { w: 0.5, d: 0.9, far: 1 }, crates: { w: 0.9, d: 0.5, far: 0, col: [0.4, 0.22, 0.6], tag: 'yard' }, barrel: { w: 0.62, d: 0.62, far: 1, col: [0.3, 0.3, 0.9], tag: 'yard' }, jars: { w: 0.9, d: 0.3, far: 0 }, gasbottle: { w: 0.34, d: 0.34, far: 0, col: [0.16, 0.16, 0.95], tag: 'yard' }, onions: { w: 0.2, d: 0.15, far: 0 }, peppers: { w: 0.7, d: 0.45, far: 0 }, bowls: { w: 0.5, d: 0.25, far: 0 }, doormat: { w: 0.6, d: 0.4, far: 0 }, shoes: { w: 0.4, d: 0.3, far: 0 }, ball: { w: 0.24, d: 0.24, far: 0 }, trike: { w: 0.6, d: 0.7, far: 0 },
  bins: { w: 1.2, d: 0.6, far: 1, col: [0.55, 0.25, 0.8], tag: 'yard' }, carpetbar: { w: 2.2, d: 0.3, far: 2, col: [1.05, 0.05, 1.7], tag: 'yard' }, kennel: { w: 0.8, d: 1.1, far: 1, col: [0.4, 0.5, 0.8], tag: 'yard' }, tarpcar: { w: 1.8, d: 4.3, far: 2, col: [0.85, 2.05, 1.35], tag: 'parked-car', sh: [1.7, 1.2, 4] }, swing: { w: 1.6, d: 1.2, far: 1, col: [0.75, 0.05, 2], tag: 'yard' },
  // on the walls
  cable: { w: 2.4, d: 0.12, far: 1 }, meter: { w: 0.6, d: 0.22, far: 0 }, mailbox: { w: 1.1, d: 0.2, far: 0 }, board: { w: 0.9, d: 0.08, far: 0 }, lamp: { w: 0.4, d: 0.6, far: 1 }, guard: { w: 0.4, d: 0.4, far: 1, col: [0.15, 0.15, 0.6], tag: 'bollard' }, shelf: { w: 0.8, d: 0.25, far: 0 }, door: { w: 0.95, d: 0.1, far: 2 }, awning: { w: 1.5, d: 0.9, far: 1 }, sill_pots: { w: 0.9, d: 0.2, far: 0 },
  // what hides a long blank wall: skins of old plaster, a climbing vine, the yellow gas pipe, a cast-iron riser (heights 2.6 / 3.2 / - / 3)
  plaster_a: { w: 2.2, d: 0.03, far: 2 }, plaster_b: { w: 2.2, d: 0.03, far: 2 }, wallvine: { w: 2.2, d: 0.3, far: 2 }, gaspipe: { w: 2.4, d: 0.1, far: 1 }, riser: { w: 0.2, d: 0.2, far: 2 },
  // a century of stuff
  closet: { w: 2.0, d: 1.15, far: 2, col: [1, 0.55, 2, 0.57], tag: 'shed', sh: [2, 2, 1.1, 0, 0.57] }, moskvich: { w: 1.6, d: 4.1, far: 2, col: [0.8, 2, 1.4], tag: 'parked-car', sh: [1.5, 1.2, 3.8, 0.2] }, fridge: { w: 0.62, d: 0.62, far: 1, col: [0.3, 0.3, 1.3], tag: 'yard' }, logs: { w: 1.7, d: 0.45, far: 2, col: [0.85, 0.22, 1], tag: 'yard', sh: [1.7, 1, 0.45] }, junk: { w: 1.6, d: 0.6, far: 1, col: [0.75, 0.25, 0.8], tag: 'yard', sh: [1.4, 1.5, 0.3] },
  vinepost: { w: 0.7, d: 0.7, far: 2 }, vineswag: { w: 2.4, d: 0.5, far: 2 }, weeds: { w: 1.3, d: 0.3, far: 1 }, dish: { w: 0.8, d: 0.6, far: 1 }, aircon: { w: 0.9, d: 0.4, far: 1 },
  // Soviet yards
  slide: { w: 0.9, d: 3.2, far: 2, col: [0.35, 1.5, 1.6], tag: 'yard' }, climber: { w: 2.6, d: 2.6, far: 2 }, transformer: { w: 3.2, d: 3.2, far: 2, col: [1.5, 1.5, 3], tag: 'building', sh: [3, 3, 3] }, binpen: { w: 4.2, d: 2, far: 2, col: [2.1, 0.95, 1.2], tag: 'yard', sh: [4, 1.2, 1.8] }, yardlamp: { w: 0.3, d: 0.3, far: 2, col: [0.08, 0.08, 3], tag: 'pole' }, kerb: { w: 2, d: 0.16, far: 1 },
  garage: { w: 2.9, d: 5.6, far: 2, col: [1.45, 2.8, 2.2], tag: 'shed', sh: [2.8, 2.1, 5.4] }, rakushka: { w: 2.7, d: 4.9, far: 2, col: [1.3, 2.35, 1.8], tag: 'shed', sh: [2.5, 1.6, 4.6] }, mushroom: { w: 2.6, d: 2.6, far: 2, col: [0.1, 0.1, 2.2], tag: 'yard', sh: [2.4, 0.2, 2.4, 2.1] }, sandpit: { w: 2.8, d: 2.8, far: 1 }, sovbench: { w: 1.9, d: 0.6, far: 1, col: [0.95, 0.3, 0.46], tag: 'bench', sh: [1.8, 0.08, 0.5, 0.42] }, tyrerow: { w: 2.4, d: 0.3, far: 1 }, cushion: { w: 0.45, d: 0.4, far: 0 }, paper: { w: 0.4, d: 0.3, far: 0 }, podium: { w: 1.2, d: 0.1, far: 1 },
  // append only: published tiles store positions in this list
  stringer: { w: 4.9, d: 0.95, far: 2 }, radio: { w: 0.3, d: 0.12, far: 0 }, kidbike: { w: 1.5, d: 0.5, far: 1 }, hangbulb: { w: 0.4, d: 0.4, far: 1 },
});
export type ItemName = keyof typeof RAW;
export const ITEMS: Record<ItemName, ItemDef> = RAW;
export const ITEM_NAMES = Object.keys(ITEMS) as ItemName[];
