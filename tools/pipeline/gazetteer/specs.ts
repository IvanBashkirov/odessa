// District specs. Rough outlines only — build.ts snaps them to the real street / railway / coast network
// (each street-block face goes to the district that covers most of it), so the final borders run along named streets.
//
// Outline notation: "740.5,488.2 …" = lon 30.7405, lat 46.4882.  EARLIER entries win where outlines overlap.
// `overlay` districts are painted exactly from OSM polygons instead of being snapped.
export type Kind = 'historic_center' | 'moldavanka' | 'old_suburb' | 'stalinist' | 'khrushchyovka' | 'panel' | 'private' | 'resort'
  | 'port' | 'industrial' | 'modern' | 'park' | 'village' | 'beach' | 'water';

export interface Spec {
  id: string; kind: Kind; name: string; nameRu: string; nameEn: string;
  /** rough outline(s) */
  o?: string;
  /** OSM polygons painted exactly: "w123" / "r456" (any raw file) */
  overlay?: string[];
  /** restrict the overlay search by outline: all area polygons with these tags inside `o` */
  overlayTags?: Record<string, string[]>;
  /** admin polygon fallback for villages: relation/way id */
  admin?: string;
  note?: string;
  /** street blocks of this district dominated by 5+ storey housing go to this district instead */
  tall?: string;
}
const D = (id: string, kind: Kind, name: string, nameRu: string, nameEn: string, o: string, extra: Partial<Spec> = {}): Spec =>
  ({ id, kind, name, nameRu, nameEn, o, ...extra });

