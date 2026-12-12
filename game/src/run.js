// Pure rules engine for The Ember Atlas — no DOM, no canvas, no timers.
//
// main.js renders whatever this module holds and forwards clicks/keys into
// these functions; probe.mjs drives the same functions with the heuristic
// bot at the bottom to prove whole runs are winnable and never stall.
// Every action appends human-readable lines to run.log and animation cues
// to run.fx ({ side: 'player' | enemyIndex, text, tone }).

import { Rng } from './rng.js';
import {
  ACTS, BOSS, CARD_BY_ID, ELITES, ENEMIES, EVENTS, POTIONS, RELICS,
  REWARD_POOL, STARTER_DECK, actOf,
} from './data.js';
import { buildMap, reachable } from './map.js';

export { ACTS, actOf };

const START_HP = 80;
const START_GOLD = 99;
const HAND_SIZE = 5;
const BASE_ENERGY = 3;
const POTION_SLOTS = 2;

export function createRun(seed = 42) {
  const rng = new Rng(seed);
  return {
    seed,
    rng,
    screen: 'title', // title|map|combat|reward|shop|rest|event|treasure|victory|defeat
    map: buildMap(rng),
    nodeId: null,
    floor: 0,
    hp: START_HP,
    maxHp: START_HP,
    gold: START_GOLD,
    deck: STARTER_DECK.map((id) => ({ id, up: false })),
    relics: [],
    potions: [],
    combat: null,
    reward: null,
    shop: null,
    event: null,
    treasure: null,
    log: ['The chart is blank. The embers are waiting.'],
    fx: [],
    stats: { combats: 0, elites: 0, cardsPlayed: 0, goldEarned: 0, turns: 0 },
    revived: false,
    message: '',
  };
}

const hasRelic = (run, id) => run.relics.includes(id);
export { hasRelic };

function say(run, line) {
  run.log.push(line);
  if (run.log.length > 6) run.log.shift();
}

function cue(run, side, text, tone = 'hit') {
  run.fx.push({ side, text, tone });
}

export function startRun(run) {
  run.screen = 'map';
  run.message = 'Choose your first landing.';
  say(run, 'You push off into the Drowned Shoals.');
  return run;
}

export function availableNodes(run) {
  return reachable(run.map, run.nodeId);
}

function gainGold(run, amount) {
  run.gold += amount;
  if (amount > 0) run.stats.goldEarned += amount;
}

function heal(run, amount) {
  const before = run.hp;
  run.hp = Math.min(run.maxHp, run.hp + amount);
  return run.hp - before;
}

/** Apply lethal damage, honouring the Second Wind relic exactly once. */
function hurtPlayer(run, amount) {
  run.hp -= amount;
  if (run.hp <= 0 && hasRelic(run, 'second-wind') && !run.revived) {
    run.revived = true;
    run.hp = Math.max(1, Math.round(run.maxHp * 0.3));
    say(run, 'Second Wind! The atlas refuses to close.');
    cue(run, 'player', 'REVIVED', 'good');
    return false;
  }
  return run.hp <= 0;
}

function gainRelic(run, relicId) {
  if (!relicId || hasRelic(run, relicId)) return null;
  run.relics.push(relicId);
  if (relicId === 'ash-ward') { run.maxHp += 12; heal(run, 12); }
  if (relicId === 'storm-vial') gainPotion(run);
  const relic = RELICS.find((r) => r.id === relicId);
  say(run, `Relic gained: ${relic.name}.`);
  return relic;
}

function randomRelic(run) {
  const unowned = RELICS.filter((r) => !hasRelic(run, r.id));
  return unowned.length ? run.rng.pick(unowned).id : null;
}

function gainPotion(run, potionId = null) {
  if (run.potions.length >= POTION_SLOTS) return null;
  const id = potionId ?? run.rng.pick(POTIONS).id;
  run.potions.push(id);
  return id;
}

function randomCard(run, rarity = null) {
  const pool = rarity
    ? REWARD_POOL.filter((c) => c.rarity === rarity)
    : REWARD_POOL;
  return run.rng.pick(pool).id;
}

function rollRewardCard(run, elite) {
  const rarity = run.rng.weighted(elite
    ? { common: 38, uncommon: 40, rare: 22 }
    : { common: 60, uncommon: 31, rare: 9 });
  return randomCard(run, rarity);
}

// ---------------------------------------------------------------------------
// Entering rooms
// ---------------------------------------------------------------------------

