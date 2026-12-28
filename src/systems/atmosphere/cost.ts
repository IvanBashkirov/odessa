// Who draws what: ctx.debug.cost() renders one frame with every cascade forced and books each real GL draw to a system.
// It listens at renderer.renderBufferDirect, so frustum culling, instancing and multi-draw are counted as drawn.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { SunCascades } from './shadows';

export interface CostRow { system: string; main: [calls: number, tris: number]; cascades: [calls: number, tris: number][]; perFrameTris: number }
export interface CostReport { rows: CostRow[]; total: CostRow; every: number[]; unknown: string[]; text: string }

/** group-name prefix → system, for names that are not the system's own */
const ALIAS: Record<string, string> = { bld: 'buildings', sun: 'atmosphere', sky: 'atmosphere', stars: 'atmosphere', lamp: 'atmosphere', inland: 'sea', underwater: 'sea', ch: 'characters', landmark: 'landmarks', veg: 'vegetation', grass: 'vegetation' };

export function installCost(ctx: GameContext, cascades: SunCascades) {
  const owner = new WeakMap<THREE.Object3D, string>();
  const wanted = ctx.debug.params.has('cost');
  if (wanted) {
    // attribute roots automatically: the innermost /src/systems/<name>/ frame that called scene.add
    const add = ctx.scene.add;
    ctx.scene.add = function (this: THREE.Scene, ...o: THREE.Object3D[]) {
      const m = /\/src\/systems\/([\w-]+)\//.exec((new Error().stack ?? '').split('\n').filter((l) => !l.includes('/atmosphere/cost')).join('\n'));
      if (m) for (const x of o) owner.set(x, m[1]);
      return add.apply(this, o);
    } as typeof ctx.scene.add;
  }
  const systems = () => Object.keys((ctx as unknown as { systems?: object }).systems ?? {});
  const unknown = new Set<string>();
  const cache = new Map<THREE.Object3D, string>();
  const who = (o: THREE.Object3D): string => {
    const hit = cache.get(o); if (hit) return hit;
    let r = '', names = '';
    const list = systems();
    for (let p: THREE.Object3D | null = o; p && !r && p !== ctx.scene; p = p.parent) {
      if (typeof p.userData.system === 'string') { r = p.userData.system; break; }
      const key = p.name.split(/[:/\-_ .]/)[0]; names = p.name || names;
      r = list.includes(p.name) ? p.name : list.includes(key) ? key : ALIAS[key] ?? '';
      if (!r) r = owner.get(p) ?? '';
    }
    if (!r) { r = 'unknown'; unknown.add(names || o.type); }
    cache.set(o, r); return r;
  };

  const cost = (): CostReport => {
    const R = ctx.renderer as THREE.WebGLRenderer & { renderBufferDirect: (...a: any[]) => void }, info = R.info.render;
    const L = cascades.lights, cams = new Map<THREE.Camera, number>(L.map((l, i) => [l.shadow.camera, i]));
    const rows = new Map<string, CostRow>();
    const blank = (system: string): CostRow => ({ system, main: [0, 0], cascades: L.map(() => [0, 0]), perFrameTris: 0 });
    const every = cascades.cfg.every, orig = R.renderBufferDirect;
    cache.clear(); unknown.clear();
    for (const l of L) if (l.castShadow) l.shadow.needsUpdate = true;
    R.renderBufferDirect = function (cam: THREE.Camera, scene: any, geo: any, mat: any, obj: THREE.Object3D, group: any) {
      const c0 = info.calls, t0 = info.triangles;
      orig.call(R, cam, scene, geo, mat, obj, group);
      const i = cams.get(cam), top = i !== undefined || cam === ctx.camera ? who(obj) : 'post';
      let row = rows.get(top); if (!row) rows.set(top, row = blank(top));
      const cell = i === undefined ? row.main : row.cascades[i];
      cell[0] += info.calls - c0; cell[1] += info.triangles - t0;
    };
    try { if (ctx.gfx.render) ctx.gfx.render(0); else R.render(ctx.scene, ctx.camera); } finally { R.renderBufferDirect = orig; }
    const total = blank('TOTAL');
    for (const r of rows.values()) {
      r.perFrameTris = r.main[1] + r.cascades.reduce((s, c, i) => s + c[1] / every[i], 0);
      total.main[0] += r.main[0]; total.main[1] += r.main[1]; r.cascades.forEach((c, i) => { total.cascades[i][0] += c[0]; total.cascades[i][1] += c[1]; }); total.perFrameTris += r.perFrameTris;
    }
    const list = [...rows.values()].sort((a, b) => b.perFrameTris - a.perFrameTris);
    const k = (c: [number, number]) => `${(c[1] / 1000).toFixed(0).padStart(6)}k/${String(c[0]).padEnd(4)}`;
    const line = (r: CostRow) => `${r.system.padEnd(13)} ${k(r.main)} ${r.cascades.map(k).join(' ')} ${(r.perFrameTris / 1000).toFixed(0).padStart(6)}k`;
    const text = [`${'system'.padEnd(13)} ${'main'.padEnd(12)} ${L.map((_, i) => `c${i} 1/${every[i]}`.padEnd(12)).join(' ')} avg/frame   (triangles/draws)`, ...list.map(line), line(total), ...(unknown.size ? ['unknown: ' + [...unknown].slice(0, 12).join(', ')] : [])].join('\n');
    return { rows: list, total, every, unknown: [...unknown], text };
  };
  (ctx.debug as unknown as { cost: () => CostReport }).cost = cost;

  if (wanted) {
    let calm = 0;
    const poll = setInterval(() => { calm = ctx.busy.count === 0 ? calm + 1 : 0; if (calm >= 4) { clearInterval(poll); console.log('[cost]\n' + cost().text); } }, 500);
  }
}
