// Names of the drawings in the infra art atlas (atlas.ts draws them; the pipeline refers to them by index).
export const SIGNS = [
  'ped', 'giveway', 'stop', 'main', 'oneway', 'noentry', 'sp5', 'sp10', 'sp20', 'sp30', 'sp40', 'sp50', 'sp60', 'sp70', 'sp90', 'sp110',
  'tram', 'bus', 'trolley', 'railx', 'railwarn', 'railwarn2', 'nopark', 'nostop', 'parking', 'children', 'deadend', 'roundabout',
  'hump', 'tramwarn', 'signalwarn', 'busonly', 'bikelane', 'plateA', 'plateT', 'house',
] as const;
export const N_BB = 14, N_CL = 12, N_TU = 6, N_BAN = 5;
export const ART: Record<string, number> = {};
SIGNS.forEach((s, i) => (ART[s] = i));
export const ART_BB = 100, ART_CL = 130, ART_TU = 150, ART_BAN = 160, ART_NAME = 200, ART_NOTE = 170, N_NOTE = 8;