export function enterNode(run, nodeId) {
  const node = run.map.byId[nodeId];
  if (!node || !availableNodes(run).some((n) => n.id === nodeId)) return false;
  node.visited = true;
  run.nodeId = nodeId;
  run.floor = node.floor;
  run.fx = [];
  if (node.kind === 'combat' || node.kind === 'elite' || node.kind === 'boss') {
    beginCombat(run, node.kind);
  } else if (node.kind === 'shop') {
    run.shop = buildShop(run);
    run.screen = 'shop';
    run.message = 'The Smuggler\'s Barge. Mind the prices, mind the tide.';
  } else if (node.kind === 'rest') {
    run.screen = 'rest';
    run.message = 'A dry ledge, a small fire. Rest, or hone a card?';
  } else if (node.kind === 'event') {
    run.event = run.rng.pick(EVENTS);
    run.screen = 'event';
    run.message = run.event.title;
  } else if (node.kind === 'treasure') {
    const gold = run.rng.int(35, 65);
    run.treasure = { gold, relicId: randomRelic(run), taken: false };
    run.screen = 'treasure';
    run.message = 'A salt-crusted chest, still warm.';
  }
  return true;
}

function encounterFor(run, kind) {
  if (kind === 'boss') return [BOSS];
  if (kind === 'elite') return [run.rng.pick(ELITES)];
  const act = actOf(run.floor);
  if (run.floor === 1) return [run.rng.pick(ENEMIES.slice(0, 4))];
  const twoChance = [0.25, 0.42, 0.48][act];
  let count = 1;
  if (run.rng.chance(twoChance)) count = 2;
  if (act === 2 && run.rng.chance(0.16)) count = 3;
  // Later acts draw from the whole bestiary; act 1 stays gentle.
  const pool = act === 0 ? ENEMIES.slice(0, 5) : ENEMIES;
  const picked = [];
  for (let i = 0; i < count; i++) picked.push(run.rng.pick(pool));
  return picked;
}

function spawnEnemy(run, def) {
  const act = actOf(run.floor);
  // Regulars toughen as you climb; elites scale gently and Vesper's HP is
  // authored as-is — scaling the boss by floor would double-count Act 3.
  const hpScale = def === BOSS ? 1
    : ELITES.includes(def) ? 1 + (run.floor - 1) * 0.01
      : 1 + (run.floor - 1) * 0.025;
  const maxHp = Math.round(def.hp * hpScale * run.rng.next() * 0.12 + def.hp * hpScale * 0.94);
  return {
    defId: def.id, name: def.name, shape: def.shape, hue: def.hue, blurb: def.blurb,
    hp: maxHp, maxHp, block: 0, str: 0, vuln: 0, weak: 0, poison: 0,
    pattern: def.pattern, step: run.rng.int(0, def.pattern.length - 1),
    intent: null, actBonus: act, elite: ELITES.includes(def), boss: def === BOSS,
  };
}

function rollIntent(run, enemy) {
  const base = enemy.pattern[enemy.step % enemy.pattern.length];
  enemy.step += 1;
  const intent = { ...base };
  if (intent.kind === 'attack') intent.dmg = base.dmg + enemy.actBonus;
  enemy.intent = intent;
}

export function intentText(enemy) {
  const it = enemy.intent;
  if (!it) return '';
  if (it.kind === 'attack') {
    const per = Math.max(0, Math.floor((it.dmg + enemy.str) * (enemy.weak > 0 ? 0.75 : 1)));
    return `⚔ ${per}${it.hits > 1 ? `×${it.hits}` : ''}`;
  }
  if (it.kind === 'defend') return `🛡 ${it.block}`;
  if (it.kind === 'buff') return `▲ +${it.str} Str`;
  if (it.kind === 'hex') return `✦ ${it.what === 'weak' ? 'Weak' : 'Vuln'} ${it.amount}`;
  return '?';
}

/** Total damage the enemies threaten this turn, before player Block. */
export function incomingDamage(run) {
  if (!run.combat) return 0;
  return run.combat.enemies.reduce((sum, e) => {
    if (e.hp <= 0 || e.intent?.kind !== 'attack') return sum;
    const per = Math.max(0, Math.floor((e.intent.dmg + e.str) * (e.weak > 0 ? 0.75 : 1)));
    return sum + per * (e.intent.hits ?? 1);
  }, 0);
}

