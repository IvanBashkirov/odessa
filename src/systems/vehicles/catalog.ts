// Facts about every type: names, dynamics, where it lives, what colours it comes in. Dimensions/seats/doors come from the model meta.
import type { VehicleClass } from './api';

export interface TypeSpec {
  cls: VehicleClass; name: { uk: string; ru: string; en: string }; mass: number; topSpeed: number; accel: number;
  /** 0 soft … 1 stiff; steering lock deg */
  stiff: number; lock: number; grip: number; drive: 'f' | 'r' | 'a';
  weights: Record<string, number>; colors: [string, number][]; paint2?: string; parkable?: boolean; traffic?: boolean; rail?: boolean;
}
const C = {
  soviet: [['#e9e4d6', 4], ['#d9ccab', 3], ['#4b2338', 2], ['#5f7350', 2], ['#7fa7c4', 2], ['#a8322a', 2], ['#23406b', 1.5], ['#c98a2e', .8], ['#3c5a45', 1], ['#7b1f20', 1.4], ['#d6b56a', .7]],
  volga: [['#e8e2d2', 2], ['#8fb0b4', 2], ['#22262a', 2], ['#6f8a74', 1.4], ['#7d2f2b', 1], ['#c4b48e', 1]],
  nineties: [['#e6e6e0', 3], ['#8d9298', 3], ['#1f3557', 2], ['#6b1d22', 2], ['#23402f', 2], ['#4a2440', 1.4], ['#b3322a', 1.5], ['#5d7d9c', 1]],
  modern: [['#e9e9e6', 4], ['#9ea3a8', 4], ['#6c7176', 3], ['#17181b', 4], ['#1e3a63', 1.4], ['#7a1e21', 1.2], ['#b9ad98', 1], ['#45505a', 1.4]],
  black: [['#121316', 6], ['#e8e8e4', 2.5], ['#33373c', 2], ['#2a2f2a', .8]],
  white: [['#e9e8e3', 1]],
  city: [['#c8372d', 2], ['#e8e6de', 2.4], ['#7fb0c9', 1.6], ['#d9b23a', 1.4], ['#8c9499', 2], ['#6e9a6a', 1]],
  truck: [['#5b7f8f', 2], ['#6d7f56', 2], ['#4f8a9a', 1.5], ['#c9c2ad', 1]],
} as Record<string, [string, number][]>;
const N = (uk: string, ru: string, en: string) => ({ uk, ru, en });
// weights by district kind
const W = (historic_center: number, moldavanka: number, khr: number, priv: number, resort: number, modern: number, ind = khr) =>
  ({ default: khr, historic_center, moldavanka, old_suburb: moldavanka, stalinist: (historic_center + khr) / 2, khrushchyovka: khr, panel: khr, private: priv, resort, port: ind, industrial: ind, modern, park: khr, village: priv, beach: resort });

