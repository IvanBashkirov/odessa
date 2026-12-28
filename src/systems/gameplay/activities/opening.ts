// The first five minutes: a train, a suitcase, late August, and Grandma on the phone.
import * as THREE from 'three';
import { headingTo, type Activity, type Game } from '../core/game';
import { Stopped, type Run } from '../core/run';
import { clearLine } from '../core/path';
import { registerWho } from '../core/me';
import type { Line } from '../api';
import { h } from '@/systems/ui/dom';
import { flush, save, touch } from '../core/save';
import { L, tx } from '../core/text';
import { callGrandma, GRANDMA, grandmaAt, homeYard, streetOf, world } from '../core/world';
import { WANT } from './market';

export function suitcase(g: Game): THREE.Group {
  const o = new THREE.Group(), m = (c: number, r = 0.75) => { const q = new THREE.MeshStandardMaterial({ color: c, roughness: r }); g.ctx.gfx.prepMaterial(q); return q; }, A = m(0x7a4a2a), B = m(0x4a2a18), C = m(0xb79a5a, 0.35);
  const b = (w: number, hh: number, d: number, x: number, y: number, z: number, k: THREE.Material) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), k); q.position.set(x, y, z); q.castShadow = true; o.add(q); };
  b(0.62, 0.42, 0.17, 0, 0, 0, A); for (const x of [-0.18, 0.18]) { b(0.045, 0.43, 0.18, x, 0, 0, B); b(0.05, 0.03, 0.19, x, 0.1, 0, C); } for (const x of [-0.29, 0.29]) for (const y of [-0.19, 0.19]) b(0.06, 0.06, 0.18, x, y, 0, B); b(0.16, 0.025, 0.03, 0, 0.255, 0, B); for (const x of [-0.07, 0.07]) b(0.02, 0.05, 0.025, x, 0.23, 0, C); o.scale.setScalar(0.82); return o;
}
/** hold something in the player's right hand, whatever body the player has */
export function inHand(g: Game, o: THREE.Object3D, drop = 0.27) {
  g.ctx.scene.add(o); const v = new THREE.Vector3(); let bone: THREE.Object3D | null = null, look = 0;
  const f = () => {
    const p = g.player; if (!bone && look-- <= 0) { look = 30; p.object?.traverse((q) => { if (!bone && /hand.?_?r$|r_?hand|handr/i.test(q.name)) bone = q; }); }
    const a = (p.heading * Math.PI) / 180; if (bone) bone.getWorldPosition(v); else v.set(p.position.x + Math.cos(a) * 0.32, p.position.y + 0.72, p.position.z + Math.sin(a) * 0.32);
    o.visible = p.mode === 'foot' && !!p.object?.visible && p.cameraMode !== 'first'; o.position.set(v.x + Math.cos(a) * 0.05, v.y - drop, v.z + Math.sin(a) * 0.05); o.rotation.y = Math.PI / 2 - a;
  };
  g.ticks.push(f); f(); return () => { const i = g.ticks.indexOf(f); if (i >= 0) g.ticks.splice(i, 1); o.removeFromParent(); o.traverse((q) => (q as THREE.Mesh).geometry?.dispose()); };
}
/** the top of the three granite steps, outside the main portal */
const DOOR = { x: -28.4, z: 2235.4 }, SQUARE = { x: -26, z: 2214 }, LADY = { x: -38, z: 2214.5 }, CAB = { x: -36.4, z: 2207.8 };
const wrap = (a: number) => ((a % 360) + 540) % 360 - 180;
const d2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** «Дядя Фима»: a taxi that Grandma has arranged. Stands by the kerb nearest to where the tomatoes were bought. */
function lyova(g: Game, from: { x: number; z: number }) {
  const R = g.ctx.use<any>('roads'), way = R?.route?.({ x: from.x, z: from.z }, streetOf(), 'foot')?.pts as ArrayLike<number> | undefined; let at: { x: number; z: number } | null = null, run = 0;
  // along the way home on foot, the first place where a car can stop: whoever goes home walks straight into him
  if (way) for (let i = 2; i < way.length && !at && run < 260; i += 2) { const ax = way[i - 2], az = way[i - 1], l = Math.hypot(way[i] - ax, way[i + 1] - az); for (let s = 0; s < l; s += 4) { const x = ax + (way[i] - ax) * s / l, z = az + (way[i + 1] - az) * s / l; if (run + s < 14) continue; const e = R.nearest(x, z, 14, { drivable: true, noService: true }); if (e && Math.abs(e.dist) < (e.edge?.width ?? 7) / 2 + 5) { const dx = x - e.x, dz = z - e.z, k = Math.hypot(dx, dz), o = (e.edge?.width ?? 7) / 2 + 1.2; at = k > 0.6 ? { x: e.x + dx / k * Math.max(o, k), z: e.z + dz / k * Math.max(o, k) } : { x, z }; break; } } run += l; }
  if (!at) return null; const p = g.stand(at.x, at.z);
  return g.cast.add({ id: 'lyova', who: 'taxi_driver', name: 'Дядя Фима', x: p.x, z: p.z, heading: headingTo(p, from), clips: ['beckon', 'idle', 'idleLook'], range: 160 });
}
/** two people talking: the other one's face, over the player's shoulder and to the side, clear of the dialogue sheet */
export function faces(g: Game, who: { x: number; y: number; z: number }) {
  const q = g.pos, dx = q.x - who.x, dz = q.z - who.z, l = Math.hypot(dx, dz) || 1; for (const a of [0.75, -0.75, 0.45, -0.45, 1.2, -1.2]) {
    const c = Math.cos(a), n = Math.sin(a), ex = (dx * c - dz * n) / l, ez = (dx * n + dz * c) / l, R = Math.min(3.1, l + 0.6), p = { x: who.x + ex * R, z: who.z + ez * R }; if (!clearLine(g, { x: who.x + ex * 0.6, z: who.z + ez * 0.6 }, p, who.y)) continue;
    if (!g.cine.hold(false)) return; const L = g.cine.live; L.pos.set(p.x, who.y + 1.75, p.z); L.look.set(who.x, who.y + 1.0, who.z); L.fov = 46; return;
  }
}
/** keeps a wanderer in touch with the story: the line comes back, and once in a long while so does the phone */
function guide(r: Run, to: () => { x: number; z: number; name: any } | null, lines: Line[], line = true) {
  const show = (p: { x: number; z: number; name: any }) => { if (line) r.lead(p); else r.mark('way', p, p.name); };
  let best = 1e9, off = 0, t = 0, n = 0, cool = 0, cur: any = null;
  return r.tick((dt) => {
    if ((t += dt) < 1) return; const s = t; t = 0; cool -= s; const p = to(), g = r.g; if (!p) return; const d = r.dist(p);
    if (!cur || d2(cur, p) > 3) { cur = p; best = d; off = 0; show(p); return; }
    if (line && !g.map?.waypoint && d > 30) r.lead(p); // they cleared it, or reached somewhere else first
    best = Math.min(best, d); off = d > best + 110 ? off + s : 0;
    if (off > 14 && cool <= 0 && n < lines.length && g.free) { cool = 150; best = d; off = 0; g.sound('dial', null, 0.5); g.say(GRANDMA, lines[n++]); show(p); }
  });
}

