// Hand-placed vignettes. World metres; heading = the way the scene faces. The runtime moves each to free ground within `snap` metres.
import type { Site } from './scenes';
const S = (id: string, kind: string, x: number, z: number, h: number, o: Partial<Site> = {}): Site => ({ id, kind, x, z, h, snap: 8, ...o });
export const HAND: Site[] = [
  // Deribasivska and the City Garden
  S('klezmer', 'klezmer', -415, 461, 350, { snap: 12 }), S('sou2', 'souvenirs', -395, 392, 170), S('sou3', 'souvenirs', -360, 390, 175), S('pol1', 'patrol', -585, 410, 100), S('tour1', 'tour', -500, 372, 0), S('gui1', 'guitar', -620, 412, 170),
  // Soborna square: chess and the football parliament
 S('phvo', 'photo', -721, 440, 180), S('kid1', 'kidsball', -700, 500, 0, { snap: 14 }),
  // Duke, Boulevard, stairs, Opera, colonnade, bridge
  S('wedduke', 'wedding', 6, 4, 60, { hours: [[11, 15.5]], snap: 10 }), S('phduke', 'photo', 18, -16, 220, { snap: 8 }), S('hatch', 'hatch', 27, 5, 305), S('tourduke', 'tour', 5, -20, 190, { snap: 10 }), S('phst1', 'photo', 34, -30, 230, { snap: 8 }), S('phst2', 'photo', 100, -86, 230, { snap: 10 }), S('accbul', 'accordion', 107, 78, 200, { snap: 8, hours: [[10, 20]] }), S('chbul', 'chess', 150, 118, 50), S('polbul', 'patrol', 60, 40, 200), S('soubul', 'souvenirs', -40, -52, 210),
  S('vioop', 'violin', -8, 328, 200, { snap: 8 }), S('wedop', 'wedding', 10, 345, 180, { hours: [[15.5, 19.5]], snap: 12 }), S('phop', 'photo', 25, 350, 180, { snap: 10 }), S('phop2', 'photo', -30, 335, 160, { snap: 10 }), S('tourop', 'tour', 40, 338, 330, { snap: 10 }),
  S('wedcol', 'wedding', -180, -292, 135, { hours: [[12, 19]], snap: 10 }), S('phcol', 'photo', -192, -290, 130, { snap: 8 }), S('lov1', 'lovers', -262, -255, 40, { snap: 5 }), S('lov2', 'lovers', -300, -292, 40, { snap: 5 }), S('phbr', 'photo', -285, -276, 220, { snap: 5 }), S('chph', 'photo', -455, -290, 180, { snap: 12 }),
  // market street life, book market
  S('book1', 'bookseller', -470, 1130, 90, { snap: 12 }), S('book2', 'bookseller', -466, 1150, 90, { snap: 12 }),
  // station
 S('polvok', 'patrol', -28, 2243, 6, { drive: true }), S('accvok', 'accordion', -14, 2242, 6, { snap: 10, drive: true }),
  // Moldavanka
  S('accmol', 'accordion', -1843, 1334, 0, { snap: 12, hours: [[10, 21]] }),
  // sea
  S('guilan', 'guitar', 1812, 1334, 90, { snap: 10, hours: [[20, 26]] }), S('phlan', 'photo', 1822, 1410, 270, { snap: 8 }), S('pollan', 'patrol', 1700, 1300, 90, { snap: 12 }), S('dance1', 'dance', 2050, 6580, 90, { snap: 25 }), S('dance2', 'dance', 1975, 6640, 90, { snap: 25 }), S('pharc', 'photo', 1900, 6500, 90, { snap: 15 }),
  S('sail', 'patrol', 390, -290, 40, { snap: 12 }),
];
