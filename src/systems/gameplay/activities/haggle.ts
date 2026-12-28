// Торг. Pryvoz is not a price list, it is a conversation: you win by tone, not by arithmetic.
import * as THREE from 'three';
import { rngFor } from '@/shared/rng';
import { h } from '@/systems/ui/dom';
import type { Line } from '../api';
import type { Game } from '../core/game';
import { ITEMS } from '../core/items';
import { L, tx, uah } from '../core/text';
import { zz } from '../core/window';

export interface Good { name: string; price: number; min: number; unit: string }
export interface Stall { id: string; area: string; kind: string; uk: string; ru: string; goods: string; items: Good[]; pos: [number, number]; heading: number; cover?: string; seller: [number, number]; customers: [number, number][]; helper?: [number, number] | null; /** packs up at this hour */ until?: number }
type Mood = 'proud' | 'sweet' | 'wise' | 'tired';
interface Seller { male: boolean; name: string; mood: Mood; pride: number; patience: number }
export interface Deal { stall: Stall; good: Good; paid: number }

const NAMES = ['тётя Циля', 'мадам Стороженко', 'тётя Роза', 'Валентина Петровна', 'тётя Галя', 'баба Маня', 'тётя Сима', 'Зинаида Львовна', 'тётя Люда', 'пані Оксана', 'тётя Белла', 'Раиса Семёновна'];
const FISH = ['тётя Рая с рыбного', 'мадам Рубинчик', 'тётя Соня', 'Клавдия Ивановна'], MEN = ['дядя Сеня', 'Костик', 'дядя Жора', 'Рафик', 'Борис Наумович', 'дядя Коля', 'Гурген', 'Аркадий'];
/** the same words from a man */
const HE: [RegExp, string][] = [[/придумала/g, 'придумал'], [/выстрадала/g, 'выстрадал'], [/передумала/g, 'передумал'], [/говорила/g, 'говорил'], [/устала/g, 'устал'], [/поняла/g, 'понял'], [/запомнила/g, 'запомнил'], [/заработала/g, 'заработал'], [/добрая/g, 'добрый'], [/Я женщина, но не глухая/g, 'Я уже немолодой, но не глухой'], [/I’m a woman, not deaf/g, 'I may be old, but I’m not deaf'], [/Муж за/g, 'Жена за'], [/My husband/g, 'My wife'], [/Мадам, они/g, 'Командир, они'], [/Madam, this/g, 'Chief, this']];
const voiceOf = (w: Seller, l: Line): Line => (w.male ? (l.map((q) => HE.reduce((a, [f, t]) => a.replace(f, t), q)) as unknown as Line) : l);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// ── what is said. {n} = price, {g} = goods
const OPEN: Record<Mood, Line[]> = {
  proud: [['{g} — {n}. И не смотрите на меня так, я эту цену не придумала, я её выстрадала.', '{g}: {n}. Don’t look at me like that. I didn’t make this price up, I suffered for it.'], ['Золотце, это не товар, это биография. {n}.', 'Treasure, this isn’t goods, this is a biography. {n}.']],
  sweet: [['Солнце моё, для вас {n}. Кушайте глазами, глазами бесплатно.', 'Sunshine, for you, {n}. Eat with your eyes, eyes are free.'], ['Рыбонька, подходите ближе, оно не кусается. {n} — и мы родственники.', 'Come closer, my little fish, it won’t bite. {n} and we’re family.']],
  wise: [['Я вам скажу {n}, вы мне скажете «дорого», и мы оба проведём хороший день.', 'I’ll say {n}, you’ll say “too much”, and we’ll both have had a lovely day.'], ['{n}. Дешевле только в воспоминаниях.', '{n}. It’s only cheaper in memories.']],
  tired: [['С пяти утра на ногах. {n}, и давайте без театра.', 'On my feet since five. {n}, and let’s skip the theatre.'], ['{n}. Жарко, так что торгуйтесь коротко.', '{n}. It’s hot, so haggle briefly.']],
};
type Move = 'flatter' | 'cheaper' | 'taste' | 'grandma' | 'sigh' | 'offer' | 'demand' | 'joke' | 'walk' | 'take';
const SAY: Record<Exclude<Move, 'offer' | 'take' | 'walk'>, Line[]> = {
  flatter: [['С такими глазами — и за прилавком? Вам в Оперу, в первый ряд.', 'With eyes like that, behind a counter? You belong in the front row of the Opera.'], ['Я ко всему Привозу {шёл|шла}, а остановил{ся|ась} у вас. Это судьба или витрина?', 'I came for all of Pryvoz and stopped at you. Is it fate or the display?'], ['Вы сегодня моложе, чем в прошлый раз.', 'You look younger than last time.']],
  cheaper: [['На том конце такое же, но дешевле.', 'At the other end it’s the same, only cheaper.'], ['А вон та женщина в синем отдаёт за полцены.', 'And that lady in blue over there lets it go for half.']],
  taste: [['А попробовать?', 'And may I taste?'], ['Дайте понюхать. Я по запаху понимаю.', 'Let me smell it. I can tell by the smell.']],
  grandma: [['Меня бабушка послала. Она сказала: только к вам.', 'My grandma sent me. She said: only to you.'], ['Бабушка узнает цену — меня домой не пустят.', 'If Grandma hears the price they won’t let me back in the house.']],
  sigh: [['(Вздохнуть и посмотреть в кошелёк)', '(Sigh and look into the wallet)'], ['(Помолчать со значением)', '(Fall meaningfully silent)']],
  demand: [['Так, ближе к делу: сколько без цирка?', 'Right, to business: how much without the circus?'], ['Шо так дорого, оно что, золотое?', 'Why so dear, is it made of gold?']],
  joke: [['А если я возьму два, вы доплатите?', 'And if I take two, will you pay me the difference?'], ['За такие деньги оно должно ещё и петь.', 'For this money it ought to sing as well.']],
};
const RE = {
  flatterYes: [['Ой, бросьте… {n}. Ещё скажите что-нибудь.', 'Oh, stop it… {n}. Say something else.'], ['Вот! Вот что значит воспитание. {n}, и я ничего не говорила.', 'There! That’s what upbringing means. {n}, and I said nothing.'], ['Муж за тридцать лет столько не наговорил. {n}.', 'My husband hasn’t said that much in thirty years. {n}.']] as Line[],
  flatterNo: [['Комплименты я кладу отдельно, деньги отдельно.', 'Compliments go in one drawer, money in the other.'], ['Это вы уже говорили. Я женщина, но не глухая.', 'You’ve said that already. I’m a woman, not deaf.']] as Line[],
  cheaperYes: [['На том конце — так идите на тот конец. Стойте. {n}.', 'At the other end? Then go to the other end. Wait. {n}.'], ['Дешевле! Там и рыба вчерашняя, и совесть. Ладно, {n}.', 'Cheaper! Over there both the fish and the conscience are yesterday’s. Fine, {n}.']] as Line[],
  cheaperNo: [['И шо вы тогда у меня забыли? Там дешевле, тут лучше.', 'Then what did you leave here with me? There it’s cheaper, here it’s better.'], ['Идите, идите. Потом вернётесь, а я сделаю вид, шо вас не знаю.', 'Go on, go. You’ll be back, and I’ll pretend I’ve never met you.']] as Line[],
  tasteYes: [['Пробуйте. Только с чувством, это вам не столовая. {n}.', 'Taste. But with feeling, this isn’t a canteen. {n}.'], ['Ну? Ну?! Видели бы вы сейчас своё лицо. {n}, за лицо.', 'Well? Well?! You should see your face now. {n}, for the face.']] as Line[],
  tasteNo: [['Вы уже напробовались на полкило.', 'You’ve tasted half a kilo already.']] as Line[],
  tasteRaw: [['Сырое пробовать? Рыба моя, вы кот? Нюхайте. {n}.', 'Taste it raw? My little fish, are you a cat? Smell it. {n}.']] as Line[],
  grandmaYes: [['Бабушка? Из какого двора? Так шо ж вы молчали! {n}, и привет передайте.', 'Grandma? From which yard? Why didn’t you say so! {n}, and give her my regards.'], ['Бабушку обижать нельзя. {n}. Скажете ей, шо я вас поняла.', 'One mustn’t hurt a grandma. {n}. Tell her I understood you.']] as Line[],
  grandmaNo: [['Бабушка у вас была пять минут назад. Дедушку давайте.', 'You had a grandma five minutes ago. Bring on the grandpa.']] as Line[],
  sighYes: [['Не надо мне тут вздыхать, у меня сердце. {n}.', 'Don’t sigh at me, I have a heart condition. {n}.'], ['Ой, какие глаза… как у нашей собаки. {n}.', 'Oh, those eyes… just like our dog’s. {n}.']] as Line[],
  sighNo: [['Молчите? Молчите. За это скидки нет.', 'Silent? Be silent. There’s no discount for it.']] as Line[],
  demandNo: [['Так со мной даже налоговая не разговаривает.', 'Even the tax office doesn’t talk to me like that.'], ['Дорого — это когда не берёшь, а потом всю ночь думаешь.', 'Dear is when you didn’t buy it and then lay awake thinking.']] as Line[],
  demandYes: [['Люблю прямых людей. {n}.', 'I like direct people. {n}.']] as Line[],
  jokeYes: [['Ха! Сёма, ты слышал? {n}, только за настроение.', 'Ha! Syoma, did you hear? {n}, purely for the mood.'], ['Доплачу. Добрым словом. {n}.', 'I will. With a kind word. {n}.']] as Line[],
  jokeNo: [['Жванецкий уже был. Дальше?', 'We’ve already had Zhvanetsky. Next?']] as Line[],
  offerYes: [['По рукам! Чтоб вы так жили, как я на вас заработала.', 'Done! May you live as well as I’ve earned on you.'], ['Берите, берите, пока я добрая. Это быстро проходит.', 'Take it, take it while I’m kind. It passes quickly.']] as Line[],
  offerMid: [['{n} — и мы оба делаем вид, шо проиграли.', '{n}, and we both pretend we’ve lost.'], ['Ни вам, ни мне: {n}.', 'Neither your way nor mine: {n}.']] as Line[],
  offerNo: [['За столько я вам могу показать, где оно растёт.', 'For that I can show you where it grows.'], ['Вы сейчас меня обидели или пошутили? Я подожду ответа.', 'Did you just insult me or was that a joke? I’ll wait.']] as Line[],
  back: [['Золотце! Куда вы пошли?! Идите сюда! {n}!', 'Treasure! Where are you going?! Come back here! {n}!'], ['Стойте! Шо за характер! {n}, и заберите это от меня!', 'Stop! What a temper! {n}, and take it away from me!']] as Line[],
  gone: [['Иди-иди. Через час вернёшься — будет дороже.', 'Go on, go. Come back in an hour and it’ll cost more.'], ['Не последний покупатель, не последний день.', 'Not the last customer, not the last day.']] as Line[],
  end: [['Всё. Я устала. Или берёте за {n}, или освобождаем прилавок.', 'That’s it, I’m tired. Either you take it for {n}, or let’s free up the counter.']] as Line[],
  last: [['Всё, дно. Ниже только вода. {n}.', 'That’s the bottom. Below this there’s only water. {n}.']] as Line[],
  bye: [['Приходите ещё. Я вас запомнила — это и хорошо, и плохо.', 'Come again. I’ve remembered you, which is both good and bad.'], ['Ешьте на здоровье и вспоминайте, с кем торговались.', 'Eat in good health and remember who you haggled with.']] as Line[],
  dear: [['Берите. Приятно видеть человека, которому некогда.', 'Take it. It’s nice to see a person who’s in a hurry.']] as Line[],
};
const FACE: [number, string, string, string][] = [[0.7, 'She is enjoying herself.', 'Їй подобається.', 'Ей нравится.'], [0.4, 'One eyebrow is up.', 'Одна брова піднята.', 'Одна бровь поднята.'], [0.15, 'She is looking past you.', 'Дивиться повз вас.', 'Смотрит мимо вас.'], [-9, 'Better not.', 'Краще не треба.', 'Лучше не надо.']];

