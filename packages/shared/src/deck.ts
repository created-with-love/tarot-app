import type { Lang } from './lang';

export type Suit = 'wands' | 'cups' | 'swords' | 'pentacles';
export type Arcana = 'major' | 'minor';

export interface TarotCard {
  /** e.g. "major-00", "cups-07" — also the image file name: /cards/<id>.webp */
  id: string;
  arcana: Arcana;
  suit?: Suit;
  number: number;
  name: string;
  nameEn: string;
  upright: string;
  reversed: string;
  uprightEn: string;
  reversedEn: string;
}

type Row = [nameUa: string, nameEn: string, upright: string, reversed: string];

const MAJOR: Row[] = [
  ['Блазень', 'The Fool', 'новий початок, спонтанність, віра в шлях, свобода', 'необачність, страх стрибка, хаос, наївність'],
  ['Маг', 'The Magician', 'воля, майстерність, ресурси під рукою, дія', 'маніпуляція, розпорошення сил, нереалізований потенціал'],
  ['Верховна Жриця', 'The High Priestess', 'інтуїція, таємниця, внутрішнє знання, тиша', 'ігнорування інтуїції, приховані мотиви, закритість'],
  ['Імператриця', 'The Empress', 'достаток, турбота, творчість, родючість', 'залежність, задушлива опіка, творчий застій'],
  ['Імператор', 'The Emperor', 'структура, влада, стабільність, відповідальність', 'контроль, жорсткість, тиранія, безвладдя'],
  ['Ієрофант', 'The Hierophant', 'традиція, наставник, віра, інститути', 'бунт проти правил, догматизм, власний шлях'],
  ['Закохані', 'The Lovers', 'любов, вибір серцем, гармонія, цінності', 'розлад, неправильний вибір, внутрішній конфлікт'],
  ['Колісниця', 'The Chariot', 'рішучість, перемога, рух уперед, самоконтроль', 'втрата напрямку, агресія, перешкоди'],
  ['Сила', 'Strength', 'внутрішня сила, м’якість, сміливість, терпіння', 'сумнів у собі, слабкість, придушені емоції'],
  ['Відлюдник', 'The Hermit', 'самоаналіз, пошук істини, усамітнення, мудрість', 'ізоляція, самотність, уникнення'],
  ['Колесо Фортуни', 'Wheel of Fortune', 'доля, цикли, поворот, удача', 'невдача, опір змінам, повторення циклу'],
  ['Справедливість', 'Justice', 'чесність, причина й наслідок, рівновага, правда', 'несправедливість, ухиляння від відповідальності, упередженість'],
  ['Повішений', 'The Hanged Man', 'пауза, новий погляд, жертва, відпускання', 'зволікання, марна жертва, опір'],
  ['Смерть', 'Death', 'завершення, трансформація, перехід, оновлення', 'страх змін, застій, чіпляння за минуле'],
  ['Помірність', 'Temperance', 'баланс, терпіння, поміркованість, зцілення', 'крайнощі, дисбаланс, поспіх'],
  ['Диявол', 'The Devil', 'спокуса, прив’язаність, тінь, матеріальне', 'звільнення, розрив пут, усвідомлення залежності'],
  ['Вежа', 'The Tower', 'раптовий злам, прозріння, руйнування ілюзій', 'уникнення катастрофи, страх змін, відкладене'],
  ['Зірка', 'The Star', 'надія, натхнення, зцілення, віра', 'зневіра, розчарування, втрата сенсу'],
  ['Місяць', 'The Moon', 'ілюзії, підсвідоме, страхи, сни', 'прояснення, вихід із туману, звільнення від страху'],
  ['Сонце', 'The Sun', 'радість, успіх, ясність, життєва сила', 'тимчасовий смуток, перебільшений оптимізм, затримка'],
  ['Суд', 'Judgement', 'пробудження, поклик, підсумок, прощення', 'самокритика, сумнів, ігнорування поклику'],
  ['Світ', 'The World', 'завершеність, цілісність, досягнення, подорож', 'незавершеність, затримка, брак замкнутості'],
];

