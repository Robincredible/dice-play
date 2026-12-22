// The scenery: a button in the upper right corner with a choice of backgrounds. "Default" is the dark
// game table that styles.css draws. The others are pictures in site/scenery, made by
// scripts/make-sceneries.mjs, which are only downloaded when somebody chooses them. The choice is
// remembered in this browser.

/** The sceneries to choose from. The first one has no picture of its own: it's the page as it always was. `edge` is the average colour along the top of the picture, for an iPhone's status bar. */
export const SCENERIES = [
  { id: 'default', name: 'Default', edge: '#190f27' },
  { id: 'map', name: 'Map', edge: '#906033' },
  { id: 'forest', name: 'Forest', edge: '#154031' },
  { id: 'town', name: 'Town', edge: '#34202d' },
  { id: 'dungeon', name: 'Dungeon', edge: '#1d1819' },
  { id: 'temple', name: 'Temple', edge: '#312b24' },
  { id: 'table', name: 'Table', edge: '#322117' },
  { id: 'tavern', name: 'Tavern', edge: '#22120c' },
] as const;
/** The name a scenery is saved and filed under. */
export type SceneryId = (typeof SCENERIES)[number]['id'];

/** Where the choice is kept in this browser. */
const SCENERY_KEY = 'polydice-goblin.scenery';

/** Reads a saved scenery; the default when there is none or it doesn't exist (any more). */
export const readScenery = (saved: string | null): SceneryId => SCENERIES.find((s) => s.id === saved)?.id ?? 'default';

/** The screens that get the 4K picture: at least about 3600 pixels wide, whether the page counts them one by one or two or more at a time (display scaling). Phones and laptops never do, because it's a bigger download. */
const HUGE = '(min-width: 3600px), (min-width: 2400px) and (min-resolution: 1.5dppx), (min-width: 1800px) and (min-resolution: 2dppx), (min-width: 1200px) and (min-resolution: 3dppx)';

/** The file with a scenery's picture: `wide` for computers, `huge` for 4K screens, `tall` for phones, `small` for its button. */
export const sceneryPicture = (id: SceneryId, kind: 'wide' | 'huge' | 'tall' | 'small') => `scenery/${id}-${kind}.webp`;

/** Puts the button and its choices in `el`, which fills the page, and the chosen scenery in `room`, the background behind it. */
export function makeScenery(el: HTMLElement, room: HTMLElement) {
  const box = document.createElement('div');
  box.className = 'scenery';
  box.innerHTML = `
    <button type="button" class="scenery-open" aria-expanded="false" aria-controls="scenery-list">Scenery</button>
    <div id="scenery-list" role="group" aria-label="Scenery" hidden>${SCENERIES.map((s) => `
      <button type="button" data-scenery="${s.id}"><img alt="" draggable="false" width="96" height="60"><span>${s.name}</span></button>`).join('')}
      <p role="status" hidden></p></div>`;
  el.append(box);
  const open = box.querySelector<HTMLButtonElement>('.scenery-open')!;
  const panel = box.querySelector<HTMLElement>('#scenery-list')!;
  const problem = box.querySelector('p')!;
  let chosen: SceneryId = 'default';

  /** Marks the chosen scenery. */
  const mark = () => {
    for (const b of panel.querySelectorAll<HTMLElement>('[data-scenery]')) b.setAttribute('aria-pressed', String(b.dataset.scenery === chosen));
  };

  /** Gives an iPhone's status bar the colour of the scenery below it (.top-edge in styles.css says how). */
  const colourEdge = (id: SceneryId) => document.documentElement.style.setProperty('--top-edge', SCENERIES.find((s) => s.id === id)!.edge);

  /** Opens or closes the choice. Its little pictures are loaded the first time. */
  const toggle = (on: boolean) => {
    panel.hidden = !on;
    problem.hidden = true;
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
    const before = chosen;
    chosen = id;
    mark();
    problem.hidden = true;
    const old = [...room.children];
    if (id === 'default') {
      for (const x of old) leave(x);
      colourEdge(id);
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
    colourEdge(id);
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
    else if (id && id !== chosen) void show(readScenery(id)).then(() => localStorage.setItem(SCENERY_KEY, chosen));
    if (e.detail) (document.activeElement as HTMLElement | null)?.blur?.(); // (a real click: so space and Enter roll again)
  };
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || panel.hidden) return;
    if (panel.contains(document.activeElement)) open.focus();
    toggle(false);
  });
  // The choice covers part of the table, so a press beside it closes it.
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !box.contains(e.target as Node)) toggle(false); });

  mark();
  void show(readScenery(localStorage.getItem(SCENERY_KEY)));
}
