// Gives the finished website its version, so a page that is still open can tell that there is a newer one (src/update.ts).
// Runs after the TypeScript compiler, in `npm run build` and `npm start`. The version is a fingerprint of all files in
// `site`: it only changes when something on the page does, not when only the README or a test is different.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../site', import.meta.url));
/** The compiled src/version.ts, which gets the version. It can't be part of its own fingerprint. */
const FILE = join('dist', 'version.js');

/** The fingerprint of every file in a folder: the start of a SHA-256 sum over their names and contents, always in the same order. */
function fingerprint(folder) {
  const sum = createHash('sha256');
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(folder.length + 1));
  for (const file of files.filter((f) => f !== FILE).sort()) sum.update(`${file}\0`).update(readFileSync(join(folder, file))).update('\0');
  return sum.digest('hex').slice(0, 12);
}

const version = fingerprint(SITE);
writeFileSync(join(SITE, FILE), `// Written by scripts/stamp.mjs.\nexport const VERSION = '${version}';\n`);
console.log(`This is version ${version}`);
