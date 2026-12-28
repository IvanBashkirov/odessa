// Memory triggers: small true details. Format per line: what | systems | where
export type TriggerSystem = 'props' | 'people' | 'audio' | 'buildings' | 'vegetation' | 'gameplay' | 'traffic' | 'transport' | 'sea' | 'sky' | 'ui' | 'landmarks' | 'pryvoz' | 'streets';
export interface Trigger { what: string; system: TriggerSystem[]; where: string }
const T = `
Yard tap on a pipe with a stone trough, dripping; a bucket under it | props,audio | Moldavanka and old-town yards
Cat asleep on a bonnet that is still warm | props,people | every yard after 18:00
Laundry on a pulley line between galleries, a sheet moving | props | yards, 2nd–3rd floors
Grapevine on wires over the yard, dark Isabella clusters, wasps, a scented shade | vegetation | Moldavanka, Slobidka, private houses
First conkers on the setts, split green husks | vegetation,props | Frantsuzkyi and Prymorskyi boulevards, September
Fish-hall floor being hosed, water running to a grate, cats waiting | pryvoz,audio | Pryvoz after 16:00
Whitewashed trunks, chipped by August | vegetation | everywhere outside the very centre
Cardboard «Сдам комнату у моря» on a string round the neck | people,props | station forecourt
Domino crack on a tin-covered table, then «Рыба!» | people,audio | Cheryomushky and Moldavanka yards, 18:00–22:00
Station announcer's echo, three-note chime | audio | Vokzal
White acacia blossom, sweet air, petals in the gutter | vegetation,ui | whole city, mid-May
Vorontsov lighthouse: three red flashes, then a pause | landmarks,sky | port, visible from the Boulevard and Lanzheron
Foghorn on a white morning | audio,sea | coast, autumn to spring
Sophora flowers like cream-coloured rice on the pavement and on parked cars | vegetation | centre, late July–August
Plane-tree bark plates crunching underfoot | vegetation,audio | Italiiska, Frantsuzkyi
Lamp on a wire swinging over the street, shadows swinging with it | streets,sky | Moldavanka, narrow centre streets
Smell of roasted peppers and aubergines from a kitchen window (show: smoke, a scorched pan) | ui,props | yards, August noon
Jam in a copper or enamel basin, foam on a saucer for the children | props | yards, July–August
Three-litre jars of tomatoes drying upside down on a towel | props | galleries, August–September
Yellow kvas barrel with a stool, a queue and mugs or plastic cups | props,people | markets and districts
Whole watermelon mountain in a wire cage, the seller sleeping beside it on a folding bed | props,people | every Fontan station and district corner, August
Watermelon being knocked on and listened to | people,audio | same cages
Watermelon buried in wet sand at the waterline to cool | props | Lanzheron, Fontan beaches
Corn seller's cooler box and towel; a call with its own tune | people,audio | all beaches
Paper cone of sunflower seeds measured with a glass | props,people | markets, stops
Black seed husks round a bench | props | yards, stops, haunches spots
Tiny boiled shrimps (рачки) in a paper bag | props | Lanzheron, Pryvoz, Deribasivska edge
Dried gobies on a string like beads | props | fishermen's garages, markets
Old man's face-down newspaper on a bench, reading glasses mended with tape | props,people | Soborka, Oleksandrivskyi avenue
Ring of spectators round one chessboard | people | Soborna Square
Polished bronze knee, hand or nose on a monument | landmarks | Utiosov's bench, the Duke's reliefs, city sculptures
«Second hatch» view of the Duke; every guide stops there, nobody explains to children | landmarks,people | Prymorskyi Boulevard
Lion and lioness in the City Garden with a child on the back | landmarks,people | City Garden
Twelfth Chair with a queue for a photograph | landmarks,people | by the City Garden, Deribasivska
Passage at noon: light through the glass roof on worn floor, echo | landmarks,audio | Pasazh
The house that looks flat from one point | landmarks,gameplay | Vorontsovskyi lane
Mother-in-law's Bridge trembling when someone jumps | landmarks,gameplay | Teshchyn Bridge
Locks and faded ribbons on the bridge railings | props | Teshchyn Bridge
Wedding couple, photographer, uncle carrying the shoes | people | Colonnade, Shah's Palace, Opera
Opera steps on a warm evening, women fanning themselves with programmes | people | Opera
Singer practising scales behind an open window | audio | Novoselskoho, Ostrovydova lanes
A bad beginner on the violin, same four bars | audio | any old-town yard, about 16:00
Stoliarskyi-school child with a violin case bigger than the back | people | Sabaneiev Bridge
Ship's horn answered by another | audio,sea | port, from the Boulevard
Port loudspeaker, unintelligible, always | audio | Boulevard balustrade, Prymorska
Cranes seen between two classical houses | landmarks,sky | ends of the central streets
Lit ships at anchor in a line, like a second city | sea,sky | horizon at night
Moon road on black water | sea,sky | Lanzheron, Fontan, August
Warm stone balls to sit on | landmarks | Lanzheron beach
Breakwater boys running and diving where the sign forbids it | people | Lanzheron, Otrada
Red-lettered «Купатися заборонено» with towels hung on it | props,people | breakwaters
Rusty changing cabin with a spiral entrance, feet visible | props | city beaches
Wet footprints on hot concrete, gone in a minute | props,sea | beach slabs
Cold-water day in July: «низовка», empty sea, full beach | sea,people | all beaches
Jellyfish bloom, children with buckets | sea,people | August
Tram 5 with inflatable rings pressed to the windows | transport,people | Frantsuzkyi Bvd
Tram 20 brushing the reeds on both sides | transport,vegetation | Khadzhybei line
Tram bell and wheel squeal at a tight curve | audio,transport | Tyraspolska Square, Staroportofrankivska
Sparks from the trolley pole at night | transport,sky | crossings of tram and trolley wire
Trolleybus driver in gloves putting a pole back on the wire with a rope | transport,people | Tairova, station
Conductor's bag, roll of tickets, seat with a cushion | transport,props | older trams
Checking a ticket for a lucky number, and eating it | people | trams
Conductor changing a tram point with an iron bar | transport,people | junctions
Marshrutka with fringe, icon, football scarf and a hand-written «Двері не хлопати» | traffic,props | all routes
Money passed forward over shoulders | people | marshrutka interior
White or cherry Zhiguli with a watermelon on the back shelf | traffic | everywhere
Zaporozhets that has not moved since the 1990s, weeds growing through | props | yards
Moskvich with jars and dacha tomatoes on the roof rack | traffic | Fontan, Sunday evening
Parking place guarded with a crate, tyre or old chair | props | yards, centre
Double-parked car with a phone number under the wiper | props | Arnautskas
Limestone cut faces, shells visible close up | buildings | every blind wall
Marble step worn into a spoon | buildings | old entrances
Lava slab lifted by an acacia root; locals step over it without looking | streets | old-town pavements
Bottle caps pressed into asphalt | streets | kiosks, stops
Shoe-heel dents in soft asphalt | streets | August noon
Iron or stone wheel guards at the gate | buildings | old gateways
Post boxes in a row, one always burnt or hanging | props | entrances
Doorbell panel with five surnames and different buttons for each | props | former communal flats
Entrance smell: cool stone, cats, somebody's borscht (show: cool blue light, a cat, steam) | ui,buildings | stair halls
Cellar hatch, stairs into the dark, a padlock | buildings,gameplay | yards; hint of the catacombs
Carved stone cistern head in the middle of the yard | props | centre yards
Dovecote and a man with a long pole | props,people | Moldavanka, Peresyp
Pigeons turning over the roofs at sunset, white undersides at once | sky | Moldavanka
Swifts screaming round the cornices | audio,sky | centre, May to early August
Collared dove «ку-куу-ку» at six in the morning | audio | everywhere
Gull stealing from a fish stall | pryvoz,people | Pryvoz, Rybnyi port
Rooster in the middle of a million-strong city | audio | Slobidka, Mlyny
Cicada and cricket wall of sound | audio | slopes and Fontan at night, August
Balcony glazed in window frames from three houses | buildings | khrushchyovkas
Patchwork of insulated squares on an end wall | buildings | all panel districts
Tyre swans, plastic-bottle palms, a teddy bear on a tree | props | Cheryomushky, Tairova front gardens
Carpet-beating frame used as a goal | props,people | Soviet yards
Iron rocket and globe climbing frames, layers of paint | props | Soviet yards
Swing squeak at 21:00 | audio | Soviet yards
Voice from the fifth floor calling a child to supper | audio,people | yards 19:30–21:00
Keys thrown down in a sock | people,gameplay | yards
Rope and basket let down from a balcony for bread | props,people | old town
Guitar, three chords, a bench | people,audio | yards after 22:00
Blue TV flicker synchronised in many windows | buildings | panel districts, evening
Water-carriers with 6-litre bottles at the artesian pump room | people,props | бювети in every district
«Нет воды» — everybody appears with buckets, and meets | people,gameplay | yards
Man in a vest and slippers taking out the rubbish as a social event | people | yards, 19:00
Funicular pensioner who rides one stop and says «ноги не казённые» | people,transport | Potemkin Stairs
Rummaging by headlamp before dawn | people | Starokinnyi market, Saturday and Sunday
Parrot cages, aquarium bags held up to the sun | props,people | Starokinnyi
Second-hand books in boxes, a seller reading and refusing to be interrupted | people,props | Book market, Oleksandrivskyi
Knyzhka seller's stamp-size chess set | props | Book market
Brynza in brine, a sliver offered on the knife tip | pryvoz,people | dairy hall
Fly-swat of newspaper strips over the meat | pryvoz,people | meat hall
Yellow light bulbs above the fish and red above the tomatoes | pryvoz | halls and rows
Scale with weights next to an electronic one, «контрольные весы» sign | pryvoz | Pryvoz
Handcart man shouting «Ноги! Ноги!» | pryvoz,audio | Pryvoz
Violet-handed women in mulberry season | people | markets, June
Yard mulberry stains nobody can remove | vegetation,streets | yards, June
Apricots nobody picks, ticking on to a tin roof | vegetation,audio | private streets, July
Burnt grass and thyme on the slopes, lizards, snail shells on dry stalks | vegetation | sea slopes
Silver oleaster leaves turning over in the wind | vegetation | slopes, Fontan
Red smoke-bush thickets | vegetation | slopes, October
Runner, cyclist and pensioner with poles in one lane | people | Траса здоров'я
Old men doing pull-ups in swimming trunks | people | slope gym spots
Winter swimmers with a thermos | people | Lanzheron, Otrada, winter
Champagne-factory smell and green glass behind a fence *(position from OSM; smell unsure)* | props | Frantsuzkyi Bvd
Lilac beds and students with sketchpads | vegetation,people | botanical garden, May
Open little cable-car gondola knocking at each pylon, feet over treetops | landmarks,audio | Otrada
Monastery bells across the cliff, then only sea | audio | 16th station
Fish restaurant garland bulbs and a man selling raki by torchlight | props,people | 16th station
Dacha gate with an apricot tree over it and «Обережно, злий собака»; the dog is tiny | props,people | Fontan, Chornomorka
Salt crust and black footprints | props | Kuialnyk shore
People covered in black mud waving to cars | people | Kuialnyk
Pink evening water of the liman | sea,sky | Kuialnyk, late summer
Container street with a fork-lift and a tea lady with thermoses on a cart | props,people | 7th-kilometre market
Checked bags tied with tape | props | 7th km, bus station
Laundry smell and steam from a basement window | props | Arnautskas
Barber's open door, a radio, three men not being shaved | people | Moldavanka
Shoe-repair booth 2 × 1.5 m, wall of heels, calendar | props,people | centre corners
Key-cutter who also sells honey | props,people | Arnautskas
Handwritten notice with tear-off phone tabs | props | poles and gates
«Осторожно, окрашено» on a bench, one stripe already on somebody's trousers | props,people | parks, spring
April first: clown noses on tram drivers, City Hall steps full | people,ui | Humorina, centre
City Day fireworks seen from the slopes, car alarms after each salvo | sky,audio | 2 September
New Year tree and ice on the balustrade | props,sky | Soborna and Duma squares, winter
Rain of five minutes, a river down the descent, steam from the asphalt, everyone under one arch | sky,streets,people | August storms
Strangers under that arch become friends | people,gameplay | carriage arches
Smell of rain on hot dust (show: dark spots, wind, slamming shutters) | sky,audio | first minute of a storm
Neighbour who asks where you have been all these years, and does not wait for an answer | people,gameplay | the player's yard
`;
export const TRIGGERS: Trigger[] = T.trim().split('\n').map((l) => { const [what, sys, where] = l.split(' | '); return { what, system: sys.split(',') as TriggerSystem[], where }; });
