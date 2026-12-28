// Бабушкин список: four things from Pryvoz within a budget, carried to the yard.
import type { Activity } from '../core/game';
import type { Line } from '../api';
import { rngFor } from '@/shared/rng';
import { h } from '@/systems/ui/dom';
import { L, tx, uah } from '../core/text';
import { callGrandma, GRANDMA, grandmaAt, world } from '../core/world';
import { Pryvoz, type Deal, type Stall } from './haggle';

interface Want { text: string; gloss: string; kinds: string[]; match: RegExp }
export const WANT: Record<string, Want> = {
  mikado: { text: 'Микадо, кило', gloss: 'pink tomatoes, 1 kg', kinds: ['tomato'], match: /Мікадо/ }, sinenkie: { text: 'Синенькие, кило', gloss: 'aubergines, 1 kg', kinds: ['aubergine'], match: /Синенькі/ },
  bychki: { text: 'Бычки, кило', gloss: 'gobies, 1 kg', kinds: ['fish_sea', 'fish_flat'], match: /Бички/ }, brynza: { text: 'Брынза, не солёная', gloss: 'brynza cheese', kinds: ['dairy'], match: /[БбB]р[иы]нза/ },
  zelen: { text: 'Укроп, пучок', gloss: 'dill, a bunch', kinds: ['greens'], match: /Кріп/ }, slivy: { text: 'Угорка на компот', gloss: 'plums for compote', kinds: ['plums'], match: /Угорка/ }, chesnok: { text: 'Чеснок', gloss: 'garlic', kinds: ['garlic'], match: /Часник/ }, vinograd: { text: 'Дамские пальчики', gloss: '“ladies’ fingers” grapes', kinds: ['grapes'], match: /Дамські/ },
};
const LISTS: { ids: string[]; budget: number; ask: Line; thanks: Line }[] = [
  { ids: ['bychki', 'sinenkie', 'mikado', 'brynza'], budget: 390, ask: ['Значит так. Бычки, синенькие, микадо и брынза. Брынзу пробуй, солёную не бери!', 'Now then. Gobies, aubergines, mikado tomatoes and brynza. Taste the brynza, don’t take a salty one!'], thanks: ['Синенькие буду печь на огне. Весь двор узнает, шо ты дома.', 'I’ll roast the aubergines over the flame. The whole yard will know you’re here.'] },
  { ids: ['slivy', 'mikado', 'zelen'], budget: 105, ask: ['Сливы на компот, помидоры и укроп. И не бери у первой же, пройдись!', 'Plums for compote, tomatoes and dill. And don’t buy from the first one, walk around!'], thanks: ['Компот на подоконнике. Через час. Не раньше.', 'The compote will be on the windowsill. In an hour. Not before.'] },
  { ids: ['vinograd', 'brynza', 'chesnok'], budget: 400, ask: ['Гости будут. Виноград — дамские пальчики, брынзу и чеснок. Гости не знают, шо они гости, но я их вижу.', 'We’ll have guests. Ladies’-fingers grapes, brynza and garlic. The guests don’t know they’re guests yet, but I can see them.'], thanks: ['Вот теперь можно и дверь открыть.', 'Now one can open the door.'] },
];
export const nearestStall = (kinds: string[], m: RegExp, p: { x: number; z: number }): Stall | null => { let b: Stall | null = null, bd = 1e9; for (const s of world.pryvoz?.stalls ?? []) if (kinds.includes(s.kind) && world.pryvoz!.trades(s) && s.items.some((i) => m.test(i.name))) { const d = Math.hypot(s.pos[0] - p.x, s.pos[1] - p.z); if (d < bd) { bd = d; b = s; } } return b; };

