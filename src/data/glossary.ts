/**
 * Plain word lists. Health staff can add words here without touching code.
 * Phrases are matched on word boundaries; a trailing `*` matches any word starting with it.
 * Hindi (Devanagari), romanized Hindi, Bhojpuri/Magahi variants and English all live together.
 */
import type { IfaStatus, Symptom, TTDoses } from '../domain/types'
import { N } from '../engine/text'

export const YES_WORDS = N([
  'haan', 'han', 'ha', 'haa', 'ji', 'jee', 'sahi', 'theek', 'thik', 'yes', 'yeah', 'yep', 'correct', 'ok', 'okay',
  'हाँ', 'हां', 'हा', 'जी', 'सही', 'ठीक', 'ठीक है',
  // other languages
  'होय', 'हो', 'হ্যাঁ', 'হয়', 'ஆமாம்', 'ஆம்', 'అవును', 'ಹೌದು', 'അതെ', 'હા', 'ਹਾਂ', 'ਜੀ', 'ହଁ', 'ହୁଁ',
])

export const NO_WORDS = N([
  'nahi', 'nahin', 'nhi', 'nai', 'na', 'no', 'galat', 'wrong', 'not',
  'नहीं', 'नही', 'ना', 'गलत',
  // other languages
  'नाही', 'না', 'নাহ', 'নহয়', 'இல்லை', 'இல்ல', 'లేదు', 'కాదు', 'ಇಲ್ಲ', 'ಅಲ್ಲ', 'ഇല്ല', 'ના', 'ਨਹੀਂ', 'ନା', 'ନାହିଁ',
])

export const REPEAT_WORDS = N([
  'repeat', 'again', 'dobara', 'dubara', 'phir se', 'fir se', 'dohrao', 'dohraiye', 'say again',
  'दोबारा', 'दुबारा', 'फिर से', 'दोहराओ', 'दोहराइए',
])

export const CANCEL_WORDS = N([
  'cancel', 'band karo', 'band kardo', 'rehne do', 'raddh', 'radd',
  'बंद करो', 'बंद कर दो', 'रहने दो', 'रद्द',
])

export const SKIP_WORDS = N(['skip', 'chhodo', 'chodo', 'aage badho', 'छोड़ो', 'छोड दो', 'आगे बढ़ो'])

/** "nothing more to add" at the end of a visit */
export const NOTHING_MORE_WORDS = N([
  'nothing more', 'nothing else', 'no more', 'thats all', 'that is all', 'done', 'finish', 'finished', 'nothing',
  'aur kuch nahi', 'bas', 'kuch nahi', 'koi nahi', 'ho gaya', 'khatam',
  'और कुछ नहीं', 'बस', 'कुछ नहीं', 'कोई नहीं', 'हो गया', 'खत्म',
])

export const NEW_WOMAN_WORDS = N(['new woman', 'nayi mahila', 'nai mahila', 'new', 'नई महिला', 'नयी महिला'])

export const MONTH_WORDS = N(['mahina*', 'mahine*', 'month*', 'maah', 'महीना*', 'महीने*', 'माह', 'मास'])

export const WARD_WORDS = N(['ward', 'vard', 'word', 'वार्ड', 'वार्ड्', 'वॉर्ड'])
export const WARD_FILLER = N(['number', 'no', 'nambar', 'nmbr', 'नंबर', 'नं'])

/** Ordinal stems (prefix match) to month 1..9. English ordinals need an explicit month word. */
export const ORDINAL_STEMS: Array<[string, number]> = (
  [
    ['pehl', 1], ['pahl', 1], ['first', 1], ['1st', 1], ['पहल', 1],
    ['doosr', 2], ['dusr', 2], ['second', 2], ['2nd', 2], ['दूसर', 2], ['दुसर', 2],
    ['teesr', 3], ['tisr', 3], ['third', 3], ['3rd', 3], ['तीसर', 3],
    ['chauth', 4], ['chouth', 4], ['fourth', 4], ['4th', 4], ['चौथ', 4],
    ['paanchw', 5], ['paanchv', 5], ['panchw', 5], ['panchv', 5], ['pachw', 5], ['fifth', 5], ['5th', 5], ['पांचव', 5], ['पाचव', 5],
    ['chhath', 6], ['chhatw', 6], ['chhatv', 6], ['chatw', 6], ['sixth', 6], ['6th', 6], ['छठ', 6],
    ['saatw', 7], ['saatv', 7], ['satw', 7], ['satv', 7], ['seventh', 7], ['7th', 7], ['सातव', 7],
    ['aathw', 8], ['aathv', 8], ['athw', 8], ['athv', 8], ['eighth', 8], ['8th', 8], ['आठव', 8],
    ['nauw', 9], ['nauv', 9], ['nawa', 9], ['navaa', 9], ['ninth', 9], ['9th', 9], ['नौव', 9], ['नवा', 9], ['नवें', 9],
  ] as Array<[string, number]>
).map(([s, v]) => [N([s])[0], v])

