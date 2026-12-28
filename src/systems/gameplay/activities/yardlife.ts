// Life in and around the yard: dominoes, seeds on the bench, the cats, tram No. 5 to the sea, something cold.
import * as THREE from 'three';
import type { Activity, Game } from '../core/game';
import { dist } from '../core/game';
import type { Line } from '../api';
import type { PropsApi, VendorSpot } from '@/systems/props/api';
import { rngFor } from '@/shared/rng';
import { h } from '@/systems/ui/dom';
import { L, tx, uah } from '../core/text';
import { callGrandma, GRANDMA, grandmaAt, homeYard } from '../core/world';
import type { Run } from '../core/run';

/** go to the yard; resolves when the player stands in it */
async function toYard(r: Run, why: ReturnType<typeof tx>) { const H = grandmaAt(); if (r.dist(H) < 30) return; r.goal(tx('To Grandma’s yard', 'До бабусиного двору', 'К бабушке во двор'), why); r.lead({ x: H.x, z: H.z, name: GRANDMA }); await r.near(H, 30, { onFoot: true }); r.lead(null); }
const seated = (g: Game, ids: { id: string; who: string; name: string; clips: string[] }[], at: { x: number; y: number; z: number; heading: number }[]) => ids.map((p, i) => g.cast.add({ ...p, x: at[i].x, z: at[i].z, y: at[i].y - 0.45, heading: at[i].heading, seat: 0.45, range: 45 }));

