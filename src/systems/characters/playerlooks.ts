// Who comes home for the summer: ready-made looks for the player. The first one is the player system's default.
import type { PlayerLook, Wear } from './api';

const w = (part: string, color?: number, color2?: number, pattern?: Wear['pattern']): Wear => ({ part, color, color2, pattern });
const extra = ['idleLook', 'eatSeeds', 'takePhoto', 'idleAkimbo'];

export const PLAYER_LOOKS: readonly PlayerLook[] = [
  { id: 'telnyashka', label: { ru: 'В тельняшке', uk: 'У тільняшці', en: 'The sailor’s shirt' },
    spec: { archetype: 'telnyashka', sex: 'm', age: 'adult', height: 1.8, shape: { fat: 0.08, belly: 0.05, muscle: 0.5, bust: 0.3, hips: 0.2 }, skin: 0xc99a78, hair: 0x33241c, props: [],
      wear: [w('hair_side'), w('sailor_long', 0xece6dc, 0x27344c, 'sailor'), w('jeans', 0x465f80, 0xb8c6da, 'denim'), w('trainers', 0xece6dc, 0xd8d1c4), w('socks', 0xece6dc)],
      style: { idle: 'idlePockets', walk: 'walk', run: 'run', extra } } },
  { id: 'sundress', label: { ru: 'В сарафане', uk: 'У сарафані', en: 'The summer dress' },
    spec: { archetype: 'woman', sex: 'f', age: 'adult', height: 1.68, shape: { fat: 0.05, belly: 0, muscle: 0.2, bust: 0.3, hips: 0.3 }, skin: 0xd9a582, hair: 0x57402b, props: [],
      wear: [w('hair_ponytail'), w('sundress', 0x5d7f86, 0xe9d9c4, 'floral'), w('trainers', 0xece6dc, 0xd8d1c4), w('socks', 0xece6dc)],
      style: { idle: 'idleLook', walk: 'walkFem', run: 'run', extra } } },
  { id: 'madam', label: { ru: 'Мадам с Молдаванки', uk: 'Мадам з Молдаванки', en: 'Madam from Moldavanka' },
    spec: { archetype: 'woman', sex: 'f', age: 'adult', height: 1.62, shape: { fat: 0.4, belly: 0.3, muscle: 0.1, bust: 0.6, hips: 0.6 }, skin: 0xcf9872, hair: 0x7a3b2a, props: [],
      wear: [w('hair_perm'), w('blouse_tucked', 0xe6d6b8, 0xb65a55, 'floral'), w('trousers', 0x27344c, 0x27344c), w('sandals', 0x6a4a35, 0x44302a), w('sunglasses', 0x232327)],
      style: { idle: 'idleAkimbo', walk: 'walk', run: 'jog', extra } } },
  { id: 'captain', label: { ru: 'Дядя Жора', uk: 'Дядя Жора', en: 'Uncle Zhora' },
    spec: { archetype: 'uncle', sex: 'm', age: 'adult', height: 1.74, shape: { fat: 0.25, belly: 0.45, muscle: 0.3, bust: 0.3, hips: 0.2 }, skin: 0xb87d58, hair: 0xc9c5bd, props: [],
      wear: [w('hair_short'), w('hair_moustache'), w('panama', 0xe4d8bf, 0x6a4a35), w('shirt', 0xe6e4dc, 0x55749a, 'gingham'), w('linen', 0xc9b48c, 0xc9b48c), w('sandals', 0x6a4a35, 0x44302a)],
      style: { idle: 'idlePockets', walk: 'walkStroll', run: 'jog', extra } } },
];
