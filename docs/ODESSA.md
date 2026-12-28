# Odesa — the city bible

Written by the gazetteer. Generated file: edit `tools/pipeline/gazetteer/bible/*.md` (and `src/systems/gazetteer/phrases.ts`, `triggers.ts`), then run `pnpm exec tsx tools/pipeline/gazetteer/build.ts doc`.

**How sure are we?** Everything with an OSM id or a street name comes from the map data in `data/raw/osm`. Facts marked ⁽ʷ⁾ were checked on the web in December 2026. Everything else is general knowledge of the city, written down carefully; where it is a guess the text says *(unsure)*. Do not turn an *(unsure)* into a sign, a date or a plaque.

**Time and mood.** A peaceful late August. Heat, dust, sea, ripe fruit. No war imagery anywhere. Street names are the current OSM ones on signs (Ukrainian); people in the street mostly still say the old ones — «Пушкинская», «Екатерининская», «Жуковского», «Бунина», «Кирова» from the very old. That gap *is* Odesa: let signs and speech disagree (table in §10).

**Machine-readable companions**
- `public/data/districts.json` — polygons, kinds, style hints. `docs/contracts/gazetteer.md` explains the fields.
- `public/data/places.json` — named places with `look` notes.
- `src/systems/gazetteer/phrases.ts` — the phrase book of §7 as data. `src/systems/gazetteer/triggers.ts` — §9 as data.

Contents: 1 Layout and districts · 2 Building typology · 3 Trees, pavements, lamps · 4 Transport · 5 Landmark dossiers · 6 People · 7 Speech · 8 Food and trade · 9 Memory triggers · 10 Street names old and new · 11 Calendar and light

## 1. How the city is laid out

**The one-paragraph model.** Odesa stands on a flat clay-and-limestone plateau 40–55 m above the sea, and the plateau ends in a cliff. Everything important happens at that edge. The centre is a grid drawn in 1794 by the engineer Franz de Volan, in fact **two grids** turned about 45° to each other: the eastern one (Rishelievska, Kanatna) runs square to the old quarantine harbour, the north-western one (Torhova, Nizhynska, Novoselskoho) square to the practical harbour. They collide along **Preobrazhenska**. The old free-port boundary, **Staroportofrankivska**, still wraps the centre like a belt. Outside the belt lie the one-storey worlds — Moldavanka, Slobidka, Peresyp, the Mills. South along the sea runs one long resort thread: Lanzheron → Otrada → Frantsuzkyi Boulevard → Arcadia → the sixteen Fontan stations → Chornomorka. South-west is the Soviet city: Cheryomushky, then Tairova. North, past the low sandy Peresyp between the liman and the sea, stands Kotovskoho, always called simply **«Посёлок»** ("Поскот" by the young).

**What a native uses to navigate.** The sea ("к морю / от моря"), Pryvoz, the Vokzal, "Соборка", "Дерибасовская", Fontan and Liustdorfska *station numbers*, "Два Столба", "Застава", "на Толчке", "у Паруса"... rarely compass points.

**Vertical city.** Descents (*спуски / узвози*) cut the cliff: Viiskovyi, Polskyi, Karantynnyi, Devolanivskyi (the old Quarantine ravine, now a sett-paved street running *under* the bridges of Hretska, Bunina and Zhukovskoho), Khersonskyi, Olhiivskyi, Matroskyi, Slobidskyi on the west side. Being on a bridge and seeing a street with cobbles and chestnuts far below you is a very Odesan feeling.

### 1.1 Rhythm of an August day (applies everywhere unless a district says otherwise)

| Hour | Light and air | Who is out |
|---|---|---|
| 5:30–7:00 | Pink-grey over the sea, cool, streets hosed | Street sweepers with twig brooms, fishermen, dog walkers, wholesalers unloading at Pryvoz, runners on the Health Trail, elderly swimmers |
| 8:00 | Clear, shadows still long to the west | Pryvoz at full noise; people to work; babushkas with trolley bags (*кравчучка*); beach early birds with a rolled mat |
| 10:00–12:00 | Hard white light | Tourists; mothers with prams in shade; courtyards smell of frying peppers and jam |
| 14:00 | 30–33 °C, air shimmers over asphalt, few birds | Beaches packed; streets emptier; cats under cars; old men in vests by the gate; shutters and curtains drawn |
| 17:30–19:30 | Gold, long shadows, breeze turns off the sea | The best hour. Everyone returns: chess on Soborka, benches fill, children in yards, promenaders on the Boulevard |
| 21:00 | Blue-violet, sea goes dark first | Deribasivska in full swing, dates, street musicians, ice cream; TV light in windows |
| 23:00 | Warm, 23–25 °C | Centre and Arcadia loud; panel districts quiet except for one bench with teenagers and a phone speaker; taxis |
| 2:00–4:00 | Still, sodium orange, ship lights on the roads | Arcadia clubs; a night guard; dogs; the first garbage truck |

### 1.2 The historic centre (kind `historic_center`)

Common traits: two- to four-storey plastered limestone houses in unbroken street walls, 3–4.5 m storeys, a carriage arch to the yard in every facade, plane and acacia crowns closing over the street, iron balconies, cellars with a few steps down turned into shops and cafés. Facades to the street dressy; yard side raw: glazed galleries, iron stairs, a tap, grapevine, cats.

- **`prymorskyi_bulvar` — Prymorskyi Boulevard, Duma square, the Opera.** Built to be looked at from the sea. Pale yellow, cream and white classicism on one side only, a balustraded terrace with four rows of old trees on the other, port cranes below. Pavement of granite and tiles, no kiosks, cast-iron lamps. 8:00 — sweepers, joggers, one photographer; 14:00 — excursions around the Duke; 19:00 — slow crowd in ironed clothes, brides at Teshchyn Bridge; 23:00 — couples, a saxophone. Sound: gulls, a port loudspeaker, a ship's horn, the balustrade side always breezy.
- **`deribasivska` — Deribasivska, City Garden, Hretska Square, Soborka.** The living room. Pedestrian, cobbled, café terraces under awnings, buskers, pony and photo-animal people (keep animals content), portrait artists, matryoshka and magnet tables. Colours: ochre, straw, terracotta pink. Soborka: the cathedral, chess tables under trees at the west side, football arguers by the noticeboard corner. 14:00 full; 19:00 fuller; 23:00 still full.
- **`viiskovyi_uzviz` — Sabaneiev Bridge, Hohol St, Sofiivska.** Quiet aristocratic backwater two minutes from the crowd: palaces, embassies-looking gates, the Atlantes, the Shah's Palace on the ravine lip, ivy walls, wedding photographers, steep sett. Port noise floats up. Almost empty at night.
- **`old_town_north` — Olhiivska, Torhova, Pastera, Novoselskoho, Novyi Rynok.** The older, scruffier, more beloved centre: two-storey Empire houses with peeling ochre, lava-stone slabs lifted by roots, medical students, the New Market's fish smell and flower ladies, the opera-studio singer practising with an open window. Yards here are the classic ones.
- **`old_town_tyraspolska` — Nizhynska, Tyraspolska, Kuznechna.** Tram loops, repair shops in basements, hardware and wedding-dress shops, balconies with bicycles. Sett on Nizhynska rattles every car.
- **`center_oleksandrivskyi` — the avenue with the green middle.** A boulevard strip with old planes, benches and small monuments down the centre; Greek-bazaar arcades at its north end. Jewish-quarter memory: the Brodska and Main synagogues are 200 m apart.
- **`center_kanatna` — Kanatna, Marazliivska, Polska.** Wealthy 1890–1910 blocks: four–five storeys, Art Nouveau faces, big windows; Marazliivska looks over the park and is the calmest, greenest street in the centre.
- **`center_arnautski` — Bazarna, Velyka and Mala Arnautska, Uspenska.** The petit-bourgeois belt («на Малой Арнаутской вся контрабанда делается» — Ilf & Petrov). Three storeys, cheap workshops, sewing, notaries, kebabs, laundry above the street. Traffic one-way and heavy; parked cars two wheels on the pavement.
- **`center_knyzhka` — Staroportofrankivska edge, Utiosova lane (ex-Trykutnyi).** Utiosov was born here. Trams grinding round the bend, peeling two-storeys.
- **`pryvoz`** — see §8. 6:00–16:00 chaos; by 18:00 hosed concrete, cats, pigeons; night: rows of green shutters.
- **`vokzal`** — station, Kulykove Pole, Privokzalna. Loudspeaker woman, people with checkered bags, "Комнату у моря!" ladies with cardboard signs, taxi touts jingling keys, trams 5, 17/18 loop. Never fully asleep.
- **`vidrada`** — Otrada: a dozen short lanes of 1900s villas and small apartment houses above the slope, linden and pine, cats, consulates, the cable-car station and its Moorish arch at the end.

### 1.3 The old suburbs

- **Moldavanka** (`moldavanka_heart`, `_north`, `_far`, `starokinnyi`; kind `moldavanka`). One and two storeys, limestone under limewash, iron gates that never fully close. The unit of life is the **yard**, not the house: a long paved or earthen court, 6–20 little flats each with its own door, porch and steps, wooden galleries upstairs, communal tap in the middle (many still work), sheds, dovecote, mulberry or walnut, vine on wires, table for dominoes, laundry on pulleys, a car under a tarp. Streets wide, sunny, tram-railed, acacia-lined, pavements of broken asphalt and lava slabs. *Heart*: Miasoidivska, Prokhorivska, Hospitalna (now B. Khmelnytskoho), Bolharska — Babel's streets, with the old Jewish hospital. *North*: Rozkydailivska, Dalnytska side, Kosvenna; *Starokinka* on Saturday–Sunday is a flood of birds, fish tanks, nails, gramophones and old men who sell one tap each. *Far*: Stepova, Mykhailivska Square, the wine-and-cognac Shustov works, factory walls. 8:00 — trolley bags to the tram; 14:00 — only cats and one man in a vest; 19:00 — everyone in the yard; 23:00 — a window, a TV, somebody's guitar.
- **Slobidka** (`slobidka`, kind `old_suburb`). An 1820s–1900s village grid swallowed by the city: tiny plots, single-storey limestone and adobe houses, blue or green gates, a church, the bazaar, hospitals and the old asylum; dust in summer, mud in winter; tram 15/12 terminal. Roosters.
- **Matroska Slobidka / Balkivska.** The valley (former Vodiana balka). Six lanes of traffic between car showrooms, new 16-storey slabs standing straight above huts, railway embankment.
- **Peresyp** (`peresyp_south`, `peresyp_north`). Flat, windy, hardly above sea level, smelling of grain, malt and sea. A long two-street ribbon (Chornomorskoho Kozatstva — «Московская» in speech — and Otamana Holovatoho) with trams 1, 6, 7, low workers' houses, brick factories, mural-size industrial signs, pawnshops, a sudden glimpse of cranes. People are proud and a bit rougher: "Я с Пересыпи" is a statement. «Пересыпский мост» — a rail bridge — is the gate to the north.
- **Blyzhni / Dalni Mlyny** (Near and Far Mills). Quiet private streets, apricots over fences, one remaining stone mill tower base *(unsure)*, garages, the smell of the bread factory in the morning.
- **Buhaivka, Zastava, Sakhalinchyk.** Factory walls with faded slogans, freight sidings, long concrete fences, poplars, isolated two-storey 1950s workers' houses with a flowerbed made of tyres.

### 1.4 The resort thread

- **Shevchenko Park and Lanzheron.** Park: acacia, sophora, stadium shouting, the quarantine arcade looking at the container port, the Alley of Glory. Lanzheron: descent under the white columned arch of the dacha, stone balls on the beach, dolphinarium Nemo, mussel-eaters on breakwaters.
- **`slopes_central`** — the wild green slope with the **Траса здоров'я** (Health Trail), a 5–6 km asphalt road for runners, cyclists and pensioners with Nordic poles; rusty beach-hut ruins, catacomb air-holes, elderly swimmers' self-built gyms.
- **Frantsuzkyi Boulevard.** Two and a half kilometres of plane trees over sett paving and tram 5; walls with sanatorium gates, film studio, champagne factory, botanical garden, Filatov institute. 1900s dachas glimpsed behind; new towers behind those.
- **Arcadia and Haharinske plateau.** Two cities on top of each other: a rebuilt pedestrian alley with dancing fountain, palms in tubs, clubs with white canopies; and a wall of 20–25-storey apartment towers with coloured glass. Bass until 5:00.
- **Fontan stations.** Tram 17/18 numbers the coast. 5–7: towers among old gardens. 8–10: Serednii Fontan, a market, school yards, "Morski vanny" ruin, Chaika beach. 11–13: Nova Shveitsariia, dachas on the cliff. 16: the end of the world — monastery bells, lighthouse, fish restaurants. Each station has its kiosk, watermelon cage and shade.
- **Dacha Kovalevskoho → 411th Battery → Chornomorka.** Lanes between stone fences, walnut trees, terraces to the water, fishermen's garages; Lustdorf still shows long German gabled houses end-on to the street. Trams 31 (from the city) and 27 (to the fishing port).

### 1.5 The Soviet city

- **Stalinist ensembles** (`pyrohivska`, `sudnobudivne`; parts of Vokzal and Frantsuzkyi). 3–5-storey plastered blocks with cornices and arches, military and shipyard housing, German-prisoner-built two-storey cottages near Admiralskyi with pointed roofs and tiny balconies.
- **Cheryomushky / Pivdenno-Zakhidnyi** (`cheremushky_*`). Five-storey limestone-block and silicate-brick khrushchyovkas from ~1960, now sunk in greenery up to the fourth floor. Yards: laundry poles, iron climbing rockets, a table for dominoes, ground-floor gardens fenced with car tyres, extensions on stilts stuck to the first floor, awnings of all colours. Philately Street jokes: every "квартал" has its number; Cheryomushky market is the centre of the universe.
- **Tairova** (`tairova_*`, `vuzivskyi`, `shkilnyi`). 9- and 16-storey panels from the 1970–80s, wide windy avenues (Koroliova, Hlushka), trolleybus 7/12, Pivdennyi market, kiosks, the 1980s blue tile. Sea is "15 minutes by foot" according to every advert.
- **Kotovskoho — «Посёлок»** (`kotovskoho_*`). The northern twin: panels around Dobrovolskoho and Dniprodorozhna (Semena Paliia), bay view from the ninth floor, tram 1/7, long commute over Peresyp, self-sufficient, football cages, "Северный" market, with a big belt of private houses below. People from here defend it fiercely.
- **Luzanivka.** Beach, park, five-storeys, a children's camp ("Moloda Hvardiia"), the shallowest warmest water: grandmothers' choice.

### 1.6 Outside

- **7th-kilometre market** — kilometres of stacked, coloured shipping containers with a shop in each lower one and stock above; streets named by colour (Зелёная, Синяя, Белая...). Opens at dawn, dead by 15:00. Closed on Fridays *(traditional; unsure for today)*.
- **Two Pillars** («Два Столба»), Zastava, Tiraspol highway: car market, trucks, dust.
- **Villages** (Usatove, Nerubaiske, Kryva Balka): houses of yellow cut limestone (мельничный камень), stone sheep-walls, catacomb openings in ravine sides, geese.
- **The limans.** Kuialnyk: pinkish brine, white salt crust, black healing mud, a row of ghostly sanatorium towers; wind. Khadzhybei: greener, dachas, tram 20 running through reeds («камышовый трамвай»).
- **Fields.** Sunflower (heads down, brown by late August), stubble, windbreaks of acacia and honey locust.

## 2. Building typology

Ids match `hints.buildings` in districts.json. Heights in metres. When OSM gives `building:levels`, trust it; footprint decides next: a 12 × 60 m bar with no tags in a "private" district is still a khrushchyovka or a barrack, not a cottage.

**The material under everything** is **ракушняк** (shell limestone, *черепашник*): warm yellow, porous, sawn into blocks about 38 × 18 × 18 cm. It shows wherever plaster has dropped, on every yard wall, fence, shed and blind end wall (*брандмауэр*). If in doubt, make the hidden side of a building ракушняк.

### 2.1 Historic families

**`empire_low` — early classicist house, 1810–1850s.** 2 storeys (sometimes 1 over a high basement). Storey 3.6–4.2; plinth 0.6–1.0 in lava or limestone. Windows 1.0 × 1.9, evenly spaced 2.4–2.8 m axis, flat plastered surrounds or a simple straight *sandrik*; string course between floors; plain cornice 0.4–0.5 projecting; low hip roof of painted tin seen only from afar. Centre or side **carriage arch** 2.8–3.2 wide, 3.5–3.8 high, semicircular, with cast-iron or stone wheel guards (*колесоотбойники*) at both feet. 0–1 balcony. Colours: ochre with white trim, cream, faded rose. Yard side: two-storey wooden glazed gallery on stone or iron posts, outside stair.

**`dokhodnyi` — income house (доходный дом), 1870–1914.** The default of the centre. 3–4 storeys, first floor 4.2–4.5, then 4.2, 4.0, 3.6. Rusticated ground floor with shop openings 2.0–2.6 wide; *piano nobile* with pediments or arched surrounds, keystone faces (*маскароны*), pilasters between windows; strong bracketed cornice 0.8–1.0 with an attic or parapet with balusters and corner urns/turret. Windows 1.1 × 2.2, two-leaf with a fixed transom — brown wood on some, white plastic on others, never identical down a facade. **Balconies** 1.0–1.3 deep on stone or iron consoles, wrought or cast railings with belly curve; every third one has flowerpots, a bike, laundry or DIY glazing. Bay windows (*эркер*) from the second floor at the corner. Entrance: 2.6–3.2 m double door with glass and grille, marble plaque, buzzer panel; next to it the yard arch with iron gates. Stair hall: marble steps worn hollow, floor tiles with Kharkiv patterns, iron rail. **Drainpipes** big, zinc, ending 20 cm above the pavement into a stone gutter crossing the footway. Roof: tin, oxide red or zinc, with brick/limestone chimneys, attic dormers, satellite dishes. Plaster cracks along the cornice, darker damp zone in the lowest metre.

**`artnouveau` — «модерн», 1900–1914.** 4–5 storeys. Asymmetric; wide tripartite windows, horseshoe or whiplash window heads, glazed tile bands (green, blue), female masks, chestnut-leaf stucco, wavy parapets, iron like plant stems. Colours: pistachio, grey-blue, pale terracotta with white. Found on Marazliivska, Kanatna, Sadova, Pushkinska/Italiiska, Otrada.

