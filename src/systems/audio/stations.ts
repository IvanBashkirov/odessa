export interface Station { id: string; name: string; freq: string; blurb: string; piece: string; run: number }
export const STATIONS: Station[] = [
  { id: 'boulevard', name: 'Радіо Приморський бульвар', freq: '101.4 FM', blurb: 'Лёгкий джаз для лёгких людей', piece: 'boulevard', run: 24 },
  { id: 'khvylia', name: 'Хвиля-87', freq: '104.7 FM', blurb: 'Синтезаторы, как на танцах в санатории', piece: 'khvylia', run: 16 },
  { id: 'gambrinus', name: 'Радіо Гамбрінус', freq: '666 AM', blurb: 'Фокстроты со старых пластинок', piece: 'gambrinus', run: 8 },
  { id: 'lanzheron', name: 'Ланжерон FM', freq: '92.2 FM', blurb: 'Музыка, под которую сохнет полотенце', piece: 'lanzheron', run: 12 },
  { id: 'privoz', name: 'Радіо Привоз', freq: '87.9 FM', blurb: 'Говорим. Слушаем реже', piece: 'talk', run: 6 },
];
export const IDENT_OF: Record<string, string> = { boulevard: 'boulevard', khvylia: 'khvylia', gambrinus: 'gambrinus', lanzheron: 'lanzheron', privoz: 'privoz' };