export class Pryvoz {
  stalls: Stall[] = []; busy = false; near: Stall | null = null; private t = 0; private spot = new THREE.Vector3(1e6, 0, 1e6);
  /** somebody (grandma's list) wants to know what was bought */
  readonly onDeal = new Set<(d: Deal) => void>();
  /** and whether they parted without a deal */
  readonly onPart = new Set<(s: Stall) => void>();
  /** extra lines on the price card */
  list: (() => { text: string; ok: boolean }[]) | null = null;
  /** the sellers go home at six */
  get open() { const t = this.g.ctx.time.hours; return t >= 5 && t < 17.9; }
  /** a story that needs the market waits for the morning */
  async morning() { if (!this.open || this.g.ctx.time.hours > 17.2) await this.g.skipTo(8.5, tx('Pryvoz is closed.\nIt opens before you do.', 'Привоз зачинено.\nВін прокидається раніше за вас.', 'Привоз закрыт.\nОн просыпается раньше вас.')); }
  /** still behind the counter; a third of them pack up after four */
  trades(s: Stall) { return this.g.ctx.time.hours < (s.until ?? 18.5) - 0.03; }
  /** whoever stands at the seller's place (never the helper) */
  private person(s: Stall): { x: number; y: number; z: number; spec: { sex: string } } | null { const l = this.g.ctx.use<any>('people')?.near?.(s.seller[0], s.seller[1], 1.1) as any[] | undefined; let b: any = null, bd = 1.1; for (const p of l ?? []) { const d = Math.hypot(p.x - s.seller[0], p.z - s.seller[1]); if (s.helper && Math.hypot(p.x - s.helper[0], p.z - s.helper[1]) < d) continue; if (d < bd) { bd = d; b = p; } } return b; }
  /** nobody came to this counter: bring its owner */
  private own: { s: Stall; a: import('../core/cast').Actor } | null = null;
  private man(s: Stall) {
    if (this.own && (this.own.s !== s || this.person(s))) { this.own.a.remove(); this.own = null; } if (this.own || this.person(s)) return;
    this.own = { s, a: this.g.cast.add({ id: `seller:${s.id}`, who: s.area === 'fish' ? 'fishmonger' : 'market_seller', name: '', x: s.seller[0], z: s.seller[1], heading: s.heading, exact: true, clips: ['sell', 'weigh', 'idleAkimbo'], range: 40 }) };
  }
  private male(s: Stall) { const p = this.person(s); return p ? p.spec.sex === 'm' : this.own?.s === s ? this.own.a.me?.spec.sex === 'm' : false; }
  private fresh = new Map<string, number>();
  constructor(private g: Game) {
    void fetch('/data/landmarks/privoz-stalls.json').then((r) => (r.ok ? r.json() : null)).then((j) => { this.stalls = (j?.stalls ?? []).filter((s: Stall) => s.items?.length && s.items.every((i) => i.price > 0)); }).catch(() => { /* no market data, no market */ });
    g.interact('haggle', () => this.spot, 2.4, () => { const s = this.near!; return L(tx(`Haggle: ${s.goods}`, `Торгуватися: ${s.uk}`, `Торговаться: ${s.ru}`)); }, () => { if (this.near) void this.haggle(this.near); }, { priority: 3, canUse: () => !!this.near && !this.busy && this.open });
    g.ticks.push((dt) => {
      if ((this.t += dt) < 0.2) return; this.t = 0; const q = g.pos; this.near = null; if (!this.stalls.length || Math.hypot(q.x + 526, q.z - 2141) > 420) return;
      const f = g.player.lookHeading * Math.PI / 180, fx = Math.sin(f), fz = -Math.cos(f); let b = 3.4;
      for (const s of this.stalls) { const dx = s.pos[0] - q.x, dz = s.pos[1] - q.z, d = Math.hypot(dx, dz); if (d > 3.4 || !this.trades(s)) continue; const sc = d - (dx * fx + dz * fz) * 0.5; if (sc < b) { b = sc; this.near = s; } }
      if (this.near) { this.spot.set(q.x, q.y, q.z); if (!this.busy) this.man(this.near); } else if (this.own && Math.hypot(this.own.a.x - q.x, this.own.a.z - q.z) > 45) { this.own.a.remove(); this.own = null; }
    });
  }
  seller(s: Stall): Seller { const r = rngFor('seller', s.id), male = this.male(s), pool = male ? MEN : s.area === 'fish' ? FISH : NAMES; return { male, name: cap(pool[Math.floor(r() * pool.length)]), mood: (['proud', 'sweet', 'wise', 'tired'] as Mood[])[Math.floor(r() * 4)], pride: 0.3 + r() * 0.6, patience: 4 + Math.floor(r() * 3) }; }