**`courtyard_low` — Moldavanka house.** 1 storey (2 with gallery). Street wall 4.0–5.0 to the eaves, windows 0.9 × 1.6 low over the pavement with **wooden or tin shutters** painted green, blue or brown, bars, lace, a cat, pots of aloe. Every 15–25 m a gate: iron sheet, two leaves + wicket, with a crooked house number and a "Осторожно, злая собака". Walls limewashed: cream, sky, ochre, worn at elbow height to bare stone. Roof: 25–30° gable parallel to the street, slate *шифер*, old Marseille tiles on some, or tin. Yard side: row of separate doors each with 2–4 steps, porch canopy of tin or corrugated plastic, gas pipe in yellow running everywhere at 2.5 m, meters, wooden stairs to gallery, vine. Yard surface: lava slabs, brick, cobble, patched concrete with a drain down the middle.

**Courtyard side of the centre (`courtyard_wing`).** Behind each dressy facade: wings 2–4 storeys, 5–6 m deep, one-room wide, around a court 6–10 m across. **Open or glazed galleries** (*галерейки*) in wood with small panes on every floor, iron or wood outside stair, common toilets once at the end, a **well-head or cistern cover** (*оголовок колодезя/цистерны* — OSM maps about 15) in carved limestone, a tap with a stone trough, cellar hatches (*мина*, entrances to basement tunnels), sheds with padlocks, a fig or vine, cats 2–6 per yard.

### 2.2 Soviet and new

**`stalinka` 1936–1957.** 3–5 storeys × 3.3. Plastered, straw/cream/ochre, some faced with limestone; rusticated base, cornice, small balconies with balusters or cast grilles, arched passage 2 storeys tall, star/wheat/anchor reliefs, corner turrets on key crossings. Tin hip roof. Entrances on the yard side with heavy brown doors.
**`stalinka_low`.** 2 storeys, 8–12 flats, hip roof in slate, tiny pediment, wood porch, yard with sheds; workers' settlements at Sudnobudivne, Zastava, Peresyp. Yellow with white corners.
**`khrushchyovka` 1959–1970s.** 5 storeys × 2.7–2.8 (h ≈ 14.5), 12 m deep, 3–6 entrances 13–15 m apart. Odesa speciality: many are **sawn limestone large blocks or limestone brick** (warm yellow, visible joints), others silicate white brick or panels. Windows 1.3 × 1.45 and balcony pairs in vertical strips from the 2nd floor; balconies 0.8 × 3.0 with sheet/flat-bar railings, two-thirds glazed or boxed in, each its own way: brown wood, white plastic, corrugated blue, vagonka. Flat or low-slope roof with parapets, antennas, chimneys for gas water heaters. Entrance: concrete slab canopy on 2 posts, metal door with code lock, bench each side, painted flowerbed, wall of post boxes behind. End walls blank with insulated patches in random colours («утепление квадратиком») — the single most characteristic modern detail: a patch of mint, a patch of peach, a patch of grey.
**`brick_9`.** 9 × 2.8, silicate or yellow brick tower or bar, loggias.
**`panel_9` 1970–80s.** 9 × 2.8 = 26 m, length 60–250 m in joined sections, 12 m deep. Panel joints as dark tar lines every 2.7–3.2 × 2.8 m, grey-cream pebble or paint; recessed loggias with coloured screens (faded blue, brown, ochre), small stair windows staggered half a floor, rooftop lift houses 3 m, roof parapet. Ground floor of avenue-facing blocks turned into shops with stairs and awnings. Some with blue/white glazed tile. End walls: murals or a big faded number.
**`panel_16`.** 16 × 2.8 = 46 m point towers 25 × 25 m or bars; open smoke-free balconies on the stair side.
**`public_soviet`.** Schools (3 storeys, H or П plan, big windows, yard wall), polyclinics, cinemas (glass front, mosaic), universams (6 m glass box), palaces of culture. Mosaics welcome.
**`highrise_new` 2003→.** 16–25 storeys, 3.0–3.3 each, monolith frame, coloured render in 2–3 tones (white + terracotta, cream + chocolate), strips of tinted glazing in balconies, a decorative "crown", ground-floor pharmacies, AC boxes in baskets, barrier + guard booth, playground of rubber tiles, almost no trees. Local developers' "Pearl" series and Kadorr towers with huge coloured glass and gold letters stand all along the coast.
**`elite_new`.** 5–9 storeys of stone cladding inserted in the centre pretending to be old; too clean.

### 2.3 Houses

**`private_house`.** 1 storey, 8 × 10 m, plinth 0.5, eaves 3.0, hip or gable roof 30° of grey шифер, 2–3 street windows 1.2 × 1.4 with white or blue surrounds, limestone or clay-plastered, veranda with small panes, summer kitchen, shed, outhouse, cellar mound. Fence 1.8–2.0 on the street line: limestone blocks with metal gate, or painted sheet; bench outside the gate; gas pipe over the gate; vine pergola behind.
**`cottage_new`.** 2–3 storeys, 12 × 14, brick, metal-tile roof with many hips, stone fence 2.5 with brick piers, cameras, thujas.
**`dacha`.** 1–2 storeys, mixed boards and brick, green paint, 6 соток of apricots, water tank on a frame.
**`village_house`.** Long limewashed house end-on to the street, blue plinth line and window trims, summer kitchen, hay, geese.
**German colony house** (Chornomorka/Lustdorf, Lymanka, Malodolynske): long one-storey gabled stone house, gable to street with two windows and a small attic window with a date, tall chimney, high stone wall and arched gate alongside.

### 2.4 Other

**`sanatorium`** — 1920s–1970s: white columns and loggias or glass-and-concrete slabs 5–9 floors in a park; gates with plaster urns. **`resort_hotel`**, **`nightclub`** — white decks, sails, trusses, palms, LED. **`beach_cafe`** — container or timber deck, reed awning. **`beach_cabin`** — painted sheet changing cabins, spiral shape. **`factory`** — red/yellow brick 1880–1910 with arched steel-sash windows, or 1960s concrete frame with ribbon glazing; chimneys 30–50 m with white-red bands. **`warehouse`** — limestone port stores with segmental arches; metal sheds. **`silo`** — port elevator, 40–60 m bank of grey cylinders. **`market_hall`**, **`kiosk_row`** — §8. **`container_row`** — 7-й км: 40-ft containers two high, painted, roofed passage 4–6 m. **`garage_shed`** — rows of 3 × 6 × 2.4 m garages, limestone or steel, rust-red doors with numbers. **`port_office`**, **`pavilion`**, **`chapel`** — as named.

### 2.5 Weathering and add-ons (all old families)

Split AC units with drip stains (one per 2–3 flats), bundles of black cable sagging along the cornice line and across the street, enamel plates of different decades, satellite dishes, yellow gas pipes, tin window awnings, memorial plaques, plaster repairs in the wrong colour, "Продаж / Оренда" banners on balconies, shutters repaired with a different plank, grapevine reaching the third floor, netting under dangerous balconies *(use sparingly)*.

## 3. Trees, pavements, lamps, street metal

### 3.1 The five trees of Odesa

| Id | Local name | Look | Where |
|---|---|---|---|
| `platanus` | платан | 18–25 m, camouflage bark, huge leaves that crunch from August | Italiiska (Pushkinska), Frantsuzkyi Bvd, Prymorskyi Bvd, City Garden edge, Marazliivska, Oleksandrivskyi avenue |
| `robinia` | **белая акация** — *the* city tree of songs | 10–15 m, dark furrowed trunk, airy feather leaves; white hanging blossom mid-May | everywhere: Bazarna, Arnautskas, Uspenska, Moldavanka, Slobidka, slopes |
| `sophora` | софора (japanese acacia) | like robinia but dense and darker; **cream blossom in July–August** drifting on pavements — use this for the summer scene | Sofiivska, Preobrazhenska, Shevchenko Park, the centre generally |
| `aesculus` | каштан | 12–16 m, by late August already rust-edged; first conkers in September | Prymorskyi Bvd inner rows, Frantsuzkyi, Pyrohivska, descents |
| `tilia` | липа | 12–18 m neat oval | Deribasivska, Yevropeiska, Stalinist streets |

Second row: `celtis` (каркас, tough grey trunk; Marazliivska, parks), `catalpa` (big leaves, "macaroni" pods; City Garden, Hretska), `ulmus`, `acer`, `populus` (Lombardy and black poplars in factory belts and 1960s yards; June fluff), `morus` (шелковица; pavements stained purple in June), `juglans` (грецкий орех; every private yard), `prunus_armeniaca` (**жердёла/абрикос**, July fruit on the asphalt), `ailanthus` (weed tree in every ruin), `elaeagnus` (маслина, silver; slopes, beaches, Fontan), `cotinus` (скумпия, slope thickets turning red in October), `tamarix`, `pinus_nigra` (sanatoria), `picea_pungens` (blue spruce in front of official buildings), `vitis_pergola` (grapes over yards: «Изабелла», «Лидия» — ripe, dark, scented from late August).

Trunks are **whitewashed to 1.2–1.5 m** in spring; by August the white is dusty and chipped. Tree pits 1 × 1 m, edged with stone or a low iron frame, often used as an ashtray, a cat's bed or somebody's flowerbed with a "Не топтать" note. Crowns are pruned for trolley wires on tram and trolley streets.

By street (natives will check): Deribasivska — lindens, acacias, a few planes, catalpas by the garden. Italiiska — planes in two unbroken rows. Prymorskyi — planes and chestnuts in alleys. Frantsuzkyi — planes and lindens. Rishelievska — acacia, sophora, gaps. Kanatna, Bazarna — acacia. Oleksandrivskyi — planes in the median. Tairova/Kotovskoho avenues — poplar, maple, ash, thin young lindens.

### 3.2 Pavement and carriageway

- **Lava slabs.** Dark blue-grey volcanic slabs, irregular rectangles about 40–70 cm by 30–100, worn like soap, sunken at the joints, shiny after rain. Traditionally said to have come from Italy as ship's ballast. They survive in patches: older streets of the centre, thresholds of arches, yards. Use them as *islands* in asphalt, not as an even floor.
- **Sett (`брусчатка`), carriageways, from OSM `surface=sett`:** Frantsuzkyi Bvd (3 km), Italiiska (1.6), Nizhynska (1.4), Devolanivskyi Descent, Yevreiska, Pavla Zelenoho (Koblevska), Kovalska (Kuznechna), Kiry Muratovoi (L. Tolstoho), Spyrydonivska, Kulykove Pole edge, Karantynnyi Descent; rougher cobble on Vsevoloda Zmiienka (Dvorianska), part of Yevreiska and Hretska. Deribasivska is flat-dressed cobble. Dark basalt/granite cubes, fan or straight courses.
- **ФЭМ** concrete tiles: grey and dull red "bricks" and "dog-bones" — new pavements in the centre, Preobrazhenska, Arcadia, Health Trail edges.
- **Asphalt**: the rest, patched in rectangles, soft at 14:00 in August with heel marks and bottle caps pressed in. Kerbs: granite 15–20 cm wide in the centre, concrete elsewhere, limewashed or white-yellow in front of official places.
- **Stone gutters** across footways from every drainpipe: 20 cm half-round channel.
- **Manholes:** round cast iron 60 cm; old ones with maker's names and dates of Odesa foundries — keep lettering generic («ОДЕССА», «ВОДОКАНАЛ», «ГТС», «К»); one in ten sits 5 cm low and clanks under cars. The old round **«дождеприёмник»** grilles at kerbs.

### 3.3 Lamps and street metal

`historic_iron` — black-green cast posts 4–5 m with 1–5 lantern heads: Prymorskyi, Deribasivska, City Garden, Soborka, Teatralna, Sabaneiev Bridge. `wall_bracket` — an arm on a facade or a **lamp hung on a wire over the middle of the street** (typical for narrower centre streets and Moldavanka: a cone of light swinging in the wind). `sodium_mast` — grey concrete or steel 8–10 m with cobra head, warm orange. `led_mast` — cold white on main avenues. `wood_pole` — concrete/wood pole with one lamp in private streets. `park_globe` — white ball on a thin post, one in three broken. `floodlight` — port, yards.

Tram and trolley **catenary** hangs from wall rosettes in the centre (iron flower-shaped plates on facades) and from masts elsewhere; plus telephone and internet cables. The sky over a central street is never empty.

Street name plates: white on dark blue, Ukrainian («вул. Дерибасівська»), with bilingual/English on tourist streets; old enamel «улица Чижикова» or «ул. Советской Армии» ghosts survive in arches. House numbers: blue enamel with a small street name line, and a lamp-box variety «ліхтар» with triangular house-shaped top from the 1950s.

Also: green-painted **"пивные/квасные" barrels** on wheels (yellow, «КВАС»), ice-cream freezers under umbrellas, cast-iron **pump-room (бювет)** pavilions with free artesian water and people queueing with 6-litre bottles, round advertisement columns, blue post boxes «Укрпошта» (yellow today), orange/blue payphone hoods with no phone.

## 4. Transport

### 4.1 Tram — the city's nervous system

Broad gauge (1524 mm) ⁽ʷ⁾, overhead wire, electric since 1910 ⁽ʷ⁾. Routes as in OSM (`routes.json`); numbers never change in people's heads even when the city changes them.

| No. | Termini | Along | What natives associate |
|---|---|---|---|
| 1 | Tsentrolit — Chornomorskoho Kozatstva | the whole of Peresyp and beyond | factory shifts |
| **5** | Central bus station — **Arcadia** | Staroportofrankivska, Panteleimonivska past the station and Pryvoz, **Frantsuzkyi Bvd**, Henuezka | *the* beach tram; rubber rings, sand on the floor |
| 6 | Chornomorskoho Kozatstva — Luzanivka | Peresyp | the northern beach tram |
| 7 | 28th Brigade St (Kotovskoho) — 11th st. Liustdorfska | end to end, about 29 km ⁽ʷ⁾ | the longest one; you can sleep and wake in another climate |
| 10 | Tyraspolska Sq — Rabina St | Cheryomushky | |
| 12 | Oleksiivska Sq — Slobidskyi market | Slobidka | |
| 13 | Shkilnyi — Starosinna | past the cemeteries | |
| 15 | Oleksiivska Sq — Slobidskyi market via Tyraspolska/Nizhynska | rattles through the old town | |
| **17** | Kulykove Pole — 11th st. Velykyi Fontan | Fontanska Road | |
| **18** | Kulykove Pole — 16th st. — 411th Battery | Fontanska Road to the end, single track among dachas | the dacha tram; buckets of apricots |
| **20** | Khersonskyi Skver — Khadzhybei Liman | single track through reeds | **«камышовый трамвай»**, the most beautiful ride |
| 21 | Zastava II — Tyraspolska Sq | Moldavanka | |
| 26, 31 | Starosinna — 11th st. Liustdorfska / Liustdorf | Liustdorfska Road | to Chornomorka beach |
| 27 | Liustdorf — Rybnyi Port ferry | seaside steppe, on request stops | |
| 28 | Pastera — Shevchenko Park | crosses the centre: Torhova, Koblevska, Uspenska side | tiny centre line |

Conflict between sources: a night service list ⁽ʷ⁾ also shows route 3; OSM does not have it. Use OSM.

**Cars.** Tatra **T3** in many rebuilds is 90 % of the picture: two-car trains on 7, 18, 5 in summer; single otherwise. Then K1 (single long, folding doors), the rebuilt low-floor-middle **«Одиссей»** (since 2018 ⁽ʷ⁾) and the three-section **«Одиссей Макс»** (4 cars ⁽ʷ⁾). Interior: red or brown plastic single seats, handrails wrapped, a doll and icon at the driver, hatch open. **Colours are not confirmed by any source found**: follow STYLE.md; variety is right, since many cars wear full advertising wraps.
**Sound:** rising motor whine of the T3 in three steps, compressor clatter, *dzin-dzin* of the foot bell, squeal on the loops (Tyraspolska, Starosinna, Arcadia).
**Infrastructure:** Belgian-era brick substations and iron tram shelters survive and are OSM-mapped (`tram_shelter` in places.json); depot no. 1 at Vodoprovidna 1, museum at Oleksiivska Sq ⁽ʷ⁾. Tracks: in-street setts or asphalt in the centre, sleepers in grass along Fontanska and Liustdorfska, dust and wild barley between rails.
**Tickets:** a conductor (кондуктор) with a bag, fare 15 UAH since December 2024 ⁽ʷ⁾. In-game 15.

### 4.2 Trolleybus

2 Novoselskoho — Shevchenko Park; 3 Shevchenko Park — Zastava I; 7 Arkhitektorska — Novoselskoho; 8 station — Superfosfatnyi (Peresyp); 9 Rishelievska — Inglezi via Shevchenka avenue; 10 Prymorska — station — Inglezi; 12 Arkhitektorska — airport. Cars: old ZiU-9 «рогатый» with rounded square nose, Trolza, Škoda. Poles come off at Tyraspolska; the driver climbs out with gloves.

### 4.3 Marshrutka

White, yellow or multi-colour Bohdan and Etalon small buses, earlier Mercedes Sprinter vans. In OSM: 120, 127, 148, 149, 150, 168, 175, 191, 208, 232a, 242, 259, 601, 78 (Pryvoz — Tairova), 6 (7th km — Zabolotnoho in Kotovskoho). Numbers a native will name first: **150, 175, 168, 242, 127, 148, 191, 9, 146**. Route numbers 9 and 146 are from memory *(unsure whether still running)*. Front plate with a number and a column of place names («ПРИВОЗ · Ж/Д ВОКЗАЛ · АРКАДИЯ · ТАИРОВА»). Entry by the front door, pay the driver, coins handed forward, shout **«На остановке!»**.

### 4.4 Station, port, air

- **Odesa-Holovna.** Terminus: trains come *in* and stop at buffers. 10 passenger tracks, 6 platforms, 500 m ⁽ʷ⁾. Blue-and-yellow long-distance cars, the "Chornomorets" Kyiv train, green-and-older locals. Conductresses at every door with a cup and a list. When a train leaves people walk along it.
- **Sea Terminal.** On a mole at the foot of the Potemkin Stairs: glass and concrete slab with sail-like hall, the hotel "Odesa" tower (closed, dark at night) and small St Nicholas church at the tip.
- **Pleasure boats.** «Хаджибей»-type two-deck launches, white with blue; route sea terminal — Lanzheron — Otrada — Arcadia — 10th/16th Fontan (July–August; loudspeaker guide, "Мурка" and "Шаланды" on tape).
- **Funicular** beside the Potemkin Stairs: opened 1902; today's double inclined lift, two glazed cabins, 2005 ⁽ʷ⁾; about 130 m.
- **Otrada cable car** 1971, ~425 m, ~6 min, tiny open two-seat gondolas painted with cartoon characters in bright colours ⁽ʷ⁾; from the clifftop by the Moorish arch to the beach. It creaks. OSM way w56739070 gives the exact line.
- **Airport** — old 1961 terminal (columns, stucco) and the long new glass one.

### 4.5 Cars

