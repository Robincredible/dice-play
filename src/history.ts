// The recent rolls: a button in the corner that opens a list of what came up lately, the newest first.
// The list is kept in this browser only. (What a saved roll looks like is in diceset.ts.)
import { DICE_TYPES, readPast, sideText, signed, withRoll, type Result } from './diceset.js';

/** Where they are kept in this browser. */
const PAST_KEY = 'dice-play.rolls';

/** The list and its button on the page. */
export interface History {
  /** Puts a finished roll at the top of the list. */
  add(result: Result): void;
}

/** What each die of a roll shows, and the bonus, as HTML. A die that doesn't count is crossed out. */
export function eachDie(r: Result): string {
  const dice = r.dice.map((d) => {
    const text = `${DICE_TYPES.find((x) => x.type === d.type)!.name} <b>${sideText(d.type, d.number)}</b>`;
    return `<span>${d.out ? `<s>${text}</s>` : text}</span>`;
  });
  return dice.join('') + (r.bonus ? `<span>Bonus <b>${signed(r.bonus)}</b></span>` : '');
}

/** Puts the button and the (closed) list in an element that fills the page. */
export function makeHistory(el: HTMLElement): History {
  const box = document.createElement('div');
  box.className = 'dice-past';
  box.innerHTML = `
    <button type="button" class="dice-past-open" aria-expanded="false" aria-controls="dice-past-list">Recent rolls</button>
    <div id="dice-past-list" hidden><ol></ol><p>No rolls yet.</p><button type="button" class="dice-past-clear">Clear</button></div>`;
  el.append(box);
  const open = box.querySelector<HTMLButtonElement>('.dice-past-open')!;
  const panel = box.querySelector<HTMLElement>('#dice-past-list')!;
  const list = box.querySelector('ol')!;

  /** The saved rolls. */
  const past = () => readPast(localStorage.getItem(PAST_KEY));
  /** Fills the list with the saved rolls. */
  const show = () => {
    const rolls = past();
    list.innerHTML = rolls.map((r) => {
      const mark = r.natural ? (r.dice.find((d) => !d.out)!.number === 20 ? 'crit' : 'fumble') : '';
      return `<li class="${mark}"><b>${r.total}</b><div>${eachDie(r)}</div></li>`;
    }).join('');
    for (const x of [list, box.querySelector<HTMLElement>('.dice-past-clear')!]) x.hidden = !rolls.length;
    box.querySelector<HTMLElement>('p')!.hidden = rolls.length > 0;
  };
  /** Opens or closes the list. */
  const toggle = (on: boolean) => {
    panel.hidden = !on;
    open.setAttribute('aria-expanded', String(on));
    if (on) show();
  };

  box.onclick = (e) => {
    const button = (e.target as HTMLElement).closest('button');
    if (button === open) toggle(panel.hidden !== false);
    else if (button) { localStorage.removeItem(PAST_KEY); show(); open.focus(); }
    if (e.detail) (document.activeElement as HTMLElement | null)?.blur?.(); // (a real click: so space and Enter roll again)
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
  // On a small page the list covers the dice, so a press beside it closes it.
  document.addEventListener('pointerdown', (e) => {
    if (innerWidth <= 900 && !panel.hidden && !box.contains(e.target as Node)) toggle(false);
  });

  return {
    /** Saves the roll, and shows it at once when the list is open. */
    add(result) {
      localStorage.setItem(PAST_KEY, JSON.stringify(withRoll(past(), result)));
      if (!panel.hidden) show();
    },
  };
}
