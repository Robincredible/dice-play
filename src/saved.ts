// The saved rolls: a button in the corner with the rolls somebody gave a name, such as "Sword attack". One press rolls
// those dice with their bonus, and with advantage or disadvantage if that was on. Under the list, the dice that are chosen now can be saved.
// The list is closed until somebody asks for it. It's kept in this browser only. (What a saved roll looks like is in
// diceset.ts; which dice are chosen and how they are thrown is up to table.ts.)
import { cleanName, MOST_NAME, MOST_SAVED, readSaved, rollText, withSaved, type Choice, type SavedRoll } from './diceset.js';
import { wide } from './history.js';
import { escapeCloses } from './panels.js';

/** Where they are kept in this browser. */
const SAVED_KEY = 'polydice-goblin.saved';
/** Where it's kept that somebody left the list open on a wide page. */
const OPEN_KEY = 'polydice-goblin.saved-open';

/** What the table has to do for the list. */
export interface SavedActions {
  /** The dice, bonus and advantage or disadvantage that are chosen now. */
  chosen(): Choice;
  /** Chooses these and rolls them, and names the result after them; false when that can't be done now, because dice are still rolling. */
  roll(choice: SavedRoll): boolean;
  /** The list opened or closed on a wide page, so the dice may have to move. */
  moved(): void;
}
/** The list and its button on the page. */
export interface Saved {
  /** Writes on the save button what would be saved now. */
  show(): void;
  /** How far from the left the open list reaches on a wide page, in pixels; 0 when nothing has to stay clear of it. */
  edge(): number;
}