export const SPECS: Spec[] = [
  // ───────── parks, cemeteries, beaches (exact OSM polygons)
  D('beach_lanzheron', 'beach', 'Пляж Ланжерон', 'Пляж Ланжерон', 'Lanzheron beach', '761,478.5 767,478.5 766,469 761,470', { overlayTags: { natural: ['beach', 'sand'] } }),
  D('beach_vidrada', 'beach', 'Пляжі Відрада та Дельфін', 'Пляжи Отрада и Дельфин', 'Otrada and Delfin beaches', '760,469.5 766.5,469.5 770,456 772,447 767,447 764,458', { overlayTags: { natural: ['beach', 'sand'] } }),
  D('beach_arcadia', 'beach', 'Пляж Аркадія', 'Пляж Аркадия', 'Arcadia beach', '765,436 773,447 773,430 769,420 764,420', { overlayTags: { natural: ['beach', 'sand'] } }),
  D('beach_fontan', 'beach', 'Пляжі Фонтану', 'Пляжи Фонтана', 'Fontan beaches', '750,420 770,420 765,406 757,396 755,374 748,376', { overlayTags: { natural: ['beach', 'sand'] } }),
  D('beach_chornomorka', 'beach', 'Пляж Чорноморка', 'Пляж Черноморка (Люстдорф)', 'Chornomorka (Lustdorf) beach', '676,318 700,350 735,374 737,366 700,336 682,318', { overlayTags: { natural: ['beach', 'sand'] } }),
  D('beach_luzanivka', 'beach', 'Пляж Лузанівка', 'Пляж Лузановка', 'Luzanivka beach', '748,544 760,560 800,562 830,562 830,545', { overlayTags: { natural: ['beach', 'sand'] } }),
  D('park_diukivskyi', 'park', 'Дюківський сад', 'Дюковский сад', "Duke's Garden (Diukivskyi park)", '698,487 709,487 709,479 699,478.5', { overlayTags: { leisure: ['park', 'garden'] } }),
  D('park_peremohy', 'park', 'Дендропарк Перемоги', 'Парк Победы (Дендропарк)', 'Victory arboretum park', '748,451 759,451 759,440 748,440', { overlayTags: { leisure: ['park', 'garden'] } }),
  D('park_horkoho', 'park', 'Парк Марка Твена (кол. Горького)', 'Парк Горького', 'Mark Twain (ex-Gorky) park', '712,432.5 722,432.5 722,426 712,426', { overlayTags: { leisure: ['park', 'garden'] } }),
  D('park_preobrazhenskyi', 'park', 'Преображенський парк і зоопарк', 'Парк Ильича (Старое кладбище) и зоопарк', 'Preobrazhenskyi park and the zoo', '726.8,469 734.5,468.6 734,463 726.8,462.8', { overlayTags: { leisure: ['park', 'garden'], tourism: ['zoo'] } }),
  D('park_kulykove', 'park', 'Куликове поле', 'Куликово поле', 'Kulykove Pole', '740.5,468.6 747,468.6 747,464 740.5,464', { overlayTags: { leisure: ['park', 'garden'] } }),
  D('cemetery_2nd', 'park', 'Другий християнський цвинтар', 'Второе христианское кладбище', 'Second Christian cemetery', '719,455.5 730,455.5 729,441 720,441', { overlayTags: { landuse: ['cemetery'], amenity: ['grave_yard'] } }),
  D('cemetery_slobidka', 'park', 'Слобідський цвинтар', 'Слободское кладбище', 'Slobidka cemetery', '686,503 702,503 702,494 686,494', { overlayTags: { landuse: ['cemetery'] } }),
  D('cemetery_jewish3', 'park', 'Єврейський цвинтар', 'Еврейское кладбище', 'Jewish cemetery (Khimichna)', '664,492 680,492 680,483 664,483', { overlayTags: { landuse: ['cemetery'] } }),
  D('cemetery_west', 'park', 'Західний цвинтар', 'Западное кладбище', 'Western cemetery', '608,506 636,506 636,486 608,486', { overlayTags: { landuse: ['cemetery'] } }),
  D('cemetery_new', 'park', 'Новоміський цвинтар (Таїрове)', 'Новогородское (Таировское) кладбище', 'Novomiske (Tairova) cemetery', '682,400 710,400 710,380 682,380', { overlayTags: { landuse: ['cemetery'] } }),
  D('cemetery_north', 'park', 'Північний цвинтар', 'Северное кладбище', 'Northern cemetery (Ilichanka)', '770,608 790,608 790,596 770,596', { overlayTags: { landuse: ['cemetery'] } }),
  D('park_411_battery', 'park', 'Меморіал 411-ї батареї', 'Мемориал 411-й батареи', '411th Battery memorial park', '715,379 728,379 728,366 715,366', { overlayTags: { leisure: ['park'] } }),
  D('park_luzanivka', 'park', 'Лузанівський парк', 'Лузановский парк', 'Luzanivka park', '748,560 776,560 776,545 748,545', { overlayTags: { leisure: ['park'] } }),

  // ───────── historic centre
  D('prymorskyi_bulvar', 'historic_center', 'Приморський бульвар', 'Приморский бульвар', 'Prymorskyi Boulevard and the Opera', '735.8,485.35 745.2,484.6 747,486 742,490.4 738.5,491.6 737.3,491.3 737.2,488 735.8,487.2'),
  D('viiskovyi_uzviz', 'historic_center', 'Сабанєєв міст і Військовий узвіз', 'Сабанеев мост, Военный спуск, Гоголя', 'Sabaneiev Bridge, Hohol Street, Viiskovyi Descent', '732.9,485.3 735.8,485.3 735.8,487.2 737.2,488 737.4,491.3 733.5,493 729,495.5 725,498 723,497.8 733,488.8'),
  D('deribasivska', 'historic_center', 'Дерибасівська та Соборка', 'Дерибасовская и Соборка', 'Deribasivska and Cathedral Square', '730,484 732.6,486 735.8,485.4 745.4,484.6 744.7,481.4 731,482.2'),
  D('old_town_north', 'historic_center', 'Стара Одеса: Ольгіївська, Торгова, Новий ринок', 'Старая Одесса: Ольгиевская, Торговая, Новый рынок', 'Old Odesa: Olhiivska, Torhova, New Market', '718.4,496.5 720,498 723,497.8 733,488.8 732.8,486 730,484 730.4,483.2 724,479.8 721.3,480 718.4,490'),
  D('old_town_tyraspolska', 'historic_center', 'Стара Одеса: Ніжинська, Тираспольська', 'Старая Одесса: Нежинская, Тираспольская', 'Old Odesa: Nizhynska, Tyraspolska', '731,482.2 731.8,476.5 725.5,476.3 723.6,475.6 721.3,480 724,479.8 730.4,483.2'),
  D('center_oleksandrivskyi', 'historic_center', 'Олександрівський проспект (Українських Героїв)', 'Александровский проспект', 'Oleksandrivskyi Avenue quarter', '731.4,482.1 739.7,481.4 738.4,475.2 731.3,476.2'),
  D('center_kanatna', 'historic_center', 'Канатна, Маразліївська, Польська', 'Канатная, Маразлиевская, Польская', 'Kanatna, Marazliivska, Polska', '739.7,481.4 744.7,481.4 745.4,484.8 747,486 750.9,483.8 749,474.4 738.4,475.2'),
  D('center_arnautski', 'historic_center', 'Арнаутські вулиці', 'Арнаутские', 'The Arnautskas', '731.3,476.2 748.9,474.6 754.6,474.4 753.4,469 744,469 738.6,469.8 731,470.4'),
  D('center_knyzhka', 'historic_center', 'Старопортофранківська, Утьосова, Щіпний', 'Старопортофранковская, Утёсова (Треугольный), Щепной', 'Staroportofrankivska and Utiosova quarter', '723.6,475.8 731.4,476.6 731,470.4 727.4,470.4 727.6,472'),
  D('pryvoz', 'historic_center', 'Привоз', 'Привоз', 'Pryvoz market', '727.4,470.5 738.7,469.7 738.4,468.2 734,468 731,468.7 727.4,467.2'),
  D('vokzal', 'historic_center', 'Вокзал', 'Вокзал', 'Railway station quarter', '738.6,469.8 744,469.3 746.2,468.2 746,464.5 741.4,464.5 740.6,458 739.6,458 739.4,464 734.5,465 738,468'),
  D('vidrada', 'historic_center', 'Відрада', 'Отрада', 'Otrada', '752.6,469.3 759.6,470.2 759.2,460.5 755.6,461.6 752.6,468'),
  D('lanzheron', 'resort', 'Ланжерон', 'Ланжерон', 'Lanzheron', '754.6,474.6 757,478 761.6,476.6 760.5,472 759.6,470 753.3,469.3'),
  D('park_shevchenka', 'park', 'Парк Шевченка', 'Парк Шевченко', 'Shevchenko park', '750.7,484 757,483 764,479 766.3,476 761.6,476.6 757,478 754.7,474.7 749.6,476.8'),
  D('slopes_central', 'park', 'Схили та Траса здоров’я', 'Склоны и Трасса здоровья', 'Coastal slopes and the Health Trail', '761.6,476.6 766.5,476 764,467 764,461 770,455 772,446 771,437 769.5,437 769.6,445 766.3,452 762,458 759,461 759.6,470 760.5,472'),
  D('pyrohivska', 'stalinist', 'Пироговська, проспект Шевченка', 'Пироговская, проспект Шевченко', 'Pyrohivska and Shevchenka Avenue', '741.4,464.6 746,464.5 746.2,468.3 752.7,468.4 755.6,461.6 758,457 750.5,457 743.3,453 740.3,455'),

  // ───────── port
  D('port_oil', 'port', 'Нафтогавань', 'Нефтегавань', 'Oil harbour', '727,517 740,517 740,505 727.4,505.5'),
  D('port_north', 'port', 'Порт: Хлібна гавань, Андросівський мол', 'Порт: Хлебная гавань, Андросовский мол', 'Port: Grain harbour and northern moles', '723,498.3 727.4,505.5 737,506 745,497 743.5,492 737,491.6 733,493.5'),
  D('port_passenger', 'port', 'Морський вокзал', 'Морвокзал', 'Sea Terminal (Morvokzal)', '740.5,491 743.5,492 745,497 754,493 748.5,487.2 746.5,486.2'),
  D('port_quarantine', 'port', 'Порт: Карантинна гавань', 'Порт: Карантинная гавань', 'Port: Quarantine harbour and container terminal', '746.5,486.2 748.5,487.2 754,493 760,498 767,488 764.5,479 757,482.8 750,484.5'),

  // ───────── Moldavanka and around
  D('starokinnyi', 'moldavanka', 'Староконний ринок', 'Староконка', 'Starokinnyi flea market', '707.6,480.8 717,481 717,477.6 707.6,477.4'),
  D('moldavanka_north', 'moldavanka', 'Молдаванка: Розкидайлівська', 'Молдаванка: Раскидайловская', 'Moldavanka: Rozkydailivska', '708.6,486.4 718.4,489.5 723.6,475.6 715,475.2 707,476.6'),
  D('moldavanka_heart', 'moldavanka', 'Молдаванка: М’ясоїдівська, Прохорівська', 'Молдаванка: Мясоедовская, Прохоровская, Госпитальная', 'Moldavanka: Miasoidivska, Prokhorivska', '712.3,475 723.6,475.6 727.5,471 727.4,462.4 720,458 713.5,460.8 713.5,464.4'),
  D('moldavanka_far', 'moldavanka', 'Дальня Молдаванка: Степова, Михайлівська площа', 'Дальняя Молдаванка: Степовая, Михайловская площадь', 'Far Moldavanka: Stepova, Mykhailivska Square', '706.3,476.6 712.3,475 713.5,464.4 713.5,460.8 706.3,460.8'),
  D('matroska_slobidka', 'old_suburb', 'Матроська слобідка, Балківська', 'Матросская слободка, Балковская', 'Matroska Slobidka and Balkivska', '713,498.5 720,498 718.4,496.5 718.4,489.5 708.6,486.4 705,485 711,493'),
  D('slobidka_vorontsovka', 'old_suburb', 'Слобідка-Воронцовка', 'Слободка-Воронцовка', 'Slobidka-Vorontsovka', '706.3,460.8 713.5,460.8 720,458.3 726.5,455.5 706,456.5'),
  D('sakhalinchyk', 'industrial', 'Сахалінчик', 'Сахалинчик', 'Sakhalinchyk', '727.4,462.6 734.5,465.3 739.4,464 739.6,458 738.5,454.4 728.5,455.4 720,458.2'),
  D('rail_tovarna', 'industrial', 'Одеса-Товарна', 'Одесса-Товарная', 'Odesa-Tovarna rail yards', '700,454.4 706,457 726.5,455.8 738,455 738,453.6 721,452.6 707,453.4'),
  D('slobidka', 'old_suburb', 'Слобідка', 'Слободка (Романовка)', 'Slobidka', '694.4,497.4 699.5,497.6 703,501 707,501.5 713,498.5 711,493 705,485 695,487.5'),
  D('voroshylivske', 'private', 'Ворошилівські селища', 'Ворошиловские посёлки', 'Upper Slobidka settlements', '684,505.6 694,505.5 706,501.2 703,501 699,498.8 686,498.8'),
  D('kryva_balka', 'private', 'Крива Балка', 'Кривая Балка', 'Kryva Balka', '651,498.7 661,497.6 672,504.6 684,505.6 687,498.8 694.5,495 694.8,488.4 684,489 680,490.5 676,494 659,493 651,496'),
  D('zor_sakharne', 'private', 'Селища ЗОР, Автогенмашу, Цукрове', 'Посёлки ЗОР, Автогенмаша, Сахарный', 'ZOR, Avtohenmash and Sugar settlements', '679,488.5 684,489 694.8,488.4 704,485.4 700,478 696,474.6 684,471.8 679,474 679.5,478 688,480.5'),
  D('buhaivka', 'industrial', 'Бугаївка', 'Бугаёвка', 'Buhaivka', '696,474.6 700,478.6 706.4,477 706.3,460.8 691,460.4 687.4,465.5 686.5,470.5'),
  D('dalni_mlyny', 'old_suburb', 'Дальні Млини', 'Дальние Мельницы', 'Dalni Mlyny (Far Mills)', '691,460.4 706.3,460.8 706,456.5 700,454.2 694,453.8 686,458.4'),
  D('zastava2', 'old_suburb', 'Хлібне містечко, Застава II', 'Хлебный городок, Застава II', 'Khlibne mistechko, Zastava II', '668.5,472 684,471.8 687.4,465.5 691,460.4 685,457 676,464'),
  D('mts', 'private', 'Селище МТС, Застава I', 'Посёлок МТС, Застава I', 'MTS settlement, Zastava I', '643,477 649,482.3 658,475 661,472.4 644,475.2'),
  D('troitske', 'private', 'Троїцьке селище', 'Ленпосёлок (Троицкий)', 'Troitske settlement (Lenposelok)', '653.5,474 661,472.4 668.5,471.5 678,463 672,461 653.2,462'),
  D('leninske_industrial', 'industrial', 'Промзона: Хімічна, Промислова, Сортувальна', 'Промзона: Химическая, Промышленная, Сортировочная', 'Khimichna–Promyslova industrial belt and marshalling yard', '630,508 640,498 651,496 659,493 672,491.6 679,488.4 688,480.5 679.5,478 679,474 684,471.8 668.5,472 658,475 649,482.3 640,478.5 636,483 632,495 622,508'),
  D('preobrazhenske', 'private', 'Преображенське селище', 'Преображенский посёлок', 'Preobrazhenske settlement', '617.4,475 628,474.5 619.5,484 627,484 643.6,476.5 652,471.5 653.2,462 645.2,462 640,459.5 630,465.4 618.6,464.8'),

  // ───────── west side: Mills, Cheryomushky, airport
  D('kursaky_v', 'panel', 'Мікрорайон на Ріхтера', 'Микрорайон на Рихтера (Щорса)', 'Rikhtera Street microdistrict', '682.4,458 686.3,457.4 686.6,451.6 682.6,451.8'),
  D('kursaky', 'private', 'Курсакі, хутір Вишинського', 'Курсаки, хутор Вышинского', 'Kursaky and Vyshynskoho steading', '682.5,457.5 685,457.6 694,454 700.5,454 707.2,447 705.4,443.2 694.6,442 687,442 685.6,448 682.5,451.5'),
  D('blyzhni_mlyny', 'private', 'Ближні Млини', 'Ближние Мельницы', 'Blyzhni Mlyny (Near Mills)', '700.5,454 707,453.4 721,452.6 721.4,447.5 727,442.6 726,437.6 716,442.2 707.2,447'),
  D('cheremushky_north', 'khrushchyovka', 'Черьомушки', 'Черёмушки', 'Cheryomushky', '705.4,443.2 707.2,447 716,442.2 726,437.8 725.3,437.6 705,424 700.3,426 695,431.5 694.6,442'),
  D('cheremushky_south', 'khrushchyovka', 'Південно-Західний масив', 'Юго-Западный массив', 'Pivdenno-Zakhidnyi estate', '725.3,437.6 728.6,430 724.2,425.6 715,419.2 705,424'),
  D('airport', 'industrial', 'Аеропорт «Одеса»', 'Аэропорт «Одесса»', 'Odesa airport', '667,451.4 676,453 682.5,457 682.5,451.5 685.6,448 687,442 694.6,442 695,431.5 700.3,426 715,419.2 713,412 703,413.5 690,409 672,412 657,416 657,433 666,436'),
  D('shkilnyi', 'panel', 'Шкільний', 'Школьный', 'Shkilnyi (military township)', '702,413.6 713,412 710.4,405 706,407.4 692,405.8 692,411'),
  D('raiduzhnyi', 'modern', 'Райдужний', 'Радужный', 'Raiduzhnyi', '701.4,405.8 706,407.4 710.4,405 708.6,398.5 701.4,399.5'),
  D('hipodrom', 'khrushchyovka', 'Іподром, Артилерійська', 'Ипподром, Артиллерийская, Краснова', 'Hippodrome and Artyleriiska', '728.4,454.2 738,453.6 740.3,455 742,447 744.6,438.6 731.5,440 726.4,438 727.5,446'),
  D('sudnobudivne', 'stalinist', 'Адміральський проспект, Суднобудівне селище', 'Адмиральский проспект, Судостроительный посёлок', 'Admiralskyi Avenue, Shipbuilders settlement', '726,437.8 731.5,440 744.6,438.6 746.2,437.6 741.3,435 744,432.4 736,433.8 729.4,430'),
  D('segedska', 'khrushchyovka', 'Сегедська, Черняховського', 'Сегедская, Черняховского', 'Sehedska and Dovzhenka', '740.3,455 743.3,453 750.5,457 757,447 757,440.5 746.2,438 744.6,438.6 742,447'),
  D('shevchenka_south', 'khrushchyovka', 'Проспект Шевченка, Лесі Українки', 'Проспект Шевченко, проспект Гагарина', 'Shevchenka and Lesi Ukrainky avenues', '750.5,457 757.6,447.4 760.6,449 758.8,455.5 757.4,458.4 752,458'),
  D('frantsuzkyi', 'resort', 'Французький бульвар', 'Французский бульвар', 'Frantsuzkyi Boulevard', '758,457 755.6,461.6 759.2,461 762,458 766.3,452 769.6,445 765.4,442.6 757,440.7 757.8,447 750.5,457'),
  D('chubaivka', 'private', 'Чубаївка', 'Чубаевка', 'Chubaivka', '729.4,430 736,433.8 744,432.4 749.8,427.4 746.4,421 742.5,419.4 733,423.4'),
  D('radiotsentr', 'khrushchyovka', 'Люстдорфська дорога: телецентр, ОдВО', 'Люстдорфская дорога: телецентр, посёлок ОдВО', 'Liustdorfska Road: TV tower, military settlement', '724.2,425.6 728.6,430 733,423.4 736,420 726.4,418 722.5,414.8 715,419.2'),
  D('dmytrivka', 'private', 'Дмитрівка', 'Дмитриевка', 'Dmytrivka', '726.4,418 736,420.4 742.5,419.4 752.2,417.2 750.4,411 740,409.6 738.6,412.8 728.4,413.4'),

  // ───────── Arcadia and Fontan
  D('henuezka', 'modern', 'Гагарінське плато, Генуезька', 'Гагаринское плато, Генуэзская', 'Haharinske plateau and Henuezka', '757,440.7 765.4,442.6 769.6,445 771.5,437 769.5,433.6 765,433.5 761.4,431.6 759,435 757,438'),
  D('fontanska_doroha', 'khrushchyovka', 'Фонтанська дорога, Педагогічна', 'Фонтанская дорога, Педагогическая', 'Fontanska Road and Pedahohichna', '746.2,437.8 757,440.4 757,438 759,435 761.4,431.6 759.2,430.4 756.8,427.6 751.4,427 744,432.4'),
  D('arcadia', 'resort', 'Аркадія', 'Аркадия', 'Arcadia', '759.2,430.4 761.4,431.6 765,433.5 769.5,433.6 771.5,433 769,428 766.5,425 764.6,427.8'),
  D('fontan_5_7', 'resort', '5–7 станції Великого Фонтану', '5–7 станции Большого Фонтана', '5th–7th Fontan stations', '751.4,427.2 756.8,427.6 759.2,430.4 764.6,427.8 766.5,425 769.5,425 767.5,421 764.5,416.5 758,420 753.6,421'),
  D('fontan_8_10', 'resort', '8–10 станції, Середній Фонтан', '8–10 станции, Средний Фонтан', '8th–10th Fontan stations, Serednii Fontan', '752.2,417.2 753.6,421 758,420 764.5,417 762,410.6 755.4,410 750.4,411'),
  D('fontan_slopes', 'park', 'Схили Великого Фонтану', 'Склоны Большого Фонтана', 'Fontan slopes', '757,410.4 761.5,411 757.5,402 753.5,388 751.7,389 753.6,400 756,406'),
  D('fontan_11_13', 'resort', '11–13 станції, Нова Швейцарія', '11–13 станции, Новая Швейцария', '11th–13th Fontan stations', '747,410.4 755.4,410.4 757,410.4 756,406 753.6,400 751.6,397 746.6,399'),
  D('derybasivka', 'private', 'Дерибасівка', 'Дерибасовка', 'Derybasivka', '729.6,408.6 740,409.6 750.4,411 747,410 746.6,399.4 732,399.6'),
  D('velykyi_fontan', 'resort', 'Великий Фонтан, 14–16 станції', 'Большой Фонтан, 14–16 станции', 'Velykyi Fontan, 14th–16th stations', '732.4,399.4 746.6,399.2 751.6,397 751.7,389 746.8,388.8 738,391.5 733.6,396'),
  D('zolotyi_bereh', 'resort', 'Золотий берег', 'Золотой берег', 'Zolotyi Bereh (16th station)', '746.8,389.2 752.5,389 751.5,382 748,381 744,382.5'),
  D('dacha_kovalevskoho', 'private', 'Дача Ковалевського', 'Дача Ковалевского', 'Dacha Kovalevskoho', '733.6,396 738,391.5 746.8,388.8 744,382.5 748,381 752.5,376 742,374 731,367 723,368 727,378 731,381 732.6,388'),

  // ───────── Tairova
  D('vuzivskyi', 'panel', 'Вузівський', 'Вузовский', 'Vuzivskyi', '727.4,413.8 738.6,413 740,409.6 729.6,408.4'),
  D('chmp_settlement', 'private', 'Селище ЧМП', 'Посёлок ЧМП', 'Black Sea Shipping Company settlement', '712,409.2 720,409 728.8,410.2 729.8,407.4 721.8,406.4 711.4,405.2'),
  D('tairova_north', 'panel', 'Таїрова: Інглезі, Левітана', 'Таирова: Инглези, Левитана', 'Tairova: Inglezi', '713,412 715,419.2 722.5,414.8 726.4,418 729.8,407.4 728.8,410.2 712,409.2'),
  D('tairova_center', 'panel', 'Таїрова: Корольова, Глушка', 'Таирова: Королёва, Глушко', 'Tairova: Koroliova and Hlushka', '710.4,405.2 721.8,406.4 729.8,407.4 732,399.6 708.6,397.6'),
  D('tairova_south', 'panel', 'Таїрова: Південний', 'Таирова: Южный', 'Tairova: Pivdennyi', '713.6,398.6 732,399.8 733.6,396 732.6,388 731.8,387.2 714,383'),
  D('nebesnoi_sotni_trade', 'industrial', 'Проспект Небесної Сотні: ринки', 'Проспект Небесной Сотни (Жукова): рынки', 'Nebesnoi Sotni Avenue markets', '706.4,397.6 713.6,398.6 714,390 711.5,384 703.4,378 703.5,385'),
  D('druzhne', 'private', 'Селище «Дружне»', 'Посёлок «Дружный»', 'Druzhne garden settlement', '703.4,378 711.5,384 714,383 731.8,387.2 732.6,384 731,381 727,378 718,374 701,372'),

  // ───────── far south
  D('chornomorka', 'private', 'Чорноморка', 'Черноморка (Люстдорф)', 'Chornomorka (Lustdorf)', '701.4,373 718,374 723,368 731,369.5 732,367 716,357 703,345 701,346 701.4,356'),
  D('zolota_hirka', 'village', 'Золота Гірка', 'Золотая Горка', 'Zolota Hirka', '673,362 688,361.4 701.4,364 701.4,350 685,349 674,352'),
  D('lymanka', 'village', 'Лиманка, Червоний Хутір', 'Лиманка, Червонный Хутор', 'Lymanka and Chervonyi Khutir', '669,391.5 682,391.5 688,384 703,384 701,364 690,364 688,376 677,376 669,382'),
  D('sovinion', 'private', 'Совіньйон', 'Совиньон', 'Sovinion', '674,349 701,350 701,344 676,320 672,324 670,337'),
  D('burlacha_balka', 'village', 'Бурлача Балка', 'Бурлачья Балка', 'Burlacha Balka', '650,349 666,351.6 669,337 670,328 664,330 663,338 655,345'),
  D('port_chornomorsk', 'port', 'Порт «Чорноморськ», Сухий лиман', 'Порт «Черноморск» (Ильичёвский)', 'Port of Chornomorsk', '629,349 641,351.4 650,349 655,345 663,338 664,330 678,322 678,319 655,319 645,322 645,331 652,333 647,340 630,331.5 628,340'),

  // ───────── north: Peresyp
  D('peresyp_south', 'old_suburb', 'Пересип', 'Пересыпь', 'Peresyp', '713,498.5 723,498.3 727.4,505 727.4,516 720.6,515 716.5,506'),
  D('peresyp_north', 'industrial', 'Пересип: Чорноморського Козацтва', 'Пересыпь: Московская, Лузановский берег', 'Peresyp: Chornomorskoho Kozatstva and the shore works', '720.6,515 740,517 739,528 742,536 749,545 745,549.4 736,539 729.5,533 726,528'),
  D('peresyp_west', 'industrial', 'Промзона Локомотивна, Поля зрошення', 'Промзона Пересыпь-западная', 'West Peresyp works and yards', '706,501.2 713,498.5 716.5,506 720.6,515 726,528 718,533.5 707,524 698,516 690,516.5 697,505.6'),
  D('refinery', 'industrial', 'Шкодова Гора, нафтопереробний', 'Шкодова Гора, нефтеперегонный завод', 'Shkodova Hora and the refinery', '669,516.5 681,518 690,516.5 697,505.6 694,505.5 672,504.6 668,506'),
  D('malyi_kuialnyk', 'private', 'Малий Куяльник', 'Малый Куяльник', 'Malyi Kuialnyk', '668,543 676,541 685,527 694,519 690,516.5 681,522 676,528'),
  D('zhevakhova', 'private', 'Жевахова гора', 'Жевахова гора', 'Zhevakhova Hora', '714,549 721,545 733,551.5 737,557 742,552 745,548.6 736,539 729.5,533 721,532 711,538 712,548'),
  D('bilshovyk', 'private', 'Селище Куяльник (Більшовик)', 'Посёлок Большевик', 'Bilshovyk settlement', '710,548 712,555 728,552.5 727,547.5 721,545 714,549'),
  D('kuialnyk_resort', 'resort', 'Курорт Куяльник', 'Курорт Куяльник', 'Kuialnyk resort', '718,575 724,575 740,562 738,556 728,555.5 717,557'),
  D('shevchenko3', 'private', 'Селище Шевченка', 'Посёлок Шевченко', 'Shevchenka settlement', '758,562 759,573 767,587 775,587 773,574 771.5,565.8 766,563'),
  D('luzanivka_yards', 'industrial', 'Одеса-Східна', 'Одесса-Восточная', 'Odesa-Skhidna yards', '738,556.4 742,552 745,548.6 748,551 770,566 771,573 768,573 760,563 744,560'),
  D('luzanivka', 'khrushchyovka', 'Лузанівка', 'Лузановка', 'Luzanivka', '747,545 748,551 762,560.6 770,565.5 773,558.4 770,554 753,545'),
  D('kotovskoho_private', 'private', 'Селище Котовського: приватний сектор', 'Посёлок Котовского: частный сектор', 'Kotovskoho settlement: private belt', '771,565 775,586.5 784,582.6 789.5,577 790.4,566 783,561 773,558', { tall: 'kotovskoho_center' }),
  D('kotovskoho_center', 'panel', 'Селище Котовського: проспект Володимира Великого', 'Посёлок Котовского: нижняя Добровольского', 'Kotovskoho settlement: lower Dobrovolskoho', '782,581 783,581 783,580 782,580'),
  D('kotovskoho_north', 'panel', 'Селище Котовського: Добровольського, Висоцького', 'Посёлок Котовского: Добровольского, Высоцкого', 'Kotovskoho settlement: north', '775,586.5 784.6,582.6 789.5,577 796.8,578.4 806.4,592.4 800,600 791,597 782,591.5'),
  D('kotovskoho_east', 'panel', 'Селище Котовського: Заболотного, Сахарова', 'Посёлок Котовского: Заболотного, Сахарова', 'Kotovskoho settlement: east', '789.5,577 796.8,578.4 806.4,592.4 812,588 818,581 811,572 806,569.4 792,568.6'),
  D('kryzhanivka', 'private', 'Крижанівка', 'Крыжановка', 'Kryzhanivka', '773,557 783,561 790.4,566 792,568.6 806,569.4 811,572 818,575 825,570 825,563 808,556'),
  D('sosnovyi_bereh', 'private', 'Сосновий берег', 'Сосновый берег', 'Sosnovyi Bereh', '806,562 826,563 840,562 840,545 812,545'),
  D('dachi_lisky', 'village', 'Ліски', 'Лески', 'Lisky', '811,572 818,575 840,575 840,562 825,563 806,562 806,566'),
  D('north_industrial', 'industrial', 'Північний промвузол', 'Северный промузел', 'Northern industrial estate', '795,620 826,620 813,603 806,607'),
  D('korsuntsi', 'village', 'Корсунці', 'Корсунцы', 'Korsuntsi', '754,598 768,601 784,599 782,591.5 775,587 766,586 758,588'),
  D('ilichanka', 'village', 'Ілічанка', 'Ильичанка', 'Ilichanka', '788,604 800,604 808,598 800,600 791,597 784,594'),
  D('krasnosilka', 'village', 'Красносілка', 'Красноселка', 'Krasnosilka', '755,622 795,622 793,604 772,606 764,612'),

  // ───────── far west / north-west
  D('market_7km', 'industrial', 'Промтоварний ринок «7-й кілометр»', '7-й километр (Толчок)', '7th-Kilometre market', '633.5,445.6 649,450.6 653.4,450.8 653.4,430 636,430'),
  D('sorokovyi_vokzal', 'industrial', 'Промзона Овідіопольської дороги', 'Промзона Овидиопольской дороги', 'Ovidiopolska Road depots', '653.4,451 666,451.4 666,436 657,433 653.4,433'),
  D('sieme_nebo', 'modern', 'Сьоме Небо', 'Седьмое Небо', 'Siome Nebo', '630.5,461.4 637,461.4 645.6,456 645.6,451 640,446.6 632.6,447'),
  D('avanhard', 'village', 'Авангард', 'Авангард', 'Avanhard', '608,464 618.4,464.8 616.6,477 609,477'),
  D('nerubaiske', 'village', 'Нерубайське', 'Нерубайское', 'Nerubaiske', '599,560 616,578 627,580 646,565 656,558 657,545 647,540 632,525 610,525 599,530'),
  D('usatove', 'village', 'Усатове', 'Усатово', 'Usatove', '640,543 657,545 668,543 676,541 678,530 674,521 664,517 648,517 645,530'),
  D('mizhlymanske', 'village', 'Міжлиманське', 'Междулиманье', 'Mizhlymanske', '690,582 701,582 720,577 722,565 716,556.6 702,555 699,560 690,570'),
  D('protopopivka', 'village', 'Протопопівка', 'Протопоповка', 'Protopopivka', '642,612 652,622 668,622 670,590 661,590 645,600'),
  D('dachi_vyshnevyi', 'village', 'Дачі над Сухим лиманом', 'Дачи над Сухим лиманом', 'Sukhyi Lyman dachas', '599,418 640,424 645,400 654,392 645,368 632,378 599,392'),
  D('tairove_village', 'village', 'Таїрове', 'Таирово', 'Tairove village', '642,391 662,391 663,360 650,352 644,356'),
  D('malodolynske', 'village', 'Малодолинське', 'Малодолинское', 'Malodolynske', '599,363 634,366 638,352 628,344 612,344 599,350'),
  D('oleksandrivka', 'village', 'Олександрівка', 'Александровка', 'Oleksandrivka', '622,343 630,331.5 647,340 645,322 622,322'),
  D('molodizhne', 'village', 'Молодіжне', 'Молодёжное', 'Molodizhne', '599,344 622,340 623,322 599,322'),
  // fields, last resort
  D('fields_north', 'village', 'Поля між лиманами', 'Поля между лиманами', 'Fields between the limans', '595,625 845,625 845,565 720,565 700,540 700,516 668,516 595,516'),
  D('fields_west', 'village', 'Поля на заході', 'Поля на западе', 'Western fields', '595,540 672,520 672,416 595,416'),
  D('fields_south', 'village', 'Поля біля Лиманки', 'Поля у Лиманки', 'Southern fields', '595,425 715,425 715,315 595,315'),
];

/** water districts (flood-filled from coastline / OSM water polygons) */
export const WATER = {
  sea: { id: 'sea', kind: 'water' as Kind, name: 'Чорне море, Одеська затока', nameRu: 'Чёрное море, Одесский залив', nameEn: 'Black Sea, Odesa Bay' },
  liman: [
    { id: 'liman_khadzhybei', kind: 'water' as Kind, name: 'Хаджибейський лиман', nameRu: 'Хаджибейский лиман', nameEn: 'Khadzhybei Liman', o: '595,630 705,630 705,535 595,535' },
    { id: 'liman_kuialnyk', kind: 'water' as Kind, name: 'Куяльницький лиман', nameRu: 'Куяльницкий лиман', nameEn: 'Kuialnyk Liman', o: '705,630 770,630 770,555 705,555' },
    { id: 'liman_sukhyi', kind: 'water' as Kind, name: 'Сухий лиман', nameRu: 'Сухой лиман', nameEn: 'Sukhyi Liman', o: '595,425 700,425 700,310 595,310' },
  ],
};
