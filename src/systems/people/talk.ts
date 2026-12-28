// What people say. Lines come from the gazetteer's phrase book; short exchanges are written here in the same voice.
import type { PhraseGroupId } from '@/systems/gazetteer/phrases';

/** archetype → phrase group when no scene says otherwise */
export const GROUP_OF: Record<string, PhraseGroupId> = {
  babushka: 'bench', dedushka: 'courtyard', market_seller: 'pryvoz_sell', fishmonger: 'fish_row', butcher: 'pryvoz_sell', gopnik: 'gopnik', tourist: 'tourist', beachgoer: 'beach_people', beach_vendor: 'beach_vendor', mother: 'mothers', sailor: 'sailor', police: 'police',
  musician: 'musician', fisherman: 'fisherman', waiter: 'cafe', chess_player: 'chess', taxi_driver: 'taxi', telnyashka: 'sailor', uncle: 'general', matron: 'courtyard', shopper: 'pryvoz_buyer', student: 'ukrainian', office_woman: 'ukrainian', teen: 'general', man: 'general', woman: 'general', intellectual: 'general', worker: 'general', janitor: 'courtyard', businessman: 'ukrainian', dogwalker: 'general', bride: 'lovers', groom: 'lovers',
};
const F = ['Тётя Роза', 'Баба Люба', 'Мария Фёдоровна', 'Баба Зина', 'Софья Марковна', 'Тётя Валя', 'Нина Петровна', 'Тётя Циля'], M = ['Дядя Жора', 'Семён Маркович', 'Дядя Коля', 'Борис Ильич', 'Пётр Степанович', 'Дядя Лёва'];
export const NAMES: Record<string, string[]> = {
  babushka: F, matron: F, dedushka: M, uncle: M, chess_player: M, intellectual: ['Аркадий Львович', 'Марк Соломонович', 'Илья Наумович'], market_seller: ['Тётя Галя', 'Люся', 'Тётя Рая', 'Оксана', 'Тётя Света'], fishmonger: ['Тётя Соня', 'Лида', 'Тамара', 'Зоя'], butcher: ['Вася-мясник', 'Гриша'], gopnik: ['Колян', 'Серый', 'Димон', 'Вадик', 'Толик'],
  taxi_driver: ['Таксист Миша', 'Таксист Ашот', 'Таксист Валера'], fisherman: ['Рыбак Степаныч', 'Рыбак Женя', 'Рыбак дядя Толя'], beach_vendor: ['Продавщица пахлавы', 'Рачник'], police: ['Патруль'], tourist: ['Турист', 'Туристка'], sailor: ['Курсант'], musician: ['Музыкант'], waiter: ['Официант'], mother: ['Мама'], child: ['Малой'], schoolchild: ['Школьник'], teen: ['Подросток'], student: ['Студент'], janitor: ['Дворничка'], worker: ['Рабочий'], jogger: ['Бегун'], cyclist: ['Велосипедист'], telnyashka: ['Боцман'], bride: ['Невеста'], groom: ['Жених'], shopper: ['Покупательница'], businessman: ['Прохожий'], man: ['Прохожий'], woman: ['Прохожая'], office_woman: ['Прохожая'], beachgoer: ['Отдыхающий'], dogwalker: ['Прохожий'],
};
/** [who, line, gloss]; who 0 = them, 1 = you */
export type Line = [0 | 1, string, string];
export const DIALOGS: Record<string, Line[][]> = {
  gopnik: [
    [[0, 'Слышь, братан, семки есть?', 'Hey bro, got any seeds?'], [1, 'Нету.', 'No.'], [0, 'Ну на, держи. Шо ты как не родной.', "Here then, take some. Why act like a stranger."], [0, 'Садись, в ногах правды нет. На кортах — есть.', 'Sit down, there is no truth in standing. In squatting there is.']],
    [[0, 'Есть позвонить?', 'Got a phone I could use?'], [1, 'А кому?', 'Who to?'], [0, 'Маме. Сказать, шо я уже иду.', "My mum. To say I'm on my way."], [0, 'Третий час иду.', "Been on my way three hours."]],
    [[0, 'Ты с какого района?', 'What district are you from?'], [1, 'Я здесь вырос.', 'I grew up here.'], [0, 'Та ладно! А я смотрю — лицо знакомое.', 'No way! I was thinking, I know that face.'], [0, 'Если шо — мы тут. Мы всегда тут.', "If anything, we're here. We're always here."]],
  ],
  bench: [
    [[0, 'Ты чей будешь?', 'Whose boy would you be?'], [1, 'Я из третьего подъезда. Был.', 'From entrance three. Used to be.'], [0, 'Боже ж мой, как вырос! А мама как?', 'My God, how you have grown! And how is your mother?'], [0, 'Передай, шо Люба спрашивала. Она знает, какая.', 'Tell her Lyuba was asking. She knows which one.']],
    [[1, 'Добрый вечер.', 'Good evening.'], [0, 'Добрый, если не врут. Ты кушал?', 'Good, if they are not lying. Have you eaten?'], [1, 'Кушал.', 'I have.'], [0, 'По тебе не видно.', 'It does not show.']],
    [[0, 'А шо ты такой худой ходишь?', 'Why do you go about so thin?'], [0, 'Подожди, я тебе сейчас абрикосов вынесу.', "Wait, I'll bring you out some apricots."], [1, 'Та не надо!', "No need, really!"], [0, 'А кто тебя спрашивает?', "And who's asking you?"]],
  ],
  pryvoz_sell: [
    [[1, 'Почём?', 'How much?'], [0, 'Для вас или вообще?', 'For you, or in general?'], [1, 'Для меня.', 'For me.'], [0, 'Для вас дороже, вы по глазам приезжий. Шучу! Берите.', "For you it's more, your eyes say you're from away. Joking! Take it."]],
    [[1, 'А они сладкие?', 'Are they sweet?'], [0, 'Мужчина, сладкая у меня жизнь. А это — мёд!', "Sir, sweet is what my life is. This — is honey!"], [0, 'Пробуйте. Косточку не глотайте, она на развод.', "Taste. Don't swallow the stone, it's for planting."]],
    [[0, 'Вы шо, фотографируете или берёте?', 'Are you taking pictures or taking tomatoes?'], [1, 'Я тут с бабушкой ходил. Маленьким.', 'I used to come here with my grandmother. When I was little.'], [0, 'Так шо ж вы молчите! Кило сверху, за бабушку.', 'So why are you silent! A kilo on top, for the grandmother.']],
  ],
  fish_row: [
    [[1, 'Рыба свежая?', 'Is the fish fresh?'], [0, 'Мужчина, она вас старше только на одно утро.', "Sir, she's older than you by a single morning only."], [0, 'Бычок! С икрой! Сам в сумку просится!', 'Goby! With roe! It is asking to get in your bag!']],
    [[1, 'А камбала?', 'And the turbot?'], [0, 'Камбала смотрит на вас с интересом. Я бы не отказала.', "The turbot is looking at you with interest. I wouldn't refuse her."]],
  ],
  fisherman: [
    [[1, 'Клюёт?', 'Biting?'], [0, 'Клевало. Пока вы не спросили.', 'It was. Until you asked.'], [1, 'Извините.', 'Sorry.'], [0, 'Та стойте уже. С вами хоть море не такое большое.', 'Oh, stay. With you here at least the sea is not so big.']],
    [[1, 'На что ловите?', 'What are you using for bait?'], [0, 'На терпение.', 'Patience.'], [0, 'И на рачка. Но больше на терпение.', 'And shrimp. But mostly patience.']],
  ],
  chess: [
    [[1, 'Кто выигрывает?', "Who's winning?"], [0, 'Здоровье проигрывает. А партия — посмотрим.', "Health is losing. As for the game, we'll see."], [0, 'Не дышите на ферзя, он нервный.', "Don't breathe on the queen, she's nervous."]],
    [[1, 'Можно с вами сыграть?', 'May I play you?'], [0, 'Можно. Очередь с восемьдесят шестого года.', 'You may. The queue goes back to eighty-six.']],
  ],
  football: [
    [[0, 'Вот вы скажите, вы человек свежий: это был пенальти?', 'You tell us, you are a fresh person: was that a penalty?'], [1, 'Был.', 'It was.'], [0, 'Вот! Слышали? Человек понимает!', 'There! You hear? The man understands!'], [0, 'А другой человек скажет — не был. И тоже будет прав.', "And another man will say it wasn't. And he'll be right too."]],
  ],
  taxi: [
    [[0, 'Такси, такси недорого! Куда едем?', 'Taxi, taxi, not expensive! Where to?'], [1, 'Домой.', 'Home.'], [0, 'О, это самый длинный маршрут. Но я знаю короткую дорогу.', "Oh, that's the longest route. But I know a shortcut."]],
    [[1, 'Сколько до Ланжерона?', 'How much to Lanzheron?'], [0, 'Как родному — двести. Как брату — двести пятьдесят, с разговором.', 'For family, two hundred. For a brother, two fifty, conversation included.']],
  ],
  station: [
    [[0, 'Комната у моря! Недорого, чисто, хозяйка — я.', 'A room by the sea! Cheap, clean, and the landlady is me.'], [1, 'А до моря далеко?', 'Is it far to the sea?'], [0, 'Пять минут. Если трамвай сразу.', 'Five minutes. If the tram comes at once.'], [0, 'А если не сразу — так вы уже на юге, куда спешить.', "And if not at once, well, you're already in the south, where's the hurry."]],
  ],
  beach_vendor: [
    [[0, 'Рачки, кукуруза, пахлава медовая!', 'Shrimps, corn, honey baklava!'], [1, 'Одну пахлаву.', 'One baklava.'], [0, 'Одну? Посмотрите на себя и на море. Берите две.', 'One? Look at yourself, then at the sea. Take two.']],
  ],
  musician: [[[1, 'Как хорошо вы играете.', 'You play so well.'], [0, 'Это не я. Это двор так звучит.', "It isn't me. It's how the courtyard sounds."], [0, 'Заказывайте. Только не «Мурку», её уже нет сил.', 'Ask for a tune. Just not "Murka", she has no strength left.']]],
  mothers: [[[0, 'Миша! Не беги! Беги, но осторожно!', "Misha! Don't run! Run, but carefully!"], [1, 'Сколько ему?', 'How old is he?'], [0, 'Пять. А мне с ним — сто пять.', "Five. And with him, I'm a hundred and five."]]],
  tourist: [[[0, 'Извините, а где тут море?', 'Excuse me, where is the sea here?'], [1, 'Вниз. Здесь всё вниз — море.', 'Down. Here, everything downhill is the sea.'], [0, 'А обратно?', 'And back?'], [1, 'Обратно не хочется.', "You don't want to go back."]], [[0, 'Скажите, а это правда, что тут у всех есть чувство юмора?', 'Tell me, is it true everybody here has a sense of humour?'], [1, 'Нет. У некоторых есть работа.', 'No. Some have a job.']]],
  police: [[[0, 'Доброго дня. Все гаразд?', 'Good day. Everything all right?'], [1, 'Так, гуляю.', 'Yes, just strolling.'], [0, 'Гуляйте. Погода дозволяє.', 'Stroll on. The weather permits it.']]],
  sailor: [[[1, 'В рейс скоро?', 'Sailing soon?'], [0, 'Через неделю. Мама уже плачет, я ещё нет.', "In a week. Mum's crying already, I'm not yet."], [0, 'Дюку помашем — и пошли.', "We'll wave to the Duke, and off."]]],
  cafe: [[[1, 'Что посоветуете?', 'What do you recommend?'], [0, 'Не спешить.', 'Not to hurry.'], [0, 'И форшмак.', 'And the forshmak.']]],
  courtyard: [
    [[0, 'Вы к кому?', 'Who are you here to see?'], [1, 'Ни к кому. Просто двор посмотреть.', 'Nobody. Just to look at the yard.'], [0, 'Смотрите, за это денег не берут. Пока.', "Look, there's no charge for it. Yet."], [0, 'Вон там виноград, вон там кот, а вон там — я.', "There's the vine, there's the cat, and there — am I."]],
  ],
  beach_people: [[[1, 'Как вода?', "How's the water?"], [0, 'Мокрая. Но кто привык — тому хорошо.', "Wet. But if you're used to it, lovely."]], [[0, 'Молодой человек, вы мне солнце загораживаете.', "Young man, you're standing in my sun."], [1, 'Извините.', 'Sorry.'], [0, 'Стойте-стойте. Уже и тень нужна.', "No, stay. I could do with some shade now."]]],
  lovers: [[[0, 'Мы тут замок повесили. Девятый год висит.', 'We hung a lock here. Ninth year it has been hanging.'], [1, 'А мост выдержит?', 'Will the bridge hold?'], [0, 'Мост и не такое выдерживал. Он же Тёщин.', "The bridge has held worse. It's the Mother-in-Law's."]]],
  ukrainian: [[[1, 'Не підкажете, котра година?', "Could you tell me the time?"], [0, 'Та ще рано. В Одесі завжди ще рано.', "Still early. In Odesa it's always still early."]]],
  general: [
    [[1, 'Извините, как пройти на Дерибасовскую?', 'Excuse me, how do I get to Deribasivska?'], [0, 'Вы на ней почти стоите. Идите, где люди медленно ходят.', "You're almost standing on it. Go where people walk slowly."]],
    [[0, 'Давно не были?', 'Been away long?'], [1, 'Давно.', 'Long.'], [0, 'Ничего. Город вас подождал.', 'Never mind. The city waited for you.']],
    [[1, 'Хорошая погода.', 'Nice weather.'], [0, 'Это не погода. Это Одесса.', "That's not weather. That's Odesa."]],
    [[0, 'У вас есть минута?', 'Have you got a minute?'], [1, 'Есть.', 'I have.'], [0, 'Так берегите её.', 'Then take care of it.']],
  ],
};
DIALOGS.pryvoz_haggle = DIALOGS.pryvoz_buyer = DIALOGS.pryvoz_sell;
export const LINES = {
  squat: [['О, наш человек!', "Oh, he's one of us!"], ['Красиво сел. Пятки на земле — уважаю.', 'Nice squat. Heels on the ground, respect.'], ['Вот это посадка. Молдаванка?', "Now that's a squat. Moldavanka?"]],
  sidewalk: [['Мужчина, вы на тротуаре! Тут люди ходят!', "Sir, you're on the pavement! People walk here!"], ['Куда ты прёшь? Тебе дороги мало?', 'Where are you going? Not enough road for you?'], ['Глаза дома забыл?', 'Left your eyes at home?'], ['Понакупают прав!', 'They buy their licences!']],
  dodge: [['Ой, мамочки!', 'Oh, mother!'], ['Шоб ты был здоров, а ездил медленно!', 'May you be healthy, and drive slowly!'], ['Я ещё жить хочу, у меня борщ на плите!', 'I still want to live, I have borscht on the stove!']],
  run: [['Не беги, море не уйдёт!', "Don't run, the sea isn't going anywhere!"], ['На трамвай? Так он только ушёл.', "For the tram? It just left."], ['Молодой, спешит. Пройдёт.', "Young, in a hurry. It'll pass."]],
  porter: [['Ножки! Ножки!', 'Mind your feet! Feet!'], ['Па-а-сторонись!', 'Ma-a-ake way!'], ['Поберегись, помидоры едут!', 'Watch out, tomatoes coming through!']],
  bump: [['Аккуратней! Я вам не турникет!', "Careful! I'm not a turnstile!"], ['Шо вы толкаетесь? Места вам мало? Город большой!', "What's with the pushing? Not enough room? It's a big city!"], ['Ой! Глаза надо носить с собой!', 'Oi! Eyes are meant to be carried with you!'], ['Куда летим? Море на месте, я проверяла!', "Where's the fire? The sea is still there, I checked!"], ['Ничего, ничего. Меня в пятом трамвае и не так обнимали.', "Never mind. I've been hugged harder than that on the number 5 tram."]],
  bumpMarket: [['Не толкайтесь, рыбы на всех хватит!', "Don't push, there's fish enough for everybody!"], ['Вы мне сейчас помидоры в томат переведёте!', "You're about to turn my tomatoes into paste!"], ['Аккуратней! Я вам не турникет!', "Careful! I'm not a turnstile!"]],
  bumpAgain: [['Опять вы? Мы так скоро поженимся!', "You again? At this rate we'll have to get married!"], ['Второй раз! Это уже знакомство!', "Twice! That makes us acquainted!"]],
  beach: [['Рапаны! Свежие рапаны! Кукуруза горячая, только с моря!', 'Rapana! Fresh rapana! Hot corn, straight from the sea!'], ['Рачки, кукуруза, пахлава медовая!', 'Shrimps, corn, honey baklava!'], ['Пахлава медовая! Горячая кукуруза!', 'Honey baklava! Hot corn!'], ['Креветочки, рачки, мидии!', 'Prawns, shrimps, mussels!']],
  yard: [
    ['Роза! У тебя соль есть?', 'Roza! Have you got salt?', 'У меня всё есть! Кроме терпения!', 'I have everything! Except patience!'],
    ['Шо ты варишь? На весь двор пахнет!', 'What are you cooking? The whole yard smells of it!', 'Так ты ж не нюхай, ты приходи!', "Don't sniff then, come over!"],
    ['Твой Жорик опять на крыше!', 'Your Zhorik is on the roof again!', 'Он там с голубями. С ними хоть поговорить можно!', "He's with the pigeons. With them one can at least have a conversation!"],
    ['Люба, снимай бельё, дождь будет!', "Lyuba, take the washing in, it'll rain!", 'Какой дождь? Это Зина цветы поливает!', "What rain? That's Zina watering her flowers!"],
    ['Ты борщ солила?', 'Did you salt the borscht?', 'Два раза! И ты посоли!', 'Twice! You salt it too!'],
  ],
  bride: [['Молодые, на море! А теперь — друг на друга!', 'Newlyweds, look at the sea! And now, at each other!'], ['Горько!', '"Bitter!" (kiss!)']],
} as const;
