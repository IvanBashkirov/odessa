// Nobody meets his double: two people near each other never share a body, a face or an outfit. The change is a pure function of (person, number of the try), so the same clash is always solved the same way.
import type { CharacterSpec, Wear } from '@/systems/characters/api';
import { pick, rngFor, type Rng } from '@/shared/rng';
import { clamp } from './util';

const TOP = /^(tshirt|polo|shirt|blouse|tank|croptop|longsleeve|hoodie|sailor(?!cap)|dress|sundress|robe|tracktop|suitjacket|blazer|leatherjacket|swimsuit|bikinitop|chefjacket|wedding|vest_hivis)/;
const BOTTOM = /^(jeans|trousers|linen|shorts|skirt|trackpants|swimshorts|briefs)/;
const HEAD = /^(cap|sunglasses|glasses|flatcap|panama|strawhat|sunhat|headscarf|babushkascarf|sailorcap|peakedcap|beret)$/;
/** what these wear is their work: the cut and the colour stay */
const UNIFORM = /^(police|sailor|waiter|chef|janitor|worker|bride|groom|tram_driver)$/;
const q = (v: number) => Math.round(clamp(v, 0, 1) * 5) / 5;
/** what the eye compares: the mesh, and the outfit with its colours */
export interface Look { mesh: string; cut: string; top: number; bottom: number }
const memo = new WeakMap<CharacterSpec, Look>();
export function lookOf(s: CharacterSpec): Look {
  let l = memo.get(s); if (l) return l; const h = s.shape, t = s.wear.filter((w) => TOP.test(w.part)), b = s.wear.find((w) => BOTTOM.test(w.part));
  l = { mesh: [s.sex, s.age, [...s.wear, ...s.props].map((w) => w.part).join(','), q(h.fat), q(h.belly), q(h.muscle), q(h.bust), q(h.hips)].join('|'), cut: [s.sex, s.age, t.map((w) => w.part).join(), b?.part ?? '', s.wear.filter((w) => HEAD.test(w.part)).map((w) => w.part).sort().join()].join('|'), top: t[t.length - 1]?.color ?? 0, bottom: b?.color ?? 0 };
  memo.set(s, l); return l;
}
const apart = (a: number, b: number) => Math.max(Math.abs((a >> 16) - (b >> 16)), Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)), Math.abs((a & 255) - (b & 255)));
export const sameOutfit = (a: Look, b: Look) => a.cut === b.cut && apart(a.top, b.top) < 46 && apart(a.bottom, b.bottom) < 46;
export const same = (a: Look, b: Look) => a.mesh === b.mesh || (a.cut === b.cut && apart(a.top, b.top) < 46 && apart(a.bottom, b.bottom) < 46);

