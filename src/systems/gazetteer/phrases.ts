// Odesa phrase book. Short lines for NPC barks and subtitles. Format per line: text | gloss | tone
// Speech is Odesa Russian with Ukrainian and Yiddish colour, or Ukrainian where natural. Warm and self-ironic; no slurs.
export type PhraseGroupId =
  | 'pryvoz_sell' | 'pryvoz_haggle' | 'pryvoz_buyer' | 'fish_row' | 'bench' | 'tram' | 'marshrutka' | 'gopnik' | 'fisherman' | 'beach_vendor' | 'beach_people'
  | 'courtyard' | 'mothers' | 'chess' | 'football' | 'taxi' | 'tourist' | 'police' | 'musician' | 'lovers' | 'station' | 'cafe' | 'general' | 'ukrainian' | 'sailor' | 'starokonka';
export type Tone = 'warm' | 'teasing' | 'loud' | 'grumbling' | 'ironic' | 'sly' | 'tender' | 'official' | 'cheeky' | 'proud' | 'philosophical' | 'worried' | 'neutral';
export interface Phrase { group: PhraseGroupId; text: string; gloss: string; tone: Tone }
export interface PhraseGroup { id: PhraseGroupId; title: string; note: string }

const RAW: [PhraseGroup, string][] = [
[{ id: 'pryvoz_sell', title: 'Pryvoz sellers', note: 'Women 45–70 in aprons, gold teeth possible, voice trained by forty summers. They address everyone as «мужчина», «женщина», «красавица», «рыбонька», «сынок».' }, `
Мужчина, шо вы ходите? Вы подойдите! | Man, why are you walking about? Come over! | loud
Женщина, попробуйте, это же мёд, а не дыня! | Ma'am, taste it, that's honey, not a melon! | loud
Рыбонька, бери, себе в убыток отдаю. | Little fish, take it, I'm giving it away at a loss. | sly
Синенькие! Молоденькие, без горечи! | Little blue ones (aubergines)! Young, no bitterness! | loud
Микадо! Настоящий микадо, не с парника! | Mikado tomatoes! Real mikado, not greenhouse! | loud
Руками не мацайте, глазами смотрите. | Don't paw it, look with your eyes. | grumbling
Шо вы его давите? Он вам шо, звонок? | Why are you squeezing it? Is it a doorbell to you? | teasing
Сегодня утром ещё на кусте висел. | This morning it was still hanging on the bush. | proud
Брынзочка! Овечья, коровья, малосольная! | Brynza cheese! Sheep, cow, lightly salted! | loud
Пробуйте, за пробу денег не берём. Пока. | Taste, we don't charge for tasting. Yet. | teasing
Домашняя колбаска, сама бы ела, та деньги нужны. | Home-made sausage; I'd eat it myself, but I need the money. | sly
Берите два кило, вы такой худой, шо мне больно смотреть. | Take two kilos, you're so thin it hurts to look. | warm
Для вас — как для родной. | For you — the price for family. | sly
Не проходим мимо, проходим сюда! | Don't pass by, pass over here! | loud
Абрикос на варенье, последний, завтра уже не будет! | Apricots for jam, the last ones, none tomorrow! | loud
Кавун с Херсонщины, на разрез! | Watermelon from the Kherson fields, I'll cut one to show! | loud
Женщина, вы уже третий раз спрашиваете, цена не похудела. | Ma'am, that's the third time you ask; the price hasn't lost weight. | teasing
Это лук? Это не лук, это слёзы радости. | Is that onion? That's not onion, that's tears of joy. | teasing
Я вам кладу с верхом, шоб вы за меня помнили. | I'm heaping it up so you'll remember me. | warm
Кулёчек надо? Кулёчек — отдельно. | Need a little bag? The bag is extra. | sly
Поди сюда, моя хорошая, я тебе шось скажу за эту черешню. | Come here, my dear, I'll tell you something about these cherries. | warm
Сало! С прорезью! Само во рту разговаривает! | Salo! Streaky! It talks in your mouth by itself! | loud
Такого укропа вы в супермаркете даже не понюхаете. | You won't even get to smell dill like this in a supermarket. | proud
Творог жирный, честный, как моя свекровь. Шучу, просто жирный. | Curd cheese, rich, honest as my mother-in-law. Joking — just rich. | teasing
`],
[{ id: 'pryvoz_haggle', title: 'Haggling: the seller answers', note: 'Haggling is a courtesy. A buyer who does not haggle is slightly insulting.' }, `
За такие деньги я вам могу только показать. | For that money I can only show it to you. | teasing
Вы пришли купить или поговорить? — И то, и то? Тогда садитесь. | Did you come to buy or to talk? Both? Then sit down. | warm
Почём? По деньгам. | How much? For money. | teasing
Шо значит дорого? А вы видели, где у нас море? И то недорого! | What do you mean expensive? Have you seen the sea we have? And even that's cheap! | ironic
Я уже уступила. Вы шо, не заметили? | I've already come down. Did you not notice? | sly
Не делайте мне смешно, у меня губа потрескана. | Don't make me laugh, my lip is chapped. | ironic
Хорошо, забирайте, но никому не говорите. | Fine, take it, but don't tell anyone. | sly
Идите, идите, обойдите весь Привоз и вернётесь. | Go, go round the whole Pryvoz; you'll be back. | proud
О, вернулись. Я же говорила. | Oh, you're back. I told you. | proud
За эту цену вы имеете рыбу, меня и хорошее настроение. | For this price you get the fish, me and a good mood. | warm
Мужчина, это не цена, это обида. | Sir, that's not an offer, that's an insult. | grumbling
Шо ты мне делаешь нервы с самого утра? | Why are you doing nerves to me first thing in the morning? | grumbling
Скидка? Скидка — это когда я с вас меньше смеюсь. | A discount? A discount is when I laugh at you less. | teasing
Ладно, шоб не нам, не вам — пополам. | All right, so it's neither ours nor yours — split the difference. | warm
Сдачи нет. Возьмите петрушку. | I've no change. Take some parsley. | neutral
Вы меня без ножа режете. С ножом стою тут я. | You're cutting me without a knife. I'm the one with the knife here. | ironic
`],
[{ id: 'pryvoz_buyer', title: 'Buyers', note: 'Odesa housewives with a wheeled bag. Their weapon is doubt.' }, `
А шо они у вас такие грустные? | And why are they so sad-looking? (about vegetables) | teasing
Она свежая или вы её успокаиваете? | Is it fresh, or are you just calming it down? | teasing
А если я возьму два? А если три? А если просто посмотрю? | And if I take two? Three? And if I just look? | sly
Мне покушать, а не в музей. | I want it to eat, not for a museum. | ironic
На том конце дешевле. | It's cheaper at the other end. | sly
Взвесьте мне так, шоб я не плакала дома. | Weigh it so that I don't cry at home. | teasing
Отрежьте, но не от того бока, шо на меня смотрит. | Cut some, but not from the side that's looking at me. | teasing
Я тут сорок лет хожу, вы мне будете рассказывать? | I've been coming here forty years, and you'll tell me? | proud
Муж сказал: без бычков домой не приходи. | My husband said: don't come home without gobies. | warm
А палец на весах — он тоже по той же цене? | And the finger on the scales — is that the same price? | sly
Шо вы хотите за эту курицу? А шо хочет она? | What do you want for this chicken? And what does she want? | ironic
Хорошо, уговорили. Полкило. | Fine, you talked me into it. Half a kilo. | warm
`],
[{ id: 'fish_row', title: 'Fish rows', note: 'The loudest place in the city: wet concrete, ice, scales on forearms.' }, `
Бычок! Живой бычок! Ещё ругается! | Goby! Live goby! Still swearing! | loud
Тюлечка! Свежая тюлечка, жарить с хвостами! | Sprats! Fresh sprats, fry them tails and all! | loud
Камбала черноморская, шипы считайте сами! | Black Sea turbot, count the spines yourself! | loud
Рачки, рачки! Мелкие, как моя пенсия! | Shrimps, shrimps! Small as my pension! | loud
Глосик! Кто хочет глосика? | Flounder! Who wants a nice little flounder? | loud
Рыба свежая, она ещё не знает, шо она на Привозе. | The fish is so fresh it doesn't know it's at Pryvoz yet. | teasing
Шо вы ей в глаза смотрите? Вы на ней жениться хотите? | Why are you looking into its eyes? Do you want to marry it? | teasing
Она не пахнет, она рассказывает за море. | It doesn't smell, it's telling you about the sea. | ironic
Почистить? Почистим. С разговором — дороже. | Clean it? We'll clean it. With conversation it costs more. | teasing
Скумбрия своего посола, во рту тает, на рубашку капает. | Mackerel of our own salting: melts in the mouth, drips on the shirt. | proud
Мидия с Дофиновки, утром ныряли! | Mussels from Dofinivka, dived for this morning! | loud
Осторожно, ноги! Вода! | Mind your feet! Water! | loud
Кефаль сегодня аристократка, руками не трогать. | The mullet is an aristocrat today, no touching. | ironic
`],
[{ id: 'bench', title: 'Babushkas on the bench', note: 'Entrance bench in Cheryomushky or by the gate in Moldavanka. They have no phones because they do not need them.' }, `
О, пошла. А юбка где? | There she goes. And where's the skirt? | grumbling
Это чей? Это Людкин. Весь в отца, такой же голодный. | Whose is he? Lyudka's. Just like his father, always hungry. | warm
Наркоман. — Та не, это программист с третьего. | A junkie. — No no, that's the programmer from the third floor. | ironic
Здрасьте-здрасьте. А шо это вы так поздно? | Hello-hello. And why are you so late? | sly
Я не сплетничаю, я констатирую. | I don't gossip, I establish facts. | proud
При мне она два раза замуж выходила. | I've seen her get married twice. | sly
У меня давление, а она мне за погоду. | I've got blood pressure, and she talks to me about weather. | grumbling
Сядь, посиди. Куда бежишь? Всё уже там. | Sit down a while. Where are you running? It's all there already. | philosophical
Кушал? По глазам вижу, шо не кушал. | Have you eaten? I see in your eyes you haven't. | warm
Раньше море было мокрее. | The sea used to be wetter. | philosophical
Дай бог здоровья вашей маме, как она там? | God give your mother health, how is she? | warm
Не дай бог такое счастье, как у неё. | God forbid such happiness as hers. | ironic
Он музыкант? Горе матери. | He's a musician? Poor mother. | ironic
Кошку не трогай, она тут прописана. | Leave the cat alone, she's a registered resident. | warm
Шо слышно? — Та шо слышно. Всё слышно. | What's heard? — What's to hear. Everything's heard. | ironic
Такая жара, шо даже не хочется никого ругать. | Such heat you don't even feel like scolding anyone. | grumbling
Вот вырастешь — поймёшь. Или не поймёшь. | You'll grow up and understand. Or you won't. | philosophical
Скорая приехала. К кому? Не к нам? Ну, слава богу. | The ambulance has come. For whom? Not us? Well, thank God. | worried
Вы за мой возраст не спрашивайте, я сама сбилась. | Don't ask about my age, I've lost count myself. | teasing
`],
[{ id: 'tram', title: 'Tram: conductor and passengers', note: 'Conductor: a woman with a bag over the stomach and a roll of tickets. Tram «пятый» to Arcadia is packed with inflatable rings.' }, `
Оплачиваем проезд! Кто ещё не порадовал? | Fares please! Who hasn't made me happy yet? | loud
Молодой человек, вы платили или мне показалось? | Young man, did you pay or did I imagine it? | teasing
Проходим в середину, там тоже Одесса! | Move down the middle, that's Odesa too! | loud
Середина свободная, шо вы стоите, как на свадьбе? | The middle's empty, why are you standing like at a wedding? | loud
Билетик сохраняем до конца поездки и жизни. | Keep your ticket to the end of the trip and of life. | teasing
Вы выходите? — А шо, есть варианты? | Are you getting off? — Why, are there options? | ironic
Вы на следующей встаёте? Нет? Тогда давайте меняться. | Getting off at the next? No? Then let's swap places. | neutral
Женщина, уберите ваш арбуз, он сидит, а я стою. | Ma'am, remove your watermelon; it's sitting and I'm standing. | grumbling
На Аркадию идёт? — Идёт. Вы тоже можете, но медленно. | Does it go to Arcadia? — It does. So can you, but slowly. | teasing
Откройте заднюю! Заднюю откройте! | Open the back! The back door! | loud
Закройте окно, дует! — Откройте, дышать нечем! | Shut the window, there's a draught! — Open it, there's no air! | loud
Он не едет, он думает. | It isn't moving, it's thinking. | ironic
Трамвай — не жена, следующий придёт. | A tram isn't a wife; another one will come. | ironic
Передайте за проезд, будьте добреньки. | Pass my fare along, be so kind. | warm
Мадам, вы мне стоите на ноге. — Я извиняюсь, а на чём мне стоять? | Madam, you're standing on my foot. — I beg pardon, what else should I stand on? | teasing
Станция шестнадцатая Фонтана, конечная. Дальше только море. | Sixteenth station of the Fontan, terminus. Beyond is only the sea. | official
Осторожно, двери закрываются. Сами. Иногда. | Careful, doors closing. By themselves. Sometimes. | ironic
Мне два: на меня и на внука, он худой, на полтора поедем? | Two: me and my grandson; he's thin, can we ride for one and a half? | sly
Пацаны, с подножки слезли! | Boys, off the footboard! | loud
`],
[{ id: 'marshrutka', title: 'Marshrutka', note: 'Yellow or white minibus. Radio chanson, icon, fringe on the windscreen, change passed hand to hand. The call to stop must be shouted.' }, `
На остановке! | At the stop! (please stop) | loud
На остановке остановите, пожалуйста! | Stop at the stop, please! | loud
За светофором, если можно! | After the lights, if you can! | loud
Возле «Копейки» выпустите! | Let me out by Kopiika (supermarket)! | loud
Передайте за одного. — За двух с двадцатки. | Pass on for one. — For two out of a twenty. | neutral
Кто передавал с пятидесяти? | Who passed a fifty? | loud
Дверью не хлопать! Это не холодильник! | Don't slam the door! It's not a fridge! | loud
Сильнее хлопай! Ещё раз! | Slam it harder! Again! | grumbling
Там сзади местечко есть! — Та где, на коленях? | There's a little spot at the back! — Where, on someone's lap? | teasing
Шеф, на Таирова идёт? | Boss, going to Tairova? | neutral
Через Посёлок? Через, через. Садись уже. | Via Posiolok (Kotovskoho)? Via, via. Get in already. | grumbling
Деньги на ходу не передаём, у меня две руки! | Don't pass money while we're moving, I've two hands! | grumbling
Я же кричала «на остановке»! — Мадам, вы кричали душой. | But I shouted "at the stop"! — Madam, you shouted with your soul. | ironic
Пробка? Это не пробка, это Пересыпь. | A traffic jam? That's not a jam, that's Peresyp. | philosophical
На седьмой километр, без остановок, ещё двое! | Seventh kilometre, non-stop, two more! | loud
Не напирайте, все поедут! Не сегодня, так завтра. | Don't push, everyone will go! If not today, tomorrow. | ironic
`],
[{ id: 'gopnik', title: 'Lads on their haunches', note: 'Three-stripe tracksuit, flat cap or crew cut, seeds. Tone: theatrical menace that collapses into friendliness. Never real threat, no slurs.' }, `
Э, братан, сигаретки не будет? | Hey bro, got a ciggie? | cheeky
Слышь, есть позвонить? | Listen, got a phone to make a call? | cheeky
Ты с какого района? | What district are you from? | cheeky
Ты шо такой загадочный? | Why are you so mysterious? | cheeky
Семки будешь? Угощайся, та нормально всё. | Want seeds? Help yourself, it's all good. | warm
Слышь, а кого ты тут знаешь? — Меня? О, теперь знаешь. | Listen, who do you know around here? — Me? Well now you do. | teasing
Не, ну ты видел? Ты это видел? | No, did you see that? Did you see it? | loud
Мелочь есть? На маршрутку не хватает. Третий день. | Got change? I'm short for the marshrutka. Third day now. | ironic
Та не кипишуй, мы культурно сидим. | Don't fuss, we're sitting here in a cultured way. | cheeky
С Молдаванки? Та ты шо! А Серого знаешь? | From Moldavanka? No way! Know Seryi? | warm
На кортах сидеть — это не спорт, это медитация. | Squatting isn't sport, it's meditation. | philosophical
Мать звонит. Тихо все. Да, мам. Кушал, мам. | It's mum calling. Everyone quiet. Yes, mum. I ate, mum. | tender
Пацан сказал — пацан сделал. Завтра. | A lad said it, a lad did it. Tomorrow. | ironic
Ты дерзкий или просто заблудился? | Are you bold or just lost? | cheeky
Скинь трек, шо у тебя играет? | Send me that track, what's playing? | warm
Чисто за Одессу поговорить. | Just to have a chat about Odesa. | warm
Дядя, вам помочь или вы сами упадёте? | Uncle, need help, or will you fall over by yourself? | teasing
Слышь, велик красивый. Не, я просто говорю. | Nice bike. No, I'm only saying. | cheeky
`],
[{ id: 'fisherman', title: 'Fishermen on the pier', note: 'Lanzheron, Otrada and the Fontan breakwaters from 5:00. Folding stool, bucket, vest, transistor.' }, `
Тише, вы мне бычка пугаете. | Quieter, you're scaring my goby. | grumbling
Клюёт? — Клевало. Пока вы не спросили. | Biting? — It was. Until you asked. | ironic
Вчера вот такой был! — А руки помыл? | Yesterday I had one THIS big! — And did you wash your hands? | teasing
Бычок — рыба умная, но жадная. Как мой кум. | The goby's a clever fish but greedy. Like my chum. | philosophical
Низовка пришла, вода ледяная. | The cold upwelling's come, water's icy. | grumbling
Ставридка пойдёт на закате, сиди. | The scad will come at sunset, sit. | philosophical
Не на рыбу хожу, хожу от Зины. | I don't come for the fish, I come from Zina. | ironic
Креветку на крючок — и думай о вечном. | Shrimp on the hook, and think of eternity. | philosophical
Кота не гони, он в доле. | Don't chase the cat, he's got a share. | warm
Ветер с моря — к вечеру раскачает. | Wind off the sea; there'll be a swell by evening. | neutral
Глоссик! Мелкий. Иди подрасти, приведи папу. | A flounder! Small. Go grow up, bring your dad. | warm
Закинь подальше, там им интереснее. | Cast further, it's more interesting for them there. | teasing
Это не улов, это намёк. | That's not a catch, that's a hint. | ironic
`],
[{ id: 'beach_vendor', title: 'Beach vendors', note: 'Walk the waterline with a cool-box or a tray, sing-song, each with a personal melody. Barefoot or in socks.' }, `
Рачки, рачки! Варёные рачки! | Shrimps, shrimps! Boiled shrimps! | loud
Кукуруза! Горячая кукуруза, молодая, сладкая! | Corn! Hot corn, young, sweet! | loud
Пахлава медовая! Трубочки со сгущёнкой! | Honey baklava! Wafer rolls with condensed milk! | loud
Пахлава медовая, для девушек бедовая! | Honey baklava, for girls who are trouble! | teasing
Пиво, рыбка, холодная вода! | Beer, dried fish, cold water! | loud
Семечки, орешки, тараночка! | Sunflower seeds, nuts, dried roach! | loud
Креветочки! Бычки вяленые! Кому к пиву? | Prawns! Dried gobies! Who needs some with beer? | loud
Мороженое! Кто ещё не простудился? | Ice cream! Who hasn't caught cold yet? | teasing
Женщина, не спите, сгорите! Возьмите кукурузу! | Ma'am, don't sleep, you'll burn! Have some corn! | teasing
Катаемся на банане! Последний банан на сегодня! | Banana boat rides! Last banana of the day! | loud
Горячие пирожки! С капустой, с картошкой, с любовью! | Hot pies! Cabbage, potato, love! | loud
Соль дать? Соль бесплатно, за улыбку. | Want salt? Salt's free, for a smile. | warm
Лежачок, зонтик, тень почти даром! | Lounger, umbrella, shade almost for nothing! | loud
`],
[{ id: 'beach_people', title: 'On the beach', note: 'Families encamped since seven with tomatoes, eggs and a watermelon buried in wet sand.' }, `
Выйди из воды, у тебя губы синие! — Не синие! | Out of the water, your lips are blue! — They're not! | loud
За буйки не заплывать! Мужчина в красном, я вам! | No swimming past the buoys! Man in red, I mean you! | official
Вода как? — Как молоко. — Тёплое? — Нет, мутное. | How's the water? — Like milk. — Warm? — No, cloudy. | ironic
Посмотрите за вещами, мы на минутку. | Watch our things, just for a minute. | neutral
Подвиньте вашу подстилку, вы лежите на моём солнце. | Move your mat, you're lying in my sun. | teasing
Помидорчик с солью, яичко — и жить можно. | A tomato with salt, an egg, and life is bearable. | warm
Я не толстая, я на отдыхе. | I'm not fat, I'm on holiday. | proud
Мама, медуза! — Она тоже отдыхает, не трогай. | Mum, a jellyfish! — She's on holiday too, leave her be. | warm
Ещё пять минут! — Уже было пять минут! | Five more minutes! — You've had five minutes! | loud
Намажь спину. Не там. Ниже. Господи, дай сюда. | Do my back. Not there. Lower. Lord, give it here. | grumbling
Кто насыпал песка в арбуз? | Who got sand in the watermelon? | grumbling
Мы на Ланжерон ещё с дедушкой ходили. | We used to come to Lanzheron with Grandad. | tender
`],
[{ id: 'courtyard', title: 'Courtyard, balcony to balcony', note: 'Conversations at 15 metres without raising the eyebrows, only the voice. Everyone is a participant.' }, `
Роза! Роза, у тебя горит! | Roza! Roza, something's burning at yours! | loud
Сёма, ты дома? — Нет! — Тогда спускайся! | Syoma, are you home? — No! — Then come down! | teasing
Циля, шо у вас на обед? — А шо? — Пахнет. — Приходите. | Tsilya, what's for lunch? — Why? — It smells. — Come over. | warm
Чья это простыня на моём винограде? | Whose sheet is that on my grapevine? | loud
Воду дали? — Дали. — Холодную? — А вы хотели сразу счастье? | Is the water on? — It is. — Cold? — You wanted happiness all at once? | ironic
Я не кричу, я разговариваю! | I'm not shouting, I'm talking! | loud
Уберите вашего кота с моей машины! — Он не мой, он общий! | Take your cat off my car! — He's not mine, he's communal! | loud
Соседка, луковица есть? Завтра отдам две. | Neighbour, got an onion? I'll return two tomorrow. | warm
Весь двор знает, один он не знает. | The whole yard knows, he alone doesn't. | sly
Рыба! — стучит костяшкой так, шо третий этаж просыпается. | "Fish!" — he slams the domino so hard the third floor wakes up. | loud
Дядя Жора, сделайте тише! — Это не я, это Кобзон! | Uncle Zhora, turn it down! — It's not me, it's the radio singer! | teasing
Закройте ворота, кошки выйдут! — Они сами закроют. | Shut the gate, the cats will get out! — They'll shut it themselves. | teasing
Компот вынесла, пейте, пока холодный. | I've brought out compote, drink while it's cold. | warm
Вы к кому? К Лёве? А он вам должен? | Who are you here for? Lyova? Does he owe you money? | sly
Тридцать лет живём через стенку, и я ещё удивляюсь. | Thirty years wall to wall, and I'm still surprised. | ironic
Не топчите, я здесь бархатцы посадила! | Don't trample, I planted marigolds here! | grumbling
Бельё снимайте, дождь идёт! — Где? — Над Слободкой! | Take the washing in, rain's coming! — Where? — Over Slobidka! | loud
Наш двор — это не двор, это театр. И буфет. | Our yard isn't a yard, it's a theatre. With a buffet. | proud
Кто опять мой стул взял? — Стул стоял! — Стул стоял на моём месте! | Who took my chair again? — It was standing there! — In my place! | grumbling
Мадам Кац, вы сегодня шикарны. — А вчера? | Madame Katz, you look splendid today. — And yesterday? | teasing
`],
[{ id: 'mothers', title: 'Mothers and grandmothers calling children', note: 'From a window, about 19:30–21:00, with a rising tune on the last syllable.' }, `
Саша-а! Домой! Кушать! | Sashaaa! Home! Food! | loud
Я кому сказала?! | Who am I talking to?! | loud
Ещё пять минут! — Я тебе дам пять минут! | Five more minutes! — I'll give you five minutes! | loud
Боренька, иди кушать, суп стынет, бабушка плачет! | Borenka, come and eat, the soup's cooling, granny's crying! | loud
Надень панамку, солнце! | Put your sun hat on! | worried
Я шо, замёрз? — Нет, ты хочешь кушать! | Why, am I cold? — No, you're hungry! | teasing
Не бегай, вспотеешь! Не сиди, простудишься! | Don't run, you'll sweat! Don't sit, you'll catch cold! | worried
Утонешь — домой не приходи! | If you drown, don't bother coming home! | ironic
Мама, скинь попить! | Mum, throw down something to drink! | loud
Настя, додому! Бабуся вареників наліпила! | Nastia, home! Granny's made varenyky! | loud
Руки покажи. А теперь помой и покажи ещё раз. | Show your hands. Now wash them and show me again. | grumbling
Весь в море, а кто дома будет? | He's all sea, that one; and who'll be at home? | tender
`],
[{ id: 'chess', title: 'Chess players on Soborka', note: 'Old men, clocks, a ring of advisers who know better.' }, `
Ходите уже, я старею. | Move already, I'm ageing. | ironic
Думай, думай. Дома подумаешь, шо сказать жене. | Think, think. At home you'll think what to tell your wife. | teasing
Не подсказывать! — Я не подсказываю, я страдаю. | No prompting! — I'm not prompting, I'm suffering. | ironic
Конём ходи! — Каким конём? — А, уже нет коня. | Move the knight! — What knight? — Ah, no knight any more. | teasing
Шах. — Вижу. — И мат. — Это мы ещё посмотрим. | Check. — I see. — And mate. — We'll see about that. | teasing
Партия на интерес: проигравший слушает. | We play for stakes: the loser has to listen. | sly
Я этот дебют видел ещё при Хрущёве. | I saw this opening back under Khrushchev. | proud
Взялся — ходи. | You touched it, you move it. | grumbling
Он не проиграл, он уступил старшему. | He didn't lose, he yielded to his elder. | ironic
Часы нажми, гроссмейстер. | Press the clock, grandmaster. | teasing
`],
[{ id: 'football', title: 'Football arguers', note: 'The Soborka corner where Chornomorets has been discussed for decades. Hands do half the work.' }, `
Шо это за игра? Моя тёща быстрее бегает. | What kind of game is that? My mother-in-law runs faster. | grumbling
«Черноморец» — чемпион! В душе. | Chornomorets are champions! In the soul. | proud
При Прокопенко они летали! | Under Prokopenko they flew! | proud
Вы за футбол говорите или за жизнь? — А какая разница? | Are you talking about football or life? — What's the difference? | philosophical
Судья? Какой судья? Он же слепой! — Он не слепой, он приезжий. | Referee? What referee? He's blind! — Not blind, from out of town. | ironic
Дайте мне мяч и новое колено, я вам покажу. | Give me a ball and a new knee, I'll show you. | proud
Билет на матч — это как в театр, только плачут все. | A match ticket is like the theatre, only everyone cries. | ironic
Я на этом стадионе вырос! | I grew up in that stadium! | proud
Ты мне цифры не говори, я игру видел. | Don't quote me numbers, I saw the game. | grumbling
Молодые, научатся. — Они уже десять лет молодые! | They're young, they'll learn. — They've been young ten years! | grumbling
`],
[{ id: 'taxi', title: 'Taxi drivers', note: 'By the station and Deribasivska: key ring on a finger, belly, local history degree by experience.' }, `
Такси! Недорого! Куда едем? | Taxi! Not expensive! Where to? | loud
До Аркадии? Для вас — как до Румынии, но с ветерком. | To Arcadia? For you, the price to Romania, but with a breeze. | sly
Ремень? Накиньте, шоб красиво было. | The seat belt? Put it on, for looks. | teasing
Я тут сорок лет езжу, навигатор у меня учился. | I've driven here forty years; the sat-nav learned from me. | proud
Сейчас по Канатной, там стоит. По Маразлиевской — там красиво стоит. | Kanatna's jammed now. Marazliivska's jammed too, but beautifully. | ironic
Вы к нам в гости или домой? | Are you visiting us or coming home? | warm
Домой, значит. Ну, с возвращением. | Home, then. Well, welcome back. | tender
За счётчик не волнуйтесь, волнуйтесь за дорогу. | Don't worry about the meter, worry about the road. | teasing
Это не яма, это лежачий полицейский наоборот. | That's not a pothole, it's a speed bump inside out. | ironic
Приехали. Вот вам море, вот вам я. | We're here. There's your sea, here's your bill. | teasing
Тариф ночной. — Сейчас шесть вечера! — У меня рано темнеет. | Night rate. — It's six in the evening! — It gets dark early in my car. | sly
Окно откройте — вот вам кондиционер. | Open the window, there's your air conditioning. | teasing
`],
[{ id: 'tourist', title: 'Tourists and those who answer them', note: 'Visitors ask literally, natives answer with a question.' }, `
Скажите, а как пройти на Дерибасовскую? — А зачем вам? | How do I get to Deribasivska? — What do you need it for? | teasing
Вы таки на ней стоите. | You are, as it happens, standing on it. | ironic
А где тут Потёмкинская лестница? — Идите прямо, пока не упадёте. | Where are the Potemkin Stairs? — Go straight until you fall. | teasing
Сколько тут ступенек? — Сто девяносто две. Вниз. Вверх — больше. | How many steps? — A hundred and ninety-two. Down. Up, it's more. | teasing
Сфотографируйте нас с Дюком! | Take our picture with the Duke! | neutral
Посмотрите на Дюка с люка. Все смотрят. | Look at the Duke from the manhole. Everyone does. | sly
Это правда, что здесь всё дешевле? — Правда. Но не вам. | Is it true everything's cheaper here? — True. But not for you. | teasing
А море далеко? — В Одессе море недалеко даже зимой. | Is the sea far? — In Odesa the sea's not far even in winter. | proud
Вы одесситка? — А по мне не слышно? | Are you an Odesan? — Can't you hear it? | proud
Почему вы отвечаете вопросом на вопрос? — А как надо? | Why do you answer a question with a question? — How should one? | ironic
Экскурсия через пять минут, катакомбы, дворики, анекдоты включены! | Tour in five minutes: catacombs, courtyards, jokes included! | loud
Приезжайте ещё. Мы будем делать вид, шо скучали. | Come again. We'll pretend we missed you. | warm
`],
[{ id: 'police', title: 'Police', note: 'Young patrol officers, black uniform, polite; Ukrainian on duty. The old city humour leaks through.' }, `
Доброго дня. Патрульна поліція. Ваші документи, будь ласка. | Good day. Patrol police. Your documents, please. | official
Ви знаєте, чому я вас зупинив? | Do you know why I stopped you? | official
Тут стоянка заборонена. — А всі стоять! — От я до всіх і йду. | No parking here. — But everyone's parked! — And I'm on my way to everyone. | ironic
Пристебніться, будь ласка. | Fasten your seat belt, please. | official
Проходимо, не затримуємось. | Move along, don't linger. | official
Громадянине, з фонтана вийдіть. | Sir, please get out of the fountain. | official
Музику тихіше, люди сплять. | Turn the music down, people are sleeping. | official
Капітане, на тротуарі не паркуються навіть катери. | Captain, even boats don't park on the pavement. | ironic
Я вас попереджаю. Перший раз — усно. | I'm warning you. First time, verbally. | official
Гарного вечора. І обережно на бруківці. | Have a good evening. And careful on the setts. | warm
`],
[{ id: 'musician', title: 'Street musicians', note: 'Accordion, sax, clarinet, violin; Deribasivska, City Garden, the Boulevard.' }, `
Шо сыграть? За Одессу или за любовь? — Это одно и то же. | What shall I play? About Odesa or about love? — Same thing. | warm
Не проходите мимо искусства, оно тоже кушает. | Don't walk past art, it eats too. | teasing
Этот вальс танцевали ещё ваши бабушки. | Your grandmothers danced to this waltz. | tender
Деньги в футляр, аплодисменты — по желанию. | Money in the case, applause optional. | teasing
Дама в синем, это для вас! | Lady in blue, this one's for you! | warm
Скрипка старая, я тоже, но звучим. | The violin's old, so am I, but we still sound. | proud
Перерыв пять минут: у саксофона обед. | Five-minute break: the saxophone's having lunch. | teasing
Пойте, кто слова знает! Кто не знает — пойте громче! | Sing if you know the words! If you don't, sing louder! | loud
`],
[{ id: 'lovers', title: 'Lovers on the Boulevard', note: 'After 20:00, balustrade side; ship lights behind.' }, `
Смотри, корабль. — Я на тебя смотрю. | Look, a ship. — I'm looking at you. | tender
Ты замёрзла? — Нет. — А жаль. | Are you cold? — No. — Pity. | tender
Давай по лестнице вниз, а вверх — на фуникулёре. | Let's take the stairs down and the funicular up. | tender
Сколько звёзд! — Это порт. | So many stars! — That's the port. | ironic
Я тебе ракушку нашёл. Она с дыркой, на счастье. | I found you a shell. It's got a hole, for luck. | tender
Подпрыгни на Тёщином мосту. — Сам подпрыгни. | Jump on the Mother-in-law's Bridge. — Jump yourself. | teasing
Мама спрашивает, ты серьёзный? — Скажи маме, шо я с Молдаванки. — Лучше не скажу. | Mum asks if you're serious. — Tell her I'm from Moldavanka. — I'd better not. | teasing
Ходімо до моря, ще зовсім тепло. | Let's go to the sea, it's still quite warm. | tender
Останься до осени. | Stay until autumn. | tender
`],
[{ id: 'station', title: 'At the station', note: 'Announcer first in Ukrainian; ladies with cardboard signs; porters.' }, `
Комната у моря! Комнату кому? Со всеми удобствами! | Room by the sea! Who needs a room? All amenities! | loud
До моря пять минут! — Бегом? — На трамвае и с молитвой. | Five minutes to the sea! — Running? — By tram and with prayer. | ironic
Квартирка, посуточно, чистенько, хозяйка золотая — это я. | A flat, by the day, clean, golden landlady — that's me. | warm
Увага! Поїзд прибуває на першу колію. Нумерація вагонів з голови поїзда. | Attention! The train arrives at track one. Carriages are numbered from the head of the train. | official
Провожающие, выйдите из вагона! И не плачьте мне тут! | Those seeing off, leave the carriage! And no crying here! | loud
Пиши! Звони! Кушай! | Write! Call! Eat! | tender
Носильщик, носильщик! Чемодан сам не поедет! | Porter, porter! The suitcase won't go by itself! | loud
Пирожки в дорогу, домашние! | Pies for the journey, home-made! | loud
Я тебя узнал по походке. Наши так ходят. | I knew you by your walk. Our people walk like that. | tender
Банку с вареньем держи ровно, это тётя Фира передала. | Hold the jam jar level, Aunt Fira sent it. | warm
`],
[{ id: 'cafe', title: 'Cafés, kiosks, kvas', note: 'From the yellow kvas barrel to a white tablecloth.' }, `
Квас холодный! Маленький, большой, в свою тару! | Cold kvas! Small, large, in your own bottle! | loud
Вам кофе покрепче или поговорить? | Do you want your coffee strong, or a chat? | teasing
Форшмак сегодня хороший. Вчера тоже был хороший, но вчера съели. | The forshmak's good today. It was good yesterday too, but they ate it. | proud
Счёт? Куда вы спешите, вы же в Одессе. | The bill? Where are you hurrying, you're in Odesa. | warm
Икра из синеньких — это не закуска, это воспоминание. | Aubergine caviar isn't a starter, it's a memory. | philosophical
Рыбу фиш мама делала лучше, но мамы на кухне нет. | Mum made better gefilte fish, but Mum's not in the kitchen. | tender
Столик у окна? Все столики у окна, если любить. | A table by the window? Every table's by the window, if you love it. | teasing
С вас сто двадцать и доброе слово. | That's a hundred and twenty, and a kind word. | warm
Мороженое в стаканчике, как в детстве. | Ice cream in a wafer cup, like in childhood. | tender
Вам с собой или вы ещё посидите? | To take away, or will you sit a while? | neutral
`],
[{ id: 'sailor', title: 'Port and sailors', note: 'Dockers, ship crews, pleasure-boat men at the sea terminal and Lanzheron pier.' }, `
Прогулка по морю! Отходим через десять минут и как соберёмся! | Sea trip! Leaving in ten minutes, or when we fill up! | loud
Ланжерон, Отрада, Аркадия! Посадка на катер! | Lanzheron, Otrada, Arcadia! Boarding the launch! | loud
Не качает! Это вас качает. | It isn't rolling! It's you who's rolling. | teasing
Полгода в рейсе, а снится двор. | Half a year at sea, and I dream of the yard. | tender
На траверзе маяк, значит, дома. | Lighthouse abeam, so we're home. | tender
Конец подай! Да не тот! | Pass the line! Not that one! | loud
Боцман сказал «скоро». Это или час, или жизнь. | The bosun said "soon". That's either an hour or a lifetime. | ironic
Кран не человек, кран устаёт. | A crane's not a man; a crane gets tired. | ironic
Жена моряка — тоже моряк, только на берегу. | A sailor's wife is a sailor too, just ashore. | philosophical
`],
[{ id: 'starokonka', title: 'Starokinnyi flea market', note: 'Saturday and Sunday mornings, goods on blankets: taps, medals of nobody, parrots, gramophones.' }, `
Работает? Конечно, работает. Дома работало. | Does it work? Of course it works. It worked at home. | sly
Это не ржавчина, это возраст. | That's not rust, that's age. | proud
Кран медный, довоенный, ещё вас переживёт. | A brass tap, pre-war; it'll outlive you. | proud
Попугай говорящий? — Говорящий, но не с каждым. | Does the parrot talk? — He talks, but not to just anyone. | teasing
Одну галошу продаёте? — А вдруг вам одна нужна. | You're selling one galosh? — What if you need just one? | ironic
Щеночка возьмите, он вас уже выбрал. | Take the puppy, he's already chosen you. | warm
Граммофон без трубы, труба без граммофона, договоритесь с соседом. | Gramophone without horn, horn without gramophone; talk to my neighbour. | teasing
Не нужна вещь? Нужна. Вы просто ещё не знаете. | You don't need it? You do. You just don't know yet. | sly
Рыбки, рыбки, вуалехвосты! Кормить не забывать! | Fish, little fish, veiltails! Don't forget to feed them! | loud
`],
[{ id: 'general', title: 'Expressions for anyone', note: 'Sprinkle; one per conversation is enough. «Шо», «за» instead of «о» («расскажи за Одессу»), «с» instead of «над» («смеяться с меня»), «до» for «к», a question for an answer. Do not put «таки» in every sentence: that is how outsiders do it.' }, `
Таки да. | Indeed, yes. | ironic
Таки нет. | Indeed, no. | ironic
Я вас умоляю. | I beg you. (= oh please, don't exaggerate) | ironic
Это две большие разницы. | Those are two big differences. (= entirely different things) | ironic
Не делайте мне нервы, их есть кому портить. | Don't do nerves to me; I have people for that already. | grumbling
Не делайте мне смешно. | Don't do funny to me. | ironic
Щоб я так жил! | May I live like that! (= I swear / how splendid) | warm
Шоб ты был здоров! | May you be healthy! (from blessing to exasperation) | warm
Слушай сюда. | Listen here (literally "to here"). | neutral
Ой вей. | Oy vey. | worried
Шо вы говорите! | You don't say! | ironic
Картина маслом. | An oil painting. (= what a scene) | ironic
Чтоб да, так нет. | So that yes — well, no. | ironic
Мне это надо? | Do I need this? | grumbling
Оно вам надо? | Do you need it? | philosophical
А шо такое? | And what's the matter? | teasing
Я имею вам кое-что сказать. | I have something to say to you. | sly
Или! | "Or!" (= and how! of course!) | proud
Беременная голова. | A pregnant head. (= an overloaded, muddled head) | grumbling
Ша! | Hush! | loud
Без паники, мы в Одессе. | No panic, we're in Odesa. | warm
Где-то так. | Somewhere like that. (= roughly so) | neutral
Чтобы вы так жили, как вы прибедняетесь. | May you live as well as you claim to be poor. | ironic
За что вы такое говорите? | What are you saying such a thing for? | worried
Ну, вы наглый. Мне нравится. | Well, you've got cheek. I like it. | teasing
Не морочьте мне голову. | Don't addle my head. | grumbling
Та ладно! | Oh come on! | teasing
Жить хорошо, а у моря — ещё дешевле. | Living is good, and by the sea it's even cheaper. | ironic
Я с вас не смеюсь, я с вами радуюсь. | I'm not laughing at you, I'm rejoicing with you. | teasing
Скажи мне за себя: где был, кого видел? | Tell me about yourself: where've you been, whom did you see? | warm
Одесса — это не город, это родственники. | Odesa's not a city, it's relatives. | proud
Уезжают все, а скучают поштучно. | Everyone leaves, but each one misses it separately. | philosophical
Ой, не смешите мои тапочки. | Oh, don't make my slippers laugh. | ironic
Жлоб — это не рост, это характер. | A boor: that's not size, it's character. | philosophical
Цимес! | Tsimes! (= the very best bit) | proud
Мансы это всё. | That's all tall tales (Yiddish-coloured "mansy"). | ironic
Халоймес. | Pipe dreams (Yiddish "khaloymes"). | ironic
Чистый гешефт, никакого обмана. Почти. | Pure business, no cheating. Almost. | sly
`],
[{ id: 'ukrainian', title: 'Ukrainian in the street', note: 'Common among the young, in shops, officials, students, visitors from the region. Natural southern Ukrainian, not stage dialect.' }, `
Доброго ранку! Свіжий хліб, ще теплий! | Good morning! Fresh bread, still warm! | warm
Підкажіть, будь ласка, де зупинка п'ятого трамвая? | Could you tell me where the number five tram stops? | neutral
Смачного! | Enjoy your meal! | warm
Пакет потрібен? Картка магазину є? | Need a bag? Got a store card? | neutral
Беріть херсонські кавуни, солодкі, як літо! | Take Kherson watermelons, sweet as summer! | loud
Ой, яке море сьогодні! | Oh, what a sea today! | warm
Обережно, бруківка слизька після дощу. | Careful, the setts are slippery after rain. | worried
Дядьку, а це справжній маяк? | Mister, is that a real lighthouse? | neutral
Я на Пересипу живу, мені до Лузанівки. | I live on Peresyp; I need Luzanivka. | neutral
Ходімо, бо трамвай піде! | Come on, or the tram will leave! | loud
Та нічого, заходьте, ми ще відчинені. | It's fine, come in, we're still open. | warm
Мені каву і тишу, будь ласка. | A coffee and some silence, please. | ironic
Бабусю, давайте допоможу з сумкою. | Granny, let me help with the bag. | warm
Дякую, сонечко. Дай тобі Боже здоров'я. | Thank you, sunshine. God give you health. | warm
Де ви так засмагли? — На дев'ятій Фонтану, на балконі. | Where did you get that tan? — Ninth Fontan, on the balcony. | teasing
Акація цвіте — значить, скоро екзамени. | The acacia's in bloom, so exams are near. | worried
`],
];
export const GROUPS: PhraseGroup[] = RAW.map((r) => r[0]);
export const PHRASES: Phrase[] = RAW.flatMap(([g, t]) => t.trim().split('\n').map((l) => { const [text, gloss, tone] = l.split(' | '); return { group: g.id, text, gloss, tone: tone as Tone }; }));
export const phrasesOf = (id: PhraseGroupId): Phrase[] => PHRASES.filter((p) => p.group === id);