  /** returns the deal, or null when they parted */
  async haggle(s: Stall, want?: string): Promise<Deal | null> {
    if (this.busy) return null; this.busy = true; const { g } = this; g.player.freeze('gp-haggle', true); g.quiet++;
    const card = h('div.gp-stall'); let bought: Deal | null = null; const who = this.seller(s);
    try {
      const rnd = rngFor('haggle', s.id, Math.floor(g.ctx.elapsed)), pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)], say = (l: Line, n?: number, good?: string): Line => [...voiceOf(who, l)].map((q) => q.replaceAll('{n}', n === undefined ? '' : uah(n)).replaceAll('{g}', good ?? '')) as unknown as Line;
      this.frame(s); g.sound('haggle', null, 0.4);
      let good = s.items.find((i) => i.name === want) ?? null;
      if (!good) {
        const catchN = s.area === 'fish' ? ['bychok', 'stavrida', 'glos'].reduce((a, i) => a + g.count(i), 0) : 0;
        const opt = s.items.map((i) => ({ text: `${i.name} — ${uah(this.ask(s, i))} / ${i.unit}` })); if (catchN) opt.push({ text: `Продать свой улов (${catchN})`, gloss: 'Sell your own catch' } as any); opt.push({ text: 'Я только посмотреть.', gloss: 'Just looking.' } as any);
        const hi = pick([['Подходим, выбираем, не стесняемся!', 'Come up, choose, don’t be shy!'], ['Шо вы смотрите? Берите, пока я не передумала.', 'What are you looking at? Take it before I change my mind.'], ['Рыба моя, вам завернуть или вы помечтать?', 'My little fish, shall I wrap it or are you here to dream?']] as Line[]), hv = voiceOf(who, hi);
        const i = await g.ui.choices(who.name, hv[0], hv[1], opt);
        if (catchN && i === s.items.length) { await this.sell(who); return null; }
        if (i < 0 || i >= s.items.length) { await this.tell(who, ['Смотреть бесплатно. Пока.', 'Looking is free. For now.']); return null; }
        good = s.items[i];
      }
      const start = this.ask(s, good), floor = Math.max(1, Math.round(good.min * (1 - Math.min(0.06, g.respect('pryvoz') * 0.006)))); let price = start, mood = 0.45 + (who.mood === 'sweet' ? 0.15 : who.mood === 'proud' ? -0.08 : 0), left = who.patience, cheaperGone = false; const used = new Map<Move, number>();
      g.layer.append(card);
      const face = () => { const f = FACE.find((q) => mood >= q[0])!; return L({ en: who.male ? f[1].replace('She', 'He').replace('herself', 'himself') : f[1], uk: who.male ? f[2].replace('Їй', 'Йому') : f[2], ru: who.male ? f[3].replace('Ей', 'Ему') : f[3] }); };
      const draw = () => { const li = this.list?.(); card.replaceChildren(h('h3', null, who.name), h('p', null, `${good!.name}, ${good!.unit}`), h('p.pr', null, uah(price), price < start ? h('s', null, uah(start)) : null), h('p.gp-face', null, face()), li ? h('ul.gp-list', null, ...li.map((q) => h(`li${q.ok ? '.ok' : ''}`, null, q.text))) : ''); }; draw();
      let line = say(pick(OPEN[who.mood]), price, good.name);
      const drop = (k: number) => { const p = price - (price - floor) * k; price = Math.max(floor, Math.min(price - 1, Math.round(p))); };
      for (;;) {
        if (left <= 0) { line = say(pick(RE.end), price); }
        // four ways to go on, never the same four
        const opts: { m: Move; l: Line; n?: number }[] = [];
        if (left > 0) {
          const pool = (['flatter', 'cheaper', 'taste', 'grandma', 'sigh', 'demand', 'joke'] as const).filter((m) => (used.get(m) ?? 0) < 2 && !(m === 'taste' && /socks|household|brooms|slippers|flowers/.test(s.kind))); const a = [...pool];
          for (let i = 0; i < 3 && a.length; i++) { const m = a.splice(Math.floor(rnd() * a.length), 1)[0]; opts.push({ m, l: SAY[m][(used.get(m) ?? 0) % SAY[m].length] }); }
          if (price > floor + 1) { const n = Math.max(1, Math.round((price * 0.45 + floor * 0.55) * (used.has('offer') ? 1 : 0.94))); opts.push({ m: 'offer', l: [`Даю ${uah(n)}, и расходимся друзьями.`, `I’ll give ${uah(n)}, and we part as friends.`], n }); }
        }
        opts.push({ m: 'take', l: [`Беру за ${uah(price)}.`, `I’ll take it for ${uah(price)}.`] }, { m: 'walk', l: ['Спасибо, я ещё подумаю. (Уйти)', 'Thanks, I’ll think about it. (Walk away)'] });
        const i = await g.ui.choices(who.name, line[0], line[1], opts.map((o) => ({ text: o.l[0], gloss: o.l[1] }))); const o = opts[i < 0 ? opts.length - 1 : i], times = used.get(o.m) ?? 0; used.set(o.m, times + 1);
        g.sound('haggle', null, 0.3);
        if (o.m === 'take') { bought = await this.close(s, good, price, start, floor, who, pick); return bought; }
        if (o.m === 'walk') {
          if (!cheaperGone && left > 0 && mood > 0.2 && price > floor + 1) { cheaperGone = true; await zz(700); drop(0.62); left = Math.min(left, 2); line = say(pick(RE.back), price); draw(); continue; }
          await this.tell(who, say(pick(RE.gone))); return null;
        }
        left--; let ok = false, key: Line[];
        const K = { flatter: { sweet: 0.95, proud: 0.75, wise: 0.6, tired: 0.4 }, cheaper: { sweet: 0.35, proud: 0.15, wise: 0.6, tired: 0.6 }, taste: { sweet: 0.8, proud: 0.7, wise: 0.7, tired: 0.4 }, grandma: { sweet: 0.95, proud: 0.7, wise: 0.75, tired: 0.75 }, sigh: { sweet: 0.8, proud: 0.35, wise: 0.5, tired: 0.6 }, demand: { sweet: 0.15, proud: 0.05, wise: 0.35, tired: 0.8 }, joke: { sweet: 0.65, proud: 0.4, wise: 0.95, tired: 0.3 } } as Record<string, Record<Mood, number>>;
        if (o.m === 'offer') {
          const fair = o.n! >= floor + (start - floor) * 0.12 * (1 - mood);
          if (fair && mood > 0.38) { price = o.n!; draw(); await this.tell(who, say(pick(RE.offerYes))); bought = await this.close(s, good, price, start, floor, who, pick); return bought; }
          if (mood > 0.2) { price = Math.max(floor, Math.round((price + o.n!) / 2)); mood -= 0.04; line = say(pick(RE.offerMid), price); } else { mood -= 0.12; line = say(pick(RE.offerNo)); }
          draw(); continue;
        }
        ok = rnd() < K[o.m][who.mood] + (mood - 0.45) * 0.6 && times === 0;
        const raw = o.m === 'taste' && /fish|crayfish|eggs|aubergine|roots|salo$/.test(s.kind) && s.kind !== 'salo';
        key = o.m === 'taste' && ok && raw ? RE.tasteRaw : (RE as any)[`${o.m}${ok ? 'Yes' : 'No'}`];
        if (ok) { mood = Math.min(1, mood + 0.13); drop(0.22 + mood * 0.22); } else mood -= o.m === 'demand' ? 0.2 * (0.6 + who.pride) : o.m === 'cheaper' ? 0.14 * (0.6 + who.pride) : 0.07;
        line = price <= floor && ok ? say(pick(RE.last), price) : say(pick(key), price);
        if (mood < 0.02) { await this.tell(who, say(pick(RE.gone))); return null; }
        draw();
      }
    } finally { if (!bought) for (const f of this.onPart) f(s); card.remove(); this.aisle?.(); this.aisle = null; g.cine.end(); this.busy = false; g.quiet--; setTimeout(() => g.player.freeze('gp-haggle', false), 120); }
  }
  /** the seller's face above the counter, clear of the dialogue */
  private aisle: (() => void) | null = null;
  /** over the counter from the customers' side, the seller's face above the reply card */
  private frame(s: Stall) {
    const { g } = this, p = this.person(s) ?? { x: s.seller[0], z: s.seller[1] }, y = g.ground(s.seller[0], s.seller[1], g.pos.y + 0.3), face = new THREE.Vector3(p.x, y + 1.55, p.z), a0 = (s.heading * Math.PI) / 180; let best: [number, number] = [p.x + Math.sin(a0) * 2.3, p.z - Math.cos(a0) * 2.3];
    // not through a post, a hanging scale or the next stall's sunshade
    /* the pole of a counter's own umbrella: drawn, but without a collision shape (rule from landmarks/privoz/market.ts) */ const legs = s.cover === 'umbrella' ? [s.pos[0] - Math.sin(a0) * 0.35, s.pos[1] + Math.cos(a0) * 0.35] : []; const clear = (ex: number, ez: number) => { const dx = p.x - ex, dz = p.z - ez, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l; for (let q = 0; q < legs.length; q += 2) { const ax = legs[q] - ex, az = legs[q + 1] - ez, al = (ax * dx + az * dz) / l; if (al > 0 && al < l + 0.1 && Math.abs(ax * nx + az * nz) < 0.12 + 0.16 * (al / l)) return false; } for (const w of [0, 0.17, -0.17]) for (const h of [1.72, 1.3]) { const hit = g.col.raycast(new THREE.Vector3(ex + nx * w, y + h, ez + nz * w), new THREE.Vector3(dx / l, 0, dz / l), l); if (hit && !/person|player|animal/.test(hit.tag ?? '') && hit.distance < l - 0.12) return false; } return true; };
    find: for (const R of [2.0, 1.7, 1.45]) for (const t of [0.3, -0.3, 0.08, 0.55, -0.55, 0.8, -0.8]) { const ex = p.x + Math.sin(a0 + t) * R, ez = p.z - Math.cos(a0 + t) * R; if (!clear(ex, ez)) continue; best = [ex, ez]; break find; }
    if (!g.cine.hold(false)) return; const [ex, ez] = best;
    // passers-by between the lens and the seller step out of the picture; the circle stops short of the seller
    this.aisle?.(); this.aisle = g.ctx.use<any>('people')?.keepClearLine?.({ x: p.x + (ex - p.x) * 0.45, z: p.z + (ez - p.z) * 0.45 }, { x: p.x + (ex - p.x) * 1.25, z: p.z + (ez - p.z) * 1.25 }, 0.8, 240000) ?? null; g.cine.live.pos.set(ex, y + 1.72, ez); g.cine.live.look.set(p.x, y + 0.98, p.z); g.cine.live.fov = 48;
  }
  /** what a stranger is told; the same stall says the same thing all day */
  private ask(s: Stall, i: Good) { let v = this.fresh.get(s.id); if (v === undefined) this.fresh.set(s.id, (v = 1.12 + rngFor('ask', s.id)() * 0.3)); return Math.max(i.min + 2, Math.round(i.price * v)); }
  private async tell(who: Seller, l: Line) { const ms = this.g.say(who.name, voiceOf(who, l)); await this.g.read(Math.min(ms, 3400)); }
  private async close(s: Stall, good: Good, price: number, start: number, floor: number, who: Seller, pick: <T>(a: readonly T[]) => T): Promise<Deal | null> {
    const { g } = this; if (!g.pay(price, good.name)) { await this.tell(who, ['Так вы без денег?! Шо ж мы тут с вами делали, гуляли?', 'You have no money?! Then what were we doing here, strolling?']); return null; }
    g.sound('scale', null, 0.5); const id = `f:${good.name}`; ITEMS[id] ??= { name: tx(good.name, good.name, good.name), glyph: '🧺' }; g.give(id);
    const k = (start - price) / Math.max(1, start - floor), d: Deal = { stall: s, good, paid: price };
    if (k > 0.55) g.respect('pryvoz', 1);
    for (const f of this.onDeal) f(d);
    await this.tell(who, pick(k < 0.05 ? RE.dear : RE.bye));
    g.toast(k > 0.9 ? tx(`${uah(start - price)} off. They’ll be talking about you.`, `Збили ${uah(start - price)}. Про вас говоритимуть.`, `Сбили ${uah(start - price)}. О вас будут говорить.`) : k > 0.3 ? tx(`${uah(start - price)} off, and nobody was hurt`, `Мінус ${uah(start - price)}, і ніхто не постраждав`, `Минус ${uah(start - price)}, и никто не пострадал`) : tx('Paid like a tourist', 'Заплатили, як турист', 'Заплатили, как турист'), 'shop', 4500);
    return d;
  }
  private async sell(who: Seller) {
    const { g } = this, P: Record<string, number> = { bychok: 9, stavrida: 14, glos: 70 }; let sum = 0, n = 0; for (const i in P) { n += g.count(i); sum += g.count(i) * P[i]; }
    const a = await g.ui.choices(who.name, `Сами ловили? Вижу, шо сами: такие удивлённые. ${uah(sum * 0.8)} за всё.`, `Caught them yourself? I can see that, they look so surprised. ${uah(sum * 0.8)} for the lot.`, [{ text: `${who.male ? 'Командир' : 'Мадам'}, они ещё утром пели. ${uah(sum)}.`, gloss: `${who.male ? 'Chief' : 'Madam'}, this morning they were still singing. ${uah(sum)}.` }, { text: 'По рукам.', gloss: 'Done.' }, { text: 'Лучше отдам котам.', gloss: 'I’d rather give them to the cats.' }]);
    if (a === 2 || a < 0) { await this.tell(who, ['Коты у нас тоже разборчивые.', 'Our cats are picky too.']); return; }
    const pay = Math.round(sum * (a === 0 ? 1 : 0.8)); for (const i in P) g.take(i, g.count(i)); await this.tell(who, a === 0 ? ['Пели! Ладно, за песню доплачу.', 'Singing! All right, I’ll pay extra for the song.'] : ['Приятно иметь дело с уставшим человеком.', 'A pleasure to deal with a tired person.']); g.earn(pay, `${n} шт`);
  }
}