function beginCombat(run, kind) {
  const enemies = encounterFor(run, kind).map((def) => spawnEnemy(run, def));
  enemies.forEach((e) => rollIntent(run, e));
  const drawPile = run.rng.shuffle(run.deck.map((c) => ({ ...c })));
  run.combat = {
    kind,
    enemies,
    energy: BASE_ENERGY,
    maxEnergy: BASE_ENERGY,
    hand: [],
    drawPile,
    discardPile: [],
    exhaustPile: [],
    block: hasRelic(run, 'iron-chart') ? 6 : 0,
    str: 0, dex: 0,
    thorns: hasRelic(run, 'thorn-brooch') ? 3 : 0,
    regen: 0, vuln: 0, weak: 0,
    turn: 1,
  };
  run.screen = 'combat';
  run.stats.combats += 1;
  if (kind === 'elite') run.stats.elites += 1;
  const names = enemies.map((e) => e.name).join(' + ');
  run.message = kind === 'boss'
    ? 'Vesper, the Last Light, turns its burning eye on you.'
    : `${names} block${enemies.length > 1 ? '' : 's'} the channel!`;
  say(run, `Floor ${run.floor}: ${names}.`);
  startPlayerTurn(run, true);
}

function drawCards(run, count) {
  const c = run.combat;
  for (let i = 0; i < count; i++) {
    if (c.drawPile.length === 0) {
      if (c.discardPile.length === 0) return;
      c.drawPile = run.rng.shuffle(c.discardPile);
      c.discardPile = [];
      say(run, 'Discard shuffled back into the deck.');
    }
    if (c.hand.length < 10) c.hand.push(c.drawPile.pop());
  }
}

function startPlayerTurn(run, first = false) {
  const c = run.combat;
  c.block = first ? c.block : 0;
  c.energy = c.maxEnergy
    + (first && hasRelic(run, 'ember-compass') ? 1 : 0);
  if (c.regen > 0) {
    const healed = heal(run, c.regen);
    if (healed > 0) cue(run, 'player', `+${healed} HP`, 'good');
  }
  drawCards(run, HAND_SIZE + (first && hasRelic(run, 'brass-lantern') ? 1 : 0));
}

// ---------------------------------------------------------------------------
// Playing cards
// ---------------------------------------------------------------------------

export function cardDef(instance) {
  return CARD_BY_ID[instance.id];
}

export function cardFx(instance) {
  const def = CARD_BY_ID[instance.id];
  return instance.up ? def.upFx : def.fx;
}

export function needsTarget(instance) {
  const fx = cardFx(instance);
  return !fx.aoe && Boolean(fx.dmg || fx.vuln || fx.weak || fx.poison);
}

export function canPlay(run, handIndex) {
  if (run.screen !== 'combat' || !run.combat) return false;
  const instance = run.combat.hand[handIndex];
  if (!instance) return false;
  const def = cardDef(instance);
  if (def.type === 'curse') return false;
  return def.cost <= run.combat.energy;
}

function damageEnemy(run, enemy, raw) {
  const c = run.combat;
  let amount = raw;
  if (enemy.vuln > 0) amount = Math.floor(amount * 1.5);
  const blocked = Math.min(enemy.block, amount);
  enemy.block -= blocked;
  const dealt = amount - blocked;
  enemy.hp -= dealt;
  const idx = c.enemies.indexOf(enemy);
  cue(run, idx, dealt > 0 ? `-${dealt}` : 'Blocked', dealt > 0 ? 'hit' : 'block');
  return dealt;
}

function applyFxToEnemy(run, enemy, fx) {
  if (fx.vuln) enemy.vuln += fx.vuln;
  if (fx.weak) enemy.weak += fx.weak;
  if (fx.poison) enemy.poison += fx.poison;
}

