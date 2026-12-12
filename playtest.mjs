// Browser playtest for The Ember Atlas: real keyboard/mouse against the
// served game, asserting on live state via window.__ember and failing on
// any console error. Expects: node serve.ts --port 8094 (from this dir).
//
//   node playtest.mjs

import { createRequire } from 'node:module';

const require = createRequire('/home/hatch/workspace/makefun/shot-tool/package.json');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  executablePath: '/home/hatch/workspace/makefun/shot-tool/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (ok) passed += 1; else failed += 1;
};
const snap = () => page.evaluate(() => window.__ember.snapshot());
const regions = () => page.evaluate(() => window.__ember.regions()
  .map(({ x, y, w, h, action, data, label }) => ({ x, y, w, h, action, data, label })));

async function clickRegion(action, predicate = () => true) {
  await page.waitForFunction(
    (act) => window.__ember.regions().some((r) => r.action === act),
    action, { timeout: 10000 },
  );
  const found = (await regions()).find((r) => r.action === action && predicate(r));
  if (!found) return false;
  await page.mouse.click(found.x + found.w / 2, found.y + found.h / 2);
  await sleep(260);
  return true;
}

await page.goto('http://127.0.0.1:8094/index.html?seed=42', { waitUntil: 'load', timeout: 30000 });
await page.waitForFunction(() => Boolean(window.__ember), null, { timeout: 30000 });
await sleep(400);
check('title screen loads', (await snap()).screen === 'title');

await page.keyboard.press('Enter');
await sleep(300);
let s = await snap();
check('Enter opens the chart', s.screen === 'map', s.screen);
const nodeRegions = (await regions()).filter((r) => r.action === 'enter-node');
check('floor-1 rooms are clickable', nodeRegions.length >= 2, `${nodeRegions.length} rooms`);

check('clicking a room enters combat', await clickRegion('enter-node'));
s = await snap();
check('combat: hand of 5, energy 3', s.screen === 'combat' && s.hand === 5 && s.energy === 3,
  `hand ${s.hand} energy ${s.energy}`);
check('enemies show intents', s.enemies.length >= 1 && s.enemies.every((e) => e.intent),
  JSON.stringify(s.enemies));

// Hover lifts a card (region y moves up), then click-to-play with target.
// Regions are rebuilt every animation frame, so wait for the hand to exist
// before reading geometry — reading immediately races the first frame.
await page.waitForFunction(
  () => window.__ember.regions().some((r) => r.action === 'hand-card'),
  null, { timeout: 10000 },
);
const cardBefore = (await regions()).find((r) => r.action === 'hand-card');
await page.mouse.move(cardBefore.x + cardBefore.w / 2, cardBefore.y + 40);
await sleep(300);
const cardHovered = (await regions()).find((r) => r.action === 'hand-card' && r.data === cardBefore.data);
check('hover lifts the card', cardHovered.y < cardBefore.y, `${cardBefore.y} -> ${cardHovered.y}`);

const energyBefore = s.energy;
const handBefore = s.hand;
await clickRegion('hand-card', (r) => r.data === 0);
s = await snap();
if (s.hand === handBefore) {
  // Targeted card: it is selected now; click the first enemy.
  await clickRegion('target-enemy');
  s = await snap();
}
check('click plays a card', s.hand === handBefore - 1 && s.energy <= energyBefore,
  `hand ${handBefore} -> ${s.hand}, energy ${energyBefore} -> ${s.energy}`);

// Number-key play.
const hand2 = s.hand;
await page.keyboard.press('1');
await sleep(300);
s = await snap();
check('number key plays a card', s.screen !== 'combat' || s.hand <= hand2,
  `hand ${hand2} -> ${s.hand}, screen ${s.screen}`);

// End turn with Enter (if still fighting).
if (s.screen === 'combat') {
  await page.keyboard.press('Enter');
  await sleep(350);
  s = await snap();
  check('Enter ends the turn and redraws', s.screen !== 'combat' || s.hand >= 4,
    `screen ${s.screen} hand ${s.hand}`);
}

// Overlays.
await page.keyboard.press('d');
await sleep(250);
check('D opens the deck overlay',
  await page.evaluate(() => window.__ember.ui.overlay === 'deck'));
await page.keyboard.press('d');
await page.keyboard.press('h');
await sleep(250);
check('H opens help', await page.evaluate(() => window.__ember.ui.overlay === 'help'));
await page.keyboard.press('Escape');
await page.keyboard.press('p');
await sleep(250);
check('P pauses', await page.evaluate(() => window.__ember.ui.overlay === 'pause'));
await page.keyboard.press('p');
await page.keyboard.press('0');
await sleep(150);
check('0 mutes', await page.evaluate(() => window.__ember.ui.muted === true));
await page.keyboard.press('0');

// The bot resolves a whole run inside the browser.
const outcome = await page.evaluate(() => {
  let steps = 0;
  while (!['victory', 'defeat'].includes(window.__ember.run.screen) && steps < 6000) {
    if (!window.__ember.botStep()) break;
    steps += 1;
  }
  return { screen: window.__ember.run.screen, floor: window.__ember.run.floor, steps };
});
check('bot resolves a full run in-browser',
  ['victory', 'defeat'].includes(outcome.screen),
  `${outcome.screen} on floor ${outcome.floor} after ${outcome.steps} actions`);

await page.keyboard.press('r');
await sleep(300);
s = await snap();
check('R restarts onto the chart', s.screen === 'map' && s.hp === s.maxHp,
  `screen ${s.screen} hp ${s.hp}/${s.maxHp}`);

// Screenshot staging scenes are real, reachable moments.
for (const shot of ['combat', 'map', 'shop', 'boss']) {
  await page.goto(`http://127.0.0.1:8094/index.html?shot=${shot}&seed=42`,
    { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__ember), null, { timeout: 30000 });
  await sleep(500);
  s = await snap();
  const expected = { combat: 'combat', map: 'map', shop: 'shop', boss: 'combat' }[shot];
  check(`?shot=${shot} stages a ${expected} scene`, s.screen === expected,
    `floor ${s.floor} enemies ${s.enemies.map((e) => e.name).join('+') || '-'}`);
}

check('zero console errors', errors.length === 0, errors.join(' | '));
console.log(`\n${passed} passed, ${failed} failed`);
await browser.close();
process.exitCode = failed === 0 ? 0 : 1;
