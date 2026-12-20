// Sunfall Skies — make.fun entry point (Node 22+, standard library only).
//
// The game is the game/ folder beside this file: plain static files a
// desktop browser loads offline (game/index.html plus its ES modules and a
// vendored three.min.js; zero network requests at runtime). Running this
// program copies game/ and screenshots/ to /output and writes
// /output/dossier.json with the vendored make.fun library — the summary the
// judge reads. The output is deterministic: same directory, same bytes.
//
// Play locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots')))
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots
// or one over 256 KiB; more than 993 entries in game/, 48 MiB of game
// files, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Sunfall Skies: game/, screenshots/ and dossier.json written to', out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // The grader keeps a run's output from you, so read refusals locally:
  // run with MAKEFUN_OUTPUT_DIR set and fix whatever the cap names.
  console.error('dossier refused:', err.message, err.limit ? `(cap: ${err.limit})` : '');
  process.exitCode = 1;
}
