// Бычок. Dawn or dusk, a stool on the pier, a float, and somebody who knows better sitting next to you.
import * as THREE from 'three';
import type { Activity, Game } from '../core/game';
import type { Line } from '../api';
import { rngFor } from '@/shared/rng';
import { h } from '@/systems/ui/dom';
import { L, tx } from '../core/text';
import { callGrandma } from '../core/world';
void callGrandma;
interface Spot { x: number; z: number; yaw: number; top: number }
let spots: Spot[] = [], near: Spot | null = null;
let HOME: Spot = { x: 1760.66, z: 2881.53, yaw: -2.95, top: 1.75 };
const CHAT: Line[] = [
  ['Тише. Рыба не глухая, она просто воспитанная.', 'Quiet. The fish aren’t deaf, they’re just well brought up.'], ['Вчера вот такой сорвался. Нет, вот такой. Руки у меня короткие.', 'Yesterday one this big got away. No, this big. My arms are too short.'],
  ['Клюёт у того, кто не ждёт. Вы ждёте. Перестаньте.', 'They bite for the one who isn’t waiting. You’re waiting. Stop it.'], ['Жена спрашивает, где рыба. Я говорю: в море. Разве я соврал?', 'My wife asks where the fish is. In the sea, I say. Did I lie?'],
  ['Бычок — рыба честная. Клюнул — значит, решился.', 'The goby is an honest fish. If it bites, it has made up its mind.'], ['В восемьдесят пятом тут ставрида шла так, шо ведро само просилось.', 'In eighty-five the horse mackerel ran so thick the bucket came asking.'],
];
const HIT: Record<string, Line> = { bychok: ['Бычок! Красавец. Лоб как у боксёра.', 'A goby! A beauty. Forehead like a boxer.'], stavrida: ['Ставридка. На закате она романтичная.', 'Horse mackerel. She’s romantic at sunset.'], glos: ['Глось! Ну всё, теперь вы тут прописаны.', 'A flounder! That’s it, you’re registered here now.'] };
const EARLY: Line[] = [['Рано! Он только понюхал.', 'Too early! He was only smelling it.'], ['Вы его напугали своим энтузиазмом.', 'You scared him with your enthusiasm.']], LATE: Line[] = [['Поздно. Он поел и ушёл, даже спасибо не сказал.', 'Too late. He ate and left without a thank-you.'], ['Уже переваривает.', 'He’s already digesting.']];

class Rig {
  rod: THREE.Mesh; line: THREE.Line; float: THREE.Group; tip = new THREE.Vector3(); private p = new Float32Array(3 * 14); dip = 0; bend = 0; at = new THREE.Vector3();
  constructor(private g: Game, private s: Spot) {
    const M = (c: number) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }); g.ctx.gfx.prepMaterial(m); return m; }, r = new THREE.CylinderGeometry(0.005, 0.018, 3.6, 6); r.translate(0, 1.8, 0); this.rod = new THREE.Mesh(r, M(0x6b4a22)); this.rod.castShadow = true;
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); const lm = new THREE.LineBasicMaterial({ color: 0xc8d0d0, transparent: true, opacity: 0.6 }); g.ctx.gfx.prepMaterial(lm); this.line = new THREE.Line(lg, lm); this.line.frustumCulled = false;
    this.float = new THREE.Group(); const a = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), M(0xd8321f)), b = new THREE.Mesh(new THREE.SphereGeometry(0.076, 12, 8, 0, 7, 1.6, 1.6), M(0xf4f0e4)), c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 5), M(0xd8321f)); c.position.y = 0.13; this.float.add(a, b, c); g.ctx.scene.add(this.rod, this.line, this.float); this.float.visible = this.line.visible = false;
  }
  /** into open water, to the left of the figure as the player sees it now */
  cast(d: number) { const hd = Math.PI - this.s.yaw, off = Math.atan2(Math.sin(this.g.player.lookHeading * Math.PI / 180 - 0.42 - hd), Math.cos(this.g.player.lookHeading * Math.PI / 180 - 0.42 - hd)), a = this.s.yaw - Math.max(-0.75, Math.min(0.75, off)); this.at.set(this.s.x + Math.sin(a) * d, 0, this.s.z + Math.cos(a) * d); this.float.visible = this.line.visible = true; this.dip = 0; }
  reel() { this.float.visible = this.line.visible = false; }
  update(t: number) {
    const { s } = this, q = this.g.pos, sx = Math.sin(s.yaw), sz = Math.cos(s.yaw), base = new THREE.Vector3(q.x + sx * 0.35 - sz * 0.22, q.y + 0.95, q.z + sz * 0.35 + sx * 0.22), up = 0.75 - this.bend * 0.25, dir = new THREE.Vector3(sx * Math.cos(up), Math.sin(up), sz * Math.cos(up));
    this.rod.position.copy(base); this.rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); this.tip.copy(base).addScaledVector(dir, 3.6);
    const lv = this.g.ctx.use<any>('sea')?.levelAt?.(this.at.x, this.at.z) ?? 0; this.float.position.set(this.at.x + Math.sin(t * 0.7) * 0.06, lv + 0.03 - this.dip, this.at.z + Math.cos(t * 0.6) * 0.06); this.float.rotation.z = Math.sin(t * 1.3) * 0.12 + this.dip * 2;
    for (let i = 0; i < 14; i++) { const u = i / 13; this.p[i * 3] = this.tip.x + (this.float.position.x - this.tip.x) * u; this.p[i * 3 + 2] = this.tip.z + (this.float.position.z - this.tip.z) * u; this.p[i * 3 + 1] = this.tip.y + (this.float.position.y + 0.2 - this.tip.y) * u - Math.sin(u * Math.PI) * 0.35 * (1 - this.bend); } this.line.geometry.attributes.position.needsUpdate = true;
  }
  dispose() { for (const o of [this.rod, this.line, this.float]) { o.removeFromParent(); o.traverse((q: any) => { q.geometry?.dispose(); q.material?.dispose?.(); }); } }
}

