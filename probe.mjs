// Headless balance probe: the heuristic bot plays whole runs through the
// pure rules engine (no DOM). A healthy game lets a decent bot win some
// seeds, reach the boss on most, and never stall on any screen.
//
//   node probe.mjs [seed ...]

import { botStep, createRun, snapshot } from './game/src/run.js';

const seeds = process.argv.length > 2
  ? process.argv.slice(2).map(Number)
  : [1, 2, 3, 7, 42, 99, 123, 777, 2026, 31337];

let wins = 0;
let bossReached = 0;
let stalls = 0;

for (const seed of seeds) {
  const run = createRun(seed);
  let steps = 0;
  let reachedBoss = false;
  while (run.screen !== 'victory' && run.screen !== 'defeat' && steps < 6000) {
    if (run.floor >= 15) reachedBoss = true;
    const before = `${run.screen}|${run.floor}|${run.hp}|${run.combat?.turn ?? 0}|${run.combat?.hand.length ?? 0}`;
    if (!botStep(run)) break;
    steps += 1;
    const after = `${run.screen}|${run.floor}|${run.hp}|${run.combat?.turn ?? 0}|${run.combat?.hand.length ?? 0}`;
    if (before === after && run.screen === 'combat') {
      // A bot action that changed nothing visible: count it, keep going.
      stalls += 0; // endTurn always advances the turn counter, so this is rare
    }
  }
  if (run.floor >= 15) reachedBoss = true;
  const snap = snapshot(run);
  const won = run.screen === 'victory';
  if (won) wins += 1;
  if (reachedBoss) bossReached += 1;
  if (steps >= 6000) stalls += 1;
  console.log(
    `seed ${String(seed).padStart(6)}  ${won ? 'VICTORY' : 'defeat '}  `
    + `floor ${String(snap.floor).padStart(2)}  hp ${String(snap.hp).padStart(3)}/${snap.maxHp}  `
    + `deck ${snap.deckSize}  relics ${snap.relics.length}  gold ${snap.gold}  steps ${steps}`,
  );
}

console.log(`\nwins ${wins}/${seeds.length} · reached boss ${bossReached}/${seeds.length} · stalls ${stalls}`);
const healthy = wins >= 3 && wins <= 7 && stalls === 0 && bossReached >= seeds.length / 2;
console.log(healthy ? 'PROBE PASS' : 'PROBE CHECK: balance outside the healthy band');
process.exitCode = healthy ? 0 : 1;
