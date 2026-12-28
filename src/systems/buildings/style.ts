// Per-building look: palette, storey grid, window type. Shared by all LODs, so a building never changes when you approach it.
import type { Family } from './format';
import type { Bldg } from './bldg';
import { rngOf } from './bldg';
import { hex, mixc, mul, type LayerName, type RGB } from './kit/buf';
import { pick, weighted, type Rng } from '@/shared/rng';

/** window styles understood by the pane shader (materials.ts) */
export const WIN = { none: 0, casement: 1, soviet: 2, pvc: 3, industrial: 4, modern: 5, shop: 6, glazing: 7, door: 8, cottage: 9, stair: 10, curtain: 11 } as const;

export interface Style {
  wall: RGB; wall2: RGB; trim: RGB; plinthC: RGB; roof: RGB; iron: RGB; door: RGB;
  wallTex: LayerName; groundTex: LayerName; plinthTex: LayerName; roofTex: LayerName;
  /** 0..1 dirt, streaks */ worn: number;
  plinth: number; /** ground storey height */ h0: number; hs: number; attic: number;
  /** preferred bay width */ bay: number; winW: number; winH: number; sill: number; win: number;
  /** ornament richness 0..1 */ rich: number; /** family specific variant */ variant: number;
  eave: number; // roof overhang
  frameWhite: number; // share of white (vs brown) frames
}

const P = {
  hist: ['#D9B26A', '#E6CF8E', '#EFE4C8', '#D8A48E', '#DFC08A', '#E8DCC0', '#C9A58F', '#F3EEE2', '#D9B87E', '#BFC7A9', '#E3C49A', '#CFC4A8', '#D8BFA2', '#EADBB4', '#B4BFC4', '#E1CDA0', '#C79A8C', '#EBE2CC', '#B9CCC4'].map(hex),
  trim: ['#F3EEE2', '#E9E2D0', '#F0E9D8'].map(hex),
  mold: ['#E8DCC0', '#D8C9A3', '#EFE4C8', '#D9B97E', '#E3CF98', '#CDD0BC', '#B7C1C5', '#DDBBA4', '#F0EADB', '#E0D2B4', '#CDBB93'].map(hex),
  stal: ['#E3CE9C', '#D9B26A', '#EFE4C8', '#D8BFA2', '#CDBB93', '#D9A08B', '#CFCBB9'].map(hex),
  house: ['#F1EBDD', '#E8DCC0', '#E6CF8E', '#D9CDB4', '#C9D2C0', '#D8C9A3', '#E9D3BE', '#B9C9D2', '#D9B99A', '#EDE6D2', '#C7BFAF'].map(hex),
  modern: ['#F0ECE2', '#E3DCCB', '#D9C7A6', '#C9CBCB', '#E8D6B8', '#D8A27C', '#B9A48C', '#EDE9E0'].map(hex),
  tin: ['#8E4B3A', '#A7604B', '#8C9196', '#5F7F6A', '#8E4B3A', '#8C9196', '#9A5543', '#7E8488'].map(hex),
  slate: ['#D9D6CC', '#C9C7BE', '#D2CEC2', '#C4BFB4'].map(hex),
  tile: ['#C87A5A', '#B56A4C', '#C98C6A'].map(hex),
  door: ['#5B3A29', '#6B4630', '#4A5A4A', '#3E4B57', '#7A4A33', '#4B3428'].map(hex),
  metalDoor: ['#4A4F52', '#5C4A3E', '#3F4A44', '#6E6A60', '#53606B'].map(hex),
  garage: ['#5F7F6A', '#8E4B3A', '#6E7F8C', '#8C8A80', '#A7603F', '#4F6B58', '#7E8488', '#B0AA9A'].map(hex),
  shed: ['#B9B4A6', '#A79C88', '#9AA39A', '#C7BC9F'].map(hex),
};
const white = hex('#F3EEE2');
const jitter = (c: RGB, r: Rng, a = 0.05): RGB => { const k = 1 + (r() - 0.5) * 2 * a, w = (r() - 0.5) * a; return [Math.min(1, c[0] * (k + w)), Math.min(1, c[1] * k), Math.min(1, c[2] * (k - w))]; };

