// The shared desk of every activity: services, money and pockets, speech, people, camera, running story.
import * as THREE from 'three';
import type { GameContext, InputAction } from '@/core/api';
import type { UiService } from '@/systems/ui/api';
import type { MapApi } from '@/systems/map/api';
import type { InteractApi, PlayerApi } from '@/systems/player/api';
import type { GazetteerApi } from '@/systems/gazetteer/api';
import type { AudioApi } from '@/systems/audio/api';
import type { CollisionApiEx } from '@/systems/collision/api';
import type { ItemDef, ItemId, Line, Tx } from '../api';
import { L, toMe, tx, uah } from './text';
import { readMe } from './me';
import { putPic, save, touch } from './save';
import { Run, Stopped } from './run';
import { Cast } from './cast';
import { Cine } from './cine';
import { h } from '@/systems/ui/dom';
import { ITEMS } from './items';

export interface Activity {
  id: string; name: Tx; blurb: Tx;
  /** where the player should go to begin; live, because grandma may live anywhere */
  at(g: Game): { x: number; z: number };
  /** somebody (or something) that offers it in the world. Called once, when the world is up. */
  setup?(g: Game): void;
  run(r: Run, args: any): Promise<void>;
  /** not listed until this is true */
  open?(g: Game): boolean;
  /** what `score` means on the notebook page */
  best?: (n: number) => string;
}

export class Game {
  private ui_!: UiService; run: Run | null = null; readonly acts: Activity[] = [];
  readonly cast: Cast; readonly cine: Cine;
  /** own overlay layer, styled like the ui, hidden with it */
  readonly layer = h('div.ui-shell.gp-layer');
  /** things that run every frame whatever is going on */
  readonly ticks: ((dt: number) => void)[] = [];
  /** discoveries stay silent while > 0 */
  quiet = 0;
  private purse = h('div.gp-purse'); private purseT = 0; goalNow: Parameters<UiService['objective']>[0] = null;

  constructor(readonly ctx: GameContext) { this.cast = new Cast(this); this.cine = new Cine(this); this.layer.append(this.purse); }

  /** the ui, with every spoken line put into the right gender for the person playing */
  get ui() { return this.ui_; }
  set ui(u: UiService) {
    const over: any = {
      subtitle: (w: string, l: string, g?: string, ms?: number) => u.subtitle(w, toMe(l), g, ms),
      choices: (w: string, l: string, g: string | undefined, o: { text: string; gloss?: string }[]) => { this.hush(); this.freeMouse(); this.asking++; return u.choices(w, toMe(l), g, o.map((q) => ({ ...q, text: toMe(q.text) }))).finally(() => { this.asking--; }); },
    };
    this.ui_ = new Proxy(u, { get: (t, k) => over[k] ?? (typeof (t as any)[k] === 'function' ? (t as any)[k].bind(t) : (t as any)[k]) }); readMe();
  }
  /** Give the mouse back to the page for a screen or a question, and take it again afterwards. Capturing the input first
   *  tells it that losing the lock is our doing and not an Esc, which would close the screen again. */
  private relock = false;
  private freeMouse() { if (document.pointerLockElement) { this.relock = true; this.ctx.input.captured = true; } }
  open(id: string, args?: any) { this.freeMouse(); this.ui_.openScreen(id, args); }
  /** a question is on screen */
  asking = 0;
  /** Enter was tapped: the line being read is over. Held: the whole scene is. */
  private taps = 0; held = false;
  tapSkip() { this.taps++; }
  /** true once per tap; lines call it every frame while they are up */
  skipped() { const v = this.taps > 0; if (v) this.hush(); this.taps = 0; return v; }
  /** take the spoken lines off the screen */
  hush() { this.taps = 0; for (const e of this.ui_.root.querySelectorAll('.sub')) e.remove(); }
  /** a line outside of a Run: resolves when it has been read or tapped away */
  read(ms: number): Promise<void> { const t = performance.now(); this.taps = 0; return new Promise((ok) => { const f = () => { if (performance.now() - t >= ms || this.skipped()) ok(); else setTimeout(f, 40); }; f(); }); }