const HM = ['short', 'side', 'messy', 'curly', 'undercut', 'buzz', 'swept'], HF = ['bob', 'shoulder', 'long', 'bun', 'ponytail', 'braid', 'pixie', 'lowbun'], HO = ['perm', 'lowbun', 'bun', 'bob'], HG = ['pigtails', 'ponytail', 'bob', 'braid'], HB = ['short', 'messy', 'curly', 'side'], HU = ['balding', 'side', 'short', 'buzz'];
const HAIR = [0x2a1f1a, 0x43301f, 0x57402b, 0x6b4e33, 0x8a6a45, 0xa98757, 0x1d1919, 0x5a3524], GREY = [0xc9c5bd, 0xb3aea6, 0xd9d5cb, 0x9a958d];
const TOPS = [0xece7dc, 0xe4d8bf, 0x9dbccb, 0x27344c, 0x77794f, 0xb8674a, 0xc9a040, 0x3f7a78, 0xc98a8c, 0xa9c4ae, 0x3d5c92, 0xa93a34, 0xa894b8, 0x3b3c40], LEGS = [0xc9b48c, 0x9a8c69, 0x27344c, 0x3b3c40, 0x77794f, 0xd8cbb0, 0x8b8b88], JEANS = [0x54708f, 0x33455f, 0x8ba3b8], SWIM = [0xa93a34, 0x232327, 0x3f7a78, 0xece7dc, 0xd47c66, 0x27344c, 0xc9a040, 0x3d5c92, 0x6e2f38];
/** the n-th cousin of a person: same trade, same age, another human being. Meshes come from a small set per look (the crowd shares them), colours are free */
export function cousin(s: CharacterSpec, n: number, salt: number): CharacterSpec {
  const g = rngFor('cousin', s.archetype, s.sex, n), c = rngFor('cousincol', s.archetype, n, salt), uni = UNIFORM.test(s.archetype), kid = s.age === 'child', old = s.age === 'elder';
  let wear: Wear[] = s.wear.map((w) => ({ ...w })); const has = (re: RegExp) => wear.some((w) => re.test(w.part)), drop = (re: RegExp) => { wear = wear.filter((w) => !re.test(w.part)); };
  const cut = 'hair_' + pick(g, s.sex === 'f' ? (kid ? HG : old ? HO : HF) : kid ? HB : old || s.archetype === 'uncle' ? HU : s.archetype === 'gopnik' ? ['buzz', 'short'] : HM), hi = wear.findIndex((w) => w.part.startsWith('hair_') && !/beard|goatee|moustache/.test(w.part)); if (hi >= 0) wear[hi] = { ...wear[hi], part: cut };
  if (s.sex === 'm' && !kid) { drop(/^hair_(beard|goatee|moustache)$/); const u = g(); if (u < (uni ? 0.25 : 0.45)) wear.push({ part: uni || u < 0.18 ? 'hair_moustache' : u < 0.32 ? 'hair_beard' : 'hair_goatee' }); }
  if (s.archetype === 'police' || s.archetype === 'sailor') accessory(wear, s.archetype, n, g);
  else if (!uni && !kid && s.archetype !== 'beachgoer') { if (has(/^sunglasses$/)) drop(/^sunglasses$/); else if (!has(/^glasses$/) && g() < 0.5) wear.push({ part: old ? 'glasses' : 'sunglasses' }); if (!old && !has(/^(headscarf|flatcap)$/)) { drop(/^(cap|panama|strawhat|sunhat)$/); if (g() < 0.35) wear.push(s.sex === 'f' ? { part: g() < 0.5 ? 'strawhat' : 'sunhat', color: 0xd9bd7e, color2: pick(c, [0xece7dc, 0x27344c, 0xa93a34]), pattern: 'straw' } : { part: g() < 0.6 ? 'cap' : 'panama', color: pick(c, [0x27344c, 0xe4d8bf, 0x232327, 0xa93a34]), color2: 0xece7dc }); } }
  if (kid) { drop(/^(cap|sunglasses|glasses|panama)$/); if (n % 4 === 1) wear.push({ part: 'cap', color: pick(c, SWIM), color2: 0xece7dc }); else if (n % 4 === 3) wear.push({ part: s.sex === 'f' ? 'strawhat' : 'panama', color: 0xe4d8bf, color2: 0xa93a34 }); if (s.archetype === 'schoolchild' && n % 2) drop(/^waistcoat$/); }
  if (/^(waiter|worker|janitor|chef)$/.test(s.archetype)) { drop(/^(glasses|sunglasses)$/); if (n % 3 === 1) wear.push({ part: 'glasses' }); if (s.archetype === 'worker' || s.archetype === 'janitor') { if (n % 4 > 1) drop(/^cap$/); for (const w of wear) if (w.part === 'trousers') w.color = pick(c, [0x27344c, 0x3b3c40, 0x5d6f4c, 0x9a8c69, 0x54708f]); } if (s.archetype === 'waiter') for (const w of wear) if (w.part === 'shirt_rolled') w.color = pick(c, [0xece7dc, 0x232327, 0x6e2f38, 0x9dbccb]); }
  const suit = s.archetype === 'businessman' || s.archetype === 'intellectual' ? pick(c, s.archetype === 'businessman' ? [0x27344c, 0x3b3c40, 0x5b6472, 0x8d8271, 0x232327] : [0xd8cbb0, 0xb9ab8c, 0x8b8b88, 0xe4d8bf, 0x77794f]) : 0; if (suit) { for (const w of wear) if (/^(suitjacket|trousers|linen)$/.test(w.part)) w.color = w.color2 = suit; if (n % 3 === 2) drop(/^suitjacket$/); }
  if (s.archetype === 'fishmonger' && n % 3 === 0) wear = wear.map((w) => (w.part === 'sailor_long' ? { part: n % 2 ? 'tshirt' : 'shirt_rolled', color: 0 } : w));
  if (s.archetype === 'beachgoer') { // little cloth, so the hat, the glasses and the cut tell them apart
    drop(/^(sunhat|panama|sunglasses|strawhat|cap)$/); const u = n % 5; if (u === 1) wear.push(s.sex === 'f' ? { part: 'sunhat', color: 0xd9bd7e, color2: 0xa93a34, pattern: 'straw' } : { part: 'panama', color: 0xece7dc, color2: 0xece7dc }); if (u === 2 || u === 4) wear.push({ part: 'sunglasses', color: 0x232327 }); if (u > 2) wear.push({ part: s.sex === 'f' ? 'strawhat' : 'cap', color: s.sex === 'f' ? 0xd9bd7e : pick(c, SWIM), color2: 0xece7dc });
    if (g() < 0.5) { const one = wear.findIndex((w) => w.part === 'swimsuit'), two = wear.findIndex((w) => w.part === 'bikinitop'); if (one >= 0) wear.splice(one, 1, { part: 'bikinitop', color: 0 }, { part: 'briefs', color: 0 }); else if (two >= 0) { drop(/^(bikinitop|briefs)$/); wear.push({ part: 'swimsuit', color: 0, color2: 0xece7dc, pattern: 'dots' }); } else { const b = wear.find((w) => /^(briefs|swimshorts)$/.test(w.part)); if (b) { b.part = b.part === 'briefs' ? 'swimshorts' : 'briefs'; b.pattern = undefined; } } }
  }
  if (!uni) for (const w of wear) {
    if (w.part === 'tracktop' || w.part === 'trackpants') continue; // a tracksuit is a set
    if (w.part === 'sailor_long' || (w.part === 'tank' && w.pattern === 'sailor')) continue;
    const swim = /^(swimsuit|bikinitop|swimshorts|briefs)$/.test(w.part); if (/^(suitjacket|blazer|leatherjacket)$/.test(w.part)) continue;
    if (TOP.test(w.part) || swim) { const a = pick(c, swim ? SWIM : TOPS); w.color = a; if (w.pattern && w.pattern !== 'plain' && w.pattern !== 'denim') w.color2 = pick(c, [0xece7dc, 0xefe2d2, 0x27344c, 0xb65a55, 0x5f7fa0]); else if (w.color2 !== undefined) w.color2 = a; }
    else if (/^jeans/.test(w.part)) w.color = pick(c, JEANS); else if (BOTTOM.test(w.part) && !suit && !wear.some((k) => k.part === 'suitjacket' || k.part === 'blazer')) { const a = pick(c, LEGS); w.color = a; if (!w.pattern || w.pattern === 'plain') w.color2 = a; }
  }
  if (wear.some((w) => w.part === 'bikinitop')) { const a = wear.find((w) => w.part === 'bikinitop')!.color; for (const w of wear) if (w.part === 'briefs') w.color = w.color2 = a; }
  if (s.archetype === 'gopnik') { const [a, b] = pick(c, [[0x232327, 0xece7dc], [0x27344c, 0xece7dc], [0x7a2b2e, 0xece7dc], [0x34503f, 0xece7dc], [0x3b3c40, 0xc9a040]]); for (const w of wear) if (/^track/.test(w.part)) { w.color = a; w.color2 = b; } }
  const h = s.shape, j = (v: number, k: number, hi2 = 1) => clamp(v + (Math.floor(g() * 3) - 1) * k, 0, hi2), lean = !/uncle|matron|babushka|market_seller|butcher/.test(s.archetype);
  const shape = { fat: j(h.fat, 0.2, lean ? 0.5 : 1), belly: j(h.belly, 0.2, lean ? 0.5 : 1), muscle: s.sex === 'm' && !kid ? j(h.muscle, 0.2) : h.muscle, bust: s.sex === 'f' && !kid ? j(h.bust, 0.2) : h.bust, hips: s.sex === 'f' && !kid ? j(h.hips, 0.2) : h.hips };
  const seen = new Set<string>(); wear = wear.filter((w) => !seen.has(w.part) && seen.add(w.part));
  return { ...s, wear, shape, hair: pick(c, old || (s.age === 'adult' && c() < 0.12) ? GREY : HAIR), height: +(s.height * (0.96 + 0.08 * c())).toFixed(3) };
}
/** uniforms are the same on purpose: the head tells them apart */
function accessory(wear: Wear[], arch: string, n: number, g: Rng) {
  const cut = (p: string) => { const i = wear.findIndex((w) => w.part === p); if (i >= 0) wear.splice(i, 1); }; cut('sunglasses'); cut('glasses');
  if (arch === 'police') { cut('cap'); if (n % 3 !== 1) wear.push({ part: 'cap', color: 0x262e40, color2: 0xb8b6b0 }); if (n % 3 === 2) wear.push({ part: 'sunglasses', color: 0x232327 }); if (n % 6 > 2) wear.push({ part: 'glasses' }); return; }
  cut('sailorcap'); if (n % 2) wear.push({ part: 'sailorcap', color: 0xece7dc, color2: 0x27344c }); const b = wear.findIndex((w) => w.part === 'sailorblouse' || w.part === 'sailor_long'); if (b >= 0) wear[b] = n % 4 > 1 ? { part: 'sailor_long', color: 0xece7dc, color2: 0x27344c, pattern: 'sailor' } : { part: 'sailorblouse', color: 0xece7dc, color2: 0x33507e };
  const t = wear.find((w) => w.part === 'trousers'); if (t) t.color = g() < 0.5 ? 0x27344c : 0xece7dc;
}
