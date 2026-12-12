// Browser shell for The Ember Atlas: input, animation and screen flow.
//
// All rules live in run.js (pure, probe-tested); all drawing lives in
// art.js, which hands back click regions each frame. This module translates
// mouse/keyboard into rule calls, turns run.fx cues into floating text and
// screen shake, and stages the screenshot scenes (?shot=…) by letting the
// bot play real runs to real moments — never by faking state.

import { H, W, render } from './art.js';
import { playCue, toggleMute, unlockAudio } from './audio.js';
import { POTION_BY_ID, RELIC_BY_ID } from './data.js';
import {
  botStep, buyShopItem, canPlay, chooseReward, createRun, endTurn,
  enterNode, eventChoice, leaveShop, needsTarget, playCard, restChoice,
  skipReward, snapshot, startRun, takeTreasure, usePotion,
} from './run.js';

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const baseSeed = seedParam === null ? Math.floor(Math.random() * 900000) + 1000
  : Number.isNaN(Number(seedParam)) ? seedParam : Number(seedParam);

let run = createRun(baseSeed);
const ui = {
  hoverIndex: null,
  hoverRegion: null,
  selectedCard: null,
  overlay: null, // 'deck' | 'help' | 'pause'
  muted: false,
  floaters: [],
  shake: 0,
  tooltip: null,
  mouse: { x: -100, y: -100 },
};
let regions = [];

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;
const statusEl = document.getElementById('status');

/** Keep the 1280×720 design centred and letterboxed in any window. */
function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
addEventListener('resize', fitCanvas);
fitCanvas();

