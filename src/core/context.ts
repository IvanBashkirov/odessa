import * as THREE from 'three';
import type {
  Bus, Busy, CollisionApi, DebugState, Events, GameContext, GfxApi, InputApi, PlayerState,
  Settings, TerrainApi, TexSet, TimeApi, UiApi, Quality,
} from './api';

// ───────────────────────────────────────────────────────────── bus
export function createBus(): Bus {
  const map = new Map<string, Set<(p: any) => void>>();
  return {
    on(type, fn) {
      let s = map.get(type as string);
      if (!s) map.set(type as string, (s = new Set()));
      s.add(fn as any);
      return () => s!.delete(fn as any);
    },
    emit(type, payload) {
      const s = map.get(type as string);
      if (!s) return;
      for (const fn of [...s]) {
        try { fn(payload); } catch (e) { console.error(`[bus] handler for ${String(type)} threw`, e); }
      }
    },
  };
}

// ───────────────────────────────────────────────────────────── settings
const QUALITY: Record<Quality, { viewScale: number; density: number; shadows: boolean; post: boolean; pixelRatio: number }> = {
  low: { viewScale: 0.55, density: 0.4, shadows: false, post: false, pixelRatio: 1 },
  medium: { viewScale: 0.8, density: 0.7, shadows: true, post: true, pixelRatio: 1 },
  high: { viewScale: 1, density: 1, shadows: true, post: true, pixelRatio: 1.5 },
  ultra: { viewScale: 1.5, density: 1.3, shadows: true, post: true, pixelRatio: 2 },
};
export function qualityPreset(q: Quality) { return QUALITY[q]; }

function createSettings(bus: Bus, params: URLSearchParams): Settings {
  // order: URL, the player's own choice, what the last visit measured on this machine (boot.ts `autoQuality`), high
  const q = (params.get('q') as Quality) || (localStorage.getItem('odessa.quality') as Quality) || (localStorage.getItem('odessa.quality.auto') as Quality) || 'high';
  const quality: Quality = q in QUALITY ? q : 'high';
  const s: Settings = {
    quality,
    viewScale: QUALITY[quality].viewScale,
    density: QUALITY[quality].density,
    shadows: QUALITY[quality].shadows,
    post: QUALITY[quality].post,
    lang: ((params.get('lang') || localStorage.getItem('odessa.lang') || 'en') as Settings['lang']),
    hud: params.get('hud') !== '0' && params.get('shot') !== '1',
    set(k, v) {
      (s as any)[k] = v;
      if (k === 'quality') {
        const p = QUALITY[v as Quality];
        s.viewScale = p.viewScale; s.density = p.density; s.shadows = p.shadows; s.post = p.post;
        localStorage.setItem('odessa.quality', String(v));
      }
      if (k === 'lang') localStorage.setItem('odessa.lang', String(v));
      bus.emit('settings:changed', { key: k as string });
    },
  };
  return s;
}

// ───────────────────────────────────────────────────────────── stubs
const STUB = Symbol('stub');

function stubTerrain(): TerrainApi {
  return {
    ready: false,
    heightAt: () => 0,
    normalAt: (_x, _z, out = new THREE.Vector3()) => out.set(0, 1, 0),
    waterAt: () => 0,
    [STUB]: true,
  } as TerrainApi;
}

function stubTime(params: URLSearchParams): TimeApi {
  const t: TimeApi = {
    hours: params.has('t') ? Number(params.get('t')) : 18.4,
    speed: 0,
    night: 0,
    sunDir: new THREE.Vector3(-0.6, 0.55, 0.35).normalize(),
    set(h) { t.hours = ((h % 24) + 24) % 24; },
    [STUB]: true,
  } as TimeApi;
  return t;
}

const flatTex = new Map<string, TexSet>();
function flatTexSet(name: string): TexSet {
  let t = flatTex.get(name);
  if (!t) {
    const data = new Uint8Array([200, 200, 200, 255]);
    const map = new THREE.DataTexture(data, 1, 1);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;
    t = { map, repeatMeters: 2 };
    flatTex.set(name, t);
  }
  return t;
}

/** Texture lookup every GfxApi implementation should delegate to: the 'textures' service if present, else flat grey. */
export function texLookup(ctx: GameContext, name: string): TexSet {
  const lib = ctx.use<{ get(name: string): TexSet | undefined }>('textures');
  return lib?.get(name) ?? flatTexSet(name);
}

