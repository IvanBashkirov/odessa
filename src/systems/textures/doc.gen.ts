// Regenerates the tables of docs/contracts/textures.md:  pnpm exec tsx src/systems/textures/doc.gen.ts   (node only, never imported)
import fs from 'node:fs';
import { walls } from './materials/walls.ts'; import { roofs } from './materials/roofs.ts'; import { ground } from './materials/ground.ts'; import { misc } from './materials/misc.ts';
import { MEANS } from './means.ts';
const src = fs.readFileSync(new URL('./decals.ts', import.meta.url), 'utf8');
const hex = (n: string) => (MEANS[n] ? '#' + MEANS[n].map((x) => x.toString(16).padStart(2, '0')).join('') : '');
const table = (t: string, defs: typeof walls) => `### ${t}\n\n| name | repeatMeters | px | tintable | alpha | mean | what it is |\n|---|---|---|---|---|---|---|\n` + defs.map((d) => `| \`${d.name}\` | ${d.repeat} | ${d.size ?? 512} | ${d.tint ? '**yes**' : 'no'} | ${d.alpha === 'tint' ? 'tint mask' : d.alpha === 'cutout' ? 'cut-out' : d.alpha === 'water' ? 'water' : '–'} | \`${hex(d.name)}\` | ${d.desc} |`).join('\n') + '\n';
const mats = [table('Walls', walls), table('Roofs', roofs), table('Ground', ground), table('Nature and misc', misc)].join('\n');
void src;
const f = new URL('../../../docs/contracts/textures.md', import.meta.url);
let md = fs.readFileSync(f, 'utf8');
md = md.replace(/<!--MATS-->[\s\S]*<!--\/MATS-->/, `<!--MATS-->\n${mats}<!--/MATS-->`);
fs.writeFileSync(f, md);
