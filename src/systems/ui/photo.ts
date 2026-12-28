// Photo mode: free camera, lens, tilt, focus, time of day, film looks, postcard frame, PNG.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { UiService } from './api';
import { h, setText } from './dom';
import { t } from './i18n';
import { clockText } from './menu';
import type { PostApi } from '@/systems/atmosphere/api';

const mmToFov = (mm: number) => (2 * Math.atan(24 / (2 * mm)) * 180) / Math.PI; // full frame, vertical
const fovToMm = (f: number) => 24 / (2 * Math.tan((f * Math.PI) / 360));
type Film = 'fNone' | 'fWarm' | 'fPostcard' | 'fBw' | 'fNight';
const CSS_FILTER: Record<Film, string> = {
  fNone: '',
  fWarm: 'sepia(.22) saturate(1.22) contrast(1.05) brightness(1.02)',
  fPostcard: 'sepia(.34) saturate(.86) contrast(.84) brightness(1.12) hue-rotate(-8deg)',
  fBw: 'grayscale(1) contrast(1.18) brightness(1.02)',
  fNight: 'saturate(.62) brightness(.78) contrast(1.14) hue-rotate(14deg)',
};
const WASH: Record<Film, [string, string, GlobalCompositeOperation] | null> = {
  fNone: null, fWarm: ['#ffb867', '.16', 'soft-light'], fPostcard: ['#2f8f8a', '.16', 'lighten'], fBw: null, fNight: ['#10285a', '.30', 'soft-light'],
};

