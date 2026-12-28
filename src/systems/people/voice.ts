// Barks, small talk and reactions: what people say to and about the player.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { phrasesOf, type PhraseGroupId } from '@/systems/gazetteer/phrases';
import type { InteractApi, PlayerApi } from '@/systems/player/api';
import { rand01, hash3 } from '@/shared/rng';
import type { Market } from './market';
import type { Person } from './person';
import { DIALOGS, GROUP_OF, type Line, LINES, NAMES } from './talk';
import { Scene } from './scenes';
import { headingOf, rr, within, wrap } from './util';
import type { World } from './world';

const V = new THREE.Vector3();
export class Voice {
  private t = 0; private quiet = 6; private recent: string[] = []; private target: Person | null = null; private tp = new THREE.Vector3(0, -999, 0); private talk: { p: Person; lines: readonly Line[]; i: number; t: number; back: (() => void) | null } | null = null; private scold = 0; private hooked = false; private cry = 4; private seenRun = 0; private bumpT = 0; private bumped = new Map<number, number>();
  constructor(private w: World, private market: Market) {
    const ctx = w.ctx; ctx.when<InteractApi>('interact').then((it) => { it.add({ id: 'people:talk', position: () => this.tp, radius: 2.3, priority: -1, label: () => this.target?.talkLabel ?? (ctx.settings.lang === 'en' ? 'Talk' : ctx.settings.lang === 'uk' ? 'Поговорити' : 'Поговорить'), canUse: () => !!this.target?.alive && !this.talk, onUse: () => this.begin() }); }).catch(() => {});
    if (!this.hooked) { this.hooked = true; ctx.bus.on('player:emote', (e) => this.emote(e.name)); }
  }
  private get ctx(): GameContext { return this.w.ctx; }
  name(p: Person) { if (p.name) return p.name; const l = NAMES[p.arch] ?? ['Прохожий']; let n = l[hash3(p.spec.height * 1000, p.spec.skin, p.spec.hair) % l.length]; if (n === 'Дворничка' && p.spec.sex === 'm') n = 'Дворник'; if (p.spec.sex === 'f') n = ({ Турист: 'Туристка', Студент: 'Студентка', Отдыхающий: 'Отдыхающая', Прохожий: 'Прохожая', Официант: 'Официантка', Вася: 'Прохожая' } as Record<string, string>)[n] ?? n; else n = ({ Туристка: 'Турист', Прохожая: 'Прохожий', Покупательница: 'Покупатель' } as Record<string, string>)[n] ?? n; if (/fishmonger|market_seller/.test(p.arch) && p.spec.sex === 'm') n = ['Лёня', 'Дядя Витя', 'Рома'][p.id % 3]; return (p.name = n); }
  say(p: Person, text: string, gloss?: string, ms?: number) {
    this.ctx.ui.subtitle(this.name(p), text, gloss, ms); p.saidAt = this.ctx.elapsed; this.ctx.bus.emit('people:say', { id: p.id, archetype: p.arch, x: p.x, y: p.y + 1.5, z: p.z, text });
    if (p.mode === 'stay' && !p.seat && /^(idle|talk|listen|sell|weigh|argue)/.test(p.body.clip)) { p.busyTalk = (ms ?? 3200) / 1000; p.body.play(rand01(p.id, this.ctx.frame) < 0.6 ? 'talk' : 'explain', 0.35); }
  }
  private fresh(l: readonly { text: string; gloss: string }[]) { for (let k = 0; k < 6; k++) { const q = l[Math.floor(this.w.rng() * l.length)]; if (q && !this.recent.includes(q.text)) { this.recent.push(q.text); if (this.recent.length > 70) this.recent.shift(); return q; } } return null; }
  group(p: Person): PhraseGroupId | null { return (p.group as PhraseGroupId | null) ?? (p.origin === 'ambient' ? GROUP_OF[p.arch] ?? null : null); }
  private line(p: Person) { const st = this.market.stallOf.get(p); if (st && this.w.rng() < 0.35) { const pr = st.prices?.[Math.floor(this.w.rng() * st.prices.length)], n = st.ru.split(',')[0].trim(), c = n[0].toUpperCase() + n.slice(1); return { text: pr ? `${c}! ${pr}! Подходим, не стесняемся!` : `${c}! Свежее не бывает!`, gloss: `Calling out the goods${pr ? ` and the price, ${pr.replace(/^\D+/, '')} hryvnias` : ''}: come closer, don't be shy!` }; } const g = this.group(p); return g ? this.fresh(phrasesOf(g)) : null; }

