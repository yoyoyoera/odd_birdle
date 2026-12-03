import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// build-pages.js lists the files a build copies. A module the page imports but the list lacks makes the whole page stop at
// load (a blank or half menu), so every relative import of every listed script must itself be in the list.
test('every module the page imports is copied by the build', () => {
  const build = readFileSync(new URL('../build-pages.js', import.meta.url), 'utf8');
  const portalBuild = readFileSync(new URL('../scripts/build-portal.mjs', import.meta.url), 'utf8');
  const listed = new Set([...build.split('await Promise.all([')[1].split('])')[0].matchAll(/'([^']+)'/g)].map(match => match[1]));
  const missing = [];
  for (const file of listed) {
    if (!file.endsWith('.js')) continue;
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    for (const match of source.matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([^'"]+\.js)['"]/g)) {
      // The app shell and the card motifs are copied by their own lines of the build.
      if (match[1] === 'app-shell.js' || match[1].startsWith('card-motifs/')) continue;
      // The sound player only imports the recordings on demand. The app build generates them when the shop is enabled.
      if (file === 'sound.js' && match[1] === 'sound-skin-samples.js' &&
          portalBuild.includes("writeFileSync(new URL('sound-skin-samples.js', out)")) continue;
      if (!listed.has(match[1])) missing.push(`${file} -> ${match[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});
