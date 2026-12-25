// Is a searched work really about people, money and decisions? A topic's words alone let in
// laser physics ("pump-dump"), power markets ("intraday trading"), medicine and zoology.

/** Fields that only share a word with ours. */
const OTHER_FIELD = new RegExp([
  "laser|photo(active|electron)|spectroscop|molecular|femtosecond|coherent control|quantum|optimal pump|pump.dump control|fusion|ignition|infrared|galax|halo distribution|lagrangian|magnetic|raman|protein|phage",
  "electric|energy|\\bpower (market|system)|\\bwind\\b|\\belbas\\b|vehicle|peer-to-peer|\\bp2p\\b|carbon|emission|climate|fossil|\\bcoal\\b|\\boil\\b|\\bgreen\\b|\\besg\\b|environmental|sustainab|bushfire|water footprint|tradable permit|littering|pro-environmental",
  "\\brats?\\b|monkeys?|starlings|lizard|frogs?|gulls|hamsters|crustacean|amphibian|invertebrate|embryonic|melanophore|predator|handling, restraint|flooding|thermal str|heat stress|to heat|: man's",
  "patient|clinical|medical|medicine|hospital|nurs(e|es|ing)|surg(ery|ical)|preoperative|anesthes|radiograph|stroke|cancer|epilep|seizure|dementia|autis|tourette|brain injury|parkinson|suicid|self.?injur|psychopath|borderline|agoraphob|blushing|ptsd|pregnan|postpartum|abortion|vaccin|antiretroviral|dengue|weight control|dietary|\\bfood\\b|snack|obes|restaurant|diagnostic|disease|physician|adherence|physical activity|treatment decisions|health-related|circadian|mortality|weekend versus week",
  "adolescen|child(ren)?\\b|preschool|school|students?\\b|teacher|academic|classroom|education\\b|writing mastery|parent(al|s)?\\b|sibling|youth|peer (talk|assessment|inclusion|group|relationship)|discourse|college",
  "sexual|sexting|mate poaching|rape|violence|terroris|crim(e|inal)|offender|\\bcourts?\\b|judicial|legal decision|divorce|police|swat|racism|religio|paranormal|football fans|immigrant|protest|political|politician|election|voting|cadastral|science news|local news|foreign news|gendered news|distant suffering|global south|chinese media",
  "smartphone|phubbing|facebook|internet addiction|social anxiety|test anxiety|driving|ski(er|ing)|downhill|basketball|sports? (decision|st)|pilots?'? |weather-related|human.robot|augmented reality|cloud system|knowledge management|information system adoption|supply (chain|management)|inventory|fast fashion|\\biot\\b|language model|conversational ai|replay with virtual|reinforcement learning|neural networks|genetic algorithm|dispute resolution|construction sector|wages|brand name|travel cancellation|dates arranged|paradox of the crowd|grammar|speculative empiricism|speculative harvests|investor-state|misbehaving proteins|stochastic orders|cyber|airli|job (satisfaction|strain)|wine investors|hypnotic|social status of",
  "markets for power|power (producer|trading)|farmers|park visitor|surfing|athletes|sports\\b|new relationships|organizational commitment|employee|bullet|touris|psychiatric|drug-related|second-hand|car traders|humidity|coach|video games?|serious games?|reading progress|curriculum|body weight|gym equipment|electrification|tuition|well-being\\?|career|pandemic polar|farm",
  "\\b(factores|pengaruh|einsatz|methodik)\\b",
].join("|"), "i");

const MONEY = /\binvest(or|ing|ment)|\btrad(er|ing\b)|stock|equit(y|ies)|market|financ|asset|portfolio|\breturns?\b|\bfunds?\b|bitcoin|crypto|futures|\bprices?\b|pricing|gambl|\bbet(s|ting|tor)?\b|kelly|broker|speculat|wealth|econom|money|saving|\boptions\b/i;
const CHOICE = /decision|judg(e)?ment|risk|choice|choos|self.?control|self.?regulat|impuls|deplet/i;

/** Topics about what markets and investors do: the title has to say so. */
const MONEY_TOPICS = new Set(["overtrading", "attention", "familiarity", "extrapolation", "round_numbers",
  "illusion_control", "ambiguity", "lottery", "mood", "gender", "fomo", "stress", "trading_addiction", "disclosure", "financial_literacy", "overview", "physiology", "fear", "personality"]);
/** Topics about how people decide: money, or a decision. */
const CHOICE_TOPICS = new Set(["framing", "anchoring", "sleep", "fatigue", "impulsivity", "sensation_seeking",
  "emotion_decisions", "emotion_regulation", "time_pressure", "expertise", "debiasing", "mindfulness", "cooling_off", "checklists", "nudges"]);

export function relevant(title, stream, topic) {
  if (OTHER_FIELD.test(title)) return false;
  if (["social", "markets", "risk"].includes(stream) || MONEY_TOPICS.has(topic)) return MONEY.test(title);
  if (CHOICE_TOPICS.has(topic)) return MONEY.test(title) || CHOICE.test(title);
  return true;
}

/** "R&amp;D" → "R&D"; markup that Crossref keeps inside titles is dropped. */
export const plainText = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
