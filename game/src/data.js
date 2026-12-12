// Static game data for The Ember Atlas: cards, creatures, relics, potions
// and chart-events. Effects are plain data so the rules engine (run.js) and
// the card faces (art.js) read the same numbers and can never disagree.
//
// Effect keys: dmg/hits (attack), block, draw, energy, vuln (target takes
// +50%), weak (target deals -25%), poison (ticks through block), str, dex,
// thorns, regen, heal, aoe (hit every enemy), exhaust, self (lose HP).

const card = (id, name, type, rarity, cost, fx, upFx, flavour) =>
  ({ id, name, type, rarity, cost, fx, upFx, flavour });

export const CARDS = [
  // --- starter deck pieces -------------------------------------------------
  card('ember-strike', 'Ember Strike', 'attack', 'starter', 1,
    { dmg: 7 }, { dmg: 10 }, 'A coal swung like an argument.'),
  card('chart-guard', 'Chart Guard', 'skill', 'starter', 1,
    { block: 7 }, { block: 10 }, 'Hold the map between you and the sea.'),
  card('kindling', 'Kindling', 'skill', 'starter', 0,
    { draw: 2, exhaust: true }, { draw: 3, exhaust: true }, 'Dry pages burn brightest.'),

  // --- common --------------------------------------------------------------
  card('tide-lash', 'Tide Lash', 'attack', 'common', 1,
    { dmg: 8 }, { dmg: 11 }, 'The reef keeps a whip of kelp.'),
  card('salt-dart', 'Salt Dart', 'attack', 'common', 0,
    { dmg: 4 }, { dmg: 6 }, 'Small, white, and spiteful.'),
  card('double-sounding', 'Double Sounding', 'attack', 'common', 1,
    { dmg: 4, hits: 2 }, { dmg: 5, hits: 2 }, 'Measure twice. Strike twice.'),
  card('brine-ward', 'Brine Ward', 'skill', 'common', 1,
    { block: 8 }, { block: 11 }, 'Salt crust over wet wool.'),
  card('lantern-swing', 'Lantern Swing', 'attack', 'common', 1,
    { dmg: 7, vuln: 1 }, { dmg: 9, vuln: 2 }, 'Light shows where to cut.'),
  card('fog-step', 'Fog Step', 'skill', 'common', 1,
    { block: 5, draw: 1 }, { block: 8, draw: 1 }, 'Be elsewhere, briefly.'),
  card('ink-spray', 'Ink Spray', 'skill', 'common', 1,
    { weak: 2 }, { weak: 3 }, 'Their chart, ruined.'),
  card('reef-hook', 'Reef Hook', 'attack', 'common', 2,
    { dmg: 13 }, { dmg: 17 }, 'For hauling wrecks and wardens.'),
  card('second-breath', 'Second Breath', 'skill', 'common', 1,
    { energy: 1, draw: 1, exhaust: true }, { energy: 2, draw: 1, exhaust: true },
    'The drowned learn patience.'),
  card('cinder-jab', 'Cinder Jab', 'attack', 'common', 1,
    { dmg: 5, poison: 3 }, { dmg: 7, poison: 4 }, 'It smoulders in the wound.'),

  // --- uncommon ------------------------------------------------------------
  card('storm-compass', 'Storm Compass', 'power', 'uncommon', 1,
    { str: 2 }, { str: 3 }, 'North, but angrier.'),
  card('oiled-cloak', 'Oiled Cloak', 'power', 'uncommon', 1,
    { dex: 2 }, { dex: 3 }, 'Water, blades and gossip slide off.'),
  card('ember-rain', 'Ember Rain', 'attack', 'uncommon', 2,
    { dmg: 7, aoe: true }, { dmg: 10, aoe: true }, 'Weather, weaponised.'),
  card('glass-harpoon', 'Glass Harpoon', 'attack', 'uncommon', 2,
    { dmg: 16, vuln: 1 }, { dmg: 20, vuln: 2 }, 'It sings before it lands.'),
  card('deep-breath', 'Deep Breath', 'skill', 'uncommon', 1,
    { draw: 3 }, { draw: 4 }, 'Fill the lungs. Fill the hand.'),
  card('thorn-chart', 'Thorn Chart', 'power', 'uncommon', 1,
    { thorns: 3 }, { thorns: 5 }, 'Every coastline here bites back.'),
  card('mending-tide', 'Mending Tide', 'skill', 'uncommon', 1,
    { heal: 6, exhaust: true }, { heal: 10, exhaust: true }, 'The sea gives a little back.'),
  card('venom-ink', 'Venom Ink', 'skill', 'uncommon', 1,
    { poison: 6 }, { poison: 9 }, 'Write their ending slowly.'),
  card('bulwark-page', 'Bulwark Page', 'skill', 'uncommon', 2,
    { block: 14 }, { block: 18 }, 'A page thick enough to hide behind.'),
  card('reckless-survey', 'Reckless Survey', 'attack', 'uncommon', 0,
    { dmg: 10, self: 3 }, { dmg: 14, self: 3 }, 'Closer. Closer. Ow.'),

  // --- rare ----------------------------------------------------------------
  card('vesper-bane', 'Vesper Bane', 'attack', 'rare', 3,
    { dmg: 24 }, { dmg: 32 }, 'Forged for one lighthouse only.'),
  card('atlas-unbound', 'Atlas Unbound', 'power', 'rare', 2,
    { str: 2, dex: 2 }, { str: 3, dex: 3 }, 'Every map, open at once.'),
  card('phoenix-survey', 'Phoenix Survey', 'skill', 'rare', 2,
    { heal: 12, draw: 2, exhaust: true }, { heal: 16, draw: 3, exhaust: true },
    'Burn the old chart. Draw a living one.'),
  card('maelstrom', 'Maelstrom', 'attack', 'rare', 3,
    { dmg: 11, hits: 2, aoe: true }, { dmg: 14, hits: 2, aoe: true },
    'The whole shoal, turning.'),
  card('still-water', 'Still Water', 'power', 'rare', 1,
    { regen: 3 }, { regen: 4 }, 'Calm is a kind of armour.'),
  card('final-sounding', 'Final Sounding', 'attack', 'rare', 1,
    { dmg: 6, hits: 3 }, { dmg: 8, hits: 3 }, 'Depth: sufficient.'),
  card('gale-ledger', 'Gale Ledger', 'skill', 'rare', 0,
    { energy: 2, draw: 2, exhaust: true }, { energy: 3, draw: 2, exhaust: true },
    'Wind, entered in the accounts.'),

  // --- curse ---------------------------------------------------------------
  card('waterlogged', 'Waterlogged', 'curse', 'curse', 0,
    { exhaust: true }, { exhaust: true }, 'It only makes the pack heavier.'),
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));
export const REWARD_POOL = CARDS.filter((c) => ['common', 'uncommon', 'rare'].includes(c.rarity));

