// Tint numbers of the layout data → colours.
import { hex, type RGB } from './geo';
import { PAL } from './props';

const BUOY = ['#E2B93B', '#C23B2C', '#F1EDE2'].map(hex); const WHITE: RGB = [250, 248, 242];
export function tint(i: number): RGB {
  if (i >= 1001) return BUOY[(i - 1001) % 3]; if (i >= 50 && i < 60) return PAL.towel[(i - 50) % 9]; if (i >= 40 && i < 50) return PAL.cabin[(i - 40) % 5];
  if (i >= 20 && i < 30) return PAL.canvas[(i - 20) % 8]; if (i >= 10 && i < 20) return PAL.stripe[(i - 10) % 8]; if (i >= 1 && i < 7) return PAL.topchan[i - 1]; return WHITE;
}
/** left out one after the other when settings.density is low */
export const CLUTTER = new Set(['towel', 'mat', 'toys', 'flops', 'foldChair', 'castleHalf', 'bag', 'ring', 'ball', 'airbed', 'castle', 'chalk1', 'chalk2', 'chalk3', 'chalk4', 'bucketfish', 'urnM', 'sprayCloth', 'volleyBench', 'tUrn', 'fishTable', 'rules', 'trainer', 'fountainDrink', 'bikeRack', 'urn', 'tPost']);
