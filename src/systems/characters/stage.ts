// ?chardebug=1 line-up · =<archetype> four variants close · =crowd&n=600 · =tiers hero beside crowd · =players the player's looks · &clip=<name> · &v=<seed> · &clips=a,b,c · &turn=deg · &ph=0..1 freeze
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { rngFor } from '@/shared/rng';
import type { Character, CharactersApi, CrowdHandle } from './api';
import { CLIP_INFO } from './clips';

export function makeStage(ctx: GameContext, api: CharactersApi) {
  const q = ctx.debug.params, mode = q.get('chardebug') || '1', clip = q.get('clip'), seed = Number(q.get('v') ?? 0), turn = (Number(q.get('turn') ?? 0) * Math.PI) / 180, ph = q.get('ph'), Y = ctx.terrain.heightAt(0, 0) + Number(q.get('y') ?? 0);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0xb3a88f, roughness: 0.95 }))); g.rotation.x = -Math.PI / 2; g.position.y = Y; g.receiveShadow = true; ctx.scene.add(g);
  const heroes: { c: Character; v: number; x: number; z: number }[] = [], crowd: { h: CrowdHandle; v: number; x: number; z: number; yaw: number; dx: number; dz: number }[] = [], walk = q.has('go');
  const hero = (a: string, i: number, x: number, z: number, cl?: string | null, yaw = 0) => { const s = api.randomSpec(a, rngFor('stage', a, i)); const p = CLIP_INFO[cl ?? s.style.idle]?.prop; if (cl && p && !s.props.some((w) => w.part === p)) s.props = [{ part: p, color: 0x7a5a3a, color2: 0x4d6ea6, pattern: p === 'marketbags' ? 'check' : 'plain' }]; else if (cl && !p) s.props = s.props.filter((w) => /bag$|backpack|towel/.test(w.part) && w.part !== 'marketbag');
    const c = api.create(s); c.object.position.set(x, Y, z); c.object.rotation.y = yaw + turn; c.play(cl ?? s.style.idle, { fade: 0, phase: ph ? Number(ph) : ((i * 0.37) % 1) }); ctx.scene.add(c.object); heroes.push({ c, v: walk && cl ? api.strideOf(s, cl) / CLIP_INFO[cl].duration : 0, x, z }); return c; };
  if (mode === 'crowd') {
    const n = Number(q.get('n') ?? 600), sp = Number(q.get('sp') ?? 1.5), W = Math.ceil(Math.sqrt(n) * 1.2), r = rngFor('stagecrowd', seed);
    for (let i = 0; i < n; i++) { const a = api.archetypes[Math.floor(r() * api.archetypes.length)], s = api.randomSpec(a, r), go = r() < 0.6 && s.style.walk !== 'cycle', c = go ? s.style.walk : s.style.idle, x = ((i % W) - W / 2) * sp + r() * sp * 0.6, z = -Math.floor(i / W) * sp - r() * sp * 0.6, yaw = r() * Math.PI * 2, v = go ? api.strideOf(s, c) / CLIP_INFO[c].duration : 0; crowd.push({ h: api.crowd.add(s, { x, y: Y, z, yaw }, c, r()), v, x, z, yaw, dx: Math.sin(yaw), dz: Math.cos(yaw) }); }
  } else if (mode === 'players') api.playerLooks.forEach((l, i) => { const c = api.create(l.spec); c.object.position.set((i - 1.5) * 1.1, Y, 0); c.object.rotation.y = turn; c.play(l.spec.style.idle, { fade: 0, phase: i * 0.2 }); ctx.scene.add(c.object); heroes.push({ c, v: 0, x: (i - 1.5) * 1.1, z: 0 }); });
  else if (mode === 'tiers') { const L = (q.get('who') ?? 'babushka,gopnik,woman,uncle').split(','); L.forEach((a, i) => { const x = (i - (L.length - 1) / 2) * 1.8; const c = hero(a, seed, x - 0.45, 0, clip); api.crowd.add(c.spec, { x: x + 0.45, y: Y, z: 0, yaw: turn }, c.clip, (0 * 0.37) % 1); }); }
  else if (mode === '1') { const A = api.archetypes, per = Math.ceil(A.length / 3); A.forEach((a, i) => hero(a, seed, ((i % per) - (per - 1) / 2) * 1.35 + (Math.floor(i / per) % 2) * 0.6, -Math.floor(i / per) * 2.6, clip)); }
  else { const who = mode.split(','), cl = (q.get('clips') ?? '').split(',').filter(Boolean), n = Math.max(cl.length, who.length > 1 ? who.length : Number(q.get('n') ?? 4)), sp = Number(q.get('sp') ?? 1.1); for (let i = 0; i < n; i++) hero(who[i % who.length], seed + (who.length > 1 || (cl.length && !q.has('mix')) ? 0 : i), (i - (n - 1) / 2) * sp, 0, cl[i] ?? clip); }
  let t = 0;
  return { update(dt: number) { t += dt; for (const e of heroes) { if (e.v) e.c.object.position.set(e.x, Y, e.z + ((t * e.v) % 6)); if (q.has('spin')) e.c.object.rotation.y += dt * 0.6; e.c.update(ph ? 0 : dt); } for (const e of crowd) if (e.v) { const d = ((t * e.v) % 20) - 10; e.h.setTransform(e.x + e.dx * d, Y, e.z + e.dz * d, e.yaw); } } };
}
