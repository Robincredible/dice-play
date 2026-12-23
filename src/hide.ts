// The button with the eye: hides everything there is to press, so only the dice, the scenery and the result are left, and
// brings it all back. It stays in its place itself, or nobody would find the way back. Dice still roll by a tap on them, a key,
// or a shake. The choice is remembered in this browser. (What gets hidden is in styles.css, under .bare.)

/** Where it's kept that the controls are hidden. */
const HIDE_KEY = 'polydice-goblin.controls-hidden';
/** An open eye, and the line through it (styles.css leaves the line out when a press would show things). */
const EYE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/><path class="line" d="M4 20L20 4"/></svg>';

/** The button on the page. */
export interface Hide {
  /** Brings the controls back, if they are hidden. */
  show(): void;
}

/** Puts the button in `el`, which fills the page. `moved` runs when the controls go or come back: the dice then have another amount of room. */
export function makeHide(el: HTMLElement, moved: () => void): Hide {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'dice-hide';
  button.innerHTML = `${EYE}<span>Show</span>`;
  el.append(button);

  /** Hides the controls or shows them, and says on the button what the next press does. */
  const set = (hidden: boolean) => {
    el.classList.toggle('bare', hidden);
    button.title = hidden ? 'Show the controls' : 'Hide the controls';
    button.setAttribute('aria-label', button.title);
  };
  /** The same when somebody asks for it: that is remembered. */
  const choose = (hidden: boolean) => {
    set(hidden);
    if (hidden) localStorage.setItem(HIDE_KEY, 'yes');
    else localStorage.removeItem(HIDE_KEY);
    moved();
  };
  /** Whether they are hidden now. */
  const hidden = () => el.classList.contains('bare');
  set(Boolean(localStorage.getItem(HIDE_KEY)));

  button.onclick = (e) => {
    choose(!hidden());
    if (e.detail) button.blur(); // (a real click: so space and Enter roll again)
  };
  // Escape brings them back too. (It's heard first here and goes no further, or it would also close the lists that just came back.)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !hidden()) return;
    e.stopImmediatePropagation();
    choose(false);
  }, true);

  return { show: () => { if (hidden()) choose(false); } };
}