export const HB_KEYWORDS = N([
  'hb', 'hemoglobin', 'haemoglobin', 'heemoglobin', 'hb test', 'blood test',
  'khoon ki jaanch', 'khoon jaanch', 'khoon ki janch', 'khoon janch',
  'एचबी', 'एच बी', 'हीमोग्लोबिन', 'हिमोग्लोबिन', 'खून की जांच', 'खून जांच', 'खून की जाँच',
])
export const HB_DONE_WORDS = N(['hui', 'hua', 'hue', 'ho gayi', 'ho gaya', 'ho gai', 'done', 'tested', 'हुई', 'हुआ', 'हो गई', 'हो गयी', 'हो गया'])

export const TT_KEYWORDS = N(['tt', 'td', 'tika', 'teeka', 'tike', 'teeke', 'tetanus', 'injection', 'टीटी', 'टीडी', 'टीका', 'टीके', 'इंजेक्शन'])
export const TT_PHRASES: Array<[TTDoses, string[]]> = [
  ['booster', N(['booster', 'boosters', 'बूस्टर'])],
  ['0', N(['nahi lage', 'nahi laga', 'nahin lage', 'nahi lagi', 'none', 'zero', 'koi nahi', 'not taken', 'not given', 'नहीं लगा', 'नहीं लगे', 'कोई नहीं'])],
  ['2', N(['dono', 'donon', 'both', 'दोनों', 'दोनो', '2', 'two'])],
  ['1', N(['1', 'one', 'pehla', 'pehli', 'first', 'एक', 'पहला', 'पहली'])],
]

export const IFA_KEYWORDS = N([
  'ifa', 'iron', 'aayaran', 'ayran', 'ayron', 'aayron', 'goli', 'goliyan', 'goliya', 'tablet', 'tablets',
  'आयरन', 'आईएफए', 'आई एफ ए', 'गोली', 'गोलियां', 'गोलिया',
])
export const IFA_PHRASES: Array<[IfaStatus, string[]]> = [
  [
    'not_given',
    N([
      'nahi mili', 'nahi mila', 'nahin mili', 'nahi mile', 'nahi di', 'nahi diya', 'nahi di gayi', 'not given', 'never', 'kabhi nahi',
      'नहीं मिली', 'नहीं मिला', 'नहीं मिले', 'नहीं दी', 'नहीं दिया',
    ]),
  ],
  [
    'finished',
    N([
      'khatam', 'khatm', 'khalas', 'finished', 'over', 'khaali', 'khali', 'ended', 'nahi bachi', 'nahi hai', 'nahin hai', 'nahi', 'nahin', 'no',
      'खत्म', 'खतम', 'खलास', 'खाली', 'नहीं बची', 'नहीं है', 'नहीं', 'नही',
    ]),
  ],
  [
    'has_tablets',
    N([
      'hai', 'hain', 'mil gayi', 'mil gaya', 'mil gai', 'de di', 'de diya', 'diya', 'di', 'available', 'have', 'got', 'mili',
      'है', 'हैं', 'मिल गई', 'मिल गयी', 'मिल गया', 'दी', 'दे दी', 'दे दिया', 'मिली', 'haan', 'हां', 'हाँ', 'yes',
    ]),
  ],
]

