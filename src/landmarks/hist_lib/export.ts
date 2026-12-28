// Spots for living things around the historic houses:  pnpm -s exec tsx src/landmarks/hist_lib/export.ts  → public/data/landmarks/hist.json
import fs from 'node:fs';
import { Frame } from '../../systems/landmarks/kit/frame.ts';
import { toJson as market } from '../novyi-rynok/layout.ts';
const r = (v: number) => +v.toFixed(2), W = new Frame(0, 0, 0, 180);
const F: Record<string, Frame> = { kirche: new Frame(-1298, 0, 564, 50.2), philharmonic: new Frame(169.2, 0, 813.3, 5.6), university: new Frame(-742.75, 0, 69.6, 138.35), archaeology: new Frame(212.7, 0, 328.2, 274), brodska: new Frame(74.45, 0, 929.75, 186), world: W, lh: new Frame(504.6, 0, 12295.3, 338.2), film: new Frame(1224.7, 0, 3154.8, 240.5), gate: new Frame(1265.7, 0, 3244, 232.8), filatov: new Frame(1575.05, 0, 3744, 251.8), circus: new Frame(-1176.4, 0, 132.6, 228.2), musical: new Frame(809.25, 0, 2195.8, 95.6), arch: new Frame(1592.4, 0, 4081, 72.8), rynok: new Frame(-1226.4, 0, 91.9, 138.7), dorm: new Frame(-726, 0, 1412.05, 275.65), greek: new Frame(-228.6, 0, 1304.45, 275.65) };
/** x, z in the frame; turn = 0 looks away from the building, 180 at it */
const at = (f: string, x: number, z: number, turn = 0) => { const p = F[f].toWorld(x, z); return { x: r(p.x), z: r(p.z), heading: r((F[f].heading + turn + 720) % 360) }; };
const w = (x: number, z: number, heading: number) => ({ x, z, heading });
const row = (n: number, x0: number, x1: number, fn: (x: number, i: number) => object) => Array.from({ length: n }, (_, i) => fn(x0 + ((x1 - x0) * i) / (n - 1), i));
const at0 = (f: string) => at(f, 0, 0);
const out = {
  // middle of the main facade at the pavement; heading = the way it faces. Keep the view from there open.
  front: { kirche: at('kirche', 0, 17), philharmonic: at0('philharmonic'), 'falz-fein': w(-408.2, -193.9, 315), 'flat-house': w(-178.6, -111.4, 59), university: at0('university'), archaeology: at0('archaeology'), 'shah-palace': w(-453.9, -279.6, 180), 'brodska-synagogue': at0('brodska'),
    chornomorets: w(1107.9, 955.4, 180), bristol: w(143.3, 751.5, 276.5), 'main-synagogue': w(-112, 1106.2, 4.7), 'uspenskyi-monastery': w(268.1, 12089.5, 344.4), 'russov-house': w(-709.6, 360.8, 201.2), 'libman-house': w(-656, 366.7, 136), 'fine-arts': w(-954.2, -583.7, 229.5),
    'fontan-lighthouse': w(504.6, 12295.3, 338.2), 'dormition-cathedral': at0('dorm'), 'greek-church': at0('greek'), 'film-studio': at0('film'), filatov: at0('filatov'), circus: at0('circus'), 'musical-comedy': at0('musical'), champagne: at0('arch'), 'novyi-rynok': at0('rynok') },
  photo: [
    { id: 'kirche', place: 'st_paul_s_lutheran_church', ...w(-1262, 541, 237), pitch: 22, fov: 70 },
    { id: 'philharmonic', place: 'philharmonic_new_exchange', ...w(158, 794.5, 163), pitch: 17, fov: 78 },
    { id: 'atlantes', place: 'falz_fein_house_with_atlantes', ...w(-416, -202.5, 141), pitch: 18, fov: 62, photographer: w(-411.6, -198.4, 141), pose: w(-409.4, -194.9, 315) },
    { id: 'flat-house', place: 'the_flat_house', ...w(-163.6, -102, 296), pitch: 14, fov: 72, flat: true, radius: 1.6 },
    { id: 'university', place: 'mechnikov_university', ...w(-727, 86, 307), pitch: 17, fov: 80 },
    { id: 'archaeology', place: 'archaeological_museum', ...w(184, 334.5, 76), pitch: 11, fov: 64 },
    { id: 'laocoon', place: 'laocoo_n', ...w(187.2, 328, 94), pitch: 12, fov: 50 },
    { id: 'shah-palace', place: 'shah_s_palace', ...w(-437, -258.5, 332), pitch: 14, fov: 66 },
    { id: 'brodska', place: 'brodska_synagogue', ...w(88, 952.5, 329), pitch: 17, fov: 78 },
    { id: 'stadium', place: 'chornomorets_stadium', ...w(1118, 996, 352), pitch: 9, fov: 78 },
    { id: 'stadium-pitch', place: 'chornomorets_stadium', ...w(1101, 910, 336), pitch: 4, fov: 88 },
    { id: 'bristol', place: 'hotel_bristol', ...w(125, 749, 92), pitch: 17, fov: 78, road: true },
    { id: 'main-synagogue', place: 'main_synagogue_or_sameach', ...w(-116.5, 1091.2, 169), pitch: 20, fov: 92, road: true },
    { id: 'monastery', place: 'dormition_monastery_16th_station', ...w(262, 12066.5, 166), pitch: 27, fov: 84, road: true },
    { id: 'russov', place: 'russov_house', ...w(-712, 379, 18), pitch: 22, fov: 80, road: true },
    { id: 'soborna-corner', place: 'libman_house', ...w(-686, 396, 354), pitch: 16, fov: 92 },
    { id: 'fine-arts', place: 'fine_arts_museum', ...w(-971.5, -569.5, 51), pitch: 13, fov: 84 },
    { id: 'fontan-lighthouse', place: 'velykyi_fontan_lighthouse', ...at('lh', 9, 34, 194), pitch: 24, fov: 66 },
    { id: 'dormition-cathedral', place: 'dormition_cathedral', ...w(-748, 1392, 118), pitch: 24, fov: 92, road: true },
    { id: 'greek-church', place: 'holy_trinity_greek_church', ...w(-250, 1322, 50), pitch: 22, fov: 88, road: true },
    { id: 'film-studio', place: 'odesa_film_studio', ...w(1249, 3246.5, 82), pitch: 4, fov: 60, road: true },
    { id: 'filatov', place: 'filatov_eye_institute', ...w(1549, 3753, 66), pitch: 14, fov: 80 },
    { id: 'circus', place: 'odesa_circus', ...w(-1196, 148, 52), pitch: 18, fov: 80 },
    { id: 'musical-comedy', place: 'musical_comedy_theatre', ...w(845, 2164, 230), pitch: 14, fov: 84 },
    { id: 'champagne', place: 'champagne_factory', ...w(1609, 4073, 245), pitch: 8, fov: 70, road: true },
    { id: 'novyi-rynok', place: 'new_market', ...w(-1213.5, 111, 330), pitch: 14, fov: 88, road: true },
  ],
  buskers: [{ id: 'philharmonic-loggia', place: 'philharmonic_new_exchange', ...at('philharmonic', 6.6, -3.2), roof: true, listeners: row(4, 4.2, 9.2, (x) => at('philharmonic', x, -0.9, 180)) }],
  sit: [
    ...row(4, -1.2, 2.5, (x, i) => ({ id: 'philharmonic-steps-' + i, on: 'step', ...at('philharmonic', x, -1.4) })),
    ...row(4, -4.6, 4.4, (x, i) => ({ id: 'archaeology-steps-' + i, on: 'step', ...at('archaeology', x, 2.0) })),
    ...row(2, -1.7, 1.7, (x, i) => ({ id: 'university-steps-' + i, on: 'step', ...at('university', x, 2.1) })),
    { id: 'laocoon-kerb', on: 'kerb', height: 0.34, ...w(190.2, 329.3, 235) },
  ],
  stand: [...row(3, -4, 4, (x, i) => ({ id: 'students-' + i, kind: 'students', ...at('university', x, 4.6, i * 110) })), { id: 'atlantes-guide', kind: 'guide', ...w(-411.2, -196.6, 320) }],
  benches: [{ id: 'kirche-1', ...at('kirche', -9, 22) }, { id: 'kirche-2', ...at('kirche', 9, 22) }, { id: 'filatov-1', ...at('filatov', -7.6, 8.6) }, { id: 'filatov-2', ...at('filatov', 7.6, 8.6) }],
  pigeons: [{ id: 'archaeology', ...at('archaeology', 9, 6), r: 3.5 }, { id: 'kirche', ...at('kirche', 0, 23), r: 4 }, { id: 'philharmonic', ...at('philharmonic', -9, 4.5), r: 3 }, { id: 'musical-comedy', ...at('musical', 10, 11), r: 4 }, { id: 'novyi-rynok', ...at('rynok', -2, -24), r: 3 }],
  /** New Market: the shape of privoz-stalls.json v3 */ market: market(),
};
fs.writeFileSync('public/data/landmarks/hist.json', JSON.stringify(out));