const SUIT_NAMES: Record<Suit, { ua: string; en: string }> = {
  wands: { ua: 'Жезлів', en: 'Wands' },
  cups: { ua: 'Кубків', en: 'Cups' },
  swords: { ua: 'Мечів', en: 'Swords' },
  pentacles: { ua: 'Пентаклів', en: 'Pentacles' },
};

const RANKS: { ua: string; en: string }[] = [
  { ua: 'Туз', en: 'Ace' }, { ua: 'Двійка', en: 'Two' }, { ua: 'Трійка', en: 'Three' },
  { ua: 'Четвірка', en: 'Four' }, { ua: 'П’ятірка', en: 'Five' }, { ua: 'Шістка', en: 'Six' },
  { ua: 'Сімка', en: 'Seven' }, { ua: 'Вісімка', en: 'Eight' }, { ua: 'Дев’ятка', en: 'Nine' },
  { ua: 'Десятка', en: 'Ten' }, { ua: 'Паж', en: 'Page' }, { ua: 'Лицар', en: 'Knight' },
  { ua: 'Королева', en: 'Queen' }, { ua: 'Король', en: 'King' },
];

/** [upright, reversed] for ranks 1..14 */
const MINOR: Record<Suit, [string, string][]> = {
  wands: [
    ['нова пристрасть, натхнення, творчий імпульс', 'затримка, брак мотивації, фальстарт'],
    ['планування, вибір напрямку, амбіції', 'страх невідомого, нерішучість'],
    ['розширення, перспектива, перші плоди', 'перешкоди, затримки, обмежений погляд'],
    ['свято, дім, стабільність, радість', 'нестабільність удома, перехідний період'],
    ['суперництво, конфлікт, змагання', 'уникнення конфлікту, внутрішня боротьба'],
    ['визнання, перемога, публічний успіх', 'гординя, брак визнання, падіння'],
    ['захист позицій, стійкість, виклик', 'виснаження, капітуляція, перевантаження'],
    ['швидкість, новини, стрімкий рух', 'затримки, поспіх, розчарування'],
    ['витривалість, останній рубіж, пильність', 'втома, параноя, бажання здатися'],
    ['тягар, перевантаження, відповідальність', 'делегування, скидання тягаря, вигорання'],
    ['ентузіазм, допитливість, добрі вісті', 'поверховість, нетерплячість, погані новини'],
    ['пристрасть у дії, пригода, імпульсивність', 'нестриманість, розпорошеність, гнів'],
    ['впевненість, харизма, незалежність', 'ревнощі, вимогливість, невпевненість'],
    ['лідерство, бачення, підприємливість', 'деспотизм, імпульсивність, завищені очікування'],
  ],
  cups: [
    ['нове почуття, відкрите серце, любов', 'закритість, емоційна порожнеча'],
    ['союз, взаємність, партнерство', 'розрив, дисбаланс у стосунках'],
    ['дружба, святкування, спільнота', 'надмірності, плітки, ізоляція'],
    ['апатія, споглядання, переоцінка', 'нові можливості, вихід з апатії'],
    ['втрата, жаль, смуток', 'прийняття, зцілення, рух далі'],
    ['ностальгія, дитинство, щирість', 'життя минулим, нездатність відпустити'],
    ['мрії, ілюзії, багато варіантів', 'ясність, вибір, тверезий погляд'],
    ['відхід, пошук глибшого, розчарування', 'страх піти, блукання, повернення'],
    ['задоволення, бажання здійснюється', 'самовдоволення, жадібність'],
    ['родинне щастя, гармонія, повнота', 'розлад у родині, ідеалізація'],
    ['ніжність, творча ідея, емоційна звістка', 'емоційна незрілість, блокування творчості'],
    ['романтика, чарівність, пропозиція', 'перепади настрою, нереальні очікування'],
    ['співчуття, інтуїція, емоційна глибина', 'залежність від чужих емоцій, жертовність'],
    ['емоційна рівновага, мудрість, дипломатія', 'маніпуляція почуттями, холодність'],
  ],
  swords: [
    ['ясність, прорив, істина', 'плутанина, хибні думки, жорстокість'],
    ['нерішучість, глухий кут, вибір', 'інформаційне перевантаження, вихід із пату'],
    ['біль, розбите серце, правда, що ранить', 'одужання, прощення, відпускання болю'],
    ['відпочинок, відновлення, пауза', 'неспокій, вигорання, повернення до дії'],
    ['конфлікт, поразка, перемога будь-якою ціною', 'примирення, бажання змін'],
    ['перехід, рух до спокійніших вод', 'незавершені справи, опір переходу'],
    ['хитрість, стратегія, обхідний шлях', 'викриття, совість, повернення до чесності'],
    ['обмеження, пастка думок, безпорадність', 'звільнення, нова перспектива'],
    ['тривога, безсоння, страхи', 'надія, вихід із темряви'],
    ['болісний кінець, дно, завершення', 'відновлення, найгірше позаду'],
    ['допитливість, спостережливість, нові ідеї', 'плітки, різкість, поспішні висновки'],
    ['стрімкість думки, амбіція, напір', 'нетерплячість, необдуманість'],
    ['незалежність, ясність, чесність', 'холодність, жорсткість, гіркота'],
    ['інтелект, авторитет, правда', 'зловживання владою, маніпуляція'],
  ],
  pentacles: [
    ['нова можливість, достаток, зерно успіху', 'втрачений шанс, погане планування'],
    ['баланс, гнучкість, жонглювання справами', 'перевантаження, безлад у фінансах'],
    ['співпраця, майстерність, командна робота', 'брак узгодженості, посередність'],
    ['ощадливість, безпека, контроль', 'жадібність, страх втрати, марнотратство'],
    ['скрута, нестача, відчуження', 'відновлення, допомога, вихід зі скрути'],
    ['щедрість, обмін, підтримка', 'борги, нерівність, умовна щедрість'],
    ['терпіння, інвестиція, довгий шлях', 'нетерплячість, марні зусилля'],
    ['праця, вдосконалення, ремесло', 'перфекціонізм, рутина без розвитку'],
    ['самодостатність, комфорт, плоди праці', 'надмірна залежність від матеріального'],
    ['спадок, родинний добробут, стабільність', 'фінансові конфлікти, втрата стабільності'],
    ['навчання, амбіції, практичні плани', 'брак прогресу, лінь'],
    ['надійність, методичність, наполегливість', 'застій, нудьга, впертість'],
    ['турбота, практичність, затишок', 'самозанедбання, робота понад усе'],
    ['багатство, успіх, надійність', 'жадібність, матеріалізм, впертість'],
  ],
};