  get player() { return this.ctx.player as PlayerApi; }
  get pos() { return this.ctx.player.position; }
  get map() { return this.ctx.use<MapApi>('map'); }
  get gaz() { return this.ctx.use<GazetteerApi>('gazetteer'); }
  get audio() { return this.ctx.use<AudioApi>('audio'); }
  get col() { return this.ctx.collision as unknown as CollisionApiEx; }
  /** no menus, no teleport, no cutscene: the player is actually out there */
  get free() { return !this.ui.screen && !this.player.teleporting && !this.ctx.input.captured && !this.cine.on && this.ctx.cameraOwner === 'player'; }

  // ── speech
  say(who: string, line: Line): number {
    const ms = Math.max(2600, 1100 + Math.max(line[0].length, this.ctx.settings.lang === 'en' ? line[1].length : 0) * 62);
    this.ui.subtitle(who, line[0], line[1], ms); return ms;
  }
  /** people are not voiced; a stall answers with the murmur of the trade */
  voice(_who: string) { if (this.run?.id === 'haggle') this.sound('haggle', null, 0.35); }
  sound(kind: string, at?: THREE.Vector3 | null, gain = 1) { this.audio?.oneShot(kind, at ?? null, { gain }); }
  toast(t: Tx | string, icon?: string, ms?: number) { this.ui.toast(L(t), { icon, ms }); }
  goal(o: Parameters<UiService['objective']>[0]) {
    const k = (v: typeof o) => (v ? `${v.title}|${v.detail}|${v.progress}` : ''); if (k(o) === k(this.goalNow)) return;
    this.goalNow = o; this.ui.objective(o);
  }

  // ── money and pockets
  get money() { return save.money; }
  earn(n: number, why?: string) { this.money$(Math.round(n), why); }
  pay(n: number, why?: string): boolean {
    if (save.money < n) { this.toast(tx(`Not enough money: ${uah(save.money)} in your pocket`, `Не вистачає: у кишені ${uah(save.money)}`, `Не хватает: в кармане ${uah(save.money)}`)); return false; }
    this.money$(-Math.round(n), why); return true;
  }
  private money$(d: number, why?: string) {
    if (!d) return; save.money += d; touch(); this.sound('coins', null, 0.7);
    this.purse.replaceChildren(h('b', null, uah(save.money)), h('span', null, `${d > 0 ? '+' : '−'}${Math.abs(d)}${why ? ` · ${why}` : ''}`));
    this.purse.classList.add('on'); this.purse.classList.toggle('minus', d < 0); this.purseT = 3.6;
    this.ctx.bus.emit('gameplay:money', { money: save.money, delta: d });
  }
  count(i: ItemId) { return save.items[i] ?? 0; }
  give(i: ItemId, n = 1) { save.items[i] = this.count(i) + n; touch(); this.fishy(); }
  take(i: ItemId, n = 1) { if (this.count(i) < n) return false; save.items[i] -= n; if (save.items[i] <= 0) delete save.items[i]; touch(); this.fishy(); return true; }
  def(i: ItemId): ItemDef { return ITEMS[i] ?? { name: tx(i, i, i), glyph: '·' }; }
  /** cats follow whoever carries fish */
  fishy() { const n = ['bychok', 'stavrida', 'glos'].reduce((a, i) => a + this.count(i), 0); this.ctx.use<any>('animals')?.setCarryingFish?.(n); }
  respect(who: string, d = 0) { if (d) { save.respect[who] = (save.respect[who] ?? 0) + d; touch(); } return save.respect[who] ?? 0; }

