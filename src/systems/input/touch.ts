// Touch: left half = floating stick, right half = look drag, two buttons (use / jump). Built on the first touch.
import type { GameContext } from '@/core/api';
import type { AnyAction } from './api';

const R = 56;

export class TouchControls {
  private stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private lookId = -1; private lastX = 0; private lastY = 0;
  private dx = 0; private dy = 0;
  private held = new Set<AnyAction>(); private tapped = new Set<AnyAction>();
  private base?: HTMLDivElement; private knob?: HTMLDivElement;
  private out = { active: false, x: 0, y: 0, lx: 0, ly: 0, down: new Set<AnyAction>() };

  constructor(private ctx: GameContext, private poke: () => void, private canPlay: () => boolean) {
    const c = ctx.canvas;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', (e) => this.start(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.end(e));
    c.addEventListener('pointercancel', (e) => this.end(e));
  }

  private build() {
    if (this.base || this.ctx.debug.shot) return;
    const div = (css: string, text = '') => {
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;border-radius:50%;box-sizing:border-box;user-select:none;-webkit-user-select:none;touch-action:none;' + css;
      d.textContent = text; this.ctx.ui.root.appendChild(d); return d;
    };
    this.base = div(`width:${2 * R}px;height:${2 * R}px;border:2px solid rgba(243,238,226,.45);background:rgba(20,28,36,.22);pointer-events:none;display:none;`);
    this.knob = div('width:46px;height:46px;background:rgba(243,238,226,.6);pointer-events:none;display:none;');
    const btn = (right: number, bottom: number, text: string, acts: AnyAction[]) => {
      const b = div(`right:calc(${right}px + env(safe-area-inset-right));bottom:calc(${bottom}px + env(safe-area-inset-bottom));width:64px;height:64px;` +
        'background:rgba(20,28,36,.38);border:2px solid rgba(243,238,226,.55);color:#F3EEE2;font:600 22px/60px "PT Sans",sans-serif;text-align:center;pointer-events:auto;', text);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); for (const a of acts) { this.held.add(a); this.tapped.add(a); } this.poke(); });
      const up = () => { for (const a of acts) this.held.delete(a); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    };
    btn(24, 104, '✋', ['interact', 'enterExit']);
    btn(96, 34, '⤒', ['jump', 'brake']);
  }

  private start(e: PointerEvent) {
    if (e.pointerType !== 'touch' || !this.canPlay()) return;
    this.build(); this.poke();
    if (e.clientX < innerWidth * 0.45 && !this.stick) {
      this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
      this.draw(e.clientX, e.clientY);
    } else if (this.lookId < 0) { this.lookId = e.pointerId; this.lastX = e.clientX; this.lastY = e.clientY; }
  }
  private move(e: PointerEvent) {
    if (e.pointerType !== 'touch') return;
    const s = this.stick;
    if (s && e.pointerId === s.id) {
      let x = e.clientX - s.ox, y = e.clientY - s.oy;
      const l = Math.hypot(x, y), m = l > R * 1.25 ? (R * 1.25) / l : 1;
      x *= m; y *= m;
      s.x = x / R; s.y = -y / R;
      this.draw(s.ox + x, s.oy + y); this.poke();
    } else if (e.pointerId === this.lookId) {
      this.dx += e.clientX - this.lastX; this.dy += e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY; this.poke();
    }
  }
  private end(e: PointerEvent) {
    if (this.stick?.id === e.pointerId) { this.stick = null; this.draw(0, 0); }
    if (this.lookId === e.pointerId) this.lookId = -1;
  }
  private draw(x: number, y: number) {
    if (!this.base || !this.knob) return;
    const s = this.stick;
    this.base.style.display = this.knob.style.display = s ? 'block' : 'none';
    if (!s) return;
    this.base.style.transform = `translate(${s.ox - R}px,${s.oy - R}px)`;
    this.knob.style.transform = `translate(${x - 23}px,${y - 23}px)`;
  }

  read() {
    const o = this.out;
    o.down.clear();
    for (const a of this.held) o.down.add(a);
    for (const a of this.tapped) o.down.add(a);
    this.tapped.clear();
    o.x = o.y = 0;
    if (this.stick) {
      const l = Math.hypot(this.stick.x, this.stick.y);
      if (l > 0.12) { const m = Math.min(1, l) / l; o.x = this.stick.x * m; o.y = this.stick.y * m; }
      if (l > 1.12) o.down.add('sprint'); // push the stick past its rim to run
    }
    o.lx = this.dx * 0.0052; o.ly = this.dy * 0.0042; this.dx = this.dy = 0;
    o.active = !!this.stick || o.lx !== 0 || o.ly !== 0;
    return o;
  }
}