/** The 10-card deck every cartographer starts the crossing with. */
export const STARTER_DECK = [
  'ember-strike', 'ember-strike', 'ember-strike', 'ember-strike', 'ember-strike',
  'chart-guard', 'chart-guard', 'chart-guard', 'chart-guard',
  'kindling',
];

/** Human-readable effect lines for a card face, from the effect data. */
export function describeFx(fx) {
  const lines = [];
  if (fx.dmg) lines.push(`Deal ${fx.dmg}${fx.hits > 1 ? ` × ${fx.hits}` : ''} damage${fx.aoe ? ' to ALL' : ''}.`);
  if (fx.block) lines.push(`Gain ${fx.block} Block.`);
  if (fx.draw) lines.push(`Draw ${fx.draw} card${fx.draw > 1 ? 's' : ''}.`);
  if (fx.energy) lines.push(`Gain ${fx.energy} Energy.`);
  if (fx.vuln) lines.push(`Apply ${fx.vuln} Vulnerable.`);
  if (fx.weak) lines.push(`Apply ${fx.weak} Weak.`);
  if (fx.poison) lines.push(`Apply ${fx.poison} Poison.`);
  if (fx.str) lines.push(`Gain ${fx.str} Strength.`);
  if (fx.dex) lines.push(`Gain ${fx.dex} Dexterity.`);
  if (fx.thorns) lines.push(`Gain ${fx.thorns} Thorns.`);
  if (fx.regen) lines.push(`Gain ${fx.regen} Regen.`);
  if (fx.heal) lines.push(`Heal ${fx.heal} HP.`);
  if (fx.self) lines.push(`Lose ${fx.self} HP.`);
  if (fx.exhaust) lines.push('Exhaust.');
  return lines.length ? lines : ['Unplayable weight.'];
}

// ---------------------------------------------------------------------------
// Creatures. `pattern` is the intent cycle; run.js offsets it per encounter
// and scales HP by floor and damage by act. `shape` drives the procedural
// figure drawing in art.js; `hue` is the body colour family.
// ---------------------------------------------------------------------------
const foe = (id, name, hp, pattern, shape, hue, blurb) =>
  ({ id, name, hp, pattern, shape, hue, blurb });

