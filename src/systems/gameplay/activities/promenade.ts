// Вечерний променад: the whole centre in one evening, gold to blue. Nothing to win. Credits you can walk.
import type { Activity, Game } from '../core/game';
import type { Tx } from '../api';
import { h } from '@/systems/ui/dom';
import { L, tx } from '../core/text';
interface Stop { x: number; z: number; r: number; hour: number; name: Tx; credit: Tx; /** what the map line leads to when the place itself is off the street map */ way?: { x: number; z: number }; /** walk by here first: the shortest line is a clay slope */ via?: { x: number; z: number } }
const S = (x: number, z: number, r: number, hour: number, name: Tx, credit: Tx, o: Partial<Stop> = {}): Stop => ({ x, z, r, hour, name, credit, ...o });
const WAY: Stop[] = [
  S(205, 235, 22, 18.9, tx('The Duma', 'Дума', 'Дума'), tx('Light:\nlate August, no filter', 'Світло:\nкінець серпня, без фільтрів', 'Свет:\nконец августа, без фильтров')),
  S(130, 110, 22, 19.1, tx('Prymorskyi Boulevard', 'Приморський бульвар', 'Приморский бульвар'), tx('Shade:\nplane trees and chestnuts, since before us', 'Тінь:\nплатани й каштани, ще до нас', 'Тень:\nплатаны и каштаны, ещё до нас')),
  S(12, 0, 16, 19.35, tx('The Duke', 'Дюк', 'Дюк'), tx('In the role of the first friend:\nthe Duke. Also the meeting place', 'У ролі першого друга:\nДюк. Він же місце зустрічі', 'В роли первого друга:\nДюк. Он же место встречи')),
  S(-120, -165, 24, 19.6, tx('The end of the Boulevard', 'Кінець бульвару', 'Конец бульвара'), tx('Sound:\nport cranes, a trumpet somewhere, somebody’s grandmother', 'Звук:\nпортові крани, десь труба, чиясь бабуся', 'Звук:\nпортовые краны, где-то труба, чья-то бабушка')),
  S(-190.5, -302, 7, 19.95, tx('The Colonnade', 'Колонада', 'Колоннада'), tx('And the sea', 'І море', 'И море'), { way: { x: -191.9, z: -286.6 } }),
  S(-272, -262, 18, 20.15, tx('Mother-in-law’s Bridge', 'Тещин міст', 'Тёщин мост'), tx('Locks on the railing:\nall those who promised', 'Замки на перилах:\nусі, хто обіцяв', 'Замки на перилах:\nвсе, кто обещал'), { via: { x: -214.8, z: -279.4 } }),
  S(-330, 330, 32, 20.45, tx('Deribasivska', 'Дерибасівська', 'Дерибасовская'), tx('Music:\nwhoever is playing on Deribasivska tonight', 'Музика:\nхто сьогодні грає на Дерибасівській', 'Музыка:\nкто сегодня играет на Дерибасовской')),
  S(-503, 351, 26, 20.75, tx('The City Garden', 'Міський сад', 'Городской сад'), tx('Starring:\nyou, who came back', 'У головній ролі:\nви, бо повернулися', 'В главной роли:\nвы, потому что вернулись')),
];
function credit(g: Game, s: Stop) { const [a, b] = L(s.credit).split('\n'), e = h('div.gp-credit', null, b ? h('small', null, a) : null, h('p', null, b ?? a)); g.layer.querySelectorAll('.gp-credit').forEach((q) => q.remove()); g.layer.append(e); setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 1500); }, 6500); }
export const promenade: Activity = {
  id: 'promenade', name: tx('Evening promenade', 'Вечірній променад', 'Вечерний променад'),
  blurb: tx('From the Duma along the Boulevard to the Colonnade and back by Deribasivska, while the light goes from gold to blue. There is nothing to win.', 'Від Думи бульваром до Колонади й назад Дерибасівською, поки світло переходить із золотого в синє. Вигравати нічого.', 'От Думы бульваром до Колоннады и обратно по Дерибасовской, пока свет из золотого становится синим. Выигрывать нечего.'),
  at: () => WAY[0],
  async run(r, args) {
    const { g } = r, time = g.ctx.time, sp = time.speed; r.onEnd(() => { time.speed = sp || 1; }); g.quiet++; r.onEnd(() => { g.quiet--; });
    if (!args.from && r.dist(WAY[0]) > 45) { r.goal(tx('Meet the evening at the Duma', 'Зустріти вечір біля Думи', 'Встретить вечер у Думы')); r.lead({ ...WAY[0], name: WAY[0].name }); await r.near(WAY[0], 40); }
    if (!args.from && (time.hours < 18.3 || time.hours > 19.1)) await g.skipTo(18.7, tx('Everyone comes out at this hour.\nNobody calls anybody.', 'О цій порі виходять усі.\nНіхто нікому не дзвонить.', 'В это время выходят все.\nНикто никому не звонит.'));
    const waltz = g.cast.add({ id: 'prom-w', who: 'woman', name: '', x: -196, z: -286, heading: 200, clips: ['waltz', 'laugh', 'idle'] }), man = g.cast.add({ id: 'prom-m', who: 'man', name: '', x: -195.2, z: -285, heading: 20, clips: ['waltz', 'idle'] }), mus = g.cast.add({ id: 'prom-g', who: 'musician', name: '', x: -181, z: -289, heading: 210 }); for (const a of [waltz, man, mus]) r.onEnd(() => a.remove());
    for (let i = args.from ?? 0; i < WAY.length; i++) {
      const s = WAY[i], prev = i ? WAY[i - 1] : { ...WAY[0], hour: 18.7 }, leg = Math.max(1, Math.hypot(s.x - g.pos.x, s.z - g.pos.z)); let far = 1;
      r.goal(s.name, tx('Slowly. That is the point.', 'Повільно. У цьому й сенс.', 'Медленно. В этом и смысл.'), `${i + 1}/${WAY.length}`); let off2: (() => void) | null = null;
      if (s.via) { const c = r.corner('via', s.via, s.name); await r.until(() => r.dist(s.via!) < 16 || r.dist(s) < 70); c(); }
      r.lead({ x: (s.way ?? s).x, z: (s.way ?? s).z, name: s.name }); if (s.way) off2 = r.corner('stop', s, s.name);
      // the sun waits for you: the hour follows the walk, never the clock
      const off = r.tick(() => { far = Math.min(far, r.dist(s) / leg); const want = prev.hour + (s.hour - prev.hour) * (1 - far), d = want - time.hours; time.speed = d <= 0 ? 0 : Math.min(28, 0.6 + d * 60 * 0.5); });
      await r.near(s, s.r); off(); off2?.(); const bus = g.ctx.bus; void bus; time.speed = 1; r.lead(null); credit(g, s);
      if (i === 4) { time.speed = 1.5; g.audio?.playMusic?.('theme', { fade: 2.5, gain: 1.15 }); g.goal(null); g.ctx.bus.emit('gameplay:moment', { kind: 'colonnade', x: s.x, z: s.z }); await r.wait(args.fast ? 2 : 14); } else await r.wait(args.fast ? 0.5 : 2.5);
    }
    g.goal(null); await r.wait(args.fast ? 1 : 5); r.done = true;
    const end = h('div.gp-credit.end', null, h('p', null, L(tx('Good evening, Odesa.', 'Добрий вечір, Одесо.', 'Добрый вечер, Одесса.'))), h('small', null, L(tx('Benches are free. Ice cream is on the corner.', 'Лавки вільні. Морозиво на розі.', 'Скамейки свободны. Мороженое на углу.')))); g.layer.append(end); setTimeout(() => { end.classList.add('out'); setTimeout(() => end.remove(), 1500); }, 7000);
  },
};
