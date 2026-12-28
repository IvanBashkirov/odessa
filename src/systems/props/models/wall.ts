// Things that lean on a house wall (back = −Z at the wall) and what stands about between Soviet blocks.
import type { G } from '../geo';
import { L } from '../geo';
import type { Rng } from '../../../shared/rng';
type M = (g: G, v: number, lod: number, r: Rng) => void;
const BOARDS = ['КАВА\nз собою', 'Обіди\nз 11 до 15', 'Свіжа\nвипічка', 'Холодний\nквас', 'Сьогодні:\nборщ, бички'];
const a_board: M = (g, v) => {
  for (const s of [1, -1]) { g.push().move(0, 0, s * 0.17).rotX(-s * 0.17); g.mat(L.wood, v % 2 ? '#6F4A33' : '#A57B4E'); g.box(0, 0.04, 0, 0.56, 0.9, 0.022, { ch: 0.004 }); g.mat(L.plain, '#2B312E', 0.95); g.box(0, 0.16, s * 0.012, 0.48, 0.72, 0.006); g.pop(); g.text([0, 0.55, s * 0.105], 0.44, 0.5, BOARDS[v % 5], 'chalk_price', s > 0 ? 0 : Math.PI); }
  g.mat(L.paint, '#5A6267'); for (const x of [-0.2, 0.2]) g.bar([x, 0.4, 0.1], [x, 0.4, -0.1], 0.006, 4);
};
const doormat: M = (g, v) => { const c = ['#5B4A3C', '#3E4A44', '#6E3A34', '#4A5560', '#7A6A54'][v % 5]; g.mat(L.fabric, c, 0.98); g.box(0, 0, 0, 0.86, 0.034, 0.5, { no: 'y' }); g.mat(L.fabric, v % 2 ? '#8E7F68' : '#2F3330', 0.98); for (const s of [-1, 1]) g.box(0, 0.034, s * 0.2, 0.8, 0.004, 0.03, { no: 'y' }); };
/** люк у підвал: two tin flaps on a stone frame, sloping away from the wall */
const cellar_hatch: M = (g, v) => {
  const c = ['#4B7457', '#6E7376', '#7A4A3A', '#4E6070'][v % 4]; g.mat(L.limestone, '#CFC2A4'); 
  g.push().rotY(-Math.PI / 2); g.extrude([[-0.42, 0], [0.42, 0], [0.42, 0.1], [-0.42, 0.34]], -0.62, 0.62); g.pop();
  g.push().move(0, 0.225, 0).rotX(0.278); g.mat(L.rust, c, 0.7); for (const s of [-1, 1]) g.box(s * 0.272, 0, 0, 0.53, 0.018, 0.8, { ch: 0.004 }); g.mat(L.paint, '#3A3D40', 0.5, 0.4); g.box(0, 0.018, 0.22, 0.16, 0.02, 0.03); g.box(0, 0.02, 0.19, 0.05, 0.035, 0.05); for (const s of [-1, 1]) for (const z of [-0.28, 0.28]) g.box(s * 0.5, 0.015, z, 0.1, 0.012, 0.04); g.pop();
};
const flower_tub: M = (g, v, _l, r) => {
  const k = v % 3, y = k === 1 ? 0.3 : 0.38; if (k === 0) { g.mat(L.concrete, '#C9C0AE'); g.lathe([[0.17, 0], [0.23, 0.1], [0.25, 0.36], [0.27, 0.4], [0.22, 0.4]], 14); } else if (k === 1) { g.mat(L.wood, '#7A5A3C'); g.box(0, 0, 0, 0.5, 0.32, 0.42, { ch: 0.01 }); } else { g.mat(L.plain, '#B5654A', 0.9); g.lathe([[0.15, 0], [0.22, 0.33], [0.26, 0.34], [0.26, 0.41], [0.21, 0.41]], 14); }
  g.mat(L.plain, '#4E3D2E'); g.cyl(0, y - 0.04, 0, 0.21, 0.03, 10); const F = [['#C8413A', '#E26A5E'], ['#D977A0', '#F0C6D6'], ['#E2A92F', '#F0D26A'], ['#8F6BB0', '#C9B4DC']][v % 4];
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.22, h = 0.12 + r() * 0.2, x = Math.cos(a) * q, z = Math.sin(a) * q; g.mat(L.plain, i % 3 ? '#4F7038' : '#6A8A4A'); g.push().move(x, y, z).rotY(a); g.triangle([-0.07, 0, 0], [0.07, 0, 0], [0.03, h, 0.07]); g.triangle([0.07, 0, 0], [-0.07, 0, 0], [0.03, h, 0.07]); g.pop(); if (i % 2) { g.mat(L.plain, F[i % 4 ? 0 : 1], 0.8); g.ball(x * 1.25, y + h, z * 1.25, 0.035, 0.03, 0.035, 5, 4); } }
};
const door_chair: M = (g, v) => {
  if (v % 5 === 3) { g.mat(L.wood, '#A57B4E'); g.cyl(0, 0.42, 0, 0.17, 0.035, 12); for (let i = 0; i < 4; i++) { const a = 0.78 + i * 1.571; g.bar([Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17], [Math.cos(a) * 0.11, 0.42, Math.sin(a) * 0.11], 0.015, 5); } return; } // табуретка
  const c = ['#7A5238', '#8A6A48', '#5E4632', '', '#A08A68'][v % 5]; g.mat(L.wood, c); g.box(0, 0.43, 0, 0.42, 0.03, 0.4, { ch: 0.008 }); for (const x of [-0.18, 0.18]) { g.bar([x, 0, 0.17], [x, 0.43, 0.17], 0.017, 4); g.bar([x, 0, -0.2], [x * 0.96, 0.9, -0.23], 0.017, 4); g.bar([x, 0.2, 0.17], [x, 0.2, -0.2], 0.01, 4); } for (const y of [0.62, 0.82]) g.box(0, y, -0.215, 0.36, 0.07, 0.018, { ch: 0.004 });
  if (v % 2 === 0) { g.mat(L.fabric, ['#A8443A', '#4F7FA8', '#B08A5A'][v % 3]); g.box(0, 0.46, 0.01, 0.38, 0.035, 0.36, { ch: 0.015 }); }
};
const notice_board: M = (g, v, _l, r) => {
  const c = ['#4F7FA8', '#4B7457', '#6F4A33', '#7E8488'][v % 4]; g.mat(L.paint, c, 0.65); for (const s of [-1, 1]) g.bar([s * 0.55, -0.1, 0], [s * 0.55, 1.95, 0], 0.028, 6); g.mat(L.wood, c); g.box(0, 0.95, 0, 1.06, 0.82, 0.03); g.mat(L.wood, '#B9A683'); g.box(0, 1.0, 0.017, 0.98, 0.7, 0.008);
  g.push().move(0, 1.95, 0.02).rotX(0.25); g.mat(L.rust, '#8C9196', 0.6); g.box(0, 0, 0, 1.3, 0.015, 0.36); g.pop(); g.text([0, 1.86, 0.035], 0.9, 0.12, 'ОГОЛОШЕННЯ', 'label');
  for (let i = 0; i < 8; i++) { if ((i * 5 + v) % 8 > 2) { if (r() < 0.12) continue; g.text([-0.36 + (i % 4) * 0.24 + (r() - 0.5) * 0.03, 1.53 - Math.floor(i / 4) * 0.33 + (r() - 0.5) * 0.09, 0.027], 0.225, 0.2, '{note' + i + '}', 'chalk_price'); continue; } g.text([-0.36 + (i % 4) * 0.24 + (r() - 0.5) * 0.05, 1.5 - Math.floor(i / 4) * 0.33 + (r() - 0.5) * 0.05, 0.026], 0.21, 0.29, 'x', 'decal:paper_ad_' + (1 + ((v + i + (i > 5 ? 2 : 0)) % 6))); }
};
/** трансформаторна підстанція */
const transformer: M = (g, v, lod) => {
  const w = 3.4, d = 3.0, h = 2.75, brick = v % 2 === 0, col = brick ? ['#DCD6C8', '#B0705A'][(v >> 1) % 2] : ['#E3D9C2', '#C9CDB9'][(v >> 1) % 2]; g.mat(L.concrete, '#A9A394'); g.box(0, -0.3, 0, w + 0.12, 0.5, d + 0.12, { no: 'y' }); g.mat(brick ? L.brick : L.plaster, col, 0.92); g.box(0, 0.2, 0, w, h - 0.2, d, { no: 'yY', shBot: 0.8 }); g.mat(L.concrete, '#BDB7A8'); g.box(0, h, 0, w + 0.36, 0.14, d + 0.36); if (lod) { g.mat(L.paint, '#6E7376'); g.box(-0.45, 0.2, d / 2, 1.6, 2.0, 0.05, { no: 'z' }); return; }
  const c = ['#6E7376', '#4B7457', '#7E8488', '#4F6A7E'][v % 4]; for (const s of [-1, 1]) { const x = -0.45 + s * 0.41; g.mat(L.paint, c, 0.6); g.box(x, 0.2, d / 2 + 0.02, 0.79, 2.02, 0.04, { ch: 0.008 }); g.mat(L.paint, '#4A4F52', 0.7); for (let i = 0; i < 7; i++) g.box(x, 0.42 + i * 0.055, d / 2 + 0.045, 0.52, 0.028, 0.014); g.mat(L.paint, '#3A3D40', 0.5, 0.4); g.box(-0.45 + s * 0.79, 0.6, d / 2 + 0.04, 0.03, 0.16, 0.05); g.box(-0.45 + s * 0.79, 1.7, d / 2 + 0.04, 0.03, 0.16, 0.05); }
  g.mat(L.paint, '#C9A24E', 0.35, 0.6); g.box(-0.45, 1.1, d / 2 + 0.06, 0.07, 0.08, 0.035); g.mat(L.paint, '#8C9196', 0.35, 0.6); g.tube([[-0.47, 1.18, d / 2 + 0.077], [-0.47, 1.22, d / 2 + 0.077], [-0.43, 1.22, d / 2 + 0.077], [-0.43, 1.18, d / 2 + 0.077]], 0.005, 4); // the padlock
  const sign = (x: number, y: number, z: number) => { g.push().move(x, y, z); g.mat(L.plain, '#1E2224'); g.triangle([-0.17, 0, 0], [0.17, 0, 0], [0, 0.3, 0]); g.mat(L.plain, '#EFC52F', 0.6); g.triangle([-0.135, 0.021, 0.003], [0.135, 0.021, 0.003], [0, 0.258, 0.003]); g.mat(L.plain, '#1E2224'); g.triangle([-0.005, 0.2, 0.006], [-0.035, 0.11, 0.006], [0.012, 0.125, 0.006]); g.triangle([-0.012, 0.11, 0.006], [0.008, 0.035, 0.006], [0.035, 0.13, 0.006]); g.pop(); };
  sign(-0.86, 1.52, d / 2 + 0.043); g.text([-0.04, 1.62, d / 2 + 0.043], 0.44, 0.24, "Не влізай!\nУб'є!", 'label'); g.text([1.05, 2.1, d / 2 + 0.004], 0.8, 0.26, '{name}', 'label');
  for (const s of [-1, 1]) { g.push().move((s * w) / 2, 0, 0).rotY((s * Math.PI) / 2); g.mat(L.paint, '#4A4F52', 0.7); g.box(0, 1.95, 0.01, 0.9, 0.4, 0.02); g.mat(L.paint, c, 0.6); for (let i = 0; i < 6; i++) g.box(0, 1.98 + i * 0.062, 0.03, 0.9, 0.03, 0.016); g.pop(); }
  g.text([-0.9, 1.1, -d / 2 - 0.004], 1.7, 0.7, 'x', 'decal:graffiti_' + (1 + (v % 6)), Math.PI);
};
/** handwritten notices; the worker picks one per slot from the board's position */
export const NOTES = ['Продам\nдиван, б/у\nкв. 17', 'Сниму\nкомнату\nу моря', 'Пропал кот\nрыжий, Беня\nкв. 5', 'Продам\nвелосипед\n«Аист»', 'Отдам котят\nв добрые руки', 'Здам кімнату\nстудентці', 'Сниму гараж\nв этом дворе', 'Продам\nбаян, рабочий', 'Нашли ключи\nспр. кв. 12', 'Воды не будет\nво вторник', 'Збори\nмешканців\nсубота, 18:00', 'Куплю банки\n3 литра', 'Ремонт\nшвейных\nмашин', 'Продам\nкомод\nбабушкин', 'Не кормите\nголубей!\nкв. 9', 'Няня\nс опытом\nтётя Рая', 'Сниму\n2 комнаты\nсемья', 'Пропала\nчерепаха\nдалеко не ушла', 'Уроки\nанглийского\nкв. 31', 'Продам\nваренье,\nабрикос'];
export const WALL: Record<string, M> = { a_board, doormat, cellar_hatch, flower_tub, door_chair, notice_board, transformer };