// ── домино: «козёл», two against two, one round
type Tile = [number, number]; const pips = (t: Tile) => t[0] + t[1];
const tileEl = (t: Tile) => h('i', null, h('u', null, String(t[0])), h('u', null, String(t[1])));
const RIVALS = [{ id: 'dom1', who: 'uncle', name: 'дядя Сеня', clips: ['sitForward', 'sitTalk'] }, { id: 'dom2', who: 'dedushka', name: 'Боря-электрик', clips: ['sitForward', 'sitElder'] }, { id: 'dom3', who: 'uncle', name: 'Семён Маркович', clips: ['sitTalk', 'sitForward'] }];
const SLAM: Line[] = [['Рыба моя, это не домино, это симфония!', 'My little fish, that’s not dominoes, that’s a symphony!'], ['Опа! А вы думали, я сплю?', 'Oops! And you thought I was asleep?'], ['Боря, не стучи, у Цили давление.', 'Borya, don’t slam it, Tsilya has blood pressure.'], ['Хожу как в семьдесят восьмом. Кто помнит — молчит.', 'I play as I did in ’78. Those who remember keep quiet.'], ['Есть у меня одна мысль… и она с пятёркой.', 'I have one thought… and there’s a five on it.']];
const PASS: Line[] = [['Мимо. Не смотрите на меня.', 'Pass. Don’t look at me.'], ['Еду мимо, как «пятёрка» мимо остановки.', 'Passing, like the number five passes its stop.']];
export const domino: Activity = {
  id: 'domino', name: tx('Dominoes in the yard', 'Доміно у дворі', 'Домино во дворе'), blurb: tx('Three neighbours, a fourth is missing. They have been waiting since 1986.', 'Троє сусідів, бракує четвертого. Чекають із вісімдесят шостого.', 'Трое соседей, не хватает четвёртого. Ждут с восемьдесят шестого.'), at: () => grandmaAt(),
  best: (n) => L(n > 0 ? tx('won', 'виграно', 'выиграно') : tx('played', 'зіграно', 'сыграно')),
  async run(r) {
    const { g } = r; await toYard(r, tx('The table is under the galleries', 'Стіл під галереями', 'Стол под галереями')); await r.until(() => homeYard(g)); const y = homeYard(g)!, t = y.spots('table')[0], seats = y.spots('seat').filter((s) => !t || dist(s, t) < 3);
    const at = t ?? { x: y.center[0], y: y.center[1], z: y.center[2] }; if (seats.length >= 4) { const free = g.ctx.use<any>('people')?.exclude?.(at.x, at.z, 2.2); if (free) r.onEnd(free); const A = seated(g, RIVALS, seats.slice(1, 4)); r.onEnd(() => A.forEach((a) => a.remove())); }
    r.goal(tx('Dominoes', 'Доміно', 'Домино'), tx('Sit down at the table', 'Сідайте до столу', 'Садитесь к столу')); const c = r.corner('table', at, tx('Dominoes', 'Доміно', 'Домино')); await r.near(at, 2.9, { onFoot: true }); c();
    if (seats[0]) g.player.sit(new THREE.Vector3(seats[0].x, seats[0].y, seats[0].z), seats[0].heading); g.player.freeze('gp', true); g.quiet++; r.onEnd(() => { g.quiet--; g.player.freeze('gp', false); });
    await r.say('дядя Сеня', ['Садись, четвёртым будешь. Ты с Борей, я с Маркычем. Проигравший идёт за квасом.', 'Sit down, you’ll be our fourth. You’re with Borya, I’m with Markych. The loser goes for the kvass.']);
    r.goal(tx('Dominoes', 'Доміно', 'Домино'), tx('Empty your hand first. Borya, opposite you, is on your side.', 'Викладіть усе першими. Боря навпроти — за вас.', 'Выложите всё первыми. Боря напротив — за вас.'));
    const rnd = rngFor('domino', Math.floor(g.ctx.elapsed * 10)), all: Tile[] = []; for (let a = 0; a < 7; a++) for (let b = a; b < 7; b++) all.push([a, b]); for (let i = 27; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    // seats round the table: you, дядя Сеня, Боря, Маркович; partners sit opposite
    const hands = [0, 1, 2, 3].map((i) => all.slice(i * 7, i * 7 + 7)), chain: Tile[] = [], WHO = ['', 'дядя Сеня', 'Боря-электрик', 'Семён Маркович'];
    const line = h('div.row'), note = h('div'), box = h('div.gp-dom', null, note, line); g.layer.append(box); r.onEnd(() => box.remove()); const draw = () => { const cut = chain.slice(0, 1).concat(chain.length > 17 ? chain.slice(-16) : chain.slice(1)); line.replaceChildren(...cut.map(tileEl)); note.textContent = [1, 2, 3].map((i) => `${WHO[i]}: ${hands[i].length}`).join('   '); };
    const fits = (q: Tile): ('L' | 'R')[] => { if (!chain.length) return ['R']; const l = chain[0][0], e = chain[chain.length - 1][1], o: ('L' | 'R')[] = []; if (q[0] === e || q[1] === e) o.push('R'); if (l !== e && (q[0] === l || q[1] === l)) o.push('L'); return o; };
    const put = (p: number, q: Tile, s: 'L' | 'R') => { hands[p].splice(hands[p].indexOf(q), 1); if (!chain.length) chain.push(q); else if (s === 'R') chain.push(q[0] === chain[chain.length - 1][1] ? q : [q[1], q[0]]); else chain.unshift(q[1] === chain[0][0] ? q : [q[0] === chain[0][0] ? q[1] : q[0], chain[0][0]]); g.sound('dishes', null, 0.25); draw(); };
    let turn = hands.findIndex((q) => q.some((e) => e[0] === 1 && e[1] === 1)); if (turn < 0) turn = 0; let passes = 0, chat = 0, out = -1; draw();
    while (out < 0 && passes < 4) {
      const can = hands[turn].flatMap((q) => fits(q).map((s) => ({ q, s })));
      if (!can.length) { passes++; if (turn === 0) { g.toast(tx('Nothing fits: you pass', 'Нічого не підходить: пропускаєте', 'Ничего не подходит: пропускаете')); await r.wait(1.1); } else { g.say(WHO[turn], PASS[passes % 2]); await r.wait(1.3); } }
      else {
        passes = 0;
        if (turn === 0) {
          const ends = chain.length ? `${chain[0][0]} … ${chain[chain.length - 1][1]}` : '', i = await r.ask('дядя Сеня', chain.length ? [`На столе ${ends}. Думай, думай, мы никуда.`, `On the table: ${ends}. Think, think, we’re not going anywhere.`] : ['Заходи. С чего хочешь, с того и начни.', 'You start. Begin with whatever you like.'], can.map(({ q, s }) => [`${q[0]} | ${q[1]}${can.filter((c) => c.q === q).length > 1 ? (s === 'L' ? '  ←' : '  →') : ''}`, '']), 0);
          put(0, can[i].q, can[i].s);
        } else { await r.wait(0.75); can.sort((a, b) => pips(b.q) - pips(a.q)); const c = can[rnd() < 0.8 ? 0 : can.length - 1]; put(turn, c.q, c.s); if (++chat % 4 === 1) g.say(WHO[turn], SLAM[Math.floor(chat / 4) % SLAM.length]); }
        if (!hands[turn].length) out = turn;
      }
      turn = (turn + 1) % 4;
    }
    const sum = (p: number) => hands[p].reduce((a, q) => a + pips(q), 0), ours = sum(0) + sum(2), theirs = sum(1) + sum(3), won = out >= 0 ? out % 2 === 0 : ours < theirs;
    if (out < 0) await r.say('Семён Маркович', [`Рыба! Считаем кости. У вас ${ours}, у нас ${theirs}.`, `Fish! It’s blocked. Count the pips: you have ${ours}, we have ${theirs}.`]); await r.say(won ? 'Семён Маркович' : 'дядя Сеня', won ? ['Козлы — это мы. Сеня, иди за квасом, и без разговоров.', 'We’re the goats. Senya, go for the kvass, and no talking back.'] : ['Ну шо, козлик. Квас напротив, деньги твои, дружба общая.', 'Well then, little goat. The kvass is over the road, the money’s yours, the friendship is shared.']);
    g.respect('yard', won ? 2 : 1); r.score = won ? 1 : 0; r.done = true;
  },
};

// ── лавочка
const BENCH: { who: number; ask: Line; opts: Line[]; back: Line[] }[] = [
  { who: 0, ask: ['Видишь балкон на втором? Она вчера сняла бельё в девять вечера. В девять! Шо это значит?', 'See the balcony on the second floor? She took her washing in at nine last night. At nine! What does it mean?'], opts: [['Кто-то приехал.', 'Somebody has arrived.'], ['Может, дождь обещали?', 'Maybe rain was forecast?'], ['(Молча щёлкать)', '(Crack seeds in silence)']], back: [['Вот! Циля, слышишь? Дитё пять минут сидит, а уже понимает.', 'There! Tsilya, hear that? Five minutes on the bench and the child understands already.'], ['Дождь. В августе. Золотце, ты давно не был{|а} дома.', 'Rain. In August. Treasure, you’ve been away from home a long time.'], ['Молчит. Значит, знает.', 'Not a word. That means they know.']] },
  { who: 1, ask: ['А скажи: на Привозе синенькие почём? Только не ту цену, шо тебе сказали, а ту, шо ты дал{|а}.', 'Now tell me: how much are aubergines at Pryvoz? Not the price they told you, the price you gave.'], opts: [['Пополам от первой.', 'Half of the first one.'], ['Сколько сказали, столько и дал{|а}.', 'I gave what they asked.'], ['Я брал{|а} помидоры.', 'I bought tomatoes.']], back: [['Наш человек. Подвинься, Роза, пусть сидит посередине.', 'One of ours. Move over, Roza, let them sit in the middle.'], ['Ой, не при людях! Роза, он{|а} пошутил{|а}.', 'Oh, not in front of people! Roza, that was a joke.'], ['Помидоры — это тоже позиция.', 'Tomatoes are also a position.']] },
  { who: 0, ask: ['И последнее. Когда уже привезёшь кого-нибудь показать двору?', 'And one last thing. When will you finally bring somebody to show the yard?'], opts: [['Двор у нас строгий, я боюсь.', 'Our yard is strict, I’m afraid to.'], ['Уже скоро.', 'Soon now.'], ['Смотрите, кот!', 'Look, a cat!']], back: [['Правильно боишься. Мы и тебя-то приняли не сразу.', 'You’re right to be. We didn’t accept you straight away either.'], ['«Скоро» он{|а} говорит. Циля, запиши число.', '“Soon”, they say. Tsilya, write down the date.'], ['Кот никуда не денется. Вопрос тоже.', 'The cat isn’t going anywhere. Neither is the question.']] },
];
export const bench: Activity = {
  id: 'bench', name: tx('Seeds with the babushkas', 'Насіння з бабусями', 'Семечки с бабушками'), blurb: tx('Sit down between Aunt Roza and Aunt Tsilya. In ten minutes you will know everything, including about yourself.', 'Сядьте між тіткою Розою і тіткою Цилею. За десять хвилин знатимете все, і про себе теж.', 'Сядьте между тётей Розой и тётей Цилей. Через десять минут будете знать всё, и про себя тоже.'), at: () => grandmaAt(),
  async run(r) {
    const { g } = r; await toYard(r, tx('They are sitting at the table, watching the archway', 'Вони сидять біля столу й стежать за підворіттям', 'Они сидят у стола и следят за подворотней')); await r.until(() => homeYard(g)); const y = homeYard(g)!, seats = y.spots('seat'), free = g.ctx.use<any>('people')?.exclude?.(seats[0]?.x ?? y.center[0], seats[0]?.z ?? y.center[2], 2.4); if (free) r.onEnd(free);
    const NM = ['Тётя Роза', 'Тётя Циля'], P = [{ id: 'roza', who: 'babushka', name: NM[0], clips: ['sitSeeds', 'sitTalk'] }, { id: 'tsilya', who: 'babushka', name: NM[1], clips: ['sitElder', 'sitSeeds'] }]; const A = seats.length >= 4 ? seated(g, P, [seats[1], seats[2]]) : P.map((p, i) => g.cast.add({ id: p.id, who: p.who, name: p.name, x: y.center[0] + i * 1.2, z: y.center[2], heading: 180 })); r.onEnd(() => A.forEach((a) => a.remove()));
    r.goal(tx('Aunt Roza and Aunt Tsilya', 'Тітка Роза і тітка Циля', 'Тётя Роза и тётя Циля'), tx('Come closer, they don’t bite', 'Підійдіть ближче, вони не кусаються', 'Подойдите ближе, они не кусаются')); const c = r.corner('bench', A[0], NM[0]); await r.near(A[0], 3, { onFoot: true }); c();
    if (seats[0]) g.player.sit(new THREE.Vector3(seats[0].x, seats[0].y, seats[0].z), seats[0].heading); g.player.freeze('gp', true); g.quiet++; r.onEnd(() => { g.quiet--; g.player.freeze('gp', false); });
    await r.say(NM[0], ['О, чей это? Розин? Не Розин, я Роза. Садись, держи горсть.', 'Oh, whose child is this? Roza’s? Not Roza’s, I’m Roza. Sit down, have a handful.']); let ok = 0;
    for (const q of BENCH) { const a = await r.ask(NM[q.who], q.ask, q.opts); if (a === 0) ok++; g.sound('ui_click', null, 0.6); await r.say(NM[q.who], q.back[a]); }
    await r.say(NM[1], ok > 1 ? ['Хорош{ий|ая}. Худ{ой|ая}, но хорош{ий|ая}. Приходи завтра, будет продолжение.', 'A good one. Skinny, but good. Come tomorrow, there’ll be another episode.'] : ['Ничего. Посидишь с нами до сентября — человеком станешь.', 'Never mind. Sit with us till September and we’ll make a person of you.']); g.give('semki', 2); g.respect('yard', 1); r.score = ok; r.done = true;
  },
};

// ── коты
export const cats: Activity = {
  id: 'cats', name: tx('Feed the yard cats', 'Нагодувати дворових котів', 'Накормить дворовых котов'), blurb: tx('Grandma has three gobies left over. Every cat in the yard already knows.', 'У бабусі лишилося три бички. Усі коти двору вже в курсі.', 'У бабушки осталось три бычка. Все коты двора уже в курсе.'), at: () => grandmaAt(),
  async run(r) {
    const { g } = r; await toYard(r, tx('Grandma has something for the cats', 'Бабуся має дещо для котів', 'У бабушки есть кое-что для котов')); const G = callGrandma(g); r.goal(GRANDMA); const c = r.corner('gran', G, GRANDMA); await r.near(G, 3.6, { onFoot: true }); c();
    await r.say(GRANDMA, ['На, отнеси этим бандитам. Рыжему — первому, он обидчивый.', 'Here, take this to those bandits. The ginger one first, he takes offence.']); const need = Math.max(0, 3 - g.count('bychok')); if (need) g.give('bychok', need); let n = 0; const off = (g.ctx.bus as any).on('animals:fed', (e: any) => { if (e?.by === 'player' && e.species === 'cat') n++; }); r.onEnd(off);
    let t = 0; r.tick((dt) => { if ((t -= dt) > 0) return; t = 1; if (n < 3 && !g.count('bychok') && !g.count('stavrida') && !g.count('glos')) g.give('bychok'); const c = g.ctx.use<any>('animals')?.near?.(g.pos.x, g.pos.z, 45, 'cat')?.find((q: any) => Math.abs(q.y - g.pos.y) < 1.6); r.mark('cat', c ? { x: c.x, z: c.z } : null, tx('Cat', 'Кіт', 'Кот')); });
    for (let k = 0; k < 3; k++) { r.goal(tx('Feed the cats', 'Нагодувати котів', 'Накормить котов'), tx('They come to the smell. Stand by one and press E.', 'Вони йдуть на запах. Станьте поруч і натисніть E.', 'Они идут на запах. Встаньте рядом и нажмите E.'), `${n}/3`); await r.until(() => n > k); }
    await r.say(GRANDMA, ['Всё. Теперь они тебя не забудут. И это не всегда хорошо.', 'That’s it. Now they’ll never forget you. Which isn’t always a good thing.']); g.respect('yard', 1); r.done = true;
  },
};

// ── «пятёрка» на Аркадию
const STOP5 = { x: 56.3, z: 2081.6 };
export const tram5: Activity = {
  id: 'tram5', name: tx('No. 5 to Arcadia', '«П’ятіркою» до Аркадії', '«Пятёркой» до Аркадии'), blurb: tx('From the station to the sea by tram, by the window, with a conductor who has seen everything.', 'Від вокзалу до моря трамваєм, біля вікна, з кондукторкою, яка бачила все.', 'От вокзала до моря трамваем, у окна, с кондукторшей, которая видела всё.'), at: () => STOP5,
  async run(r) {
    const { g } = r, T = () => g.ctx.use<any>('transit'); let ref = '', dest = ''; const offs = [g.ctx.bus.on('transit:board', (e) => { ref = e.ref; dest = e.dest?.uk ?? ''; }), g.ctx.bus.on('transit:alight', () => { ref = ''; })]; r.onEnd(() => offs.forEach((f) => f())); const on = () => ref === '5' && !!T()?.ride;
    if (r.dist(STOP5) > 30) { r.goal(tx('To the tram stop', 'До зупинки', 'На остановку'), tx('Vokzal, tram No. 5', 'Залізничний вокзал, трамвай № 5', 'Железнодорожный вокзал, трамвай № 5')); r.lead({ ...STOP5, name: tx('Tram No. 5', 'Трамвай № 5', 'Трамвай № 5') }); await r.until(() => on() || r.dist(STOP5) < 18); r.lead(null); }
    // nobody waits four minutes for a tram in a story: a far one turns out to be round the corner, one stuck in traffic arrives after a short fade
    let w = 0, near = false, faded = false; const place = (back: number) => { try { const t = T(), u = t.near(STOP5.x, STOP5.z, 30000).find((q: any) => q.ref === '5' && q.line), st = u?.line.stops.find((q: any) => Math.hypot(q.px - STOP5.x, q.pz - STOP5.z) < 8); if (st) t.jump('5', u.line.norm(st.s - back)); } catch { /* then we wait like everybody else */ } };
    const here = () => !!T()?.near(STOP5.x, STOP5.z, 14).some((q: any) => q.ref === '5' && /Аркад/.test(q.dest?.uk ?? ''));
    r.tick((dt) => {
      if (on() || r.dist(STOP5) > 40) return; w += dt;
      if (w > 14 && !near) { near = true; const a = T()?.arrivals(STOP5.x, STOP5.z, 25, 9).find((q: any) => q.ref === '5'); if (!a || a.dist > 330) place(260); }
      if (w > 70 && !here() && !faded) { faded = true; w = 0; void g.skipTo(g.ctx.time.hours + 0.2, tx('A little later. The tram was stuck behind the other trams.\nNobody was surprised.', 'Трохи згодом. Трамвай стояв за іншими трамваями.\nНіхто не здивувався.', 'Чуть позже. Трамвай стоял за другими трамваями.\nНикто не удивился.')); setTimeout(() => place(24), 900); }
    });
    for (;;) {
      let s = 9; const eta = r.tick((dt) => { if (on() || r.dist(STOP5) > 120 || (s += dt) < 5) return; s = 0; const a = T()?.arrivals?.(STOP5.x, STOP5.z, 25, 9)?.find((q: any) => q.ref === '5' && /Аркад/.test(q.dest.uk)); const m = a ? Math.max(1, Math.round(a.eta / 60)) : 0; r.goal(tx('Wait for No. 5', 'Дочекатися «п’ятірки»', 'Дождаться «пятёрки»'), a ? tx(`To Arcadia, in about ${m} min. Press E at the open doors.`, `На Аркадію, хвилин за ${m}. Біля відчинених дверей — E.`, `На Аркадию, минут через ${m}. У открытых дверей — E.`) : tx('To Arcadia. Press E at the open doors.', 'На Аркадію. Біля відчинених дверей — E.', 'На Аркадию. У открытых дверей — E.')); });
      await r.until(on); eta(); if (!/Аркад/.test(dest)) { await r.say('Кондуктор', ['Золотце, мы на Автовокзал. Море — в другую сторону, как и всё хорошее.', 'Treasure, we’re going to the bus station. The sea’s the other way, like everything good.']); r.goal(tx('Wrong direction', 'Не в той бік', 'Не в ту сторону'), tx('Get off at the next stop', 'Вийдіть на наступній', 'Выйдите на следующей')); await r.until(() => !on()); continue; } break;
    }
    // asleep, or stuck in a jam: open your eyes one bend before Arcadia
    let dozed = false; const doze = async (line: ReturnType<typeof tx>) => {
      const u = T()?.ride?.unit; if (dozed || !u?.line) return; const st = u.line.stops.find((q: any) => /Аркад/.test(q.names?.uk ?? '')); if (!st) return; dozed = true;
      setTimeout(() => { try { if (T()?.ride?.unit !== u) return; u.pinned = true; /* or it is put away for being far from the camera */ setTimeout(() => { u.pinned = false; }, 2500); u.s = u.line.norm(st.s - 90); u.at = false; u.atStop = null; u.speed = 5; u.doorsOpen = false; u.dwell = 0; u.still = 0; u.find(); } catch { /* then we ride on */ } }, 1000);
      await g.skipTo(g.ctx.time.hours + 0.4, line);
    };
    r.tick(() => { const u = T()?.ride?.unit; if (u && on() && u.still > 25 && !g.asking) void doze(tx('Stuck again. Everyone got out, had a look,\ngave advice, and got back in.', 'Знову стоїмо. Усі вийшли, подивились,\nдали пораду і зайшли назад.', 'Опять стоим. Все вышли, посмотрели,\nдали совет и зашли обратно.')); });
    r.goal(tx('To the sea', 'До моря', 'К морю'), tx('Look out of the window. Hold Shift to doze off until the next stop.', 'Дивіться у вікно. Тримайте Shift, щоб задрімати до наступної.', 'Смотрите в окно. Держите Shift, чтобы задремать до следующей.')); await r.wait(10); if (on()) { const a = await r.ask('Кондуктор', ['Далеко едем? Только не говорите «до конца», я каждый день до конца.', 'Going far? Just don’t say “to the end”, I go to the end every day.'], [['На Аркадию. К морю.', 'To Arcadia. To the sea.'], ['Куда рельсы.', 'Wherever the rails go.'], ['Просто катаюсь. Давно не был{|а}.', 'Just riding. I haven’t been back for a long time.'], ['Я подремлю. Разбудите в Аркадии?', 'I’ll have a nap. Wake me in Arcadia?']]); await r.say('Кондуктор', a === 0 ? ['Передайте ему привет. Двадцать лет мимо езжу — всё не выйду.', 'Say hello to it. Twenty years I’ve been riding past, and I never get off.'] : a === 1 ? ['Философ. Философам тоже пятнадцать гривен.', 'A philosopher. It’s fifteen hryvnias for philosophers too.'] : a === 3 ? ['Спите, золотце. Аркадию ещё никто не проспал, там все кричат.', 'Sleep, treasure. Nobody has ever slept through Arcadia, everybody shouts there.'] : ['Тогда садитесь слева. Там липы и балконы, шо надо.', 'Then sit on the left. That’s where the lindens and the good balconies are.']); if (a === 3) await doze(tx('Lindens, balconies, sanatoriums.\nYou slept through all of it, and well.', 'Липи, балкони, санаторії.\nВи все це проспали, і добре.', 'Липы, балконы, санатории.\nВы всё это проспали, и хорошо.')); }
    const end = await r.until(() => { const R = T()?.ride; if (R && /Аркад/.test(R.unit?.atStop?.uk ?? '')) return 'there'; return !on() ? 'off' : ''; });
    if (end === 'there') { await r.say('Кондуктор', ['Аркадия! Выходим, не толкаемся, море на всех одно!', 'Arcadia! Off we get, no pushing, there’s one sea for everybody!']); r.goal(tx('Arcadia', 'Аркадія', 'Аркадия'), tx('Get off: the sea is downhill', 'Виходьте: море внизу', 'Выходите: море внизу')); await r.until(() => !T()?.ride); r.score = 1; }
    else { const p = g.gaz?.place('arcadia_beach'); if (!p || r.dist(p) > 1600) { g.toast(tx('You got off early. No. 5 will come again, it always does.', 'Ви вийшли раніше. «П’ятірка» ще прийде, вона завжди приходить.', 'Вы вышли раньше. «Пятёрка» ещё придёт, она всегда приходит.')); return; } } r.done = true;
  },
};

// ── что-нибудь холодное: any kvass barrel or ice-cream cart of the city sells
const PRICE: Partial<Record<VendorSpot['kind'], [string, number, ReturnType<typeof tx>, Line]>> = {
  kvass: ['kvass', 15, tx('Cold kvass', 'Холодний квас', 'Холодный квас'), ['Пейте здесь, стакан верните. Полегчало? Ну вот, а вы говорите — доктор.', 'Drink it here and give me the glass back. Feeling better? There you are, and you say “doctor”.']],
  icecream: ['icecream', 35, tx('Ice cream in a wafer cup', 'Пломбір у стаканчику', 'Пломбир в стаканчике'), ['Пломбир. Настоящий. Ешьте быстро, он нервный.', 'Plombir. The real one. Eat quickly, it’s nervous.']],
  corn: ['corn', 35, tx('Hot corn', 'Гаряча пшонка', 'Горячая пшёнка'), ['Соль вон там, салфеток нет, жизнь прекрасна.', 'The salt’s over there, there are no napkins, life is beautiful.']],
};
export function vendors(g: Game) {
  let t = 0, cur: { x: number; z: number; kind: string } | null = null; const at = new THREE.Vector3(), barrel = { x: -536.2, z: 2192.8, kind: 'kvass' };
  g.ticks.push((dt) => { if ((t -= dt) > 0) return; t = 0.4; cur = null; const q = g.pos, hr = g.ctx.time.hours; if (hr < 8 || hr > 22) return; let b = 2.6; const see = (x: number, z: number, kind: string) => { const d = Math.hypot(x - q.x, z - q.z); if (d < b) { b = d; cur = { x, z, kind }; } }; for (const v of g.ctx.use<PropsApi>('props')?.vendorsNear(q.x, q.z, 6) ?? []) if (PRICE[v.kind]) see(v.customer.x, v.customer.z, v.kind); if (hr < 18) see(barrel.x, barrel.z, barrel.kind); if (cur) at.set(q.x, q.y, q.z); });
  g.interact('vendor', () => at, 2.8, () => { const p = PRICE[(cur?.kind ?? 'kvass') as 'kvass']!; return `${L(p[2])} — ${uah(p[1])}`; }, () => { const c = cur; if (!c) return; const p = PRICE[c.kind as 'kvass']!; if (!g.pay(p[1], L(p[2]))) return; g.sound(c.kind === 'kvass' ? 'water_pour' : 'ui_click', null, 0.6); if (c.kind !== 'kvass') g.give(p[0]); g.say('Продавщица', p[3]); g.player.emote('wave'); g.respect('sweet', 1); }, { priority: 2, canUse: () => !!cur && !g.asking && g.player.mode === 'foot' });
}
