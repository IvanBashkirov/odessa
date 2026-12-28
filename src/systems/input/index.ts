// Input: keyboard + mouse (pointer lock), gamepad, touch → one InputApi. Edge detection is per frame.
import type { GameContext, System } from '@/core/api';
import type { AnyAction, InputApiEx, InputDevice, InputScript } from './api';
import { TouchControls } from './touch';

const DEFAULTS: Record<AnyAction, string[]> = {
  fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  interact: ['KeyE'], enterExit: ['KeyF'], jump: ['Space'], brake: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'],
  crouch: ['KeyC'], greet: ['KeyG'], camera: ['KeyV'], lookBack: ['KeyB'], autoWalk: ['KeyX'], unstuck: ['KeyU'],
  horn: ['KeyH'], lights: ['KeyL'], radioNext: ['KeyR'], map: ['KeyM'], phone: ['KeyT'], photo: ['KeyP'],
  menu: ['Escape'], cancel: ['Escape'], confirm: ['Enter', 'NumpadEnter'],
};
/** still reported while a UI owns the input */
const UI_ACTIONS = new Set<AnyAction>(['menu', 'map', 'phone', 'confirm', 'cancel', 'photo']);
const ACTIONS = Object.keys(DEFAULTS) as AnyAction[];

// standard gamepad mapping: button index → action, on foot / in vehicles
const PAD_FOOT: Partial<Record<AnyAction, number[]>> = {
  jump: [0], confirm: [0], crouch: [1], cancel: [1], interact: [2], enterExit: [3], sprint: [4, 10, 7], camera: [11],
  map: [8], menu: [9], phone: [12], lights: [13], radioNext: [14], greet: [15],
};
const PAD_CAR: Partial<Record<AnyAction, number[]>> = {
  brake: [0, 5], confirm: [0], cancel: [1], interact: [2], enterExit: [3], lookBack: [4], horn: [10], camera: [11],
  map: [8], menu: [9], phone: [12], lights: [13], radioNext: [14],
};
const PAD_LABEL = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '↑', '↓', '←', '→'];
const KEY_LABEL: Record<string, string> = {
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', Escape: 'Esc', Enter: 'Enter', NumpadEnter: 'Enter',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ControlLeft: 'Ctrl', AltLeft: 'Alt', Tab: 'Tab',
};
const STORE = 'odessa.bindings', STORE_SENS = 'odessa.look';

const typing = (t: EventTarget | null) => {
  const e = (t instanceof HTMLElement ? t : null) ?? (document.activeElement as HTMLElement | null);
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable);
};

function dead(x: number, y: number, dz = 0.16): [number, number] {
  const l = Math.hypot(x, y);
  if (l < dz) return [0, 0];
  const m = Math.min(1, (l - dz) / (0.95 - dz)) / l;
  return [x * m, y * m];
}

