// Full-screen fade used by teleports: sea-dark, never pure black.
import type { GameContext } from '@/core/api';

export class Fade {
  private el: HTMLDivElement | null = null;
  constructor(private ctx: GameContext) {}
  to(alpha: 0 | 1, seconds: number): Promise<void> {
    if (!this.el) {
      const d = (this.el = document.createElement('div'));
      d.style.cssText = 'position:fixed;inset:0;background:#0d1620;opacity:0;pointer-events:none;z-index:5;';
      (this.ctx.ui.root ?? document.body).appendChild(d);
    }
    const d = this.el;
    d.style.transition = seconds ? `opacity ${seconds}s ease-in-out` : 'none';
    void d.offsetWidth; // commit the transition start state
    d.style.opacity = String(alpha);
    return new Promise((r) => setTimeout(r, seconds * 1000));
  }
}
