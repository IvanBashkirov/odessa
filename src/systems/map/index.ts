// Map system: vector plan data, minimap painter, full map screen, address search, waypoint + GPS, fly-in arrival.
import './map.css';
import * as THREE from 'three';
import type { GameContext, System } from '@/core/api';
import type { UiService } from '@/systems/ui/api';
import type { RoadsApi } from '@/systems/roads/api';
import type { PlayerApi } from '@/systems/player/api';
import type {} from '@/systems/gazetteer/api';
import { fetchJson } from '@/core/net';
import { distToSegSq, headingToDirSafe } from './util';
import { prefs, savePrefs } from '@/systems/ui/prefs';
import type { MapApi, Waypoint } from './api';
import { MapData } from './data';
import { arrow, drawRoute, paint, pin, resetFontCache } from './draw';
import { Book } from './book';
import { registerFullMap } from './fullmap';
import { registerSearch } from './search';

export interface MapInternals extends MapApi { data: MapData; book(): Promise<Book | null>; bookNow: Book | null; markers: Map<string, { x: number; z: number; label?: string; color?: string }>; me(): { x: number; z: number; heading: number } }

const firstSentences = (s: string, max: number) => { let o = ''; for (const q of s.match(/[^.!?]+[.!?»”)]*\s*/g) ?? [s]) { if (o && o.length + q.length > max) break; o += q; } return o.trim(); };

