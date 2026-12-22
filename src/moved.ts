// This page used to have another name, and the browser saved everything under that name. This file brings what
// somebody saved back then along to the new one, so nobody loses their dice, looks, scenery or recent rolls.
// (The page also got a new address with the new name, but on the same website, and a browser keeps these things
// per website. That's why the page can still reach them.)

/** What the names of everything saved start with: before, and now. */
const BEFORE = 'dice-play.';
const NOW = 'polydice-goblin.';
/** The name of the old copy of the page's files, for use without a connection. */
const OLD_COPY = 'dice-play';

/** Saves everything that has an old name under its new name, and removes the old one. Something already saved under the new name is newer, so that stays. Runs before anything is read; when there is nothing old, it does nothing. */
export function bringSavedAlong(storage: Storage) {
  // (The names are listed first: removing one while counting through them would skip the next.)
  const names = Array.from({ length: storage.length }, (_, i) => storage.key(i)!);
  for (const old of names.filter((name) => name.startsWith(BEFORE))) {
    const name = NOW + old.slice(BEFORE.length);
    if (storage.getItem(name) === null) storage.setItem(name, storage.getItem(old)!);
    storage.removeItem(old);
  }
}

/** Throws away the old copy of the page's files, which would only take up room. Call this once the new copy is complete. */
export const dropOldCopy = () => caches.delete(OLD_COPY);