  // ───────────────────────────────────────── «Поговорить»
  private begin() {
    const p = this.target; if (!p) return; const c = this.ctx; c.bus.emit('people:talk', { id: p.id, archetype: p.arch, x: p.x, z: p.z }); let back: (() => void) | null = null; const pl = c.player.position, face = Math.atan2(pl.x - p.x, pl.z - p.z);
    if (p.mode === 'walk' || p.mode === 'follow') { const m = p.mode; this.w.stay(p, [['talkCalm', 4, 8], ['listen', 4, 7]], { face }); for (const q of p.mates) this.w.stay(q, [['idleLook', 5, 9]], {}); back = () => { if (!p.alive) return; p.mode = m; for (const q of p.mates) if (q.alive) q.mode = 'follow'; }; } else if (!p.seat && !(p.scene instanceof Scene)) { const f0 = p.face; p.face = face; back = () => { p.face = f0; }; }
    const w0 = p.watch; p.watch = 'player'; const b0 = back; back = () => { p.watch = w0; b0?.(); };
    if (p.talkFn) { p.talkFn(p); this.talk = { p, lines: [], i: 0, t: 2.5, back }; return; }
    const g = this.group(p) ?? 'general', d = DIALOGS[g] ?? DIALOGS.general, k = Math.floor(this.w.rng() * d.length); this.talk = { p, lines: d[k], i: 0, t: 0, back };
  }
  private converse(dt: number) {
    const k = this.talk; if (!k) return; k.t -= dt; const pl = this.ctx.player.position; if (!k.p.alive || Math.hypot(pl.x - k.p.x, pl.z - k.p.z) > 6) { k.back?.(); this.talk = null; return; } if (k.t > 0) return;
    if (k.i >= k.lines.length) { k.back?.(); this.talk = null; this.quiet = 7; return; } const [who, text, gloss] = k.lines[k.i++], ms = 1500 + text.length * 48; k.t = ms / 1000; if (who) this.ctx.ui.subtitle(this.ctx.settings.lang === 'en' ? 'You' : this.ctx.settings.lang === 'uk' ? 'Ви' : 'Вы', text, gloss, ms); else this.say(k.p, text, gloss, ms);
  }

  // ───────────────────────────────────────── reactions
  private emote(name: string) {
    const pl = this.ctx.player.position, L = this.w.people.filter((p) => Math.hypot(p.x - pl.x, p.z - pl.z) < 12).sort((a, b) => a.d2 - b.d2);
    if (name === 'squat') { const g = L.find((p) => p.arch === 'gopnik' && Math.hypot(p.x - pl.x, p.z - pl.z) < 5.5); if (g) { const l = LINES.squat[Math.floor(this.w.rng() * 3)]; g.watch = 'player'; this.say(g, l[0], l[1], 3200); this.quiet = 9; } }
    if (name === 'wave') { let n = 0; for (const p of L) { if (n > 2) break; const dx = pl.x - p.x, dz = pl.z - p.z; if (p.arch === 'cyclist') continue; if (p.mode === 'stay' && !p.seat) { p.face = Math.atan2(dx, dz); p.busyTalk = 2.6; p.body.play('greet', 0.25); n++; } else if (Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz > 0) { p.body.gesture('wave'); n++; } } if (n && L[0]) this.say(L[0], this.ctx.time.hours > 17 ? 'Добрый вечер, добрый вечер!' : 'Здравствуйте, здравствуйте!', this.ctx.time.hours > 17 ? 'Good evening, good evening!' : 'Hello, hello!'); }
  }
  private cars(dt: number) {
    const pl = this.ctx.player as PlayerApi, v = pl.vehicle ? pl.velocity : null; if (!v || pl.mode !== 'vehicle') return; const sp = Math.hypot(v.x, v.z); this.scold -= dt; if (sp < 1.2) return; const fx = v.x / sp, fz = v.z / sp, x = pl.position.x, z = pl.position.z; let nearest: Person | null = null, nd = 1e9;
    for (const p of this.w.people) { if (p.d2 > 900) continue; const dx = p.x - x, dz = p.z - z, a = dx * fx + dz * fz, b = dx * -fz + dz * fx, d = Math.hypot(dx, dz); if (d < nd && !p.seat) { nd = d; nearest = p; } if (a > -1 && a < 2.4 + sp * 1.1 && Math.abs(b) < 1.7 && p.origin !== 'api' && !p.seat && p.then === null && !/^(sun|swim|tread|wade)/.test(p.body.clip)) { const s = b >= 0 ? 1 : -1, k = 2.6 - Math.abs(b); p.kerb = null; p.route = null; this.w.walkTo(p, p.x - fz * s * k, p.z + fx * s * k, () => { const back = p.leader ? () => { p.mode = 'follow'; } : () => this.w.leave(p); const u = this.w.roads?.surfaceAt(p.x, p.z).zone; if (u === 'carriageway' || u === 'tracks') { back(); return; } this.w.stay(p, [['shrug', 2, 3]], { face: Math.atan2(x - p.x, z - p.z), for: 3, then: back }); }); p.hurry = 2; if (this.scold < 0) { const l = LINES.dodge[Math.floor(this.w.rng() * 3)]; this.say(p, l[0], l[1]); this.scold = 9; } } }
    if (this.scold < 0 && nearest && nd < 11 && this.w.roads?.surfaceAt(x, z).zone === 'sidewalk') { const l = LINES.sidewalk[Math.floor(this.w.rng() * 4)]; this.say(nearest, l[0], l[1]); if (nearest.mode === 'stay') nearest.face = Math.atan2(x - nearest.x, z - nearest.z); this.scold = 12; }
  }