  // ── world helpers
  /** the nearest spot a person can stand on, on the storey of yRef (the topmost surface when it is not given) */
  stand(x: number, z: number, yRef = this.ground(x, z), max = 8): { x: number; y: number; z: number } {
    for (let d = 0; d <= max; d += 0.5) for (let n = d ? Math.max(8, Math.ceil(d * 6)) : 1, i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, y = this.ground(px, pz, yRef);
      if (Math.abs(y - yRef) < 0.9 && this.col.isClear(px, pz, 0.34, y + 0.35, y + 1.7)) return { x: px, y, z: pz };
    }
    return { x, y: this.ground(x, z, yRef), z };
  }
  ground(x: number, z: number, yRef?: number) { return yRef === undefined ? this.ctx.collision.groundAt(x, z) : this.ctx.collision.groundAt(x, z, yRef, 0.8); }
  at(x: number, z: number, up = 0, yRef?: number) { return new THREE.Vector3(x, this.ground(x, z, yRef) + up, z); }
  interact(id: string, position: THREE.Vector3 | (() => THREE.Vector3), radius: number, label: () => string, onUse: () => void, o: { priority?: number; action?: InputAction; whileMounted?: boolean; canUse?: () => boolean } = {}): () => void {
    let off: (() => void) | null = null, dead = false;
    void this.ctx.when<InteractApi>('interact').then((it) => {
      if (dead) return;
      off = it.add({ id: `gp:${id}`, position, radius, label, priority: o.priority ?? 2, action: o.action, whileMounted: o.whileMounted, canUse: () => !this.ui.screen && !this.cine.on && (o.canUse?.() ?? true), onUse });
    });
    return () => { dead = true; off?.(); };
  }
  /** pass the time under a dark screen: "we waited until morning" */
  async skipTo(hour: number, line?: Tx) {
    const f = h('div.gp-black', null, line ? h('p', null, L(line)) : null); this.layer.append(f);
    this.player.freeze('gp-skip', true); void f.offsetWidth; f.classList.add('on');
    await new Promise((r) => setTimeout(r, 900)); this.ctx.time.set(hour);
    await new Promise((r) => setTimeout(r, line ? 2000 : 500)); f.classList.remove('on'); this.player.freeze('gp-skip', false);
    setTimeout(() => f.remove(), 900);
  }

  /** photograph what is on screen for a pin or a card */
  pic(id: string, key = 'pin') { const o = this.player.object, v = o?.visible; if (o) o.visible = false; const s = this.cine.snap(); if (o) o.visible = v ?? true; if (s) void putPic(`${key}:${id}`, s); return s; }

  // ── stories
  start(id: string, args?: any): boolean {
    const a = this.acts.find((q) => q.id === id); if (!a) { console.warn('[gameplay] no activity', id); return false; }
    if (this.run) {
      if (this.run.id === id) return true;
      const cur = this.acts.find((q) => q.id === this.run!.id)!;
      this.toast(tx(`First things first: “${cur.name.en}”. You can drop it in the notebook (T).`, `Спершу закінчимо: «${cur.name.uk}». Облишити можна в записнику (T).`, `Сначала закончим: «${cur.name.ru}». Бросить можно в записной книжке (T).`), 'walk', 5000);
      return false;
    }
    const r = (this.run = new Run(this, id));
    this.ctx.bus.emit('gameplay:start', { id });
    const over = () => {
      r.close(); if (this.run === r) this.run = null; this.player.freeze?.('gp', false);
      if (r.done) { const s = (save.acts[id] ??= { n: 0 }); s.n++; if (r.score !== undefined) s.best = Math.max(s.best ?? -1e9, r.score); touch(); }
      this.ctx.bus.emit('gameplay:end', { id, done: r.done });
    };
    Promise.resolve().then(() => a.run(r, args ?? {})).then(over, (e) => { if (!(e instanceof Stopped)) console.error(`[gameplay] ${id}`, e); over(); });
    return true;
  }
  /** the player dropped it */
  stop() { if (this.run?.id === 'opening') { save.flags.openOff = 1; touch(); } this.run?.close(); this.cine.end(); }

  update(dt: number) {
    if (this.purseT > 0 && (this.purseT -= dt) <= 0) this.purse.classList.remove('on');
    const s = this.ui.screen; if (this.relock && !s && !this.asking && !this.player.frozen && !this.ctx.input.captured) { this.relock = false; Promise.resolve(this.ctx.canvas.requestPointerLock?.() as any).catch(() => {}); }
    this.layer.hidden = this.ctx.debug.shot || !this.ctx.settings.hud || (!!s && s !== 'photo');
    for (const f of this.ticks) { try { f(dt); } catch (e) { warnOnce(e); } }
    this.cast.update(dt);
    if (!s || s === 'photo') this.run?.update(dt);
  }
}
const seen = new Set<string>();
function warnOnce(e: any) { const k = String(e?.message); if (!seen.has(k)) { seen.add(k); console.error('[gameplay]', e); } }
export const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const headingTo = (a: { x: number; z: number }, b: { x: number; z: number }) => (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180 / Math.PI + 360) % 360;
export const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
