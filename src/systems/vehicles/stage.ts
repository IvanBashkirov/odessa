// ?vehdebug=1 line-up · ?vehdebug=<type>[&vehcolor=hex&vehlod=0&vehdoors=1&vehlights=1] turntable
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { Fleet, VehicleDraw, LIGHT } from './fleet';
import { CATALOG } from './catalog';
import { mulberry32 } from '@/shared/rng';
import { horsePart } from './vehicle';
import { odessaPlate, pickColor } from './util';

export const STAGE_Y = 60;
export function buildStage(ctx: GameContext, fleet: Fleet, which: string) {
  const P = ctx.debug.params; const col = P.get('vehcolor'); const draws: VehicleDraw[] = [];
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0x5c5b5a, roughness: 0.92 })));
  ground.position.y = STAGE_Y; ground.receiveShadow = true; ctx.scene.add(ground);
  const put = (type: string, x: number, z: number, h: number, seed: number, lod: number) => {
    if (!fleet.models.has(type)) return null;
    const d = fleet.draw(type), info = CATALOG[type]; const rng = mulberry32(seed);
    const c = new THREE.Color(col ? '#' + col : pickColor(info?.colors, rng)); d.setPaint(c, info?.paint2 ? new THREE.Color(info.paint2) : c);
    d.setPlate(odessaPlate(rng)); d.aux[3] = Number(P.get('vehdirt') ?? 0.08); d.aux[7] = rng(); d.aux[12] = fleet.atlas.card(type.startsWith('tram') ? '5' : '148', type.startsWith('m') ? 'card' : 'led', 2); d.aux[13] = fleet.atlas.card(type.startsWith('tram') ? 'АРКАДІЯ' : 'ВОКЗАЛ — ПРИВОЗ', type.startsWith('m') ? 'white' : 'led');
    let bits = P.get('vehlights') === '0' ? 0 : ctx.time.night > 0.3 || P.get('vehlights') ? LIGHT.head | LIGHT.tail | LIGHT.interior : 0; if (P.get('vehtaxi')) bits |= LIGHT.taxi; if (P.get('vehlights') === '2') bits |= LIGHT.brake | LIGHT.left | LIGHT.right | LIGHT.reverse | LIGHT.beacon;
    d.aux[8] = bits; d.matrix.makeRotationY((-h * Math.PI) / 180).setPosition(x, STAGE_Y, z); d.steer = Number(P.get('vehsteer') ?? 0); d.steerWheel = d.steer * 6; const dr = Number(P.get('vehdoors') ?? 0); d.doorL = d.doorR = d.doorsP = dr; d.partHook = (n, m, a) => { if (!n.startsWith('horse')) return false; horsePart(n, m, a, ctx.elapsed + Number(P.get('vehphase') ?? 0), 0); return true; }; d.setLod(lod); draws.push(d); return d;
  };
  const types = [...fleet.models.keys()].sort((a, b) => Object.keys(CATALOG).indexOf(a) - Object.keys(CATALOG).indexOf(b));
  if (which !== '1') {
    const ts = which.split(','); let x = 0; const lod = P.has('vehlod') ? Number(P.get('vehlod')) : 0;
    ts.forEach((t, i) => { const m = fleet.models.get(t)?.meta; if (!m) return; put(t, x, 0, Number(P.get('vehhead') ?? 0), 11 + i, lod); x += m.width / 2 + 1 + (fleet.models.get(ts[i + 1])?.meta.width ?? 2) / 2; });
  } else {
    let x = 0, row = 0; for (const t of types) { const m = fleet.models.get(t)!.meta; if (x + m.width > 44) { x = 0; row++; } put(t, x + m.width / 2 - 22, row * 17, 200, 5 + x * 13 + row, 0); x += m.width + 1.3; }
  }
  return draws;
}