export const SYMPTOM_PHRASES: Array<[Symptom, string[]]> = [
  [
    'looks_anaemic',
    N([
      'khoon ki kami', 'khoon kam', 'khoon ki kam', 'kamzori', 'kamjori', 'kamzor', 'pale', 'paleness', 'peeli', 'anaemic', 'anemic', 'anaemia', 'anemia',
      'खून की कमी', 'खून कम', 'कमजोरी', 'कमजोर', 'पीली', 'एनीमिया',
    ]),
  ],
  [
    'bleeding',
    N([
      'khoon aa*', 'khoon gir*', 'khoon beh*', 'khoon bah*', 'khoon nikal*', 'bleeding', 'spotting', 'blood loss',
      'खून आ*', 'खून गिर*', 'खून बह*', 'खून निकल*', 'रक्तस्राव',
      'रक्त जात आहे', 'रक्त येत आहे',
    ]),
  ],
  ['swelling', N(['sujan', 'soojan', 'sujn', 'sooj*', 'swelling', 'swollen', 'सूजन', 'सूज*'])],
  [
    'severe_headache',
    N([
      'sir dard tez', 'sar dard tez', 'tez sir dard', 'tez sar dard', 'bahut sir dard', 'bahut sar dard', 'sirdard tez', 'tez sirdard',
      'sir mein tez dard', 'severe headache', 'headache severe', 'bahut tez sir dard',
      'सिर दर्द तेज', 'सिरदर्द तेज', 'तेज सिर दर्द', 'तेज सिरदर्द', 'बहुत सिर दर्द', 'बहुत सिरदर्द',
      'डोके खूप दुखते', 'डोकं खूप दुखतं',
    ]),
  ],
  ['blurred_vision', N(['dhundhla', 'dhundhla*', 'dhundh', 'blurred vision', 'blurry', 'blurred', 'kam dikhai', 'धुंधला*', 'धुंधलापन', 'कम दिखाई',
      'अंधुक दिसते', 'अंधुक दिसतं',
    ])],
  ['convulsions', N(['daura', 'daure', 'jhatke', 'jhatka', 'fits', 'convulsion', 'convulsions', 'seizure', 'दौरा', 'दौरे', 'झटके', 'मिर्गी',
      'फिट', 'फिट येते',
    ])],
  ['fever', N(['bukhar', 'fever', 'बुखार',
      'ताप',
    ])],
  [
    'reduced_fetal_movement',
    N([
      'bachcha kam hil*', 'bachche ki hilne', 'baby not moving', 'kam hil raha', 'hilna kam', 'movement kam', 'reduced movement',
      'reduced fetal movement', 'no movement', 'hilta nahi', 'bachcha nahi hil*', 'bachcha hil nahi', 'halchal kam', 'harkat kam',
      'बच्चा कम हिल*', 'बच्चा नहीं हिल*', 'हलचल कम', 'हरकत कम', 'हिलता नहीं',
      'बाळ हालचाल कमी', 'बाळ हलत नाही', 'बाळाची हालचाल कमी',
    ]),
  ],
  // ---- emergencies the rules hear without the AI helper. Every phrase starts with the symptom word itself (never "she", "has"):
  // the first word of each phrase ends a spoken name (SYMPTOM_FIRST_WORDS).
  [
    'abdominal_pain',
    N([
      'tez pet dard', 'bahut pet dard', 'pet mein tez dard', 'pet me tez dard', 'pet dard ruk nahi*', 'severe stomach pain', 'severe abdominal pain',
      'severe belly pain', 'severe stomach ache', 'continuous stomach pain', 'continuous belly pain',
      'तेज पेट दर्द', 'बहुत पेट दर्द', 'पेट में तेज दर्द', 'पेट दर्द रुक नहीं*',
      'पोटात खूप दुखते', 'पोट खूप दुखते', 'पोटात तीव्र वेदना',
    ]),
  ],
  [
    'abdominal_pain_mild',
    N([
      'pet dard', 'pet mein dard', 'pet me dard', 'stomach ache', 'stomachache', 'stomach pain', 'abdominal pain', 'belly pain',
      'पेट दर्द', 'पेट में दर्द', 'पेट मे दर्द',
      'पोटात दुखते', 'पोट दुखते', 'पोटदुखी',
    ]),
  ],
  [
    'leaking_fluid',
    N([
      'paani aa raha', 'paani aa rahi', 'paani aa gaya', 'paani aa gayi', 'paani gir*', 'paani beh*', 'paani nikal*', 'thaili phat*',
      'water broke', 'water leaking', 'leaking water', 'leaking fluid',
      'पानी आ रहा', 'पानी आ रही', 'पानी आ गया', 'पानी आ गई', 'पानी आ गयी', 'पानी गिर*', 'पानी बह*', 'पानी निकल*', 'थैली फट*',
      'पाणी जात आहे', 'पिशवी फुटली', 'पाणी येत आहे',
    ]),
  ],
  [
    'breathlessness',
    N([
      'saans phool*', 'saans nahi aa*', 'saans lene mein*', 'saans lene me*', 'saans ki takleef', 'breathless*', 'difficulty breathing', 'trouble breathing',
      'cannot breathe', 'can t breathe', 'short of breath',
      'सांस फूल*', 'सांस नहीं', 'सांस लेने में', 'सांस की तकलीफ',
      'धाप लागते', 'श्वास घेता येत नाही', 'श्वास लागतो',
    ]),
  ],
  [
    'fainting',
    N([
      'behosh*', 'chakkar kha ke gir*', 'chakkar khakar gir*', 'chakkar aa ke gir*', 'chakkar aakar gir*', 'faint*', 'unconscious', 'passed out',
      'बेहोश*', 'चक्कर आकर गिर*', 'चक्कर खाकर गिर*', 'चक्कर आ के गिर*',
      'बेशुद्ध*',
    ]),
  ],
  [
    'high_fever',
    N([
      'tez bukhar', 'bahut bukhar', 'bukhar ke saath kapkapi', 'bukhar ke saath kamzori', 'bukhar aur kapkapi', 'high fever', 'very high fever',
      'fever with chills', 'fever with shivering',
      'तेज बुखार', 'बहुत बुखार', 'बुखार के साथ कंपकंपी', 'बुखार के साथ कमजोरी', 'बुखार और कंपकंपी',
      'खूप ताप', 'ताप खूप',
    ]),
  ],
  [
    'severe_vomiting',
    N([
      'ulti ruk nahi*', 'bahut ulti*', 'kuch nahi pach*', 'kuch bhi ulti', 'vomiting everything', 'can t keep food', 'can t keep water', 'can t keep anything',
      'उल्टी रुक नहीं*', 'बहुत उल्टी*', 'कुछ नहीं पच*',
      'सतत उलट्या', 'खूप उलट्या',
    ]),
  ],
  ['vomiting', N(['ulti*', 'vomit*', 'उल्टी*',
      'उलटी*', 'उलट्या*',
    ])],
  [
    'fall_injury',
    N([
      'gir gayi', 'gir gai', 'gir gayee', 'gir pad*', 'fall', 'fell', 'fallen', 'pet par chot', 'pet pe chot', 'chot lagi', 'injury',
      'गिर गई', 'गिर गयी', 'चोट लगी', 'पेट पर चोट',
      'पडली', 'पोटाला मार',
    ]),
  ],
  [
    'preterm_labour',
    N([
      'dard shuru', 'labour pain*', 'labor pain*', 'contraction*', 'prasav pida', 'prasav ka dard', 'jachgi',
      'प्रसव पीड़ा', 'प्रसव का दर्द', 'दर्द शुरू',
      'प्रसूतीच्या कळा', 'कळा सुरू',
    ]),
  ],
  [
    'chest_pain',
    N(['seene mein dard', 'seene me dard', 'seene ka dard', 'chhati mein dard', 'chhati me dard', 'chest pain', 'सीने में दर्द', 'छाती में दर्द',
      'छातीत दुखते',
    ]),
  ],
  ['dizziness', N(['chakkar', 'dizzy', 'dizziness', 'चक्कर',
      'चक्कर येते',
    ])],
  [
    'jaundice',
    N(['peeliya', 'jaundice', 'aankhen peeli', 'ankhen peeli', 'aankhein peeli', 'पीलिया', 'आंखें पीली', 'आँखें पीली',
      'कावीळ',
    ]),
  ],
  [
    'none',
    N([
      'koi dikkat nahi', 'koi taklif nahi', 'koi problem nahi', 'koi pareshani nahi', 'no complaints', 'no symptoms', 'sab theek', 'none',
      'कोई दिक्कत नहीं', 'कोई तकलीफ नहीं', 'कोई परेशानी नहीं', 'सब ठीक',
      'काही त्रास नाही', 'सर्व ठीक',
    ]),
  ],
]

