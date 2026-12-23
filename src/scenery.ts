// The scenery: a button in the upper right corner with a choice of backgrounds. "Firelight" is the dark
// game table that styles.css draws. The others are pictures in site/scenery, made by
// scripts/make-sceneries.mjs, which are only downloaded when somebody chooses them. The choice is
// remembered in this browser. The dice sound different on each kind of ground.
import type { KnockId } from './knock.js';
import { escapeCloses } from './panels.ts';

/** The sceneries to choose from. The first one has no picture of its own: it's the page as it always was. `edge` is the average colour along the top of the picture, for an iPhone's status bar. `knock` is what dice sound like on it (src/knock.ts). */
export const SCENERIES = [
  { id: 'default', name: 'Firelight', edge: '#190f27', knock: 'cloth' },
  { id: 'map', name: 'Map', edge: '#906033', knock: 'cloth' },
  { id: 'forest', name: 'Forest', edge: '#154031', knock: 'grass' },
  { id: 'town', name: 'Town', edge: '#34202d', knock: 'soil' },
  { id: 'dungeon', name: 'Dungeon', edge: '#1d1819', knock: 'stone' },
  { id: 'temple', name: 'Temple', edge: '#312b24', knock: 'stone' },
  { id: 'table', name: 'Table', edge: '#322117', knock: 'wood' },
  { id: 'tavern', name: 'Tavern', edge: '#22120c', knock: 'wood' },
] as const satisfies { id: string; name: string; edge: string; knock: KnockId }[];
/** The name a scenery is saved and filed under. */
export type SceneryId = (typeof SCENERIES)[number]['id'];

/** What dice sound like in a scenery. */
export const knockOf = (id: SceneryId): KnockId => SCENERIES.find((s) => s.id === id)!.knock;

/** Where the choice is kept in this browser. */
const SCENERY_KEY = 'polydice-goblin.scenery';

/** Reads a saved scenery; the default when there is none or it doesn't exist (any more). */
export const readScenery = (saved: string | null): SceneryId => SCENERIES.find((s) => s.id === saved)?.id ?? 'default';

/** The pages where all sceneries fit on one row above the card (styles.css has the same width). There the choice stays open, to try a few. */
const ROOMY = '(min-width: 1240px)';

/** The screens that get the 4K picture: at least about 3600 pixels wide, whether the page counts them one by one or two or more at a time (display scaling). Phones and laptops never do, because it's a bigger download. */
const HUGE = '(min-width: 3600px), (min-width: 2400px) and (min-resolution: 1.5dppx), (min-width: 1800px) and (min-resolution: 2dppx), (min-width: 1200px) and (min-resolution: 3dppx)';

/** The file with a scenery's picture: `wide` for computers, `huge` for 4K screens, `tall` for phones, `small` for its button. */
export const sceneryPicture = (id: SceneryId, kind: 'wide' | 'huge' | 'tall' | 'small') => `scenery/${id}-${kind}.webp`;