export function playCard(run, handIndex, targetIndex = 0) {
  if (!canPlay(run, handIndex)) return false;
  const c = run.combat;
  const [instance] = c.hand.splice(handIndex, 1);
  const def = cardDef(instance);
  const fx = cardFx(instance);
  c.energy -= def.cost;
  run.stats.cardsPlayed += 1;
  run.fx = [];

  const living = c.enemies.filter((e) => e.hp > 0);
  const target = living.includes(c.enemies[targetIndex])
    ? c.enemies[targetIndex]
    : living[0];

  if (fx.dmg) {
    const perHit = Math.max(0, fx.dmg + c.str - (c.weak > 0 ? Math.ceil(fx.dmg * 0.25) : 0));
    const targets = fx.aoe ? living : [target].filter(Boolean);
    for (const enemy of targets) {
      for (let h = 0; h < (fx.hits ?? 1); h++) {
        if (enemy.hp > 0) damageEnemy(run, enemy, perHit);
      }
      applyFxToEnemy(run, enemy, fx);
    }
  } else if (target && (fx.vuln || fx.weak || fx.poison)) {
    applyFxToEnemy(run, target, fx);
    cue(run, c.enemies.indexOf(target),
      fx.poison ? `Poison ${fx.poison}` : fx.weak ? `Weak ${fx.weak}` : `Vuln ${fx.vuln}`, 'hex');
  }

  if (fx.block) {
    c.block += fx.block + c.dex;
    cue(run, 'player', `+${fx.block + c.dex} Block`, 'block');
  }
  if (fx.str) { c.str += fx.str; cue(run, 'player', `+${fx.str} Str`, 'good'); }
  if (fx.dex) { c.dex += fx.dex; cue(run, 'player', `+${fx.dex} Dex`, 'good'); }
  if (fx.thorns) { c.thorns += fx.thorns; cue(run, 'player', `Thorns ${c.thorns}`, 'good'); }
  if (fx.regen) { c.regen += fx.regen; cue(run, 'player', `Regen ${c.regen}`, 'good'); }
  if (fx.heal) {
    const healed = heal(run, fx.heal);
    cue(run, 'player', `+${healed} HP`, 'good');
  }
  if (fx.energy) c.energy += fx.energy;
  if (fx.draw) drawCards(run, fx.draw);
  if (fx.self) {
    cue(run, 'player', `-${fx.self}`, 'hit');
    if (hurtPlayer(run, fx.self)) return finishDefeat(run);
  }

  say(run, `Played ${def.name}${instance.up ? '+' : ''}.`);
  if (def.type === 'power' || fx.exhaust) c.exhaustPile.push(instance);
  else c.discardPile.push(instance);

  if (c.enemies.every((e) => e.hp <= 0)) return finishCombat(run);
  return true;
}

export function usePotion(run, potionIndex) {
  if (run.screen !== 'combat' || !run.combat) return false;
  const id = run.potions[potionIndex];
  if (!id) return false;
  run.potions.splice(potionIndex, 1);
  run.fx = [];
  const c = run.combat;
  if (id === 'ember-flask') {
    for (const enemy of c.enemies.filter((e) => e.hp > 0)) damageEnemy(run, enemy, 14);
    say(run, 'Ember Flask bursts over the channel!');
  } else if (id === 'tide-tonic') {
    const healed = heal(run, 16);
    cue(run, 'player', `+${healed} HP`, 'good');
    say(run, 'Tide Tonic: the sea gives a little back.');
  } else if (id === 'gale-draught') {
    c.energy += 2;
    drawCards(run, 2);
    say(run, 'Gale Draught: wind in the sails!');
  }
  if (c.enemies.every((e) => e.hp <= 0)) return finishCombat(run);
  return true;
}

export function endTurn(run) {
  if (run.screen !== 'combat' || !run.combat) return false;
  const c = run.combat;
  run.fx = [];
  run.stats.turns += 1;
  c.discardPile.push(...c.hand);
  c.hand = [];
  if (c.vuln > 0) c.vuln -= 1;
  if (c.weak > 0) c.weak -= 1;

  for (const enemy of c.enemies) {
    if (enemy.hp <= 0) continue;
    // Poison ticks at the start of the enemy's turn, straight through Block.
    if (enemy.poison > 0) {
      enemy.hp -= enemy.poison;
      cue(run, c.enemies.indexOf(enemy), `☠ -${enemy.poison}`, 'hex');
      enemy.poison -= 1;
      if (enemy.hp <= 0) continue;
    }
    enemy.block = 0;
    const it = enemy.intent;
    if (it.kind === 'attack') {
      const per = Math.max(0, Math.floor((it.dmg + enemy.str) * (enemy.weak > 0 ? 0.75 : 1)));
      for (let h = 0; h < (it.hits ?? 1); h++) {
        let amount = per;
        if (c.vuln > 0) amount = Math.floor(amount * 1.5);
        const blocked = Math.min(c.block, amount);
        c.block -= blocked;
        const dealt = amount - blocked;
        if (dealt > 0) {
          cue(run, 'player', `-${dealt}`, 'hit');
          if (hurtPlayer(run, dealt)) return finishDefeat(run);
        } else {
          cue(run, 'player', 'Blocked', 'block');
        }
        if (c.thorns > 0 && enemy.hp > 0) {
          enemy.hp -= c.thorns;
          cue(run, c.enemies.indexOf(enemy), `✿ -${c.thorns}`, 'hit');
        }
        if (enemy.hp <= 0) break;
      }
      say(run, `${enemy.name} attacks for ${per}${it.hits > 1 ? `×${it.hits}` : ''}.`);
    } else if (it.kind === 'defend') {
      enemy.block += it.block;
      cue(run, c.enemies.indexOf(enemy), `+${it.block} Block`, 'block');
      say(run, `${enemy.name} braces behind the reef.`);
    } else if (it.kind === 'buff') {
      enemy.str += it.str;
      cue(run, c.enemies.indexOf(enemy), `+${it.str} Str`, 'good');
      say(run, `${enemy.name} gathers strength.`);
    } else if (it.kind === 'hex') {
      if (it.what === 'weak') c.weak += it.amount;
      else c.vuln += it.amount;
      cue(run, 'player', `${it.what === 'weak' ? 'Weak' : 'Vuln'} ${it.amount}`, 'hex');
      say(run, `${enemy.name} hexes you: ${it.what} ${it.amount}.`);
    }
    if (enemy.vuln > 0) enemy.vuln -= 1;
    if (enemy.weak > 0) enemy.weak -= 1;
    rollIntent(run, enemy);
  }

  if (c.enemies.every((e) => e.hp <= 0)) return finishCombat(run);
  c.turn += 1;
  startPlayerTurn(run);
  run.message = `Turn ${c.turn}. Incoming: ${incomingDamage(run)} damage.`;
  return true;
}

