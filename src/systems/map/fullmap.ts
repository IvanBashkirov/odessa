// Full-screen city plan (M).  Debug: ?ui=map&map=x,z,scale
import type { GameContext } from '@/core/api';
import type { UiService } from '@/systems/ui/api';
import { h, icon, setText } from '@/systems/ui/dom';
import { fmtDist } from '@/systems/ui/hud';
import { WORLD_BOUNDS as W } from '@/shared/coords';
import type { MapInternals } from './index';
import { arrow, C, drawRoute, labels, paint, pin, type View } from './draw';

let keep: { x: number; z: number; s: number } | null = null;
export function registerFullMap(ctx: GameContext, ui: UiService, map: MapInternals) {
  ui.registerScreen('map', {
    mount(el, args) {
      const d = map.data, t = ui.t, m0 = map.me();
      const dbg = ctx.debug.params.get('map')?.split(',').map(Number);
      const v: View = { x: m0.x, z: m0.z, s: 0.34, w: innerWidth, h: innerHeight };
      if (args?.at) { v.x = args.at.x; v.z = args.at.z; v.s = args.at.s ?? 1.2; } else if (dbg?.length === 3 && args?.debug) [v.x, v.z, v.s] = dbg; else if (keep && Math.hypot(keep.x - m0.x, keep.z - m0.z) < 1500) v.s = keep.s;
      const goal = { x: v.x, z: v.z, s: v.s };
      const cv = h<HTMLCanvasElement>('canvas.fm-canvas');
      const bar = h('i'), barT = h('span');
      const card = h('div.fm-card.paper', { hidden: true });
      const leg = (sw: string, k: string) => h('li', null, h(`i.${sw}`), t(k));
      const legend = h('details.fm-legend.paper', null, h('summary', null, t('legend')), h('ul', null, leg('l-tram', 'lgTram'), leg('l-rail', 'lgRail'), leg('l-b', 'lgBuilding'), leg('l-park', 'lgPark'), leg('l-beach', 'lgBeach'), leg('l-sea', 'lgWater'), leg('l-sight', 'lgSight'), leg('l-route', 'lgRoute')));
      if (innerWidth > 1200) (legend as HTMLDetailsElement).open = true;
      const btn = (l: string, label: string, fn: () => void) => h('button.fm-btn', { onclick: fn, 'aria-label': label, title: label }, l);
      const zoom = (k: number) => { goal.s = clampS(goal.s * k); };
      el.append(cv, h('div.fm-frame'),
        h('header.fm-head', null, h('div.plate.plate-l', null, h('i.bolt'), h('span.plate-t', null, 'ОДЕСА'), h('i.bolt')),
          h('button.fm-find.paper', { onclick: () => ui.openScreen('search', { from: 'map' }) }, icon('search', 19), h('span', null, t('findAddress')), h('kbd', null, '/'))),
        h('div.fm-tools', null, btn('+', 'zoom in', () => zoom(1.7)), btn('−', 'zoom out', () => zoom(1 / 1.7)), h('button.fm-btn.fm-me', { onclick: () => { const m = map.me(); goal.x = m.x; goal.z = m.z; goal.s = Math.max(goal.s, 0.6); }, title: t('centerMe'), 'aria-label': t('centerMe') }, icon('place', 21)), h('button.fm-btn', { onclick: () => ui.closeScreen(), title: t('close'), 'aria-label': t('close') }, icon('close', 19))),
        legend, h('div.fm-foot', null, h('div.fm-scale', null, bar, barT), h('span', null, t('mapHelp')), h('span', null, '© OpenStreetMap contributors')), card);
      const g = cv.getContext('2d', { alpha: false })!;
      const clampS = (s: number) => Math.max(Math.min(innerWidth / (W.maxX - W.minX), innerHeight / (W.maxZ - W.minZ)) * 0.9, Math.min(6, s));
      let ver = -1, dirty = true, raf = 0, sel: { x: number; z: number } | null = null, lastMe = '', moving = 0;
      const X = (x: number) => (x - v.x) * v.s + v.w / 2, Y = (z: number) => (z - v.z) * v.s + v.h / 2;
      const draw = () => {
        const dpr = Math.min(2, devicePixelRatio);
        if (cv.width !== Math.round(v.w * dpr) || cv.height !== Math.round(v.h * dpr)) { cv.width = Math.round(v.w * dpr); cv.height = Math.round(v.h * dpr); }
        paint(g, d, v, dpr);
        const m = map.me();
        labels(g, d, v, dpr, ctx.settings.lang, [[X(m.x) - 14, Y(m.z) - 14, X(m.x) + 14, Y(m.z) + 14], [0, 0, 200, 90], [v.w - 80, 0, v.w, 240]]);
        if (map.route) drawRoute(g, map.route.pts, v, dpr);
        for (const q of map.markers.values()) { g.beginPath(); g.arc(X(q.x), Y(q.z), 8, 0, 7); g.fillStyle = q.color ?? '#c9962e'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fbf8ee'; g.stroke(); if (q.label) { g.font = '700 14px "PT Sans"'; g.textAlign = 'left'; g.lineWidth = 4; g.strokeText(q.label, X(q.x) + 13, Y(q.z)); g.fillStyle = C.ink; g.fillText(q.label, X(q.x) + 13, Y(q.z)); } }
        if (map.waypoint) pin(g, X(map.waypoint.x), Y(map.waypoint.z), 1.15);
        if (sel) { g.beginPath(); g.arc(X(sel.x), Y(sel.z), 7, 0, 7); g.lineWidth = 3; g.strokeStyle = '#a8432f'; g.stroke(); }
        arrow(g, X(m.x), Y(m.z), m.heading * Math.PI / 180, 1.35);
        const nice = [20, 50, 100, 200, 500, 1000, 2000, 5000].find((q) => q * v.s > 70) ?? 5000; bar.style.width = `${nice * v.s}px`; setText(barT, fmtDist(nice).replace('.0', ''));
        if (sel && !card.hidden) { const cx = X(sel.x), cy = Y(sel.z); card.style.transform = `translate(${Math.max(16, Math.min(v.w - 336, cx + 20))}px, ${Math.max(90, Math.min(v.h - card.offsetHeight - 50, cy - 30))}px)`; }
      };
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const ds = goal.s / v.s, near = Math.abs(ds - 1) < 0.002 && Math.abs(goal.x - v.x) * v.s < 0.3 && Math.abs(goal.z - v.z) * v.s < 0.3;
        if (!near) { v.s *= Math.pow(ds, 0.24); v.x += (goal.x - v.x) * 0.24; v.z += (goal.z - v.z) * 0.24; dirty = true; moving = 4; } else if (moving) { Object.assign(v, goal); moving--; dirty = true; }
        const m = map.me(), k = `${m.x | 0},${m.z | 0},${m.heading | 0}`; if (k !== lastMe) { lastMe = k; dirty = true; }
        if (ver !== d.version) { ver = d.version; dirty = true; }
        if (dirty) { dirty = false; draw(); }
      };
      const showCard = (x: number, z: number, o?: { title: string; sub: string; place?: any }) => {
        sel = { x, z }; const me = map.me(); let title = o?.title ?? '', sub = o?.sub ?? '', go = { x, z, h: undefined as number | undefined, tx: undefined as number | undefined, tz: undefined as number | undefined };
        const near = map.bookNow?.houseNear(x, z, 26);
        const st = d.streetAt(x, z, 60), hood = d.hoodAt(x, z);
        if (!title && near) { title = `${near.s.uk}, ${near.h.no}`; const n = ui.names({ uk: near.s.uk, ru: near.s.ru, en: near.s.en, old: near.s.old }); sub = n.sub; go = { x: near.h.x, z: near.h.z, h: near.h.h, tx: near.h.tx, tz: near.h.tz }; }
        if (!title && st) { const n = ui.names(st); title = n.title; sub = n.sub; }
        if (!title) title = hood ? ui.names(hood.names).title : ctx.terrain.waterAt(x, z) === 1 ? t('sea') : 'Одеса';
        const line2 = [hood && ui.names(hood.names).title !== title ? ui.names(hood.names).title : '', fmtDist(Math.hypot(x - me.x, z - me.z))].filter(Boolean).join(', ');
        const isWp = map.waypoint && Math.hypot(map.waypoint.x - go.x, map.waypoint.z - go.z) < 20;
        card.replaceChildren(h('h2', null, title), sub ? h('p.fm-sub', null, sub) : '', h('p', null, line2),
          h('div.fm-act', null, h('button.primary', { onclick: () => map.goTo({ x: go.x, z: go.z, heading: go.h, title, sub: sub || line2, tx: go.tx, tz: go.tz }) }, t('travel')),
            h('button.link', { onclick: () => { map.setWaypoint(isWp ? null : { x: go.x, z: go.z, name: title }); card.hidden = true; sel = null; dirty = true; } }, t(isWp ? 'clearWaypoint' : 'waypoint'))));
        card.hidden = false; dirty = true;
      };
      if (args?.at?.title) showCard(args.at.x, args.at.z, args.at);
      let down: { x: number; y: number; gx: number; gz: number } | null = null, moved = false; const touches = new Map<number, [number, number]>(); let pinch = 0;
      cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); down = { x: e.clientX, y: e.clientY, gx: goal.x, gz: goal.z }; moved = false; pinch = 0; };
      cv.onpointermove = (e) => {
        if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
        if (touches.size === 2) { const [a, b] = [...touches.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(q / pinch); pinch = q; moved = true; return; }
        if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 4) { moved = true; cv.classList.add('drag'); }
        if (moved) { goal.x = v.x = Math.max(W.minX, Math.min(W.maxX, down.gx - dx / v.s)); goal.z = v.z = Math.max(W.minZ, Math.min(W.maxZ, down.gz - dy / v.s)); dirty = true; }
      };
      cv.onpointerup = (e) => {
        touches.delete(e.pointerId); cv.classList.remove('drag'); const was = down; down = null; if (!was || moved) return;
        const x = (e.clientX - v.w / 2) / v.s + v.x, z = (e.clientY - v.h / 2) / v.s + v.z;
        const s = d.sights.filter((q) => q.rank <= (v.s > 1.1 ? 4 : v.s > 0.55 ? 3 : v.s > 0.22 ? 2 : 1)).map((q) => ({ q, k: Math.hypot(q.x - x, q.z - z) * v.s })).filter((q) => q.k < 13).sort((a, b) => a.k - b.k)[0];
        if (s) { const n = ui.names(s.q.names); showCard(s.q.x, s.q.z, { title: n.title, sub: n.sub }); } else showCard(x, z);
      };
      cv.onpointercancel = () => { touches.clear(); down = null; };
      cv.onwheel = (e) => { e.preventDefault(); const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)), s1 = clampS(goal.s * k), px = e.clientX - v.w / 2, py = e.clientY - v.h / 2; goal.x += px / goal.s - px / s1; goal.z += py / goal.s - py / s1; goal.s = s1; };
      cv.ondblclick = () => zoom(1.8);
      const key = (e: KeyboardEvent) => { const st = 90 / goal.s; if (e.code === 'ArrowLeft' || e.code === 'KeyA') goal.x -= st; else if (e.code === 'ArrowRight' || e.code === 'KeyD') goal.x += st; else if (e.code === 'ArrowUp' || e.code === 'KeyW') goal.z -= st; else if (e.code === 'ArrowDown' || e.code === 'KeyS') goal.z += st; else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); };
      const rs = () => { v.w = innerWidth; v.h = innerHeight; dirty = true; };
      window.addEventListener('keydown', key, true); window.addEventListener('resize', rs);
      void map.book(); void document.fonts.ready.then(() => { dirty = true; });
      tick();
      return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key, true); window.removeEventListener('resize', rs); keep = { ...goal }; };
    },
  });
}
