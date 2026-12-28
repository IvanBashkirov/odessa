// ?texdebug=1 — a wall of 2×2 m material studies at (0, 300, 0) facing +Z, signs and decals below it.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { SignStyle, TexturesApi } from './api';
import type { MatDef } from './materials/types';

const TINT: Record<string, number> = { plaster: 0xd9b26a, plaster_worn: 0xd9a08b, whitewash: 0xf3eee2, stucco_white: 0xffffff, stone_rusticated: 0xe6cf8e, concrete_panel: 0xd6cdb6, tile_mosaic: 0x7fa6c2, corrugated_metal: 0x5f7f6a, wood_planks: 0x6f94a6, roof_tin: 0x8e4b3a, paving_tiles: 0xb6afa2, leaves_canopy: 0x7fa05a, fabric_awning_stripes: 0xb8322a, metal_painted: 0xe2b93b, car_paint: 0xb8322a };
export const SAMPLES: [string, SignStyle][] = [
  ['вул. Дерибасівська', 'street_plate'], ['Приморський бульвар\nPrymorskyi Boulevard', 'street_plate'], ['пров. Чайковського', 'street_plate'], ['вул. Канатна', 'street_plate'], ['12', 'house_number'], ['27/3', 'house_number'], ['8а', 'house_number'], ['41\nвул. Пушкінська', 'house_number'],
  ['ГАСТРОНОМ', 'shop_soviet'], ['АПТЕКА', 'shop_soviet'], ['ХЛІБ', 'shop_soviet'], ['РИБА', 'shop_soviet'], ['Кафе', 'shop_script'], ['Перукарня', 'shop_script'], ['Пиріжкова', 'shop_script'], ['Копійка\nсупермаркет', 'shop_modern'], ['Аптека 24', 'shop_modern'], ['Кава на розі', 'shop_modern'], ['Ремонт взуття\nключі, блискавки', 'shop_painted'], ['Квіти', 'shop_painted'],
  ['5\nАркадія — Автовокзал', 'route_card'], ['28', 'route_card'], ['175\nАеропорт — Ринок Привоз', 'route_card'], ['Грецька площа\nтрамвай 3, 12', 'stop_name'], ['10-та станція Великого Фонтану', 'stop_name'], ['Бички 120 грн', 'chalk_price'], ['Синенькі\n35 грн/кг', 'chalk_price'], ['Бринза\nсвоя!', 'chalk_price'], ['Помідори 40 грн', 'chalk_price'], ['Таки свіжа риба! Не мацати', 'cardboard_sign'],
  ['У цьому будинку жив і працював Ісаак Бабель\nписьменник', 'plaque'], ['Пам’ятка архітектури XIX ст.\nОхороняється державою', 'plaque'], ['ВН 4821 АК', 'licence_plate'], ['ВН 0073 СТ', 'licence_plate'], ['Бар Гамбрінус', 'neon'], ['КІНО', 'neon'], ['Джаз на терасі\nМіський сад\nщоп’ятниці 19:00', 'poster'], ['Одеський театр опери та балету\nЛебедине озеро', 'poster'], ['Гуморина\n1 квітня', 'poster'],
];

export async function build(ctx: GameContext, t: TexturesApi, defs: Map<string, MatDef>) {
  const only = ctx.debug.params.get("tex")?.split(",");
  const root = new THREE.Group(); root.position.set(0, 300, 0); root.name = 'texture-gallery'; ctx.scene.add(root);
  const COLS = only ? 5 : 10, P = 2.5;
  const names = (only ?? t.names());
  const quad = (repeat: number) => { const g = new THREE.PlaneGeometry(2, 2), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) * 2) / repeat, (uv.getY(i) * 2) / repeat); return g; };
  names.forEach((n, i) => {
    const d = defs.get(n); if (!d) return;
    const m = ctx.gfx.prepMaterial(t.material(n, { color: TINT[n] ?? 0xffffff }, { macro: 0 }));
    const x = (i % COLS) * P, y = -Math.floor(i / COLS) * (P + 0.3);
    const p = new THREE.Mesh(quad(d.repeat), m); p.position.set(x, y, 0); p.receiveShadow = true;
    const sg = new THREE.SphereGeometry(0.42, 48, 32), uv = sg.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * 2.64) / d.repeat, (uv.getY(k) * 1.32) / d.repeat);
    const s = new THREE.Mesh(sg, m); s.position.set(x + 0.52, y - 0.5, 0.45); s.castShadow = s.receiveShadow = true;
    const lab = t.text(n + (d.tint ? ' ·т' : ''), 'label'), l = new THREE.Mesh(t.signGeometry(lab, 0.17), t.signMaterial(lab)); l.position.set(x - 1 + (0.17 * lab.aspect) / 2, y + 1.11, 0.01);
    root.add(p, s, l);
  });
  if (only) return;
  const wall = ctx.gfx.prepMaterial(t.material('plaster', { color: 0xe6cf8e }));
  const back = new THREE.Mesh(quad(4), wall); back.scale.set(14, 6.6, 1); { const uv = back.geometry.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 6.6); } back.position.set(38 + 1, -5.5, -0.05); root.add(back);
  let x = 26, y = 0; for (const [s, st] of SAMPLES) { const q = t.text(s, st), h = st === 'poster' ? 1.6 : st === 'plaque' ? 0.95 : 0.62, w = h * q.aspect; if (x + w > 51.5) { x = 26; y -= st === 'poster' || st === 'plaque' ? 1.75 : 1.05; } const m = new THREE.Mesh(t.signGeometry(q, h), t.signMaterial(q)); m.position.set(x + w / 2, y, 0.02); root.add(m); x += w + 0.3; }
  y -= 2.4; x = 26;
  const ground = new THREE.Mesh(quad(4), ctx.gfx.prepMaterial(t.material('asphalt'))); ground.scale.set(14, 5, 1); { const uv = ground.geometry.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 5); } ground.position.set(39, y - 3.6, -0.02); root.add(ground);
  let rowH = 0; for (const n of t.decalNames()) { const q = t.decal(n), k = Math.min(1.6 / q.height, 2.4 / q.width), h = q.height * k, w = q.width * k; if (x + w > 51.5) { x = 26; y -= rowH + 0.15; rowH = 0; } rowH = Math.max(rowH, h); const m = new THREE.Mesh(t.signGeometry(q, h, w), t.signMaterial(q)); m.position.set(x + w / 2, y - h / 2, 0.01); root.add(m); x += w + 0.2; }
}