/**
 * A vague worry, not yet a symptom: the app asks one question ("What is happening to her?") and shows the danger-sign chips.
 * Matched as whole phrases, so "tabiyat theek nahi" is a concern, not a negated "theek".
 */
export const CONCERN_PHRASES = N([
  'bimar', 'beemar', 'tabiyat kharab', 'tabiyat theek nahi', 'theek nahi lag raha', 'achha nahi lag raha', 'sab theek nahi', 'unwell', 'not feeling well', 'feeling sick',
  'बीमार', 'तबीयत खराब', 'तबीयत ठीक नहीं', 'ठीक नहीं लग रहा', 'सब ठीक नहीं', 'बरं नाही', 'आजारी', 'बरे वाटत नाही', 'तब्येत बरी नाही', 'सर्व ठीक नाही',
])

/** Words that end a spoken name. */
export const NAME_STOP_WORDS = new Set(
  N([
    'ki', 'ka', 'ke', 'ko', 'ne', 'se', 'mein', 'me', 'hai', 'hain', 'hui', 'hua', 'bp', 'tt', 'ifa', 'iron', 'hb', 'ward', 'vard', 'month', 'mahina', 'mahine',
    'weight', 'wajan', 'vajan', 'note', 'notes', 'patient', 'patients',
    // the next thing she says after the name: a field of the record, or a joining word
    'mobile', 'mobail', 'phone', 'contact', 'number', 'nambar', 'age', 'aged', 'umra', 'umar', 'years', 'year', 'saal', 'old',
    'husband', 'pati', 'lmp', 'last', 'period', 'pregnant', 'pregnancy', 'pulse', 'urine', 'baby', 'haemoglobin', 'hemoglobin', 'blood',
    'pressure', 'symptoms', 'headache', 'swelling', 'delivery', 'referred', 'next', 'and', 'with', 'her', 'his', 'she', 'was', 'has', 'have',
    'aur', 'woh', 'uska', 'uski', 'unka', 'unki',
    'की', 'का', 'के', 'को', 'ने', 'से', 'में', 'है', 'हैं', 'बीपी', 'टीटी', 'आयरन', 'वार्ड', 'महीना', 'महीने', 'वजन', 'नोट', 'मरीज', 'पेशेंट',
    'मोबाइल', 'मोबाईल', 'फोन', 'नंबर', 'उम्र', 'आयु', 'साल', 'पति', 'और', 'वह', 'उसका', 'उसकी', 'उनका', 'उनकी', 'गर्भवती', 'नब्ज़', 'नब्ज', 'हीमोग्लोबिन',
  ]),
)