function finishCombat(run) {
  const kind = run.combat.kind;
  run.combat = null;
  if (hasRelic(run, 'tide-pearl')) heal(run, 3);
  if (kind === 'boss') {
    run.screen = 'victory';
    run.message = 'Vesper dims. The atlas is complete — for now.';
    say(run, 'The Last Light goes out. You charted the drowned world.');
    return true;
  }
  let gold = kind === 'elite' ? run.rng.int(45, 70) : run.rng.int(14, 26);
  if (hasRelic(run, 'gilded-quill')) gold = Math.round(gold * 1.3);
  gainGold(run, gold);
  const choices = [];
  const wanted = hasRelic(run, 'keen-lens') ? 4 : 3;
  while (choices.length < wanted) {
    const id = rollRewardCard(run, kind === 'elite');
    if (!choices.includes(id)) choices.push(id);
  }
  const potionChance = hasRelic(run, 'storm-vial') ? 0.8 : 0.4;
  const potionId = run.rng.chance(potionChance) && run.potions.length < POTION_SLOTS
    ? run.rng.pick(POTIONS).id : null;
  run.reward = {
    gold, choices, potionId,
    relicId: kind === 'elite' ? randomRelic(run) : null,
    fromElite: kind === 'elite',
  };
  run.screen = 'reward';
  run.message = kind === 'elite' ? 'Elite felled! Rich salvage drifts up.' : 'The channel clears. Salvage drifts up.';
  say(run, `Victory! +${gold} gold.`);
  return true;
}

function finishDefeat(run) {
  run.screen = 'defeat';
  run.message = 'The embers close over the chart.';
  say(run, `Lost on floor ${run.floor} of the archipelago.`);
  return true;
}

// ---------------------------------------------------------------------------
// Between-room screens
// ---------------------------------------------------------------------------

export function chooseReward(run, choiceIndex) {
  if (run.screen !== 'reward' || !run.reward) return false;
  const id = run.reward.choices[choiceIndex];
  if (id) {
    run.deck.push({ id, up: false });
    say(run, `Added ${CARD_BY_ID[id].name} to the deck.`);
  }
  collectRewardExtras(run);
  run.reward = null;
  run.screen = 'map';
  run.message = 'Chart the next landing.';
  return true;
}

export function skipReward(run) {
  if (run.screen !== 'reward' || !run.reward) return false;
  say(run, 'You leave the salvage to the tide.');
  collectRewardExtras(run);
  run.reward = null;
  run.screen = 'map';
  run.message = 'Chart the next landing.';
  return true;
}

function collectRewardExtras(run) {
  if (run.reward.potionId) gainPotion(run, run.reward.potionId);
  if (run.reward.relicId) gainRelic(run, run.reward.relicId);
}