function stubGfx(ctx: () => GameContext): GfxApi {
  return {
    prepMaterial: (m) => m,
    tex: (name) => texLookup(ctx(), name),
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.6, 0.55, 0.35).normalize() },
      uSunColor: { value: new THREE.Color(1, 0.93, 0.8) },
      uAmbientColor: { value: new THREE.Color(0.55, 0.65, 0.8) },
      uNight: { value: 0 },
      uWind: { value: new THREE.Vector2(0.6, 0.3) },
    },
    render: null,
    [STUB]: true,
  } as GfxApi;
}

function stubCollision(ctx: () => GameContext): CollisionApi {
  return {
    addStatic() {}, addSurfaces() {}, removeGroup() {},
    groundAt: (x, z) => ctx().terrain.heightAt(x, z),
    moveCircle: (_fx, _fz, tx, tz) => ({ x: tx, z: tz, hit: false, nx: 0, nz: 0 }),
    raycast: () => null,
    query() {},
    addDynamic() {}, removeDynamic() {},
    [STUB]: true,
  } as CollisionApi;
}

function stubInput(): InputApi {
  return { moveX: 0, moveY: 0, lookX: 0, lookY: 0, down: () => false, pressed: () => false, captured: false, [STUB]: true } as InputApi;
}

function stubUi(): UiApi {
  return {
    toast: (t) => console.log('[toast]', t),
    banner: (t, s) => console.log('[banner]', t, s ?? ''),
    hint: () => () => {},
    subtitle: (sp, t, g) => console.log('[subtitle]', sp, t, g ?? ''),
    root: document.getElementById('ui-root') as HTMLElement,
    [STUB]: true,
  } as UiApi;
}

function stubPlayer(ctx: () => GameContext): PlayerState {
  const p: PlayerState = {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    heading: 0,
    mode: 'foot',
    object: null,
    vehicle: null,
    teleport(x, z, heading, y) {
      p.position.set(x, y ?? ctx().collision.groundAt(x, z), z);
      if (heading !== undefined) p.heading = heading;
      ctx().bus.emit('player:teleport', { x, z });
    },
    [STUB]: true,
  } as PlayerState;
  return p;
}

// ───────────────────────────────────────────────────────────── context
export function createContext(canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer): GameContext {
  const params = new URLSearchParams(location.search);
  const bus = createBus();
  const services = new Map<string, any>();
  const waiters = new Map<string, ((v: any) => void)[]>();

  const busy: Busy = {
    count: 0,
    begin() { busy.count++; },
    end() { busy.count = Math.max(0, busy.count - 1); },
    track(p) { busy.count++; return p.finally(() => { busy.count = Math.max(0, busy.count - 1); }); },
  };
  const debug: DebugState = {
    freeCam: params.has('cam') || params.has('camw'),
    shot: params.get('shot') === '1',
    params,
  };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.3, 40000);
  camera.position.set(0, 60, 120);

  const isReal = (v: any) => v !== undefined && !v[STUB];

  const ctx: GameContext = {
    canvas, renderer, scene, camera, bus, busy, debug,
    settings: createSettings(bus, params),
    focus: new THREE.Vector3(),
    elapsed: 0,
    frame: 0,
    get terrain() { return services.get('terrain') as TerrainApi; },
    get time() { return services.get('time') as TimeApi; },
    get gfx() { return services.get('gfx') as GfxApi; },
    get collision() { return services.get('collision') as CollisionApi; },
    get input() { return services.get('input') as InputApi; },
    get ui() { return services.get('ui') as UiApi; },
    get player() { return services.get('player') as PlayerState; },
    provide(name, impl) {
      services.set(name, impl);
      const w = waiters.get(name);
      if (w && isReal(impl)) { waiters.delete(name); for (const fn of w) fn(impl); }
      bus.emit('service:provided', { name });
    },
    use(name) { return services.get(name); },
    has(name) { return isReal(services.get(name)); },
    when(name) {
      const cur = services.get(name);
      if (isReal(cur)) return Promise.resolve(cur);
      return new Promise((res) => {
        let w = waiters.get(name);
        if (!w) waiters.set(name, (w = []));
        w.push(res);
      });
    },
    cameraOwner: null,
    claimCamera(owner) {
      if (debug.freeCam) return false;
      ctx.cameraOwner = owner;
      return true;
    },
  };

  services.set('terrain', stubTerrain());
  services.set('time', stubTime(params));
  services.set('gfx', stubGfx(() => ctx));
  services.set('collision', stubCollision(() => ctx));
  services.set('input', stubInput());
  services.set('ui', stubUi());
  services.set('player', stubPlayer(() => ctx));
  return ctx;
}
