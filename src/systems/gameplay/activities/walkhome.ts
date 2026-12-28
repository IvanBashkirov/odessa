// From one of my places to another, on foot, the way it used to be. Nobody hurries you.
import type { Activity } from '../core/game';
import type { Pin } from '../api';
import { save } from '../core/save';
import { tx, uah } from '../core/text';
void uah;
export const walkhome: Activity = {
  id: 'walkhome', name: tx('Walk home', 'Дорога додому', 'Дорога домой'),
  blurb: tx('From school to home, as if the day were over and dinner nearly ready. Needs two places in “My Odesa”.', 'Від школи додому, ніби уроки скінчилися, а вечеря майже готова. Потрібні два місця в «Моїй Одесі».', 'От школы домой, будто уроки кончились, а ужин почти готов. Нужны два места в «Моей Одессе».'),
  open: () => save.pins.length > 1,
  at: () => save.pins.find((p) => p.kind === 'school') ?? save.pins[0],
  async run(r, args) {
    const b: Pin = args.b ?? save.pins.find((p) => p.kind === 'home') ?? save.pins[0], a: Pin = args.a ?? save.pins.find((p) => p.kind === 'school' && p !== b) ?? save.pins.find((p) => p !== b)!;
    if (r.dist(a) > 60) { r.g.map?.goTo({ x: a.x, z: a.z, title: a.name, sub: a.street }); await r.near(a, 60); await r.until(() => r.g.free); }
    r.lead({ x: b.x, z: b.z, name: b.name }); const T = r.g.ctx.elapsed, D0 = Math.max(1, r.dist(b));
    r.tick(() => { const m = r.g.map, d = m?.waypoint && m.route ? m.route.length : r.dist(b); r.goal(b.name, tx('No rush', 'Не поспішайте', 'Не торопитесь'), d > 950 ? `${(d / 1000).toFixed(1)} км` : `${Math.round(d / 10) * 10} м`); void D0; });
    await r.near(b, 14); r.done = true; const min = Math.max(1, Math.round((r.g.ctx.elapsed - T) / 60));
    r.g.ui.banner(b.name, b.note.split('\n')[0] || undefined); r.g.audio?.playMusic?.('discovery');
    r.g.toast(tx(`${min} min on foot. It used to seem longer.`, `${min} хв пішки. Колись здавалося довше.`, `${min} мин пешком. Раньше казалось дольше.`), 'walk', 6000); await r.wait(3);
  },
};