/** Leading words that are not part of a name. */
export const NAME_FILLERS = new Set(
  N([
    'namaste', 'namaskar', 'hello', 'hi', 'aaj', 'maine', 'main', 'mai', 'visit', 'jaanch', 'naam', 'mera', 'name', 'woman', 'mahila', 'the', 'is',
    'patient', 'patients', 'mareez', 'mariz', 'mareeza', 'lady', 'yeh', 'ye', 'toh', 'this', 'my',
    'नमस्ते', 'नमस्कार', 'आज', 'मैंने', 'मैं', 'नाम', 'मेरा', 'महिला', 'जाँच', 'जांच', 'मरीज', 'पेशेंट', 'यह', 'ये', 'तो',
  ]),
)

/** Words that introduce a name ("naam", "name is", "called"): the name is what follows them. */
export const NAME_INTRODUCERS = new Set(N(['naam', 'name', 'named', 'called', 'नाम']))

/** Skipped between the introducer and the name: "patient ka naam hai Sita", "the name is Sita". */
export const NAME_LINK_WORDS = new Set(N(['hai', 'hain', 'is', 'ka', 'ki', 'ke', 'toh', 'to', 'h', 'है', 'हैं', 'का', 'की', 'के', 'तो', ':']))

/** Words that say "a woman" but are not a name: a name made only of these is no name. */
export const GENERIC_NAME_WORDS = new Set(
  N(['patient', 'patients', 'name', 'naam', 'woman', 'women', 'lady', 'mahila', 'mareez', 'mariz', 'mareeza', 'person', 'someone', 'yeh', 'ye', 'toh', 'this', 'hai', 'is', 'the', 'a', 'मरीज', 'पेशेंट', 'महिला', 'नाम', 'यह', 'ये', 'तो', 'है']),
)

/** Trailing words dropped from a name. */
export const NAME_SUFFIX_FILLERS = new Set(N(['ji', 'jee', 'जी']))
