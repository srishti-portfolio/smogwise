import { AQI_BANDS, getBand } from '../lib/aqi.js';

/**
 * Deterministic, evidence-informed guidance. Used when Gemini is not
 * configured, times out, or returns malformed output — the app must stay
 * useful during the very smog episodes when people need it most.
 *
 * Severity levels: 0 good · 1 moderate · 2 sensitive · 3 unhealthy · 4 very unhealthy · 5 hazardous
 */
const UNKNOWN_LEVEL = 2;
const MAX_ITEMS = 5;

export function levelOf(air) {
  if (!air || !Number.isFinite(air.aqi)) return UNKNOWN_LEVEL;
  return AQI_BANDS.indexOf(getBand(air.aqi));
}

const has = (lifestyle, group) => Boolean(lifestyle?.sensitive?.includes(group));

const applies = (rule, level, lifestyle) =>
  level >= (rule.min ?? 0) && level <= (rule.max ?? 5) && (!rule.when || rule.when(lifestyle));

function pick(rules, level, lifestyle, limit = MAX_ITEMS) {
  return rules
    .filter((rule) => applies(rule, level, lifestyle))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
    .slice(0, limit)
    .map(({ title, detail, impact }) => ({ title, detail, impact }));
}

const N95 = {
  title: 'Wear a sealed N95 or FFP2 outside',
  detail:
    'Cloth and surgical masks leave gaps at the edges. Pinch the nose clip, pull both straps and check for leaks by breathing out sharply.',
  impact: 'A well-sealed N95 filters at least 95% of PM2.5, cutting the dose you inhale on every trip.',
};

const GENERAL_RULES = [
  { ...N95, min: 3, priority: 10 },
  {
    min: 4,
    priority: 9,
    title: 'Treat today as a stay-in day',
    detail: 'Postpone non-essential errands and outdoor play. Keep doors and windows closed.',
    impact: 'Time outdoors is the biggest driver of your daily dose; halving it roughly halves exposure.',
  },
  {
    min: 2,
    priority: 6,
    title: 'Keep windows shut at dawn and dusk',
    detail:
      'Winter smog is trapped close to the ground in the still air of early morning and evening. If you need fresh air, ventilate briefly in the early afternoon.',
    impact: 'A reasonably sealed home can keep indoor PM2.5 30–50% below the level outside.',
  },
  {
    max: 1,
    priority: 6,
    title: 'Air out your home while the air is clean',
    detail: 'Open windows on opposite sides for 10–15 minutes to flush cooking fumes and stale air.',
    impact: 'Indoor pollutant levels are often several times higher than outdoors on clean days.',
  },
  {
    min: 1,
    priority: 5,
    title: 'Skip one car trip today',
    detail:
      'Combine errands, walk short hops or take the bus or metro. Cold engines on winter mornings pollute the most.',
    impact: 'Each 10 km you do not drive avoids about 2 kg of CO₂ plus the NOₓ and soot that feed smog.',
  },
  {
    priority: 4,
    title: 'Never burn leaves or rubbish',
    detail:
      'Open burning is a major local source of winter smoke. Compost leaves or bag them for collection, and report fires to your municipality.',
    impact: 'Burning just 1 kg of garden waste releases several grams of fine particles at street level.',
  },
  {
    min: 2,
    priority: 3,
    title: 'Wet-mop instead of sweeping',
    detail: 'Dry sweeping kicks settled particles back into the air. Damp-dust surfaces too.',
    impact: 'Removes settled dust instead of re-suspending it, keeping indoor PM lower for hours.',
  },
  {
    min: 3,
    priority: 5,
    title: 'Move exercise indoors',
    detail: 'Swap a run for indoor yoga, stair climbs or bodyweight workouts.',
    impact: 'Hard exercise raises your breathing rate 5–10×, multiplying the pollution you inhale.',
  },
  {
    min: 2,
    priority: 8,
    when: (l) => has(l, 'children'),
    title: 'Protect children on the school run',
    detail:
      'Children breathe faster and are closer to exhaust height. Use quieter streets, avoid waiting beside idling traffic, and ask whether outdoor assembly can move indoors.',
    impact: 'Pollution drops sharply within 50–100 m of a busy road, so route choice alone reduces their dose.',
  },
  {
    min: 1,
    priority: 9,
    when: (l) => has(l, 'respiratory'),
    title: 'Keep your inhaler and action plan close',
    detail:
      'Carry prescribed relievers and follow your asthma or COPD action plan. Seek medical help promptly if breathing worsens.',
    impact: 'Acting early on symptoms helps prevent a flare-up escalating into an emergency visit.',
  },
  {
    min: 2,
    priority: 7,
    when: (l) => has(l, 'elderly') || has(l, 'pregnant'),
    title: 'Check in on vulnerable family members',
    detail:
      'Older adults and pregnant women are more affected by fine particles. Make sure they have a clean room and are not running errands at peak hours.',
    impact: 'Reducing exposure during smog episodes lowers short-term heart and lung strain for higher-risk people.',
  },
  {
    priority: 8,
    when: (l) => l?.cooking === 'biomass',
    title: 'Ventilate hard while cooking on solid fuel',
    detail:
      'Cook with lids on, keep children away from the stove and open the kitchen to the outside. Switching even some meals to LPG or induction helps.',
    impact: 'Wood and dung stoves can push kitchen PM2.5 far above outdoor smog levels; cleaner fuels cut this dramatically.',
  },
];

