// The page: puts the dice on the table and the scenery behind it, listens to the keys, and keeps the page's files in this
// browser so the dice also work without a connection (see also site/sw.js).
import { DICE_TYPES } from './diceset.js';
import { DESIGNS } from './draw.js';
import { bringSavedAlong, dropOldCopy } from './moved.js';
import { makeScenery, SCENERIES, sceneryPicture } from './scenery.js';
import { diePicture, makeTable } from './table.js';
import { watchForUpdate } from './update.js';

bringSavedAlong(localStorage); // (first of all: the lines below read what was saved)
const el = document.getElementById('table')!;
const table = makeTable(el);
table.lay();
makeScenery(el, document.querySelector<HTMLElement>('.room')!, table.scenery);
watchForUpdate(el);

// The keys: D, space or Enter rolls, Shift + D opens the choice of dice. (On a button, space and Enter press that, and where a name is typed they are just letters.)
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.('a, input')) return;
  const key = e.key.toLowerCase();
  if (key !== 'd' && (e.target as Element).closest?.('button')) return; // (space and Enter press that button)
  if (key === 'd' && e.shiftKey) table.choose();
  else if (key === 'd' || key === ' ' || key === 'enter') { e.preventDefault(); table.roll(); }
});

/** Starts the service worker, and saves every file the page may need. The code, styles and fonts are the ones it loaded just now; of the dice's pictures only a few have been needed so far. The big pictures of the sceneries are left out: each one is saved when it's chosen (by site/sw.js). */
async function keepForOffline() {
  if (!('serviceWorker' in navigator)) return; // (only on https addresses and localhost)
  await navigator.serviceWorker.register('sw.js');
  const cache = await caches.open('polydice-goblin');
  const loaded = performance.getEntriesByType('resource').map((e) => e.name).filter((url) => url.startsWith(location.origin));
  const pictures = DESIGNS.flatMap((d) => DICE_TYPES.map((t) => diePicture(d.id, t.type)));
  const small = SCENERIES.map((s) => sceneryPicture(s.id, 'small'));
  for (const url of new Set(['./', ...loaded, ...pictures, ...small].map((f) => new URL(f, location.href).href))) {
    if (!(await cache.match(url))) await cache.add(url);
  }
  await dropOldCopy();
}
window.addEventListener('load', () => { document.fonts.ready.then(keepForOffline).catch((err) => console.warn(err)); });