function buildShop(run) {
  const priceFor = (rarity) => ({ common: run.rng.int(38, 52), uncommon: run.rng.int(62, 82), rare: run.rng.int(115, 145) }[rarity]);
  const cards = [];
  while (cards.length < 4) {
    const id = rollRewardCard(run, false);
    if (!cards.some((c) => c.id === id)) {
      cards.push({ kind: 'card', id, price: priceFor(CARD_BY_ID[id].rarity), sold: false });
    }
  }
  const relics = run.rng.sample(
    RELICS.filter((r) => !hasRelic(run, r.id)), 2,
  ).map((r) => ({ kind: 'relic', id: r.id, price: run.rng.int(115, 150), sold: false }));
  return {
    items: [
      ...cards, ...relics,
      { kind: 'potion', id: run.rng.pick(POTIONS).id, price: 45, sold: false },
      { kind: 'removal', id: 'removal', price: 75, sold: false },
    ],
  };
}

export function buyShopItem(run, itemIndex) {
  if (run.screen !== 'shop' || !run.shop) return false;
  const item = run.shop.items[itemIndex];
  if (!item || item.sold || run.gold < item.price) return false;
  if (item.kind === 'potion' && run.potions.length >= POTION_SLOTS) return false;
  run.gold -= item.price;
  item.sold = true;
  if (item.kind === 'card') {
    run.deck.push({ id: item.id, up: false });
    say(run, `Bought ${CARD_BY_ID[item.id].name} for ${item.price} gold.`);
  } else if (item.kind === 'relic') {
    gainRelic(run, item.id);
  } else if (item.kind === 'potion') {
    gainPotion(run, item.id);
    say(run, 'Potion stowed in the satchel.');
  } else if (item.kind === 'removal') {
    // The barge-keeper burns your worst page: curses first, then starters.
    const curseAt = run.deck.findIndex((c) => CARD_BY_ID[c.id].type === 'curse');
    const starterAt = run.deck.findIndex((c) => CARD_BY_ID[c.id].rarity === 'starter' && !c.up);
    const at = curseAt >= 0 ? curseAt : starterAt >= 0 ? starterAt : 0;
    const [removed] = run.deck.splice(at, 1);
    say(run, `Burned ${CARD_BY_ID[removed.id].name} from the deck.`);
  }
  return true;
}

export function leaveShop(run) {
  if (run.screen !== 'shop') return false;
  run.shop = null;
  run.screen = 'map';
  run.message = 'Chart the next landing.';
  return true;
}

export function restChoice(run, choice, deckIndex = -1) {
  if (run.screen !== 'rest') return false;
  if (choice === 'heal') {
    const healed = heal(run, Math.round(run.maxHp * 0.35));
    say(run, `Rested by the fire. Healed ${healed} HP.`);
  } else if (choice === 'upgrade') {
    const target = deckIndex >= 0
      ? run.deck[deckIndex]
      : run.deck.find((c) => !c.up && CARD_BY_ID[c.id].type !== 'curse');
    if (!target || target.up) return false;
    target.up = true;
    say(run, `Honed ${CARD_BY_ID[target.id].name}+ by ember-light.`);
  } else return false;
  run.screen = 'map';
  run.message = 'Chart the next landing.';
  return true;
}

export function eventChoice(run, choiceIndex) {
  if (run.screen !== 'event' || !run.event) return false;
  const choice = run.event.choices[choiceIndex];
  if (!choice) return false;
  const fx = choice.fx;
  run.fx = [];
  if (fx.gold) {
    if (fx.gold < 0 && run.gold < -fx.gold) {
      say(run, 'Not enough gold — the moment passes.');
      run.event = null;
      run.screen = 'map';
      return true;
    }
    gainGold(run, fx.gold);
    say(run, fx.gold > 0 ? `Gained ${fx.gold} gold.` : `Paid ${-fx.gold} gold.`);
  }
  if (fx.maxHp) { run.maxHp += fx.maxHp; say(run, `Max HP +${fx.maxHp}.`); }
  if (fx.heal) say(run, `Healed ${heal(run, fx.heal)} HP.`);
  if (fx.card) {
    const id = randomCard(run);
    run.deck.push({ id, up: false });
    say(run, `Gained ${CARD_BY_ID[id].name}.`);
  }
  if (fx.rareCard) {
    const id = randomCard(run, 'rare');
    run.deck.push({ id, up: false });
    say(run, `Gained rare ${CARD_BY_ID[id].name}!`);
  }
  if (fx.relic) gainRelic(run, randomRelic(run));
  if (fx.curse) {
    run.deck.push({ id: 'waterlogged', up: false });
    say(run, 'A Waterlogged curse seeps into the deck.');
  }
  if (fx.potion) gainPotion(run);
  if (fx.removeRandom && run.deck.length > 5) {
    const at = run.rng.int(0, run.deck.length - 1);
    const [removed] = run.deck.splice(at, 1);
    say(run, `Forgot ${CARD_BY_ID[removed.id].name}.`);
  }
  if (fx.upgradeRandom) {
    const options = run.deck.filter((c) => !c.up && CARD_BY_ID[c.id].type !== 'curse');
    if (options.length) {
      const target = run.rng.pick(options);
      target.up = true;
      say(run, `${CARD_BY_ID[target.id].name} upgraded.`);
    }
  }
  if (fx.hp) {
    if (hurtPlayer(run, -fx.hp)) { run.event = null; return finishDefeat(run); }
    say(run, `Lost ${-fx.hp} HP.`);
  }
  run.event = null;
  run.screen = 'map';
  run.message = 'Chart the next landing.';
  return true;
}

