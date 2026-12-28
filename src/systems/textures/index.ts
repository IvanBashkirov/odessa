// The shared material library and world-text atlas. See docs/contracts/textures.md
import * as THREE from 'three';
import type { GameContext, System, TexSet } from '@/core/api';
import type { DecalTex, SignTex, TexturesApi } from './api';
import { Atlas, type Page } from './atlas';
import { DECALS } from './decals';
import { fontsReady } from './fonts';
import { Generator } from './generator';
import { ground } from './materials/ground';
import { misc } from './materials/misc';
import { roofs } from './materials/roofs';
import type { MatDef } from './materials/types';
import { walls } from './materials/walls';
import { MEANS } from './means';
import { painterly } from './patch';
import { planSign } from './signs';

const DEFS = new Map<string, MatDef>([...walls, ...roofs, ...ground, ...misc].map((d) => [d.name, d]));

export default function create(): System {
  let gen: Generator, atlas: Atlas;
  return {
    name: 'textures', order: 10,
    async init(ctx: GameContext) {
      gen = new Generator(ctx.renderer, ctx.debug.params.get('texdebug') === '2', ctx.settings.quality === 'low' ? 0.5 : 1); atlas = new Atlas(gen, ctx.renderer);
      const sets = new Map<string, TexSet>(), signs = new Map<string, SignTex>(), decals = new Map<string, DecalTex>(), mats = new Map<THREE.Texture, THREE.MeshStandardMaterial>();
      const pages = new Map<THREE.Texture, Page>();
      const inflight = new Set<Promise<void>>(); const warned = new Set<string>();
      const mean8 = (n: string) => MEANS[n] ?? [170, 165, 155];
      let atlasBusy = false; const atlasWaiters: (() => void)[] = [];
      const touchAtlas = () => { if (!atlasBusy) { atlasBusy = true; const p = new Promise<void>((r) => atlasWaiters.push(r)); inflight.add(p); void ctx.busy.track(p, 'signs').then(() => inflight.delete(p)); } };
      const api: TexturesApi & { _debug: unknown } = {
        get(name) {
          let s = sets.get(name);
          if (s) return s;
          const def = DEFS.get(name);
          if (!def) { if (!warned.has(name)) { warned.add(name); console.warn(`[textures] unknown texture "${name}"`); } return undefined; }
          const r = gen.request(def, mean8(name)); sets.set(name, r.set);
          inflight.add(r.done); void ctx.busy.track(r.done, 'tex:' + name).then(() => inflight.delete(r.done));
          return r.set;
        },
        names: () => [...DEFS.keys()],
        text(str, style, opts) {
          const key = `${style}|${opts?.variant ?? ''}|${str}`; let s = signs.get(key);
          if (s) return s;
          const plan = planSign(atlas.c2d, str || ' ', style, opts?.variant), cell = atlas.alloc(plan.kind, plan.w, plan.h);
          atlas.paint(cell, plan.draw, plan.bleed, str); touchAtlas();
          s = atlas.uv(cell); pages.set(s.texture, cell.page); signs.set(key, s); return s;
        },
        decal(name) {
          let d = decals.get(name);
          if (d) return d;
          let def = DECALS.get(name);
          if (!def) { if (!warned.has(name)) { warned.add(name); console.warn(`[textures] unknown decal "${name}"`); } def = DECALS.get('oil_stain_1')!; }
          const cell = atlas.alloc('decal', def.px[0], def.px[1]); atlas.paint(cell, def.draw, def.bleed, name); touchAtlas();
          d = { ...atlas.uv(cell), width: def.m[0], height: def.m[1] }; pages.set(d.texture, cell.page); decals.set(name, d); return d;
        },
        decalNames: () => [...DECALS.keys()],
        signMaterial(t) {
          let m = mats.get(t.texture);
          if (m) return m;
          const kind = pages.get(t.texture)?.kind ?? 'sign', lit = kind === 'lit';
          m = new THREE.MeshStandardMaterial({ map: t.texture, vertexColors: true, roughness: lit ? 0.45 : 0.62, metalness: 0, name: t.texture.name });
          if (kind === 'decal') { m.transparent = true; m.depthWrite = false; m.roughness = 0.85; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
          else m.alphaTest = 0.5;
          if (lit) {
            m.emissive.set(0xffffff); m.emissiveMap = t.texture;
            m.onBeforeCompile = (sh) => { sh.uniforms.uNight = ctx.gfx.uniforms.uNight; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=uNight*1.15*vColor.rgb;'); };
            m.customProgramCacheKey = () => 'sign-lit';
          }
          mats.set(t.texture, m); return ctx.gfx.prepMaterial(m);
        },
        signGeometry(t, height, width = height * t.aspect) {
          const g = new THREE.BufferGeometry(), x = width / 2, y = height / 2;
          g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0]), 3));
          g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([t.u0, t.v0, t.u1, t.v0, t.u1, t.v1, t.u0, t.v1]), 2));
          g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g;
        },
        material(name, params = {}, opts) {
          const s = api.get(name), def = DEFS.get(name);
          const m = new THREE.MeshStandardMaterial({ map: s?.map ?? null, normalMap: s?.normalMap ?? null, roughnessMap: s?.roughnessMap ?? null, roughness: 1, metalness: 0, ...(def?.alpha === 'cutout' ? { alphaTest: 0.45, side: THREE.DoubleSide } : {}), ...params });
          return painterly(m, { tintMask: def?.alpha === 'tint', ...opts });
        },
        painterly,
        mean(name) { const m = mean8(name); return new THREE.Color().setRGB(m[0] / 255, m[1] / 255, m[2] / 255, THREE.SRGBColorSpace); },
        async settled() { while (inflight.size) await Promise.all(inflight); },
        _debug: { gen, atlas, DEFS, sets },
      };
      (this as any)._drain = () => { if (atlasBusy && !atlas.pending) { atlasBusy = false; for (const w of atlasWaiters.splice(0)) w(); } };
      const open = fontsReady.catch(() => {}).then(() => { atlas.hold = false; });
      // local files, requested at module load: normally already in. Metrics matter for sign widths, so give them a moment.
      await Promise.race([open, new Promise((r) => setTimeout(r, 700))]);
      setTimeout(() => { atlas.hold = false; }, 5000);
      ctx.provide('textures', api);
      if (ctx.debug.params.get('texdebug')) void import('./gallery').then((g) => g.build(ctx, api, DEFS)).catch((e) => console.error('[textures] gallery', e));
    },
    update() { gen.step(1); atlas.step(2.5); (this as any)._drain(); },
  };
}
