// Style hints: one template per kind, sharpened per district.
import type { StyleHints, DistrictKind } from '../../../src/systems/gazetteer/index-lib.ts';

const PLASTER: [string, number][] = [['#D9B26A', .17], ['#E6CF8E', .2], ['#EFE4C8', .18], ['#D9A08B', .11], ['#C98F86', .06], ['#B9C9A3', .06], ['#A9BBC9', .07], ['#A8CFC7', .04], ['#F3EEE2', .11]];
const TIN: [string, number][] = [['#8E4B3A', .34], ['#A7604B', .18], ['#8C9196', .3], ['#5F7F6A', .08], ['#9A9A92', .1]];
const SHELL: [string, number][] = [['#E8DCC0', .2], ['#D8C9A3', .2], ['#CDBB93', .1], ['#E6CF8E', .18], ['#EFE4C8', .16], ['#D9B26A', .08], ['#A9BBC9', .04], ['#B9C9A3', .04]];

export const KIND: Record<DistrictKind, StyleHints> = {
  historic_center: {
    buildings: [['dokhodnyi', .52], ['empire_low', .24], ['artnouveau', .12], ['courtyard_low', .06], ['stalinka', .03], ['elite_new', .03]], storeys: [2, 4],
    facades: PLASTER, roofs: TIN, trees: [['platanus', .38], ['robinia', .24], ['sophora', .12], ['tilia', .1], ['aesculus', .08], ['celtis', .05], ['catalpa', .03]],
    pavement: [['tile_fem', .4], ['asphalt', .3], ['lava', .22], ['granite', .08]], cars: [['modern', .32], ['old_foreign', .24], ['suv', .2], ['premium', .12], ['soviet', .06], ['van', .06]],
    lamps: [['historic_iron', .35], ['wall_bracket', .15], ['sodium_mast', .3], ['led_mast', .2]], people: [6, 12, 14, 5], sound: ['street_quiet', 'swifts', 'cafe', 'tram_far', 'pigeons'], fence: null, wear: .55,
  },
  moldavanka: {
    buildings: [['courtyard_low', .72], ['empire_low', .12], ['dokhodnyi', .06], ['khrushchyovka', .05], ['garage_shed', .05]], storeys: [1, 2],
    facades: SHELL, roofs: [['#9A9A92', .4], ['#8E4B3A', .22], ['#A7604B', .16], ['#8C9196', .22]], trees: [['robinia', .42], ['sophora', .12], ['celtis', .1], ['ailanthus', .16], ['juglans', .08], ['morus', .12]],
    pavement: [['asphalt', .62], ['lava', .12], ['cobble', .08], ['dirt', .18]], cars: [['soviet', .3], ['old_foreign', .42], ['modern', .12], ['suv', .06], ['van', .1]],
    lamps: [['sodium_mast', .6], ['wall_bracket', .2], ['led_mast', .2]], people: [5, 5, 7, 2], sound: ['yard_voices', 'dogs', 'tram_far', 'pigeons', 'radio_window'], fence: 'gate_iron', wear: .85,
  },
  old_suburb: {
    buildings: [['courtyard_low', .42], ['private_house', .3], ['khrushchyovka', .1], ['stalinka_low', .06], ['warehouse', .08], ['garage_shed', .04]], storeys: [1, 2],
    facades: SHELL, roofs: [['#9A9A92', .52], ['#8E4B3A', .2], ['#8C9196', .28]], trees: [['robinia', .4], ['ailanthus', .16], ['juglans', .14], ['morus', .12], ['populus', .1], ['prunus_armeniaca', .08]],
    pavement: [['asphalt', .6], ['dirt', .3], ['cobble', .1]], cars: [['soviet', .32], ['old_foreign', .42], ['modern', .1], ['suv', .05], ['van', .11]],
    lamps: [['sodium_mast', .5], ['wood_pole', .3], ['led_mast', .2]], people: [4, 3, 5, 1], sound: ['dogs', 'tram_far', 'trains_far', 'roosters', 'street_quiet'], fence: 'gate_iron', wear: .8,
  },
  stalinist: {
    buildings: [['stalinka', .46], ['stalinka_low', .2], ['khrushchyovka', .16], ['public_soviet', .1], ['highrise_new', .08]], storeys: [2, 5],
    facades: [['#E6CF8E', .26], ['#EFE4C8', .22], ['#D8C9A3', .22], ['#D9B26A', .12], ['#D9A08B', .08], ['#F3EEE2', .1]], roofs: [['#8E4B3A', .4], ['#8C9196', .35], ['#9A9A92', .25]],
    trees: [['platanus', .24], ['tilia', .22], ['aesculus', .16], ['robinia', .18], ['acer', .1], ['picea_pungens', .04], ['populus', .06]],
    pavement: [['asphalt', .6], ['tile_fem', .4]], cars: [['old_foreign', .32], ['modern', .34], ['suv', .16], ['soviet', .1], ['premium', .04], ['van', .04]],
    lamps: [['sodium_mast', .5], ['led_mast', .5]], people: [8, 6, 9, 3], sound: ['traffic_mid', 'tram_near', 'children', 'swifts'], fence: 'low_metal', wear: .45,
  },
  khrushchyovka: {
    buildings: [['khrushchyovka', .66], ['panel_9', .14], ['brick_9', .08], ['public_soviet', .07], ['highrise_new', .05]], storeys: [5, 5],
    facades: [['#D8D3C6', .42], ['#D8C9A3', .24], ['#BEBBB2', .16], ['#D6CDB6', .14], ['#A8695B', .04]], roofs: [['#6E6A64', .8], ['#9A9A92', .2]],
    trees: [['robinia', .2], ['populus', .16], ['tilia', .12], ['acer', .14], ['juglans', .1], ['morus', .1], ['prunus_armeniaca', .08], ['ulmus', .1]],
    pavement: [['asphalt', .8], ['tile_fem', .12], ['dirt', .08]], cars: [['old_foreign', .42], ['soviet', .24], ['modern', .2], ['suv', .08], ['van', .06]],
    lamps: [['sodium_mast', .55], ['led_mast', .45]], people: [9, 6, 10, 2], sound: ['children', 'yard_voices', 'traffic_mid', 'pigeons', 'dogs'], fence: 'low_metal', wear: .65,
  },
  panel: {
    buildings: [['panel_9', .5], ['panel_16', .16], ['brick_9', .1], ['khrushchyovka', .06], ['public_soviet', .08], ['highrise_new', .1]], storeys: [9, 16],
    facades: [['#BEBBB2', .34], ['#D6CDB6', .3], ['#D8D3C6', .18], ['#7FA6C2', .08], ['#EFE4C8', .1]], roofs: [['#6E6A64', 1]],
    trees: [['populus', .24], ['robinia', .18], ['acer', .14], ['betula', .06], ['morus', .1], ['ulmus', .1], ['picea_pungens', .06], ['juglans', .12]],
    pavement: [['asphalt', .84], ['tile_fem', .1], ['dirt', .06]], cars: [['old_foreign', .4], ['modern', .28], ['soviet', .16], ['suv', .1], ['van', .06]],
    lamps: [['led_mast', .6], ['sodium_mast', .4]], people: [12, 7, 13, 3], sound: ['children', 'traffic_mid', 'yard_voices', 'dogs', 'wind_panels'], fence: 'low_metal', wear: .55,
  },
  private: {
    buildings: [['private_house', .62], ['cottage_new', .26], ['dacha', .06], ['garage_shed', .06]], storeys: [1, 2],
    facades: [['#EFE4C8', .22], ['#E8DCC0', .22], ['#D8C9A3', .16], ['#F3EEE2', .16], ['#D9B26A', .08], ['#A8695B', .08], ['#B9C9A3', .08]], roofs: [['#9A9A92', .44], ['#8E4B3A', .24], ['#A7604B', .16], ['#5F7F6A', .08], ['#5B5E63', .08]],
    trees: [['juglans', .26], ['prunus_armeniaca', .2], ['prunus_cerasus', .16], ['morus', .12], ['robinia', .14], ['vitis_pergola', .12]],
    pavement: [['dirt', .55], ['asphalt', .45]], cars: [['old_foreign', .38], ['soviet', .22], ['modern', .22], ['suv', .14], ['van', .04]],
    lamps: [['wood_pole', .7], ['sodium_mast', .3]], people: [2, 1, 3, .5], sound: ['dogs', 'roosters', 'cicadas', 'birds_garden'], fence: 'metal_sheet', wear: .4,
  },
  resort: {
    buildings: [['sanatorium', .24], ['cottage_new', .2], ['highrise_new', .2], ['dacha', .18], ['private_house', .12], ['resort_hotel', .06]], storeys: [1, 5],
    facades: [['#F3EEE2', .32], ['#EFE4C8', .24], ['#E6CF8E', .16], ['#D9A08B', .08], ['#A9BBC9', .1], ['#D8C9A3', .1]], roofs: [['#8E4B3A', .34], ['#8C9196', .3], ['#6E6A64', .36]],
    trees: [['pinus_nigra', .16], ['robinia', .18], ['platanus', .16], ['tilia', .1], ['elaeagnus', .08], ['sophora', .1], ['aesculus', .08], ['juglans', .14]],
    pavement: [['tile_fem', .5], ['asphalt', .5]], cars: [['modern', .34], ['suv', .26], ['premium', .16], ['old_foreign', .18], ['soviet', .06]],
    lamps: [['led_mast', .5], ['park_globe', .3], ['sodium_mast', .2]], people: [4, 8, 12, 6], sound: ['sea_far', 'cicadas', 'music_far', 'birds_garden'], fence: 'stone_wall', wear: .3,
  },
  port: {
    buildings: [['warehouse', .5], ['port_office', .15], ['factory', .2], ['silo', .15]], storeys: [1, 3],
    facades: [['#D8D3C6', .3], ['#BEBBB2', .3], ['#A8695B', .15], ['#7FA6C2', .1], ['#E8DCC0', .15]], roofs: [['#8C9196', .6], ['#9A9A92', .4]], trees: [['robinia', .6], ['ailanthus', .4]],
    pavement: [['concrete', .6], ['asphalt', .3], ['cobble', .1]], cars: [['truck', .4], ['van', .2], ['old_foreign', .25], ['modern', .15]],
    lamps: [['floodlight', .7], ['sodium_mast', .3]], people: [2, 2, 1, .5], sound: ['port_cranes', 'ship_horn', 'gulls', 'trains_shunting'], fence: 'concrete_panel', wear: .7,
  },
  industrial: {
    buildings: [['factory', .4], ['warehouse', .38], ['public_soviet', .08], ['garage_shed', .1], ['khrushchyovka', .04]], storeys: [1, 4],
    facades: [['#D8D3C6', .34], ['#BEBBB2', .3], ['#A8695B', .18], ['#D8C9A3', .18]], roofs: [['#9A9A92', .5], ['#6E6A64', .3], ['#8C9196', .2]], trees: [['populus', .4], ['ailanthus', .24], ['robinia', .24], ['elaeagnus', .12]],
    pavement: [['asphalt', .6], ['dirt', .3], ['concrete', .1]], cars: [['truck', .26], ['van', .22], ['old_foreign', .3], ['soviet', .14], ['modern', .08]],
    lamps: [['sodium_mast', .7], ['floodlight', .3]], people: [3, 2, 2, .3], sound: ['industry_hum', 'trains_shunting', 'dogs', 'traffic_far'], fence: 'concrete_panel', wear: .8,
  },
  modern: {
    buildings: [['highrise_new', .86], ['elite_new', .06], ['public_soviet', .08]], storeys: [10, 25],
    facades: [['#F3EEE2', .26], ['#EFE4C8', .22], ['#D9A08B', .1], ['#A8695B', .14], ['#8C9196', .16], ['#D9B26A', .12]], roofs: [['#6E6A64', 1]],
    trees: [['tilia', .24], ['acer', .2], ['thuja', .2], ['platanus', .16], ['robinia', .2]], pavement: [['tile_fem', .75], ['asphalt', .25]],
    cars: [['modern', .4], ['suv', .28], ['premium', .14], ['old_foreign', .16], ['soviet', .02]], lamps: [['led_mast', .8], ['park_globe', .2]], people: [9, 7, 13, 5], sound: ['children', 'traffic_mid', 'construction_far', 'wind_panels'], fence: 'low_metal', wear: .08,
  },
  park: {
    buildings: [['pavilion', .8], ['public_soviet', .2]], storeys: [1, 1], facades: [['#F3EEE2', .6], ['#E6CF8E', .4]], roofs: [['#8E4B3A', .5], ['#8C9196', .5]],
    trees: [['robinia', .2], ['tilia', .14], ['platanus', .12], ['aesculus', .12], ['pinus_nigra', .12], ['acer', .12], ['quercus', .1], ['celtis', .08]],
    pavement: [['asphalt', .5], ['tile_fem', .4], ['dirt', .1]], cars: [['modern', .5], ['old_foreign', .5]], lamps: [['park_globe', .6], ['led_mast', .4]], people: [3, 5, 9, 2], sound: ['birds_garden', 'cicadas', 'children', 'traffic_far'], fence: 'park_iron', wear: .3,
  },
  village: {
    buildings: [['village_house', .66], ['cottage_new', .22], ['garage_shed', .12]], storeys: [1, 2], facades: [['#F3EEE2', .3], ['#EFE4C8', .24], ['#E8DCC0', .2], ['#A9BBC9', .12], ['#A8CFC7', .06], ['#D9B26A', .08]], roofs: [['#9A9A92', .6], ['#8E4B3A', .24], ['#5F7F6A', .16]],
    trees: [['juglans', .3], ['prunus_armeniaca', .2], ['morus', .16], ['robinia', .16], ['populus', .1], ['vitis_pergola', .08]], pavement: [['dirt', .75], ['asphalt', .25]],
    cars: [['soviet', .34], ['old_foreign', .4], ['modern', .14], ['van', .12]], lamps: [['wood_pole', .8], ['none', .2]], people: [1, .5, 1, .1], sound: ['roosters', 'dogs', 'crickets', 'wind_steppe'], fence: 'metal_sheet', wear: .5,
  },
  beach: {
    buildings: [['beach_cafe', .7], ['beach_cabin', .3]], storeys: [1, 1], facades: [['#F3EEE2', .6], ['#A9BBC9', .4]], roofs: [['#A9BBC9', .5], ['#8C9196', .5]], trees: [['elaeagnus', .6], ['tamarix', .4]],
    pavement: [['concrete', .7], ['tile_fem', .3]], cars: [['suv', .5], ['modern', .5]], lamps: [['led_mast', .5], ['floodlight', .5]], people: [8, 40, 22, 3], sound: ['sea_surf', 'beach_crowd', 'gulls', 'music_far'], fence: null, wear: .3,
  },
  water: {
    buildings: [], storeys: [0, 0], facades: [], roofs: [], trees: [], pavement: [], cars: [], lamps: [], people: [0, 0, 0, 0], sound: ['sea_surf', 'gulls'], fence: null, wear: 0,
  },
};