export function takeTreasure(run) {
  if (run.screen !== 'treasure' || !run.treasure || run.treasure.taken) return false;
  run.treasure.taken = true;
  gainGold(run, run.treasure.gold);
  say(run, `Treasure: +${run.treasure.gold} gold.`);
  if (run.treasure.relicId) gainRelic(run, run.treasure.relicId);
  run.treasure = null;
  run.screen = 'map';
  run.message = 'Chart the next landing.';
  return true;
}

// ---------------------------------------------------------------------------
// Heuristic bot — proves the game is beatable, stages screenshots, and
// powers the in-browser "autoplay" sanity check. One action per call.
// ---------------------------------------------------------------------------

function cardScore(run, instance) {
  const def = cardDef(instance);
  const fx = cardFx(instance);
  const c = run.combat;
  let score = 0;
  if (fx.dmg) {
    const targets = fx.aoe ? c.enemies.filter((e) => e.hp > 0).length : 1;
    score += fx.dmg * (fx.hits ?? 1) * targets * 1.15;
    const weakest = Math.min(...c.enemies.filter((e) => e.hp > 0).map((e) => e.hp + e.block));
    if (fx.dmg * (fx.hits ?? 1) >= weakest) score += 14; // finishing blow
  }
  if (fx.block) score += (fx.block + c.dex) * (incomingDamage(run) > c.block ? 1.35 : 0.3);
  if (fx.draw) score += fx.draw * 3.2;
  if (fx.energy) score += fx.energy * 4;
  if (fx.str || fx.dex) score += ((fx.str ?? 0) + (fx.dex ?? 0)) * 6;
  if (fx.thorns) score += fx.thorns * 2.4;
  if (fx.regen) score += fx.regen * 4;
  if (fx.poison) score += fx.poison * 1.5;
  if (fx.vuln) score += fx.vuln * 4;
  if (fx.weak) score += fx.weak * 4.5;
  if (fx.heal) score += Math.min(fx.heal, run.maxHp - run.hp) * 1.1;
  if (fx.self) score -= fx.self * 1.4;
  if (def.type === 'power') score += 3;
  return score - def.cost * 1.6;
}

function botCombat(run) {
  const c = run.combat;
  const incoming = incomingDamage(run);
  // Emergency tonic when the next enemy turn would kill through Block.
  const tonicAt = run.potions.indexOf('tide-tonic');
  if (tonicAt >= 0 && run.hp + c.block <= incoming && run.hp < run.maxHp - 8) {
    return usePotion(run, tonicAt);
  }
  const flaskAt = run.potions.indexOf('ember-flask');
  if (flaskAt >= 0 && c.enemies.filter((e) => e.hp > 0 && e.hp <= 14).length >= 2) {
    return usePotion(run, flaskAt);
  }
  let best = -1;
  let bestScore = 2.2; // only play cards that earn their energy
  c.hand.forEach((instance, i) => {
    if (!canPlay(run, i)) return;
    const score = cardScore(run, instance);
    if (score > bestScore) { bestScore = score; best = i; }
  });
  if (best === -1) {
    // Spend leftover energy on any block rather than wasting it.
    const blockAt = c.hand.findIndex((inst, i) => canPlay(run, i) && cardFx(inst).block);
    if (blockAt >= 0 && incoming > c.block) return playCard(run, blockAt, 0);
    return endTurn(run);
  }
  // Aim at the weakest living enemy (focus fire), or the one about to hit hardest.
  let target = 0;
  let targetHp = Infinity;
  c.enemies.forEach((e, i) => {
    if (e.hp > 0 && e.hp + e.block < targetHp) { targetHp = e.hp + e.block; target = i; }
  });
  return playCard(run, best, target);
}

