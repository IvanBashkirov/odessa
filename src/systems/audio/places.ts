// Fixed sound landmarks in world metres, taken from the OSM footprints (centre, radius).
export const MARKETS: { x: number; z: number; r: number; k: number; from: number; to: number; fish?: boolean }[] = [
  { x: -564, z: 2138, r: 150, k: 1, from: 6, to: 18, fish: true }, { x: -706, z: 2079, r: 60, k: 0.9, from: 6, to: 18 }, { x: -434, z: 2288, r: 50, k: 0.8, from: 6, to: 18 }, // Privoz
  { x: -1275, z: 2, r: 95, k: 0.8, from: 7, to: 18, fish: true }, // Novyi bazar
  { x: -2198, z: 1035, r: 120, k: 0.85, from: 7, to: 15 }, // Starokinnyi
  { x: -7788, z: 5044, r: 620, k: 0.95, from: 5, to: 16 }, // 7th km
  { x: -2128, z: 6216, r: 130, k: 0.75, from: 7, to: 18 }, { x: -942, z: 9788, r: 160, k: 0.7, from: 7, to: 18 }, { x: -1234, z: 10298, r: 140, k: 0.7, from: 7, to: 18 }, { x: 3998, z: -10969, r: 190, k: 0.75, from: 7, to: 18 }, { x: -6973, z: 4680, r: 300, k: 0.5, from: 8, to: 17 }, { x: -2890, z: -534, r: 40, k: 0.6, from: 7, to: 16 }, { x: -471, z: 1125, r: 60, k: 0.4, from: 9, to: 18 },
];
export const PARKS: [number, number, number][] = [ // x, z, r
  [978, 4677, 500], [212, 2412, 150], [-855, 2332, 270], [-673, 4195, 260], [-3505, 2727, 300], [-2844, 604, 300], [1160, 1020, 520], [205, 147, 120], [-1778, 6523, 250], [-55, 3979, 150], [1924, -7229, 380], [2162, 6058, 320], [1547, 4379, 220], [1627, 4756, 200], [1587, 5029, 300], [2063, 5097, 200], [1276, 1823, 180], [1668, 7430, 200], [-1271, 12600, 600], [-5857, -5865, 380], [1168, -6838, 280], [-228, 2468, 140], [-1782, -230, 110], [-331, -15, 45], [380, 3373, 150], [-4849, 4250, 420],
];
export const FOUNTAINS: [number, number, number][] = [ // x, z, loudness
  [-502, 341, 1], [-697, 544, 1], [-330, -20, 1], [120, 299, 0.7], [-390, 497, 0.8], [-438, 495, 0.8], [731, 10455, 0.7], [843, 2199, 1], [1653, 6475, 1.1], [1627, 6433, 0.9], [1435, 5142, 0.8], [1012, 7543, 0.9], [79, 292, 0.9], [115, 54, 0.8], [-423, 632, 0.6], [1863, 1269, 0.8], [3824, -10280, 0.8], [1793, 4529, 0.5], [-700, 729, 0.5], [-4940, 5189, 0.6], [-248, -204, 0.5],
];
export const CATHEDRAL = { x: -763, z: 538, y: 45 };
export const CITY_HALL = { x: 234, z: 271, y: 18 };
export const STATION = { x: -30, z: 2400 };
export const PORT = [{ x: 620, z: -520 }, { x: -350, z: -1250 }, { x: 1150, z: 150 }, { x: -900, z: -2300 }]; // working quays: Karantynna, Khlibna/Neftehavan, Platonivskyi, Peresyp
export const DERYBASIVSKA = { x: -330, z: 455, r: 190 }; // pedestrian stretch at the City Garden
export const BOULEVARD = { x: 44, z: 42, r: 285 }; // the balustrade above the port
export const PASSAGE = { x: -599, z: 447, r: 30 };
export const CABLECAR = { x: 1405, z: 2720, r: 215 }; // Otrada: between the two stations
export const ARCADIA = { x: 1960, z: 6420, r: 280 };