export const market: Activity = {
  id: 'market', name: tx('Grandma’s list', 'Бабусин список', 'Бабушкин список'),
  blurb: tx('Gobies, aubergines, mikado tomatoes, brynza. She gives you money, but not for the first price they name.', 'Бички, синенькі, мікадо, бринза. Гроші дає, але не на ту ціну, яку назвуть спершу.', 'Бычки, синенькие, микадо, брынза. Денег даёт, но не на ту цену, что назовут сначала.'),
  at: () => ({ x: -500, z: 2190 }),
  setup(g) { world.pryvoz = new Pryvoz(g); },
  best: (n) => L(tx(`saved ${uah(n)}`, `зекономлено ${uah(n)}`, `сэкономлено ${uah(n)}`)),
  async run(r, args) {
    const { g } = r, P = world.pryvoz!, n = args.list ?? (g.respect('grandma') % LISTS.length), T = LISTS[n], got = new Map<string, Deal>(); void rngFor;
    if (!args.quiet) { g.sound('dial'); await r.say(GRANDMA, T.ask); await r.say(GRANDMA, [`Денег даю ${uah(T.budget)}. Сдачу посчитаю. И торгуйся по-человечески, а не как в магазине!`, `I’m giving you ${uah(T.budget)}. I will count the change. And haggle like a human being, not like in a shop!`]); }
    g.earn(T.budget, GRANDMA); const start = T.ids.length;
    const list = h('div.gp-stall', null); const li = () => T.ids.map((i) => ({ text: WANT[i].text, ok: got.has(i) })); const draw = () => { const left = T.budget - [...got.values()].reduce((a, d) => a + d.paid, 0); list.replaceChildren(h('h3', null, L(tx('Grandma’s list', 'Бабусин список', 'Бабушкин список'))), h('ul.gp-list', { style: 'border:0;padding:0' }, ...T.ids.map((i) => h(`li${got.has(i) ? '.ok' : ''}`, null, WANT[i].text, g.ctx.settings.lang === 'en' && !got.has(i) ? h('small', { style: 'font:italic 400 13px "PT Serif";display:block;line-height:1.1' }, WANT[i].gloss) : ''))), h('p', null, `${L(tx('left', 'лишилось', 'осталось'))} ${uah(left)}`)); };
    draw(); g.layer.append(list); r.onEnd(() => list.remove()); P.list = li; r.onEnd(() => { P.list = null; });
    r.tick(() => { list.hidden = P.busy; });
    const deal = (d: Deal) => { const i = T.ids.find((q) => !got.has(q) && WANT[q].match.test(d.good.name)); if (i) { got.set(i, d); draw(); point(); } }; P.onDeal.add(deal); r.onEnd(() => P.onDeal.delete(deal));
    let next = 0; const point = () => { const i = T.ids.find((q) => !got.has(q)); const s = i && nearestStall(WANT[i].kinds, WANT[i].match, g.pos); r.mark('stall', s ? { x: s.pos[0], z: s.pos[1] } : null, i ? WANT[i].text : ''); };
    if (Math.hypot(g.pos.x + 526, g.pos.z - 2141) > 230) { r.goal(tx('To Pryvoz', 'На Привоз', 'На Привоз')); r.lead({ x: -500, z: 2190, name: 'Привоз' }); await r.near({ x: -526, z: 2141 }, 170); r.lead(null); }
    await P.morning();
    r.tick((dt) => { if ((next -= dt) < 0 && got.size < start) { next = 3; point(); } });
    r.goal(tx('Shop like a local', 'Скупитися по-людськи', 'Скупиться по-человечески'), tx('Walk up to a counter and haggle. They like good manners more than numbers.', 'Підійдіть до прилавка й торгуйтеся. Тут цінують манери більше за цифри.', 'Подойдите к прилавку и торгуйтесь. Манеры тут ценят больше цифр.'));
    await r.until(() => got.size === start);
    const spent = [...got.values()].reduce((a, d) => a + d.paid, 0), home = grandmaAt(); await r.wait(1);
    list.remove(); await r.say(GRANDMA, ['Всё есть? Неси во двор, у меня уже вода кипит.', 'Got everything? Bring it to the yard, my water’s already boiling.']);
    const G = callGrandma(g); r.goal(tx('Carry it to Grandma', 'Віднести бабусі', 'Отнести бабушке'), tx('Moldavanka, through the archway', 'Молдаванка, через підворіття', 'Молдаванка, через подворотню')); r.lead({ ...home, name: GRANDMA }); const c = r.corner('gran', G, GRANDMA); await r.near(home, 30); await r.near(G, 3.4); c(); r.lead(null);
    G.gesture('greet'); for (const d of got.values()) g.take(`f:${d.good.name}`);
    const save$ = T.budget - spent; await r.say(GRANDMA, ['Ну, показывай. Сколько отдал?', 'Well, show me. How much did you pay?']);
    const a = await r.ask(GRANDMA, ['Только правду. Я Привоз знаю лучше, чем свою пенсию.', 'Only the truth. I know Pryvoz better than I know my pension.'], [[`${uah(spent)}, бабушка. Честно.`, `${uah(spent)}, Grandma. Honest.`], [`${uah(Math.round(spent * 0.7))}! Почти даром!`, `${uah(Math.round(spent * 0.7))}! Practically free!`], ['Лучше не спрашивай.', 'Better not ask.']]);
    if (a === 1) await r.say(GRANDMA, ['Врёшь. Но красиво. Это у тебя от дедушки.', 'You’re lying. But beautifully. You get that from your grandfather.']);
    else await r.say(GRANDMA, save$ >= 60 ? [`${uah(spent)}?! Так это же моя кровь! Циля, ты слышала?!`, `${uah(spent)}?! Now that’s my own blood! Tsilya, did you hear?!`] : save$ >= 0 ? ['Нормально. Для первого раза — даже хорошо.', 'Fine. For a first time, even good.'] : ['Тебя обули, но с уважением. Ничего, помидоры хорошие.', 'They fleeced you, but respectfully. Never mind, the tomatoes are good.']);
    if (save$ > 0) await r.say(GRANDMA, ['Сдачу оставь себе. На мороженое. И не спорь.', 'Keep the change. For ice cream. And don’t argue.']); else { g.earn(40, GRANDMA); await r.say(GRANDMA, ['На, возьми, я же вижу, шо пришлось докладывать.', 'Here, take this, I can see you added your own.']); }
    G.gesture('handOver'); await r.say(GRANDMA, T.thanks); g.respect('grandma', 1); g.respect('yard', 1); r.score = save$; r.done = true;
  },
};
