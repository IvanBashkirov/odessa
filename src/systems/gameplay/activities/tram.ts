// The controller of a real tram for five stops: smooth starts, doors at the stop, nobody's compote spilled.
import type { Activity } from '../core/game';
import type { Line } from '../api';
import type { TransitApi, TransitUnit } from '@/systems/transit/api';
import { h } from '@/systems/ui/dom';
import { L, tx } from '../core/text';

const STOP = { x: -212.6, z: 2389.6 }, WHO = 'Диспетчер', N = 5;
const SAID: [string, Line][] = [
  ['Пассажирка', ['Водитель новый? То-то я стою и не падаю.', 'A new driver? No wonder I’m standing and not falling.']],
  ['Кондуктор', ['Проходим в середину, там такие же люди, только дальше.', 'Move along inside, it’s the same people there, only further.']],
  ['Старик', ['Молодец. Как по маслу. В семьдесят третьем так возил Фима.', 'Well done. Like butter. Fima drove like this in seventy-three.']],
  ['Пассажирка', ['Я выхожу! Я с шестого класса тут выхожу!', 'I’m getting off! I’ve been getting off here since sixth form!']],
];
const JERK: Line[] = [['Не дрова везёшь! У меня яйца!', 'You’re not carting firewood! I’ve got eggs here!'], ['Ой! Компот!', 'Oy! The compote!']];
export const tram: Activity = {
  id: 'tram', name: tx('Drive the tram', 'Повести трамвай', 'Повести трамвай'),
  blurb: tx('The driver has gone for coffee, and the timetable has not. Five stops, doors, and no sudden movements.', 'Водій пішов по каву, а розклад лишився. П’ять зупинок, двері й жодних різких рухів.', 'Водитель ушёл за кофе, а расписание осталось. Пять остановок, двери и никаких резких движений.'),
  at: () => STOP, best: (n) => L(tx(`${n}% smooth`, `плавність ${n}%`, `плавность ${n}%`)),
  async run(r, args) {
    const { g } = r, T = g.ctx.use<TransitApi>('transit'); if (!T) { g.toast(tx('The trams are at the depot today', 'Сьогодні трамваї в депо', 'Сегодня трамваи в депо'), 'tram'); return; }
    if (r.dist(STOP) > 40) { r.goal(tx('The tram stop on Starosinna, by the station', 'Зупинка на Старосінній, біля вокзалу', 'Остановка на Старосенной, у вокзала')); r.lead({ ...STOP, name: 'Трамвай' }); await r.near(STOP, 25, { onFoot: true }); r.lead(null); }
    if (!args.quick) await r.say(WHO, ['Вы трамвай водить умеете? Никто не умеет, все водят. Ждите ближайший, садитесь в кабину.', 'Can you drive a tram? Nobody can, everybody does. Wait for the next one and get into the cab.']);
    r.goal(tx('Wait for a tram', 'Дочекайтеся трамвая', 'Дождитесь трамвая'), tx('The next one to open its doors here is yours', 'Перший, що відчинить тут двері, — ваш', 'Первый, что откроет тут двери, — ваш'));
    const mine = (): TransitUnit | undefined => T.near(g.pos.x, g.pos.z, 45).find((u) => u.mode === 'tram' && u.vehicle && u.speed < 0.3 && u.atStop);
    let u: TransitUnit | null = null; await r.until(() => { if (T.ride?.unit && (T.ride.unit as any).drive) { u = T.ride.unit; return true; } const q = mine(); if (q && g.free && T.board(q.id, { drive: true })) { u = q; return true; } return false; });
    const car = u!; let stops = 0, off = false, shake = 0, sp = car.speed, a0 = 0, calm = 0, said = 0; g.quiet++; r.onEnd(() => { g.quiet--; });
    const o1 = g.ctx.bus.on('transit:stop', () => { stops++; }), o2 = g.ctx.bus.on('transit:alight', () => { off = true; }); r.onEnd(o1); r.onEnd(o2);
    const bar = h('i'), box = h('div.gp-game', null, h('div', null, L(tx('Passengers’ patience', 'Терпіння пасажирів', 'Терпение пассажиров'))), h('div.gp-bar', null, bar)); g.layer.append(box); r.onEnd(() => box.remove());
    r.tick((dt) => {
      if (dt <= 0) return; const a = (car.speed - sp) / dt; sp = car.speed; a0 += (a - a0) * Math.min(1, dt * 5); calm -= dt;
      if (Math.abs(a0) > 1.9 && car.speed > 1.2) { shake += dt * 9; if (calm < 0) { calm = 14; g.say('Пассажирка', JERK[said++ % 2]); } }
      bar.style.width = `${Math.max(4, 100 - shake)}%`; const left = T.ride?.metresToNext ?? 0; r.goal(car.next ? `${car.next.uk}${left > 1 && left < 5000 ? ` · ${Math.round(left)} м` : ''}` : `№ ${car.ref}`, car.doorsOpen ? tx('Doors open. Shut them and go', 'Двері відчинені. Зачиняйте і рушайте', 'Двери открыты. Закрывайте и трогайтесь') : tx('W power, S brake. Stop at the platform, then open the doors', 'W — хід, S — гальмо. Станьте біля зупинки й відчиніть двері', 'W — ход, S — тормоз. Встаньте у остановки и откройте двери'), `${Math.min(N, stops)}/${N}`);
    });
    for (let k = 0; k < (args.stops ?? N); k++) { const w = await r.until(() => (off ? 'off' : stops > k ? 'stop' : '')); if (w === 'off') { await r.say(WHO, ['Ушёл посреди маршрута. Ну ничего, рельсы доведут.', 'Left in the middle of the route. Never mind, the rails know the way.']); return; } if (SAID[k]) g.say(...SAID[k]); }
    r.score = Math.round(Math.max(0, 100 - shake)); await r.say(WHO, r.score > 70 ? ['Ни одной жалобы. Одну благодарность, но устную.', 'Not a single complaint. One thank-you, but a spoken one.'] : ['Все живы, компот отстираем. Спасибо, выручили.', 'Everyone’s alive, the compote will wash out. Thanks, you saved us.']);
    g.earn(60 + r.score, WHO); r.done = true;
  },
};