/** Puts the button and the list in the corner of the page. */
export function makeSaved(corner: HTMLElement, { chosen, roll, moved }: SavedActions): Saved {
  const box = document.createElement('div');
  box.className = 'dice-saved';
  box.innerHTML = `
    <button type="button" class="dice-saved-open" aria-label="Saved rolls" aria-expanded="false" aria-controls="dice-saved-list">Saved<span> rolls</span></button>
    <div id="dice-saved-list" hidden>
      <ul></ul>
      <div class="dice-saved-said"><p role="status"></p><button type="button" class="dice-saved-undo" hidden>Undo</button></div>
      <form><input type="text" maxlength="${MOST_NAME}" placeholder="Name, like Sword attack" aria-label="Name for this roll" autocomplete="off" enterkeyhint="done"><button type="submit"></button></form>
    </div>`;
  corner.append(box);
  const open = box.querySelector<HTMLButtonElement>('.dice-saved-open')!;
  const panel = box.querySelector<HTMLElement>('#dice-saved-list')!;
  const list = box.querySelector('ul')!;
  const said = box.querySelector('p')!;
  const undo = box.querySelector<HTMLButtonElement>('.dice-saved-undo')!;
  const form = box.querySelector('form')!;
  const input = box.querySelector('input')!;
  /** The whole list as it was before the last deletion, for Undo. */
  let before: SavedRoll[] | null = null;

  /** The saved rolls. */
  const saved = () => readSaved(localStorage.getItem(SAVED_KEY));
  /** Keeps another list. */
  const keep = (rolls: SavedRoll[]) => localStorage.setItem(SAVED_KEY, JSON.stringify(rolls));
  /** The name to save under: what was typed, or else the dice themselves. */
  const nameNow = () => cleanName(input.value) || rollText(chosen());

  /** Writes on the save button what would be saved now, and whether that takes the place of one with the same name. */
  const show = () => {
    if (panel.hidden) return;
    const rolls = saved();
    const again = rolls.some((r) => r.name === nameNow());
    form.querySelector('button')!.textContent = `${again ? 'Replace with' : 'Save'} ${rollText(chosen())}`;
    form.querySelector('button')!.disabled = !again && rolls.length >= MOST_SAVED;
  };

  /**
   * Fills the list, and says something under it (with Undo, when there is something to undo). The names were typed by
   * somebody, so they go in as plain text (textContent) and never as HTML: a name with <b> in it just shows those signs.
   */
  const fill = (text = '') => {
    const rolls = saved();
    list.replaceChildren(...rolls.map((r, i) => {
      const [item, go, name, dice, gone] = [document.createElement('li'), document.createElement('button'), document.createElement('b'), document.createElement('span'), document.createElement('button')];
      go.type = gone.type = 'button';
      go.dataset.go = gone.dataset.gone = String(i);
      name.textContent = r.name;
      dice.textContent = rollText(r);
      go.append(name, ...(r.name === dice.textContent ? [] : [dice]));
      go.setAttribute('aria-label', `Roll ${r.name}${r.name === dice.textContent ? '' : `: ${dice.textContent}`}`);
      gone.textContent = '\u00d7';
      gone.title = 'Delete';
      gone.setAttribute('aria-label', `Delete ${r.name}`);
      item.append(go, gone);
      return item;
    }));
    list.hidden = !rolls.length;
    said.textContent = text || (!rolls.length ? 'Choose your dice and bonus, give them a name, and roll them with one tap from then on.'
      : rolls.length >= MOST_SAVED ? `That\u2019s ${MOST_SAVED}, the most you can save. Delete one to make room.` : '');
    undo.hidden = !before;
    show();
  };

  /** Opens or closes the list. A wide page remembers that, and the dice there may have to move. */
  const toggle = (on: boolean, remember = true) => {
    panel.hidden = !on;
    open.setAttribute('aria-expanded', String(on));
    escapeCloses(escape, on);
    before = null;
    if (on) fill();
    if (!remember || !wide()) return;
    if (on) localStorage.setItem(OPEN_KEY, 'yes');
    else localStorage.removeItem(OPEN_KEY);
    moved();
  };
  /** Closes the list for the Escape key. That isn't remembered. */
  const escape = () => {
    if (panel.contains(document.activeElement)) open.focus();
    toggle(false, false);
    if (wide()) moved();
  };
  if (wide() && localStorage.getItem(OPEN_KEY)) toggle(true, false);

  box.onclick = (e) => {
    const button = (e.target as HTMLElement).closest('button');
    if (!button || button.type === 'submit') return; // (saving is done below, also for the Enter key)
    const { go, gone } = button.dataset;
    if (button === open) toggle(panel.hidden !== false);
    else if (go) {
      const choice = saved()[Number(go)];
      if (choice && roll(choice) && !wide()) toggle(false); // (on a small page the list covers the dice)
    } else if (gone) {
      const rolls = saved();
      before = rolls;
      keep(rolls.toSpliced(Number(gone), 1));
      fill(`Deleted ${rolls[Number(gone)]?.name ?? ''}.`);
      undo.focus();
    } else if (button === undo && before) {
      keep(before);
      before = null;
      fill();
      open.focus();
    }
    if (e.detail) (document.activeElement as HTMLElement | null)?.blur?.(); // (a real click: so space and Enter roll again)
  };
  input.oninput = show;
  form.onsubmit = (e) => {
    e.preventDefault(); // (nothing is sent anywhere)
    const name = nameNow();
    const rolls = withSaved(saved(), { name, ...chosen() });
    keep(rolls);
    before = null;
    input.value = '';
    fill(`Saved ${name}.`);
    // To the new one in the list: it scrolls into view, a phone's keyboard goes away, and Enter rolls it.
    list.querySelector<HTMLElement>(`[data-go="${rolls.findIndex((r) => r.name === name)}"]`)?.focus();
  };
  // On a small page the list covers the dice, so a press beside it closes it.
  document.addEventListener('pointerdown', (e) => {
    if (!wide() && !panel.hidden && !box.contains(e.target as Node)) toggle(false);
  });

  /** Measures the list as it is now. */
  const edge = () => (wide() && !panel.hidden ? panel.getBoundingClientRect().right : 0);
  return { show, edge };
}