export const CATALOG: Record<string, TypeSpec> = {
  zhiguli: { cls: 'car', name: N('«Жигулі»', '«Жигули»', 'Zhiguli “Kopeyka”'), mass: 960, topSpeed: 140, accel: 9, stiff: .15, lock: 36, grip: .78, drive: 'r', weights: W(2.6, 9.5, 9, 11, 1.8, 1.4), colors: C.soviet, parkable: true, traffic: true },
  zhiguli_estate: { cls: 'car', name: N('«Жигулі»-універсал', '«Жигули»-универсал', 'Zhiguli estate'), mass: 1010, topSpeed: 135, accel: 10, stiff: .15, lock: 36, grip: .77, drive: 'r', weights: W(1.5, 7, 7, 9, 1, .7), colors: C.soviet, parkable: true, traffic: true },
  zhiguli_lux: { cls: 'car', name: N('«Шістка»', '«Шестёрка»', 'Zhiguli “Six”'), mass: 1030, topSpeed: 145, accel: 8.5, stiff: .17, lock: 36, grip: .78, drive: 'r', weights: W(2, 8, 8, 9, 1, .8), colors: C.soviet, parkable: true, traffic: true },
  volga: { cls: 'car', name: N('Стара «Волга»', 'Старая «Волга»', 'Old Volga'), mass: 1460, topSpeed: 125, accel: 14, stiff: .05, lock: 33, grip: .72, drive: 'r', weights: W(.7, .8, .3, .6, .4, .1), colors: C.volga, parkable: true, traffic: false },
  zaporozhets: { cls: 'car', name: N('«Запорожець»', '«Запорожец»', 'Zaporozhets'), mass: 840, topSpeed: 112, accel: 16, stiff: .1, lock: 36, grip: .72, drive: 'r', weights: W(.4, 2.2, 1.6, 3, .2, .1), colors: C.soviet, parkable: true, traffic: false },
  moskvich: { cls: 'car', name: N('«Москвич»', '«Москвич»', 'Moskvich'), mass: 1045, topSpeed: 138, accel: 10, stiff: .14, lock: 35, grip: .77, drive: 'r', weights: W(1, 5, 4.5, 6, .5, .3), colors: C.soviet, parkable: true, traffic: true },
  slavuta: { cls: 'car', name: N('«Славута»', '«Славута»', 'Slavuta'), mass: 790, topSpeed: 148, accel: 9, stiff: .28, lock: 36, grip: .81, drive: 'f', weights: W(2.5, 8, 8.5, 8, 1.5, 1.5), colors: C.nineties, parkable: true, traffic: true },
  samara: { cls: 'car', name: N('«Вісімка»', '«Восьмёрка»', '“Vosmyorka”'), mass: 920, topSpeed: 152, accel: 8, stiff: .3, lock: 35, grip: .82, drive: 'f', weights: W(2, 7, 8, 8, 1.4, 1.2), colors: C.nineties, parkable: true, traffic: true },
  lanos: { cls: 'car', name: N('«Ланос»', '«Ланос»', 'Lanos'), mass: 1070, topSpeed: 165, accel: 7, stiff: .35, lock: 36, grip: .85, drive: 'f', weights: W(7.5, 11, 11, 9, 6.5, 6), colors: C.nineties, parkable: true, traffic: true },
  lanos_hatch: { cls: 'car', name: N('«Ланос» хетчбек', '«Ланос» хэтчбек', 'Lanos hatchback'), mass: 1040, topSpeed: 165, accel: 7, stiff: .35, lock: 36, grip: .85, drive: 'f', weights: W(4, 6, 6, 5, 4, 4), colors: C.nineties, parkable: true, traffic: true },
  saloon: { cls: 'car', name: N('Німецький седан', 'Немецкий седан', 'German-type saloon'), mass: 1450, topSpeed: 200, accel: 5.4, stiff: .5, lock: 36, grip: .92, drive: 'r', weights: W(14, 9, 9, 8, 13, 12), colors: C.modern, parkable: true, traffic: true },
  estate: { cls: 'car', name: N('Німецький універсал', 'Немецкий универсал', 'German-type estate'), mass: 1520, topSpeed: 190, accel: 5.8, stiff: .48, lock: 36, grip: .91, drive: 'f', weights: W(8, 8, 8, 8, 7, 7), colors: C.modern, parkable: true, traffic: true },
  crossover: { cls: 'car', name: N('Кросовер', 'Кроссовер', 'Modern crossover'), mass: 1600, topSpeed: 185, accel: 6, stiff: .42, lock: 36, grip: .9, drive: 'a', weights: W(15, 5, 7, 7, 17, 20), colors: C.modern, parkable: true, traffic: true },
  suv: { cls: 'car', name: N('Великий позашляховик', 'Большой джип', 'Big SUV'), mass: 2350, topSpeed: 190, accel: 6, stiff: .3, lock: 34, grip: .86, drive: 'a', weights: W(9, 1.6, 2, 3, 13, 10), colors: C.black, parkable: true, traffic: true },
  citycar: { cls: 'car', name: N('Малолітражка', 'Малолитражка', 'Small city car'), mass: 880, topSpeed: 150, accel: 8, stiff: .35, lock: 38, grip: .83, drive: 'f', weights: W(8, 5, 6, 4, 7, 7), colors: C.city, parkable: true, traffic: true },
  hybrid: { cls: 'car', name: N('Гібрид', 'Гибрид', 'Hybrid hatchback'), mass: 1400, topSpeed: 175, accel: 6.8, stiff: .42, lock: 36, grip: .88, drive: 'f', weights: W(5, 2, 3, 2, 5, 6), colors: C.modern, parkable: true, traffic: true },
  hybrid_police: { cls: 'service', name: N('Патрульна поліція', 'Патрульная полиция', 'Patrol police'), mass: 1450, topSpeed: 185, accel: 6, stiff: .5, lock: 36, grip: .92, drive: 'f', weights: { default: .35 }, colors: [['#eceeef', 1]], traffic: true },
  pickup: { cls: 'car', name: N('Пікап', 'Пикап', 'Pickup'), mass: 1950, topSpeed: 170, accel: 7.5, stiff: .3, lock: 34, grip: .84, drive: 'a', weights: W(1, 1.2, 1.2, 2.5, 1.6, 1.4, 3), colors: C.modern, parkable: true, traffic: true },
  van: { cls: 'van', name: N('Фургон', 'Фургон', 'Panel van'), mass: 2100, topSpeed: 150, accel: 10, stiff: .3, lock: 38, grip: .8, drive: 'r', weights: W(3.5, 4.5, 3.5, 4, 3, 3, 9), colors: C.white, parkable: true, traffic: true },
  gazelle: { cls: 'truck', name: N('«Газель»', '«Газель»', 'Gazelle'), mass: 2300, topSpeed: 115, accel: 14, stiff: .2, lock: 36, grip: .76, drive: 'r', weights: W(1.6, 2.8, 2, 2, 1, 1, 6), colors: [['#e9e8e3', 4], ['#5b86a0', 1.6], ['#6d7f56', .7]], paint2: '#8d8f88', parkable: true, traffic: true },
  loaf: { cls: 'van', name: N('«Буханка»', '«Буханка»', '“Bukhanka” van'), mass: 1850, topSpeed: 105, accel: 18, stiff: .1, lock: 31, grip: .7, drive: 'a', weights: W(.3, 1.2, 1, 2.2, .3, .1, 2.4), colors: [['#6f7f58', 3], ['#8b9296', 2], ['#5f7f93', 1]], parkable: true, traffic: true },
  loaf_gas: { cls: 'service', name: N('Аварійна газу', 'Аварийная газа', 'Gas emergency van'), mass: 1900, topSpeed: 105, accel: 18, stiff: .1, lock: 31, grip: .7, drive: 'a', weights: { default: .15 }, colors: [['#e3b22c', 1]], traffic: true },
  ambulance: { cls: 'service', name: N('Швидка допомога', 'Скорая помощь', 'Ambulance'), mass: 2700, topSpeed: 150, accel: 10, stiff: .3, lock: 38, grip: .8, drive: 'r', weights: { default: .2 }, colors: [['#efefeb', 1]], traffic: true },
  flatbed: { cls: 'truck', name: N('Бортова вантажівка', 'Бортовой грузовик', 'Old flatbed truck'), mass: 3400, topSpeed: 88, accel: 24, stiff: .1, lock: 34, grip: .7, drive: 'r', weights: W(.2, .8, .5, 1, .2, .3, 6), colors: C.truck, paint2: '#cfc8b4', parkable: true, traffic: true },
  tipper: { cls: 'truck', name: N('Самоскид', 'Самосвал', 'Tipper'), mass: 5800, topSpeed: 80, accel: 30, stiff: .15, lock: 34, grip: .7, drive: 'r', weights: W(.1, .3, .3, .4, .3, 1.2, 5), colors: [['#4d7f94', 2], ['#c5bfa9', 1], ['#c9762c', 1]], paint2: '#8a8d86', parkable: false, traffic: true },
  garbage: { cls: 'truck', name: N('Сміттєвоз', 'Мусоровоз', 'Garbage truck'), mass: 9500, topSpeed: 80, accel: 30, stiff: .2, lock: 36, grip: .72, drive: 'r', weights: { default: .35 }, colors: [['#e8e6df', 1]], paint2: '#4c8a4a', traffic: true },
  fire: { cls: 'truck', name: N('Пожежна машина', 'Пожарная машина', 'Fire engine'), mass: 9800, topSpeed: 90, accel: 26, stiff: .2, lock: 34, grip: .74, drive: 'r', weights: { default: .05 }, colors: [['#b3201b', 1]], paint2: '#efece2', traffic: true },
  marshrutka: { cls: 'marshrutka', name: N('Маршрутка', 'Маршрутка', 'Yellow marshrutka'), mass: 5200, topSpeed: 95, accel: 17, stiff: .2, lock: 40, grip: .76, drive: 'r', weights: { default: 0 }, colors: [['#e5b52a', 5], ['#e9e7df', 1.4]], traffic: true },
  minibus: { cls: 'marshrutka', name: N('Маршрутка-бус', 'Маршрутка-бус', 'Van-type marshrutka'), mass: 2600, topSpeed: 140, accel: 11, stiff: .28, lock: 38, grip: .8, drive: 'r', weights: W(.6, 1, .9, .8, 1.2, .6), colors: [['#ecebe6', 5], ['#e2b335', 1]], parkable: true, traffic: true },
  citybus: { cls: 'bus', name: N('Автобус', 'Автобус', 'City bus'), mass: 11000, topSpeed: 80, accel: 20, stiff: .3, lock: 46, grip: .78, drive: 'r', weights: { default: 0 }, colors: [['#eceae2', 1]], paint2: '#2f6fb5', traffic: true },
  trolleybus: { cls: 'trolleybus', name: N('Тролейбус', 'Троллейбус', 'Trolleybus'), mass: 10800, topSpeed: 65, accel: 13, stiff: .3, lock: 46, grip: .78, drive: 'r', weights: { default: 0 }, colors: [['#2f66ad', 3], ['#a9342b', 1]], paint2: '#efece0', traffic: true },
  tram_t3: { cls: 'tram', name: N('Трамвай Т3', 'Трамвай Т3', 'Tatra T3 tram'), mass: 16000, topSpeed: 65, accel: 12, stiff: .3, lock: 0, grip: 1, drive: 'a', weights: { default: 0 }, colors: [['#b0302a', 1]], paint2: '#ede3c8', rail: true, traffic: true },
  tram_modern: { cls: 'tram', name: N('Трамвай «Одіссей»', 'Трамвай «Одиссей»', 'Low-floor tram'), mass: 21000, topSpeed: 70, accel: 10, stiff: .5, lock: 0, grip: 1, drive: 'a', weights: { default: 0 }, colors: [['#f0f1ef', 1]], paint2: '#1f55a8', rail: true, traffic: true },
  scooter: { cls: 'scooter', name: N('Скутер', 'Скутер', 'Scooter'), mass: 110, topSpeed: 72, accel: 9, stiff: .5, lock: 42, grip: .85, drive: 'r', weights: W(2, 1.4, 1, 1.2, 3, 1.4), colors: [['#a92a26', 2], ['#e8e6dd', 2], ['#8fc0b8', 1.6], ['#1d1f22', 2], ['#d8a632', 1]], parkable: true, traffic: true },
  bicycle: { cls: 'bicycle', name: N('Велосипед', 'Велосипед', 'Bicycle'), mass: 14, topSpeed: 28, accel: 9, stiff: .8, lock: 45, grip: .8, drive: 'r', weights: { default: 0 }, colors: [['#25507c', 1], ['#7c2320', 1], ['#1c1e20', 1], ['#3f6b48', 1]], traffic: true },
  kickscooter: { cls: 'kickscooter', name: N('Електросамокат', 'Электросамокат', 'Electric kick-scooter'), mass: 20, topSpeed: 25, accel: 6, stiff: .8, lock: 45, grip: .8, drive: 'r', weights: { default: 0 }, colors: [['#2e8a57', 2], ['#e0a92a', 1], ['#1c1e20', 1]], traffic: true },
  carriage: { cls: 'carriage', name: N('Карета', 'Карета', 'Horse carriage'), mass: 700, topSpeed: 16, accel: 40, stiff: .1, lock: 40, grip: .7, drive: 'f', weights: { default: 0 }, colors: [['#5a1c22', 2], ['#17181a', 1]], traffic: false },
  covered: { cls: 'car', name: N('Під чохлом', 'Под чехлом', 'Car under a cover'), mass: 1000, topSpeed: 0, accel: 99, stiff: .1, lock: 0, grip: .7, drive: 'r', weights: W(.7, 1.6, 1.8, 1.5, .4, .4), colors: [['#8f959a', 3], ['#6f7a72', 1.4], ['#7d8590', 1.4], ['#9a8f78', 1]], parkable: true, traffic: false },
};