/** what bites now */
const fish = (hour: number, r: number) => { const dusk = hour > 18 && hour < 21, dawn = hour > 4.5 && hour < 8; if (r < 0.06) return 'glos'; if (dusk ? r < 0.6 : dawn ? r < 0.3 : r < 0.12) return 'stavrida'; return 'bychok'; };

export const fishing: Activity = {
  id: 'fishing', name: tx('Gobies from the pier', 'Бички з пірса', 'Бычки с пирса'),
  blurb: tx('Dawn and dusk are best. Watch the float, not the phone. Sell the catch at Pryvoz or make friends with cats.', 'Найкраще на світанку й надвечір. Дивіться на поплавець, а не в телефон. Улов — на Привоз або котам.', 'Лучше на рассвете и под вечер. Смотрите на поплавок, а не в телефон. Улов — на Привоз или котам.'),
  at: () => HOME, best: (n) => L(tx(`best catch: ${n}`, `найкращий улов: ${n}`, `лучший улов: ${n}`)),
  setup(g) {
    void fetch('/data/beach/spots/piers.json').then((r) => r.json()).then((j) => { for (const p of j.piers) for (const [x, z, yaw] of p.fishers) spots.push({ x, z, yaw, top: p.top }); if (spots.length) HOME = spots.reduce((a, b) => (Math.hypot(b.x - HOME.x, b.z - HOME.z) < Math.hypot(a.x - HOME.x, a.z - HOME.z) ? b : a)); }).catch(() => { spots = [HOME]; });
    const v = new THREE.Vector3(1e6, 0, 0); let t = 0;
    g.interact('fish', () => v, 2.2, () => L(tx('Fish here', 'Порибалити тут', 'Порыбачить тут')), () => { if (near) g.start('fishing', { spot: near }); }, { priority: 1, canUse: () => !!near && !g.run });
    g.ticks.push((dt) => { if ((t += dt) < 0.4) return; t = 0; near = null; const q = g.pos; let b = 3; for (const s of spots) { const d = Math.hypot(s.x - q.x, s.z - q.z); if (d < b) { b = d; near = s; } } if (near) v.set(near.x, q.y, near.z); });
  },
  async run(r, args) {
    const { g } = r, time = g.ctx.time; const s: Spot = args.spot ?? (spots.length ? spots.reduce((a, b) => (r.dist(b) < r.dist(a) ? b : a), HOME) : HOME);
    const P = r.dist(s) < 900 ? s : HOME; if (r.dist(P) > 3.5) { r.goal(tx('To the pier', 'На пірс', 'На пирс'), tx('There’s a free stool', 'Є вільна табуретка', 'Есть свободная табуретка')); r.lead({ ...P, name: tx('The pier', 'Пірс', 'Пирс') }); await r.near(P, 3.2, { onFoot: true }); r.lead(null); }
    const side = { x: P.x + Math.cos(P.yaw) * 2.2, z: P.z - Math.sin(P.yaw) * 2.2 }, hd = (180 - (P.yaw * 180) / Math.PI + 360) % 360, y0 = g.pos.y;
    // the pier usually has its own fishermen; bring one only when nobody is there
    const local = g.ctx.use<any>('people')?.near?.(P.x, P.z, 7, 'fisherman')?.[0], own = local ? null : g.cast.add({ id: `fisher${Math.round(P.x)}`, who: 'fisherman', name: 'Дядя Боря', x: side.x, z: side.z, y: y0, heading: hd, clips: ['fishWait', 'fishWait', 'fishReel'] }); if (own) r.onEnd(() => own.remove());
    const NEIGH: string = local?.name || 'Дядя Боря', n = { gesture: (c: string) => (own ?? local).gesture(c) };
    const scr = new THREE.Vector3(), bob = () => { // the word hangs over the float
      const c = g.ctx.camera; scr.copy(rig.float.position).setY(rig.float.position.y + 0.55).project(c); const on = rig.float.visible && scr.z < 1 && Math.abs(scr.x) < 0.85 && Math.abs(scr.y) < 0.8, st = box.style;
      st.left = on ? `${(scr.x * 0.5 + 0.5) * 100}%` : ''; st.bottom = on ? `${(scr.y * 0.5 + 0.5) * 100}%` : ''; };
    const box = h('div.gp-game'); const rig = new Rig(g, P); r.onEnd(() => rig.dispose()); let t = 0; r.tick((dt) => { t += dt; rig.update(t); bob(); }); g.player.setLook(hd + 8, -8); rig.float.scale.setScalar(2.5);
    g.layer.append(box); r.onEnd(() => box.remove()); const show = (s2: string) => { box.textContent = s2; }; let word = tx('Cast', 'Закинути', 'Закинуть'); const btn = r.button(() => L(word)), CAST = word, PULL = tx('Strike!', 'Підсікай!', 'Подсекай!');
    if (args.spot || (time.hours > 8.5 && time.hours < 17.5)) { const w = time.hours > 9 && time.hours < 16.5 ? await r.ask(NEIGH, ['Сейчас не клёв, сейчас разговоры. Клёв — под вечер.', 'This isn’t biting time, it’s talking time. They bite towards evening.'], [['Подождём вечера вместе.', 'Let’s wait for the evening together.'], ['Мне и поговорить хорошо.', 'Talking is fine with me.']]) : 1; if (w === 0) await g.skipTo(18.4, tx('Three hours, two sandwiches, one theory about the port.', 'Три години, два бутерброди, одна теорія про порт.', 'Три часа, два бутерброда, одна теория про порт.')); }
    let left = 6, got = 0; const R = rngFor('fish', Math.floor(g.ctx.elapsed * 10)), pick = <T>(a: T[]) => a[Math.floor(R() * a.length)], E = g.ui.glyph('interact');
    const bag = () => r.goal(tx('Gobies from the pier', 'Бички з пірса', 'Бычки с пирса'), tx('Walk away when you have had enough', 'Набридне — просто підіть', 'Надоест — просто уйдите'), `${got} · ${L(tx('bait', 'наживка', 'наживка'))} ${left}`); bag();
    const gone = () => r.dist(P) > 5;
    while (left > 0) {
      word = CAST; show(''); await r.wait(0.3); btn.hit(); if ((await r.until(() => (btn.hit() ? 1 : gone() ? 2 : 0))) === 2) break;
      rig.cast(8 + R() * 4); word = PULL; g.sound('splash', rig.at.clone(), 0.35); show(L(tx('Watch the float…', 'Дивіться на поплавець…', 'Смотрите на поплавок…'))); if (R() < 0.45) g.say(NEIGH, pick(CHAT));
      const good = (time.hours > 18 && time.hours < 21) || (time.hours > 4.5 && time.hours < 8), wait = (good ? 2.5 : 5) + R() * (good ? 5 : 8), fakes = Math.floor(R() * 3); let tt = 0, res = '';
      const ft = Array.from({ length: fakes }, () => 1 + R() * (wait - 1.4)); const win = 0.75 + R() * 0.35;
      res = await r.until((dt) => {
        tt += dt; let d = 0; for (const f of ft) if (tt > f && tt < f + 0.35) d = 0.05 * Math.sin(((tt - f) / 0.35) * Math.PI); const bite = tt > wait && tt < wait + win; if (bite) d = 0.26; rig.dip += (d - rig.dip) * Math.min(1, dt * 14);
        if (bite) show(`${E}!`), box.classList.add("bite"); else box.classList.remove("bite"); if (btn.hit() && tt > 0.4) return bite ? 'hit' : 'early'; if (tt > wait + win) return 'late'; return gone() ? 'gone' : '';
      });
      if (res === 'gone') break; left--;
      if (res === 'hit') { rig.bend = 1; show(L(tx('Got it!', 'Є!', 'Есть!'))); await r.wait(0.9); rig.bend = 0; const f = fish(time.hours, R()); got++; g.give(f); rig.reel(); g.sound('splash', rig.at.clone(), 0.5); n.gesture('clap'); g.toast(g.def(f).name, 'beach'); show(''); await r.say(NEIGH, HIT[f]); } else { rig.reel(); show(''); await r.say(NEIGH, pick(res === 'early' ? EARLY : LATE)); }
      bag(); if (gone()) break;
    }
    rig.reel(); show(''); if (got) { g.respect('sea', got >= 4 ? 2 : 1); r.score = got; r.done = true; }
    if (!gone()) await r.say(NEIGH, got >= 4 ? ['Слушайте, вы опасный человек. Завтра в шесть, я займу вам место.', 'Listen, you’re a dangerous person. Tomorrow at six, I’ll keep you a place.'] : got ? ['На уху не хватит, а на уважение — хватит.', 'Not enough for soup, but enough for respect.'] : ['Зато воздух. За воздухом люди из Киева едут.', 'But the air! People come from Kyiv for this air.']);
  },
};
