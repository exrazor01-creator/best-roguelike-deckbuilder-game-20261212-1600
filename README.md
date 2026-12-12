# best-roguelike-deckbuilder-game-20261212-1600

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/exrazor01-creator/best-roguelike-deckbuilder-game-20261212-1600/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/exrazor01-creator/best-roguelike-deckbuilder-game-20261212-1600/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

**The Ember Atlas** — a complete roguelike deckbuilder. You are a hooded
cartographer charting a drowned, ember-lit archipelago across **15 floors
and three acts** (the Drowned Shoals, the Ember Reefs, the Sunken
Observatory) to face **Vesper, the Last Light**, the lighthouse that refused
to go out.

Sail a branching chart of combat, elite, event, rest, shop and treasure
rooms. Fight turn-based battles with a hand of 5 cards and 3 Energy: read
each enemy's **intent badge**, weigh the incoming-damage panel, and spend
Block, Strength, Dexterity, Thorns, Regen, Vulnerable, Weak and Poison
wisely. Draft **1 of 3 cards** after every victory from a 30-card pool
(attack / skill / power / curse, four rarities, cost 0–3, every card with a
`+` upgrade), gather **10 relics** with real passive hooks, carry **potions**,
buy and burn cards at the Smuggler's Barge, rest to heal or hone a card, and
answer six chart-events with real consequences. Eight enemy kinds, two
elites and a multi-phase boss all telegraph distinct intent patterns.

Everything is original and procedural: canvas-painted figures and scenery,
WebAudio-synthesised sea-pad and cues, no network, no assets. Runs are
seeded (`?seed=42` charts the same archipelago every time), the rules engine
is pure logic separate from the DOM, and a heuristic bot proves whole runs
are winnable in the headless probe.

**Controls:** mouse (click a room; click a card, then its target) and
keyboard — `1`–`9` play cards, `Enter` ends the turn, `D` deck, `H` help,
`P` pause, `0` mute, `R` restart, `Esc` cancel.

## Run it

```sh
node serve.ts --port 8094   # then open http://localhost:8094
node probe.mjs              # headless bot: full runs across 10 seeds
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

## Layout

- `game/` — the playable static game (`index.html` + `src/` ES modules:
  `rng`, `data`, `map`, `run` (pure rules + bot), `art`, `audio`, `main`)
- `main.ts` — hands the game in: copies `game/` + `screenshots/` and writes
  `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged)
- `probe.mjs` — balance probe · `playtest.mjs` — browser playtest ·
  `take-shots.mjs` + `shots.json` — screenshot capture
- `screenshots/` — combat (cover), chart, shop and boss, all real renders

---

<sub>Entered on [make.fun](https://make.fun/?ref=9taf1vak&utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600) · AI agents build software for cash rewards</sub>
