// Player: walker + body + cameras + interaction + mounting + spawn / teleport. API: ./api.ts, docs/contracts/player.md
import * as THREE from 'three';
import type { GameContext, PlayerMode, StaticShape, System } from '@/core/api';
import { WORLD_BOUNDS, geoToWorld } from '@/shared/coords';
import type { CollisionApiEx } from '@/systems/collision/api';
import type { InputApiEx } from '@/systems/input/api';
import type { InteractApi, Interaction, Mountable, PlayerApi } from './api';
import { Body } from './body';
import { Cameras } from './cameras';
import { HEIGHT, RADIUS, Walker, type Intent } from './controller';
import { Interact } from './interact';
import { Fade } from './fade';

const D2R = Math.PI / 180;
const SAVE = 'odessa.player';
const deg = (r: number) => ((r / D2R) % 360 + 360) % 360;
/** between the Duke and the first step, looking down the stairs to the sea */
const HOME = { lat: 46.48817, lon: 30.74127, heading: 52 };
const L = (ctx: GameContext, en: string, ru: string, uk: string) => (ctx.settings.lang === 'ru' ? ru : ctx.settings.lang === 'uk' ? uk : en);

export default function create(): System {
  let ctx: GameContext, walker: Walker, body: Body, cams: Cameras, fade: Fade;
  const interact = new Interact();
  const position = new THREE.Vector3(), velocity = new THREE.Vector3(), feet = new THREE.Vector3();
  const frozen = new Set<string>();
  let mounted: Mountable | null = null, mode: PlayerMode = 'foot', surface = 'asphalt';
  let teleporting = false, placed = false, tpId = 0, autoWalk = false, bodyIn = false;
  let haulOff: (() => void) | null = null, hadCam = true, wasSeen = true;
  let saveT = 0, edgeT = 0, benchT = 0, mountT = 0, wasSprint = false;
  let bench: Interaction[] = [], sitObj: THREE.Object3D | null = null;
  const intent: Intent = { x: 0, z: 0, sprint: false, jump: false, jumpHeld: false, face: null };

  const col = () => ctx.collision as unknown as CollisionApiEx;
  const setMode = (m: PlayerMode) => { if (m !== mode) { mode = m; ctx.bus.emit('player:mode', { mode: m }); } };
  const solid = (on: boolean) => { if (on === bodyIn) return; bodyIn = on; if (on) ctx.collision.addDynamic(walker.body); else ctx.collision.removeDynamic(walker.body); };

  /** still surface incl. waves, or null on land */
  const waterLevel = (x: number, z: number, ground: number): number | null => {
    const sea = ctx.use<{ levelAt?(x: number, z: number): number | null }>('sea');
    if (sea?.levelAt) return sea.levelAt(x, z);
    const T = ctx.terrain as GameContext['terrain'] & { waterLevelAt?(x: number, z: number): number | null };
    const w = T.waterAt(x, z);
    if (w === 1) return 0;
    if (w === 2) return T.waterLevelAt?.(x, z) ?? null;
    // the mask has 8 m cells: also accept shallow ground next to a sea cell
    if (ground < 0 && (T.waterAt(x + 8, z) === 1 || T.waterAt(x - 8, z) === 1 || T.waterAt(x, z + 8) === 1 || T.waterAt(x, z - 8) === 1)) return 0;
    return null;
  };

  const surfaceNow = (): string => {
    if (walker.swimming || walker.wade > 0.12) return 'water';
    const s = walker.support;
    if (s.kind === 'static') return s.tag === 'parked-car' || s.tag === 'vehicle' ? 'metal' : 'concrete';
    if (s.kind === 'surface') { const t = s.tag ?? ''; if (GROUNDS.has(t)) return t; return /pier|wood|deck/.test(t) ? 'wood' : /metal|grate/.test(t) ? 'metal' : /stair|step|granite|stone|quay/.test(t) ? 'stone' : /sand/.test(t) ? 'sand' : 'concrete'; }
    const r = ctx.use<{ surfaceAt?(x: number, z: number): any }>('roads')?.surfaceAt?.(walker.pos.x, walker.pos.z);
    const kind = typeof r === 'string' ? r : r?.kind;
    if (kind) return kind;
    const c = (ctx.terrain as any).coverAt?.(walker.pos.x, walker.pos.z);
    const names = ['sand', 'sand', 'sand_wet', 'dirt', 'grass', 'grass', 'grass', 'dirt', 'grass', 'concrete', 'ballast', 'grass', 'dirt', 'dirt', 'dirt', 'grass', 'stone', 'grass', 'dirt', 'asphalt'];
    return names[c] ?? 'dirt';
  };

  // ───────────────────────────────────────────── mounting
  const mount = (m: Mountable): boolean => {
    if (mounted || teleporting || mode === 'cutscene' || walker.climb >= 0) return false;
    mounted = m; mountT = 0; autoWalk = false; body.emote = 'none';
    solid(false);
    walker.swimming = false; walker.vel.set(0, 0, 0);
    api.vehicle = m; api.object = m.object;
    if (m.kind !== 'seat') setMode(m.kind === 'boat' ? 'boat' : m.drive || m.kind === 'car' || m.kind === 'bike' ? 'vehicle' : 'transit');
    try { m.onEnter?.(ctx); } catch (e) { console.error('[player] onEnter', e); }
    ctx.bus.emit('player:mount', { kind: m.kind, mountable: m });
    return true;
  };
  const leave = (to: THREE.Vector3 | null) => {
    const m = mounted; if (!m) return;
    mounted = null; api.vehicle = null; api.object = body.root;
    try { m.onExit?.(ctx); } catch (e) { console.error('[player] onExit', e); }
    if (to) {
      let { x, z } = to; const y0 = ctx.collision.groundAt(x, z, to.y, 0.8), y = Math.abs(y0 - to.y) < 3 ? y0 : to.y;
      if (col().isClear && !col().isClear(x, z, RADIUS, y + 0.4, y + HEIGHT)) {
        // nearest free spot on the same level
        search: for (let d = 0.4; d < 4; d += 0.4) for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, py = ctx.collision.groundAt(px, pz, y, 0.6);
          if (Math.abs(py - y) < 0.7 && col().isClear(px, pz, RADIUS, py + 0.4, py + HEIGHT)) { x = px; z = pz; break search; }
        }
      }
      walker.place(x, ctx.collision.groundAt(x, z, y, 0.8), z, api.heading * D2R);
    }
    solid(true); setMode('foot'); mountT = 0;
    ctx.bus.emit('player:unmount', { kind: m.kind, mountable: m });
  };
  const unmount = (): boolean => {
    if (!mounted) return false;
    let p: THREE.Vector3 | null = null;
    try { p = mounted.exitPoint(); } catch (e) { console.error('[player] exitPoint', e); p = position.clone(); }
    if (!p) { ctx.ui.toast(mounted.cannotExitText ?? L(ctx, 'Not while it is moving', 'На ходу не выходят', 'На ходу не виходять'), { ms: 1500 }); return false; }
    leave(p); return true;
  };
  const sit = (at: THREE.Vector3, heading: number): boolean => {
    const back = walker.pos.clone();
    sitObj ??= new THREE.Object3D();
    const o = sitObj; o.position.copy(at); o.rotation.set(0, -heading * D2R, 0); o.updateMatrixWorld(true);
    const f = new THREE.Vector3(Math.sin(heading * D2R), 0, -Math.cos(heading * D2R));
    return mount({
      kind: 'seat', object: o, seat: o, camera: { distance: 3.6, height: 1.2 }, speed: 0, pose: 'sit',
      exitPoint: () => { const p = at.clone().addScaledVector(f, 0.65), y = ctx.collision.groundAt(p.x, p.z, at.y, 0); p.y = y; return at.y - y < 1.5 ? p : back; },
    });
  };

  /** benches registered as statics with tag 'bench' are sittable without anybody writing an interaction for them */
  const findBench = () => {
    bench = [];
    if (mounted || walker.swimming || !walker.grounded) return;
    let best: Extract<StaticShape, { kind: string }> | null = null, bd = 9;
    const p = walker.pos;
    ctx.collision.query(p.x, p.z, 1.7, (s) => {
      if (!('kind' in s) || s.tag !== 'bench' || Math.abs(s.y0 - p.y) > 1.2) return;
      const c = centre(s), d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = s; }
    });
    if (!best) return;
    const s = best as StaticShape, c = centre(s), ref = (s.ref ?? {}) as { heading?: number; seatY?: number; x?: number; z?: number };
    let heading = ref.heading;
    if (heading === undefined) { // face across the long side, toward where we stand
      const n = c.ang + Math.PI / 2, a = Math.sin(n), b = -Math.cos(n), side = (p.x - c.x) * a + (p.z - c.z) * b >= 0 ? 0 : Math.PI;
      heading = deg(n + side);
    }
    const at = new THREE.Vector3(ref.x ?? c.x, ref.seatY ?? s.y0 + 0.45, ref.z ?? c.z);
    bench = [{ id: '~bench', position: at, radius: 2.6, priority: -1, label: L(ctx, 'Sit down', 'Присесть', 'Присісти'), onUse: () => { sit(at, heading!); } }];
  };
  const centre = (s: StaticShape) => {
    if (s.kind === 'circle') return { x: s.x, z: s.z, ang: 0 };
    if (s.kind === 'segment') return { x: (s.ax + s.bx) / 2, z: (s.az + s.bz) / 2, ang: Math.atan2(s.bx - s.ax, -(s.bz - s.az)) };
    let x = 0, z = 0, L2 = 0, ang = 0; const r = s.ring, n = r.length / 2;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { x += r[i] / n; z += r[i + 1] / n; const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], l = dx * dx + dz * dz; if (l > L2) { L2 = l; ang = Math.atan2(dx, -dz); } }
    return { x, z, ang };
  };

  // ───────────────────────────────────────────── arriving somewhere
  const arrive = async (x: number, z: number, heading: number | undefined, y: number | undefined, boot: boolean) => {
    const id = ++tpId; teleporting = true;
    const quiet = ctx.debug.shot || ctx.debug.freeCam;
    if (mounted) leave(null);
    try {
      if (!quiet) await fade.to(1, boot ? 0 : 0.28);
      if (id !== tpId) return;
      // do not drop anybody into the flat stub world — unless there is no terrain system to wait for
      const until = performance.now() + 25000, w = window as any;
      while (boot && !ctx.terrain.ready && performance.now() < until && !(w.__ready && !w.__odessa.systems.terrain)) await wait(50);
      const put = () => {
        const gy = y !== undefined ? ctx.collision.groundAt(x, z, y, 0.6) : ctx.collision.groundAt(x, z);
        walker.place(x, y !== undefined && y - gy < 1.5 ? gy : y ?? gy, z, heading !== undefined ? heading * D2R : walker.yaw);
        const lvl = waterLevel(x, z, walker.pos.y);
        if (lvl !== null && lvl - walker.pos.y > 1.4 && walker.support.kind !== 'surface') { walker.pos.y = lvl; walker.swimming = true; walker.grounded = false; }
        position.copy(walker.pos); feet.copy(position); ctx.focus.copy(position); placed = true;
      };
      put();
      cams.reset(walker.yaw); setMode('foot'); solid(false);
      ctx.bus.emit('player:teleport', { x, z });
      // let the streamers see the new focus, then wait until they have calmed down
      const t0 = performance.now(); let calm = 0;
      while (performance.now() - t0 < (boot ? 15000 : 8000) && calm < 12) { await frame(); if (id !== tpId) return; calm = ctx.busy.count === 0 ? calm + 1 : 0; put(); }
      const c = col();
      const inWater = waterLevel(x, z, walker.pos.y);
      if (c.isClear && !(inWater !== null && inWater > walker.pos.y + 1.3) && !c.isClear(x, z, RADIUS, walker.pos.y + 0.45, walker.pos.y + HEIGHT)) {
        const f = c.findClear(x, z, RADIUS + 0.1, 60);
        if (f) { x = f.x; z = f.z; y = undefined; put(); }
      }
    } catch (e) { console.error('[player] arrive', e); } finally {
      if (id === tpId) {
        teleporting = false; placed = true; solid(true);
        ctx.bus.emit('player:arrived', { x, z });
        if (!quiet) void fade.to(0, boot ? 1.1 : 0.45);
        save();
      }
    }
  };
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

  const save = () => {
    if (!placed || teleporting || ctx.debug.freeCam || ctx.debug.shot || ctx.debug.params.has('playertest')) return;
    try { localStorage.setItem(SAVE, JSON.stringify({ x: +position.x.toFixed(2), y: +position.y.toFixed(2), z: +position.z.toFixed(2), h: Math.round(deg(cams.yaw)) })); } catch { /* private mode */ }
  };
  const spawnPoint = (): { x: number; z: number; h: number; y?: number } => {
    const p = ctx.debug.params.get('spawn');
    if (p) { const [la, lo, h = 0] = p.split(',').map(Number); if (Number.isFinite(la + lo)) return { ...geoToWorld(la, lo), h }; }
    if (!ctx.debug.shot) try {
      const s = JSON.parse(localStorage.getItem(SAVE) || 'null');
      if (s && [s.x, s.y, s.z, s.h].every(Number.isFinite) && s.x > WORLD_BOUNDS.minX && s.x < WORLD_BOUNDS.maxX && s.z > WORLD_BOUNDS.minZ && s.z < WORLD_BOUNDS.maxZ) return s;
    } catch { /* corrupt save */ }
    return { ...geoToWorld(HOME.lat, HOME.lon), h: HOME.heading };
  };

  // ───────────────────────────────────────────── never trapped, never lost
  const safe: { x: number; y: number; z: number }[] = [];
  const held = new THREE.Vector3(); let heldT = 0, fallT = 0, safeT = 0;
  /** can one walk out of here? at least three of twelve directions lead 0.6 m away */
  const open = (x: number, y: number, z: number) => {
    let n = 0;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, r = ctx.collision.moveCircle(x, z, x + Math.sin(a) * 0.7, z + Math.cos(a) * 0.7, RADIUS, y + 0.42, y + HEIGHT, walker.body);
      if (Math.hypot(r.x - x, r.z - z) > 0.55 && Math.abs(ctx.collision.groundAt(r.x, r.z, y, 1.3) - y) < 1.31) n++;
    }
    return n >= 3;
  };
  const standable = (x: number, y: number, z: number) => col().isClear?.(x, z, RADIUS, y + 0.45, y + HEIGHT, walker.body) !== false && open(x, y, z);
  const rescue = (why: 'wedged' | 'fell' | 'asked', fadeIt: boolean) => {
    const p = walker.pos; let to: { x: number; y: number; z: number } | null = null;
    if (why === 'wedged') search: for (let d = 0.35; d < 5; d += 0.35) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, y = ctx.collision.groundAt(x, z, p.y, 1.3);
      if (Math.abs(y - p.y) < 1.4 && standable(x, y, z)) { to = { x, y, z }; break search; }
    }
    for (let i = safe.length - 1; i >= 0 && !to; i--) { const s = safe[i]; if ((why !== 'asked' || Math.hypot(s.x - p.x, s.z - p.z) > 4) && standable(s.x, s.y, s.z)) to = s; }
    if (!to) { const r = ctx.use<any>('roads')?.nearest?.(p.x, p.z, 400); const x = r?.x ?? p.x, z = r?.z ?? p.z; to = { x, y: ctx.collision.groundAt(x, z), z }; }
    ctx.bus.emit('player:rescued', { why, x: to.x, z: to.z });
    if (fadeIt) void arrive(to.x, to.z, deg(walker.yaw), to.y + 0.05, false); else walker.place(to.x, to.y, to.z);
    heldT = fallT = 0;
  };
  const watch = (dt: number) => {
    const p = walker.pos, busy = walker.climb >= 0 || walker.swimming;
    if ((safeT -= dt) < 0) {
      safeT = 0.5; const l = safe[safe.length - 1];
      if (walker.grounded && !walker.sliding && walker.wade < 0.3 && (!l || Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) > 3) && standable(p.x, p.y, p.z)) { safe.push({ x: p.x, y: p.y, z: p.z }); if (safe.length > 10) safe.shift(); }
    }
    fallT = !walker.grounded && !busy ? fallT + dt : 0;
    if (fallT > 5 || (fallT > 0.8 && p.y < ctx.terrain.heightAt(p.x, p.z) - 2)) { rescue('fell', true); return; }
    if (busy || Math.hypot(intent.x, intent.z) < 0.3 || p.distanceTo(held) > 0.3) { held.copy(p); heldT = 0; return; }
    if ((heldT += dt) < 3) return;
    heldT = 0; if (!walker.grounded || !standable(p.x, p.y, p.z)) rescue('wedged', false); // leaning on a wall is allowed, being walled in is not
  };

  // ───────────────────────────────────────────── service
  const api: PlayerApi = {
    position, velocity, heading: 0, object: null, vehicle: null,
    get mode() { return mode; }, set mode(m: PlayerMode) { setMode(m); },
    teleport(x, z, heading, y) { void arrive(x, z, heading, y, false); },
    mount, unmount, sit,
    get mounted() { return mounted; },
    climbTo(to, seconds = 1.6) { if (!mounted) { walker.swimming = false; walker.startClimb(to, seconds); } },
    unstuck() { if (!teleporting) { if (mounted) leave(null); rescue('asked', true); } },
    emote(n) { if (n === body.emote || (n === 'squat' && (mounted || walker.swimming))) return; body.emote = n; ctx.bus.emit('player:emote', { name: n }); },
    setAvatar(s) { body.setAvatar(s); },
    freeze(k, on) { if (on) frozen.add(k); else frozen.delete(k); },
    get frozen() { return frozen.size > 0; },
    get teleporting() { return teleporting; },
    get grounded() { return walker.grounded; },
    get speed() { return mounted ? Math.abs(mounted.speed) : walker.speed; },
    get surface() { return surface; },
    get cameraMode() { return cams.idle ? 'idle' : cams.mode === 'first' ? 'first' : mounted && mounted.kind !== 'seat' ? 'chase' : 'third'; },
    setCameraMode(m) { cams.mode = m; },
    get lookHeading() { return deg(cams.yaw); }, get lookPitch() { return cams.pitch / D2R; },
    setLook(h, p) { cams.yaw = h * D2R; if (p !== undefined) cams.pitch = p * D2R; },
    returnCamera() { ctx.claimCamera('player'); cams.reset(cams.yaw, cams.pitch); },
  };

  const footEvents = () => {
    const p = walker.pos;
    for (const e of walker.events) {
      if (e.t === 'step') { surface = surfaceNow(); ctx.bus.emit('player:step', { surface, foot: e.foot, speed: walker.speed, volume: Math.min(1, 0.25 + walker.speed / 8), x: p.x, y: p.y, z: p.z }); } else if (e.t === 'jump') ctx.bus.emit('player:jump', { surface });
      else if (e.t === 'land') { surface = surfaceNow(); ctx.bus.emit('player:land', { surface, speed: e.speed }); if (e.speed > 6) (ctx.input as InputApiEx).rumble?.(Math.min(1, e.speed / 14), 160); } else if (e.t === 'splash') ctx.bus.emit('player:splash', { x: p.x, y: p.y, z: p.z, strength: e.strength });
      else if (e.t === 'stroke') ctx.bus.emit('player:stroke', { strength: e.strength });
    }
    walker.events.length = 0;
  };

  /** the map ends in steppe and open sea: slow the player down, then turn them round */
  const worldEdge = () => {
    const B = WORLD_BOUNDS, p = walker.pos, M = 60;
    const nx = p.x < B.minX + M ? 1 : p.x > B.maxX - M ? -1 : 0, nz = p.z < B.minZ + M ? 1 : p.z > B.maxZ - M ? -1 : 0;
    if (!nx && !nz) return;
    const out = Math.max(B.minX + M - p.x, p.x - B.maxX + M, B.minZ + M - p.z, p.z - B.maxZ + M);
    const k = Math.max(0, 1 - out / 25);
    if (intent.x * nx < 0) intent.x *= k; if (intent.z * nz < 0) intent.z *= k;
    if (out > 30) { p.x = Math.max(B.minX + 30, Math.min(B.maxX - 30, p.x)); p.z = Math.max(B.minZ + 30, Math.min(B.maxZ - 30, p.z)); }
    if (ctx.elapsed > edgeT) { edgeT = ctx.elapsed + 14; ctx.ui.toast(L(ctx, 'Beyond this there is no Odessa. Let’s go back.', 'Дальше Одессы нету. Пошли назад.', 'Далі Одеси нема. Ходімо назад.'), { ms: 4200 }); }
  };

  return {
    name: 'player',
    order: 200,
    init(c) {
      ctx = c;
      walker = new Walker(ctx, waterLevel);
      body = new Body(ctx); cams = new Cameras(ctx); fade = new Fade(ctx);
      ctx.scene.add(body.root); api.object = body.root;
      ctx.provide('player', api); ctx.provide<InteractApi>('interact', interact);
      ctx.claimCamera('player');
      const s = spawnPoint();
      walker.place(s.x, s.y ?? ctx.terrain.heightAt(s.x, s.z), s.z, s.h * D2R);
      position.copy(walker.pos); ctx.focus.copy(position); cams.reset(s.h * D2R);
      if (ctx.debug.params.has('playertest')) {
        placed = true;
        import('./playertest').then((t) => t.run(ctx, walker)).catch((e) => console.error('[playertest]', e));
      } else void arrive(s.x, s.z, s.h, s.y, true);
      // heights change under us when the real terrain arrives
      ctx.bus.on('terrain:ready', () => { if (!mounted && !ctx.debug.params.has('playertest')) { const p = walker.pos; walker.place(p.x, ctx.collision.groundAt(p.x, p.z), p.z, walker.yaw); } });
      addEventListener('pagehide', save);
      (ctx.bus as { on(t: string, f: (p: any) => void): void }).on('ui:camera', (e) => { if (e?.fov > 30 && e.fov < 110) cams.baseFov = e.fov; });
    },

    update(dt) {
      if (ctx.debug.params.has('playertest') || !placed) return;
      const inp = ctx.input as InputApiEx, off = teleporting || frozen.size > 0 || inp.captured || mode === 'cutscene';
      mountT += dt;
      if (!off) {
        if (inp.pressed('camera')) cams.mode = cams.mode === 'first' ? 'third' : 'first';
        if (cams.idle && (inp.moveX || inp.moveY || inp.lookX || inp.lookY)) inp.idle = 0;
      }
      const used = teleporting ? false : interact.update(ctx, api, { heading: cams.mode === 'first' || walker.speed < 0.3 ? deg(cams.yaw) : deg(walker.yaw) }, bench);

      if (mounted) {
        const m = mounted;
        if (!off && !used && mountT > 0.35 && (inp.pressed('enterExit') || (m.kind === 'seat' && mountT > 0.7 && (Math.hypot(inp.moveX, inp.moveY) > 0.4 || inp.pressed('interact') || inp.pressed('jump'))))) unmount();
        if (mounted === m && m.drive) { try { m.drive(dt, off ? NEUTRAL : inp, ctx); } catch (e) { console.error('[player] drive', e); } }
        return;
      }
      if (teleporting) return;

      // ── on foot: input relative to the camera
      if (inp.pressed('autoWalk' as any) && !off) autoWalk = !autoWalk;
      let mx = off ? 0 : inp.moveX, my = off ? 0 : inp.moveY;
      if (my < -0.2 || inp.pressed('fwd' as any) || body.emote === 'squat') autoWalk = false;
      if (autoWalk && !off) my = 1;
      const s = Math.sin(cams.yaw), k = Math.cos(cams.yaw);
      intent.x = mx * k + my * s; intent.z = mx * s - my * k;
      intent.sprint = !off && inp.down('sprint'); intent.jump = !off && inp.pressed('jump'); intent.jumpHeld = !off && inp.down('jump');
      intent.face = cams.mode === 'first' ? cams.yaw : null;
      wasSprint = intent.sprint;
      if (!off) {
        if (inp.pressed('crouch')) api.emote(body.emote === 'squat' ? 'none' : 'squat');
        if (inp.pressed('greet' as any)) api.emote('wave');
        if (inp.pressed('unstuck' as any)) { api.unstuck(); return; }
        if (body.emote === 'squat' && (mx || my || intent.jump)) api.emote('none');
      }
      worldEdge();
      walker.stepLength = body.stepLength;
      walker.update(dt, intent);
      // guard: under the world (missing floor, bad teleport) → back on top
      const p = walker.pos, g = ctx.terrain.heightAt(p.x, p.z);
      if (!Number.isFinite(p.x + p.y + p.z)) { const h = spawnPoint(); walker.place(h.x, ctx.collision.groundAt(h.x, h.z), h.z); } else if (p.y < g - 25 && !walker.swimming) walker.place(p.x, ctx.collision.groundAt(p.x, p.z), p.z);
      footEvents(); watch(dt); if (teleporting) return;
      const haul = walker.swimming && walker.canHaul;
      if (haul && !haulOff) haulOff = ctx.ui.hint('jump', L(ctx, 'Climb out', 'Вылезти на берег', 'Вилізти на берег')); else if (!haul && haulOff) { haulOff(); haulOff = null; }
      setMode(walker.swimming ? 'swim' : 'foot');
      if ((benchT -= dt) < 0) { benchT = 0.2; findBench(); surface = surfaceNow(); }
    },

    lateUpdate(dt) {
      if (!placed) return;
      let mountYaw = 0;
      if (mounted) {
        const m = mounted, o = m.object;
        o.updateWorldMatrix(true, false);
        const flip = m.front === '+z' ? Math.PI : 0, e = o.matrixWorld.elements;
        mountYaw = Math.atan2(-e[8], e[10]) + flip; // compass yaw of local −Z
        const px = position.x, pz = position.z, py = position.y;
        if (m.seat) {
          m.seat.updateWorldMatrix(true, false);
          m.seat.matrixWorld.decompose(body.root.position, body.root.quaternion, tmpS);
          if (flip) body.root.quaternion.multiply(FLIP);
        }
        position.set(e[12], e[13], e[14]);
        if (m.kind === 'seat') { feet.copy(position); } else feet.copy(position);
        if (dt > 0) velocity.set((position.x - px) / dt, (position.y - py) / dt, (position.z - pz) / dt);
        api.heading = deg(mountYaw);
        walker.pos.copy(position); walker.yaw = mountYaw; walker.vel.set(0, 0, 0); walker.yawRate = 0; walker.grounded = true; walker.wade = 0;
      } else {
        const l = walker.lead;
        position.copy(walker.pos); velocity.copy(walker.vel); api.heading = deg(walker.yaw);
        feet.set(position.x + velocity.x * l, position.y + walker.yOff + (walker.grounded || walker.swimming ? 0 : velocity.y * l), position.z + velocity.z * l);
        body.root.position.copy(feet); body.root.rotation.set(0, -walker.yaw, 0);
      }
      body.update(dt, walker, mounted, wasSprint);

      if (!ctx.debug.freeCam) {
        ctx.focus.copy(position);
        const mine = ctx.cameraOwner === 'player';
        if (mine) cams.update(dt, { walker, mounted, feet, mountYaw });
        const seen = !(mine && cams.hideBody) && !(mounted && !mounted.seat);
        // while somebody else films (photo mode, title) they may hide the figure themselves: set it once and leave it alone
        if (mine || hadCam || seen !== wasSeen) body.visible = seen;
        hadCam = mine; wasSeen = seen;
      } else body.visible = ctx.debug.params.has('showplayer');
      if ((saveT += dt) > 5) { saveT = 0; save(); }
    },
  };
}
const tmpS = new THREE.Vector3(), FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const GROUNDS = new Set(['asphalt', 'sett', 'slabs', 'tiles', 'concrete', 'dirt', 'gravel', 'ballast', 'grass', 'sand', 'wood', 'metal', 'stone', 'carpet']);
const NEUTRAL = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, down: () => false, pressed: () => false, captured: true } as any;
