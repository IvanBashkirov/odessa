import type { GameContext } from '@/core/api';
import type { Lang, PlaceNames } from './api';
type Row = [en: string, uk: string, ru: string];
const T: Record<string, Row> = {
  start: ['Walk out into the city', 'Вийти в місто', 'Выйти в город'],
  resume: ['Back to the city', 'Назад у місто', 'Вернуться в город'],
  findAddress: ['Find an address', 'Знайти адресу', 'Найти адрес'],
  map: ['Map', 'Мапа', 'Карта'],
  mapTitle: ['Plan of Odesa', 'План Одеси', 'План Одессы'],
  settings: ['Settings', 'Налаштування', 'Настройки'],
  controls: ['How to get around', 'Як тут ходять', 'Как тут ходят'],
  stuck: ['I’m stuck', 'Я застряг', 'Я застрял'],
  whoToday: ['Today you are', 'Сьогодні ви', 'Сегодня вы'],
  l_move: ['walk around', 'пройтися', 'пройтись'], l_look: ['click, then look around; dragging works too', 'клацніть і роздивляйтеся; можна й тягнути', 'щёлкните и смотрите по сторонам; можно и тянуть'],
  l_talk: ['talk, buy, sit down', 'поговорити, купити, присісти', 'поговорить, купить, присесть'], l_notebook: ['your notebook: what is nearby', 'ваш записник: що поруч', 'ваша записная книжка: что рядом'],
  qualityTold: ['Picture set to {q} for this machine. You can change it in Settings (Esc).', 'Якість картинки для цього комп’ютера: {q}. Змінити можна в налаштуваннях (Esc).', 'Качество картинки для этого компьютера: {q}. Поменять можно в настройках (Esc).'],
  frameMeter: ['Show frame time', 'Показувати час кадру', 'Показывать время кадра'],
  gFoot: ['On foot', 'Пішки', 'Пешком'], gWheel: ['At the wheel', 'За кермом', 'За рулём'], gAny: ['Any time', 'Будь-коли', 'В любой момент'],
  cZoom: ['Step back, come closer', 'Далі, ближче', 'Дальше, ближе'], kWheel: ['Wheel, pinch', 'Коліщатко', 'Колесо'], kLook: ['Mouse, two fingers', 'Миша, два пальці', 'Мышь, два пальца'], cClimb: ['Jump, climb', 'Стрибнути, залізти', 'Прыгнуть, залезть'], cTalk: ['Talk, buy, sit', 'Говорити, купити, сісти', 'Говорить, купить, сесть'], cGreet: ['Wave', 'Помахати', 'Помахать'], cAuto: ['Keep walking', 'Іти самому', 'Идти самому'], cDrive: ['Drive', 'Їхати', 'Ехать'], cBack: ['Look back', 'Озирнутися', 'Оглянуться'], cEyes: ['Through your own eyes', 'Своїми очима', 'Своими глазами'], pause: ['Pause', 'Пауза', 'Пауза'],
  credits: ['Credits', 'Подяки', 'Благодарности'],
  notebook: ['Notebook', 'Записник', 'Записная книжка'],
  photo: ['Photo mode', 'Фоторежим', 'Фоторежим'],
  toTitle: ['Title screen', 'Титульний екран', 'Титульный экран'],
  tagline: ['a city by the sea, late August', 'місто біля моря, кінець серпня', 'город у моря, конец августа'],
  loading: ['The city is waking up', 'Місто прокидається', 'Город просыпается'],
  loaded: ['The city is ready', 'Місто готове', 'Город готов'],
  back: ['Back', 'Назад', 'Назад'],
  close: ['Close', 'Закрити', 'Закрыть'],
  // search
  searchPh: ['Street and house number', 'Вулиця та номер будинку', 'Улица и номер дома'],
  searchLead: ['Any spelling works. So do the old street names.', 'Можна як завгодно, і старі назви теж.', 'Можно как угодно, и старые названия тоже.'],
  searchTry: ['For example', 'Наприклад', 'Например'],
  searchLoading: ['Opening the address book…', 'Відкриваємо адресну книгу…', 'Открываем адресную книгу…'],
  searchNone: ['Nothing by that name. Try only the street, or an older name for it.', 'Нічого не знайшли. Спробуйте лише вулицю або стару назву.', 'Ничего не нашлось. Попробуйте только улицу или старое название.'],
  searchMissing: ['The address book is not here yet. Run the search pipeline and reload.', 'Адресної книги ще немає. Запустіть збірку пошуку.', 'Адресной книги ещё нет. Запустите сборку поиска.'],
  recent: ['Where you have been', 'Де ви вже були', 'Где вы уже были'],
  formerly: ['formerly', 'раніше', 'раньше'],
  houses: ['houses', 'будинків', 'домов'],
  nearestNo: ['No. {q} is not on the map. Nearest is {n}.', '№ {q} на мапі немає. Найближчий — {n}.', '№ {q} на карте нет. Ближайший — {n}.'],
  addHouse: ['add a house number', 'додайте номер будинку', 'добавьте номер дома'],
  goThere: ['Go there', 'Туди', 'Туда'],
  showOnMap: ['Show on the map', 'Показати на мапі', 'Показать на карте'],
  youAreHere: ['You are here', 'Ви тут', 'Вы здесь'],
  // map
  waypoint: ['Set a waypoint', 'Поставити мітку', 'Поставить метку'],
  clearWaypoint: ['Remove the waypoint', 'Прибрати мітку', 'Убрать метку'],
  travel: ['Go there now', 'Перенестися сюди', 'Перенестись сюда'],
  legend: ['Legend', 'Умовні позначення', 'Условные обозначения'],
  lgTram: ['Tram line', 'Трамвай', 'Трамвай'],
  lgRail: ['Railway', 'Залізниця', 'Железная дорога'],
  lgPark: ['Parks and gardens', 'Парки та сади', 'Парки и сады'],
  lgBeach: ['Beach', 'Пляж', 'Пляж'],
  lgWater: ['Sea and limans', 'Море й лимани', 'Море и лиманы'],
  lgSight: ['Landmark', 'Визначне місце', 'Достопримечательность'],
  lgRoute: ['Your route', 'Ваш маршрут', 'Ваш маршрут'],
  lgBuilding: ['Buildings', 'Будинки', 'Дома'],
  centerMe: ['Find me', 'Де я', 'Где я'],
  arrived: ['You have arrived', 'Ви на місці', 'Вы на месте'],
  mapHelp: ['Drag to move, scroll to zoom, click for a waypoint', 'Тягніть, щоб рухати; коліщатко — масштаб; клік — мітка', 'Тяните, чтобы двигать; колесо — масштаб; клик — метка'],
  // settings
  quality: ['Picture quality', 'Якість картинки', 'Качество картинки'],
  low: ['Low', 'Низька', 'Низкое'], medium: ['Medium', 'Середня', 'Среднее'], high: ['High', 'Висока', 'Высокое'], ultra: ['Ultra', 'Ультра', 'Ультра'],
  viewScale: ['View distance', 'Дальність огляду', 'Дальность обзора'],
  density: ['People, cars and clutter', 'Люди, машини, дрібниці', 'Люди, машины, мелочи'],
  language: ['Language', 'Мова', 'Язык'],
  timeOfDay: ['Time of day', 'Час доби', 'Время суток'],
  timeSpeed: ['How fast time passes', 'Швидкість часу', 'Скорость времени'],
  frozen: ['stands still', 'зупинено', 'стоит'],
  realtime: ['real time', 'реальний час', 'реальное время'],
  dayIn: ['a day in {m} min', 'доба за {m} хв', 'сутки за {m} мин'],
  weather: ['Weather', 'Погода', 'Погода'],
  clear: ['Clear', 'Ясно', 'Ясно'], hazy: ['Haze', 'Серпанок', 'Дымка'], cloudy: ['Cloudy', 'Хмарно', 'Облачно'], overcast: ['Overcast', 'Похмуро', 'Пасмурно'], rain: ['Rain', 'Дощ', 'Дождь'], fog: ['Sea fog', 'Туман з моря', 'Туман с моря'], storm: ['Storm', 'Гроза', 'Гроза'],
  secPicture: ['Picture', 'Картинка', 'Картинка'], secSky: ['Sky', 'Небо', 'Небо'], secSound: ['Sound', 'Звук', 'Звук'], secCamera: ['Camera', 'Камера', 'Камера'],
  volMaster: ['Everything', 'Загальна', 'Общая'], volMusic: ['Music and radio', 'Музика та радіо', 'Музыка и радио'], volAmbience: ['Sea and city', 'Море й місто', 'Море и город'], volEffects: ['Steps and engines', 'Кроки й мотори', 'Шаги и моторы'], volVoices: ['Voices', 'Голоси', 'Голоса'],
  sensitivity: ['Look speed', 'Швидкість погляду', 'Скорость взгляда'], invertY: ['Invert up and down', 'Інвертувати вгору-вниз', 'Инвертировать верх-низ'], fov: ['Field of view', 'Кут огляду', 'Угол обзора'],
  mapRotate: ['Map turns with you', 'Мапа повертається з вами', 'Карта поворачивается с вами'], showHud: ['Show the interface', 'Показувати інтерфейс', 'Показывать интерфейс'],
  on: ['On', 'Так', 'Да'], off: ['Off', 'Ні', 'Нет'],
  // controls
  cMove: ['Walk', 'Іти', 'Идти'], cLook: ['Look around', 'Дивитися', 'Смотреть'], cSprint: ['Run', 'Бігти', 'Бежать'], cJump: ['Jump', 'Стрибнути', 'Прыгнуть'], cInteract: ['Talk, use', 'Говорити, взяти', 'Говорить, взять'], cEnter: ['Get in, get out', 'Сісти, вийти', 'Сесть, выйти'], cCrouch: ['Crouch', 'Присісти', 'Присесть'], cCamera: ['Change camera', 'Змінити камеру', 'Сменить камеру'], cHorn: ['Horn', 'Сигнал', 'Сигнал'], cBrake: ['Handbrake', 'Ручне гальмо', 'Ручник'], cLights: ['Headlights', 'Фари', 'Фары'], cRadio: ['Next station', 'Наступна станція', 'Следующая станция'],
  keyboard: ['Keyboard', 'Клавіатура', 'Клавиатура'], gamepad: ['Gamepad', 'Геймпад', 'Геймпад'], mouse: ['Mouse', 'Миша', 'Мышь'], leftStick: ['Left stick', 'Лівий стік', 'Левый стик'], rightStick: ['Right stick', 'Правий стік', 'Правый стик'], space: ['Space', 'Пробіл', 'Пробел'],
  // photo
  lens: ['Lens', 'Об’єктив', 'Объектив'], roll: ['Tilt', 'Нахил', 'Наклон'], aperture: ['Aperture', 'Діафрагма', 'Диафрагма'], focus: ['Focus', 'Фокус', 'Фокус'], film: ['Film', 'Плівка', 'Плёнка'], frame: ['Postcard frame', 'Рамка листівки', 'Рамка открытки'], hidePlayer: ['Hide yourself', 'Сховати себе', 'Скрыть себя'], save: ['Take the picture', 'Зробити знімок', 'Сделать снимок'], saved: ['Picture saved', 'Знімок збережено', 'Снимок сохранён'],
  fNone: ['As it is', 'Як є', 'Как есть'], fWarm: ['Warm film', 'Тепла плівка', 'Тёплая плёнка'], fPostcard: ['1970s postcard', 'Листівка 1970-х', 'Открытка 1970-х'], fBw: ['Black and white', 'Чорно-біла', 'Чёрно-белая'], fNight: ['Night', 'Нічна', 'Ночная'],
  photoHelp: ['W A S D move, Q E down and up, drag to look, wheel changes the lens, H hides this panel', 'W A S D — рух, Q E — вниз і вгору, тягніть, щоб дивитися, коліщатко — об’єктив, H ховає панель', 'W A S D — движение, Q E — вниз и вверх, тяните, чтобы смотреть, колесо — объектив, H прячет панель'],
  infinity: ['all sharp', 'усе різке', 'всё резко'],
  greeting: ['Greetings from Odesa', 'Привіт з Одеси', 'Привет из Одессы'],
  kmh: ['km/h', 'км/год', 'км/ч'], radioOff: ['Radio off', 'Радіо вимкнено', 'Радио выключено'],
  sea: ['Black Sea', 'Чорне море', 'Чёрное море'],
  m: ['m', 'м', 'м'], km: ['km', 'км', 'км'],
  creditMap: ['Streets, houses, trams and trees come from OpenStreetMap', 'Вулиці, будинки, трамваї та дерева — з OpenStreetMap', 'Улицы, дома, трамваи и деревья — из OpenStreetMap'],
  creditMapBody: ['Map data © OpenStreetMap contributors, available under the Open Database Licence (openstreetmap.org/copyright). Thank you to everyone in Odesa who drew their own street. Terrain heights: Mapzen Terrain Tiles (SRTM, courtesy of NASA and the U.S. Geological Survey; GMTED2010; ETOPO1, NOAA).', 'Дані мапи © учасники OpenStreetMap, ліцензія Open Database Licence (openstreetmap.org/copyright). Дякуємо всім одеситам, які намалювали свою вулицю. Висоти рельєфу: Mapzen Terrain Tiles (SRTM — NASA та Геологічна служба США; GMTED2010; ETOPO1, NOAA).', 'Данные карты © участники OpenStreetMap, лицензия Open Database Licence (openstreetmap.org/copyright). Спасибо всем одесситам, которые нарисовали свою улицу. Высоты рельефа: Mapzen Terrain Tiles (SRTM — NASA и Геологическая служба США; GMTED2010; ETOPO1, NOAA).'],
  creditMade: ['Everything else was made in code', 'Усе інше створено в коді', 'Всё остальное сделано в коде'],
  creditMadeBody: ['No photographs, no downloaded models. Built with three.js. Typefaces: PT Sans and PT Serif by ParaType, Playfair Display by Claus Eggers Sørensen, Lobster by Impallari Type.', 'Без фотографій і чужих моделей. Зроблено на three.js. Шрифти: PT Sans і PT Serif (ParaType), Playfair Display (Клаус Еггерс Сьоренсен), Lobster (Impallari Type).', 'Без фотографий и чужих моделей. Сделано на three.js. Шрифты: PT Sans и PT Serif (ParaType), Playfair Display (Клаус Эггерс Сёренсен), Lobster (Impallari Type).'],
  creditFor: ['For everyone who left, and still knows the way home', 'Для всіх, хто поїхав і досі пам’ятає дорогу додому', 'Для всех, кто уехал и до сих пор помнит дорогу домой'],
};
let ctxRef: GameContext | null = null;
export function bindI18n(ctx: GameContext) { ctxRef = ctx; }
export function lang(): Lang { return (ctxRef?.settings.lang as Lang) ?? 'en'; }
export function t(key: string, vars?: Record<string, string | number>): string {
  const r = T[key];
  let s = r ? r[lang() === 'en' ? 0 : lang() === 'uk' ? 1 : 2] : key;
  if (vars) for (const k in vars) s = s.replace(`{${k}}`, String(vars[k]));
  return s;
}
/** The name on the real sign first; the gloss / the name people grew up with second. */
export function placeNames(n: PlaceNames): { title: string; sub: string } {
  const title = n.uk || n.ru || n.en || '';
  const l = lang();
  const parts: string[] = [];
  if (l === 'en' && n.en && n.en !== title) parts.push(n.en);
  if (l === 'ru' && n.ru && n.ru !== title) parts.push(n.ru);
  if (n.old && n.old !== title && n.old !== n.ru) parts.push(`${t('formerly')} ${n.old}`);
  return { title, sub: parts.join(', ') };
}
