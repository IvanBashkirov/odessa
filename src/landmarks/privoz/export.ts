// pnpm exec tsx src/landmarks/privoz/export.ts   → public/data/landmarks/privoz-stalls.json
import fs from 'node:fs';
import { buildLayout, toJson } from './layout';
const L = buildLayout(); const j = toJson(L); fs.mkdirSync('public/data/landmarks', { recursive: true }); fs.writeFileSync('public/data/landmarks/privoz-stalls.json', JSON.stringify(j));
const c: Record<string, number> = {}; for (const s of L.stalls) { c[s.area] = (c[s.area] ?? 0) + 1; c['·' + s.kind] = (c['·' + s.kind] ?? 0) + 1; } console.log(L.stalls.length, c);
