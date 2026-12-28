// Registry: FAMILIES entry -> builder.
import type { Family } from '../format';
import type { Cx } from './types';
import { plates } from '../kit/facade';
import { historic } from './historic';
import { moldavanka } from './moldavanka';
import { brickBlock, khrushchyovka, panel, sanatorium } from './soviet';
import { stalinka } from './stalinka';
import { house } from './house';
import { modernTower } from './modern';
import { chimney, church, garage, greenhouse, industrial, kiosk, office, publicSoviet, retailBox, canopy, ruin, service, shed, tank, warehouse } from './misc';

import { grandstand, mosque, prayerHouse, sportsHall, stadium, synagogue, trainStation } from './civic';

const MAP: Record<Family, (cx: Cx) => void> = {
  historic, moldavanka, stalinka, khrushchyovka, panel9: panel, panel16: panel, brick_block: brickBlock, modern_tower: modernTower, private_house: house, dacha: house,
  garage, industrial, warehouse, port_shed: warehouse, kiosk, retail_box: retailBox, public_soviet: publicSoviet, church, sanatorium, shed, roof: canopy, service, tank, greenhouse, ruin, chimney, office,
  stadium, grandstand, sports_hall: sportsHall, prayer_house: prayerHouse, synagogue, mosque, train_station: trainStation,
};
export function builderFor(f: Family) { const b = MAP[f] ?? historic; return (cx: Cx, street?: string) => { b(cx); plates(cx, street); }; }
