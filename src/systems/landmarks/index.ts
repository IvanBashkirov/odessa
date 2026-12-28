// Landmarks: discovers src/landmarks/<id>/{manifest.json,index.ts}, streams them around ctx.focus, publishes suppression + clear zones.
// Debug URL params:  landmarks=a,b  build only these ids   nolandmarks=a,b  skip these   (suppression still applies to all)
import { loadCarved } from './kit/sculpt';
import type { GameContext, System } from '@/core/api';
import { devList } from '@/core/net';
import { geoToWorld } from '@/shared/coords';
import type { LandmarkInstance, LandmarkManifest, LandmarkModule, LandmarksApi, LandmarkState } from './api';
import * as THREE from 'three';
import { look as setEye, hideProxies, preload, pump, scanNaN, thrift, watch, type Thrift } from './thrift';
import { collectSuppressed, collectZones, inZones, osmKey } from './zones';

interface Entry {
  id: string; manifest: LandmarkManifest; x: number; z: number;
  state: LandmarkState; instance: LandmarkInstance | null; error?: string;
  load: (() => Promise<any>) | undefined; group: string; errors: number; token: number; thrift: Thrift[]; /** updates run since it was built */ ticks: number; /** merged, compiled and uploaded: may be drawn */ shown: boolean;
  /** metres at which it still rises above the houses for somebody in the street */ sight: number;
}

const MAX_PARALLEL = 2;