const INDOOR_RULES = [
  {
    priority: 10,
    min: 2,
    when: (l) => !l?.hasPurifier,
    title: 'Build a DIY box-fan filter',
    detail:
      'Strap a MERV-13 (or better) furnace filter to the back of a box fan and run it in the room you use most, with the door closed.',
    impact: 'Independent tests show this can cut small-room PM2.5 by around half, for a fraction of a purifier’s cost.',
  },
  {
    priority: 10,
    when: (l) => l?.hasPurifier,
    title: 'Run your purifier on high where you sleep',
    detail: 'Close the bedroom door and run the purifier for an hour before bed, then keep it on overnight.',
    impact: 'A correctly sized HEPA purifier can lower bedroom PM2.5 by 50–80% within an hour.',
  },
  {
    priority: 8,
    title: 'Skip incense, candles and mosquito coils',
    detail: 'Use electric mosquito repellents or nets, and save incense for clean-air days.',
    impact: 'Burning one mosquito coil can release as much fine particulate as dozens of cigarettes.',
  },
  {
    priority: 7,
    title: 'Cook with lids and the exhaust fan on',
    detail: 'Use back burners, keep lids on pans and run the chimney or exhaust fan for 10 minutes after cooking.',
    impact: 'Frying and high-heat cooking are among the biggest indoor PM spikes; extraction removes much of it at source.',
  },
  {
    priority: 6,
    min: 2,
    title: 'Seal the gaps around windows and doors',
    detail: 'Use draught-excluder strips or tape on leaky frames and a rolled towel under the door.',
    impact: 'Fewer gaps means less smog seeping in — and less heat leaking out, lowering heating energy.',
  },
  {
    priority: 5,
    title: 'Heat with electricity, not wood or coal',
    detail: 'Avoid indoor braziers and angithis. An electric or oil-filled heater in one room is cleaner and safer.',
    impact: 'Removes an indoor combustion source and the risk of carbon monoxide build-up.',
  },
  {
    priority: 3,
    title: 'Do not rely on houseplants to clean the air',
    detail: 'Plants are lovely, but you would need hundreds per room to match a single small filter.',
    impact: 'Saves you money and false reassurance — put the budget toward filtration instead.',
  },
];

const OUTDOOR_RULES = [
  { ...N95, min: 2, priority: 10 },
  {
    priority: 8,
    title: 'Go out in the early afternoon',
    detail: 'The smog layer is usually thinnest between noon and 4 pm, after the sun has warmed the ground.',
    impact: 'Avoiding the dawn and late-evening peaks can noticeably lower the concentration you breathe.',
  },
  {
    priority: 7,
    title: 'Take the quieter street',
    detail: 'Walk or cycle one road back from main traffic corridors and avoid standing at busy junctions.',
    impact: 'Traffic pollution falls steeply within the first 50–100 m from a major road.',
  },
  {
    priority: 6,
    max: 3,
    when: (l) => l?.commute !== 'car',
    title: 'Walk or cycle short trips',
    detail: 'For trips under 3 km, walking or cycling is often as fast as driving in winter traffic.',
    impact: 'Zero tailpipe emissions — every 3 km not driven avoids roughly 0.6 kg of CO₂.',
  },
  {
    priority: 6,
    min: 4,
    title: 'Choose metro or bus over cycling today',
    detail: 'At these levels, the heavy breathing of cycling outweighs the benefit. Enclosed transit is safer.',
    impact: 'Keeps your emissions low while sparing your lungs the multiplied dose of exertion.',
  },
  {
    priority: 9,
    when: (l) => l?.commute === 'car',
    title: 'Recirculate cabin air and share the ride',
    detail: 'Keep windows closed with recirculation on in traffic, and offer a lift to a colleague or neighbour.',
    impact: 'A full car halves per-person emissions; recirculation keeps traffic exhaust out of the cabin.',
  },
  {
    priority: 8,
    when: (l) => l?.commute === 'two_wheeler',
    title: 'Wear your mask under the helmet',
    detail: 'Riders breathe exhaust at tailpipe height. Use an N95 under a full-face helmet and avoid filtering between buses.',
    impact: 'Riders can face some of the highest exposures on the road; a sealed mask removes most of the fine particles.',
  },
  {
    priority: 4,
    title: 'Leave shoes at the door',
    detail: 'Change footwear and wash your face and hands when you get home.',
    impact: 'Stops tracked-in road dust from settling indoors and being stirred up later.',
  },
];