function botMapChoice(run) {
  const options = availableNodes(run);
  const hpFrac = run.hp / run.maxHp;
  const score = (node) => {
    switch (node.kind) {
      case 'boss': return 100;
      case 'rest': return hpFrac < 0.55 ? 90 : 30;
      case 'treasure': return 70;
      case 'shop': return run.gold >= 90 ? 65 : 25;
      case 'elite': return hpFrac > 0.72 ? 55 : 8;
      case 'event': return 45;
      default: return 40;
    }
  };
  const chosen = [...options].sort((a, b) => score(b) - score(a))[0];
  return enterNode(run, chosen.id);
}

export function botStep(run) {
  switch (run.screen) {
    case 'title': return startRun(run);
    case 'map': return botMapChoice(run);
    case 'combat': return botCombat(run);
    case 'reward': {
      const values = run.reward.choices.map((id) => {
        const def = CARD_BY_ID[id];
        return { common: 10, uncommon: 16, rare: 24 }[def.rarity]
          + (def.type === 'power' ? 4 : 0);
      });
      const best = values.indexOf(Math.max(...values));
      // A bloated deck dilutes draws; skip weak commons late.
      if (run.deck.length >= 24 && values[best] <= 10) return skipReward(run);
      return chooseReward(run, best);
    }
    case 'shop': {
      const items = run.shop.items;
      const affordable = items
        .map((item, i) => ({ item, i }))
        .filter(({ item }) => !item.sold && run.gold >= item.price);
      const relic = affordable.find(({ item }) => item.kind === 'relic');
      if (relic) return buyShopItem(run, relic.i);
      const removal = affordable.find(({ item }) => item.kind === 'removal');
      const hasCurse = run.deck.some((c) => CARD_BY_ID[c.id].type === 'curse');
      if (removal && (hasCurse || run.deck.length > 13)) return buyShopItem(run, removal.i);
      const goodCard = affordable
        .filter(({ item }) => item.kind === 'card')
        .sort((a, b) => {
          const rank = { rare: 0, uncommon: 1, common: 2 };
          return rank[CARD_BY_ID[a.item.id].rarity] - rank[CARD_BY_ID[b.item.id].rarity]
            || a.item.price - b.item.price;
        })[0];
      if (goodCard && run.deck.length < 26) return buyShopItem(run, goodCard.i);
      const potion = affordable.find(({ item }) => item.kind === 'potion');
      if (potion && run.potions.length < 2) return buyShopItem(run, potion.i);
      return leaveShop(run);
    }
    case 'rest':
      return run.hp / run.maxHp < (run.floor >= 13 ? 0.85 : 0.62)
        ? restChoice(run, 'heal')
        : restChoice(run, 'upgrade');
    case 'event': {
      // Prefer healing when hurt, relics/cards otherwise, avoid curses.
      let best = 0;
      let bestScore = -Infinity;
      run.event.choices.forEach((choice, i) => {
        const fx = choice.fx;
        let score = 0;
        if (fx.heal) score += Math.min(fx.heal, run.maxHp - run.hp) * 1.2;
        if (fx.relic) score += 18;
        if (fx.rareCard) score += 14;
        if (fx.card) score += 8;
        if (fx.gold) score += fx.gold * 0.12;
        if (fx.curse) score -= 16;
        if (fx.hp) score += fx.hp * 1.1;
        if (fx.potion) score += 6;
        if (fx.upgradeRandom) score += 9;
        if (fx.removeRandom) score += 5;
        if (fx.maxHp) score += fx.maxHp * 1.4;
        if (score > bestScore) { bestScore = score; best = i; }
      });
      return eventChoice(run, best);
    }
    case 'treasure': return takeTreasure(run);
    default: return false; // victory / defeat
  }
}

/** Compact state summary for tests and the status line. */
export function snapshot(run) {
  return {
    screen: run.screen,
    floor: run.floor,
    hp: run.hp,
    maxHp: run.maxHp,
    gold: run.gold,
    deckSize: run.deck.length,
    relics: [...run.relics],
    potions: [...run.potions],
    hand: run.combat ? run.combat.hand.length : 0,
    energy: run.combat ? run.combat.energy : 0,
    enemies: run.combat
      ? run.combat.enemies.map((e) => ({ name: e.name, hp: e.hp, intent: intentText(e) }))
      : [],
    incoming: incomingDamage(run),
  };
}