/** English key meanings, same order as MAJOR: [upright, reversed]. */
const MAJOR_EN: [string, string][] = [
  ['new beginnings, spontaneity, faith in the path, freedom', 'recklessness, fear of the leap, chaos, naivety'],
  ['willpower, skill, resources at hand, action', 'manipulation, scattered energy, untapped potential'],
  ['intuition, mystery, inner knowing, silence', 'ignored intuition, hidden motives, withdrawal'],
  ['abundance, nurturing, creativity, fertility', 'dependence, smothering care, creative block'],
  ['structure, authority, stability, responsibility', 'control, rigidity, tyranny, lack of order'],
  ['tradition, mentor, belief, institutions', 'rebellion against rules, dogma, your own path'],
  ['love, choosing with the heart, harmony, values', 'discord, a wrong choice, inner conflict'],
  ['determination, victory, moving forward, self-control', 'lost direction, aggression, obstacles'],
  ['inner strength, gentleness, courage, patience', 'self-doubt, weakness, suppressed emotions'],
  ['soul-searching, seeking truth, solitude, wisdom', 'isolation, loneliness, avoidance'],
  ['fate, cycles, a turning point, luck', 'bad luck, resisting change, a repeating cycle'],
  ['fairness, cause and effect, balance, truth', 'injustice, dodging responsibility, bias'],
  ['pause, a new perspective, sacrifice, letting go', 'stalling, needless sacrifice, resistance'],
  ['endings, transformation, transition, renewal', 'fear of change, stagnation, clinging to the past'],
  ['balance, patience, moderation, healing', 'extremes, imbalance, haste'],
  ['temptation, attachment, the shadow, materialism', 'release, breaking chains, seeing the addiction'],
  ['sudden upheaval, revelation, shattered illusions', 'disaster averted, fear of change, delay'],
  ['hope, inspiration, healing, faith', 'despair, disappointment, loss of meaning'],
  ['illusion, the subconscious, fears, dreams', 'clarity, leaving the fog, release from fear'],
  ['joy, success, clarity, vitality', 'temporary sadness, overblown optimism, delay'],
  ['awakening, a calling, reckoning, forgiveness', 'self-criticism, doubt, ignoring the call'],
  ['completion, wholeness, achievement, travel', 'unfinished business, delay, lack of closure'],
];

