// Листівки: come near a place and look at it, and it leaves a postcard with the view you had.
import * as THREE from 'three';
import type { Place } from '@/systems/gazetteer/api';
import { h } from '@/systems/ui/dom';
import type { Game } from '../core/game';
import { save, touch, putPic } from '../core/save';
import { angDiff, headingTo } from '../core/game';
import { L, tx, plural } from '../core/text';
import { CARD_TEXT } from './texts';

/** no card, no joke, no camera: people come here to be quiet */
const SILENT = new Set(['trade_unions_house']);
const SOMBRE_ID = new Set(['kulykove_pole', 'chumka_plague_hill', 'prison_castle', 'obelisk_to_the_unknown_sailor', '411th_battery_memorial', 'preobrazhenskyi_park']);
export const sombre = (p: Place) => /олокост|жертв|загибл|емор[іи]ал|репрес/i.test(p.uk + p.ru) || p.type === 'cemetery' || SOMBRE_ID.has(p.id);
/** what belongs in the album: everything but plain tram stops and hospitals somebody tagged in a hurry */
export const inAlbum = (p: Place) => !SILENT.has(p.id) && !(p.auto && (p.type === 'station_tram' || p.type === 'hospital'));

export function cardBody(p: Place): string {
  const t = CARD_TEXT[p.id], l = save.flags.lang as 'uk' | 'ru' | 'en';
  if (t && l !== 'en') return t[l === 'uk' ? 0 : 1];
  return p.about; // English is better than an empty card
}

