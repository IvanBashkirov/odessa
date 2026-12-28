// Ground-cover classes — shared by the pipeline and the runtime. Order = index in the data files; append only.
export interface CoverClass {
  name: string;
  /** texture library name + fallbacks */
  tex: string[];
  /** mean colour (sRGB) the layer is normalised to; also used for the far colour map */
  color: number;
  /** metres per texture repeat multiplier (1 = library's repeatMeters) */
  scale?: number;
  rough?: number;
}
export const COVER: CoverClass[] = [
  { name: 'seabed', tex: ['sand_wet', 'sand'], color: 0xb5a57c, rough: 0.95 },
  { name: 'sand', tex: ['sand'], color: 0xdfca9a, rough: 0.95 },
  { name: 'sand_wet', tex: ['sand_wet', 'sand'], color: 0xb79f70, rough: 0.6 },
  { name: 'clay_cliff', tex: ['clay_cliff', 'dirt'], color: 0xc2a273, rough: 0.95 },
  { name: 'steppe', tex: ['dry_grass', 'grass'], color: 0xb2a26e, rough: 0.95 },
  { name: 'lawn', tex: ['grass'], color: 0x868a55, rough: 0.92 },
  { name: 'forest', tex: ['dry_grass', 'dirt'], color: 0x7a7048, rough: 0.95 },
  { name: 'earth', tex: ['dirt'], color: 0xb09b76, rough: 0.95 },
  { name: 'garden', tex: ['dirt', 'grass'], color: 0x958659, rough: 0.95 },
  { name: 'concrete', tex: ['concrete'], color: 0xaca698, rough: 0.88 },
  { name: 'ballast', tex: ['gravel_ballast', 'dirt'], color: 0x8b8279, rough: 0.95 },
  { name: 'cemetery', tex: ['grass', 'dry_grass'], color: 0x868455, rough: 0.95 },
  { name: 'farmland', tex: ['dirt', 'dry_grass'], color: 0xb09f69, rough: 0.95 },
  { name: 'salt_mud', tex: ['sand_wet', 'dirt'], color: 0xb0a48f, rough: 0.7 },
  { name: 'construction', tex: ['dirt'], color: 0xb39d79, rough: 0.95 },
  { name: 'meadow', tex: ['dry_grass', 'grass'], color: 0x999163, rough: 0.95 },
  { name: 'rock', tex: ['pebbles', 'concrete'], color: 0xb0a283, rough: 0.9 },
  { name: 'lawn_mown', tex: ['grass'], color: 0x7d8750, rough: 0.92 },
  // open ground between apartment blocks: the shader mixes `earth` and `meadow` by tWorn(); this row only colours the far map
  { name: 'yard', tex: ['dirt'], color: 0xa4966c, rough: 0.95 },
  { name: 'yard_paved', tex: ['asphalt_patched', 'asphalt'], color: 0x8d8a83, rough: 0.9 },
];
export const COVER_NAMES = Object.fromEntries(COVER.map((c, i) => [c.name, i])) as Record<string, number>;
