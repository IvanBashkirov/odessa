// Names → indices of the painted texture-array layers. Bark layers first (tileable, alpha = height), then leaf cards (alpha = coverage).
export const BARK = ['plane', 'acacia', 'smooth', 'poplar', 'birch', 'pine', 'cherry', 'walnut', 'soil'] as const;
export const LEAF = [
  'plane', 'plane2', 'acacia', 'acacia2', 'chestnut', 'linden', 'sophora', 'maple', 'poplar', 'silverPoplar', 'willow', 'birch',
  'pine', 'umbrellaPine', 'thuja', 'spruce', 'apricot', 'cherry', 'walnut', 'mulberry', 'tamarisk', 'oak',
  'lilac', 'privet', 'scrub', 'undergrowth', 'reed', 'rose', 'ivy', 'grape', 'canna', 'petunia', 'marigold', 'salvia', 'grass', 'grassDry', 'oleaster',
] as const;
export type BarkName = (typeof BARK)[number];
export type LeafName = (typeof LEAF)[number];
export const barkLayer = (n: BarkName) => BARK.indexOf(n);
export const leafLayer = (n: LeafName) => BARK.length + LEAF.indexOf(n);
export const LAYERS = BARK.length + LEAF.length;
export const LAYER_SIZE = 512;