const ACTION_RULES = [
  {
    priority: 9,
    label: 'Took transit, walked or cycled instead of driving',
    impact: 'About 2 kg CO₂ avoided per 10 km, plus less NOₓ and soot locally.',
  },
  {
    priority: 9,
    label: 'Composted leaves or waste instead of burning',
    impact: 'Keeps grams of fine particles out of your street per kilogram not burned.',
  },
  {
    priority: 8,
    when: (l) => l?.commute === 'car' || l?.commute === 'two_wheeler',
    label: 'Switched off the engine instead of idling',
    impact: 'Ten minutes of idling burns fuel for nothing and pumps exhaust at child height.',
  },
  {
    priority: 8,
    when: (l) => l?.commute === 'car',
    label: 'Carpooled with a neighbour or colleague',
    impact: 'Sharing one car between two people halves the trip’s emissions per person.',
  },
  {
    priority: 8,
    when: (l) => l?.cooking === 'biomass',
    label: 'Cooked a meal on LPG or induction instead of wood',
    impact: 'Cuts household smoke dramatically for everyone in the kitchen.',
  },
  {
    priority: 6,
    label: 'Cooked with a pressure cooker or lids on',
    impact: 'Uses roughly 20–50% less cooking fuel for the same meal.',
  },
  {
    priority: 5,
    label: 'Turned the heater down by 1 °C',
    impact: 'Each degree lower saves roughly 5–10% of heating energy.',
  },
  {
    priority: 5,
    label: 'Skipped firecrackers',
    impact: 'Fireworks cause sharp PM2.5 and metal spikes during winter festivals.',
  },
  {
    priority: 4,
    label: 'Reported a garbage fire or smoky vehicle',
    impact: 'One report can stop a source affecting the whole neighbourhood.',
  },
];

export const generalSuggestions = ({ air, lifestyle } = {}) =>
  pick(GENERAL_RULES, levelOf(air), lifestyle);

export const planSuggestions = ({ air, lifestyle, mode } = {}) =>
  pick(mode === 'outdoor' ? OUTDOOR_RULES : INDOOR_RULES, levelOf(air), lifestyle);

export const actionSuggestions = ({ lifestyle } = {}) =>
  ACTION_RULES.filter((rule) => !rule.when || rule.when(lifestyle))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 6)
    .map(({ label, impact }) => ({ label, impact }));

const OUTDOOR_WORDS = /\b(out|outside|outdoor|walk|run|jog|commute|school|cycle|bike|drive|travel)\b/i;

/** Plain-text reply used when the language model is unavailable. */
export function chatFallback(message, { air, lifestyle } = {}) {
  const mode = OUTDOOR_WORDS.test(message) ? 'outdoor' : 'indoor';
  const tips = planSuggestions({ air, lifestyle, mode }).slice(0, 3);
  const where = air ? `AQI in ${air.location?.district ?? 'your area'} is ${air.aqi} (${air.category.label}). ` : '';
  const lines = tips.map((tip) => `- **${tip.title}** — ${tip.impact}`);
  return [
    `${where}I can’t reach the AI model right now, so here is my offline guidance for ${mode === 'outdoor' ? 'heading out' : 'staying in'}:`,
    '',
    ...lines,
    '',
    'Ask again in a minute for a more tailored answer.',
  ].join('\n');
}