By the kerb in August: Zhiguli 2101–2107 (white, cherry, sand), 2109 «зубило», Moskvich 412, Zaporozhets 968 under a tarp; Lanos and Sens (*the* Ukrainian car of the 2000s, silver, green, taxi), Nexia, Lacetti, Aveo, Octavia, Passat B3–B5, Golf II–III, Sprinter vans; black Prado, Lexus, G-class at Arcadia and near the Opera. Plates: white with blue strip and trident, region **BH** or **HH**; older **ВН**; black Soviet ones on dead cars. Taxi roof lamps are magnetic. Driving: hazard lights mean "thank you", "sorry" and "I live here".

## 5. Landmark dossiers

OSM keys in brackets. Colours are approximate sRGB for material tints. Dimensions marked ⁽ʷ⁾ checked; others estimate from the footprint and photographs known generally, so prefer the footprint.

**1. Duke de Richelieu** [w837004076]. The first monument of the city, by Ivan Martos, 1828. A slim young Roman in a toga and laurel wreath, bronze gone dark green-brown; **left hand holds a scroll, right arm open towards the sea and the stairs**, palm down-forward. Slightly larger than life, the figure is small: visitors are always surprised. Square plinth of polished pink-grey granite with chamfers, three brass bas-reliefs (Agriculture, Commerce, Justice), on the south-west side a round iron patch with a cannonball marks 1854. Low steps; children sit on them. Position: on the axis of the stairs, the centre of a half-round square between two identical curved palaces. **Joke:** seen from the second hatch (OSM viewpoint n5936596989) the scroll reads as something else. Do it as an unmarked hatch and let guides giggle.

**2. The semicircular palaces** (Boulevard 6 and 7). Twin 3-storey concave façades by Avraam Melnikov, late 1820s–30s; giant order of Ionic columns/pilasters over a smooth ground floor, triangular-free flat cornice, straw/ochre `#E3CD98` with white; mirror symmetrical about the Duke.

**3. Potemkin Stairs** [r9432108]. 192 steps, 10 flights and landings, 142 m long, 27 m high, 12.5 m wide at the top and 21.7 at the foot ⁽ʷ⁾ — so from above you see only landings and the sides look parallel; from below only steps, an endless pyramid. Grey-pink granite treads worn at the edges, 2 m stone parapets in stepped sections, wide enough to sit on. Left (going down): funicular and shrubs; right: Istanbul Park terraces, white stone, water, tulip beds. Bottom: Prymorska street, traffic, crossing to the terminal. 

**4. Prymorskyi Boulevard.** 500 m, gravel-tile walks, four tree rows, stone balustrade in sections, iron benches facing the port; from the city hall in the south-east to Vorontsov's palace in the north-west. 

**5. City Hall / Old Exchange** [w187865612]. White-cream temple front, Boffo and Toricelli, 1830s: open **double-row Corinthian portico** recessed between two side blocks, statues of **Mercury and Ceres** in the niches, a **clock** over the cornice with reclining figures of Day and Night. The chime plays Dunaievskyi's "Odesa, my city" melody on the hour. In front: small Pushkin fountain-bust and the cannon.

**6. Pushkin fountain at the Duma** [n2113415467]. 1888–89, granite pedestal, bronze bust facing down the boulevard (that is, *with his back to City Hall*: "the Duma gave no money for him"), dolphin-like spouts; **Gun of HMS "Tiger"** [n2113415462]: black iron barrel on a low wooden naval carriage, 1904.

**7. Opera** [w28850133]. Fellner & Helmer, 1887 ⁽ʷ⁾. Drum-like curved front of three storeys: heavy arcaded base with Tuscan order; loggias; lighter top with Ionic columns ⁽ʷ⁾; projecting high **portico-porch** with a big arch topped by **Melpomene in a chariot drawn by four panthers** ⁽ʷ⁾ (dark bronze); lower side groups Orpheus with a centaur and Terpsichore teaching a girl ⁽ʷ⁾; by the entrance Comedy and Tragedy on tall pedestals ⁽ʷ⁾; round niches with busts of Pushkin, Glinka, Griboiedov, Gogol ⁽ʷ⁾. Oval low **dome** behind the front, zinc-grey `#7E8884` with lantern, stage-house higher behind. Walls warm cream-sand `#DDCDA8`, details lighter `#EFE6CF`; gilding inside only. Side entrances with their own porches and stairs. Setting: a sloped square, Rishelievska's axis hitting the porch; side lawn with acacias and a musical fountain; Pale-Royal behind. At night: warm floodlight from below; the most beautiful thing in the city.

**8. Pale-Royal** [w541701663]. Hidden small green square behind the Opera, low 1840s arcades, cafés, **Amor and Psyche** in white marble, cats.

**9. Archaeological Museum and Laocoön** [w160116249; n3903490661]. Pale yellow single-storey-looking classicist building with six Corinthian-like columns and pediment, 1883; white marble copy of the Laocoön group in the round bed in front.

**10. Vorontsov Palace and Colonnade** [w1044305432; w38138388]. Boffo, 1820s. Two-storey cream palace with a rounded portico, lions at the steps; 60 m further on the cliff edge the free-standing **belvedere**: a gently curved, double row of smooth white Tuscan columns with a flat entablature, open to sky on both sides, steps at the ends. The number of columns is not given in the sources found: count on a photograph. View: practical harbour, container cranes, lighthouse. Lions, brides, sunset.