const atk = (dmg, hits = 1) => ({ kind: 'attack', dmg, hits });
const def = (block) => ({ kind: 'defend', block });
const buff = (str) => ({ kind: 'buff', str });
const hex = (what, amount) => ({ kind: 'hex', what, amount });

export const ENEMIES = [
  foe('brine-revenant', 'Brine Revenant', 27,
    [atk(6), atk(8), def(8)], 'revenant', '#7fd4c1', 'It still wears its drowned uniform.'),
  foe('glassfin-eel', 'Glassfin Eel', 22,
    [atk(4, 2), atk(7), atk(4, 2)], 'eel', '#8ec9ff', 'Transparent, except for the teeth.'),
  foe('cinder-moth', 'Cinder Moth', 24,
    [atk(5), hex('weak', 1), atk(9)], 'moth', '#ffb36b', 'Drawn to your lantern. Rudely.'),
  foe('reef-warden', 'Reef Warden', 37,
    [def(10), atk(10), atk(7), buff(2)], 'warden', '#a8e063', 'The reef appointed it. No one objected.'),
  foe('hollow-cartographer', 'Hollow Cartographer', 32,
    [hex('vulnerable', 1), atk(9), atk(5, 2)], 'hollow', '#c9a7ff', 'It charts the inside of your skull.'),
  foe('storm-herald', 'Storm Herald', 34,
    [atk(5, 3), def(9), atk(11)], 'herald', '#ffe066', 'Thunder, arriving early.'),
  foe('abyssal-scribe', 'Abyssal Scribe', 30,
    [hex('weak', 2), atk(8), def(12)], 'scribe', '#ff8fab', 'It edits your story, unkindly.'),
  foe('lantern-angler', 'Lantern Angler', 36,
    [atk(10), atk(6, 2), buff(2)], 'angler', '#6be3ff', 'Its light is not for you.'),
];

export const ELITES = [
  foe('ember-leviathan', 'Ember Leviathan', 76,
    [atk(12), atk(7, 2), def(14), atk(16)], 'leviathan', '#ff7a59',
    'A whale that swallowed a forge.'),
  foe('drowned-archivist', 'Drowned Archivist', 70,
    [hex('vulnerable', 2), atk(11), atk(6, 3), def(16)], 'archivist', '#b8a9ff',
    'Keeper of every sunken index.'),
];

export const BOSS = foe('vesper', 'Vesper, the Last Light', 126,
  [atk(8, 3), def(16), hex('weak', 2), atk(18), buff(3), atk(9, 2)],
  'vesper', '#ffd166', 'The lighthouse that refused to go out.');

export const ACTS = [
  { name: 'The Drowned Shoals', floors: [1, 5] },
  { name: 'The Ember Reefs', floors: [6, 10] },
  { name: 'The Sunken Observatory', floors: [11, 15] },
];

export function actOf(floor) {
  return floor <= 5 ? 0 : floor <= 10 ? 1 : 2;
}

// ---------------------------------------------------------------------------
// Relics: passive hooks checked by id in run.js.
// ---------------------------------------------------------------------------
export const RELICS = [
  { id: 'ember-compass', name: 'Ember Compass', icon: '◎', text: '+1 Energy on the first turn of each combat.' },
  { id: 'brass-lantern', name: 'Brass Lantern', icon: '✦', text: 'Draw 1 extra card on the first turn of each combat.' },
  { id: 'tide-pearl', name: 'Tide Pearl', icon: '●', text: 'Heal 3 HP after each combat victory.' },
  { id: 'iron-chart', name: 'Iron Chart', icon: '▣', text: 'Start each combat with 6 Block.' },
  { id: 'gilded-quill', name: 'Gilded Quill', icon: '✒', text: 'Earn 30% more gold from combat.' },
  { id: 'thorn-brooch', name: 'Thorn Brooch', icon: '✿', text: 'Start each combat with 3 Thorns.' },
  { id: 'ash-ward', name: 'Ash Ward', icon: '⬢', text: '+12 Max HP when picked up.' },
  { id: 'keen-lens', name: 'Keen Lens', icon: '◉', text: 'Card rewards offer 4 choices instead of 3.' },
  { id: 'second-wind', name: 'Second Wind', icon: '↻', text: 'The first time you would die, revive at 30% HP instead.' },
  { id: 'storm-vial', name: 'Storm Vial', icon: '⚗', text: 'Potions drop twice as often; gain a potion now.' },
];
export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

