import fs from 'node:fs';
import sharp from 'sharp';
import { loadOsm } from '../../lib/osm.ts';
import { worldToGeo, WORLD_BBOX } from '../../../src/shared/coords.ts';
import type { DistrictIndex } from '../../../src/systems/gazetteer/index-lib.ts';
const COL: Record<string, string> = { historic_center: '#e8a13a', moldavanka: '#c9662f', old_suburb: '#c79a7b', stalinist: '#d8d04a', khrushchyovka: '#7fb3d9', panel: '#4b78b8', private: '#c6e08f', resort: '#f08fb4', port: '#8a6fc4', industrial: '#9a9a9a', modern: '#e05a5a', park: '#4fae5a', village: '#e9e2b4', beach: '#ffd94a', water: '#bfe0f5' };
export async function renderMap(index: DistrictIndex, file: string, b: { s: number; w: number; n: number; e: number } = { s: WORLD_BBOX.south, w: WORLD_BBOX.west, n: WORLD_BBOX.north, e: WORLD_BBOX.east }) {
  const W = 1800, k = W / (b.e - b.w), ky = k / 0.6885, H = Math.round((b.n - b.s) * ky);
  const X = (l: number) => ((l - b.w) * k).toFixed(1), Y = (l: number) => ((b.n - l) * ky).toFixed(1);
  const ring = (r: number[]) => { let s = ''; for (let i = 0; i < r.length; i += 2) { const g = worldToGeo(r[i], r[i + 1]); s += (i ? 'L' : 'M') + X(g.lon) + ' ' + Y(g.lat); } return s + 'Z'; };
  let o = '', lab = '';
  for (const d of index.list) {
    o += `<path d="${ring(d.ring)}${(d.holes ?? []).map(ring).join('')}" fill="${COL[d.kind]}" fill-opacity=".75" fill-rule="evenodd" stroke="#111" stroke-width="1.6"/>`;
    const g = worldToGeo(d.center[0], d.center[1]); if (g.lat > b.s && g.lat < b.n && g.lon > b.w && g.lon < b.e) lab += `<text x="${X(g.lon)}" y="${Y(g.lat)}" font-size="11" font-weight="bold" text-anchor="middle" fill="#000" stroke="#fff" stroke-width="2.5" paint-order="stroke">${d.id}</text>`;
  }
  for (const h of loadOsm('highways') as any[]) { const c = h.tags?.highway; const w = /motorway|trunk|primary|secondary/.test(c) ? 1.3 : /tertiary|residential|unclassified/.test(c) ? .4 : 0; if (!w || !h.geometry) continue; o += `<path d="M${h.geometry.map((p: any) => X(p.lon) + ' ' + Y(p.lat)).join('L')}" fill="none" stroke="#333" stroke-opacity=".6" stroke-width="${w}"/>`; }
  fs.mkdirSync('shots/gazetteer', { recursive: true });
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Arial"><rect width="100%" height="100%" fill="#f0f"/>${o}${lab}</svg>`), { unlimited: true }).png().toFile(file);
}