export class Discoveries {
  private t = 0; private dwell = new Map<string, number>(); private rest = 12; private last = new THREE.Vector3(); private had = false; private busy = false;
  constructor(private g: Game) {
    save.flags.lang = g.ctx.settings.lang; g.ctx.bus.on('ui:lang', (e) => { save.flags.lang = e.lang; });
    g.ctx.bus.on('ui:start', () => { this.rest = 12; });
  }
  get total() { return Object.keys(save.found).length; }
  update(dt: number) {
    this.rest -= dt; if ((this.t += dt) < 0.4) return; const step = this.t; this.t = 0;
    const { g } = this, q = g.pos, gaz = g.gaz; if (!gaz || !g.ctx.terrain.ready || g.player.teleporting) { this.had = false; this.rest = Math.max(this.rest, 3); return; }
    this.walk(q, step);
    if (g.quiet > 0 || g.player.mode === 'vehicle' || this.busy || !g.free || this.rest > 0 || document.querySelector('.banner')) return;
    const cam = g.ctx.camera, dir = cam.getWorldDirection(new THREE.Vector3()), look = headingTo({ x: 0, z: 0 }, { x: dir.x, z: dir.z });
    const seen = new Set<string>(); let best: Place | null = null, bs = Infinity;
    for (const p of gaz.placesNear(q.x, q.z, 150)) {
      if (save.found[p.id] || !inAlbum(p)) continue;
      const d = Math.hypot(p.x - q.x, p.z - q.z), reach = p.type === 'suburb' || p.type === 'park' || p.type === 'beach' ? Math.min(p.r, 140) : Math.min(120, Math.max(p.auto ? 26 : 32, p.r + (p.rank === 1 ? 45 : p.auto ? 14 : 26)));
      if (d > reach) continue;
      const inside = d < Math.max(6, p.r * 0.75), off = angDiff(headingTo(cam.position, p), look);
      if (!inside && off > 24 + Math.min(20, (p.r / d) * 30)) continue;
      if (!inside && d > 22 && this.blocked(p, d)) continue;
      const w = (this.dwell.get(p.id) ?? 0) + step; seen.add(p.id); this.dwell.set(p.id, w);
      if (w < (p.auto ? 1.6 : 0.8)) continue;
      const s = p.rank * 40 + (p.auto ? 100 : 0) + d; if (s < bs) { bs = s; best = p; }
    }
    for (const k of this.dwell.keys()) if (!seen.has(k)) this.dwell.delete(k);
    if (best) void this.find(best, false);
  }
  /** a wall well in front of the place */
  private blocked(p: Place, d: number) {
    const c = this.g.ctx.camera.position, o = new THREE.Vector3(c.x, this.g.pos.y + 4.5, c.z), v = new THREE.Vector3(p.x - c.x, 0, p.z - c.z).normalize();
    const hit = this.g.col.raycast(o, v, d); return !!hit && hit.distance < d - p.r - 9;
  }
  async find(p: Place, forced: boolean) {
    if (save.found[p.id]) return false;
    const { g } = this; this.busy = true; save.found[p.id] = Math.round(Date.now() / 60000); touch(); this.dwell.delete(p.id);
    const quiet = sombre(p), minor = !!p.auto || p.rank >= 4, film = !forced && !quiet && !minor && p.rank === 1 && p.r < 60 && !/street|square|park|beach|suburb/.test(p.type) && save.opts.cinema && !g.run && g.player.mode === 'foot';
    let pic: string | null = null;
    try {
      if (film) { await this.pushIn(p); pic = this.snap(); g.cine.end(); }
      else pic = this.snap();
      if (pic) void putPic(`place:${p.id}`, pic);
      this.card(p, pic, minor, quiet);
    } finally { this.busy = false; this.rest = minor ? 9 : 14; }
    g.ctx.bus.emit('gameplay:discover', { id: p.id, total: this.total });
    return true;
  }
  /** the player's own head is not on the picture */
  private snap() { const o = this.g.player.object, v = o?.visible; if (o) o.visible = false; const s = this.g.cine.snap(); if (o) o.visible = v ?? true; return s; }
  private async pushIn(p: Place) {
    const { g } = this, c = g.ctx.camera, from = c.position.clone(), top = g.ctx.use<any>('buildings')?.at?.(p.x, p.z), y0 = g.ctx.terrain.heightAt(p.x, p.z);
    const aim = new THREE.Vector3(p.x, y0 + (top ? Math.min(14, top.height * 0.55) : 4), p.z), d = aim.distanceTo(from), v = aim.clone().sub(from).normalize();
    const look = c.getWorldDirection(new THREE.Vector3()).multiplyScalar(d).add(from), size = Math.max(9, Math.min(46, p.r * 0.9));
    const fov1 = THREE.MathUtils.clamp((Math.atan2(size, d) * 2 * 180) / Math.PI, 20, c.fov), to = from.clone().addScaledVector(v, Math.min(1.2, d * 0.05)); to.y += 0.35;
    const skip = () => g.cine.end(), T = performance.now(), key = (e: Event) => { if (performance.now() - T > 400 && (e as KeyboardEvent).key !== 'Shift') skip(); };
    addEventListener('keydown', key); addEventListener('pointerdown', key);
    await g.cine.play({ from, to, look, look1: aim, fov: c.fov, fov1, secs: 3.2, hold: 0.7 });
    removeEventListener('keydown', key); removeEventListener('pointerdown', key);
  }
  private card(p: Place, pic: string | null, minor: boolean, quiet: boolean) {
    const { g } = this, n = g.ui.names({ uk: p.uk, ru: p.ru, en: p.en });
    if (!quiet) g.ctx.bus.emit(minor ? 'ui:open' : 'ui:discovery', {});
    const body = cardBody(p), num = this.total;
    const el = h(`div.gp-card${minor ? '.minor' : ''}${quiet ? '.quiet' : ''}`, null,
      pic ? h('div.gp-pic', null, h('img', { src: pic, alt: '' })) : null,
      h('div.gp-tx', null,
        quiet ? null : h('div.gp-stamp', null, h('b', null, 'Одеса'), h('span', null, String(num))),
        h('h3', null, n.title), [n.sub, p.nick && p.nick !== n.title ? `«${p.nick}»` : ''].filter(Boolean).length ? h('p.gp-nick', null, [n.sub, p.nick && p.nick !== n.title ? `«${p.nick}»` : ''].filter(Boolean).join(' · ')) : null,
        minor || !body ? null : h('p.gp-body', null, body)));
    g.layer.querySelectorAll('.gp-card').forEach((q) => q.remove());
    g.layer.append(el);
    const ms = minor ? 4200 : Math.min(9000, 4500 + body.length * 28); setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 700); }, ms);
    if (num === 1) setTimeout(() => g.toast(tx('Postcards are kept in your notebook — press T', 'Листівки складаються в записник — клавіша T', 'Открытки складываются в записную книжку — клавиша T'), 'pin', 6000), ms + 600);
    if (num % 50 === 0 && !quiet) g.toast(plural(num, ['postcard', 'postcards'], ['листівка', 'листівки', 'листівок'], ['открытка', 'открытки', 'открыток']), 'monument', 5000);
  }
  /** streets and quarters remember who walked them */
  private walk(q: THREE.Vector3, _s: number) {
    const { g } = this, d = Math.hypot(q.x - this.last.x, q.z - this.last.z), had = this.had; this.last.copy(q); this.had = true;
    if (!had || d > 12 || d < 0.15 || g.player.mode !== 'foot') return;
    save.walked += d; touch();
    const s = g.map?.streetAt(q.x, q.z, 16)?.uk; if (s) save.streets[s] = Math.round(((save.streets[s] ?? 0) + d) * 10) / 10;
    const k = g.gaz?.districtAt(q.x, q.z)?.id.split('~')[0]; if (k) save.districts[k] = Math.round(((save.districts[k] ?? 0) + d) * 10) / 10;
  }
}