type P = Partial<StyleHints>;
export const OVERRIDE: Record<string, P> = {
  prymorskyi_bulvar: { buildings: [['empire_low', .6], ['dokhodnyi', .4]], storeys: [3, 4], trees: [['platanus', .5], ['aesculus', .3], ['tilia', .2]], pavement: [['granite', .4], ['tile_fem', .4], ['lava', .2]], lamps: [['historic_iron', 1]], people: [5, 20, 38, 16], sound: ['sea_far', 'crowd_stroll', 'gulls', 'street_music', 'ship_horn'], wear: .2 },
  viiskovyi_uzviz: { people: [4, 9, 12, 5], sound: ['swifts', 'street_quiet', 'port_cranes', 'gulls'], pavement: [['lava', .35], ['cobble', .25], ['tile_fem', .25], ['asphalt', .15]], wear: .6 },
  deribasivska: { buildings: [['dokhodnyi', .72], ['empire_low', .14], ['artnouveau', .14]], storeys: [3, 4], trees: [['platanus', .3], ['robinia', .3], ['tilia', .25], ['catalpa', .15]], pavement: [['cobble', .45], ['tile_fem', .35], ['lava', .2]], lamps: [['historic_iron', .85], ['led_mast', .15]], people: [8, 34, 55, 28], sound: ['crowd_stroll', 'street_music', 'cafe', 'pigeons', 'tram_far'], wear: .25 },
  old_town_north: { buildings: [['empire_low', .4], ['dokhodnyi', .38], ['courtyard_low', .14], ['stalinka', .04], ['elite_new', .04]], storeys: [2, 4], pavement: [['asphalt', .4], ['lava', .32], ['tile_fem', .18], ['cobble', .1]], people: [6, 8, 9, 2], sound: ['yard_voices', 'swifts', 'tram_near', 'pigeons', 'radio_window'], wear: .75 },
  old_town_tyraspolska: { buildings: [['dokhodnyi', .5], ['empire_low', .34], ['courtyard_low', .1], ['artnouveau', .06]], people: [7, 9, 10, 3], sound: ['tram_near', 'yard_voices', 'pigeons', 'traffic_mid'], wear: .72 },
  center_oleksandrivskyi: { trees: [['platanus', .45], ['robinia', .25], ['tilia', .15], ['sophora', .15]], people: [7, 13, 14, 5], wear: .5 },
  center_kanatna: { buildings: [['dokhodnyi', .55], ['artnouveau', .2], ['empire_low', .14], ['elite_new', .07], ['stalinka', .04]], storeys: [2, 5], trees: [['platanus', .42], ['robinia', .24], ['tilia', .18], ['celtis', .08], ['aesculus', .08]], people: [5, 7, 9, 3], wear: .5 },
  center_arnautski: { buildings: [['dokhodnyi', .5], ['empire_low', .3], ['courtyard_low', .08], ['stalinka', .06], ['elite_new', .06]], people: [9, 13, 11, 3], sound: ['traffic_mid', 'yard_voices', 'tram_far', 'pigeons'], wear: .7 },
  center_knyzhka: { buildings: [['empire_low', .42], ['dokhodnyi', .4], ['courtyard_low', .14], ['stalinka', .04]], people: [8, 14, 9, 2], sound: ['tram_near', 'traffic_mid', 'market_far'], wear: .75 },
  pryvoz: { buildings: [['market_hall', .3], ['kiosk_row', .4], ['dokhodnyi', .2], ['warehouse', .1]], storeys: [1, 3], pavement: [['asphalt', .7], ['cobble', .2], ['tile_fem', .1]], cars: [['van', .32], ['old_foreign', .34], ['soviet', .18], ['modern', .16]], people: [60, 80, 14, 1], sound: ['market_crowd', 'market_cries', 'tram_near', 'carts', 'gulls'], wear: .6 },
  vokzal: { buildings: [['stalinka', .3], ['dokhodnyi', .3], ['public_soviet', .15], ['kiosk_row', .15], ['highrise_new', .1]], storeys: [1, 5], people: [34, 38, 32, 12], sound: ['station_announcer', 'trains_near', 'tram_near', 'luggage_wheels', 'crowd'], wear: .4 },
  vidrada: { buildings: [['artnouveau', .3], ['dokhodnyi', .25], ['cottage_new', .15], ['elite_new', .15], ['stalinka', .15]], storeys: [2, 5], trees: [['robinia', .4], ['tilia', .2], ['aesculus', .2], ['pinus_nigra', .2]], people: [3, 6, 9, 3], sound: ['sea_far', 'swifts', 'cicadas', 'street_quiet'], wear: .4 },
  lanzheron: { buildings: [['elite_new', .3], ['stalinka', .2], ['sanatorium', .2], ['artnouveau', .15], ['dokhodnyi', .15]], storeys: [2, 9], people: [4, 12, 14, 5] },
  matroska_slobidka: { buildings: [['courtyard_low', .36], ['private_house', .22], ['highrise_new', .16], ['warehouse', .14], ['brick_9', .12]], sound: ['traffic_heavy', 'dogs', 'trains_far'] },
  starokinnyi: { people: [30, 34, 6, 1], sound: ['market_crowd', 'birds_caged', 'dogs', 'market_cries'], cars: [['soviet', .38], ['old_foreign', .4], ['van', .22]] },
  peresyp_south: { sound: ['tram_near', 'traffic_heavy', 'trains_far', 'gulls'], buildings: [['courtyard_low', .44], ['warehouse', .24], ['stalinka_low', .12], ['khrushchyovka', .12], ['private_house', .08]] },
  frantsuzkyi: { trees: [['platanus', .3], ['aesculus', .16], ['tilia', .16], ['robinia', .16], ['pinus_nigra', .14], ['quercus', .08]], pavement: [['cobble', .15], ['tile_fem', .35], ['asphalt', .5]], people: [4, 6, 9, 3], sound: ['cicadas', 'birds_garden', 'tram_near', 'sea_far'] },
  arcadia: { buildings: [['highrise_new', .45], ['nightclub', .2], ['resort_hotel', .2], ['sanatorium', .15]], storeys: [1, 24], trees: [['palm_tub', .15], ['platanus', .25], ['pinus_nigra', .2], ['thuja', .2], ['robinia', .2]], people: [5, 34, 60, 70], sound: ['music_club', 'crowd_stroll', 'sea_surf', 'fountain'], wear: .08 },
  henuezka: { people: [6, 9, 18, 10] },
  shevchenka_south: { trees: [['platanus', .3], ['tilia', .2], ['robinia', .2], ['aesculus', .12], ['acer', .18]], people: [9, 9, 13, 4] },
  cheremushky_north: { sound: ['children', 'yard_voices', 'tram_near', 'pigeons'] },
  luzanivka: { people: [6, 10, 12, 3], sound: ['children', 'sea_far', 'tram_near', 'gulls'] },
  kuialnyk_resort: { buildings: [['sanatorium', .7], ['private_house', .3]], storeys: [1, 12], people: [1, 2, 2, .2], sound: ['wind_steppe', 'crickets', 'gulls'], wear: .8 },
  market_7km: { buildings: [['container_row', .85], ['warehouse', .15]], storeys: [1, 2], facades: [['#7FA6C2', .3], ['#D8D3C6', .2], ['#5F7F6A', .2], ['#D9B26A', .15], ['#A7604B', .15]], pavement: [['asphalt', 1]], people: [70, 80, 4, 0], sound: ['market_crowd', 'carts', 'traffic_heavy'], cars: [['van', .5], ['truck', .15], ['old_foreign', .35]] },
  airport: { buildings: [['public_soviet', .5], ['warehouse', .5]], people: [1, 2, 2, .5], sound: ['aircraft', 'wind_steppe', 'crickets'], pavement: [['concrete', .8], ['asphalt', .2]] },
  slopes_central: { people: [6, 5, 14, 2], sound: ['cicadas', 'sea_far', 'joggers', 'birds_garden'], trees: [['robinia', .34], ['elaeagnus', .2], ['ulmus', .14], ['cotinus', .12], ['ailanthus', .12], ['pinus_nigra', .08]] },
  fontan_slopes: { people: [1, 2, 3, .3], sound: ['sea_surf', 'cicadas', 'crickets'], trees: [['elaeagnus', .34], ['robinia', .3], ['ulmus', .16], ['cotinus', .2]] },
  park_shevchenka: { people: [4, 7, 14, 3], sound: ['birds_garden', 'children', 'port_cranes', 'gulls', 'stadium_far'] },
  port_passenger: { buildings: [['public_soviet', .7], ['port_office', .3]], people: [2, 6, 10, 3], sound: ['gulls', 'water_slap', 'ship_horn', 'rigging'], pavement: [['granite', .5], ['concrete', .5]], lamps: [['led_mast', 1]], wear: .3 },
  sovinion: { buildings: [['cottage_new', .94], ['elite_new', .06]], storeys: [2, 3], cars: [['suv', .45], ['premium', .3], ['modern', .25]], fence: 'stone_wall', wear: .05, pavement: [['tile_fem', .6], ['asphalt', .4]], lamps: [['led_mast', 1]] },
  sosnovyi_bereh: { buildings: [['cottage_new', 1]], storeys: [2, 3], cars: [['suv', .45], ['premium', .25], ['modern', .3]], wear: .05 },
};
for (const k of ['cemetery_2nd', 'cemetery_slobidka', 'cemetery_jewish3', 'cemetery_west', 'cemetery_new', 'cemetery_north'])
  OVERRIDE[k] = { buildings: [['chapel', 1]], people: [1, 2, 1, 0], sound: ['crows', 'wind_trees', 'birds_garden'], fence: 'stone_wall', lamps: [['none', 1]], trees: [['robinia', .3], ['thuja', .25], ['betula', .15], ['acer', .15], ['juglans', .15]] };
for (const k of ['fields_north', 'fields_west', 'fields_south']) OVERRIDE[k] = { people: [.05, .05, .05, 0], sound: ['wind_steppe', 'crickets', 'larks'], lamps: [['none', 1]] };
for (const k of ['beach_fontan', 'beach_chornomorka']) OVERRIDE[k] = { people: [5, 24, 14, 1], sound: ['sea_surf', 'gulls', 'beach_crowd'] };
OVERRIDE.beach_arcadia = { people: [8, 55, 35, 18], sound: ['beach_crowd', 'sea_surf', 'music_club'] };