export function registerPhoto(ctx: GameContext, ui: UiService) {
  ui.registerScreen('photo', {
    mount(el, args) {
      const cam = ctx.camera, fov0 = cam.fov, sp = ctx.time.speed, h0 = ctx.time.hours;
      const free = !ctx.debug.freeCam;
      if (free) ctx.claimCamera('photo');
      ctx.time.speed = 0;
      const e0 = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
      let yaw = e0.y, pitch = e0.x, roll = 0, mm = Math.round(Math.max(14, Math.min(100, fovToMm(cam.fov)))), film: Film = (args?.debug && ctx.debug.params.get('film') as Film) || 'fNone', frame = ctx.debug.params.get('frame') === '1', aperture = 0, focus = 12, hide = false;
      const vel = new THREE.Vector3(), want = new THREE.Vector3(), start = cam.position.clone();
      const keys = new Set<string>();
      const wash = h('div.ph-wash'), post = h('div.ph-post'), panel = h('div.ph-panel.paper'), flash = h('div.ph-flash');
      el.append(wash, post, flash, panel);

      const map = ctx.use<any>('map');
      const caption = () => {
        const s = map?.streetAt?.(cam.position.x, cam.position.z, 60);
        const near = (map?.sights ?? []).filter((q: any) => q.rank <= 2).map((q: any) => ({ q, d: Math.hypot(q.x - cam.position.x, q.z - cam.position.z) })).sort((a: any, b: any) => a.d - b.d)[0];
        const loc = map?.localityAt?.(cam.position.x, cam.position.z);
        return (near && near.d < 130 ? near.q.names.uk : s ? ui.names(s).title : loc?.hood?.uk) || 'Одеса';
      };
      const dof = () => ctx.use<PostApi>('post')?.dof ?? null;
      const applyDof = () => {
        const d = dof(); if (d) Object.assign(d, { enabled: aperture > 0, focus, aperture });
      };
      const look = () => {
        ctx.canvas.style.filter = CSS_FILTER[film];
        const w = WASH[film];
        wash.style.cssText = w ? `background:${w[0]};opacity:${w[1]};mix-blend-mode:${w[2]}` : '';
        el.classList.toggle('framed', frame);
        post.replaceChildren(...(frame ? [h('div.ph-cap', null, h('span.ph-place', null, caption()), h('span.ph-greet', null, t('greeting')))] : []));
      };
      const slider = (label: string, min: number, max: number, step: number, val: number, fmt: (v: number) => string, on: (v: number) => void) => {
        const out = h('output', null, fmt(val)), i = h<HTMLInputElement>('input', { type: 'range', min, max, step, 'aria-label': label });
        const fill = () => i.style.setProperty('--k', String((Number(i.value) - min) / (max - min)));
        i.value = String(val); fill();
        i.oninput = () => { const v = Number(i.value); setText(out, fmt(v)); fill(); on(v); };
        i.onchange = () => i.blur();
        return Object.assign(h('div.ph-row', null, h('label', null, label), i, out), { sync(v: number) { i.value = String(v); setText(out, fmt(v)); fill(); } });
      };
      let apSl: ReturnType<typeof slider> | null = null, foSl: ReturnType<typeof slider> | null = null;
      const lens = slider(t('lens'), 14, 100, 1, mm, (v) => `${v} ${ctx.settings.lang === 'en' ? 'mm' : 'мм'}`, (v) => { mm = v; });
      const films = h('div.ph-films');
      (['fNone', 'fWarm', 'fPostcard', 'fBw', 'fNight'] as Film[]).forEach((f) => films.append(h(`button.${f}`, { onclick: () => { film = f; look(); mark(); } }, h('i'), h('span', null, t(f)))));
      const mark = () => [...films.children].forEach((b) => b.classList.toggle('on', b.classList.contains(film)));
      const check = (label: string, get: () => boolean, set: (v: boolean) => void) => { const b = h('button.check', { onclick: () => { set(!get()); b.setAttribute('aria-pressed', String(get())); b.blur(); } }, h('i'), label); b.setAttribute('aria-pressed', String(get())); return b; };
      panel.append(
        h('div.ph-top', null, h('h1', null, t('photo')), h('button.link', { onclick: () => ui.closeScreen() }, t('close'))),
        lens,
        slider(t('roll'), -45, 45, 0.5, 0, (v) => `${v}°`, (v) => { roll = v; }),
        slider(t('timeOfDay'), 0, 23.95, 0.05, ctx.time.hours, clockText, (v) => ctx.time.set(v)),
        ...(dof() ? [apSl = slider(t('aperture'), 0, 1, 0.02, 0, (v) => (v === 0 ? t('infinity') : `f/${(16 * Math.pow(1.4 / 16, v)).toFixed(1)}`), (v) => { aperture = v; applyDof(); }),
          foSl = slider(t('focus'), 0, 1, 0.005, 0.38, (v) => `${(Math.pow(300, v) * 1).toFixed(v < 0.5 ? 1 : 0)} ${t('m')}`, (v) => { focus = Math.pow(300, v); applyDof(); })] : []),
        films,
        h('div.ph-checks', null, check(t('frame'), () => frame, (v) => { frame = v; look(); }),
          ctx.player.object ? check(t('hidePlayer'), () => hide, (v) => { hide = v; }) : null),
        h('button.primary', { onclick: () => save() }, t('save')),
        h('p.ph-help', null, t('photoHelp')));
      mark(); look();

      let shot = false;
      async function save() {
        if (shot) return; shot = true;
        ctx.bus.emit('photo:shutter', {});
        flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
        // the drawing buffer is only valid inside the frame that drew it: render again and copy at once
        await new Promise<void>((r) => requestAnimationFrame(() => r()));
        if (ctx.gfx.render) ctx.gfx.render(0); else ctx.renderer.render(ctx.scene, cam);
        const src = ctx.renderer.domElement, W = src.width, H = src.height;
        const m = frame ? Math.round(H * 0.045) : 0, foot = frame ? Math.round(H * 0.125) : 0;
        const c = document.createElement('canvas'); c.width = W + 2 * m; c.height = H + m + (foot || m);
        const g = c.getContext('2d')!;
        if (frame) { g.fillStyle = '#f3ecd9'; g.fillRect(0, 0, c.width, c.height); }
        g.filter = CSS_FILTER[film] || 'none'; g.drawImage(src, m, m); g.filter = 'none';
        const w = WASH[film];
        if (w) { g.globalCompositeOperation = w[2]; g.globalAlpha = Number(w[1]); g.fillStyle = w[0]; g.fillRect(m, m, W, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
        if (frame) {
          const y = m + H + foot * 0.62;
          g.fillStyle = '#1f4e8c'; g.font = `700 ${Math.round(foot * 0.38)}px "PT Serif"`; g.textBaseline = 'alphabetic';
          g.fillText(caption(), m, y);
          g.fillStyle = '#a8432f'; g.font = `400 ${Math.round(foot * 0.4)}px Lobster`; g.textAlign = 'right';
          g.fillText(t('greeting'), m + W, y);
        }
        c.toBlob((b) => {
          shot = false;
          if (!b) return;
          const a = document.createElement('a');
          a.href = URL.createObjectURL(b);
          a.download = `odesa-${clockText(ctx.time.hours).replace(':', '-')}-${Math.round(cam.position.x)}-${Math.round(cam.position.z)}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          const n = h('div.ph-saved', { role: 'status' }, t('saved')); el.append(n); setTimeout(() => n.remove(), 2200);
        }, 'image/png');
      }

      const kd = (e: KeyboardEvent) => {
        if (e.code === 'KeyH') { el.classList.toggle('bare'); return; }
        if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { void save(); return; }
        keys.add(e.code);
      };
      const ku = (e: KeyboardEvent) => keys.delete(e.code);
      const blur = () => keys.clear();
      let drag = false;
      const pd = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.ph-panel')) { drag = true; el.setPointerCapture(e.pointerId); } };
      let far = 0;
      const pu = (e: PointerEvent) => {
        if (drag && far < 4 && dof()) { // a click focuses on what is under it
          const dir = new THREE.Vector3((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
          let hit: { distance: number } | null = ctx.collision.raycast(cam.position, dir, 300);
          // the person in the picture is not in the collision world: within 0.45 m of the ray counts as clicked
          if (ctx.has('player')) { const c = ctx.player.position.clone(), top = c.y + 1.75, along = c.clone().sub(cam.position).setY(0).length() / Math.max(0.05, Math.hypot(dir.x, dir.z)), at = cam.position.clone().addScaledVector(dir, along); if (along < (hit?.distance ?? 300) && Math.hypot(at.x - c.x, at.z - c.z) < 0.45 && at.y > c.y && at.y < top) hit = { distance: along }; }
          if (hit) { focus = Math.max(1, hit.distance); foSl?.sync(Math.log(focus) / Math.log(300)); if (!aperture) { aperture = 0.15; apSl?.sync(aperture); } applyDof(); }
        }
        drag = false; far = 0;
      };
      const pm = (e: PointerEvent) => { if (!drag) return; far += Math.hypot(e.movementX, e.movementY); const k = 0.0021 * (cam.fov / 50); yaw -= e.movementX * k; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * k)); };
      const wh = (e: WheelEvent) => { mm = Math.max(14, Math.min(100, mm * (e.deltaY < 0 ? 1.06 : 1 / 1.06))); lens.sync(Math.round(mm)); };
      window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);
      el.addEventListener('pointerdown', pd); el.addEventListener('pointerup', pu); el.addEventListener('pointermove', pm); el.addEventListener('wheel', wh, { passive: true });

      const cap = setInterval(() => { const c = post.querySelector('.ph-place'); if (c) setText(c as HTMLElement, caption()); }, 500);
      let raf = 0, last = performance.now(), sy = yaw, spi = pitch, sr = 0, sf = cam.fov;
      const q = new THREE.Euler(0, 0, 0, 'YXZ');
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        if (!free) return;
        const ease = 1 - Math.exp(-dt * 9), fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 28 : 5;
        want.set((keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), 0, (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0));
        const up = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
        const pads = navigator.getGamepads?.()[0];
        if (pads) { const d = (v: number) => (Math.abs(v) > 0.15 ? v : 0); want.x += d(pads.axes[0] ?? 0); want.z += d(pads.axes[1] ?? 0); yaw -= d(pads.axes[2] ?? 0) * dt * 1.6; pitch = Math.max(-1.5, Math.min(1.5, pitch - d(pads.axes[3] ?? 0) * dt * 1.2)); }
        want.multiplyScalar(fast).applyQuaternion(cam.quaternion); want.y += up * fast;
        vel.lerp(want, 1 - Math.exp(-dt * 4));
        cam.position.addScaledVector(vel, dt);
        // stay within a kilometre of yourself and out of the ground
        const off = cam.position.clone().sub(start); if (off.length() > 1000) cam.position.copy(start).add(off.setLength(1000));
        const gy = Math.max(0, ctx.collision.groundAt(cam.position.x, cam.position.z, cam.position.y)) + 0.25; if (cam.position.y < gy) cam.position.y = gy;
        sy += (yaw - sy) * ease; spi += (pitch - spi) * ease; sr += (roll - sr) * ease; sf += (mmToFov(mm) - sf) * ease;
        q.set(spi, sy, (-sr * Math.PI) / 180); cam.quaternion.setFromEuler(q);
        if (Math.abs(cam.fov - sf) > 0.005) { cam.fov = sf; cam.updateProjectionMatrix(); }
        ctx.focus.copy(cam.position);
        if (ctx.player.object) ctx.player.object.visible = !hide;
      };
      tick();
      return () => {
        cancelAnimationFrame(raf); clearInterval(cap);
        window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur);
        aperture = 0; applyDof();
        ctx.canvas.style.filter = '';
        ctx.time.set(h0); ctx.time.speed = sp;
        if (ctx.player.object) ctx.player.object.visible = true;
        if (free) { cam.fov = fov0; cam.updateProjectionMatrix(); (ctx.player as any).returnCamera?.(); if (!(ctx.player as any).returnCamera) ctx.cameraOwner = null; }
      };
    },
  });
}