**11. Teshchyn (Mother-in-law's) Bridge** [w810076096]. Pedestrian, 1968–69 ⁽ʷ⁾, plain modern thin deck on slim supports over Viiskovyi Descent, sources quote ≈137 m ⁽ʷ, weak⁾; painted iron railings solid with **padlocks**. It sways when people jump. Legend: a party secretary built it to get to his mother-in-law's pancakes (or to be able to leave quickly).

**12. Shah's Palace** [w160454437]. 1852, F. Gonsiorovskyi; English-Gothic in pale yellow limestone: thin octagonal turrets, crenellated parapet, pointed windows, on the ravine edge. A Persian shah lived there 1909–20.

**13. House with Atlantes (Falz-Fein)** [w160454359, n5137663351]. Hoholia 7, c. 1899–1901, L. Vlodek & S. Landesman ⁽ʷ⁾. Four storeys, blue-grey/greenish plaster and white; at the corner entrance **two muscular Atlantes back to back/half-turned holding a star-studded globe** as a console under the bay window. The globe with stars is the point. Quiet leafy street.

**14. The flat house («дом-стена», «ведьмин дом»).** Vorontsovskyi lane 4 ⁽ʷ⁾ (one source: 5), by Teshchyn Bridge. Four storeys, ochre; a normal façade meeting a blind side at a very sharp angle, so that from the lane it is one wall thick. Place an exact viewpoint.

**15. Hotel Londonska** [r6438649]. Boulevard 11, 1828/1846 Boffo; 3 storeys, light yellow with white Renaissance surrounds, a glazed porch; marble stairs and a courtyard with fountain under old trees.

**16. Passage** [r2181453]. Vlodek, 1898–1900 ⁽ʷ⁾. Corner of Deribasivska and Preobrazhenska, four storeys outside, three in the gallery ⁽ʷ⁾, warm grey-beige. L-shaped **glass-roofed gallery** ⁽layout ʷ; the roof is general knowledge⁾, walls overloaded with stucco: nymphs, garlands, Atlantes, Mercury; on the Deribasivska parapet **Hermes on a locomotive and Diana/Fortune on a ship** ⁽ʷ⁾. The corner dome burnt in 1901 and **was not rebuilt** ⁽ʷ⁾: do not add it. Floor worn tiles; shops with glass fronts; pigeons inside.

**17. Russov House** [w160458342]. Sadova 21, 1897–1900. Four-storey corner Baroque in cream-white with raspberry-pink wall `#C98A7E`, balconies, caryatids, corner **turret with a green-grey dome**; ground floor: the old Haievskyi pharmacy. Restored after a fire in 2009.

**18. Libman House** [r5828015]. Opposite corner, Preobrazhenska/Sadova; Edmund Mesner, 1888; long, three-storey, corner cupola with clock-like roundel, pale ochre; the former Fanconi-rival café Libman below.

**19. Transfiguration Cathedral** [w187922260]. Rebuilt 1999–2010 on the 1808/1837/1903 pattern: plan about 90 × 45 m, **bell tower 72 m** ⁽ʷ⁾ at the west: three diminishing square tiers, cupola, gold cross. White and pale yellow plaster, grey domes *(tint unsure)*, porticoes. Around: Soborna Square — planes, benches, chess, flower beds, **Vorontsov** [n5974376085]: bronze marshal on tall granite block, 1863.

**20. City Garden** [n4406909665]. Bandstand rotunda, dry jets fountain, cast **lion and lioness** with cub [n3902355419, n3902355420], catalpas, painters. At the Deribasivska edge: **Utiosov** [n2115557499] — bronze, sitting on a bench with an arm along the back, hat... there is always somebody's arm round him; **a telephone kiosk beside with songs** *(may not work)*; **the Twelfth Chair** [n2115557494] — a lone bronze Hambs chair on a paving plate, opened 1 April 1999 ⁽ʷ⁾; **Utochkin** [n2374069150] — small bronze aviator-cyclist by the cinema he frequented, about to launch a paper plane; **"Odesa Time"** clock [n3902355418].

**21. De Ribas** [n2613267448]. Bronze man in 1790s uniform with a spade and a plan, at the start of Deribasivska, 1994.

**22. Philharmonic (New Exchange)** [r5758629]. Bernardazzi, 1894–99, "Doge's palace" Venetian Gothic–Renaissance ⁽ʷ⁾: striped pale and rose stone, **wide loggia** with Carrara marble columns, painted **ceiling with zodiac signs** in the porch, starry vault; acoustics famously bad (it was built so brokers couldn't be overheard). Opposite: **Bristol** [r5758628] — 1899, dark-pink and white Baroque with caryatids over the door, corner turret.

**23. Kirche of St Paul** [w160465495]. 1897; single tall tower with green spire, round arches, yellowish and white; on Lutheranskyi lane; rebuilt 2010; Teofil Richter, the pianist Sviatoslav's father, was organist here before the war.

**24. Synagogues.** *Main (Or Sameach)* [w38072380], Yevreiska 25: 1850s, Florentine style, pale sand, big round arched windows, restrained attic. *Brodska* [w327659088], Zhukovskoho 18: 1863, heavy Florentine-Gothic limestone, corner turrets with small domes, long the city archive; weathered grey-yellow.

**25. Fine Arts Museum** [w424509788]. Potocki palace, 1820s: six-column Corinthian portico, pale yellow, curved wings around a cour d'honneur; underneath, a **grotto** with a fake waterfall.

**26. Literature Museum & Sculpture Garden** [w160116271, w387009956]. Gagarin palace, 1850, with a Golden Hall. Garden: comic bronzes added every 1 April. **Rabinovich** — tiny, the size of a chess piece on a column, look for him through a loupe ⁽ʷ⁾; Antilopa-Gnu; Syoma and his boat; "To the Odesan of the future" – an empty chair *(list partly from memory)*.

**27. Railway Station** [w391034396]. Rebuilt 1952 by L. Chuprin ⁽ʷ⁾ after the 1884 original. Symmetrical П plan, two storeys, long pale-yellow façade `#EAD9A6` with white columns; **central block with grey-blue dome on a drum**, broad stairs; statues on the parapet; clock *(detail unsure; check photographs)*; name in Ukrainian. Behind it open platforms with iron canopies.

**28. St Panteleimon's** [w1551551908]. 1890s, directly before the station: neo-Byzantine, light Maltese-looking stone, stripes, arched windows, five blue-green domes; bells mix with train announcements.

**29. Pryvoz Fruit Passage** [w391034401]. 1913, F. Nesturkh ⁽ʷ⁾: **four two-storey blocks linked by arches and wrought gates** ⁽ʷ⁾ around a cross of covered aisles; plastered limestone, cream/ochre with rust-brown trim, medallions with fruit. Details in §8.

**30. Unknown Sailor** [w388589552]. **21 m obelisk of red granite**, 9 May 1960 ⁽ʷ⁾, over an eternal flame, looking at the sea from the end of the Alley of Glory (tombstones with names in two rows, clipped trees). School cadets stand guard on ceremonial days.

**31. Vorontsov Lighthouse** [n703128124]. White smooth cylinder on the Quarantine mole end, about 26–27 m, **red lantern**, Fl(3) red 12 s ⁽ʷ⁾; iron causeway; waves break around it in winter.

**32. Lanzheron arch** [w323235980]. White, 1820s–30s gateway of Count Langeron's dacha: three-bay Doric arch with cannon at the feet, at the top of the descent. Beach: huge **grey stone balls** [n4371126005 nearby], concrete fan steps, dolphinarium.

**33. Moorish arch** [w1191715546]. Horseshoe arch in a white-yellow wall, turret, blue details, gate of a lost dacha at Otrada; cable-car station next to it.

**34. Arcadia.** New alley 2013–: granite tiles, palms in tubs, central dancing fountains, arched white entrance gate, twin colonnade with cafés; sea stairs; "Itaka" amphitheatre with fake Greek columns [w335008521], "Ibiza" white caves [w505747170].

**35. Filatov Institute** [w389211329]. 1939/50s, long white-cream Stalinist-classic body with columned portico, blue spruces and roses; patients with one eye bandaged and radiant faces.

**36. Film Studio** [w215537125; chapel etc.]. Frantsuzkyi 33. 1907/1919; low pavilions, painted gate, stars' plaques; courtyard props: a carriage, a lamp-post from nowhere.

**37. Chornomorets Stadium** [w439144333]. 2011; white oval bowl set into the park slope over the old 1935 stadium site, 34 000 blue-and-black seats, translucent canopy, open view to the sea roads.

**38. TV tower** [w409948785]. 199 m ⁽OSM⁾ red-white lattice, 3rd station area; red lights at night: a compass for the whole south.

**39. Monastery and lighthouse, 16th station** [w372033823; w843698439]. White walls, pale-blue and gold domes, bell gate, vineyards to the cliff, a fine white lighthouse tower inside the estate line.

**40. Partisans' Catacombs, Nerubaiske** [n865237157]. A quarry mouth in a yellow limestone face, wooden props, black tunnel 1.8 m high, tool marks, wall drawings of ships. 14 °C, silence.

**41. Orange** [n3899135576]. 2004: big metal orange cart/chariot, with a slice opened on Emperor Paul inside and little Odesa buildings on top; "monument to the bribe". Stands on Mykhaila Zhvanetskoho Boulevard now ⁽ʷ⁾.

**42. Sailor's Wife** [n2374069148]. Bronze woman and child at a balustrade looking out to sea, sea terminal. **Golden Child** [n2374069149] — huge baby breaking out of a shell-like husk, E. Neizvestnyi, 1995; locals call it «Кинг-Конг» or worse and love it regardless.

**43. Vera Kholodna** [n3272793190], bronze film star in a hat, Preobrazhenska near Soborna. **Babel** [n3902381925], seated on steps, writing, a wheel rolling by, corner of Rishelievska and Zhukovskoho opposite his house.

**44. Demolished or changed.** The Founders' monument (Catherine) on Yevropeiska Square and Suvorov were dismantled in 2022: the square now has a bed and flag. The lost corner dome of the Passage; Shustov's old signs; the 1902 funicular cabins; "Gambrinus" moved cellar. Flagged `gone` in places.json.

## 6. People

**August dress.** Light, unbothered. Men 40+: shorts, vest or short-sleeve check shirt undone, sandals (socks optional and defended), a gold chain, belly carried with dignity, small bag (*барсетка*) in the older generation. Women 50+: flowered cotton house-dress (*халат*) in the yard, sundress and hat outside, gold earrings always. Young: linen, oversized T-shirts, white sneakers, tattoos; girls dressed for the evening from 18:00 — heels on setts are a sport. Port: overalls, hi-vis. Everyone tanned except programmers and tourists (pink).

| Who | Where / when | Look | Manner |
|---|---|---|---|
| Pryvoz seller | Pryvoz 5:00–16:00 | apron, headscarf or visor, bum-bag, sleeves of another cloth | leans over the counter, touches your wrist, never stops talking while weighing |
| Fish lady | fish rows | rubber apron and boots, knife, scales on arms | hands on hips; throws a fish on the scale with a slap |
| Handcart man | Pryvoz aisles | vest, cap, iron cart | «Ноги!» |
| Babushka, bench | every entrance 9–12, 17–22 | housedress, cardigan in 30 °C, stick, slippers | arms folded under bosom, head follows passers-by in perfect unison |
| Domino men | yards | vests, tracksuit bottoms, glasses on forehead | slam, silence, uproar |
| Chess men | Soborna | hats, waistcoats, ancient briefcases | thinking = rocking; hands behind the back for kibitzers |
| Lads on haunches | arches, kiosks, stops of outer districts; after 18:00 | three-stripe suit, flat cap or crop, pointed shoes or slides, seeds | squat with flat heels, wrists on knees, spit husks neatly; look up, not at you |
| Fisherman | piers, Quarantine breakwater | camouflage hat, vest, bucket | unmoving; answers without turning |
| Beach vendor | waterline | hat with neck flap, cool-box, dark brown | sings; feet never burn |
| Beach matriarch | Luzanivka, Lanzheron | large swimsuit, cucumber or leaf on nose | feeding someone |
| Taxi man | station, Deribasivska | key ring, vest | leans on own bonnet |
| Conductor | tram | hi-vis or cardigan, bag, roll | walks a swinging car without holding |
| Marshrutka driver | — | sunglasses, bare elbow out of window, towel | drives, counts change, phones, smokes |
| Guide | the Duke, courtyards | umbrella, small loudspeaker | walks backwards |
| Musician | City Garden, Boulevard | hat, open case | plays to whoever is oldest |
| Lovers | balustrade | — | sit on parapets, legs over |
| Sailor's family | sea terminal | — | wave until it is a dot |
| Wedding | Opera, colonnade; Fri–Sun | — | uncle directs photographer |
| Old intellectual | Frantsuzkyi, book market, Philharmonic | pressed linen jacket, string bag with a book and kefir | gives you directions for twenty minutes |
| Students | Pastera, Polytechnic | — | coffee in paper cups, sitting on steps |
| Runners, pole walkers | Health Trail | — | greet each other |
| Patrol police | centre | black uniform, cap | in pairs, polite, thumbs in vest |

**Mannerisms.** Talking is done with both hands; if hands are full, bags are put down first. Distance between talkers 60 cm. Questions answered with questions. Volume does not mean anger. Shoulder shrug with both palms up = "I ask you!". Index finger raised = a story is coming. Standing in the middle of the pavement to talk is normal; others flow round. People comment on strangers' purchases, children and shoes, and mean it kindly. Mothers feed. Men kiss cheeks when meeting. Cats get "кис-кис-кис" and a name.

**Avoid.** Caricature: no fiddler on every corner, no "таки" in every line, no accent spelled out as a joke. Odesa laughs first at itself; the characters are clever, tired, tender.

## 7. Odesa speech

The phrase book is data: `src/systems/gazetteer/phrases.ts`. All lines were written for this game or are common city sayings; none are quoted from a book, song or stand-up routine.

**Grammar to imitate.** «за» for "about" (*расскажи за жизнь*); «с» for "at" after laughing (*смеяться с меня*); «иметь» for "have" (*я имею вам сказать*); «до» for "to" (*иди до мамы*, from Ukrainian); «шо», «та», «шоб»; reversed order for weight (*Так вы таки приехали?*); a question for an answer; diminutives for food (*рыбка, синенькие, помидорчик*); polite «вы» with an insult and «ты» with love; «мадам», «мужчина», «женщина» as address. Soft г is fricative [ɣ]; stressed vowels drawn out, sentence rises at the end.

**Dose.** Roughly: Pryvoz and yards strong; tram and taxi medium; young people light; shop staff, police and students Ukrainian or plain Russian. On screen: original line with gloss, tone selects gesture and pitch.

### 7.1 Pryvoz sellers

Women 45–70 in aprons, gold teeth possible, voice trained by forty summers. They address everyone as «мужчина», «женщина», «красавица», «рыбонька», «сынок».

| Line | Gloss | Tone |
|---|---|---|
| Мужчина, шо вы ходите? Вы подойдите! | Man, why are you walking about? Come over! | loud |
| Женщина, попробуйте, это же мёд, а не дыня! | Ma'am, taste it, that's honey, not a melon! | loud |
| Рыбонька, бери, себе в убыток отдаю. | Little fish, take it, I'm giving it away at a loss. | sly |
| Синенькие! Молоденькие, без горечи! | Little blue ones (aubergines)! Young, no bitterness! | loud |
| Микадо! Настоящий микадо, не с парника! | Mikado tomatoes! Real mikado, not greenhouse! | loud |
| Руками не мацайте, глазами смотрите. | Don't paw it, look with your eyes. | grumbling |
| Шо вы его давите? Он вам шо, звонок? | Why are you squeezing it? Is it a doorbell to you? | teasing |
| Сегодня утром ещё на кусте висел. | This morning it was still hanging on the bush. | proud |
| Брынзочка! Овечья, коровья, малосольная! | Brynza cheese! Sheep, cow, lightly salted! | loud |
| Пробуйте, за пробу денег не берём. Пока. | Taste, we don't charge for tasting. Yet. | teasing |
| Домашняя колбаска, сама бы ела, та деньги нужны. | Home-made sausage; I'd eat it myself, but I need the money. | sly |
| Берите два кило, вы такой худой, шо мне больно смотреть. | Take two kilos, you're so thin it hurts to look. | warm |
| Для вас — как для родной. | For you — the price for family. | sly |
| Не проходим мимо, проходим сюда! | Don't pass by, pass over here! | loud |
| Абрикос на варенье, последний, завтра уже не будет! | Apricots for jam, the last ones, none tomorrow! | loud |
| Кавун с Херсонщины, на разрез! | Watermelon from the Kherson fields, I'll cut one to show! | loud |
| Женщина, вы уже третий раз спрашиваете, цена не похудела. | Ma'am, that's the third time you ask; the price hasn't lost weight. | teasing |
| Это лук? Это не лук, это слёзы радости. | Is that onion? That's not onion, that's tears of joy. | teasing |
| Я вам кладу с верхом, шоб вы за меня помнили. | I'm heaping it up so you'll remember me. | warm |
| Кулёчек надо? Кулёчек — отдельно. | Need a little bag? The bag is extra. | sly |
| Поди сюда, моя хорошая, я тебе шось скажу за эту черешню. | Come here, my dear, I'll tell you something about these cherries. | warm |
| Сало! С прорезью! Само во рту разговаривает! | Salo! Streaky! It talks in your mouth by itself! | loud |
| Такого укропа вы в супермаркете даже не понюхаете. | You won't even get to smell dill like this in a supermarket. | proud |
| Творог жирный, честный, как моя свекровь. Шучу, просто жирный. | Curd cheese, rich, honest as my mother-in-law. Joking — just rich. | teasing |

### 7.2 Haggling: the seller answers

Haggling is a courtesy. A buyer who does not haggle is slightly insulting.

| Line | Gloss | Tone |
|---|---|---|
| За такие деньги я вам могу только показать. | For that money I can only show it to you. | teasing |
| Вы пришли купить или поговорить? — И то, и то? Тогда садитесь. | Did you come to buy or to talk? Both? Then sit down. | warm |
| Почём? По деньгам. | How much? For money. | teasing |
| Шо значит дорого? А вы видели, где у нас море? И то недорого! | What do you mean expensive? Have you seen the sea we have? And even that's cheap! | ironic |
| Я уже уступила. Вы шо, не заметили? | I've already come down. Did you not notice? | sly |
| Не делайте мне смешно, у меня губа потрескана. | Don't make me laugh, my lip is chapped. | ironic |
| Хорошо, забирайте, но никому не говорите. | Fine, take it, but don't tell anyone. | sly |
| Идите, идите, обойдите весь Привоз и вернётесь. | Go, go round the whole Pryvoz; you'll be back. | proud |
| О, вернулись. Я же говорила. | Oh, you're back. I told you. | proud |
| За эту цену вы имеете рыбу, меня и хорошее настроение. | For this price you get the fish, me and a good mood. | warm |
| Мужчина, это не цена, это обида. | Sir, that's not an offer, that's an insult. | grumbling |
| Шо ты мне делаешь нервы с самого утра? | Why are you doing nerves to me first thing in the morning? | grumbling |
| Скидка? Скидка — это когда я с вас меньше смеюсь. | A discount? A discount is when I laugh at you less. | teasing |
| Ладно, шоб не нам, не вам — пополам. | All right, so it's neither ours nor yours — split the difference. | warm |
| Сдачи нет. Возьмите петрушку. | I've no change. Take some parsley. | neutral |
| Вы меня без ножа режете. С ножом стою тут я. | You're cutting me without a knife. I'm the one with the knife here. | ironic |

### 7.3 Buyers

Odesa housewives with a wheeled bag. Their weapon is doubt.

| Line | Gloss | Tone |
|---|---|---|
| А шо они у вас такие грустные? | And why are they so sad-looking? (about vegetables) | teasing |
| Она свежая или вы её успокаиваете? | Is it fresh, or are you just calming it down? | teasing |
| А если я возьму два? А если три? А если просто посмотрю? | And if I take two? Three? And if I just look? | sly |
| Мне покушать, а не в музей. | I want it to eat, not for a museum. | ironic |
| На том конце дешевле. | It's cheaper at the other end. | sly |
| Взвесьте мне так, шоб я не плакала дома. | Weigh it so that I don't cry at home. | teasing |
| Отрежьте, но не от того бока, шо на меня смотрит. | Cut some, but not from the side that's looking at me. | teasing |
| Я тут сорок лет хожу, вы мне будете рассказывать? | I've been coming here forty years, and you'll tell me? | proud |
| Муж сказал: без бычков домой не приходи. | My husband said: don't come home without gobies. | warm |
| А палец на весах — он тоже по той же цене? | And the finger on the scales — is that the same price? | sly |
| Шо вы хотите за эту курицу? А шо хочет она? | What do you want for this chicken? And what does she want? | ironic |
| Хорошо, уговорили. Полкило. | Fine, you talked me into it. Half a kilo. | warm |

### 7.4 Fish rows

The loudest place in the city: wet concrete, ice, scales on forearms.

| Line | Gloss | Tone |
|---|---|---|
| Бычок! Живой бычок! Ещё ругается! | Goby! Live goby! Still swearing! | loud |
| Тюлечка! Свежая тюлечка, жарить с хвостами! | Sprats! Fresh sprats, fry them tails and all! | loud |
| Камбала черноморская, шипы считайте сами! | Black Sea turbot, count the spines yourself! | loud |
| Рачки, рачки! Мелкие, как моя пенсия! | Shrimps, shrimps! Small as my pension! | loud |
| Глосик! Кто хочет глосика? | Flounder! Who wants a nice little flounder? | loud |
| Рыба свежая, она ещё не знает, шо она на Привозе. | The fish is so fresh it doesn't know it's at Pryvoz yet. | teasing |
| Шо вы ей в глаза смотрите? Вы на ней жениться хотите? | Why are you looking into its eyes? Do you want to marry it? | teasing |
| Она не пахнет, она рассказывает за море. | It doesn't smell, it's telling you about the sea. | ironic |
| Почистить? Почистим. С разговором — дороже. | Clean it? We'll clean it. With conversation it costs more. | teasing |
| Скумбрия своего посола, во рту тает, на рубашку капает. | Mackerel of our own salting: melts in the mouth, drips on the shirt. | proud |
| Мидия с Дофиновки, утром ныряли! | Mussels from Dofinivka, dived for this morning! | loud |
| Осторожно, ноги! Вода! | Mind your feet! Water! | loud |
| Кефаль сегодня аристократка, руками не трогать. | The mullet is an aristocrat today, no touching. | ironic |

### 7.5 Babushkas on the bench

Entrance bench in Cheryomushky or by the gate in Moldavanka. They have no phones because they do not need them.

| Line | Gloss | Tone |
|---|---|---|
| О, пошла. А юбка где? | There she goes. And where's the skirt? | grumbling |
| Это чей? Это Людкин. Весь в отца, такой же голодный. | Whose is he? Lyudka's. Just like his father, always hungry. | warm |
| Наркоман. — Та не, это программист с третьего. | A junkie. — No no, that's the programmer from the third floor. | ironic |
| Здрасьте-здрасьте. А шо это вы так поздно? | Hello-hello. And why are you so late? | sly |
| Я не сплетничаю, я констатирую. | I don't gossip, I establish facts. | proud |
| При мне она два раза замуж выходила. | I've seen her get married twice. | sly |
| У меня давление, а она мне за погоду. | I've got blood pressure, and she talks to me about weather. | grumbling |
| Сядь, посиди. Куда бежишь? Всё уже там. | Sit down a while. Where are you running? It's all there already. | philosophical |
| Кушал? По глазам вижу, шо не кушал. | Have you eaten? I see in your eyes you haven't. | warm |
| Раньше море было мокрее. | The sea used to be wetter. | philosophical |
| Дай бог здоровья вашей маме, как она там? | God give your mother health, how is she? | warm |
| Не дай бог такое счастье, как у неё. | God forbid such happiness as hers. | ironic |
| Он музыкант? Горе матери. | He's a musician? Poor mother. | ironic |
| Кошку не трогай, она тут прописана. | Leave the cat alone, she's a registered resident. | warm |
| Шо слышно? — Та шо слышно. Всё слышно. | What's heard? — What's to hear. Everything's heard. | ironic |
| Такая жара, шо даже не хочется никого ругать. | Such heat you don't even feel like scolding anyone. | grumbling |
| Вот вырастешь — поймёшь. Или не поймёшь. | You'll grow up and understand. Or you won't. | philosophical |
| Скорая приехала. К кому? Не к нам? Ну, слава богу. | The ambulance has come. For whom? Not us? Well, thank God. | worried |
| Вы за мой возраст не спрашивайте, я сама сбилась. | Don't ask about my age, I've lost count myself. | teasing |

### 7.6 Tram: conductor and passengers

Conductor: a woman with a bag over the stomach and a roll of tickets. Tram «пятый» to Arcadia is packed with inflatable rings.

| Line | Gloss | Tone |
|---|---|---|
| Оплачиваем проезд! Кто ещё не порадовал? | Fares please! Who hasn't made me happy yet? | loud |
| Молодой человек, вы платили или мне показалось? | Young man, did you pay or did I imagine it? | teasing |
| Проходим в середину, там тоже Одесса! | Move down the middle, that's Odesa too! | loud |
| Середина свободная, шо вы стоите, как на свадьбе? | The middle's empty, why are you standing like at a wedding? | loud |
| Билетик сохраняем до конца поездки и жизни. | Keep your ticket to the end of the trip and of life. | teasing |
| Вы выходите? — А шо, есть варианты? | Are you getting off? — Why, are there options? | ironic |
| Вы на следующей встаёте? Нет? Тогда давайте меняться. | Getting off at the next? No? Then let's swap places. | neutral |
| Женщина, уберите ваш арбуз, он сидит, а я стою. | Ma'am, remove your watermelon; it's sitting and I'm standing. | grumbling |
| На Аркадию идёт? — Идёт. Вы тоже можете, но медленно. | Does it go to Arcadia? — It does. So can you, but slowly. | teasing |
| Откройте заднюю! Заднюю откройте! | Open the back! The back door! | loud |
| Закройте окно, дует! — Откройте, дышать нечем! | Shut the window, there's a draught! — Open it, there's no air! | loud |
| Он не едет, он думает. | It isn't moving, it's thinking. | ironic |
| Трамвай — не жена, следующий придёт. | A tram isn't a wife; another one will come. | ironic |
| Передайте за проезд, будьте добреньки. | Pass my fare along, be so kind. | warm |
| Мадам, вы мне стоите на ноге. — Я извиняюсь, а на чём мне стоять? | Madam, you're standing on my foot. — I beg pardon, what else should I stand on? | teasing |
| Станция шестнадцатая Фонтана, конечная. Дальше только море. | Sixteenth station of the Fontan, terminus. Beyond is only the sea. | official |
| Осторожно, двери закрываются. Сами. Иногда. | Careful, doors closing. By themselves. Sometimes. | ironic |
| Мне два: на меня и на внука, он худой, на полтора поедем? | Two: me and my grandson; he's thin, can we ride for one and a half? | sly |
| Пацаны, с подножки слезли! | Boys, off the footboard! | loud |

### 7.7 Marshrutka

Yellow or white minibus. Radio chanson, icon, fringe on the windscreen, change passed hand to hand. The call to stop must be shouted.

| Line | Gloss | Tone |
|---|---|---|
| На остановке! | At the stop! (please stop) | loud |
| На остановке остановите, пожалуйста! | Stop at the stop, please! | loud |
| За светофором, если можно! | After the lights, if you can! | loud |
| Возле «Копейки» выпустите! | Let me out by Kopiika (supermarket)! | loud |
| Передайте за одного. — За двух с двадцатки. | Pass on for one. — For two out of a twenty. | neutral |
| Кто передавал с пятидесяти? | Who passed a fifty? | loud |
| Дверью не хлопать! Это не холодильник! | Don't slam the door! It's not a fridge! | loud |
| Сильнее хлопай! Ещё раз! | Slam it harder! Again! | grumbling |
| Там сзади местечко есть! — Та где, на коленях? | There's a little spot at the back! — Where, on someone's lap? | teasing |
| Шеф, на Таирова идёт? | Boss, going to Tairova? | neutral |
| Через Посёлок? Через, через. Садись уже. | Via Posiolok (Kotovskoho)? Via, via. Get in already. | grumbling |
| Деньги на ходу не передаём, у меня две руки! | Don't pass money while we're moving, I've two hands! | grumbling |
| Я же кричала «на остановке»! — Мадам, вы кричали душой. | But I shouted "at the stop"! — Madam, you shouted with your soul. | ironic |
| Пробка? Это не пробка, это Пересыпь. | A traffic jam? That's not a jam, that's Peresyp. | philosophical |
| На седьмой километр, без остановок, ещё двое! | Seventh kilometre, non-stop, two more! | loud |
| Не напирайте, все поедут! Не сегодня, так завтра. | Don't push, everyone will go! If not today, tomorrow. | ironic |

### 7.8 Lads on their haunches

Three-stripe tracksuit, flat cap or crew cut, seeds. Tone: theatrical menace that collapses into friendliness. Never real threat, no slurs.

| Line | Gloss | Tone |
|---|---|---|
| Э, братан, сигаретки не будет? | Hey bro, got a ciggie? | cheeky |
| Слышь, есть позвонить? | Listen, got a phone to make a call? | cheeky |
| Ты с какого района? | What district are you from? | cheeky |
| Ты шо такой загадочный? | Why are you so mysterious? | cheeky |
| Семки будешь? Угощайся, та нормально всё. | Want seeds? Help yourself, it's all good. | warm |
| Слышь, а кого ты тут знаешь? — Меня? О, теперь знаешь. | Listen, who do you know around here? — Me? Well now you do. | teasing |
| Не, ну ты видел? Ты это видел? | No, did you see that? Did you see it? | loud |
| Мелочь есть? На маршрутку не хватает. Третий день. | Got change? I'm short for the marshrutka. Third day now. | ironic |
| Та не кипишуй, мы культурно сидим. | Don't fuss, we're sitting here in a cultured way. | cheeky |
| С Молдаванки? Та ты шо! А Серого знаешь? | From Moldavanka? No way! Know Seryi? | warm |
| На кортах сидеть — это не спорт, это медитация. | Squatting isn't sport, it's meditation. | philosophical |
| Мать звонит. Тихо все. Да, мам. Кушал, мам. | It's mum calling. Everyone quiet. Yes, mum. I ate, mum. | tender |
| Пацан сказал — пацан сделал. Завтра. | A lad said it, a lad did it. Tomorrow. | ironic |
| Ты дерзкий или просто заблудился? | Are you bold or just lost? | cheeky |
| Скинь трек, шо у тебя играет? | Send me that track, what's playing? | warm |
| Чисто за Одессу поговорить. | Just to have a chat about Odesa. | warm |
| Дядя, вам помочь или вы сами упадёте? | Uncle, need help, or will you fall over by yourself? | teasing |
| Слышь, велик красивый. Не, я просто говорю. | Nice bike. No, I'm only saying. | cheeky |

### 7.9 Fishermen on the pier

Lanzheron, Otrada and the Fontan breakwaters from 5:00. Folding stool, bucket, vest, transistor.

| Line | Gloss | Tone |
|---|---|---|
| Тише, вы мне бычка пугаете. | Quieter, you're scaring my goby. | grumbling |
| Клюёт? — Клевало. Пока вы не спросили. | Biting? — It was. Until you asked. | ironic |
| Вчера вот такой был! — А руки помыл? | Yesterday I had one THIS big! — And did you wash your hands? | teasing |
| Бычок — рыба умная, но жадная. Как мой кум. | The goby's a clever fish but greedy. Like my chum. | philosophical |
| Низовка пришла, вода ледяная. | The cold upwelling's come, water's icy. | grumbling |
| Ставридка пойдёт на закате, сиди. | The scad will come at sunset, sit. | philosophical |
| Не на рыбу хожу, хожу от Зины. | I don't come for the fish, I come from Zina. | ironic |
| Креветку на крючок — и думай о вечном. | Shrimp on the hook, and think of eternity. | philosophical |
| Кота не гони, он в доле. | Don't chase the cat, he's got a share. | warm |
| Ветер с моря — к вечеру раскачает. | Wind off the sea; there'll be a swell by evening. | neutral |
| Глоссик! Мелкий. Иди подрасти, приведи папу. | A flounder! Small. Go grow up, bring your dad. | warm |
| Закинь подальше, там им интереснее. | Cast further, it's more interesting for them there. | teasing |
| Это не улов, это намёк. | That's not a catch, that's a hint. | ironic |

### 7.10 Beach vendors

Walk the waterline with a cool-box or a tray, sing-song, each with a personal melody. Barefoot or in socks.

| Line | Gloss | Tone |
|---|---|---|
| Рачки, рачки! Варёные рачки! | Shrimps, shrimps! Boiled shrimps! | loud |
| Кукуруза! Горячая кукуруза, молодая, сладкая! | Corn! Hot corn, young, sweet! | loud |
| Пахлава медовая! Трубочки со сгущёнкой! | Honey baklava! Wafer rolls with condensed milk! | loud |
| Пахлава медовая, для девушек бедовая! | Honey baklava, for girls who are trouble! | teasing |
| Пиво, рыбка, холодная вода! | Beer, dried fish, cold water! | loud |
| Семечки, орешки, тараночка! | Sunflower seeds, nuts, dried roach! | loud |
| Креветочки! Бычки вяленые! Кому к пиву? | Prawns! Dried gobies! Who needs some with beer? | loud |
| Мороженое! Кто ещё не простудился? | Ice cream! Who hasn't caught cold yet? | teasing |
| Женщина, не спите, сгорите! Возьмите кукурузу! | Ma'am, don't sleep, you'll burn! Have some corn! | teasing |
| Катаемся на банане! Последний банан на сегодня! | Banana boat rides! Last banana of the day! | loud |
| Горячие пирожки! С капустой, с картошкой, с любовью! | Hot pies! Cabbage, potato, love! | loud |
| Соль дать? Соль бесплатно, за улыбку. | Want salt? Salt's free, for a smile. | warm |
| Лежачок, зонтик, тень почти даром! | Lounger, umbrella, shade almost for nothing! | loud |

### 7.11 On the beach

Families encamped since seven with tomatoes, eggs and a watermelon buried in wet sand.

| Line | Gloss | Tone |
|---|---|---|
| Выйди из воды, у тебя губы синие! — Не синие! | Out of the water, your lips are blue! — They're not! | loud |
| За буйки не заплывать! Мужчина в красном, я вам! | No swimming past the buoys! Man in red, I mean you! | official |
| Вода как? — Как молоко. — Тёплое? — Нет, мутное. | How's the water? — Like milk. — Warm? — No, cloudy. | ironic |
| Посмотрите за вещами, мы на минутку. | Watch our things, just for a minute. | neutral |
| Подвиньте вашу подстилку, вы лежите на моём солнце. | Move your mat, you're lying in my sun. | teasing |
| Помидорчик с солью, яичко — и жить можно. | A tomato with salt, an egg, and life is bearable. | warm |
| Я не толстая, я на отдыхе. | I'm not fat, I'm on holiday. | proud |
| Мама, медуза! — Она тоже отдыхает, не трогай. | Mum, a jellyfish! — She's on holiday too, leave her be. | warm |
| Ещё пять минут! — Уже было пять минут! | Five more minutes! — You've had five minutes! | loud |
| Намажь спину. Не там. Ниже. Господи, дай сюда. | Do my back. Not there. Lower. Lord, give it here. | grumbling |
| Кто насыпал песка в арбуз? | Who got sand in the watermelon? | grumbling |
| Мы на Ланжерон ещё с дедушкой ходили. | We used to come to Lanzheron with Grandad. | tender |

### 7.12 Courtyard, balcony to balcony

Conversations at 15 metres without raising the eyebrows, only the voice. Everyone is a participant.

| Line | Gloss | Tone |
|---|---|---|
| Роза! Роза, у тебя горит! | Roza! Roza, something's burning at yours! | loud |
| Сёма, ты дома? — Нет! — Тогда спускайся! | Syoma, are you home? — No! — Then come down! | teasing |
| Циля, шо у вас на обед? — А шо? — Пахнет. — Приходите. | Tsilya, what's for lunch? — Why? — It smells. — Come over. | warm |
| Чья это простыня на моём винограде? | Whose sheet is that on my grapevine? | loud |
| Воду дали? — Дали. — Холодную? — А вы хотели сразу счастье? | Is the water on? — It is. — Cold? — You wanted happiness all at once? | ironic |
| Я не кричу, я разговариваю! | I'm not shouting, I'm talking! | loud |
| Уберите вашего кота с моей машины! — Он не мой, он общий! | Take your cat off my car! — He's not mine, he's communal! | loud |
| Соседка, луковица есть? Завтра отдам две. | Neighbour, got an onion? I'll return two tomorrow. | warm |
| Весь двор знает, один он не знает. | The whole yard knows, he alone doesn't. | sly |
| Рыба! — стучит костяшкой так, шо третий этаж просыпается. | "Fish!" — he slams the domino so hard the third floor wakes up. | loud |
| Дядя Жора, сделайте тише! — Это не я, это Кобзон! | Uncle Zhora, turn it down! — It's not me, it's the radio singer! | teasing |
| Закройте ворота, кошки выйдут! — Они сами закроют. | Shut the gate, the cats will get out! — They'll shut it themselves. | teasing |
| Компот вынесла, пейте, пока холодный. | I've brought out compote, drink while it's cold. | warm |
| Вы к кому? К Лёве? А он вам должен? | Who are you here for? Lyova? Does he owe you money? | sly |
| Тридцать лет живём через стенку, и я ещё удивляюсь. | Thirty years wall to wall, and I'm still surprised. | ironic |
| Не топчите, я здесь бархатцы посадила! | Don't trample, I planted marigolds here! | grumbling |
| Бельё снимайте, дождь идёт! — Где? — Над Слободкой! | Take the washing in, rain's coming! — Where? — Over Slobidka! | loud |
| Наш двор — это не двор, это театр. И буфет. | Our yard isn't a yard, it's a theatre. With a buffet. | proud |
| Кто опять мой стул взял? — Стул стоял! — Стул стоял на моём месте! | Who took my chair again? — It was standing there! — In my place! | grumbling |
| Мадам Кац, вы сегодня шикарны. — А вчера? | Madame Katz, you look splendid today. — And yesterday? | teasing |

### 7.13 Mothers and grandmothers calling children

From a window, about 19:30–21:00, with a rising tune on the last syllable.

| Line | Gloss | Tone |
|---|---|---|
| Саша-а! Домой! Кушать! | Sashaaa! Home! Food! | loud |
| Я кому сказала?! | Who am I talking to?! | loud |
| Ещё пять минут! — Я тебе дам пять минут! | Five more minutes! — I'll give you five minutes! | loud |
| Боренька, иди кушать, суп стынет, бабушка плачет! | Borenka, come and eat, the soup's cooling, granny's crying! | loud |
| Надень панамку, солнце! | Put your sun hat on! | worried |
| Я шо, замёрз? — Нет, ты хочешь кушать! | Why, am I cold? — No, you're hungry! | teasing |
| Не бегай, вспотеешь! Не сиди, простудишься! | Don't run, you'll sweat! Don't sit, you'll catch cold! | worried |
| Утонешь — домой не приходи! | If you drown, don't bother coming home! | ironic |
| Мама, скинь попить! | Mum, throw down something to drink! | loud |
| Настя, додому! Бабуся вареників наліпила! | Nastia, home! Granny's made varenyky! | loud |
| Руки покажи. А теперь помой и покажи ещё раз. | Show your hands. Now wash them and show me again. | grumbling |
| Весь в море, а кто дома будет? | He's all sea, that one; and who'll be at home? | tender |

### 7.14 Chess players on Soborka

Old men, clocks, a ring of advisers who know better.

| Line | Gloss | Tone |
|---|---|---|
| Ходите уже, я старею. | Move already, I'm ageing. | ironic |
| Думай, думай. Дома подумаешь, шо сказать жене. | Think, think. At home you'll think what to tell your wife. | teasing |
| Не подсказывать! — Я не подсказываю, я страдаю. | No prompting! — I'm not prompting, I'm suffering. | ironic |
| Конём ходи! — Каким конём? — А, уже нет коня. | Move the knight! — What knight? — Ah, no knight any more. | teasing |
| Шах. — Вижу. — И мат. — Это мы ещё посмотрим. | Check. — I see. — And mate. — We'll see about that. | teasing |
| Партия на интерес: проигравший слушает. | We play for stakes: the loser has to listen. | sly |
| Я этот дебют видел ещё при Хрущёве. | I saw this opening back under Khrushchev. | proud |
| Взялся — ходи. | You touched it, you move it. | grumbling |
| Он не проиграл, он уступил старшему. | He didn't lose, he yielded to his elder. | ironic |
| Часы нажми, гроссмейстер. | Press the clock, grandmaster. | teasing |

### 7.15 Football arguers

The Soborka corner where Chornomorets has been discussed for decades. Hands do half the work.

| Line | Gloss | Tone |
|---|---|---|
| Шо это за игра? Моя тёща быстрее бегает. | What kind of game is that? My mother-in-law runs faster. | grumbling |
| «Черноморец» — чемпион! В душе. | Chornomorets are champions! In the soul. | proud |
| При Прокопенко они летали! | Under Prokopenko they flew! | proud |
| Вы за футбол говорите или за жизнь? — А какая разница? | Are you talking about football or life? — What's the difference? | philosophical |
| Судья? Какой судья? Он же слепой! — Он не слепой, он приезжий. | Referee? What referee? He's blind! — Not blind, from out of town. | ironic |
| Дайте мне мяч и новое колено, я вам покажу. | Give me a ball and a new knee, I'll show you. | proud |
| Билет на матч — это как в театр, только плачут все. | A match ticket is like the theatre, only everyone cries. | ironic |
| Я на этом стадионе вырос! | I grew up in that stadium! | proud |
| Ты мне цифры не говори, я игру видел. | Don't quote me numbers, I saw the game. | grumbling |
| Молодые, научатся. — Они уже десять лет молодые! | They're young, they'll learn. — They've been young ten years! | grumbling |

### 7.16 Taxi drivers

By the station and Deribasivska: key ring on a finger, belly, local history degree by experience.

| Line | Gloss | Tone |
|---|---|---|
| Такси! Недорого! Куда едем? | Taxi! Not expensive! Where to? | loud |
| До Аркадии? Для вас — как до Румынии, но с ветерком. | To Arcadia? For you, the price to Romania, but with a breeze. | sly |
| Ремень? Накиньте, шоб красиво было. | The seat belt? Put it on, for looks. | teasing |
| Я тут сорок лет езжу, навигатор у меня учился. | I've driven here forty years; the sat-nav learned from me. | proud |
| Сейчас по Канатной, там стоит. По Маразлиевской — там красиво стоит. | Kanatna's jammed now. Marazliivska's jammed too, but beautifully. | ironic |
| Вы к нам в гости или домой? | Are you visiting us or coming home? | warm |
| Домой, значит. Ну, с возвращением. | Home, then. Well, welcome back. | tender |
| За счётчик не волнуйтесь, волнуйтесь за дорогу. | Don't worry about the meter, worry about the road. | teasing |
| Это не яма, это лежачий полицейский наоборот. | That's not a pothole, it's a speed bump inside out. | ironic |
| Приехали. Вот вам море, вот вам я. | We're here. There's your sea, here's your bill. | teasing |
| Тариф ночной. — Сейчас шесть вечера! — У меня рано темнеет. | Night rate. — It's six in the evening! — It gets dark early in my car. | sly |
| Окно откройте — вот вам кондиционер. | Open the window, there's your air conditioning. | teasing |

### 7.17 Tourists and those who answer them

Visitors ask literally, natives answer with a question.

| Line | Gloss | Tone |
|---|---|---|
| Скажите, а как пройти на Дерибасовскую? — А зачем вам? | How do I get to Deribasivska? — What do you need it for? | teasing |
| Вы таки на ней стоите. | You are, as it happens, standing on it. | ironic |
| А где тут Потёмкинская лестница? — Идите прямо, пока не упадёте. | Where are the Potemkin Stairs? — Go straight until you fall. | teasing |
| Сколько тут ступенек? — Сто девяносто две. Вниз. Вверх — больше. | How many steps? — A hundred and ninety-two. Down. Up, it's more. | teasing |
| Сфотографируйте нас с Дюком! | Take our picture with the Duke! | neutral |
| Посмотрите на Дюка с люка. Все смотрят. | Look at the Duke from the manhole. Everyone does. | sly |
| Это правда, что здесь всё дешевле? — Правда. Но не вам. | Is it true everything's cheaper here? — True. But not for you. | teasing |
| А море далеко? — В Одессе море недалеко даже зимой. | Is the sea far? — In Odesa the sea's not far even in winter. | proud |
| Вы одесситка? — А по мне не слышно? | Are you an Odesan? — Can't you hear it? | proud |
| Почему вы отвечаете вопросом на вопрос? — А как надо? | Why do you answer a question with a question? — How should one? | ironic |
| Экскурсия через пять минут, катакомбы, дворики, анекдоты включены! | Tour in five minutes: catacombs, courtyards, jokes included! | loud |
| Приезжайте ещё. Мы будем делать вид, шо скучали. | Come again. We'll pretend we missed you. | warm |

### 7.18 Police

Young patrol officers, black uniform, polite; Ukrainian on duty. The old city humour leaks through.

| Line | Gloss | Tone |
|---|---|---|
| Доброго дня. Патрульна поліція. Ваші документи, будь ласка. | Good day. Patrol police. Your documents, please. | official |
| Ви знаєте, чому я вас зупинив? | Do you know why I stopped you? | official |
| Тут стоянка заборонена. — А всі стоять! — От я до всіх і йду. | No parking here. — But everyone's parked! — And I'm on my way to everyone. | ironic |
| Пристебніться, будь ласка. | Fasten your seat belt, please. | official |
| Проходимо, не затримуємось. | Move along, don't linger. | official |
| Громадянине, з фонтана вийдіть. | Sir, please get out of the fountain. | official |
| Музику тихіше, люди сплять. | Turn the music down, people are sleeping. | official |
| Капітане, на тротуарі не паркуються навіть катери. | Captain, even boats don't park on the pavement. | ironic |
| Я вас попереджаю. Перший раз — усно. | I'm warning you. First time, verbally. | official |
| Гарного вечора. І обережно на бруківці. | Have a good evening. And careful on the setts. | warm |

### 7.19 Street musicians

Accordion, sax, clarinet, violin; Deribasivska, City Garden, the Boulevard.

| Line | Gloss | Tone |
|---|---|---|
| Шо сыграть? За Одессу или за любовь? — Это одно и то же. | What shall I play? About Odesa or about love? — Same thing. | warm |
| Не проходите мимо искусства, оно тоже кушает. | Don't walk past art, it eats too. | teasing |
| Этот вальс танцевали ещё ваши бабушки. | Your grandmothers danced to this waltz. | tender |
| Деньги в футляр, аплодисменты — по желанию. | Money in the case, applause optional. | teasing |
| Дама в синем, это для вас! | Lady in blue, this one's for you! | warm |
| Скрипка старая, я тоже, но звучим. | The violin's old, so am I, but we still sound. | proud |
| Перерыв пять минут: у саксофона обед. | Five-minute break: the saxophone's having lunch. | teasing |
| Пойте, кто слова знает! Кто не знает — пойте громче! | Sing if you know the words! If you don't, sing louder! | loud |

### 7.20 Lovers on the Boulevard

After 20:00, balustrade side; ship lights behind.

| Line | Gloss | Tone |
|---|---|---|
| Смотри, корабль. — Я на тебя смотрю. | Look, a ship. — I'm looking at you. | tender |
| Ты замёрзла? — Нет. — А жаль. | Are you cold? — No. — Pity. | tender |
| Давай по лестнице вниз, а вверх — на фуникулёре. | Let's take the stairs down and the funicular up. | tender |
| Сколько звёзд! — Это порт. | So many stars! — That's the port. | ironic |
| Я тебе ракушку нашёл. Она с дыркой, на счастье. | I found you a shell. It's got a hole, for luck. | tender |
| Подпрыгни на Тёщином мосту. — Сам подпрыгни. | Jump on the Mother-in-law's Bridge. — Jump yourself. | teasing |
| Мама спрашивает, ты серьёзный? — Скажи маме, шо я с Молдаванки. — Лучше не скажу. | Mum asks if you're serious. — Tell her I'm from Moldavanka. — I'd better not. | teasing |
| Ходімо до моря, ще зовсім тепло. | Let's go to the sea, it's still quite warm. | tender |
| Останься до осени. | Stay until autumn. | tender |

### 7.21 At the station

Announcer first in Ukrainian; ladies with cardboard signs; porters.

| Line | Gloss | Tone |
|---|---|---|
| Комната у моря! Комнату кому? Со всеми удобствами! | Room by the sea! Who needs a room? All amenities! | loud |
| До моря пять минут! — Бегом? — На трамвае и с молитвой. | Five minutes to the sea! — Running? — By tram and with prayer. | ironic |
| Квартирка, посуточно, чистенько, хозяйка золотая — это я. | A flat, by the day, clean, golden landlady — that's me. | warm |
| Увага! Поїзд прибуває на першу колію. Нумерація вагонів з голови поїзда. | Attention! The train arrives at track one. Carriages are numbered from the head of the train. | official |
| Провожающие, выйдите из вагона! И не плачьте мне тут! | Those seeing off, leave the carriage! And no crying here! | loud |
| Пиши! Звони! Кушай! | Write! Call! Eat! | tender |
| Носильщик, носильщик! Чемодан сам не поедет! | Porter, porter! The suitcase won't go by itself! | loud |
| Пирожки в дорогу, домашние! | Pies for the journey, home-made! | loud |
| Я тебя узнал по походке. Наши так ходят. | I knew you by your walk. Our people walk like that. | tender |
| Банку с вареньем держи ровно, это тётя Фира передала. | Hold the jam jar level, Aunt Fira sent it. | warm |

### 7.22 Cafés, kiosks, kvas

From the yellow kvas barrel to a white tablecloth.

| Line | Gloss | Tone |
|---|---|---|
| Квас холодный! Маленький, большой, в свою тару! | Cold kvas! Small, large, in your own bottle! | loud |
| Вам кофе покрепче или поговорить? | Do you want your coffee strong, or a chat? | teasing |
| Форшмак сегодня хороший. Вчера тоже был хороший, но вчера съели. | The forshmak's good today. It was good yesterday too, but they ate it. | proud |
| Счёт? Куда вы спешите, вы же в Одессе. | The bill? Where are you hurrying, you're in Odesa. | warm |
| Икра из синеньких — это не закуска, это воспоминание. | Aubergine caviar isn't a starter, it's a memory. | philosophical |
| Рыбу фиш мама делала лучше, но мамы на кухне нет. | Mum made better gefilte fish, but Mum's not in the kitchen. | tender |
| Столик у окна? Все столики у окна, если любить. | A table by the window? Every table's by the window, if you love it. | teasing |
| С вас сто двадцать и доброе слово. | That's a hundred and twenty, and a kind word. | warm |
| Мороженое в стаканчике, как в детстве. | Ice cream in a wafer cup, like in childhood. | tender |
| Вам с собой или вы ещё посидите? | To take away, or will you sit a while? | neutral |

### 7.23 Port and sailors

Dockers, ship crews, pleasure-boat men at the sea terminal and Lanzheron pier.

| Line | Gloss | Tone |
|---|---|---|
| Прогулка по морю! Отходим через десять минут и как соберёмся! | Sea trip! Leaving in ten minutes, or when we fill up! | loud |
| Ланжерон, Отрада, Аркадия! Посадка на катер! | Lanzheron, Otrada, Arcadia! Boarding the launch! | loud |
| Не качает! Это вас качает. | It isn't rolling! It's you who's rolling. | teasing |
| Полгода в рейсе, а снится двор. | Half a year at sea, and I dream of the yard. | tender |
| На траверзе маяк, значит, дома. | Lighthouse abeam, so we're home. | tender |
| Конец подай! Да не тот! | Pass the line! Not that one! | loud |
| Боцман сказал «скоро». Это или час, или жизнь. | The bosun said "soon". That's either an hour or a lifetime. | ironic |
| Кран не человек, кран устаёт. | A crane's not a man; a crane gets tired. | ironic |
| Жена моряка — тоже моряк, только на берегу. | A sailor's wife is a sailor too, just ashore. | philosophical |

### 7.24 Starokinnyi flea market

Saturday and Sunday mornings, goods on blankets: taps, medals of nobody, parrots, gramophones.

| Line | Gloss | Tone |
|---|---|---|
| Работает? Конечно, работает. Дома работало. | Does it work? Of course it works. It worked at home. | sly |
| Это не ржавчина, это возраст. | That's not rust, that's age. | proud |
| Кран медный, довоенный, ещё вас переживёт. | A brass tap, pre-war; it'll outlive you. | proud |
| Попугай говорящий? — Говорящий, но не с каждым. | Does the parrot talk? — He talks, but not to just anyone. | teasing |
| Одну галошу продаёте? — А вдруг вам одна нужна. | You're selling one galosh? — What if you need just one? | ironic |
| Щеночка возьмите, он вас уже выбрал. | Take the puppy, he's already chosen you. | warm |
| Граммофон без трубы, труба без граммофона, договоритесь с соседом. | Gramophone without horn, horn without gramophone; talk to my neighbour. | teasing |
| Не нужна вещь? Нужна. Вы просто ещё не знаете. | You don't need it? You do. You just don't know yet. | sly |
| Рыбки, рыбки, вуалехвосты! Кормить не забывать! | Fish, little fish, veiltails! Don't forget to feed them! | loud |

### 7.25 Expressions for anyone

Sprinkle; one per conversation is enough. «Шо», «за» instead of «о» («расскажи за Одессу»), «с» instead of «над» («смеяться с меня»), «до» for «к», a question for an answer. Do not put «таки» in every sentence: that is how outsiders do it.

| Line | Gloss | Tone |
|---|---|---|
| Таки да. | Indeed, yes. | ironic |
| Таки нет. | Indeed, no. | ironic |
| Я вас умоляю. | I beg you. (= oh please, don't exaggerate) | ironic |
| Это две большие разницы. | Those are two big differences. (= entirely different things) | ironic |
| Не делайте мне нервы, их есть кому портить. | Don't do nerves to me; I have people for that already. | grumbling |
| Не делайте мне смешно. | Don't do funny to me. | ironic |
| Щоб я так жил! | May I live like that! (= I swear / how splendid) | warm |
| Шоб ты был здоров! | May you be healthy! (from blessing to exasperation) | warm |
| Слушай сюда. | Listen here (literally "to here"). | neutral |
| Ой вей. | Oy vey. | worried |
| Шо вы говорите! | You don't say! | ironic |
| Картина маслом. | An oil painting. (= what a scene) | ironic |
| Чтоб да, так нет. | So that yes — well, no. | ironic |
| Мне это надо? | Do I need this? | grumbling |
| Оно вам надо? | Do you need it? | philosophical |
| А шо такое? | And what's the matter? | teasing |
| Я имею вам кое-что сказать. | I have something to say to you. | sly |
| Или! | "Or!" (= and how! of course!) | proud |
| Беременная голова. | A pregnant head. (= an overloaded, muddled head) | grumbling |
| Ша! | Hush! | loud |
| Без паники, мы в Одессе. | No panic, we're in Odesa. | warm |
| Где-то так. | Somewhere like that. (= roughly so) | neutral |
| Чтобы вы так жили, как вы прибедняетесь. | May you live as well as you claim to be poor. | ironic |
| За что вы такое говорите? | What are you saying such a thing for? | worried |
| Ну, вы наглый. Мне нравится. | Well, you've got cheek. I like it. | teasing |
| Не морочьте мне голову. | Don't addle my head. | grumbling |
| Та ладно! | Oh come on! | teasing |
| Жить хорошо, а у моря — ещё дешевле. | Living is good, and by the sea it's even cheaper. | ironic |
| Я с вас не смеюсь, я с вами радуюсь. | I'm not laughing at you, I'm rejoicing with you. | teasing |
| Скажи мне за себя: где был, кого видел? | Tell me about yourself: where've you been, whom did you see? | warm |
| Одесса — это не город, это родственники. | Odesa's not a city, it's relatives. | proud |
| Уезжают все, а скучают поштучно. | Everyone leaves, but each one misses it separately. | philosophical |
| Ой, не смешите мои тапочки. | Oh, don't make my slippers laugh. | ironic |
| Жлоб — это не рост, это характер. | A boor: that's not size, it's character. | philosophical |
| Цимес! | Tsimes! (= the very best bit) | proud |
| Мансы это всё. | That's all tall tales (Yiddish-coloured "mansy"). | ironic |
| Халоймес. | Pipe dreams (Yiddish "khaloymes"). | ironic |
| Чистый гешефт, никакого обмана. Почти. | Pure business, no cheating. Almost. | sly |

### 7.26 Ukrainian in the street

Common among the young, in shops, officials, students, visitors from the region. Natural southern Ukrainian, not stage dialect.

| Line | Gloss | Tone |
|---|---|---|
| Доброго ранку! Свіжий хліб, ще теплий! | Good morning! Fresh bread, still warm! | warm |
| Підкажіть, будь ласка, де зупинка п'ятого трамвая? | Could you tell me where the number five tram stops? | neutral |
| Смачного! | Enjoy your meal! | warm |
| Пакет потрібен? Картка магазину є? | Need a bag? Got a store card? | neutral |
| Беріть херсонські кавуни, солодкі, як літо! | Take Kherson watermelons, sweet as summer! | loud |
| Ой, яке море сьогодні! | Oh, what a sea today! | warm |
| Обережно, бруківка слизька після дощу. | Careful, the setts are slippery after rain. | worried |
| Дядьку, а це справжній маяк? | Mister, is that a real lighthouse? | neutral |
| Я на Пересипу живу, мені до Лузанівки. | I live on Peresyp; I need Luzanivka. | neutral |
| Ходімо, бо трамвай піде! | Come on, or the tram will leave! | loud |
| Та нічого, заходьте, ми ще відчинені. | It's fine, come in, we're still open. | warm |
| Мені каву і тишу, будь ласка. | A coffee and some silence, please. | ironic |
| Бабусю, давайте допоможу з сумкою. | Granny, let me help with the bag. | warm |
| Дякую, сонечко. Дай тобі Боже здоров'я. | Thank you, sunshine. God give you health. | warm |
| Де ви так засмагли? — На дев'ятій Фонтану, на балконі. | Where did you get that tan? — Ninth Fontan, on the balcony. | teasing |
| Акація цвіте — значить, скоро екзамени. | The acacia's in bloom, so exams are near. | worried |

## 8. Food and trade

### 8.1 What a Pryvoz stall looks like

**Plan.** Entrances from Pryvozna and Panteleimonivska streets under arches; the Fruit Passage (1913) with four blocks; meat and dairy halls (1958 ⁽ʷ⁾): 8–10 m high, white tile walls to 2 m, clerestory light, rows of marble or steel counters, hooks; fish building and open fish rows; between them kilometres of kiosks and tables under blue, green and striped awnings patched with film. Aisle 1.8–2.5 m, always wet somewhere. Forty kinds of noise.

**Vegetable table.** Trestles or concrete counters 0.9 m high, 1.5–2 m per seller; oilcloth; pyramids: tomatoes stacked stem-down with one cut open to show the flesh, aubergines like polished shoes, peppers, new potatoes with earth, dill and parsley in bunches in a basin of water and sprinkled from a holed bottle. Cardboard price tags in thick marker: price per kilo with small curl of kopecks, plus adjectives: «СЛАДКИЙ», «ДОМАШНЯЯ», «МИКАДО», «БЕЗ ХИМИИ», «НАША!». Hanging scales, electronic scales, plastic bags on a hook, a thermos, a saucepan with lunch, a cat beneath.

**Fish row.** Sloping zinc trays with ice and wet cloth; gobies in heaps, live crayfish in basins, turbot with brown knobbly back and white belly, mussels in nets, tiny shrimps in a pile with a glass as measure; smoked mackerel gold on paper; dried *taranka* in strings; knives on wood stumps; hose.

**Dairy hall.** White coats and caps; brynza blocks in brine, tvorog on gauze like hills, smetana in enamel buckets with a ladle; "try" on the back of your hand.

**Spices and pickles.** Georgian and Uzbek men with paprika cones, churchkhela; Korean carrot and salads in basins; barrels of sour cabbage, pickled tomatoes and watermelon.

### 8.2 Season table (August is bold)

| Goods | Local word | When | Called out / remembered |
|---|---|---|---|
| Goby | бычок (кругляк, песчаник) | **all summer** | fried, with roe; in tomato sauce tins |
| Sprat | тюлька | spring, autumn | fritters (*биточки из тюльки*), or salted with potatoes |
| Black Sea turbot | камбала-калкан | spring (catch restricted) | expensive, for guests |
| Flounder | глосик | **yes** | whole, fried |
| Horse mackerel, red mullet | ставрида, барабулька | **yes** | |
| Grey mullet | кефаль, пиленгас | **yes** | "шаланды, полные кефали" |
| Rapa whelk | рапаны | **yes** | shells as souvenirs, meat with garlic |
| Mussels | мидии | **yes** | plov with mussels on the beach, on sheet iron |
| Shrimp | рачки | **yes** | paper cones |
| Aubergine | **синенькие** | **peak** | caviar chopped with a wooden knife, "tongues" |
| Tomato | помидор *микадо*, *бычье сердце*, *сливка* | **peak** | big, pink, cracked, 400 g |
| Peppers | болгарский перец, *ратунда* (round) | **peak** | |
| Watermelon, melon | кавун/арбуз, дыня *колхозница* | **peak** | from Kherson and Bessarabia |
| Apricot | абрикос, *жердёла* | July | jam |
| Cherries | черешня, вишня | June | earrings |
| Peach, nectarine | персик | **yes** | |
| Grapes | *Изабелла, Лидия, Молдова, кардинал* | **starting** | |
| Corn | кукуруза, *пшёнка* | **yes** | «пшёнка» is the old Odesa word for boiled corn |
| Brynza | брынза овечья | all year | |
| Home sausage, salo | домашняя колбаса, сало | all year | |
| Nuts, figs | орех, инжир | **from late August** | |

### 8.3 On the plate

Форшмак; икра из синеньких; фаршированная рыба (гефилте фиш); биточки из тюльки; жареные бычки; мидии в плове; плачинда with brynza or pumpkin (from the Moldovans); вертута; мамалыга; борщ with beans; окрошка; компот; вишнёвый штрудель; цимес; salted watermelon. On the street: чебуреки, пирожки, шаурма, хот-дог, corn, ice cream in a wafer cup, kvas, пахлава, трубочки. Drinks: white wine from Shabo, champagne from Frantsuzkyi Boulevard, homemade wine in a five-litre bottle "for ourselves", coffee everywhere since the Greeks and Turks.

### 8.4 Shops on real streets (from OSM; for signs)

Most frequent names: Копійка/Копейка, Таврія В, Сільпо, АТБ, Обжора, ПриватБанк, Ощадбанк, Аптека, Eva, Цитрус, «Продукти». Brand logos must not be copied: use invented look-alikes in the same colour family with generic words (Продукти, Аптека, Хліб, Квіти, Перукарня, Ремонт взуття, Ломбард, Вино, Риба, Кава, Нотаріус, Зоотовари, Оптика).
Cafés that a native recognises and OSM has: Гамбринус [n3750746428], Жарю-Парю [n2383687003], Гоголь-Моголь [n2706751402], Компот, Куманець, Тюлька; Zara Pizzara. Names on plain signs are fine; logos are not.

### 8.5 Other trade

*Starokinnyi* — pets, tools, antiques, everything singular; *Tolchok / 7-й км* — everything plural; *Knyzhka* — books; bus stops — flowers in buckets, from dachas; station — pies, dried fish, magnets; Deribasivska — matryoshkas, sailor vests (*тельняшки*), captain hats, magnets with jokes; Lanzheron — shells, inflatable dolphins.

## 9. Memory triggers

Small true things. One seen by accident is worth more than ten on a list, so **scatter, do not announce**. Data: `src/systems/gazetteer/triggers.ts`. `system` names the team that can do it; the first is the owner.

| # | Detail | System | Where |
|---|---|---|---|
| 1 | Yard tap on a pipe with a stone trough, dripping; a bucket under it | props, audio | Moldavanka and old-town yards |
| 2 | Cat asleep on a bonnet that is still warm | props, people | every yard after 18:00 |
| 3 | Laundry on a pulley line between galleries, a sheet moving | props | yards, 2nd–3rd floors |
| 4 | Grapevine on wires over the yard, dark Isabella clusters, wasps, a scented shade | vegetation | Moldavanka, Slobidka, private houses |
| 5 | First conkers on the setts, split green husks | vegetation, props | Frantsuzkyi and Prymorskyi boulevards, September |
| 6 | Fish-hall floor being hosed, water running to a grate, cats waiting | pryvoz, audio | Pryvoz after 16:00 |
| 7 | Whitewashed trunks, chipped by August | vegetation | everywhere outside the very centre |
| 8 | Cardboard «Сдам комнату у моря» on a string round the neck | people, props | station forecourt |
| 9 | Domino crack on a tin-covered table, then «Рыба!» | people, audio | Cheryomushky and Moldavanka yards, 18:00–22:00 |
| 10 | Station announcer's echo, three-note chime | audio | Vokzal |
| 11 | White acacia blossom, sweet air, petals in the gutter | vegetation, ui | whole city, mid-May |
| 12 | Vorontsov lighthouse: three red flashes, then a pause | landmarks, sky | port, visible from the Boulevard and Lanzheron |
| 13 | Foghorn on a white morning | audio, sea | coast, autumn to spring |
| 14 | Sophora flowers like cream-coloured rice on the pavement and on parked cars | vegetation | centre, late July–August |
| 15 | Plane-tree bark plates crunching underfoot | vegetation, audio | Italiiska, Frantsuzkyi |
| 16 | Lamp on a wire swinging over the street, shadows swinging with it | streets, sky | Moldavanka, narrow centre streets |
| 17 | Smell of roasted peppers and aubergines from a kitchen window (show: smoke, a scorched pan) | ui, props | yards, August noon |
| 18 | Jam in a copper or enamel basin, foam on a saucer for the children | props | yards, July–August |
| 19 | Three-litre jars of tomatoes drying upside down on a towel | props | galleries, August–September |
| 20 | Yellow kvas barrel with a stool, a queue and mugs or plastic cups | props, people | markets and districts |
| 21 | Whole watermelon mountain in a wire cage, the seller sleeping beside it on a folding bed | props, people | every Fontan station and district corner, August |
| 22 | Watermelon being knocked on and listened to | people, audio | same cages |
| 23 | Watermelon buried in wet sand at the waterline to cool | props | Lanzheron, Fontan beaches |
| 24 | Corn seller's cooler box and towel; a call with its own tune | people, audio | all beaches |
| 25 | Paper cone of sunflower seeds measured with a glass | props, people | markets, stops |
| 26 | Black seed husks round a bench | props | yards, stops, haunches spots |
| 27 | Tiny boiled shrimps (рачки) in a paper bag | props | Lanzheron, Pryvoz, Deribasivska edge |
| 28 | Dried gobies on a string like beads | props | fishermen's garages, markets |
| 29 | Old man's face-down newspaper on a bench, reading glasses mended with tape | props, people | Soborka, Oleksandrivskyi avenue |
| 30 | Ring of spectators round one chessboard | people | Soborna Square |
| 31 | Polished bronze knee, hand or nose on a monument | landmarks | Utiosov's bench, the Duke's reliefs, city sculptures |
| 32 | «Second hatch» view of the Duke; every guide stops there, nobody explains to children | landmarks, people | Prymorskyi Boulevard |
| 33 | Lion and lioness in the City Garden with a child on the back | landmarks, people | City Garden |
| 34 | Twelfth Chair with a queue for a photograph | landmarks, people | by the City Garden, Deribasivska |
| 35 | Passage at noon: light through the glass roof on worn floor, echo | landmarks, audio | Pasazh |
| 36 | The house that looks flat from one point | landmarks, gameplay | Vorontsovskyi lane |
| 37 | Mother-in-law's Bridge trembling when someone jumps | landmarks, gameplay | Teshchyn Bridge |
| 38 | Locks and faded ribbons on the bridge railings | props | Teshchyn Bridge |
| 39 | Wedding couple, photographer, uncle carrying the shoes | people | Colonnade, Shah's Palace, Opera |
| 40 | Opera steps on a warm evening, women fanning themselves with programmes | people | Opera |
| 41 | Singer practising scales behind an open window | audio | Novoselskoho, Ostrovydova lanes |
| 42 | A bad beginner on the violin, same four bars | audio | any old-town yard, about 16:00 |
| 43 | Stoliarskyi-school child with a violin case bigger than the back | people | Sabaneiev Bridge |
| 44 | Ship's horn answered by another | audio, sea | port, from the Boulevard |
| 45 | Port loudspeaker, unintelligible, always | audio | Boulevard balustrade, Prymorska |
| 46 | Cranes seen between two classical houses | landmarks, sky | ends of the central streets |
| 47 | Lit ships at anchor in a line, like a second city | sea, sky | horizon at night |
| 48 | Moon road on black water | sea, sky | Lanzheron, Fontan, August |
| 49 | Warm stone balls to sit on | landmarks | Lanzheron beach |
| 50 | Breakwater boys running and diving where the sign forbids it | people | Lanzheron, Otrada |
| 51 | Red-lettered «Купатися заборонено» with towels hung on it | props, people | breakwaters |
| 52 | Rusty changing cabin with a spiral entrance, feet visible | props | city beaches |
| 53 | Wet footprints on hot concrete, gone in a minute | props, sea | beach slabs |
| 54 | Cold-water day in July: «низовка», empty sea, full beach | sea, people | all beaches |
| 55 | Jellyfish bloom, children with buckets | sea, people | August |
| 56 | Tram 5 with inflatable rings pressed to the windows | transport, people | Frantsuzkyi Bvd |
| 57 | Tram 20 brushing the reeds on both sides | transport, vegetation | Khadzhybei line |
| 58 | Tram bell and wheel squeal at a tight curve | audio, transport | Tyraspolska Square, Staroportofrankivska |
| 59 | Sparks from the trolley pole at night | transport, sky | crossings of tram and trolley wire |
| 60 | Trolleybus driver in gloves putting a pole back on the wire with a rope | transport, people | Tairova, station |
| 61 | Conductor's bag, roll of tickets, seat with a cushion | transport, props | older trams |
| 62 | Checking a ticket for a lucky number, and eating it | people | trams |
| 63 | Conductor changing a tram point with an iron bar | transport, people | junctions |
| 64 | Marshrutka with fringe, icon, football scarf and a hand-written «Двері не хлопати» | traffic, props | all routes |
| 65 | Money passed forward over shoulders | people | marshrutka interior |
| 66 | White or cherry Zhiguli with a watermelon on the back shelf | traffic | everywhere |
| 67 | Zaporozhets that has not moved since the 1990s, weeds growing through | props | yards |
| 68 | Moskvich with jars and dacha tomatoes on the roof rack | traffic | Fontan, Sunday evening |
| 69 | Parking place guarded with a crate, tyre or old chair | props | yards, centre |
| 70 | Double-parked car with a phone number under the wiper | props | Arnautskas |
| 71 | Limestone cut faces, shells visible close up | buildings | every blind wall |
| 72 | Marble step worn into a spoon | buildings | old entrances |
| 73 | Lava slab lifted by an acacia root; locals step over it without looking | streets | old-town pavements |
| 74 | Bottle caps pressed into asphalt | streets | kiosks, stops |
| 75 | Shoe-heel dents in soft asphalt | streets | August noon |
| 76 | Iron or stone wheel guards at the gate | buildings | old gateways |
| 77 | Post boxes in a row, one always burnt or hanging | props | entrances |
| 78 | Doorbell panel with five surnames and different buttons for each | props | former communal flats |
| 79 | Entrance smell: cool stone, cats, somebody's borscht (show: cool blue light, a cat, steam) | ui, buildings | stair halls |
| 80 | Cellar hatch, stairs into the dark, a padlock | buildings, gameplay | yards; hint of the catacombs |
| 81 | Carved stone cistern head in the middle of the yard | props | centre yards |
| 82 | Dovecote and a man with a long pole | props, people | Moldavanka, Peresyp |
| 83 | Pigeons turning over the roofs at sunset, white undersides at once | sky | Moldavanka |
| 84 | Swifts screaming round the cornices | audio, sky | centre, May to early August |
| 85 | Collared dove «ку-куу-ку» at six in the morning | audio | everywhere |
| 86 | Gull stealing from a fish stall | pryvoz, people | Pryvoz, Rybnyi port |
| 87 | Rooster in the middle of a million-strong city | audio | Slobidka, Mlyny |
| 88 | Cicada and cricket wall of sound | audio | slopes and Fontan at night, August |
| 89 | Balcony glazed in window frames from three houses | buildings | khrushchyovkas |
| 90 | Patchwork of insulated squares on an end wall | buildings | all panel districts |
| 91 | Tyre swans, plastic-bottle palms, a teddy bear on a tree | props | Cheryomushky, Tairova front gardens |
| 92 | Carpet-beating frame used as a goal | props, people | Soviet yards |
| 93 | Iron rocket and globe climbing frames, layers of paint | props | Soviet yards |
| 94 | Swing squeak at 21:00 | audio | Soviet yards |
| 95 | Voice from the fifth floor calling a child to supper | audio, people | yards 19:30–21:00 |
| 96 | Keys thrown down in a sock | people, gameplay | yards |
| 97 | Rope and basket let down from a balcony for bread | props, people | old town |
| 98 | Guitar, three chords, a bench | people, audio | yards after 22:00 |
| 99 | Blue TV flicker synchronised in many windows | buildings | panel districts, evening |
| 100 | Water-carriers with 6-litre bottles at the artesian pump room | people, props | бювети in every district |
| 101 | «Нет воды» — everybody appears with buckets, and meets | people, gameplay | yards |
| 102 | Man in a vest and slippers taking out the rubbish as a social event | people | yards, 19:00 |
| 103 | Funicular pensioner who rides one stop and says «ноги не казённые» | people, transport | Potemkin Stairs |
| 104 | Rummaging by headlamp before dawn | people | Starokinnyi market, Saturday and Sunday |
| 105 | Parrot cages, aquarium bags held up to the sun | props, people | Starokinnyi |
| 106 | Second-hand books in boxes, a seller reading and refusing to be interrupted | people, props | Book market, Oleksandrivskyi |
| 107 | Knyzhka seller's stamp-size chess set | props | Book market |
| 108 | Brynza in brine, a sliver offered on the knife tip | pryvoz, people | dairy hall |
| 109 | Fly-swat of newspaper strips over the meat | pryvoz, people | meat hall |
| 110 | Yellow light bulbs above the fish and red above the tomatoes | pryvoz | halls and rows |
| 111 | Scale with weights next to an electronic one, «контрольные весы» sign | pryvoz | Pryvoz |
| 112 | Handcart man shouting «Ноги! Ноги!» | pryvoz, audio | Pryvoz |
| 113 | Violet-handed women in mulberry season | people | markets, June |
| 114 | Yard mulberry stains nobody can remove | vegetation, streets | yards, June |
| 115 | Apricots nobody picks, ticking on to a tin roof | vegetation, audio | private streets, July |
| 116 | Burnt grass and thyme on the slopes, lizards, snail shells on dry stalks | vegetation | sea slopes |
| 117 | Silver oleaster leaves turning over in the wind | vegetation | slopes, Fontan |
| 118 | Red smoke-bush thickets | vegetation | slopes, October |
| 119 | Runner, cyclist and pensioner with poles in one lane | people | Траса здоров'я |
| 120 | Old men doing pull-ups in swimming trunks | people | slope gym spots |
| 121 | Winter swimmers with a thermos | people | Lanzheron, Otrada, winter |
| 122 | Champagne-factory smell and green glass behind a fence *(position from OSM; smell unsure)* | props | Frantsuzkyi Bvd |
| 123 | Lilac beds and students with sketchpads | vegetation, people | botanical garden, May |
| 124 | Open little cable-car gondola knocking at each pylon, feet over treetops | landmarks, audio | Otrada |
| 125 | Monastery bells across the cliff, then only sea | audio | 16th station |
| 126 | Fish restaurant garland bulbs and a man selling raki by torchlight | props, people | 16th station |
| 127 | Dacha gate with an apricot tree over it and «Обережно, злий собака»; the dog is tiny | props, people | Fontan, Chornomorka |
| 128 | Salt crust and black footprints | props | Kuialnyk shore |
| 129 | People covered in black mud waving to cars | people | Kuialnyk |
| 130 | Pink evening water of the liman | sea, sky | Kuialnyk, late summer |
| 131 | Container street with a fork-lift and a tea lady with thermoses on a cart | props, people | 7th-kilometre market |
| 132 | Checked bags tied with tape | props | 7th km, bus station |
| 133 | Laundry smell and steam from a basement window | props | Arnautskas |
| 134 | Barber's open door, a radio, three men not being shaved | people | Moldavanka |
| 135 | Shoe-repair booth 2 × 1.5 m, wall of heels, calendar | props, people | centre corners |
| 136 | Key-cutter who also sells honey | props, people | Arnautskas |
| 137 | Handwritten notice with tear-off phone tabs | props | poles and gates |
| 138 | «Осторожно, окрашено» on a bench, one stripe already on somebody's trousers | props, people | parks, spring |
| 139 | April first: clown noses on tram drivers, City Hall steps full | people, ui | Humorina, centre |
| 140 | City Day fireworks seen from the slopes, car alarms after each salvo | sky, audio | 2 September |
| 141 | New Year tree and ice on the balustrade | props, sky | Soborna and Duma squares, winter |
| 142 | Rain of five minutes, a river down the descent, steam from the asphalt, everyone under one arch | sky, streets, people | August storms |
| 143 | Strangers under that arch become friends | people, gameplay | carriage arches |
| 144 | Smell of rain on hot dust (show: dark spots, wind, slamming shutters) | sky, audio | first minute of a storm |
| 145 | Neighbour who asks where you have been all these years, and does not wait for an answer | people, gameplay | the player's yard |

## 10. Streets, old and new

Signs carry the OSM name. Speech uses: **the pre-1920 name in the centre** (which returned in the 1990s and is what people mean), and **the Soviet name in outer districts**.

### 10.1 The ones everybody says

| On the sign now | People say | In Soviet days |
|---|---|---|
| Італійська | Пушкинская | Пушкинская |
| Європейська | Екатерининская | Карла Маркса |
| Європейська площа | Екатерининская площадь | пл. Карла Маркса, earlier Потёмкинцев |
| Біржова площа | Думская | пл. Коммуны |
| Дерибасівська | Дерибасовская | Лассаля, Чкалова (briefly) |
| Рішельєвська | Ришельевская | Ленина |
| Преображенська | Преображенская | Советской Армии |
| Грецька | Греческая | Карла Либкнехта |
| Ніни Строкатої | Бунина (older: Полицейская) | Розы Люксембург |
| Святослава Караванського | Жуковского | Жуковского |
| Єврейська | Еврейская | Бебеля |
| Троїцька | Троицкая | Ярославского |
| Успенська | Успенская | Чичерина |
| Базарна | Базарная | Кирова |
| Велика Арнаутська | Большая Арнаутская | Чкалова |
| Мала Арнаутська | Малая Арнаутская | Воровского |
| Пантелеймонівська | Пантелеймоновская | Чижикова |
| Канатна | Канатная | Свердлова |
| Маразліївська | Маразлиевская | Энгельса |
| проспект Українських Героїв | Александровский проспект | проспект Мира |
| Ланжеронівська | Ланжероновская | Ласточкина |
| Софіївська | Софиевская | Короленко |
| Пастера | Пастера (older: Херсонская) | Пастера |
| Новосельського | Новосельского (older: Ямская) | Островидова |
| Всеволода Змієнка | Дворянская | Петра Великого |
| Павла Зеленого | Коблевская | Подбельского |
| Гаванна | Гаванная | Халтурина |
| Кіри Муратової | Льва Толстого | Льва Толстого |
| Вадима Корженка | Осипова | Осипова |
| Богдана Хмельницького | Госпитальная | Богдана Хмельницкого |
| Французький бульвар | Французский бульвар | Пролетарский бульвар |
| Фонтанська дорога | Фонтанка, "Фонтан" | Перекопской дивизии |
| Чорноморського Козацтва | Московская | Московская |
| просп. Лесі Українки | Гагарина | проспект Гагарина |
| просп. Небесної Сотні | Жукова | проспект Маршала Жукова |
| Володимира Великого | Добровольского | проспект Добровольского |
| 28-ї Бригади | Паустовского | Паустовского |
| Старорізнична | Куйбышева | Куйбышева |

The third column is from memory where OSM has no `old_name`; good for dialogue, **not for signs or plaques**.

Districts: Посёлок, Поскот = Котовского (now officially Khadzhybeiskyi/Peresypskyi names); Черёмушки; Таирова; Молдаванка; Слободка; Пересыпь; Бугаёвка; Ближние/Дальние Мельницы; Сахалинчик; Чубаевка; Чумка; Большой Фонтан; Люстдорф = Черноморка; Дерибасовка (Фонтан); Царское Село (cottages); Толчок = 7-й километр.

### 10.2 Every renamed street in OSM

| Current name (sign) | Former name(s) in OSM |
|---|---|
| 1-а Проектна вулиця | вулиця Данькевича; Данькевича улица |
| 1-й Матеріальний провулок | провулок Філодорів |
| 1-й Польовий провулок | Польова вулиця |
| 1-й Східчастий провулок | провулок Греків |
| 4-й провулок Тимірязєва | 4-й Тимирязева переулок |
| 5-й провулок Василя Кандинського | 5 переулок Ульяновский |
| Адміральський проспект | Патриса Лумумбы проспект |
| Академічна вулиця | Піонерська вулиця |
| Альтовий провулок | провулок Яблочкіної |
| Базарна вулиця | Кирова улица |
| Бандурний провулок | 2-й провулок Сурикова |
| Бардаха вулиця | 2-га Суворівська вулиця; 2-я Суворовская улица |
| Батуринська вулиця | Волоколамська вулиця |
| Бахмутська вулиця | Курська вулиця; Курская улица |
| Берестейська вулиця | Брестська вулиця; Брестская улица |
| Біржова площа | Думська площа |
| Буджацька вулиця | Ангарська вулиця |
| бульвар Гетьмана Сагайдачного | Лідерсівський бульвар |
| Вапняна вулиця | вулиця Філодорова |
| Вишнева вулиця | Колгоспна вулиця |
| Вінницька вулиця | Братська вулиця |
| Волинський провулок | 3-й Амурський провулок |
| Волова площа | площа Мічуріна |
| вул. Чикаленка | Вул. Вільямса; ул. Вильямса |
| Вул. Чикаленка | Вул. Ак. Вільямса; улица Академика Вильямса |
| вулиця 28-ї Бригади | вулиця Паустовського |
| вулиця Айвазовського | вулиця Тимірязєва |
| вулиця Анатолія Бачинського | вулиця Недєліна |
| вулиця Андрія Гулого-Гуленка | вулиця Віце-адмірала Азарова |
| вулиця Андрія Музичка | Гвардійська вулиця |
| вулиця Андрія Сови | вулиця Тургенєва |
| вулиця Аркадійське плато | Гагарінське Плато |
| вулиця Артура Савельєва | вулиця Черняховського |
| вулиця Архітектора Дмитренка | вулиця Сакко |
| вулиця Архітектора Івана Яценка | вулиця Політкаторжан |
| вулиця Архітектора Нештурхи | Налічна вулиця |
| вулиця Балтиморська | вулиця Посмітного |
| вулиця Баринштейна | 6-та Суворівська вулиця |
| вулиця Бернардацці | вулиця Красних Зір |
| вулиця Бехтерєва | Новослобідська вулиця |
| вулиця Ближні Млини | Мостовий провулок; вулиця Кондренка; Мостовой переулок; 4-та Приміська |
| вулиця Богдана Хмельницького | Госпітальна вулиця |
| вулиця Богуна | Квіткова вулиця |
| вулиця Бориса Едуардса | вулиця Писарева |
| вулиця Бориса Жолкова | вулиця Гончарова |
| вулиця Бориса Литвака | вулиця Заславського |
| вулиця Буковецького | вулиця Віри Фігнер |
| вулиця Вадима Корженка | вулиця Осипова |
| вулиця Валерія Самофалова | вулиця Каманіна; Каманина улица |
| вулиця Василя Берладяну | Омська вулиця |
| вулиця Вікандера і Ларсена | вулиця 8 Березня |
| вулиця Віталія Блажка | Махачкалінська вулиця |
| вулиця Віталія Боровика | вулиця Юрія Олеші |
| вулиця Віталія Гуляєва | вулиця Контр-адмірала Луніна |
| вулиця Віталія Нестеренка | Вулиця Академіка Воробйова |
| вулиця Віце-адмірала Азарова | Вице-адмирала Азарова улица |
| вулиця Владислава Бувалкіна | вулиця Генерала Бочарова |
| вулиця Владислава Домбровського | вулиця Желябова; Желябова улица |
| вулиця Володимира Антоновича | 8-ма Суворівська вулиця |
| вулиця Володимира Винниченка | Різдвяна вулиця |
| вулиця Володимира Рутківського | вулиця Віри Інбер |
| вулиця Всеволода Змієнка | вулиця Петра Великого; Дворянська вулиця |
| вулиця Вʼячеслава Кирилова | вулиця Чапаєва |
| вулиця Ганни Михайленко | Спартаківська вулиця |
| вулиця Ганса Германа | вулиця Миколи Гефта; Николая Гефта улица |
| вулиця Геннадія Афанасьєва | вулиця Генерала Цвєтаєва |
| вулиця Георгія Липського | вулиця Толбухіна; Толбухина улица |
| вулиця Героїв Крут | вулиця Валентини Терешкової; Валентины Терешковой улица |
| вулиця Героїв Оборони Одеси | вулиця Героїв Сталінграду |
| вулиця Глаубермана | вулиця Державіна |
| вулиця Григорія Зленка | вулиця Генерала Швигіна |
| вулиця Давида Бурлюка | вулиця Гаршина; Гаршина улица |
| вулиця Давида Ойстраха | вулиця Затонського |
| вулиця Дача Ковалевського | вулиця Карла Лібкнехта |
| вулиця Дениса Максишка | вулиця Марії Демченко; Марии Демченко улица; Парникова вулиця; Парниковая улица |
| вулиця Джерельна | вулиця Чкалова |
| вулиця Дмитра Іванова | вулиця Бабеля |
| вулиця Дмитра Сигаревича | вулиця Академіка Панкратової |
| вулиця Дмитріївська | вулиця Дмитрія Донського |
| вулиця Добровольців | вулиця Маршала Говорова; Маршала Говорова улица |
| вулиця Донорська | Слепнева вулиця; Слепнёва улица |
| вулиця Евлії Челебі | Онезька вулиця |
| вулиця Євгена Крамаренка | 7-ма Суворівська вулиця |
| вулиця Євгена Танцюри | вулиця Генерала Петрова |
| вулиця Євгена Чикаленка | вулиця Академіка Вільямса |
| вулиця Єдності | вулиця Лермонтова |
| вулиця Жаботинського | Пролетарская улица |
| вулиця Захисників України | вулиця Пушкіна |
| вулиця Івана Луценка | Кінноармійська вулиця |
| вулиця Івана Мазепи | Дюківська вулиця; Островського вулиця |
| вулиця Івана та Юрія Лип | вулиця Гайдара |
| вулиця Ігоря Бедзая | Якутська вулиця; Якутская улица |
| вулиця Ігоря Іванова | вулиця Бірюкова |
| вулиця Інглезі | вулиця 25-ї Чапаєвської Дивізії |
| вулиця Іцхака Рабіна | вулиця Якіра |
| вулиця Йоганна Ансельма | вулиця Ціолковського; Циолковского улица |
| вулиця Йоганна Гена | вулиця Боженка |
| вулиця Йосипа Тимченка | Колгоспна вулиця; Колхозная улица |
| вулиця Квітки-Основ'яненка | 9-та Суворівська вулиця |
| вулиця Кіри Муратової | вулиця Льва Толстого |
| вулиця Композитора Вербицького | вулиця Олександра Вронського |
| вулиця Композитора Лятошинського | вулиця Перепечка |
| вулиця Контрадмірала Остроградського | вулиця Макарова |
| вулиця Коцюбинського | вулиця Яковлева |
| вулиця Леоніда Каденюка | вулиця Гагаріна |
| вулиця Леонтовича | вулиця Бєлінського |
| вулиця Леся Курбаса | вулиця Петрашевського; Петрашевского улица |
| вулиця Луїджі Іоріні | вулиця Кибальчича |
| вулиця Максима Чайки | вулиця Строганова |
| вулиця Марії Станішевської | вулиця Паустовського |
| вулиця Марка Крейна | 14-та Суворівська вулиця; 14-я Суворовская улица |
| вулиця Маршала Малиновського | улица Маршала Малиновского |
| вулиця Матюшенка | вулиця Томіліна |
| вулиця Мацієвської | Романівська вулиця |
| вулиця Миколи Аркаса | вулиця Обнорського |
| вулиця Миколи Костомарова | 13-та Суворівська вулиця |
| вулиця Миколи Лисенка | вулиця Корнюшина |
| вулиця Миколи Пильчикова | 3-тя Суворівська вулиця |
| вулиця Миколи Савича | вулиця Сабанєєв Міст |
| вулиця Миколи Стражеска | вулиця Чапаєва |
| вулиця Миколи Троїцького | вулиця Карла Лібкнехта |
| вулиця Михайла Бойчука | вулиця Багрицького |
| вулиця Михайла Болтенка | Вулиця Адмірала Лазарєва |
| вулиця Михайла Врубеля | Магнітогорська вулиця |
| вулиця Михайла Жука | Новгородська вулиця |
| вулиця Михайла Омеляновича-Павленка | Маріїнська вулиця |
| вулиця Морська | вулиця Калініна |
| вулиця Незалежності | вулиця Армійська |
| вулиця Нечуя-Левицького | вулиця Оборони Ленінграду |
| вулиця Одарія | Лесная |
| вулиця Одеської громади | вулиця Авдєєва-Чорноморського; Авдеева-Черноморского улица |
| вулиця Олександра Білостінного | провулок Трудових Резервів |
| вулиця Олександра Богомольця | 10-та Суворівська вулиця |
| вулиця Олександра Кошиця | вулиця Дунаєвського |
| вулиця Олександра Кутузакія | Ленинградская улица; Ленінградська вулиця |
| вулиця Олександра Свіща | Середня вулиця |
| вулиця Олександра Станкова | вулиця Лейтенанта Шмідта |
| вулиця Олексія Вадатурського | вулиця Маршала Малиновського; улица Маршала Малиновского |
| вулиця Олексія Косяченка | вулиця Одинцова |
| вулиця Олексія Маркевича | Князівська вулиця |
| вулиця Ольги Благовидової | вулиця Кострова; 7-ма Степова вулиця; Кострова улица |
| вулиця Отамана Головатого | Богатова улица |
| вулиця Павла Зеленого | Коблевська вулиця |
| вулиця Павла Клепацького | вулиця Гаріна |
| вулиця Пассіонарії | вулиця Рапалова |
| вулиця Петра Болбочана | вулиця Мічуріна |
| вулиця Петра Івахненка | Спорітінська вулиця; Бадаєва вулиця; вулиця Бадаєва |
| вулиця Петра Лещенка | вулиця Комінтерну |
| вулиця Петра Холодного | вулиця Ломоносова |
| вулиця Пилипа Орлика | Церковна вулиця; вулиця Салтикова-Щедріна |
| вулиця Праведників Світу | Міська вулиця |
| вулиця Просвіти | вулиця Правди |
| вулиця Решата Аметова | вулиця Романа Кармена |
| вулиця Романа Шухевича | вулиця Ярослава Галана |
| вулиця Ростислава Палецького | вулиця Генерала Ратова |
| вулиця Саймона Літмана | вулиця Пестеля; Пестеля улица |
| вулиця Сашка Хорошенка | Середня вулиця |
| вулиця Святослава Караванського | вулиця Жуковського |
| вулиця Святослава Ріхтера | вулиця Щорса |
| вулиця Селянська | вулиця Академіка Гамалея |
| вулиця Семена Комірного | вулиця Гагаріна |
| вулиця Семена Палія | Дніпропетровська дорога |
| вулиця Семена Яхненка | вулиця Бабушкіна; Бабушкина улица |
| вулиця Сергія Єфремова | вулиця Академіка Вавилова; вулиця Академіка Вавілова; Академика Вавилова улица |
| вулиця Сім'ї Глодан | вулиця Ільфа і Петрова |
| вулиця Скліфосовського | 15-та Суворівська вулиця |
| вулиця Станіслава Узікова | вулиця Генерала Гудовича |
| вулиця Стельмаха | вулиця Балашева |
| вулиця Танфільєва | вулиця Мічуріна |
| вулиця Ф. Пішеніна | вулиця Івана і Юрія Лип |
| вулиця Ференца Ліста | вулиця Єліна; 2-га Приміська вулиця; Пригородная 2-я улица |
| вулиця Фестивальна | вулиця Будьонного |
| вулиця Цесевича | 5-та Суворівська вулиця; 5-я Суворовская улица |
| вулиця Чорноморського Козацтва | Московська |
| вулиця Шевальових | вулиця Лізи Чайкіної; улица Лизы Чайкиной |
| вулиця Шептицького | вулиця Шестакова |
| вулиця Юзефа Крашевського | Гоголівська вулиця |
| вулиця Юрія Єгорова | Байкальська вулиця |
| вулиця Юрія Коваленка | Єнісейська вулиця |
| вулиця Юрія Кондратюка | 12-та Суворівська вулиця |
| вулиця Яна Длугоша | 11-та Суворівська вулиця |
| вулиця Ярослава Баіса | вулиця Володимира Висоцького |
| вулиця Ярослава Баїса | вулиця Володимира Висоцького |
| вулиця Яші Гордієнка | вулиця Тодорова |
| Героїв Зміїного вулиця | Бородінська вулиця; Бородинская улица |
| Гетьманський провулок | провулок Тимірязєва; Тимирязева переулок |
| Глухівський провулок | 2-й Амурський провулок |
| Гобеленова вулиця | 3-тя лінія 8 Березня |
| Грецька вулиця | вулиця Толстого |
| Грушева вулиця | вулиця Демʼянова |
| Джинестрівська вулиця | вулиця Волкова |
| Єврейська вулиця | вулиця Бебеля |
| Європейська вулиця | вулиця Маяковського; Екатерининская улица |
| Європейська площа | Катерининська площа; Екатерининская площадь |
| Ізмаїльська вулиця | Казанська вулиця |
| Ізюмська вулиця | вулиця Воронезька |
| Італійська вулиця | Пушкінська вулиця |
| Йосипа Фішера вулиця | 4-та Суворівська вулиця; 4-я Суворовская улица |
| Калинова вулиця | Байкальський тупик |
| Кам’янецький провулок | 1-й Амурський провулок |
| Караїмська вулиця | Зоринська вулиця |
| Кастуся Калиновського вулиця | Білоруська вулиця; Белорусская улица |
| Квантовий провулок | провулок Державіна |
| Квіткова вулиця | вулиця Богуна |
| Квітнева вулиця | Минская улица |
| Київське шосе | Ленінградське шосе |
| Кобзарський провулок | 5-й провулок Тимірязєва; 5-й Тимирязева переулок |
| Козацький провулок | 3-й провулок Тимірязєва; 3-й Тимирязева переулок |
| Композитора Бортнянського вулиця | вулиця Кристаловського; улица Кристаловского |
| Кордонний провулок | Малиновський провулок |
| Костецька вулиця | Генерала Ватутіна вулиця |
| Котлєєвська вулиця | Котлеєвська вулиця |
| Кременецький провулок | 4-й Амурський провулок |
| Культурна вулиця | вулиця Лейтенанта Шмідта |
| Культурний провулок | провулок Лейтенанта Шмідта |
| Курортна вулиця | вулиця Терешкової |
| Леоніда Смоленського вулиця | Смоленська вулиця; Смоленская улица |
| Литавровий провулок | провулок Москвіна |
| Ліверпульський провулок | Піонерський провулок |
| Лінійна вулиця | Лінійний провулок |
| Лірний провулок | 1-й провулок Сурикова |
| Любашевський провулок | 2-й Матеріальний провулок |
| Люстдорфська дорога | Черноморская дорога |
| Малинова вулиця | вулиця Степана Разіна |
| Мальовнича вулиця | вулиця Скворцова; Скворцова улица |
| Маріупольська вулиця | Ростовська вулиця; Ростовская улица |
| Медовий провулок | провулок Щукіна |
| Мелодійний провулок | ул. Астрономическая |
| Миргородський провулок | вулиця Дежньова |
| Михайла Слабченка провулок | 2-й провулок Васнецова |
| Мінаєвська вулиця | вулиця Декабристів |
| Мускатна вулиця | вулиця Зої Космодемʼянської; Зои Космодемьянской улица |
| Обліпихова вулиця | Самарська вулиця |
| Олешківська вулиця | вулиця Леонова |
| Ольвійська вулиця | Красносільська вулиця |
| Острозька вулиця | вулиця Амурська |
| Отонівський провулок | Некрасова провулок |
| Охтирський провулок | провулок Єрмака |
| Перлинна вулиця | Зеленая улица |
| Персикова вулиця | вулиця Пугачова |
| площа Бориса Деревʼянка | площа Незалежності |
| площа Менделя Сфоріма | площа Льва Толстого |
| площа Молоді | Церковна площа |
| площа Незалежності | площа Бориса Деревʼянка |
| площа Толбухіна | Толбухина площадь |
| площа Трибуни Героїв | площа Толбухіна |
| Портова вулиця | вулиця Єсеніна |
| Преображенська вулиця | Советской Армии улица |
| Прилуцький провулок | вулиця Радищєва |
| провулок 1-й Флотський | 7-й Чапаєвський провулок |
| провулок Адольфа Лози | Магнітогорський провулок |
| провулок Анатра | провулок Генерала Вишневського; Генерала Вишневского переулок |
| провулок Барвінковий | 2-й провулок Черепанових; 2-й Черепановых переулок |
| провулок Бейтельсбахера | 7-й провулок 8 Березня |
| провулок Бориса Айзенберга | провулок Катаєва |
| провулок Бориса Кифоренка | 3-й Чапаєвський провулок |
| провулок Валерія Лобановського | провулок Олександра Матросова |
| провулок Віктора Дихтиєвського | 4-й Чапаєвський провулок |
| провулок Вільгельма Габсбурга | провулок Богданова |
| провулок Володимира Терещенка | 1-й Чапаєвський провулок |
| провулок Володимира Яковлева | провулок Червоних Зорь |
| провулок Волокидіна | провулок Шолохова |
| провулок Всеволода Змієнка | провулок Бабушкіна |
| провулок Галини Могильницької | провулок Герцена |
| провулок Гетьмана Петра Дорошенка | Краснослободський провулок; Краснослободский переулок |
| провулок Гінзбурга | провулок Щорса |
| провулок Гонсіоровського | провулок Леваневського |
| провулок Госпіталієрів | 2-й Лермонтовський провулок |
| провулок Данила Крижанівського | 1-й Стахановський провулок |
| провулок Дворникова | Новгородський провулок |
| провулок Дмитра Лесича | Барятинський провулок |
| провулок Єдності | провулок Лермонтова; вулиця Матросова |
| провулок Захисників України | провулок Пушкіна |
| провулок Зої Пасічної | провулок Аполона Скальковського |
| провулок Івана Луценка | провулок Віце-адмірала Жукова |
| провулок Ігора Кисельова | 5-й Чапаєвський провулок |
| провулок Каркашадзе | Цегляний провулок |
| провулок Карпенка-Карого | провулок Академіка Вільямса; Академика Вильямса переулок |
| провулок Костянтина Пігрова | Спартаківський провулок |
| провулок Лазурського | провулок Дмитрія Донського |
| провулок Леоніда Осики | провулок Олександра Стурдзи |
| провулок Людмили Гінзбург | провулок Щорса |
| провулок Людмили Семикіної | провулок Толбухіна |
| провулок Миколи Бокаріуса | провулок Червоних Партизан |
| провулок Надії Пучковської | Орловський провулок |
| провулок Неплія | 9-й Чапаєвський провулок |
| провулок Олега Андрійця | 2-й Чапаєвський провулок |
| провулок Олега Стороженка | 6-й Чапаєвський провулок |
| провулок Олександра Пресіча | 8-й Чапаєвський провулок |
| провулок Олександра Ройтбурда | Ляпунова провулок |
| провулок Олександра Юрженка | Союзний провулок |
| провулок Олекси Воропая | провулок Митракова |
| провулок Олени Теліги | провулок Фурманова |
| провулок Петра Калнишевського | провулок Чапаєва |
| провулок Сергія Ейзенштейна | 2-й Колгоспний провулок |
| провулок Сергія Параджанова | 2-й Магнітогорський провулок |
| провулок Сергія Уточкіна | 1-й Колгоспний провулок |
| провулок Соні Делоне | провулок Гаршина |
| провулок Теофіла Фраєрмана | 2-й Новгородський провулок |
| провулок Толвінського | тупик Леваневського |
| провулок Халайджогло | Єлисаветградський провулок |
| провулок Цукровий | провулок Пестеля; Пестеля переулок |
| провулок Юрія Касима | Тупиково-Пролетарський провулок |
| проспект Віталія Нестеренка | проспект Висоцького |
| проспект Князя Володимира Великого | проспект Добровольського |
| проспект Князя Ярослава Мудрого | проспект Академіка Глушка |
| проспект Лесі Українки | проспект Гагаріна; Гагарина проспект |
| проспект Небесної Сотні | проспект Маршала Жукова |
| проспект Полковника Гуляєва | проспект Маршала Жукова |
| Раллі вулиця | Ляпідевського вулиця; Ляпидевского улица |
| Різдвяна вулиця | селище Дзержинського; Рождественська вулиця |
| Різницький провулок | Колхозный переулок |
| Рішельєвська вулиця | Ленина улица |
| Савранський провулок | Більшовицький провулок |
| Севастопольський провулок | Гофманський провулок |
| Симфонічна вулиця | вулиця Качалова |
| Сквер Дмитра Дорошенка | Комитетская улица |
| Сливовий провулок | Марата 1-й провулок |
| Слобідський узвіз | Романівська вулиця |
| Старорізнична вулиця | вулиця Куйбишева |
| Стрийський провулок | провулок Пржевальського |
| Театральний провулок | провулок Чайковського |
| Тиха вулиця | Понятовська вулиця |
| Томатна вулиця | вулиця Стєклова |
| Трусовська вулиця | вулиця Трусова |
| узвіз Віталія Блажка | узвіз Маринеско |
| Успенська вулиця | Чичерина |
| Фахова вулиця | 4-та лінія 8 Березня |
| Флейтовий провулок | Метрополітенівський провулок |
| Фонтанська дорога | Перекопской дивизии улица |
| Фруктова вулиця | вулиця Марата |
| Хортицька вулиця | вулиця Генерала Доватора |
| Хотинський провулок | провулок Ползунова |
| Центральна вулиця | вулиця Леніна |
| Цесевича вулиця | 5-та Суворівська вулиця; 5-я Суворовская улица |
| Чайкова вулиця | Молодогвардійська вулиця |
| Чигиринська вулиця | Новомосковська дорога |
| Чорничний провулок | Марата 2-й провулок |
| Чубаївська вулиця | Сельсоветская улица |
| Ширяєвський провулок | 3-й Матеріальний провулок |
| Школярський провулок | Стахановський 4-й провулок |
| Шполянська вулиця | Золотаревська вулиця |
| Янтарна вулиця | вулиця Жукова |
| Ярмаркова площа | Балтська вулиця |
| Cкісна вулиця | Косвена вулиця |

## 11. Calendar and light

### 11.1 Late August, the default

Sun rises about 6:10 and sets about 19:50 at the end of the month (local summer time). Noon sun ~52° high in the south, i.e. over the *land* behind Lanzheron, not over the sea. **The coast faces east and south-east: the sun rises out of the sea and sets behind the city.** Never show sunset over the sea from Lanzheron or Arcadia; sunset glows on the façades of the Boulevard's back streets, over Moldavanka and over the limans, while the sea turns pink, lilac, then slate opposite.

Air 28–32 °C by day, 20–22 at night; sea 23–26, sometimes 12–15 for three days after an offshore wind brings the *низовка*. Humidity: pale horizon, ships floating in milk before noon; sharp after a storm. Wind: day breeze from the sea from 10:00, dies about 20:00, land breeze at night. Rain: two or three short violent storms; Peresyp floods knee-deep, descents become rivers, an hour later dust again.

**Colour script.** 6:30 peach and grey-blue · 9:00 clean, blue shadows · 13:00 bleached, contrast at maximum, leaves olive · 17:30 honey · 19:30 copper on limestone, long violet shadows · 20:30 blue hour, first warm windows · 23:00 sodium orange with cold LED islands, black sea.

### 11.2 The year

| Month | City |
|---|---|
| January–February | damp wind, wet snow, ice crust on balustrades and piers, empty silver beaches; the sea sometimes freezes to porridge |
| March | fog, foghorn; first people in shirts on the sunny side of Deribasivska |
| **1 April — Гуморина** | parade, clown noses, balloon, mimes on the City Hall steps, new comic bronze in the Literature Museum garden |
| April | trunks whitewashed, apricots blossom; Easter: bread blessings, then cemetery Sunday (*Проводи*) |
| May | **chestnut candles, then white acacia** (around the 15th–25th) — the smell of the city; lilac in the Botanical Garden; first swim for the brave |
| June | linden scent, poplar fluff, mulberry stains, cherries, graduates at the Boulevard at dawn |
| July | season; film festival on the Potemkin Stairs (open-air screening with orchestra); sophora begins to flower |
| **August** | peak: watermelons, aubergines, cicadas, warm nights; Independence Day on the 24th — flags, embroidered shirts |
| **2 September — День міста** | stage at the Duke, fireworks; the 1st: children with bouquets |
| September–October | **бархатный сезон**: warm sea, clear light, no crowds; conkers; grape harvest, new wine; smoke-bush red on the slopes |
| November | rain on setts, plane leaves like brown hands, smell of coal and coffee |
| December | tree on Duma square, mandarins at Pryvoz, wind from the sea |

### 11.3 What changes at night

19:45 lamps along the Boulevard; 20:00 Opera floodlit; 20:30 lighthouse visible; 21:00 cable car and kiosks closed, Deribasivska at maximum; 22:00 Pryvoz cats; 23:00 trams thin out, last ones run half empty with all lights on; Arcadia at maximum 0:00–4:00; port works round the clock, floodlit, with reversing beeps; 5:00 bakers, gulls, sweepers.

