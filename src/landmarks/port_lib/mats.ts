// Shared material palette of the port. Every key used with MB.mat(key) is resolved here.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { TexturesApi } from '@/systems/textures/api';
import type { Lamp, LightsApi } from '@/systems/atmosphere/api';
import { MB } from './mesh';

interface Def { tex?: string; repeat?: number; m: () => THREE.MeshStandardMaterial }
const cache = new WeakMap<GameContext, Map<string, { mat: THREE.Material; uv: number }>>();

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...p });

/** glass whose VERTEX COLOUR is the light seen through it at night (black = dark window); base colour is fixed */
function windowMaterial(ctx: GameContext, base: number, rough: number, metal = 0, dayLift = 0): THREE.MeshStandardMaterial {
  const m = std({ color: base, roughness: rough, metalness: metal });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = ctx.gfx.uniforms.uNight;
    s.fragmentShader = 'uniform float uNight;\n' + s.fragmentShader
      .replace('#include <color_fragment>', '')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * (uNight * 1.15 + ${dayLift.toFixed(2)});`);
  };
  m.customProgramCacheKey = () => 'port-win' + dayLift;
  return m;
}
/** lamp glass, LED strips, navigation lights: vertex colour, bright at night only */
function glowMaterial(ctx: GameContext): THREE.MeshStandardMaterial {
  const m = std({ color: 0xffffff, roughness: 0.4 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = ctx.gfx.uniforms.uNight;
    s.fragmentShader = 'uniform float uNight;\n' + s.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * uNight * 5.0;');
  };
  m.customProgramCacheKey = () => 'port-glow';
  return m;
}

/** corrugated steel box texture: u 0..0.8 long side, 0.8..1 the ends (left = door). 4 rows of small markings */
function containerTexture(): { map: THREE.Texture; normal: THREE.Texture } {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!; g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, W, H);
  const n = document.createElement('canvas'); n.width = W; n.height = H; const q = n.getContext('2d')!; q.fillStyle = 'rgb(128,128,255)'; q.fillRect(0, 0, W, H);
  const rows = 4, rh = H / rows, long = W * 0.8, per = long / 36;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const codes = ['ODSU 481 203 7', 'CHMU 220 194 1', 'BLSU 906 552 3', 'ISTU 317 840 9'];
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    for (let k = 0; k < 36; k++) {
      const x = k * per; g.fillStyle = 'rgba(0,0,0,.20)'; g.fillRect(x, y + 6, per * 0.2, rh - 12); g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(x + per * 0.2, y + 6, per * 0.35, rh - 12);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + per * 0.62, y + 6, per * 0.12, rh - 12);
      q.fillStyle = 'rgb(60,128,235)'; q.fillRect(x, y + 6, per * 0.16, rh - 12); q.fillStyle = 'rgb(196,128,235)'; q.fillRect(x + per * 0.5, y + 6, per * 0.16, rh - 12);
    }
    const ex = long, ew = (W - long) / 2;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(ex + ew / 2 - 1.5, y, 3, rh); // door seam
    for (const f of [0.18, 0.36, 0.64, 0.82]) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(ex + ew * f, y + 4, 2.5, rh - 8); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(ex + ew * f + 2.5, y + 4, 1.5, rh - 8); }
    for (let k = 0; k < 8; k++) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(ex + ew + k * ew / 8, y + 6, ew / 18, rh - 12); }
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, y, W, 4); g.fillRect(0, y + rh - 5, W, 5); g.fillRect(0, y, 5, rh); g.fillRect(long - 5, y, 6, rh); g.fillRect(W - 4, y, 4, rh);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'bold 15px "PT Sans", Arial'; g.fillText(codes[r], long - 142, y + 24); g.font = '10px Arial'; g.fillText('22G1', long - 46, y + 38); g.fillText(codes[r].slice(0, 8), ex + ew * 0.54, y + 20);
    for (let k = 0; k < 60; k++) { const x = rnd() * W, h = 6 + rnd() * 34; g.fillStyle = `rgba(110,58,28,${0.08 + rnd() * 0.2})`; g.fillRect(x, rnd() < 0.5 ? y + rh - h : y + 3, 1 + rnd() * 3, h); }
    for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(30,30,30,${rnd() * 0.12})`; g.fillRect(rnd() * long, y, 20 + rnd() * 90, rh); }
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const normal = new THREE.CanvasTexture(n); normal.anisotropy = 4;
  return { map, normal };
}