export default function create(): System {
  let ctx: GameContext;
  let captured = false;
  const keys = new Set<string>();
  /** codes that went down since the last frame: a tap shorter than a frame still counts */
  const tapped = new Set<string>();
  const forced = new Set<AnyAction>(); // synthesised presses (Esc eaten by the browser)
  let now = new Set<AnyAction>(), prev = new Set<AnyAction>();
  let mdx = 0, mdy = 0, wheel = 0, stickX = 0, stickY = 0;
  let lockFails = 0, retry = 0, padX = 0, padY = 0;
  let lockBroken = false, weUnlocked = false, dragging = false;
  let scripted: InputScript | null = null;
  let touch: TouchControls | null = null;
  let bindings = structuredClone(DEFAULTS);
  try { Object.assign(bindings, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* corrupt store: keep defaults */ }
  let look = { sensitivity: 1, invertY: false };
  try { Object.assign(look, JSON.parse(localStorage.getItem(STORE_SENS) || '{}')); } catch { /* same */ }
  const saveLook = () => { try { localStorage.setItem(STORE_SENS, JSON.stringify(look)); } catch { /* private mode */ } };

  const poke = (d: InputDevice) => { api.device = d; api.idle = 0; };
  const driving = () => { const m = ctx.player?.mode; return m === 'vehicle' || m === 'boat'; };
  const canPlay = () => !ctx.debug.freeCam && ctx.cameraOwner !== null && !captured;
  const unlock = () => { if (document.pointerLockElement) { weUnlocked = true; document.exitPointerLock(); } };

  const api: InputApiEx = {
    moveX: 0, moveY: 0, lookX: 0, lookY: 0, zoom: 0, device: 'keyboard', idle: 0, locked: false,
    down: (a) => now.has(a) && (!captured || UI_ACTIONS.has(a)),
    pressed: (a) => now.has(a) && !prev.has(a) && (!captured || UI_ACTIONS.has(a)),
    get captured() { return captured; },
    set captured(v: boolean) { if (v === captured) return; captured = v; if (v) { unlock(); dragging = false; mdx = mdy = 0; } },
    get sensitivity() { return look.sensitivity; }, set sensitivity(v) { look.sensitivity = v; saveLook(); },
    get invertY() { return look.invertY; }, set invertY(v) { look.invertY = v; saveLook(); },
    label(a) {
      if (api.device === 'gamepad') { const i = (driving() ? PAD_CAR : PAD_FOOT)[a]?.[0]; if (i !== undefined) return PAD_LABEL[i]; }
      const c = bindings[a]?.[0] ?? '';
      return KEY_LABEL[c] ?? c.replace(/^Key|^Digit/, '');
    },
    get bindings() { return bindings; },
    rebind(a, codes) { bindings[a] = codes; try { localStorage.setItem(STORE, JSON.stringify(bindings)); } catch { /* private mode */ } },
    resetBindings() { bindings = structuredClone(DEFAULTS); localStorage.removeItem(STORE); },
    script(s) { scripted = s; },
    rumble(strength, ms) {
      if (api.device === 'gamepad') {
        const p = pad() as any;
        p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 })?.catch?.(() => {});
      } else if (api.device === 'touch' && strength > 0.3) navigator.vibrate?.(Math.min(60, ms));
    },
  };

  /** Take the mouse. Chrome refuses for about a second after Esc: try once more by ourselves; dragging works meanwhile. */
  const grab = () => {
    if (document.pointerLockElement || lockBroken || !canPlay()) return;
    const c = ctx.canvas as any;
    try {
      const r = c.requestPointerLock({ unadjustedMovement: true });
      r?.catch?.((err: any) => {
        if (err?.name === 'NotSupportedError') { try { c.requestPointerLock()?.catch?.(lockFailed); } catch (e) { lockFailed(e); } } else lockFailed(err);
      });
    } catch (e) { lockFailed(e); }
  };
  const lockFailed = (err: any) => {
    if (document.pointerLockElement) return;
    clearTimeout(retry);
    if (++lockFails <= 2) { retry = window.setTimeout(grab, 1300); return; }
    if (lockFails === 3) ctx.ui.toast(ctx.settings.lang === 'ru' ? 'Мышь не захватилась: крутите камеру, зажав кнопку, или двумя пальцами' : ctx.settings.lang === 'uk' ? 'Мишу не захоплено: обертайте камеру з натиснутою кнопкою або двома пальцями' : 'The mouse could not be captured: look around by dragging, or with two fingers', { ms: 6000 });
    if (err) console.warn('[input] pointer lock:', err?.name ?? err);
  };

  const pad = () => { for (const p of navigator.getGamepads?.() ?? []) if (p && p.connected && p.mapping === 'standard') return p; return null; };
  const boundCodes = () => { const s = new Set<string>(); for (const a of ACTIONS) for (const c of bindings[a]) s.add(c); return s; };

  return {
    name: 'input',
    order: 30,
    init(c) {
      ctx = c;
      const canvas = ctx.canvas;
      window.addEventListener('keydown', (e: KeyboardEvent) => {
        if (typing(e.target) || e.metaKey || e.ctrlKey) return;
        poke('keyboard');
        if (!e.repeat) { keys.add(e.code); tapped.add(e.code); }
        // keep the page from scrolling, tabbing or opening quick-find; leave F-keys alone
        if (canPlay() && boundCodes().has(e.code) && e.code !== 'Escape') e.preventDefault();
      });
      window.addEventListener('keyup', (e: KeyboardEvent) => { keys.delete(e.code); if (e.key === 'Meta') keys.clear(); });
      addEventListener('focusin', (e) => { if (typing(e.target)) keys.clear(); });
      const drop = () => { keys.clear(); dragging = false; };
      addEventListener('blur', drop);
      document.addEventListener('visibilitychange', drop);

      canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        poke('keyboard');
        if (!canPlay()) return;
        canvas.focus({ preventScroll: true });
        dragging = true;
        grab();
      });
      addEventListener('pointerup', () => { dragging = false; });
      window.addEventListener('mousemove', (e: MouseEvent) => {
        if (!api.locked && !dragging) return;
        // Chrome occasionally reports a huge jump right after locking
        if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
        mdx += e.movementX; mdy += e.movementY; poke('keyboard');
      });
      canvas.addEventListener('wheel', (e) => {
        if (!canPlay()) return;
        e.preventDefault(); poke('keyboard'); // no page zoom, no swipe-back while playing
        // A trackpad reports wheelDelta = -3 × delta (or sideways / fractional deltas), a mouse wheel ±120 steps.
        const wd = (e as any).wheelDeltaY as number | undefined;
        const trackpad = !e.ctrlKey && e.deltaMode === 0 && (e.deltaX !== 0 || (wd !== undefined && Math.abs(wd + 3 * e.deltaY) < 0.5));
        if (trackpad) { padX -= e.deltaX; padY -= e.deltaY; } // two fingers look around (macOS natural scrolling: the view follows the fingers)
        else wheel += e.ctrlKey ? Math.max(-1, Math.min(1, -e.deltaY / 12)) : Math.max(-3, Math.min(3, -e.deltaY / 100)); // pinch or wheel: camera distance
      }, { passive: false });
      document.addEventListener('pointerlockerror', () => lockFailed(null));
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      document.addEventListener('pointerlockchange', () => {
        const l = document.pointerLockElement === canvas;
        if (api.locked && !l && !weUnlocked && document.hasFocus()) { forced.add('menu'); forced.add('cancel'); }
        weUnlocked = false; api.locked = l; if (l) { lockFails = 0; clearTimeout(retry); }
      });
      touch = new TouchControls(ctx, () => poke('touch'), canPlay);
      ctx.provide('input', api);
    },
    update(dt) {
      api.idle += dt;
      prev = now; now = new Set();
      let mx = 0, my = 0, lx = 0, ly = 0;
      if (scripted) {
        for (const a of scripted.down ?? []) now.add(a);
        mx = scripted.moveX ?? 0; my = scripted.moveY ?? 0; lx = scripted.lookX ?? 0; ly = scripted.lookY ?? 0;
        api.idle = 0; tapped.clear(); mdx = mdy = wheel = 0;
      } else {
        for (const a of ACTIONS) for (const c of bindings[a]) if (keys.has(c) || tapped.has(c)) { now.add(a); break; }
        tapped.clear();
        for (const a of forced) now.add(a);
        forced.clear();
        const kx = (now.has('right') ? 1 : 0) - (now.has('left') ? 1 : 0), ky = (now.has('fwd') ? 1 : 0) - (now.has('back') ? 1 : 0);
        if (kx || ky) { const l = driving() ? 1 : Math.hypot(kx, ky); mx = kx / l; my = ky / l; }
        const sens = 0.0022 * look.sensitivity;
        // dragging without the lock has no endless travel, so it turns faster than the captured mouse
        const ks = sens * (api.locked ? 1 : 1.7);
        lx = mdx * ks + padX * sens * 1.1; ly = mdy * ks + padY * sens * 0.9; mdx = mdy = padX = padY = 0;

        const p = pad();
        if (p) {
          const car = driving(), map = car ? PAD_CAR : PAD_FOOT;
          let any = false;
          for (const a in map) for (const i of map[a as AnyAction]!) if ((p.buttons[i]?.value ?? 0) > 0.4) { now.add(a as AnyAction); any = true; }
          const [px, py] = dead(p.axes[0], -p.axes[1]), [rx, ry] = dead(p.axes[2], p.axes[3], 0.12);
          if (px || py || rx || ry) any = true;
          if (px || py) { mx = px; my = car ? 0 : py; }
          if (car) {
            const t = p.buttons[7].value - p.buttons[6].value;
            if (Math.abs(t) > 0.05) { my = t; any = true; }
          }
          // response curve (precise in the middle) + short ease-in so flicks are not jerky
          const curve = (v: number) => v * (0.35 + 0.65 * Math.abs(v));
          const k = 1 - Math.exp(-dt * 18);
          stickX += (curve(rx) - stickX) * k; stickY += (curve(ry) - stickY) * k;
          lx += stickX * 3.1 * dt * look.sensitivity; ly += stickY * 2.1 * dt * look.sensitivity;
          if (any) poke('gamepad');
        }
        if (touch) {
          const t = touch.read();
          if (t.active) { if (t.x || t.y) { mx = t.x; my = t.y; } lx += t.lx * look.sensitivity; ly += t.ly * look.sensitivity; }
          for (const a of t.down) now.add(a);
        }
      }
      if (captured) { mx = my = lx = ly = 0; wheel = 0; }
      api.moveX = mx; api.moveY = my; api.lookX = lx; api.lookY = look.invertY ? -ly : ly;
      api.zoom = wheel; wheel = 0;
    },
  };
}
