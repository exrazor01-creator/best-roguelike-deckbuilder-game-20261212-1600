// The Ember Atlas — entry program (Node 22, standard library only).
//
// The game itself is the static site in game/ (index.html plus ES modules,
// no build step, no network). This program hands it in: it copies game/ and
// screenshots/ beside this file into the output directory and writes
// dossier.json there with the vendored make.fun library, so the judge reads
// the same summary the kit's caps describe.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally with: node serve.ts --port 8094

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The competition's dossier caps: a 160 KiB text budget for the source
// outline, at most 4 screenshots of 256 KiB, and generous game-tree limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Preflight: fail with a readable message here rather than deep inside the
// dossier builder when the entry tree is incomplete (a fresh clone without
// screenshots, say). The grader keeps a run's output from us, so the local
// run is where these mistakes have to surface.
const required = [
  ['game/index.html', 'the playable page'],
  ['game/src/main.js', 'the game entry module'],
  ['screenshots', 'the screenshot directory'],
] as const;
const missing = required.filter(([rel]) => !existsSync(join(here, rel)));
if (missing.length > 0) {
  for (const [rel, what] of missing) {
    console.error(`main.ts: missing ${rel} (${what}) — entry tree is incomplete`);
  }
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  // The cap binds the dossier's text (the source outline), not the whole
  // file — the screenshots ride along as base64 and would swamp the count.
  const parsed = JSON.parse(Buffer.from(dossier).toString('utf8')) as {
    text?: string; images?: unknown[];
  };
  const textBytes = Buffer.byteLength(parsed.text ?? '');
  console.log(
    `The Ember Atlas: dossier.json written (text ${textBytes} bytes, `
    + `${caps.text_max_bytes - textBytes} under the ${caps.text_max_bytes}-byte cap; `
    + `${parsed.images?.length ?? 0} screenshots)`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier refused: ${err.message}`);
    console.error('main.ts: shrink the source outline or screenshots and re-run locally.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