export default function create(): System {
  const data = new MapData();
  let svc: MapInternals, waypoint: Waypoint | null = null, route: { pts: ArrayLike<number>; length: number } | null = null, full: ArrayLike<number> | null = null;
  let rt = 0, bookP: Promise<Book | null> | null = null;
  let flight: { t: number; mid: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; l0: THREE.Vector3; l1: THREE.Vector3; done: () => void } | null = null;
  return {
    name: 'map', order: 320,
    init(ctx: GameContext) {
      // the core stub until the real ui system has provided itself (it may fail to load, or be excluded with ?nosys=ui)
      let ui = ctx.ui as UiService;
      const off = document.createElement('canvas');
      let mv = { x: 1e9, z: 0, s: 0, ver: -1, W: 0, H: 0 };
      const me = () => {
        if (ctx.debug.freeCam || !ctx.has('player')) { const v = ctx.camera.getWorldDirection(new THREE.Vector3()); return { x: ctx.focus.x, z: ctx.focus.z, heading: (Math.atan2(v.x, -v.z) * 180 / Math.PI + 360) % 360 }; }
        return { x: ctx.player.position.x, z: ctx.player.position.z, heading: ctx.player.heading };
      };
      const plan = () => {
        full = route = null; if (!waypoint) return;
        const p = me(), roads = ctx.use<RoadsApi>('roads');
        try { const r = roads?.route?.(p, waypoint, ctx.player.mode === 'vehicle' ? 'car' : 'foot'); if (r && r.pts.length >= 4) full = [p.x, p.z, ...r.pts, waypoint.x, waypoint.z]; } catch (e) { console.warn('[map] route', e); }
        full ??= [p.x, p.z, waypoint.x, waypoint.z];
        trim();
      };
      /** cut the part already walked; returns distance off the line */
      const trim = () => {
        if (!full || !waypoint) return 0; const p = me(); let bi = 2, bd = 1e18, bt = 0;
        for (let i = 2; i < full.length; i += 2) { const q = distToSegSq(p.x, p.z, full[i - 2], full[i - 1], full[i], full[i + 1]); if (q.d2 < bd) { bd = q.d2; bi = i; bt = q.t; } }
        const out = [full[bi - 2] + (full[bi] - full[bi - 2]) * bt, full[bi - 1] + (full[bi + 1] - full[bi - 1]) * bt]; let len = 0;
        for (let i = bi; i < full.length; i += 2) { len += Math.hypot(full[i] - out[out.length - 2], full[i + 1] - out[out.length - 1]); out.push(full[i], full[i + 1]); }
        route = { pts: out, length: len }; return Math.sqrt(bd);
      };
      svc = {
        data, markers: new Map(), me, bookNow: null,
        get ready() { return data.ready; }, get waypoint() { return waypoint; }, get route() { return route; }, get sights() { return data.sights; },
        streetAt: (x, z, m) => data.streetAt(x, z, m),
        localityAt(x, z) { const h = data.hoodAt(x, z); return { hood: h?.names ?? null, raion: null }; },
        setWaypoint(w) { waypoint = w; plan(); mv.ver = -1; ctx.bus.emit('ui:waypoint', w ?? { x: null, z: null }); },
        marker(id, m) { if (m) svc.markers.set(id, m); else svc.markers.delete(id); mv.ver = -1; },
        book() { return (bookP ??= fetchJson('data/search/index.json').then((j) => (j ? (svc.bookNow = new Book(j)) : null)).catch((e) => { console.error('[map] address book', e); bookP = null; return null; })); },
        goTo(o) {
          prefs.recent = [{ title: o.title, sub: o.sub ?? '', x: o.x, z: o.z, h: o.heading ?? 0, tx: o.tx, tz: o.tz }, ...prefs.recent.filter((r) => r.title !== o.title)].slice(0, 6); savePrefs();
          if (!sessionStorage.getItem('odessa.started')) { sessionStorage.setItem('odessa.started', '1'); ctx.bus.emit('ui:start', {}); }
          ui.closeScreen?.();
          let hd = o.heading ?? 0;
          if (o.tx !== undefined && o.tz !== undefined && Math.hypot(o.tx - o.x, o.tz - o.z) > 1) hd = (Math.atan2(o.tx - o.x, -(o.tz - o.z)) * 180 / Math.PI + 360) % 360;
          const real = ctx.has('player'), pl = ctx.player as PlayerApi;
          let once = false;
          const arrive = () => { if (once) return; once = true; un(); clearTimeout(tm); pl.setLook?.(hd, 4); fly(o, hd); setTimeout(() => ui.banner(o.title, o.sub), real && !ctx.debug.freeCam ? 1700 : 200); };
          const un = ctx.bus.on('player:arrived', arrive), tm = setTimeout(arrive, real ? 12000 : 600);
          ctx.player.teleport(o.x, o.z, hd);
        },
        drawMini(cv, x, z, heading, rotate, scale) {
          const w = cv.clientWidth, h = cv.clientHeight; if (!w || !data.ready) return;
          const dpr = Math.min(2, devicePixelRatio), g = cv.getContext('2d')!;
          if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
          const D = Math.ceil(Math.hypot(w, h) * 1.35), slack = (D - Math.hypot(w, h)) / 2 / scale;
          if (Math.abs(x - mv.x) > slack || Math.abs(z - mv.z) > slack || Math.abs(scale / mv.s - 1) > 0.05 || mv.ver !== data.version || mv.W !== D) {
            if (off.width !== D * dpr) off.width = off.height = D * dpr;
            paint(off.getContext('2d')!, data, { x, z, s: scale, w: D, h: D }, dpr, { mini: true }); mv = { x, z, s: scale, ver: data.version, W: D, H: D };
          }
          const rot = rotate ? -heading * Math.PI / 180 : 0;
          g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(w / 2, h / 2); g.rotate(rot); const k = scale / mv.s; g.scale(k, k);
          g.drawImage(off, -D / 2 + (mv.x - x) * mv.s, -D / 2 + (mv.z - z) * mv.s, D, D);
          const v = { x, z, s: scale, w, h, rot };
          if (route) drawRoute(g, route.pts, v, dpr);
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          const pt = (px: number, pz: number, edge: boolean): [number, number, boolean] => { const dx = (px - x) * scale, dz = (pz - z) * scale; let X = dx * Math.cos(rot) - dz * Math.sin(rot), Y = dx * Math.sin(rot) + dz * Math.cos(rot); const m = Math.max(Math.abs(X) / (w / 2 - 9), Math.abs(Y) / (h / 2 - 9)); if (m > 1 && edge) { X /= m; Y /= m; } return [w / 2 + X, h / 2 + Y, m <= 1]; };
          for (const q of data.sights) if (q.rank <= 2) { const [X, Y, ins] = pt(q.x, q.z, false); if (!ins) continue; g.beginPath(); g.arc(X, Y, 3.4, 0, 7); g.fillStyle = '#1f4e8c'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#fbf8ee'; g.stroke(); }
          for (const m of svc.markers.values()) { const [X, Y] = pt(m.x, m.z, true); g.beginPath(); g.arc(X, Y, 5, 0, 7); g.fillStyle = m.color ?? '#c9962e'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fbf8ee'; g.stroke(); }
          if (waypoint) { const [X, Y, ins] = pt(waypoint.x, waypoint.z, true); pin(g, X, ins ? Y : Math.max(24, Y), 0.7); }
          arrow(g, w / 2, h / 2, heading * Math.PI / 180 + rot, 0.92);
        },
      };
      const fly = (o: { x: number; z: number; tx?: number; tz?: number }, hd: number) => {
        const pl = ctx.player as PlayerApi; if (ctx.debug.freeCam || !pl.returnCamera || !ctx.claimCamera('arrival')) return;
        const d = headingToDirSafe(hd), y = ctx.collision.groundAt(o.x, o.z, pl.position.y + 1), look = new THREE.Vector3(o.tx ?? o.x + d.x * 10, y + 4, o.tz ?? o.z + d.z * 10);
        // end where the follow camera takes over, start high above the street behind it
        flight = { t: 0, mid: new THREE.Vector3(o.x - d.x * 14, y + 46, o.z - d.z * 14), from: new THREE.Vector3(o.x - d.x * 95 + d.z * 30, y + 120, o.z - d.z * 95 - d.x * 30), to: new THREE.Vector3(o.x - d.x * 4, y + 2.3, o.z - d.z * 4), l0: look.clone().setY(y), l1: new THREE.Vector3(o.x + d.x * 12, y + 2.6, o.z + d.z * 12), done: () => { flight = null; pl.returnCamera(); pl.setLook(hd, 4); } };
        const skip = () => { window.removeEventListener('keydown', skip); window.removeEventListener('pointerdown', skip); if (flight) flight.done(); };
        setTimeout(() => { window.addEventListener('keydown', skip); window.addEventListener('pointerdown', skip); }, 500);
      };
      ctx.provide<MapApi>('map', svc);
      const attach = (real: UiService) => { ui = real; registerFullMap(ctx, ui, svc); registerSearch(ctx, ui, svc); };
      if (ctx.has('ui')) attach(ctx.ui as UiService); else void ctx.when<UiService>('ui').then(attach).catch((e) => console.error('[map] ui', e));
      void ctx.busy.track(data.load(ctx).catch((e) => console.error('[map]', e)), 'map');
      void document.fonts.ready.then(resetFontCache);
      // a place seen for the first time leaves a postcard, unless gameplay runs: discoveries are its business
      ctx.bus.on('place:near', ({ place: p, distance }) => {
        if (!ctx.has('ui') || ctx.has('gameplay') || p.rank > 2 || p.auto || distance > Math.max(70, p.r * 1.3) || ui.screen || flight || ctx.player.mode === 'vehicle' || prefs.seen.includes(p.id)) return;
        prefs.seen.push(p.id); savePrefs();
        const n = ui.names({ uk: p.uk, ru: p.ru, en: p.en });
        ui.postcard({ title: n.title, subtitle: [n.sub, p.nick].filter(Boolean).join(', '), body: firstSentences(p.about, 260) });
      });
      ctx.bus.on('service:provided', (e) => { if (e.name === 'roads') plan(); });
      (svc as any)._tick = (dt: number) => {
        rt -= dt; if (!waypoint || rt > 0) return; rt = 0.5;
        const p = me(); if (Math.hypot(p.x - waypoint.x, p.z - waypoint.z) < 14) { if (ctx.has('ui')) ui.toast(waypoint.name ? `${ui.t('arrived')}: ${waypoint.name}` : ui.t('arrived'), { icon: 'pin' }); svc.setWaypoint(null); return; }
        if (trim() > 60) { rt = 3; plan(); }
      };
    },
    update(dt) { (svc as any)._tick?.(dt); },
    lateUpdate(dt, ctx) {
      if (!flight) return;
      if (ctx.cameraOwner !== 'arrival') { flight = null; return; }
      flight.t = Math.min(1, flight.t + dt / 4.2);
      const u = flight.t, e = 1 - Math.pow(1 - u, 2.6), c = ctx.camera, k0 = (1 - e) * (1 - e), k1 = 2 * e * (1 - e), k2 = e * e;
      // come in high, then drop over the carriageway, under the crowns of the trees
      c.position.set(0, 0, 0).addScaledVector(flight.from, k0).addScaledVector(flight.mid, k1).addScaledVector(flight.to, k2);
      c.position.y = Math.max(c.position.y, ctx.terrain.heightAt(c.position.x, c.position.z) + 1.5);
      c.lookAt(flight.l0.clone().lerp(flight.l1, e)); ctx.focus.set(flight.to.x, flight.to.y, flight.to.z);
      if (u >= 1) flight.done();
    },
  };
}