function toDesign(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

function regionAt(x, y) {
  // Later regions were drawn on top, so search back to front.
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

/** Convert the rules engine's fx cues into floaters + shake + sound. */
function consumeFx() {
  if (!run.fx.length) return;
  const enemyCount = run.combat?.enemies.length ?? 1;
  const slots = enemyCount === 1 ? [880] : enemyCount === 2 ? [760, 1010] : [680, 880, 1080];
  let hurt = false;
  let hit = false;
  for (const cueFx of run.fx) {
    const x = cueFx.side === 'player' ? 225 : (slots[cueFx.side] ?? 880);
    ui.floaters.push({
      x: x + (Math.random() - 0.5) * 46,
      y: 300 + Math.random() * 30,
      text: cueFx.text,
      tone: cueFx.tone,
      age: 0,
    });
    if (cueFx.side === 'player' && cueFx.tone === 'hit') hurt = true;
    if (cueFx.side !== 'player' && cueFx.tone === 'hit') hit = true;
  }
  run.fx = [];
  if (hurt) { ui.shake = 1; playCue('hurt'); }
  else if (hit) { ui.shake = Math.max(ui.shake, 0.45); playCue('hit'); }
}

function announce() {
  const snap = snapshot(run);
  statusEl.textContent = `${run.screen}, floor ${snap.floor}, `
    + `HP ${snap.hp} of ${snap.maxHp}, ${snap.gold} gold. ${run.message}`;
}

function afterAction(cueName = null) {
  consumeFx();
  ui.selectedCard = null;
  if (cueName) playCue(cueName);
  if (run.screen === 'victory') playCue('victory');
  if (run.screen === 'defeat') playCue('defeat');
  announce();
}

function restart() {
  run = createRun(baseSeed);
  ui.overlay = null;
  ui.selectedCard = null;
  ui.floaters = [];
  startRun(run);
  announce();
}

function activate(region) {
  if (!region) return;
  unlockAudio();
  if (ui.overlay && region.action !== 'close-overlay') return;
  switch (region.action) {
    case 'start': startRun(run); afterAction('reward'); break;
    case 'enter-node': enterNode(run, region.data); afterAction('select'); break;
    case 'hand-card': {
      const index = region.data;
      if (!canPlay(run, index)) { playCue('select'); break; }
      const instance = run.combat.hand[index];
      if (needsTarget(instance)) {
        ui.selectedCard = ui.selectedCard === index ? null : index;
        playCue('select');
      } else {
        playCard(run, index, 0);
        afterAction('card');
      }
      break;
    }
    case 'target-enemy':
      if (ui.selectedCard !== null) {
        playCard(run, ui.selectedCard, region.data);
        afterAction('card');
      }
      break;
    case 'end-turn': endTurn(run); afterAction('turn'); break;
    case 'use-potion': usePotion(run, region.data); afterAction('gold'); break;
    case 'reward-card': chooseReward(run, region.data); afterAction('reward'); break;
    case 'skip-reward': skipReward(run); afterAction('select'); break;
    case 'shop-item':
      if (buyShopItem(run, region.data)) afterAction('gold');
      else playCue('select');
      break;
    case 'leave-shop': leaveShop(run); afterAction('select'); break;
    case 'rest-heal': restChoice(run, 'heal'); afterAction('reward'); break;
    case 'rest-upgrade': restChoice(run, 'upgrade', region.data); afterAction('reward'); break;
    case 'event-choice': eventChoice(run, region.data); afterAction('select'); break;
    case 'take-treasure': takeTreasure(run); afterAction('gold'); break;
    case 'restart': restart(); playCue('select'); break;
    case 'close-overlay': ui.overlay = null; playCue('select'); break;
    case 'inspect-relic':
    case 'inspect-potion':
      break; // tooltip only, handled on hover
    default: break;
  }
}

canvas.addEventListener('mousemove', (event) => {
  const pos = toDesign(event);
  ui.mouse = pos;
  const region = regionAt(pos.x, pos.y);
  ui.hoverRegion = region;
  ui.hoverIndex = region
    && ['hand-card', 'reward-card', 'shop-item', 'event-choice', 'rest-upgrade'].includes(region.action)
    ? region.data : null;
  canvas.style.cursor = region ? 'pointer' : 'default';
  if (region?.action === 'inspect-relic') {
    const relic = RELIC_BY_ID[region.data];
    ui.tooltip = { title: relic.name, body: relic.text, x: pos.x, y: pos.y };
  } else if (region?.action === 'inspect-potion' || region?.action === 'use-potion') {
    const potion = POTION_BY_ID[run.potions[region.data]];
    ui.tooltip = potion
      ? { title: `${potion.name} (click in combat to use)`, body: potion.text, x: pos.x, y: pos.y }
      : null;
  } else {
    ui.tooltip = null;
  }
});

canvas.addEventListener('click', (event) => {
  const pos = toDesign(event);
  activate(regionAt(pos.x, pos.y));
});

addEventListener('keydown', (event) => {
  unlockAudio();
  const key = event.key.toLowerCase();
  if (key === 'escape') {
    ui.selectedCard = null;
    ui.overlay = null;
    return;
  }
  if (key === 'd') { ui.overlay = ui.overlay === 'deck' ? null : 'deck'; return; }
  if (key === 'h') { ui.overlay = ui.overlay === 'help' ? null : 'help'; return; }
  if (key === 'p') { ui.overlay = ui.overlay === 'pause' ? null : 'pause'; return; }
  if (key === '0') { ui.muted = toggleMute(); return; }
  if (key === 'r' && run.screen !== 'title') { restart(); return; }
  if (ui.overlay) return;
  if (key === 'enter') {
    if (run.screen === 'title') { startRun(run); afterAction('reward'); }
    else if (run.screen === 'combat') { endTurn(run); afterAction('turn'); }
    return;
  }
  if (/^[1-9]$/.test(key)) {
    const index = Number(key) - 1;
    if (run.screen === 'combat' && canPlay(run, index)) {
      const instance = run.combat.hand[index];
      if (needsTarget(instance)) {
        // Number keys aim at the weakest living enemy for speed.
        let target = 0;
        let weakest = Infinity;
        run.combat.enemies.forEach((enemy, i) => {
          if (enemy.hp > 0 && enemy.hp + enemy.block < weakest) {
            weakest = enemy.hp + enemy.block;
            target = i;
          }
        });
        playCard(run, index, target);
      } else {
        playCard(run, index, 0);
      }
      afterAction('card');
    } else if (run.screen === 'event' && index < 3) {
      eventChoice(run, index);
      afterAction('select');
    } else if (run.screen === 'reward' && index < run.reward.choices.length) {
      chooseReward(run, index);
      afterAction('reward');
    }
  }
});

// ---------------------------------------------------------------------------
// Screenshot staging: let the bot play a real run to a real moment.
// ---------------------------------------------------------------------------

function stageShot(kind, seed) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const candidate = createRun(typeof seed === 'number' ? seed + attempt * 131 : seed);
    startRun(candidate);
    let steps = 0;
    while (steps < 4000
      && candidate.screen !== 'victory' && candidate.screen !== 'defeat') {
      const atCombat = candidate.screen === 'combat';
      const bossFight = atCombat && candidate.combat.enemies.some((e) => e.boss);
      // Cover scene: a late-act fight against several enemies, with a hand
      // that shows drafted cards — not five starters and a prayer.
      const draftedInHand = atCombat
        ? candidate.combat.hand.filter((c) => !['ember-strike', 'chart-guard', 'kindling'].includes(c.id)).length
        : 0;
      if (kind === 'combat' && atCombat && candidate.floor >= 9
        && candidate.combat.enemies.filter((e) => e.hp > 0).length >= 2
        && draftedInHand >= 2) return candidate;
      if (kind === 'boss' && bossFight) return candidate;
      if (kind === 'map' && candidate.screen === 'map' && candidate.floor >= 6) return candidate;
      if (kind === 'shop' && candidate.screen === 'shop' && candidate.floor >= 8) return candidate;
      if (kind === 'shop' && candidate.screen === 'map') {
        // Steer toward the barge when one is on offer.
        const shopNode = candidate.map.nodes.find(
          (n) => n.kind === 'shop' && n.floor >= 8
            && candidate.map.byId[candidate.nodeId]?.edges.includes(n.id),
        );
        if (shopNode) { enterNode(candidate, shopNode.id); return candidate; }
      }
      if (!botStep(candidate)) break;
      steps += 1;
    }
    // Fallbacks: a slightly earlier moment still beats no screenshot.
    if (kind === 'combat' && candidate.screen === 'combat') return candidate;
  }
  const fallback = createRun(seed);
  startRun(fallback);
  return fallback;
}

const shot = params.get('shot');
if (shot) {
  run = stageShot(shot, baseSeed);
  run.fx = [];
  announce();
}

// Test hooks: the playtest drives real input, then reads state from here.
window.__ember = {
  get run() { return run; },
  ui,
  regions: () => regions,
  snapshot: () => snapshot(run),
  botStep: () => { const ok = botStep(run); afterAction(); return ok; },
  restart,
};

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  ui.shake = Math.max(0, ui.shake - dt * 3.2);
  for (const floater of ui.floaters) floater.age += dt;
  ui.floaters = ui.floaters.filter((f) => f.age < 1.15);
  regions = render(ctx, run, ui, now / 1000);
  requestAnimationFrame(frame);
}
announce();
requestAnimationFrame(frame);