export default function create(): System {
  const entries: Entry[] = [];
  const byId = new Map<string, Entry>();
  let building = 0;
  let mayBuild = false;
  let disposed = false;
  // Standing on a street half a kilometre from the water you cannot see the port behind the houses: do not draw it.
  let inland = false; const seen = { x: 1e9, y: 0, z: 0 };
  function look(ctx: GameContext) {
    const c = ctx.camera.position; if (Math.hypot(c.x - seen.x, c.y - seen.y, c.z - seen.z) < 12) return;
    seen.x = c.x; seen.y = c.y; seen.z = c.z; inland = c.y - ctx.terrain.heightAt(c.x, c.z) < 6;
    for (let i = 0; inland && i < 32; i++) { const a = (i / 16) * Math.PI * 2, r = i < 16 ? 500 : 250; if (ctx.terrain.waterAt(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r) === 1) inland = false; }
  }
  // the first arrival is behind the title: everything within HOME metres is there before the world calls itself settled
  const HOME = 600; let calm = false, held = false, near = 0; const vel = { x: 0, z: 0 }, last = { x: NaN, z: NaN };
  let nan = 0; // meshes with NaN found by the dev check

  function register(ctx: GameContext, e: Entry) {
    const c = e.instance?.collision;
    if (!c) return;
    ctx.collision.removeGroup(e.group);
    if (c.statics?.length) ctx.collision.addStatic(e.group, c.statics);
    if (c.surfaces?.length) ctx.collision.addSurfaces(e.group, c.surfaces);
  }

  function unload(ctx: GameContext, e: Entry) {
    e.token++;
    const inst = e.instance;
    e.instance = null; e.shown = false;
    e.state = 'idle';
    for (const t of e.thrift.splice(0)) t.dispose();
    if (!inst) return;
    ctx.scene.remove(inst.object);
    if (inst.low) ctx.scene.remove(inst.low);
    try { ctx.collision.removeGroup(e.group); } catch (err) { console.error(`[landmarks] ${e.id} collision removal`, err); }
    try { inst.dispose(); } catch (err) { console.error(`[landmarks] ${e.id} dispose threw`, err); }
    ctx.bus.emit('landmark:unloaded', { id: e.id });
  }

  function swap(ctx: GameContext, e: Entry, d: number) {
    const i = e.instance!; if (!e.shown) return;
    // out of the scene graph, not just invisible: hidden trees are still walked every frame
    const raw = ctx.debug.params.has('nothrift');
    const show = (o: THREE.Object3D, on: boolean) => { o.visible = on; if (!raw && on !== (o.parent !== null)) { if (on) ctx.scene.add(o); else ctx.scene.remove(o); } };
    const out = !raw && inland && d > e.sight * (i.object.parent || i.low?.parent ? 1.05 : 0.95);
    if (!i.low) { show(i.object, !out); return; }
    const lim = e.manifest.radius + (e.manifest.lowDistance ?? 400) * ctx.settings.viewScale;
    const near = i.object.visible ? d < lim * 1.05 : d < lim * 0.95; // hysteresis
    show(i.object, near); show(i.low, !near && !out);
  }

  /** cells, far versions and shadow stand-ins; until they arrive the landmark is drawn as built */
  async function save(ctx: GameContext, e: Entry, inst: LandmarkInstance, token: number) {
    if (import.meta.env.DEV && ctx.debug.shot && !ctx.debug.params.has('trace')) nan += scanNaN(e.id, inst.object) + (inst.low ? scanNaN(e.id + ':low', inst.low) : 0);
    const alive = () => !disposed && token === e.token;
    if (ctx.debug.params.has('nothrift')) { e.shown = true; return; }
    // let it live for a moment as built and see what it moves
    const check = watch(e.id, [inst.object, inst.low]), t0 = performance.now(); e.ticks = 0;
    while (alive() && (e.ticks < 30 || performance.now() - t0 < 500) && performance.now() - t0 < 6000) await new Promise((r) => setTimeout(r, 60));
    if (!alive()) return; check();
    for (const [o, far] of [[inst.object, false], [inst.low, true]] as const) {
      if (!o) continue;
      try { const t = await thrift(ctx, e.id, o, far, alive); if (t) { if (alive()) e.thrift.push(t); else t.dispose(); } } catch (err) { console.error(`[landmarks] ${e.id}: thrift failed, drawing it as built`, err); }
    }
    if (!alive()) return;
    // shaders link and buffers travel while nobody is looking; only then does it enter the scene
    try { for (const o of [inst.object, inst.low]) if (o) await ctx.use<any>('post')?.warm?.(o); await preload(ctx, [inst.low, inst.object]); } catch (err) { console.warn(`[landmarks] ${e.id}: warm-up`, err); }
    if (alive()) e.shown = true;
  }

  let carved: Promise<void> | null = null;
  async function load(ctx: GameContext, e: Entry) {
    const token = ++e.token;
    e.state = 'loading';
    building++;
    try {
      const t0 = performance.now();
      const mod: LandmarkModule = (await e.load!()).default;
      if (!mod || typeof mod.build !== 'function') throw new Error('default export has no build(ctx)');
      await (carved ??= ctx.debug.params.has('carve') ? Promise.resolve() : loadCarved('/assets/models/landmarks-sculpt.bin.gz'));
      const inst = await mod.build(ctx);
      if (disposed || token !== e.token) { inst.dispose(); return; }
      e.instance = inst;
      e.state = 'ready';
      hideProxies(ctx, inst.object); if (inst.low) hideProxies(ctx, inst.low);
      inst.object.name ||= `landmark:${e.id}`;
      inst.object.updateMatrixWorld(true);
      inst.object.userData.system = 'landmarks';
      { const b = new THREE.Box3().setFromObject(inst.object); e.sight = e.manifest.radius + Math.min(2500, Math.max(250, (b.max.y - b.min.y) * 60)); }
      if (inst.low) { inst.low.userData.system = 'landmarks'; inst.low.name ||= `landmark:${e.id}:low`; inst.low.updateMatrixWorld(true); }
      register(ctx, e);
      ctx.bus.emit('landmark:ready', { id: e.id });
      const job = save(ctx, e, inst, token); if (ctx.debug.shot || !calm) void ctx.busy.track(job, 'landmark:thrift:' + e.id);
      console.log(`[landmarks] ${e.id} ready (${(performance.now() - t0).toFixed(0)} ms)`);
    } catch (err: any) {
      if (token === e.token) { e.state = 'failed'; e.error = String(err?.stack || err); }
      console.error(`[landmarks] "${e.id}" failed to build:`, err);
    } finally { building--; }
  }

  return {
    name: 'landmarks',
    order: 60, // before the static world so `suppressed` / `cleared` exist when other layers init

    async init(ctx) {
      const only = ctx.debug.params.get('landmarks')?.split(',').filter(Boolean);
      const skip = new Set(ctx.debug.params.get('nolandmarks')?.split(',') ?? []);
      const suppressed = new Set<string>();
      let zones: ReturnType<typeof collectZones> = {};

      const addAll = (found: { id: string; manifest: LandmarkManifest; load?: () => Promise<any> }[]) => {
        for (const { id, manifest: m, load: lazy } of found) {
          if (id.startsWith('_')) continue;
          const known = byId.get(id);
          if (known) { if (lazy && !known.load && !(only && !only.includes(id)) && !skip.has(id)) known.load = lazy; continue; }
          if (!m || !Number.isFinite(m.lat) || !Number.isFinite(m.lon)) { console.error(`[landmarks] bad manifest: ${id}`); continue; }
          const p = geoToWorld(m.lat, m.lon);
          const e: Entry = {
            id, manifest: m, x: p.x, z: p.z, state: 'idle', instance: null, group: `landmark:${id}`, errors: 0, token: 0, thrift: [], sight: 1e9, ticks: 0, shown: false,
            load: (only && !only.includes(id)) || skip.has(id) ? undefined : lazy,
          };
          entries.push(e); byId.set(id, e);
        }
        const ms = entries.map((e) => e.manifest);
        for (const k of collectSuppressed(ms)) suppressed.add(k);
        try { zones = collectZones(ms); } catch (e) { console.error('[landmarks] bad clear zones', e); }
      };

      // In dev the folder list comes live from disk (the bundler's glob goes stale with HMR off); a build uses the glob.
      const scanDev = async (): Promise<boolean> => {
        const [withManifest, withIndex] = await Promise.all([devList('src/landmarks', 'manifest.json'), devList('src/landmarks', 'index.ts')]);
        if (!withManifest) return false;
        const has = new Set(withIndex ?? []);
        const fresh = withManifest.filter((id) => { const k = byId.get(id); return !k || (!k.load && has.has(id)); });
        const found = await Promise.all(fresh.map(async (id) => {
          const load = has.has(id) ? () => import(/* @vite-ignore */ `/src/landmarks/${id}/index.ts`) : undefined;
          const known = byId.get(id);
          if (known) return { id, manifest: known.manifest, load };
          try {
            const r = await fetch(`/src/landmarks/${id}/manifest.json`, { cache: 'no-store' });
            return { id, manifest: (await r.json()) as LandmarkManifest, load };
          } catch (e) { console.error(`[landmarks] cannot read manifest of "${id}"`, e); return null; }
        }));
        addAll(found.filter((f) => f !== null));
        return true;
      };
      if (await scanDev()) {
        if (!ctx.debug.shot) { const t = setInterval(() => { if (disposed) clearInterval(t); else void scanDev(); }, 5000); }
      } else {
        const manifests = import.meta.glob('../../landmarks/*/manifest.json', { eager: true, import: 'default' }) as Record<string, LandmarkManifest>;
        const modules = import.meta.glob('../../landmarks/*/index.ts') as Record<string, () => Promise<any>>;
        addAll(Object.entries(manifests).map(([path, manifest]) => ({ id: path.split('/').slice(-2)[0], manifest, load: modules[path.replace('manifest.json', 'index.ts')] })));
      }

      const api: LandmarksApi = {
        suppressed,
        cleared: (layer, x, z) => inZones(zones[layer], x, z) || inZones(zones['*'], x, z),
        isSuppressed: (t, id) => suppressed.has(osmKey(t, id)),
        list: entries,
        get: (id) => byId.get(id),
        get nan() { return nan; },
      };
      ctx.provide('landmarks', api);

      // Build on the real terrain with real textures; only wait for systems that this page actually loads (?sys= / ?nosys=).
      const p = ctx.debug.params, sysOnly = p.get('sys')?.split(','), sysNot = p.get('nosys')?.split(',') ?? [];
      const need = ['terrain', 'textures'].filter((n) => (!sysOnly || sysOnly.includes(n)) && !sysNot.includes(n));
      const gate = Promise.race([Promise.all(need.map((n) => ctx.when(n))), new Promise((r) => setTimeout(r, 8000))]);
      void ctx.busy.track(gate, 'landmarks:gate').then(() => { mayBuild = true; });
      ctx.bus.on('terrain:ready', () => { for (const e of entries) if (e.state !== 'idle') unload(ctx, e); });
      ctx.bus.on('service:provided', (s) => {
        if (s.name === 'collision') for (const e of entries) if (e.instance) register(ctx, e);
      });
    },

    update(dt, ctx) {
      if (!mayBuild) return;
      try { look(ctx); } catch { inland = false; }
      const sharp = Math.max(0.8, (ctx.renderer.domElement.height / 900) * (0.577 / Math.tan((ctx.camera.fov * Math.PI) / 360)));
      setEye(ctx.camera.position, sharp);
      pump(calm ? 3 << 20 : 48 << 20);
      if (!held && !calm) { held = true; ctx.busy.begin(); }
      // where will we be in twenty seconds: a tram or a car reaches a landmark long before a walker does
      if (dt > 0 && last.x === last.x) { const k = Math.min(1, dt * 0.8), vx = (ctx.focus.x - last.x) / dt, vz = (ctx.focus.z - last.z) / dt; if (Math.hypot(vx, vz) < 60) { vel.x += (vx - vel.x) * k; vel.z += (vz - vel.z) * k; } else vel.x = vel.z = 0; }
      last.x = ctx.focus.x; last.z = ctx.focus.z; near = 0;
      let best: Entry | null = null, bestD = Infinity;
      for (const e of entries) {
        const d = Math.hypot(ctx.focus.x - e.x, ctx.focus.z - e.z);
        const lim = (e.manifest.loadDistance ?? 1500) * Math.max(0.6, ctx.settings.viewScale);
        const soon = Math.min(d, Math.hypot(ctx.focus.x + vel.x * 20 - e.x, ctx.focus.z + vel.z * 20 - e.z));
        if (d < HOME + e.manifest.radius && d < lim && e.load && !e.shown && e.state !== 'failed') near++;
        if (e.state === 'idle' && e.load && soon < lim && soon < bestD) { best = e; bestD = soon; }
        else if (e.state === 'loading' && soon > lim * 1.25) unload(ctx, e);
        else if (e.instance) {
          if (soon > lim * 1.15 + 50) { unload(ctx, e); continue; }
          if (e.errors < 10) {
            // one landmark's trouble stays its own: the core switches off a system whose update throws
            try { swap(ctx, e, d); if (e.ticks++ < 30 || !e.shown) e.instance.object.visible = true; /* off the scene it is not drawn, but its update runs in full while we watch what moves */ if (typeof e.instance.update === 'function') e.instance.update(dt, ctx); } catch (err) {
              if (++e.errors <= 3 || e.errors === 10) console.error(`[landmarks] ${e.id}.update threw${e.errors === 10 ? ' (disabled)' : ''}`, err);
            }
          }
        }
      }
      if (held && !near && entries.length) { held = false; calm = true; ctx.busy.end(); }
      if (best && building < (calm ? 1 : MAX_PARALLEL)) { const job = load(ctx, best); if (ctx.debug.shot || !calm) void ctx.busy.track(job, 'landmark:' + best.id); }
    },

    dispose() { disposed = true; },
  };
}
