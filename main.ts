// Dune Circuit GP — make.fun hand-in. Copies game/ and screenshots/ next to
// this file into the output directory, then writes the dossier that the
// scorer recomputes from those copies. Run: node main.ts

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  const dossier = buildDossier(outDir, CAPS);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log('dossier.json written to ' + outDir + ' (' + dossier.length + ' bytes)');
}

try {
  handIn();
} catch (err) {
  if (err instanceof DossierError) {
    console.error('REFUSED — no dossier written.');
    console.error('Reason: ' + err.message);
    if (err.limit) console.error('Limit hit: ' + err.limit);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