/** English key meanings for ranks 1..14, same order as MINOR. */
const MINOR_EN: Record<Suit, [string, string][]> = {
  wands: [
    ['new passion, inspiration, a creative spark', 'delays, lack of motivation, a false start'],
    ['planning, choosing a direction, ambition', 'fear of the unknown, indecision'],
    ['expansion, foresight, first fruits', 'obstacles, delays, narrow vision'],
    ['celebration, home, stability, joy', 'instability at home, a time of transition'],
    ['rivalry, conflict, competition', 'avoiding conflict, inner struggle'],
    ['recognition, victory, public success', 'pride, lack of recognition, a fall'],
    ['holding your ground, resilience, a challenge', 'exhaustion, giving up, being overwhelmed'],
    ['speed, news, swift movement', 'delays, haste, frustration'],
    ['endurance, the last stand, vigilance', 'fatigue, paranoia, wanting to give up'],
    ['burden, overload, responsibility', 'delegating, dropping the load, burnout'],
    ['enthusiasm, curiosity, good news', 'superficiality, impatience, bad news'],
    ['passion in action, adventure, impulsiveness', 'recklessness, scattered energy, anger'],
    ['confidence, charisma, independence', 'jealousy, demands, insecurity'],
    ['leadership, vision, enterprise', 'tyranny, impulsiveness, unrealistic expectations'],
  ],
  cups: [
    ['a new feeling, an open heart, love', 'emotional closure, emptiness'],
    ['union, mutual feeling, partnership', 'a break-up, imbalance in a relationship'],
    ['friendship, celebration, community', 'overindulgence, gossip, isolation'],
    ['apathy, contemplation, re-evaluation', 'new opportunities, coming out of apathy'],
    ['loss, regret, grief', 'acceptance, healing, moving on'],
    ['nostalgia, childhood, sincerity', 'living in the past, unable to let go'],
    ['dreams, illusions, too many options', 'clarity, a choice, a sober view'],
    ['walking away, seeking deeper meaning, disappointment', 'fear of leaving, drifting, returning'],
    ['contentment, a wish coming true', 'smugness, greed'],
    ['family happiness, harmony, fulfilment', 'family discord, idealization'],
    ['tenderness, a creative idea, emotional news', 'emotional immaturity, creative block'],
    ['romance, charm, an offer', 'moodiness, unrealistic expectations'],
    ['compassion, intuition, emotional depth', 'absorbing others\' emotions, self-sacrifice'],
    ['emotional balance, wisdom, diplomacy', 'emotional manipulation, coldness'],
  ],
  swords: [
    ['clarity, a breakthrough, truth', 'confusion, false beliefs, cruelty'],
    ['indecision, stalemate, a choice', 'information overload, breaking the stalemate'],
    ['pain, heartbreak, a truth that hurts', 'recovery, forgiveness, releasing pain'],
    ['rest, recovery, a pause', 'restlessness, burnout, returning to action'],
    ['conflict, defeat, winning at any cost', 'reconciliation, a wish for change'],
    ['transition, moving toward calmer waters', 'unfinished business, resisting the transition'],
    ['cunning, strategy, a roundabout way', 'exposure, conscience, returning to honesty'],
    ['restriction, a mental trap, helplessness', 'release, a new perspective'],
    ['anxiety, sleeplessness, fears', 'hope, coming out of the dark'],
    ['a painful ending, rock bottom, closure', 'recovery, the worst is over'],
    ['curiosity, watchfulness, new ideas', 'gossip, sharpness, hasty conclusions'],
    ['quick thinking, ambition, drive', 'impatience, rashness'],
    ['independence, clarity, honesty', 'coldness, harshness, bitterness'],
    ['intellect, authority, truth', 'abuse of power, manipulation'],
  ],
  pentacles: [
    ['a new opportunity, prosperity, the seed of success', 'a missed chance, poor planning'],
    ['balance, flexibility, juggling tasks', 'overload, financial disarray'],
    ['collaboration, craftsmanship, teamwork', 'poor coordination, mediocrity'],
    ['thrift, security, control', 'greed, fear of loss, overspending'],
    ['hardship, scarcity, feeling left out', 'recovery, help arrives, getting through'],
    ['generosity, exchange, support', 'debt, inequality, strings attached'],
    ['patience, investment, the long road', 'impatience, wasted effort'],
    ['diligence, improvement, craft', 'perfectionism, routine without growth'],
    ['self-sufficiency, comfort, the fruits of labour', 'over-reliance on material things'],
    ['legacy, family wealth, stability', 'money disputes, loss of stability'],
    ['study, ambition, practical plans', 'lack of progress, laziness'],
    ['reliability, method, persistence', 'stagnation, boredom, stubbornness'],
    ['care, practicality, a cosy home', 'self-neglect, work above all'],
    ['wealth, success, dependability', 'greed, materialism, stubbornness'],
  ],
};