export function portMat(ctx: GameContext, key: string): { mat: THREE.Material; uv: number } {
  let c = cache.get(ctx); if (!c) cache.set(ctx, (c = new Map()));
  let e = c.get(key); if (e) return e;
  const textured = (tex: string, p: THREE.MeshStandardMaterialParameters = {}): { mat: THREE.Material; uv: number } => {
    const t = ctx.gfx.tex(tex);
    const mat = std({ map: t.map, normalMap: t.normalMap ?? null, roughnessMap: t.roughnessMap ?? null, roughness: t.roughnessMap ? 1 : 0.9, ...p });
    const lib = ctx.use<TexturesApi>('textures'); lib?.painterly?.(mat);
    return { mat, uv: 1 / t.repeatMeters };
  };
  switch (key) {
    case 'paint': e = { mat: std({ roughness: 0.55, metalness: 0.05 }), uv: 1 }; break;          // painted steel, ship topsides
    case 'matte': e = { mat: std({ roughness: 0.92 }), uv: 1 }; break;                            // untextured masonry, cargo
    case 'metal': e = { mat: std({ roughness: 0.32, metalness: 0.85 }), uv: 1 }; break;
    case 'gold': e = { mat: std({ roughness: 0.24, metalness: 1 }), uv: 1 }; break;
    case 'bronze': e = { mat: std({ roughness: 0.42, metalness: 0.75 }), uv: 1 }; break;
    case 'win': e = { mat: windowMaterial(ctx, 0x27343c, 0.1), uv: 1 }; break;
    case 'glass': e = { mat: windowMaterial(ctx, 0x47708a, 0.1, 0.3), uv: 1 }; break;          // blue curtain wall
    case 'glow': e = { mat: glowMaterial(ctx), uv: 1 }; break;
    case 'container': { const t = containerTexture(); e = { mat: std({ map: t.map, normalMap: t.normal, roughness: 0.6 }), uv: 1 }; break; }
    case 'concrete': e = textured(TEX.concrete); break;
    case 'paving': e = textured(TEX.paving); break;
    case 'granite': e = textured(TEX.granite); break;
    case 'plaster': e = textured(TEX.plaster); break;
    case 'corr': e = textured(TEX.corr, { metalness: 0.1 }); break;
    case 'grass': e = textured(TEX.grass); break;
    case 'tar': e = textured(TEX.tar); break;
    default: throw new Error('port material ' + key);
  }
  e.mat.name = 'port:' + key;
  ctx.gfx.prepMaterial(e.mat);
  c.set(key, e);
  return e;
}
/** names in the shared texture library */
export const TEX = { concrete: 'concrete', paving: 'paving_tiles', granite: 'granite_polished', plaster: 'plaster', corr: 'corrugated_metal', grass: 'grass', tar: 'roof_bitumen' };

export interface PortGroup extends THREE.Group { userData: { tris: number } }

/** mean colour (linear) of each textured key: far versions fold them all into one painted mesh, which saves 5–8 draw calls a landmark */
const FOLD: Record<string, number> = { matte: 0xffffff, plaster: 0xf1f1f2, concrete: 0xbcb7ab, paving: 0xe4e2df, granite: 0x988881, corr: 0xf1f1f2, grass: 0x80974f, tar: 0x6a6865, metal: 0xd8d8d8, bronze: 0xb0a090 };
function fold(src: MB): MB {
  const out = new MB('paint'), c = new THREE.Color();
  for (const [k, b] of src.bufs) {
    const f = FOLD[k]; out.mat(f === undefined ? k : 'paint'); const d = out.raw(), base = d.p.length / 3; c.set(f ?? 0xffffff);
    for (let i = 0; i < b.p.length; i++) { d.p.push(b.p[i]); d.n.push(b.n[i]); } for (let i = 0; i < b.c.length; i += 3) d.c.push(b.c[i] * c.r, b.c[i + 1] * c.g, b.c[i + 2] * c.b);
    for (const u of b.u) d.u.push(u); for (const i of b.i) d.i.push(i + base);
  }
  return out;
}

/** merge a builder to meshes, one per material (`cast: false` = far version: textured keys are folded into 'paint') */
export function bake(ctx: GameContext, mb: MB, o: { cast?: boolean; receive?: boolean; name?: string } = {}): THREE.Group {
  const g = new THREE.Group(); g.name = o.name ?? ''; if (o.cast === false) mb = fold(mb);
  for (const k of mb.bufs.keys()) {
    const { mat, uv } = portMat(ctx, k), geo = mb.geometry(k, uv); if (!geo) continue;
    const m = new THREE.Mesh(geo, mat); m.castShadow = (o.cast ?? true) && k !== 'glow' && k !== 'grass'; m.receiveShadow = o.receive ?? true; m.name = `${o.name ?? 'port'}:${k}`; g.add(m);
  }
  return g;
}

export interface Inst { x: number; y: number; z: number; ry: number; color?: number; sx?: number; sy?: number; sz?: number }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _col = new THREE.Color();
export function setInst(im: THREE.InstancedMesh, i: number, a: Inst) {
  im.setMatrixAt(i, _m.compose(_p.set(a.x, a.y, a.z), _q.setFromEuler(_e.set(0, a.ry, 0)), _s.set(a.sx ?? 1, a.sy ?? 1, a.sz ?? 1)));
}
/** instanced copies of a builder: one InstancedMesh per material */
export function instanced(ctx: GameContext, mb: MB, list: Inst[], o: { cast?: boolean; name?: string; tint?: string } = {}): THREE.InstancedMesh[] {
  const out: THREE.InstancedMesh[] = [];
  if (!list.length) return out;
  for (const k of mb.bufs.keys()) {
    const { mat, uv } = portMat(ctx, k), geo = mb.geometry(k, uv); if (!geo) continue;
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.name = `${o.name ?? 'port'}:${k}×${list.length}`;
    const tint = (!o.tint || o.tint === k) && k !== 'win' && k !== 'glow' && k !== 'glass' && list.some((l) => l.color !== undefined);
    list.forEach((l, i) => { setInst(im, i, l); if (tint) im.setColorAt(i, _col.set(l.color ?? 0xffffff)); });
    im.castShadow = (o.cast ?? true) && k !== 'glow'; im.receiveShadow = true;
    im.computeBoundingSphere(); im.computeBoundingBox();
    out.push(im);
  }
  return out;
}

export function disposeGroup(o: THREE.Object3D) {
  o.traverse((c: any) => { if (c.geometry) c.geometry.dispose(); if (c.isInstancedMesh) c.dispose(); });
}

/** register lamps with the atmosphere's light service (now, or as soon as it exists) */
export function registerLamps(ctx: GameContext, group: string, lamps: Lamp[]): () => void {
  let dead = false;
  void ctx.when<LightsApi>('lights').then((l) => { if (!dead) l.addGroup(group, lamps); });
  return () => { dead = true; ctx.use<LightsApi>('lights')?.removeGroup(group); };
}
