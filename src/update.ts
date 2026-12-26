// The button "Update ready". A page that stays open, or that a phone brings back from the background, keeps running the code it
// started with. So this looks on the website now and then whether there is a newer version, gets it, and offers it with a
// button. It never loads the page again by itself: somebody may be in the middle of a roll.
import { VERSION } from './version.ts';

/** The file that says which version is on the website. */
const FILE = 'dist/version.js';
/** The name of the copy of the page's files for use without a connection (as in site/sw.js). */
const COPY = 'polydice-goblin';
/** How often to look while the page is open, and how long to leave it at least when somebody keeps coming back to the page (milliseconds). */
const EVERY = 30 * 60_000;
const REST = 60_000;

/** Reads the version from the text of that file. Null when it's something else, such as the sign-in page of a hotel's wifi. */
export const readVersion = (text: string) => /VERSION = ["']([0-9a-f]{12})["']/.exec(text)?.[1] ?? null;

/** Gets a file straight from the website: "no-store" passes by every saved copy (site/sw.js leaves such a request alone too). Gives an error when that fails. */
async function fresh(url: string) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

/**
 * Gets the page, its styles and its code, and saves them over the copy in this browser. Then the new version also opens when the
 * connection is slow or gone. They are only saved once all of them are there, so old and new don't get mixed. (Pictures and
 * fonts follow by themselves when the page needs them.)
 */
async function getNew() {
  if (!('caches' in window)) return; // (only on https addresses and localhost)
  const copy = await caches.open(COPY);
  const urls = (await copy.keys()).map((r) => r.url).filter((url) => /(\/|\.css|\.js)$/.test(url));
  const files = await Promise.all(urls.map(fresh));
  await Promise.all(files.map((res, i) => copy.put(urls[i]!, res)));
}

/** Starts looking for a newer version: when somebody comes back to the page, and every half hour while it's open. The button goes in `el`, which fills the page. */
export function watchForUpdate(el: HTMLElement) {
  const box = document.createElement('div');
  box.className = 'update';
  box.setAttribute('role', 'status'); // (a screen reader says it when something appears in here)
  el.append(box);
  let last = Date.now(); // when it looked (the page itself was only just loaded)
  let done = false;

  /** Shows the button. A press loads the page again, which then is the new version. */
  const offer = () => {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = 'Load the new version. Your dice, looks and rolls stay.';
    button.textContent = 'Update ready';
    button.onclick = () => {
      button.textContent = 'Updating\u2026';
      button.disabled = true;
      location.reload();
    };
    box.append(button);
  };
  /** Looks whether the website has another version than this page. Without a connection it just tries again later. */
  const look = async () => {
    if (done || document.hidden || Date.now() - last < REST) return;
    last = Date.now();
    try {
      const version = readVersion(await (await fresh(FILE)).text());
      if (!version || version === VERSION) return;
      await getNew();
      if (done) return; // (another look was quicker)
      done = true;
      offer();
    } catch { /* (no connection, or the website is just being changed) */ }
  };

  document.addEventListener('visibilitychange', () => void look());
  setInterval(() => void look(), EVERY);
}
