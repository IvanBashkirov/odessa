// Animals of Odessa: cats first of all. See docs/contracts/animals.md.
import * as THREE from 'three';
import type { GameContext, System } from '@/core/api';
import type { AnimalInfo, AnimalsApi, Species } from './api';
import { Cats } from './cats';
import { debugStage } from './debug';
import { Dogs } from './dogs';
import { Flocks } from './flocks';
import { Gulls } from './gulls';
import { Herd, type Body } from './herd';
import { Life } from './life';
import { World } from './world';

export default function create(): System {
  let herd: Herd, w: World, cats: Cats, dogs: Dogs, flocks: Flocks, gulls: Gulls, life: Life; let stage: (Body[] & { cam?: () => void }) | null = null, live = false, ms = 0, frame = 0, settled = false, quiet = 0; let ctx: GameContext; const beaches = new Set<string>();
  const guard = (name: string, f: () => void) => { try { f(); } catch (e) { if (!bad.has(name)) { bad.add(name); console.error('[animals] ' + name, e); } } }; const bad = new Set<string>();
  function start() {
    dogs.attach(herd.group); live = true;
    const list = (sp?: Species | Species[]) => (sp === undefined ? null : Array.isArray(sp) ? sp : [sp]);
    const near = (x: number, z: number, r: number, sp?: Species | Species[]): AnimalInfo[] => { const l = list(sp), o: (AnimalInfo & { d: number })[] = []; const add = (id: string, b: Body, coat?: string, name?: string) => { const fly = b.sp.endsWith('_f'); let s = b.sp.replace('_f', '') as Species; if (Math.floor(b.coat) % 100 === 57) s = 'moth'; if (l && !l.includes(s)) return; const d = Math.hypot(b.x - x, b.z - z); if (d <= r) o.push({ id, species: s, x: b.x, y: b.y, z: b.z, doing: fly ? 'fly' : b.clip.name, coat, name, d }); }; for (const c of cats.all) add(c.id, c.b, c.coat, c.name); for (const d of dogs.all) add(d.id, d.b, d.coat); let i = 0; for (const g of [flocks, gulls, life]) for (const b of g.bodies()) add('a' + i++, b); return o.sort((a, b) => a.d - b.d); };
    const api: AnimalsApi = { ready: true, near, nearest: (x, z, r, s) => near(x, z, r, s)[0] ?? null, scare: (x, z, r, k) => w.scare(x, z, r, k), feed(x, z, food = 'fish', by = 'npc') { if (food === 'fish') cats.feed(x, z, by); else flocks.feed(x, z); }, pet: (x, z, r) => cats.pet(x, z, r), setCarryingFish(n) { cats.fish = n; },
      addPerches(group, species, points) { const sp = Array.isArray(species) ? species : [species]; if (!points) { gulls.extra.delete(group); cats.extra = cats.extra.filter((q: any) => q.group !== group); return; } if (sp.some((s) => s !== 'cat')) gulls.extra.set(group, { sp, p: points }); if (sp.includes('cat')) cats.extra.push(...points.map((p) => ({ x: p.x, y: p.y, z: p.z, yaw: Math.PI - ((p.heading ?? 0) * Math.PI) / 180, kind: 'counter' as const, group }))); },
      feedingSpots: flocks.spots, dogOnLead: (seed, at) => dogs.companion(seed, at), stats: () => { let birds = 0, small = 0; for (const _ of flocks.bodies()) birds++; for (const _ of gulls.bodies()) birds++; for (const _ of life.bodies()) small++; return { cats: cats.all.length, dogs: dogs.all.length, leads: dogs.leads.length, birds, small, ...herd.stat, ms: +ms.toFixed(3) }; } };
    ctx.provide('animals', api); if (ctx.debug.shot) (api as any)._cats = cats, (api as any)._dogs = dogs, (api as any)._life = life, (api as any)._gulls = gulls, (api as any)._flocks = flocks;
    ctx.when<any>('interact').then((I) => { const far = new THREE.Vector3(1e6, 0, 1e6), at = new THREE.Vector3(); const L: Record<string, [string, string]> = { uk: ['Погладити кота', 'Нагодувати'], ru: ['Погладить кота', 'Покормить'], en: ['Pet the cat', 'Feed'] }; const pos = () => { const c = cats.nearest(w.px, w.pz, 2.2); return c && c.mode !== 'flee' && c.mode !== 'pet' && c.mode !== 'jump' ? at.set(c.b.x, c.b.y + 0.2, c.b.z) : far; };
      I.add({ id: 'animals:pet', position: pos, radius: 2.1, priority: 2, label: (c: GameContext) => (L[c.settings.lang] ?? L.en)[0], canUse: () => cats.fish <= 0, onUse: () => cats.pet(w.px, w.pz, 2.3) }); I.add({ id: 'animals:feed', position: pos, radius: 2.1, priority: 3, label: (c: GameContext) => (L[c.settings.lang] ?? L.en)[1], canUse: () => cats.fish > 0, onUse: () => { const h = (ctx.player.heading * Math.PI) / 180; cats.feed(w.px + Math.sin(h) * 0.9, w.pz - Math.cos(h) * 0.9, 'player'); } }); }).catch(() => {});
  }
  const tables = () => { const B = ctx.use<any>('beach'), f = ctx.focus, b = B?.nearest?.(f.x, f.z, 80); if (!b?.id || beaches.has(b.id)) return; beaches.add(b.id); B.spots(b.id).then((s: any) => { for (const t of s?.tables ?? []) gulls.tables.push({ x: t[0], z: t[1] }); }).catch(() => {}); };
  return { name: 'animals', order: 240,
    init(c: GameContext) {
      ctx = c; herd = new Herd(ctx); ctx.busy.track(herd.load().then(() => { w = new World(ctx, herd); const m = ctx.debug.params.get('animdebug'); if (m) { stage = debugStage(ctx, herd, m); return; } cats = new Cats(w); dogs = new Dogs(w); flocks = new Flocks(w); gulls = new Gulls(w); life = new Life(w); start(); }).catch((e) => console.error('[animals]', e)), 'animals');
    },
    lateUpdate(dt) {
      if (!herd?.ready) return; if (stage) { stage.cam?.(); herd.begin(); for (const b of stage) { herd.advance(b, dt); herd.draw(b); } herd.end(); return; } if (!live) return; const t0 = performance.now(); frame++;
      if (!settled) { quiet = ctx.busy.count ? 0 : quiet + 1; if (quiet > 6) settled = true; } // let the city stand up before the animals look for a place in it
      w.tick(dt); if (settled && !ctx.busy.count) { guard('cats.stream', () => cats.stream(ctx.debug.shot && ctx.elapsed < 60 ? 6 : 0.35)); if (frame % 5 === 0) guard('dogs.stream', () => dogs.stream()); if (frame % 120 === 0) guard('tables', tables); }
      guard('cats', () => cats.update(dt)); guard('dogs', () => dogs.update(dt)); if (settled) { guard('flocks', () => flocks.update(dt)); guard('gulls', () => gulls.update(dt, (b, v, d) => flocks.steer(b, v, d))); guard('life', () => life.update(dt)); }
      herd.begin(); for (const c of cats.all) herd.draw(c.b); for (const s of [dogs, flocks, gulls, life]) for (const b of s.bodies()) herd.draw(b); herd.end(); ms += (performance.now() - t0 - ms) * 0.03;
    },
  };
}
