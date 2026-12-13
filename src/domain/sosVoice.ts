/**
 * Status updates for an open emergency, said aloud or typed: "ambulance aa gayi", "PHC pahunch gaye",
 * "bharti ho gayi". Pure and rule-based (no AI), in English, Hindi (Devanagari and Latin letters) and Marathi.
 * Anything that is not clearly a status line gives null, so it goes on to the visit as usual.
 */
import type { Facility, Outcome, SosStep } from './emergency'

export interface SosSpeech {
  step?: SosStep
  /** only with step 'reached', when a facility was named */
  facility?: Facility
  outcome?: Outcome
  /** said the emergency is over, without saying how it ended */
  over?: true
}

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFC')
    .replace(/[.,!?;:"'’()\-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Latin words are matched between spaces, so "ali" is not found inside "normal". */
const w = (alternatives: string) => new RegExp(`(?:^| )(?:${alternatives})(?: |$)`)

const OUTCOMES: Array<[Outcome, RegExp]> = [
  ['admitted', /(?:^| )(?:bharti|bharati|admit|admitted)(?: |$)|भर्ती|दाखल/],
  [
    'delivered',
    /(?:^| )(?:delivered|(?:prasav|pasav|prasavam|baby|bachcha|bacha|delivery) (?:ho ?gay[aeiu]|ho ?gai|hua|hui))(?: |$)|प्रसव ?(?:हो ?गया|हो ?गई|झाले|झाली)|बच्चा हो गया|बाळ झाले|डिलिव्हरी झाली/,
  ],
  ['referred_higher', /(?:^| )(?:bade hospital|badi hospital|refer(?:red)? (?:to )?(?:higher|bigger|district)|bigger hospital)(?: |$)|बड़े अस्पताल|मोठ्या रुग्णालय/],
  ['false_alarm', /(?:^| )(?:false alarm|by mistake|galti se|galat alarm|not an emergency|emergency nahi thi)(?: |$)|गलती से|गलत अलार्म|चुकून|चुकीचा अलार्म/],
  ['sent_home', /(?:^| )(?:ghar bhej|sent home|treated and sent home|discharged|discharge|released|release|chhutti|chutti|chhod diya)(?: |$)|घर भेज|घरी पाठ|डिस्चार्ज|छुट्टी|छोड़ दिया|घरी सोडले/],
]

const SEEN = new RegExp(
  [
    w('(?:doctor|dr|daktar|dactar|doctar) (?:ne )?(?:dekha|dekh liya|dekhi|seen)'),
    w('seen by (?:the )?(?:doctor|dr)'),
    w('doctor (?:saw|has seen|has checked|checked|examined|has examined|attended)(?: her)?'),
    w('(?:doctor|dr) ne (?:check|jaanch|jach)(?: kiya| ki)?'),
    /डॉक्टर ने (?:देखा|देख लिया|जाँच की|जांच की|चेक किया)|डाक्टर ने देखा|डॉक्टरांनी (?:पाहिले|पाहिलं|तपासले|तपासलं)|डॉक्टरने (?:पाहिले|तपासले)/,
  ]
    .map((r) => r.source)
    .join('|'),
)

const LEFT = new RegExp(
  [
    w('(?:ghar se )?nikal ?(?:gay[ie]|gai|pade|chuke)'),
    w('nikle|nighalo|nighale|nighalo'),
    w('left for (?:the )?(?:hospital|phc|chc|home)|leaving for (?:the )?(?:hospital|phc|chc)|started for (?:the )?(?:hospital|phc|chc)'),
    /निकल ?(?:गए|गये|गई|पड़े|चुके)|निकले|निघालो|निघाले|निघालो/,
  ]
    .map((r) => r.source)
    .join('|'),
)

const REACH = new RegExp(
  [w('pahunch|pahuch|pahunche|pohoch|pohochlo|pochlo|reached|reach'), /पहुँच|पहुंच|पोहोचलो|पोहोचले|पोहचलो|पोचलो|पोचले/]
    .map((r) => r.source)
    .join('|'),
)

/** the thing that arrived is the ambulance or the help, not us */
const VEHICLE = new RegExp(
  [w('ambulance|ambulence|ambulans|gaadi|gadi|gaari|vehicle|help|108|102'), /एम्बुलेंस|एंबुलेंस|एम्बुलेन्स|गाड़ी|गाडी|रुग्णवाहिका|अ[ॅॉ]म्ब्युलन्स|मदद/]
    .map((r) => r.source)
    .join('|'),
)
const ARRIVE = new RegExp(
  [
    w('aa ?gay[ie]|aa ?gai|aagay[ie]|aagai|aayi|aai|aali|ali|arrived|came|here|pahunch ?gay[ie]|pahuch ?gay[ie]|pohochli|pahunchi'),
    /आ ?गई|आ ?गयी|आ ?गया|आई|आली|आले|पहुँच ?गई|पहुंच ?गई|पहुँच ?गयी|पहुंच ?गयी|पोहोचली|पोहचली|पोचली/,
  ]
    .map((r) => r.source)
    .join('|'),
)

const FACILITIES: Array<[Facility, RegExp]> = [
  ['phc', /(?:^| )phc(?: |$)|पीएचसी|पी एच सी|प्राथमिक आरोग्य/],
  ['chc', /(?:^| )chc(?: |$)|सीएचसी|सी एच सी/],
  ['fru', /(?:^| )fru(?: |$)|एफआरयू/],
  ['district', /district|(?:^| )zil+a(?: |$)|(?:^| )jila(?: |$)|जिला|जिल्हा/],
  ['private', /private|(?:^| )nij+i+(?: |$)|निजी|खाजगी|खासगी/],
]
/** "out of danger": says the danger is past, in words that carry a negation of their own ("no danger"), so the negation guard does not apply to them */
const OVER_DANGER = new RegExp(
  [
    w('out of danger|no danger|not in danger|danger over|danger (?:is )?gone|danger se bahar|khatre se bahar|khatra tal gaya|khatra nahi|danger nahi|khatra khatam'),
    /खतरे से बाहर|खतरा टल गया|खतरा नहीं|खतरा ख़त्म|धोक्याबाहेर|धोका टळला|धोका नाही|धोका संपला/,
  ]
    .map((r) => r.source)
    .join('|'),
)

/** "not out of danger", "khatre se bahar nahi": the opposite of the above */
const NOT_OUT = /(?:^| )(?:not|nahi|nahin|never) (?:yet )?out of danger|(?:khatre se bahar|danger se bahar|खतरे से बाहर|धोक्याबाहेर) (?:abhi )?(?:nahi|nahin|नहीं|नाही)/

/** "it is over", with no outcome: contained, stable, bleeding stopped, emergency finished */
const OVER = new RegExp(
  [
    w('contained|under control|stable|settled|stabilised|stabilized|all (?:fine|ok|okay)|sab theek|theek ho gayi|bleeding (?:has )?stopped|bleeding ruk gaya|khoon ruk gaya|emergency (?:is )?(?:over|handled|done|finished|khatam|ho gaya)'),
    /आपातकाल (?:ख़त्म|खत्म|हो गया)|सब ठीक|ख़ून रुक गया|खून रुक गया|आणीबाणी संपली|सर्व ठीक|रक्तस्राव थांबला|रक्त थांबले/,
  ]
    .map((r) => r.source)
    .join('|'),
)
const HOSPITAL = /hospital|aspatal|aspataal|अस्पताल|रुग्णालय|दवाखाना/

export function sosStepFromSpeech(text: string): SosSpeech | null {
  const t = norm(text)
  if (!t) return null

  for (const [outcome, re] of OUTCOMES) if (re.test(t)) return { outcome }
  if (SEEN.test(t)) return { step: 'seen' }
  if (LEFT.test(t)) return { step: 'left' }

  const facility = FACILITIES.find(([, re]) => re.test(t))?.[0]
  const vehicle = VEHICLE.test(t)
  // "ambulance pahunch gayi" is the ambulance arriving; "PHC pahunch gaye" is us reaching it
  if (vehicle && ARRIVE.test(t) && !facility && !HOSPITAL.test(t)) return { step: 'arrived' }
  if (REACH.test(t) && (facility || HOSPITAL.test(t) || !vehicle)) return facility ? { step: 'reached', facility } : { step: 'reached' }
  if (vehicle && ARRIVE.test(t)) return { step: 'arrived' }
  // last: a step named in the same breath is the more specific news
  // a number means she is answering the visit; a negation ("sab theek nahi hai") means the opposite of over
  if (OVER_DANGER.test(t) && !NOT_OUT.test(t) && !/[0-9०-९]/.test(t)) return { over: true }
  if (OVER.test(t) && !/[0-9०-९]/.test(t) && !/(?:^| )(?:no|not|nahi|nahin|nhi|never|नहीं|नाही)(?: |$)/.test(t)) return { over: true }
  return null
}