  /** you walked into somebody */
  private bump(p: Person) {
    const n = (this.bumped.get(p.id) ?? 0) + 1, r = this.w.rng, pl = this.ctx.player.position, L = n > 1 ? LINES.bumpAgain : this.market.active ? LINES.bumpMarket : LINES.bump; this.bumped.set(p.id, n); if (this.bumped.size > 60) this.bumped.clear();
    let l = L[Math.floor(r() * L.length)]; for (let k = 0; k < 6 && (this.recent.includes(l[0]) || (p.spec.sex === 'm' && /проверяла/.test(l[0]))); k++) l = L[Math.floor(r() * L.length)]; if (p.spec.sex === 'm' && /проверяла/.test(l[0])) l = L[0]; this.recent.push(l[0]);
    const face = Math.atan2(pl.x - p.x, pl.z - p.z); if (p.origin !== 'api' && (p.mode === 'walk' || p.mode === 'follow')) { const m = p.mode, back = () => { p.watch = null; p.mode = m; for (const q of p.mates) if (q.alive && q.mode === 'stay') q.mode = 'follow'; }; this.w.stay(p, [['argue', 3, 4], ['shrug', 2, 3]], { face, for: 3.4, then: back }); for (const q of p.mates) if (q.alive && q.mode === 'follow') this.w.stay(q, [['idleLook', 4, 6]], { face: Math.atan2(pl.x - q.x, pl.z - q.z) }); } else if (p.mode === 'stay' && !p.seat && !p.fixedY && !(p.scene instanceof Scene)) p.face = face;
    p.watch ??= 'player'; this.say(p, l[0], l[1], 3400); this.quiet = Math.max(this.quiet, 8); this.bumpT = 7;
  }

