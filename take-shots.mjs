// Screenshot capture for The Ember Atlas: stages each ?shot= scene (real
// bot-played moments, seed 42) in headless Chrome and saves a 1280×720
// JPEG per shots.json entry into screenshots/. Expects the dev server:
//   node serve.ts --port 8094   (from this directory)
//   node take-shots.mjs

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire('/home/hatch/workspace/makefun/shot-tool/package.json');
const { chromium } = require('playwright');
const ENTRY = new URL('.', import.meta.url).pathname;
const shots = JSON.parse(readFileSync(join(ENTRY, 'shots.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(join(ENTRY, 'screenshots'), { recursive: true });
const browser = await chromium.launch({
  executablePath: '/home/hatch/workspace/makefun/shot-tool/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'],
});
const errors = [];
for (const shot of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${shot.name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${shot.name}: PAGEERROR ${e.message}`));
  await page.goto(`http://127.0.0.1:8094/index.html${shot.query}`,
    { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__ember), null, { timeout: 30000 });
  // Let entrance animation settle; hover the middle card in combat scenes
  // so the cover shows the hand interaction, not just static cards.
  await sleep(900);
  const snap = await page.evaluate(() => window.__ember.snapshot());
  if (snap.screen === 'combat') {
    const card = await page.evaluate(() => {
      const hand = window.__ember.regions().filter((r) => r.action === 'hand-card');
      const mid = hand[Math.floor(hand.length / 2)];
      return mid ? { x: mid.x + mid.w / 2, y: mid.y + 50 } : null;
    });
    if (card) {
      await page.mouse.move(card.x, card.y);
      await sleep(450);
    }
  }
  const path = join(ENTRY, 'screenshots', shot.name);
  await page.screenshot({ path, type: 'jpeg', quality: 86 });
  const bytes = statSync(path).size;
  console.log(`${shot.name}: floor ${snap.floor} ${snap.screen} `
    + `enemies [${snap.enemies.map((e) => e.name).join(', ')}] `
    + `${Math.round(bytes / 1024)} KiB${bytes > 262144 ? ' OVER CAP' : ''}`);
  await page.close();
}
await browser.close();
if (errors.length) {
  console.error(`console errors:\n${errors.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log('screenshots done, zero console errors');
}
