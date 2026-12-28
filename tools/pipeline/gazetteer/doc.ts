// Assembles docs/ODESSA.md from bible/*.md plus generated tables. Safe to run at any time.
import fs from 'node:fs';
import path from 'node:path';
import { loadOsm } from '../../lib/osm.ts';
const DIR = path.resolve('tools/pipeline/gazetteer/bible');

const esc = (s: string) => s.replace(/\|/g, '/');
async function phrases(): Promise<string> {
  const f = path.resolve('src/systems/gazetteer/phrases.ts'); if (!fs.existsSync(f)) return '';
  const { PHRASES, GROUPS } = await import(f); let o = '', n = 0;
  for (const g of GROUPS) {
    const rows = PHRASES.filter((p: any) => p.group === g.id); if (!rows.length) continue;
    o += `\n### 7.${++n} ${g.title}\n\n${g.note}\n\n| Line | Gloss | Tone |\n|---|---|---|\n` + rows.map((p: any) => `| ${esc(p.text)} | ${esc(p.gloss)} | ${p.tone} |`).join('\n') + '\n';
  }
  console.log('phrases:', PHRASES.length); return o;
}
async function triggers(): Promise<string> {
  const f = path.resolve('src/systems/gazetteer/triggers.ts'); if (!fs.existsSync(f)) return '';
  const { TRIGGERS } = await import(f); console.log('memory triggers:', TRIGGERS.length);
  return '\n| # | Detail | System | Where |\n|---|---|---|---|\n' + TRIGGERS.map((t: any, i: number) => `| ${i + 1} | ${esc(t.what)} | ${t.system.join(', ')} | ${esc(t.where)} |`).join('\n') + '\n';
}
function streets(): string {
  const m = new Map<string, { ru?: string; old: Set<string> }>();
  for (const h of loadOsm('highways')) { const t = h.tags; if (!t?.name) continue; const o = [t.old_name, t['old_name:uk'], t['old_name:ru']].filter(Boolean).flatMap((s) => s!.split(/[;,]/)).map((s) => s.trim()).filter((s) => s && s !== t.name); if (!o.length) continue; const e = m.get(t.name) ?? { old: new Set<string>() }; o.forEach((s) => e.old.add(s)); e.ru ??= t['name:ru']; m.set(t.name, e); }
  const rows = [...m].sort((a, b) => a[0].localeCompare(b[0], 'uk'));
  console.log('renamed streets from OSM:', rows.length);
  return '\n| Current name (sign) | Former name(s) in OSM |\n|---|---|\n' + rows.map(([k, v]) => `| ${esc(k)} | ${esc([...v.old].join('; '))} |`).join('\n') + '\n';
}
export async function buildDoc() {
  let out = '';
  for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith('.md')).sort()) {
    let s = fs.readFileSync(path.join(DIR, f), 'utf8');
    if (s.includes('<!--PHRASES-->')) s = s.replace('<!--PHRASES-->', await phrases());
    if (s.includes('<!--TRIGGERS-->')) s = s.replace('<!--TRIGGERS-->', await triggers());
    if (s.includes('<!--STREETS-->')) s = s.replace('<!--STREETS-->', streets());
    out += s.trimEnd() + '\n\n';
  }
  fs.writeFileSync('docs/ODESSA.md', out); console.log(`docs/ODESSA.md ${(out.length / 1000).toFixed(0)}k chars, ${out.split('\n').length} lines`);
}