export function parseColour(c?: string): RGB | null {
  if (!c) return null;
  const named: Record<string, string> = { white: '#F0ECE2', brown: '#8A6248', grey: '#A8A59C', gray: '#A8A59C', blue: '#6F93B4', lightgreen: '#B4CBA0', green: '#6F8F70', yellow: '#E0C070', black: '#2A2A2C', lightblue: '#A5C4D6', red: '#A5483A', gold: '#D2A648', beige: '#E4D8BC', orange: '#D08A50', pink: '#D9A7A0' };
  const s = named[c] ?? (c[0] === '#' ? c : '#' + c); return /^#[0-9a-fA-F]{6}$/.test(s) ? hex(s) : null;
}

export function styleOf(b: Bldg): Style {
  const r = rngOf(b, 1); const F: Family = b.fam; const L = b.L;
  // neighbours differ: position decides the palette slot, the id only jitters it
  const slot = Math.abs(Math.floor(b.seed / 7)) ;
  const pal = (a: RGB[]) => jitter(a[slot % a.length], r);
  const s: Style = {
    wall: white, wall2: white, trim: pick(r, P.trim), plinthC: hex('#A39C8E'), roof: pick(r, P.tin), iron: hex('#22302B'), door: pick(r, P.door),
    wallTex: 'plaster', groundTex: 'plaster', plinthTex: 'concrete', roofTex: 'roof_tin', worn: 0.35 + r() * 0.4,
    plinth: 0.6, h0: 4.2, hs: 4.2, attic: 0.7, bay: 3, winW: 1.1, winH: 2.2, sill: 0.8, win: WIN.casement, rich: 0.5, variant: Math.floor(r() * 1000), eave: 0.35, frameWhite: 0.8,
  };
  switch (F) {
    case 'historic': {
      s.wall = pal(P.hist); s.rich = Math.min(1, (L >= 3 ? 0.4 : 0.15) + r() * 0.65); s.plinth = 0.55; s.attic = 0.75; s.bay = 2.5 + r() * 0.7; s.winW = 1.05 + r() * 0.15; s.winH = L >= 2 ? 2.25 : 2.0; s.sill = 0.75;
      s.groundTex = s.rich > 0.35 && r() < 0.6 ? 'stone_rusticated' : 'plaster'; s.wallTex = r() < 0.3 ? 'plaster_worn' : 'plaster'; if (s.groundTex === 'plaster') s.groundTex = s.wallTex;
      s.wall2 = r() < 0.7 ? s.wall : mixc(s.wall, white, 0.5); s.plinthC = pick(r, [hex('#B5AD9E'), hex('#C2B79F'), hex('#A09C95'), hex('#CDBB93')]); if (r() < 0.45) { s.plinthTex = 'limestone_blocks'; s.plinthC = hex('#D9D0BE'); }; s.frameWhite = r() < 0.6 ? 0.92 : 0.35;
      if (r() < 0.07) { s.wallTex = 'brick_red'; s.wall = hex('#E2C8B8'); s.groundTex = 'brick_red'; }
      break;
    }
    case 'moldavanka': {
      const t = r(); s.wall = pal(P.mold); s.wallTex = t < 0.3 ? 'plaster_worn' : t < 0.62 ? 'whitewash' : t < 0.75 ? 'limestone_blocks' : 'plaster'; if (s.wallTex === 'limestone_blocks') s.wall = [1, 1, 1]; s.groundTex = s.wallTex; s.wall2 = s.wall; s.worn = 0.6 + r() * 0.4; s.rich = r() * 0.4;
      s.plinth = 0.3; s.attic = 0.35; s.bay = 2.5; s.winW = 1.0; s.winH = 1.65; s.sill = 0.8; s.roofTex = r() < 0.5 ? 'roof_slate_wavy' : 'roof_tin'; if (s.roofTex === 'roof_slate_wavy') s.roof = pick(r, P.slate); s.frameWhite = 0.6; s.plinthC = pick(r, [hex('#8F8A80'), hex('#7F8E92'), hex('#9A7F6A')]); break;
    }
    case 'stalinka': {
      s.wall = pal(P.stal); s.wallTex = r() < 0.2 ? 'brick_silicate' : 'plaster'; if (s.wallTex === 'brick_silicate') s.wall = [1, 1, 1]; s.groundTex = L >= 4 ? 'stone_rusticated' : 'plaster'; s.wall2 = mixc(s.wall, white, 0.25); s.rich = L >= 4 ? 0.6 + r() * 0.4 : 0.25 + r() * 0.3;
      s.plinth = 0.85; s.attic = 0.8; s.bay = 3.1; s.winW = 1.45; s.winH = 1.75; s.sill = 0.8; s.win = WIN.soviet; s.eave = 0.55; s.frameWhite = 0.7; s.worn = 0.4 + r() * 0.3; s.roofTex = r() < 0.55 ? 'roof_slate_wavy' : 'roof_tin'; if (s.roofTex === 'roof_slate_wavy') s.roof = pick(r, P.slate); break;
    }
    case 'khrushchyovka': {
      const brick = r() < 0.72; s.wallTex = brick ? 'brick_silicate' : 'panel_gravel'; s.wall = brick ? jitter([1, 1, 1], r, 0.06) : pick(r, [hex('#CFCBC0'), hex('#D6CDB6'), hex('#C7C2B6')]); s.wall2 = s.wall; s.groundTex = s.wallTex; s.plinth = 0.8; s.attic = 0.45; s.bay = 2.95; s.winW = 1.5; s.winH = 1.42; s.sill = 0.82; s.win = WIN.soviet; s.roofTex = 'roof_bitumen'; s.roof = hex('#8F8C86'); s.eave = 0.45; s.frameWhite = 0.68; s.worn = 0.5; s.variant = brick ? 0 : 1; s.trim = hex('#D9D4C8');
      if (b.roof === 'hipped') { s.roofTex = 'roof_slate_wavy'; s.roof = pick(r, P.slate); } break;
    }
    case 'panel9': case 'panel16': {
      s.wallTex = r() < 0.35 ? 'tile_mosaic' : 'panel_gravel'; s.wall = s.wallTex === 'tile_mosaic' ? pick(r, [hex('#D6D2C6'), hex('#C9D3D6'), hex('#DDD3BC')]) : pick(r, [hex('#C9C6BC'), hex('#D6CDB6'), hex('#CFC9BA'), hex('#D9D5CB')]);
      s.wall2 = pick(r, [hex('#7FA6C2'), hex('#C9A46A'), hex('#B98A72'), hex('#9DB59A'), hex('#E3DDCE')]); s.groundTex = s.wallTex; s.plinth = 0.9; s.attic = F === 'panel9' ? 0.6 : 0.8; s.bay = 3.2; s.winW = 1.55; s.winH = 1.45; s.sill = 0.8; s.win = WIN.soviet; s.roofTex = 'roof_bitumen'; s.roof = hex('#8F8C86'); s.eave = 0; s.frameWhite = 0.72; s.worn = 0.5; s.trim = hex('#D9D4C8'); break;
    }
    case 'brick_block': {
      const red = r() < 0.3; s.wallTex = red ? 'brick_red' : 'brick_silicate'; s.wall = red ? hex('#DDC4B4') : [1, 1, 1]; s.wall2 = red ? hex('#EDE3CC') : pick(r, [hex('#D8A07A'), hex('#E8DCC0'), hex('#C98F70')]); s.groundTex = s.wallTex; s.plinth = 0.8; s.attic = 0.7; s.bay = 3.2; s.winW = 1.6; s.winH = 1.5; s.sill = 0.8; s.win = WIN.soviet; s.roofTex = 'roof_bitumen'; s.roof = hex('#8F8C86'); s.eave = 0; s.worn = 0.35; s.trim = hex('#E3DECF'); break;
    }
    case 'modern_tower': {
      s.wallTex = 'stucco_white'; s.wall = pal(P.modern); s.wall2 = pick(r, [hex('#8A5F45'), hex('#5D6468'), hex('#C98A5A'), hex('#B7AE9E'), hex('#6F8794'), hex('#E9E3D5')]); s.groundTex = 'concrete'; s.plinth = 0.5; s.attic = 1; s.bay = 3.3; s.winW = 1.9; s.winH = 1.75; s.sill = 0.65; s.win = r() < 0.25 ? WIN.curtain : WIN.modern; if (s.win === WIN.curtain) { s.winW = 3; s.winH = 2.5; s.sill = 0.25; } s.roofTex = 'roof_bitumen'; s.roof = hex('#A5A29B'); s.eave = 0; s.frameWhite = r() < 0.5 ? 1 : 0; s.worn = 0.08; s.plinthC = hex('#77736C'); break;
    }
    case 'private_house': case 'dacha': {
      const t = r(); s.wall = pal(P.house); s.wallTex = t < 0.62 ? 'plaster' : t < 0.75 ? 'brick_silicate' : t < 0.86 ? 'brick_red' : t < 0.93 ? 'limestone_blocks' : 'whitewash'; if (['brick_silicate', 'brick_red', 'limestone_blocks'].includes(s.wallTex)) s.wall = [1, 1, 1]; if (F === 'dacha' && r() < 0.35) { s.wallTex = 'wood_planks'; s.wall = pick(r, [hex('#6E9A8A'), hex('#7FA6C2'), hex('#C9A46A'), hex('#B9C9A3')]); }
      s.groundTex = s.wallTex; s.wall2 = s.wall; s.plinth = 0.4; s.attic = 0.15; s.bay = 2.9; s.winW = 1.25; s.winH = 1.35; s.sill = 0.85; s.win = r() < 0.55 ? WIN.pvc : WIN.cottage; const q = r(); s.roofTex = q < 0.62 ? 'roof_slate_wavy' : q < 0.85 ? 'roof_tin' : 'roof_tile'; s.roof = s.roofTex === 'roof_slate_wavy' ? pick(r, P.slate) : s.roofTex === 'roof_tile' ? [1, 1, 1] : pick(r, [...P.tin, hex('#6B3A34'), hex('#4F6B58')]); s.eave = 0.4; s.worn = 0.3 + r() * 0.3; s.door = pick(r, [...P.door, ...P.metalDoor]); s.rich = r();
      if (L >= 2 && r() < 0.7) { s.wallTex = 'plaster'; s.wall = pal(P.modern); s.groundTex = 'plaster'; s.roofTex = r() < 0.6 ? 'roof_tin' : 'roof_tile'; s.roof = s.roofTex === 'roof_tile' ? [1, 1, 1] : pick(r, [hex('#8E4B3A'), hex('#6B3A34'), hex('#5A5F62'), hex('#4F6B58')]); s.win = WIN.pvc; } break;
    }
    case 'garage': { const t = r(); s.wallTex = t < 0.45 ? 'brick_silicate' : t < 0.7 ? 'limestone_blocks' : t < 0.85 ? 'rusty_metal' : 'metal_painted'; s.wall = s.wallTex === 'metal_painted' ? pick(r, P.garage) : [1, 1, 1]; s.groundTex = s.wallTex; s.wall2 = s.wall; s.plinth = 0; s.attic = 0.1; s.bay = 3.4; s.win = 0; s.roofTex = r() < 0.6 ? 'roof_bitumen' : 'roof_slate_wavy'; s.roof = s.roofTex === 'roof_bitumen' ? hex('#8F8C86') : pick(r, P.slate); s.eave = 0.12; s.door = pick(r, P.garage); break; }
    case 'industrial': { const t = r(); s.wallTex = t < 0.35 ? 'brick_red' : t < 0.6 ? 'brick_silicate' : t < 0.8 ? 'concrete' : 'plaster_worn'; s.wall = s.wallTex === 'plaster_worn' ? pal(P.stal) : [1, 1, 1]; s.groundTex = s.wallTex; s.wall2 = s.wall; s.plinth = 0.3; s.attic = 0.7; s.bay = 3.8; s.winW = 2.3; s.winH = L > 1 ? 1.9 : Math.min(2.6, b.H * 0.42); s.sill = 1.2; s.win = WIN.industrial; s.roofTex = b.roof === 'flat' ? 'roof_bitumen' : 'roof_slate_wavy'; s.roof = b.roof === 'flat' ? hex('#8F8C86') : pick(r, P.slate); s.worn = 0.8; s.eave = b.roof === 'flat' ? 0 : 0.35; s.frameWhite = 0.2; break; }
    case 'warehouse': case 'port_shed': { const t = r(); s.wallTex = t < 0.55 ? 'corrugated_metal' : t < 0.8 ? 'concrete' : 'brick_silicate'; s.wall = s.wallTex === 'corrugated_metal' ? pick(r, [hex('#B9BEC0'), hex('#8FA9BC'), hex('#C9C2AE'), hex('#7E98A8'), hex('#A9B59E')]) : [1, 1, 1]; s.groundTex = s.wallTex; s.wall2 = s.wall; s.plinth = 0.2; s.attic = 0.4; s.bay = 6; s.winW = 3.6; s.winH = 1.1; s.sill = b.L > 1 ? Math.max(0.9, (b.H - 0.6) / b.L - 2) : Math.max(2, b.H - 3); s.win = WIN.industrial; s.roofTex = 'corrugated_metal'; s.roof = pick(r, [hex('#A9A9A2'), hex('#8E9AA0'), hex('#B4AC9C'), hex('#9A7A68')]); s.eave = 0.25; s.worn = 0.6; break; }
    case 'kiosk': { s.wallTex = 'metal_painted'; s.wall = pick(r, [hex('#E8E4DA'), hex('#7FA6C2'), hex('#D9B26A'), hex('#8FB09A'), hex('#C9C6BC')]); s.groundTex = s.wallTex; s.wall2 = s.wall; s.plinth = 0.1; s.attic = 0.35; s.bay = 1.6; s.winW = 1.35; s.winH = 1.2; s.sill = 0.95; s.win = WIN.shop; s.roofTex = 'metal_painted'; s.roof = hex('#A8A59C'); s.eave = 0.25; s.worn = 0.2; break; }
    case 'retail_box': { const t = r(); s.wallTex = t < 0.4 ? 'stucco_white' : t < 0.65 ? 'corrugated_metal' : t < 0.85 ? 'plaster' : 'tile_mosaic'; s.wall = pick(r, [hex('#EDE6D6'), hex('#D9CDB4'), hex('#E2C79A'), hex('#B9C7CC'), hex('#D8B49A'), hex('#C9CFC2')]); s.wall2 = pick(r, [hex('#B0553F'), hex('#3F6B8A'), hex('#4F8060'), hex('#D29A3A'), hex('#8A8F92')]); s.groundTex = s.wallTex; s.plinth = 0.2; s.attic = 0.9; s.bay = 3.4; s.winW = 2.7; s.winH = 2.4; s.sill = 0.35; s.win = WIN.shop; s.roofTex = 'roof_bitumen'; s.roof = hex('#94918A'); s.eave = 0; s.worn = 0.2; if (b.H < 3.8) { s.attic = 0.5; s.winH = 1.9; } break; }
    case 'public_soviet': { const t = r(); s.wallTex = t < 0.45 ? 'brick_silicate' : t < 0.75 ? 'plaster' : 'panel_gravel'; s.wall = s.wallTex === 'plaster' ? pal(P.stal) : s.wallTex === 'panel_gravel' ? hex('#D2CCBC') : [1, 1, 1]; s.wall2 = pick(r, [hex('#7FA6C2'), hex('#D9B26A'), hex('#B9C9A3'), hex('#D8D3C6')]); s.groundTex = s.wallTex; s.plinth = 0.85; s.attic = 0.6; s.bay = 3.1; s.winW = 2.2; s.winH = 1.95; s.sill = 0.85; s.win = WIN.soviet; s.roofTex = b.roof === 'flat' ? 'roof_bitumen' : 'roof_slate_wavy'; s.roof = b.roof === 'flat' ? hex('#8F8C86') : pick(r, P.slate); s.eave = b.roof === 'flat' ? 0 : 0.45; s.frameWhite = 0.85; break; }
    case 'office': { const t = r(); s.wallTex = t < 0.5 ? 'plaster' : t < 0.75 ? 'stucco_white' : 'brick_silicate'; s.wall = s.wallTex === 'brick_silicate' ? [1, 1, 1] : pal(P.modern); s.wall2 = mixc(s.wall, hex('#6F7F88'), 0.5); s.groundTex = s.wallTex; s.plinth = 0.5; s.attic = 0.9; s.bay = 3.2; s.winW = 1.8; s.winH = 1.7; s.sill = 0.85; s.win = r() < 0.5 ? WIN.pvc : WIN.soviet; s.roofTex = 'roof_bitumen'; s.roof = hex('#94918A'); s.eave = 0; s.worn = 0.25; break; }
    case 'church': { s.wall = pick(r, [hex('#F3EEE2'), hex('#EFE4C8'), hex('#E6CF8E'), hex('#A9BBC9')]); s.wall2 = s.wall; s.roof = pick(r, [hex('#5F7F6A'), hex('#4D7A8C'), hex('#8C9196'), hex('#5A6F86')]); s.attic = 0.6; s.plinth = 0.6; s.bay = 3.4; s.winW = b.H > 7 ? 1.25 : 0.95; s.winH = Math.max(2.2, Math.min(6.4, b.H * 0.44)); s.sill = Math.max(1.4, Math.min(3, b.H * 0.19)); s.rich = 0.8; s.worn = 0.1; s.win = WIN.stair; if (s.wall[0] < 0.75) s.wall = hex('#F3EEE2'); break; }
    case 'stadium': { s.wall = hex('#DEDBD3'); s.wallTex = s.groundTex = 'concrete'; s.wall2 = s.wall; s.roofTex = 'metal_painted'; s.roof = hex('#ECEBE6'); s.win = 0; s.plinth = 0; s.attic = 0; s.eave = 0; break; }
    case 'grandstand': { s.wall = hex('#C4BFB2'); s.wallTex = s.groundTex = 'concrete'; s.wall2 = s.wall; s.roofTex = 'corrugated_metal'; s.roof = hex('#D6D8D6'); s.win = 0; s.plinth = 0; s.attic = 0; s.eave = 0; break; }
    case 'sports_hall': { const t = r(); s.wallTex = t < 0.4 ? 'brick_silicate' : t < 0.75 ? 'panel_gravel' : 'corrugated_metal'; s.wall = s.wallTex === 'brick_silicate' ? [1, 1, 1] : s.wallTex === 'panel_gravel' ? hex('#D2CCBC') : hex('#D6D8D6'); s.wall2 = pick(r, [hex('#3F6B8A'), hex('#B0553F'), hex('#4F8060'), hex('#D29A3A')]); s.groundTex = s.wallTex; s.plinth = 0.4; s.attic = 0.9; s.bay = 4.2; s.winW = 3.4; s.winH = L > 1 ? 1.5 : 1.8; s.sill = L > 1 ? 1.2 : Math.max(1.6, b.H - 4.2); s.win = WIN.industrial; s.roofTex = 'roof_bitumen'; s.roof = hex('#94918A'); if (b.roof !== 'flat') { s.roofTex = 'corrugated_metal'; s.roof = hex('#A9AEAE'); } s.eave = b.roof === 'flat' ? 0 : 0.2; s.worn = 0.35; s.frameWhite = 0.8; break; }
    case 'prayer_house': { s.wall = pick(r, [hex('#F3EEE2'), hex('#EFE4C8'), hex('#E6D9B8'), hex('#E3DCCB')]); s.wall2 = s.wall; if (b.rec.g === 1 && r() < 0.5) { s.wallTex = s.groundTex = 'brick_red'; s.wall = [1, 1, 1]; } s.roof = pick(r, [hex('#8E4B3A'), hex('#6B3A34'), hex('#5F7F6A'), hex('#7E8488')]); s.plinth = 0.5; s.attic = 0.5; s.bay = 3; s.winW = 1; s.winH = 2.9; s.sill = 1.2; s.win = WIN.stair; s.eave = 0.35; s.worn = 0.15; break; }
    case 'synagogue': { s.wall = pick(r, [hex('#E3D2A4'), hex('#E8DCB8'), hex('#DEC99A')]); s.wall2 = s.wall; s.trim = hex('#F3EEE0'); s.plinth = 0.8; s.attic = 1; s.bay = 3.3; s.winW = 1.35; s.winH = 3; s.sill = 1; s.win = WIN.stair; s.roof = hex('#7E8488'); s.plinthTex = 'limestone_blocks'; s.plinthC = hex('#D9D0BE'); s.rich = 0.8; s.worn = 0.2; break; }
    case 'mosque': { s.wall = hex('#F0EADB'); s.wall2 = s.wall; s.wallTex = s.groundTex = 'stucco_white'; s.trim = hex('#D9C9A2'); s.plinth = 0.6; s.attic = 0.8; s.bay = 3; s.winW = 1.2; s.winH = 2.8; s.sill = 1; s.win = WIN.stair; s.roofTex = 'roof_bitumen'; s.roof = hex('#A5A29B'); s.eave = 0; s.worn = 0.08; break; }
    case 'train_station': { s.wall = pal(P.stal); s.wall2 = mixc(s.wall, white, 0.4); s.trim = hex('#F3EEE2'); s.plinth = 0.6; s.attic = 0.8; s.bay = 3.2; s.winW = 1.7; s.winH = 2.7; s.sill = 0.8; s.win = WIN.stair; s.eave = 0.42; s.worn = 0.3; s.roof = pick(r, [hex('#5F7F6A'), hex('#8E4B3A'), hex('#7E8488')]); if (b.roof === 'flat') { s.roofTex = 'roof_bitumen'; s.roof = hex('#94918A'); } break; }
    case 'sanatorium': { s.wall = pal(P.modern); s.wall2 = pick(r, [hex('#7FA6C2'), hex('#E8DCC0'), hex('#C98F70')]); s.wallTex = r() < 0.5 ? 'plaster' : 'panel_gravel'; s.groundTex = s.wallTex; s.plinth = 0.7; s.attic = 0.6; s.bay = 3.3; s.winW = 1.8; s.winH = 1.9; s.sill = 0.5; s.win = WIN.soviet; s.roofTex = 'roof_bitumen'; s.roof = hex('#94918A'); s.eave = 0; break; }
    case 'shed': { const t = r(); s.wallTex = t < 0.35 ? 'wood_planks' : t < 0.6 ? 'limestone_blocks' : t < 0.8 ? 'whitewash' : 'corrugated_metal'; s.wall = s.wallTex === 'limestone_blocks' ? [1, 1, 1] : pick(r, P.shed); s.wall2 = s.wall; s.groundTex = s.wallTex; s.plinth = 0; s.attic = 0.05; s.bay = 3.5; s.winW = 0.7; s.winH = 0.7; s.sill = 1.2; s.win = WIN.cottage; s.roofTex = r() < 0.7 ? 'roof_slate_wavy' : 'corrugated_metal'; s.roof = s.roofTex === 'roof_slate_wavy' ? pick(r, P.slate) : hex('#9A8F84'); s.eave = 0.2; s.worn = 0.7; break; }
    case 'service': { s.wallTex = r() < 0.6 ? 'brick_silicate' : 'plaster_worn'; s.wall = s.wallTex === 'plaster_worn' ? pal(P.stal) : [1, 1, 1]; s.wall2 = s.wall; s.groundTex = s.wallTex; s.plinth = 0.2; s.attic = 0.3; s.win = 0; s.bay = 2.6; s.roofTex = b.roof === 'flat' ? 'roof_bitumen' : 'roof_slate_wavy'; s.roof = b.roof === 'flat' ? hex('#8F8C86') : pick(r, P.slate); s.eave = 0.25; s.worn = 0.6; s.door = pick(r, [hex('#7E8488'), hex('#5F7F6A'), hex('#8C8A80')]); break; }
    case 'greenhouse': { s.wallTex = 'metal_painted'; s.wall = hex('#C9D6D2'); s.wall2 = s.wall; s.groundTex = s.wallTex; s.roofTex = 'metal_painted'; s.roof = hex('#D3DEDA'); s.win = 0; s.plinth = 0.2; s.attic = 0; s.eave = 0; break; }
    case 'ruin': { s.wallTex = 'limestone_blocks'; s.wall = [1, 1, 1]; s.wall2 = s.wall; s.groundTex = 'limestone_blocks'; s.win = 0; s.worn = 1; s.roofTex = 'concrete'; s.roof = hex('#8F8A7C'); break; }
    case 'tank': { s.wallTex = 'metal_painted'; s.wall = pick(r, [hex('#E3E1DA'), hex('#D6D8D6'), hex('#C9CCCB')]); s.wall2 = s.wall; s.groundTex = s.wallTex; s.roofTex = 'metal_painted'; s.roof = hex('#C9CCCB'); s.win = 0; s.plinth = 0; s.attic = 0; s.eave = 0; s.worn = 0.7; break; }
    case 'chimney': { s.wallTex = 'brick_red'; s.wall = [1, 1, 1]; s.wall2 = s.wall; s.groundTex = 'brick_red'; s.win = 0; s.plinth = 0; s.attic = 0; s.eave = 0; s.roofTex = 'concrete'; s.roof = hex('#4A4644'); break; }
    case 'roof': { s.wallTex = 'metal_painted'; s.wall = pick(r, [hex('#E3E1DA'), hex('#7FA6C2'), hex('#A8A59C')]); s.wall2 = s.wall; s.roofTex = 'corrugated_metal'; s.roof = pick(r, [hex('#B9BEC0'), hex('#7E98A8'), hex('#8E4B3A'), hex('#C9C2AE')]); s.win = 0; s.plinth = 0; s.attic = 0; s.eave = 0; break; }
  }
  const wc = parseColour(b.rec.wc); if (wc) { s.wall = wc; if (['brick_silicate', 'brick_red', 'limestone_blocks'].includes(s.wallTex)) s.wallTex = s.groundTex = 'plaster'; }
  const rc = parseColour(b.rec.rc); if (rc) s.roof = rc;
  // fit the storey grid to the real wall height
  const m = b.rec.m ? b.rec.m / 10 : 0; const body = b.H - m - s.plinth - s.attic; const Ln = Math.max(1, L - (m > 2 ? Math.round((L * m) / b.H) : 0));
  if (m > 2) s.plinth = Math.min(s.plinth, 0.1);
  s.hs = Math.max(1.9, body / Ln); s.h0 = s.hs;
  if (F === 'historic' && Ln > 1) { s.h0 = s.hs * 1.04; s.hs = (body - s.h0) / (Ln - 1); }
  const sq = s.hs / 1; if (s.winH + s.sill > sq - 0.35) { const k = Math.max(0.45, (sq - 0.35) / (s.winH + s.sill)); s.winH *= k; s.sill *= k; }
  s.wall = mul(s.wall, 1);
  return s;
}
/** storeys actually drawn on this volume (raised parts have fewer) */
export function storeys(b: Bldg): number { const m = b.rec.m ? b.rec.m / 10 : 0; return Math.max(1, b.L - (m > 2 ? Math.round((b.L * m) / b.H) : 0)); }
void weighted;