/** Puts the button and its choices in `el`, which fills the page, and the chosen scenery in `room`, the background behind it. `shows` is called with its name each time another one shows. */
export function makeScenery(el: HTMLElement, room: HTMLElement, shows: (id: SceneryId) => void) {
  const box = document.createElement('div');
  box.className = 'scenery';
  box.innerHTML = `
    <button type="button" class="scenery-open" aria-expanded="false" aria-controls="scenery-list">Scenery</button>
    <div id="scenery-list" role="group" aria-label="Scenery" hidden>${SCENERIES.map((s) => `
      <button type="button" data-scenery="${s.id}"><img alt="" draggable="false" width="96" height="60"><span>${s.name}</span></button>`).join('')}
      <p role="status" hidden></p></div>`;
  el.insertBefore(box, el.querySelector('.help')); // (beside the question mark and the eye, also for the Tab key)
  const open = box.querySelector<HTMLButtonElement>('.scenery-open')!;
  const panel = box.querySelector<HTMLElement>('#scenery-list')!;
  const problem = box.querySelector('p')!;
  let chosen: SceneryId = 'default';
  let started = false; // the scenery of last time was asked for

  /** Marks the chosen scenery. */
  const mark = () => {
    for (const b of panel.querySelectorAll<HTMLElement>('[data-scenery]')) b.setAttribute('aria-pressed', String(b.dataset.scenery === chosen));
  };

  /** Lets the rest fit the scenery that shows now: the sound of the dice (in table.ts), and the colour of an iPhone's status bar (.top-edge in styles.css says how). */
  const fit = (id: SceneryId) => {
    const { edge } = SCENERIES.find((s) => s.id === id)!;
    document.documentElement.style.setProperty('--top-edge', edge);
    shows(id);
  };

  /** Closes the choice for the Escape key. */
  const escape = () => {
    if (panel.contains(document.activeElement)) open.focus();
    toggle(false);
  };
  /** Opens or closes the choice. Its little pictures are loaded the first time. */
  const toggle = (on: boolean) => {
    panel.hidden = !on;
    problem.hidden = true;
    escapeCloses(escape, on);
    open.setAttribute('aria-expanded', String(on));
    if (on) for (const b of panel.querySelectorAll<HTMLElement>('[data-scenery]')) b.querySelector('img')!.src = sceneryPicture(b.dataset.scenery as SceneryId, 'small');
  };

  /**
   * Shows a scenery. The new picture is loaded completely first and then fades in over the old one, so the
   * page is never empty in between. When it can't load (no connection), everything stays as it was.
   * `<picture>` lets the browser take the first file that fits: the tall one on an upright screen (also when a phone is
   * turned later), the huge one on a 4K screen, and else the wide one.
   */
  async function show(id: SceneryId) {
    if (id === chosen && started) return;
    started = true;
    const before = chosen;
    chosen = id;
    mark();
    problem.hidden = true;
    const old = [...room.children];
    if (id === 'default') {
      for (const x of old) leave(x);
      fit(id);
      return;
    }
    const picture = document.createElement('picture');
    picture.innerHTML = `<source media="(orientation: portrait)" srcset="${sceneryPicture(id, 'tall')}"><source media="${HUGE}" srcset="${sceneryPicture(id, 'huge')}"><img src="${sceneryPicture(id, 'wide')}" alt="">`;
    try { await picture.querySelector('img')!.decode(); } catch {
      if (chosen !== id) return;
      chosen = before;
      mark();
      problem.textContent = 'This scenery couldn\u2019t load. Are you online?';
      problem.hidden = false;
      return;
    }
    if (chosen !== id) return; // (another one was chosen while this one loaded)
    room.append(picture);
    fit(id);
    for (const x of old) leave(x, 700); // (once the new one covers it)
  }

  /** Takes an old picture away: at once under a new one that has faded in (`later`, in milliseconds), or by fading out itself. */
  function leave(x: Element, later = 0) {
    if (!later) x.classList.add('gone');
    setTimeout(() => x.remove(), later || 600);
  }

  box.onclick = (e) => {
    const button = (e.target as HTMLElement).closest('button');
    const id = button?.dataset.scenery;
    if (button === open) toggle(panel.hidden !== false);
    else if (id) void show(readScenery(id)).then(() => {
      localStorage.setItem(SCENERY_KEY, chosen);
      // (On a page with little room the choice covers the dice or the result. It stays open when the picture couldn't load.)
      if (!matchMedia(ROOMY).matches && chosen === id && !panel.hidden) escape();
    });
    if (e.detail) (document.activeElement as HTMLElement | null)?.blur?.(); // (a real click: so space and Enter roll again)
  };
  // The choice covers part of the table, so a press beside it closes it.
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !box.contains(e.target as Node)) toggle(false); });

  mark();
  void show(readScenery(localStorage.getItem(SCENERY_KEY)));
}