  update(dt: number) {
    const c = this.ctx; if (c.debug.freeCam) return; this.converse(dt); this.cars(dt); this.bumpT -= dt; this.quiet -= dt; this.cry -= dt; if ((this.t += dt) < 0.15) return; this.t = 0; const pl = c.player as PlayerApi, x = pl.position.x, z = pl.position.z, y = pl.position.y, foot = pl.mode === 'foot';
    // who could I talk to?
    let best: Person | null = null, bs = 1e9; const h = pl.heading, fx = Math.sin((h * Math.PI) / 180), fz = -Math.cos((h * Math.PI) / 180), near: Person[] = [];
    for (const p of this.w.people) { if (p.d2 > 700) continue; const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (Math.abs(p.y - y) > 2.5) continue; if (d < 8) near.push(p); if (d < 2.3 && foot && p.spec.age !== 'child' && p.arch !== 'cyclist' && p.arch !== 'jogger') { const s = d - 1.2 * ((dx * fx + dz * fz) / (d || 1)) - (p.talkFn ? 1.5 : 0); if (s < bs) { bs = s; best = p; } } }
    this.target = best; if (best) this.tp.set(best.x, best.y, best.z); else this.tp.y = -999; if (this.talk) return;
    // running past, or into somebody
    const sp = Math.hypot(pl.velocity.x, pl.velocity.z), push = Math.hypot(c.input.moveX, c.input.moveY) > 0.3; if (foot && push && this.bumpT < 0 && !c.input.captured) for (const p of near) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < 0.86 && dx * fx + dz * fz > d * 0.45 && p.spec.age !== 'child' && !p.kerb && !/^(sun|swim|tread|sleep)/.test(p.body.clip)) { this.bump(p); return; } }
    if (foot && sp > 4.4 && c.elapsed - this.seenRun > 5) for (const p of near) { const d = Math.hypot(p.x - x, p.z - z); if (d < 5 && p.watch === null) { p.watch = 'player'; setTimeout(() => { if (p.watch === 'player') p.watch = null; }, 2500); this.seenRun = c.elapsed; if (this.quiet < 0 && this.w.rng() < 0.4 && /babushka|dedushka|uncle|matron/.test(p.arch)) { const l = LINES.run[Math.floor(this.w.rng() * 3)]; this.say(p, l[0], l[1]); this.quiet = 12; } } }
    // criers are heard further off
    if (this.cry < 0) for (const p of this.w.people) if ((p.tag === 'porter' || (p.tag === 'crier' && within(c.time.hours, 9, 20.6))) && Math.hypot(p.x - x, p.z - z) < (p.tag === 'porter' ? 11 : 26)) { const l = p.tag === 'porter' ? LINES.porter : LINES.beach, q = l[Math.floor(this.w.rng() * l.length)]; this.say(p, q[0], q[1]); this.cry = rr(this.w.rng, 16, 28); this.quiet = Math.max(this.quiet, 5); return; }
    // across the yard, over your head
    if (this.cry < 0 && this.quiet < 3) { const W = this.w.people.filter((p) => p.tag === 'window' && Math.hypot(p.x - x, p.z - z) < 24).sort((a, b) => a.d2 - b.d2); if (W.length > 1) { const o = W.find((p) => p !== W[0] && Math.hypot(p.x - W[0].x, p.z - W[0].z) < 40); if (o) { const left = LINES.yard.filter((q) => !this.recent.includes(q[0])), Y = left.length ? left : LINES.yard, l = Y[Math.floor(this.w.rng() * Y.length)]; this.recent.push(l[0]); this.say(W[0], l[0], l[1], 3000); setTimeout(() => { if (o.alive && !this.talk) this.say(o, l[2], l[3], 3000); }, 3100); this.cry = rr(this.w.rng, 22, 40); this.quiet = 9; return; } } }
    if (this.quiet > 0 || !foot && pl.mode !== 'vehicle' || (pl.mode === 'vehicle' && sp > 3) || c.input.captured) return;
    let who: Person | null = null, score = 0; for (const p of near) { if (c.elapsed - p.saidAt < 70 || p.spec.age === 'child' || !this.group(p) || p.kerb || this.w.isSombre(p.x, p.z)) continue; const d = Math.hypot(p.x - x, p.z - z), ang = Math.cos(wrap(((headingOf(p.yaw) - headingOf(Math.atan2(x - p.x, z - p.z))) * Math.PI) / 180)); V.set(p.x - c.camera.position.x, 0, p.z - c.camera.position.z).normalize(); const seen = V.dot(c.camera.getWorldDirection(new THREE.Vector3())) > 0.3; let s = (8 - d) * (seen ? 1 : 0.25) * (0.6 + 0.4 * ang) * (p.mode === 'walk' ? 0.25 : 1) * (p.watch ? 1.6 : 1) * (p.arch === 'gopnik' ? 2.2 : 1) * (p.tag === 'seller' ? 1.4 : 1); if (d > 6 && p.arch !== 'gopnik') s *= 0.4; if (s > score) { score = s; who = p; } }
    if (!who || score < 1.6) { this.quiet = 0.8; return; } const l = this.line(who); if (l) this.say(who, l.text, l.gloss); this.quiet = this.market.active ? rr(this.w.rng, 5.5, 10) : rr(this.w.rng, 9, 17);
  }
}