export const opening: Activity = {
  id: 'opening', name: tx('Arrival', 'Приїзд', 'Приезд'),
  blurb: tx('Walk out of Odesa-Holovna with a suitcase, late in August. Again.', 'Вийти з Одеси-Головної з валізою, наприкінці серпня. Знову.', 'Выйти из Одессы-Главной с чемоданом, в конце августа. Снова.'),
  at: () => DOOR,
  setup(g) {
    registerWho(g);
    const wanted = () => !(save.acts.opening?.n || save.flags.openOff || g.ctx.debug.shot || g.run);
    // a reload in the same tab goes past the title: pick the story up where it was
    if (sessionStorage.getItem('odessa.started') && !g.ctx.debug.params.has('play') && save.flags.open !== undefined) setTimeout(() => { if (wanted() && g.ui.screen !== 'title') g.start('opening', { stage: save.flags.open }); }, 1200);
    g.ctx.bus.on('ui:start', () => {
      if (!wanted()) return; let tele = false; const off = g.ctx.bus.on('player:teleport', () => { tele = true; });
      // somebody who typed an address on the title goes there first; the train waits in the notebook
      setTimeout(() => { off(); if (tele) { save.flags.openOff = 1; touch(); } else if (!g.run) g.start('opening', { stage: save.flags.open }); }, 500);
    });
  },
  async run(r, args) {
    const { g } = r, { ctx } = g; let stage: number = args.stage ?? 0; const step = (n: number) => { stage = save.flags.open = n; touch(); flush(); }; const resumed = stage > 0;
    delete save.flags.openOff; const pace = ctx.time.speed; ctx.time.speed = pace * 0.7; r.onEnd(() => { ctx.time.speed = pace; }); /* Grandma's table in the evening sun, not after it */ g.quiet++; r.onEnd(() => { g.quiet--; }); step(stage);
    const drop = inHand(g, suitcase(g)); r.onEnd(drop); const people = () => ctx.use<any>('people');
    const skip = h('p.gp-skip', null, L(tx('Enter: next line. Hold it: skip the arrival', 'Enter — далі. Тримати — пропустити приїзд', 'Enter — дальше. Держать — пропустить приезд'))); r.onEnd(() => skip.remove());
    let cast: { lady: any; cab: any } | null = null;
    class Skip extends Error {} const whole = new Promise<never>((_, no) => { r.tick(() => { if (g.held) { g.held = false; no(new Skip()); } }); r.onEnd(() => no(new Stopped())); }); whole.catch(() => {});
    try { await Promise.race([whole, tell()]); r.done = true; delete save.flags.open; touch(); flush(); } catch (e) {
      if (!(e instanceof Skip)) throw e;
      g.hush(); r.done = true; delete save.flags.open; touch(); g.player.freeze('gp-open', false); g.toast(tx('The city is yours. The notebook is on T.', 'Місто ваше. Записник — клавіша T.', 'Город ваш. Записная книжка — клавиша T.'), 'pin', 6000);
    }

    async function tell() {
      if (stage === 0) { await arrive(); step(1); }
      if (stage === 1) { await square(); step(2); }
      if (resumed) { g.sound('dial', null, 0.5); await r.say(GRANDMA, ['Ну? Где ты застрял{|а}? У меня вода кипит.', 'Well? Where did you get stuck? My water’s boiling.']); }
      if (stage === 2) { await tomatoes(); step(3); }
      await homeward();
    }

    function folk() {
      if (cast) return cast; const lady = g.cast.add({ id: 'roomlady', who: 'babushka', name: 'Женщина с табличкой', x: LADY.x, z: LADY.z, heading: headingTo(LADY, { x: -27.6, z: 2219 }) }), cab = g.cast.add({ id: 'cabbie', who: 'taxi_driver', name: 'Таксист', x: CAB.x, z: CAB.z, heading: headingTo(CAB, { x: -27.6, z: 2219 }), clips: ['beckon', 'idle', 'talk'] });
      r.onEnd(() => { lady.remove(); cab.remove(); }); return (cast = { lady, cab });
    }

    /** the first eight seconds: the station behind the one who has arrived, then what he sees himself. Any key gives control at once. */
    async function arrive() {
      const card = () => h('div.gp-credit.end.low', null, h('p', null, 'Одеса. Вокзал. 13:36'), h('small', null, L(tx('Odesa, the station. The end of August.', 'Кінець серпня.', 'Одесса, вокзал. Конец августа.')))), black = h('div.gp-black.on', null, card()); g.layer.append(black);
      const silence = r.tick(() => g.hush()); /* nobody's chatter under the title card */ const input = ctx.input as any; let walking = false, any = false; const stopWalk = () => { if (!walking) return; walking = false; input.script?.(null); };
      const key = () => { any = true; }; addEventListener('keydown', key, true); addEventListener('pointerdown', key, true); const clean = () => { removeEventListener('keydown', key, true); removeEventListener('pointerdown', key, true); silence(); stopWalk(); g.cine.end(); black.remove(); g.layer.querySelectorAll('.gp-credit').forEach((q) => q.remove()); g.player.freeze('gp-open', false); }; r.onEnd(clean);
      g.player.freeze('gp-open', true); ctx.time.set(13.6); g.player.teleport(DOOR.x, DOOR.z, 6); save.flags.met = 1; touch(); const { cab } = folk();
      const rel = [people()?.keepClearLine?.(DOOR, { x: -28.5, z: 2207 }, 2.2, 14000), people()?.keepClear?.(-26, 2219, 3, 14000)];
      let t = 0; await r.wait(0.3);
      // the first picture is the station: wait until it stands there, steps and all, however busy the machine is
      const top = () => g.col.groundAt(DOOR.x, DOOR.z) - ctx.terrain.heightAt(DOOR.x, DOOR.z) > 0.55, built = () => !!ctx.use<any>('vokzal') && top(); await r.until((dt) => (!g.player.teleporting && built() && (ctx.busy.count < 6 || t > 9)) || (t += dt) > 25);
      if (g.pos.y < g.col.groundAt(DOOR.x, DOOR.z) - 0.15) { g.player.teleport(DOOR.x, DOOR.z, 6); await r.wait(0.3); await r.until(() => !g.player.teleporting); } await r.wait(0.5);
      any = false; const y = g.col.groundAt(-29, 2208), L0 = g.cine.live, end = { x: -24.5, z: 2220.9 }, view = 304; const shoot = (x: number, h0: number, z: number, hd: number, pt: number, fov: number) => { L0.pos.set(x, y + h0, z); const a = (hd * Math.PI) / 180, b = (pt * Math.PI) / 180; L0.look.set(x + Math.sin(a) * Math.cos(b) * 20, y + h0 + Math.sin(b) * 20, z - Math.cos(a) * Math.cos(b) * 20); L0.fov = fov; };
      if (g.cine.hold()) {
        shoot(-31, 0.7, 2210.6, 173, 21, 64); await r.wait(0.25); ctx.time.set(13.6); black.classList.remove('on'); g.layer.append(card()); g.sound('station_chime', null, 0.7); g.sound('train_roll', null, 0.4);
        g.player.setLook(6, 0); g.player.freeze('gp-open', false); g.player.freeze('gp-cine', false); walking = true; input.script?.({ moveY: 1 }); // he walks down by himself, with his own legs
        let u = 0; const away = wrap(view - 173); await r.until((dt) => {
          u += dt; if (g.pos.z < 2219.4 || u > 6) stopWalk(); const a = Math.min(1, u / 3.4), k = Math.max(0, Math.min(1, (u - 3.4) / 2.8)), e = k * k * (3 - 2 * k); if (k > 0) g.layer.querySelectorAll('.gp-credit').forEach((q) => q.classList.add('out'));
          const x0 = -31 + a * 0.9, z0 = 2210.6 + a * 0.8; shoot(x0 + (end.x - x0) * e + Math.sin(e * Math.PI) * 1.6, 0.7 + 1.1 * e, z0 + (end.z - z0) * e, 173 + away * e, 21 - 25 * e, 64 - 6 * e); return any || u > 6.3;
        });
      }
      clean(); for (const f of rel) f?.(); g.player.setLook(view, -4); g.layer.append(skip); g.audio?.playMusic?.('theme', { fade: 2, gain: 0.9 });
      r.goal(tx('The station square', 'Привокзальна площа', 'Привокзальная площадь'), tx('Grandma is on the phone. Walk wherever you like.', 'Дзвонить бабуся. Ідіть куди хочете.', 'Звонит бабушка. Идите куда хотите.')); cab.gesture('beckon');
      const keys = [g.ui.hint('sprint', L(tx('hold: run', 'тримати: бігти', 'держать: бежать')))]; const unhint = () => { for (const k of keys.splice(0)) k(); }; r.onEnd(unhint);
      const call = async (w: string, l: Line) => { const s = g.say(w, l) / 1000 + 0.2; let q = 0; g.skipped(); await r.until((dt) => (q += dt) >= s || g.skipped()); };
      await call('Зазывала', ['Садимся, не стесняемся! Ещё два места — и летим!', 'Get in, don’t be shy! Two more seats and we fly!']);
      await call('Таксист', ['Такси! Недорого! Куда едем, золотце?', 'Taxi! Not dear! Where to, treasure?']); g.sound('dial', null, 0.6); await r.wait(0.8);
      await call(GRANDMA, ['Алло! Ты уже тут? Я слышу, шо тут, у тебя голос тёплый.', 'Hello! Are you here already? I can hear you are, your voice is warm.']);
      await call(GRANDMA, ['Голодн{ый|ая}? Не говори мне про вокзал, это не еда.', 'Hungry? Don’t tell me about the station, that’s not food.']); unhint(); keys.push(g.ui.hint('unstuck' as any, L(tx('if you ever get stuck', 'якщо раптом застрягли', 'если вдруг застряли'))));
      await call(GRANDMA, ['Слушай, раз уж ты идёшь: возьми на Привозе помидор. Микадо, кило. Только не у входа!', 'Listen, since you’re walking anyway: get some tomatoes at Pryvoz. Mikado, a kilo. Just not by the entrance!']);
      unhint(); skip.remove();
    }

    async function square() {
      const { lady, cab } = folk();
      if (resumed && d2(g.pos, SQUARE) > 60) return; const rel = people()?.keepClear?.(lady.p.x, lady.p.z, 2.4, 40000);
      await r.until(() => lady.me || d2(g.pos, SQUARE) > 60); lady.gesture('beckon'); await r.say('Женщина с табличкой', ['Комнату у моря! Недорого! Золотце, вам на сколько?', 'A room by the sea! Not dear! Treasure, how long for?']);
      // nobody is dragged into a conversation: she only talks to whoever comes near
      let t = 0; const met = await r.until((dt) => (r.dist(lady) < 12 ? 'yes' : (t += dt) > 10 || r.dist(lady) > 45 ? 'no' : ''));
      if (met === 'yes') {
        const a = await r.ask('Женщина с табличкой', ['Пять минут до пляжа, если бегом и вниз!', 'Five minutes to the beach, if you run and it’s downhill!'], [['Спасибо, я домой.', 'Thank you, I’m going home.'], ['А море из окна видно?', 'And can you see the sea from the window?']]);
        await r.say('Женщина с табличкой', a === 0 ? ['Домой… Ну так шо ж вы стоите? Идите, идите.', 'Home… Then what are you standing here for? Go, go.'] : ['Если высунуться и любить жизнь — видно.', 'If you lean out and love life, you can.']);
      } rel?.(); cab.gesture('beckon'); g.say('Таксист', ['До Привоза? Так вы на нём почти стоите! Туда и пешком не стыдно.', 'To Pryvoz? You’re practically standing on it! No shame in walking there.']);
    }

    async function tomatoes() {
      const P = world.pryvoz!; let got = false; const no = new Set<string>(); const ok = (d: any) => { if (WANT.mikado.match.test(d.good.name) || d.stall.kind === 'tomato') got = true; }; P.onDeal.add(ok); const part = (s: any) => { if (s.kind === 'tomato') { no.add(s.id); miss = true; } }; let miss = false; P.onPart.add(part); r.onEnd(() => { P.onDeal.delete(ok); P.onPart.delete(part); });
      await r.until(() => P.stalls.length); await P.morning();
      const E = { x: -500, z: 2190 }, pick = () => { const near = d2(g.pos, E) < 150; let b: any = null, bd = 1e9; for (const s of P.stalls) if (s.kind === 'tomato' && P.trades(s) && !no.has(s.id) && s.items.some((i) => WANT.mikado.match.test(i.name))) { const d = d2({ x: s.pos[0], z: s.pos[1] }, near && cur ? cur : near ? g.pos : E); if (d < bd) { bd = d; b = s; } } return b; };
      let cur: { x: number; z: number; id: string } | null = null; const aim = () => { const s = pick(); cur = s ? { x: s.pos[0], z: s.pos[1], id: s.id } : cur; if (cur) r.mark('stall', cur, WANT.mikado.text); }; aim();
      r.goal(tx('Tomatoes for Grandma', 'Помідори для бабусі', 'Помидоры для бабушки'), tx('Mikado, one kilo. Pryvoz is around the corner: follow the line.', 'Мікадо, кіло. Привоз за рогом: ідіть за лінією.', 'Микадо, кило. Привоз за углом: идите по линии.'));
      const stop = guide(r, () => (cur ? { ...cur, name: WANT.mikado.text } : null), [['Ты куда? Привоз — это где пахнет укропом. Иди на укроп.', 'Where are you off to? Pryvoz is where it smells of dill. Follow the dill.'], ['Гуляешь? Гуляй, гуляй. Помидоры не волнуются, волнуюсь я.', 'Taking a stroll? Go on. The tomatoes aren’t worried, I am.']]);
      let told = false; r.tick(() => { if (!told && r.dist(E) < 70) { told = true; g.ui.banner('Привоз', L(tx('The market that has everything, including advice', 'Ринок, де є все, навіть поради', 'Рынок, где есть всё, даже советы'))); r.goal(tx('Tomatoes for Grandma', 'Помідори для бабусі', 'Помидоры для бабушки'), tx('Any counter with mikado. Come up, press E and haggle.', 'Будь-який прилавок з мікадо. Підійдіть, натисніть E і торгуйтеся.', 'Любой прилавок с микадо. Подойдите, нажмите E и торгуйтесь.')); } });
      while (!got) { await r.until(() => got || miss); if (got) break; miss = false; aim(); await r.until(() => !P.busy); g.sound('dial', null, 0.5); await r.say(GRANDMA, ['Не сошлись? Ничего. Помидоры те же, характер другой. Иди к следующей.', 'No deal? Never mind. Same tomatoes, different temper. Go to the next one.']); if (no.size > 4) no.clear(); }
      stop(); r.mark('stall', null); await r.until(() => !P.busy); r.lead(null);
    }

    async function homeward() {
      const G = callGrandma(g), y = grandmaAt(), T = ctx.use<any>('transit');
      const goalWalk = tx('Grandma’s yard on Moldavanka, 27 Khmelnytskoho Street. Through the archway.', 'Бабусин двір на Молдаванці, Хмельницького, 27. Через підворіття.', 'Бабушкин двор на Молдаванке, Хмельницкого, 27. Через подворотню.');
      // whatever the pace so far, Grandma's table is reached in the evening sun
      const pace0 = ctx.time.speed; r.tick(() => { const h = ctx.time.hours; if (h < 12) return; ctx.time.speed = h > 18.9 ? 0.12 : g.player.mode === 'vehicle' && h < 18.3 ? Math.max(pace0, Math.min(7, (18.3 - h) * 60 / Math.max(12, r.dist(y) / 14))) : pace0; });
      if (r.dist(y) > 260) {
        const L0 = lyova(g, g.pos); if (L0) r.onEnd(() => L0.remove()); let rode = false; const p0 = { x: g.pos.x, z: g.pos.z };
        await r.say(GRANDMA, ['Взял{|а}? Молодец. Пешком не иди, помидоры укачает. У Привоза стоит Фима, я ему звонила.', 'Got them? Good. Don’t walk, the tomatoes will get seasick. Fima is waiting by Pryvoz, I rang him.']);
        r.goal(tx('Home', 'Додому', 'Домой'), L0 ? tx('Uncle Fima’s taxi, by the road. Or a tram, or your own feet.', 'Таксі дяді Фіми, біля дороги. Або трамвай, або пішки.', 'Такси дяди Фимы, у дороги. Или трамвай, или пешком.') : goalWalk);
        let on = false; const walk = () => !L0 || rode || r.dist(y) < d2(p0, y) - 220; if (L0) r.mark('fima', L0, 'Дядя Фима'); const stop = guide(r, () => (walk() ? { x: y.x, z: y.z, name: GRANDMA } : { x: L0!.x, z: L0!.z, name: 'Дядя Фима' }), [['Фима стоит, счётчик тоже стоит. Где ты?', 'Fima is waiting, so is the meter. Where are you?'], ['Ты идёшь или ты гуляешь? Это разная скорость.', 'Are you coming or are you strolling? Those are different speeds.']]);
        const off = L0 ? g.interact('lyova', () => L0.anchor, 5, () => L(tx('Go home with Uncle Fima', 'Їхати додому з дядею Фімою', 'Ехать домой с дядей Фимой')), () => { if (!on) { on = true; void ride(); } }, { priority: 8, canUse: () => !on && g.player.mode === 'foot' }) : () => {}; r.onEnd(off);
        const ride = async () => {
          try {
            L0!.gesture('greet'); await r.say('Дядя Фима', ['Так это вы с помидорами! Садитесь. Помидоры — вперёд, их я пристегну.', 'So you’re the one with the tomatoes! Get in. The tomatoes go in front, I’ll buckle them up.']);
            const m = homeYard(g)?.mouths[0], a = ((m?.out ?? 0) * Math.PI) / 180, k = (m?.tunnel ?? 0) + 3, to = m ? { x: m.x + Math.sin(a) * k, z: m.z - Math.cos(a) * k } : { ...streetOf() }; const car = T?.taxi?.({ ...to, name: 'Богдана Хмельницького, 27' });
            if (!car) { await g.skipTo(ctx.time.hours + 0.2, tx('Uncle Fima knows a short cut.\nHe has known it for forty years.', 'Дядя Фіма знає коротку дорогу.\nВже сорок років.', 'Дядя Фима знает короткую дорогу.\nУже сорок лет.')); g.player.teleport(to.x, to.z); }
            if (car) { // caught in a jam: the first evening is not for traffic lights
              let t = 0, still = 0, cut = false; const lx = { x: g.pos.x, z: g.pos.z }; const off3 = r.tick((dt) => {
                if (cut || g.player.mode === 'foot') { if (g.player.mode === 'foot' && t > 3) off3(); return; } t += dt; if (d2(g.pos, lx) > 1.2) { lx.x = g.pos.x; lx.z = g.pos.z; still = 0; } else still += dt;
                if (!(t > 170 || still > 65) || d2(g.pos, to) < 180) return; cut = true; off3();
                void (async () => { const go = g.skipTo(Math.max(ctx.time.hours + 0.1, 18.3), tx('“Everything’s standing here. Hold the tomatoes.”\nUncle Fima knows a way through the yards.', '«Тут усе стоїть. Тримайте помідори».\nДядя Фіма знає дорогу дворами.', '«Тут всё стоит. Держите помидоры».\nДядя Фима знает дорогу дворами.')); await r.wait(1); g.player.unmount(); g.player.teleport(to.x, to.z); await go; })().catch((e) => { if (!(e instanceof Stopped)) console.error('[gameplay] short cut', e); });
              });
            }
            rode = true; L0!.remove(); r.mark('fima', null); r.goal(tx('Home', 'Додому', 'Домой'), goalWalk);
          } catch (e) { if (!(e instanceof Stopped)) { on = false; console.error('[gameplay] lyova', e); } }
        };
        await r.near(y, 60); await r.until(() => g.player.mode === 'foot' || r.dist(y) < 24); stop(); off(); L0?.remove(); r.mark('fima', null);
      }
      r.goal(tx('Home', 'Додому', 'Домой'), goalWalk); r.lead({ x: y.x, z: y.z, name: GRANDMA }); const m = homeYard(g)?.mouths[0]; if (m) people()?.keepClearLine?.(m, G, 1, 60000);
      let called = false; r.tick(() => { if (!called && r.dist(G) < 26) { called = true; G.gesture('wave'); g.say(GRANDMA, ['Сюда, сюда! Мимо кота и за угол, как всегда!', 'Over here! Past the cat and round the corner, same as ever!']); } });
      const found = r.corner('grandma', G, GRANDMA); await r.until(() => r.dist(G) < 4.6 && Math.abs(g.pos.y - G.y) < 2.5 && g.player.mode === 'foot'); r.lead(null); found(); r.goal(tx('Home', 'Вдома', 'Дома'), tx('At last', 'Нарешті', 'Наконец-то')); people()?.keepClear?.(G.x, G.z, 3, 40000);
      g.player.setLook(headingTo(g.pos, G), -5); G.gesture('greet'); r.onEnd(() => { g.cine.end(); g.player.freeze('gp-open', false); }); g.player.freeze('gp-open', true); faces(g, G); for (const i in save.items) if (/^f:.*(Мікадо|Помідор|Свої|Сливка)/.test(i)) { g.take(i); break; }
      await r.say(GRANDMA, ['Дитё моё… Дай я на тебя посмотрю. Кожа да кости. Но наши.', 'My child… Let me look at you. Skin and bones. But ours.']);
      const a = await r.ask(GRANDMA, ['Ну? Почём помидоры? Только не ври, я по глазам вижу.', 'Well? How much were the tomatoes? And don’t lie, I can see it in your eyes.'], [['Торговал{ся|ась}, бабушка. Как ты учила.', 'I haggled, Grandma. The way you taught me.'], ['Сколько сказали, столько и дал{|а}…', 'I paid what they asked…'], ['Я соскучил{ся|ась}.', 'I missed you.']], 2);
      await r.say(GRANDMA, a === 0 ? ['Моя кровь! Циля, ты слышала? Моя кровь!', 'My own blood! Tsilya, did you hear? My own blood!'] : a === 1 ? ['Ничего. Кто-то же должен кормить Привоз.', 'Never mind. Somebody has to feed Pryvoz.'] : ['Ой. Всё. Иди сюда. Руки помой, потом плакать будем.', 'Oh. That’s it. Come here. Wash your hands, we’ll cry afterwards.']);
      await r.say(GRANDMA, ['Чемодан поставь и иди гулять. Город стоит, никуда не делся. К ужину — чтоб был{|а}!', 'Put the suitcase down and go for a walk. The city’s still there, it hasn’t gone anywhere. Be back for supper!']); g.respect('grandma', 1); g.cine.end(); g.player.freeze('gp-open', false);
      g.audio?.playMusic?.('theme', { fade: 2, gain: 1 }); g.earn(200, GRANDMA); g.toast(tx('Press T: the first page of your notebook always knows three things nearby', 'Клавіша T: перша сторінка записника завжди знає три справи поруч', 'Клавиша T: первая страница записной книжки всегда знает три дела рядом'), 'pin', 10000);
    }
  },
};