const pad = (n: number) => String(n).padStart(2, '0');

export const DECK: TarotCard[] = [
  ...MAJOR.map(([name, nameEn, upright, reversed], i): TarotCard => ({
    id: `major-${pad(i)}`, arcana: 'major', number: i, name, nameEn, upright, reversed,
    uprightEn: MAJOR_EN[i][0], reversedEn: MAJOR_EN[i][1],
  })),
  ...(Object.keys(MINOR) as Suit[]).flatMap((suit) =>
    MINOR[suit].map(([upright, reversed], i): TarotCard => ({
      id: `${suit}-${pad(i + 1)}`,
      arcana: 'minor',
      suit,
      number: i + 1,
      name: `${RANKS[i].ua} ${SUIT_NAMES[suit].ua}`,
      nameEn: `${RANKS[i].en} of ${SUIT_NAMES[suit].en}`,
      upright,
      reversed,
      uprightEn: MINOR_EN[suit][i][0],
      reversedEn: MINOR_EN[suit][i][1],
    })),
  ),
];

const BY_ID = new Map(DECK.map((c) => [c.id, c]));
export const getCard = (id: string): TarotCard | undefined => BY_ID.get(id);

/** The card's name in the given language. */
export const cardName = (c: TarotCard, lang: Lang) => (lang === 'en' ? c.nameEn : c.name);

/** Key meanings of the card in its orientation, in the given language. */
export const cardMeaning = (c: TarotCard, reversed: boolean, lang: Lang) =>
  lang === 'en' ? (reversed ? c.reversedEn : c.uprightEn) : reversed ? c.reversed : c.upright;
