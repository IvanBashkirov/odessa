// Node access to the district partition for other pipelines:
//   import { districtAt } from '../gazetteer/lib.ts';   districtAt(x, z)?.kind
import fs from 'node:fs';
import path from 'node:path';
import { DistrictIndex, type District } from '../../../src/systems/gazetteer/index-lib.ts';
export type { District, StyleHints, DistrictKind } from '../../../src/systems/gazetteer/index-lib.ts';
const FILE = path.resolve('public/data/districts.json');
let index: DistrictIndex | null = null;
export function loadDistricts(): DistrictIndex {
  if (!index) index = new DistrictIndex(JSON.parse(fs.readFileSync(FILE, 'utf8')));
  return index;
}
export function districtAt(x: number, z: number): District | undefined { return loadDistricts().at(x, z); }