export const POTIONS = [
  { id: 'ember-flask', name: 'Ember Flask', icon: '♨', text: 'Deal 14 damage to ALL enemies.' },
  { id: 'tide-tonic', name: 'Tide Tonic', icon: '✚', text: 'Heal 16 HP.' },
  { id: 'gale-draught', name: 'Gale Draught', icon: '≋', text: 'Gain 2 Energy and draw 2 cards.' },
];
export const POTION_BY_ID = Object.fromEntries(POTIONS.map((p) => [p.id, p]));

// ---------------------------------------------------------------------------
// Chart-events: three choices each, effects applied by run.js.
// fx keys: hp (signed), heal, maxHp, gold (signed), card, rareCard, relic,
// curse, removeRandom, upgradeRandom, potion.
// ---------------------------------------------------------------------------
export const EVENTS = [
  {
    id: 'sunken-shrine', title: 'The Sunken Shrine',
    body: 'A shrine to the tide-mother stands knee-deep in black water. '
      + 'Coins glint in the offering bowl; the statue\'s eyes are ember-bright.',
    choices: [
      { label: 'Pray at the shrine', desc: 'Heal 14 HP', fx: { heal: 14 } },
      { label: 'Take the offerings', desc: 'Gain 70 gold, gain a Curse', fx: { gold: 70, curse: true } },
      { label: 'Offer your blood', desc: 'Lose 8 HP, gain a Relic', fx: { hp: -8, relic: true } },
    ],
  },
  {
    id: 'wrecked-survey', title: 'The Wrecked Survey Ship',
    body: 'A survey ship lies split on the reef, its chart-room dry and '
      + 'miraculously intact. Something nests in the rigging.',
    choices: [
      { label: 'Salvage the chart-room', desc: 'Gain a random card', fx: { card: true } },
      { label: 'Strip the brass fittings', desc: 'Gain 55 gold', fx: { gold: 55 } },
      { label: 'Climb to the crow\'s nest', desc: 'Lose 6 HP, gain a rare card', fx: { hp: -6, rareCard: true } },
    ],
  },
  {
    id: 'ember-spring', title: 'The Ember Spring',
    body: 'Water bubbles up through hot stone, steaming in the cold air. '
      + 'It smells of sulphur and, faintly, of soup.',
    choices: [
      { label: 'Bathe and rest', desc: 'Heal 20 HP', fx: { heal: 20 } },
      { label: 'Drink deep', desc: '+6 Max HP, lose 6 HP', fx: { maxHp: 6, hp: -6 } },
      { label: 'Bottle the spring water', desc: 'Gain a potion', fx: { potion: true } },
    ],
  },
  {
    id: 'hollow-bell', title: 'The Hollow Bell',
    body: 'A harbour bell hangs from a drowned tower. Ringing it would '
      + 'announce you to everything in the shoals — and to whatever guards them.',
    choices: [
      { label: 'Ring it boldly', desc: 'Gain a Relic, lose 10 HP', fx: { relic: true, hp: -10 } },
      { label: 'Muffle it and search', desc: 'Gain 45 gold', fx: { gold: 45 } },
      { label: 'Study the inscription', desc: 'Upgrade a random card', fx: { upgradeRandom: true } },
    ],
  },
  {
    id: 'drift-market', title: 'The Drift Market',
    body: 'A raft of lashed doors, hung with lanterns. The ferryman trades '
      + 'in memories and will happily take one of yours.',
    choices: [
      { label: 'Sell a memory', desc: 'Remove a random card, gain 40 gold', fx: { removeRandom: true, gold: 40 } },
      { label: 'Buy a chart of shortcuts', desc: 'Pay 50 gold, gain a rare card', fx: { gold: -50, rareCard: true } },
      { label: 'Trade stories instead', desc: 'Heal 8 HP', fx: { heal: 8 } },
    ],
  },
  {
    id: 'glass-garden', title: 'The Glass Garden',
    body: 'Flowers of blown glass grow from the reef, chiming in the swell. '
      + 'Their petals are sharp; their pollen glows.',
    choices: [
      { label: 'Gather glowing pollen', desc: 'Gain a potion and 30 gold', fx: { potion: true, gold: 30 } },
      { label: 'Pick a glass rose', desc: 'Lose 5 HP, gain a random card', fx: { hp: -5, card: true } },
      { label: 'Rest among the chimes', desc: 'Heal 12 HP', fx: { heal: 12 } },
    ],
  },
];
