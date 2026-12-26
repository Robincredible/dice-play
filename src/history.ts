// The recent rolls: a button in the corner with a list of what came up lately, the newest first. On a
// wide page the list is open from the start; on a small one it would cover the dice, so it opens on a press.
// Over the list stand the statistics of all D20s so far: their average, and how many were a natural 20 or 1. They go on
// counting when the list is full or cleared. Both are kept in this browser only. (What a saved roll looks like is in diceset.ts.)
import { d20Stats, DICE_TYPES, MOST_LISTED, readCounts, readPast, setText, sideText, signed, withD20s, withRoll, type Result } from './diceset.js';
import { escapeCloses } from './panels.js';

/** Where they are kept in this browser. */
const PAST_KEY = 'polydice-goblin.rolls';
/** Where it's kept how often each side of a D20 came up. */
const COUNTS_KEY = 'polydice-goblin.d20s';
/** Where it's kept that somebody closed the list on a wide page. */
const CLOSED_KEY = 'polydice-goblin.rolls-closed';
/** Whether there is room for a list beside the dice (as wide as where the card goes to the side, see styles.css). */
export const wide = () => matchMedia('(min-width: 901px)').matches;

/** The list and its button on the page. */
export interface History {
  /** Puts a finished roll at the top of the list, and counts its `fresh` dice in the statistics: the ones that were really thrown, and didn't just still lie there. */
  add(result: Result, fresh: Result['dice']): void;
  /** How far from the left the open list reaches on a wide page, in pixels; 0 when nothing has to stay clear of it. */
  edge(): number;
}

/** What each die of a roll shows, and the bonus, as HTML. A die that doesn't count is crossed out. */
export function eachDie(r: Result): string {
  const dice = r.dice.map((d) => {
    const text = `${DICE_TYPES.find((x) => x.type === d.type)!.name} <b>${sideText(d.type, d.number)}</b>`;
    return `<span>${d.out ? `<s>${text}</s>` : text}</span>`;
  });
  return dice.join('') + (r.bonus ? `<span>Bonus <b>${signed(r.bonus)}</b></span>` : '');
}

/** Puts the button and the list in the corner of the page, which it shares with the saved rolls (saved.ts). `moved` runs when the list opens or closes. */
export function makeHistory(corner: HTMLElement, moved: () => void): History {
  const box = document.createElement('div');
  box.className = 'dice-past';
  box.innerHTML = `
    <button type="button" class="dice-past-open" aria-label="Recent rolls" aria-expanded="false" aria-controls="dice-past-list">Recent<span> rolls</span></button>
    <div id="dice-past-list" hidden>
      <section class="dice-stats" aria-labelledby="dice-stats-title"><h2 id="dice-stats-title"></h2><button type="button"></button><dl></dl></section>
      <ol></ol><p role="status"></p><button type="button" class="dice-past-clear">Clear</button><button type="button" class="dice-past-undo">Undo</button>
    </div>`;
  corner.append(box);
  const open = box.querySelector<HTMLButtonElement>('.dice-past-open')!;
  const panel = box.querySelector<HTMLElement>('#dice-past-list')!;
  const list = box.querySelector('ol')!;
  const said = box.querySelector('p')!;
  const [clear, undo] = [box.querySelector<HTMLButtonElement>('.dice-past-clear')!, box.querySelector<HTMLButtonElement>('.dice-past-undo')!];
  const stats = box.querySelector<HTMLElement>('.dice-stats')!;
  const reset = stats.querySelector('button')!;
  /** The counts from before a reset, for its Undo. That is there as long as the other one. */
  let countsBefore: string | null = null;
  /** The rolls that were cleared, for Undo. That is there until the next roll, or until the list closes. */
  let before: Result[] | null = null;

  /** The saved rolls. */
  const past = () => readPast(localStorage.getItem(PAST_KEY));
  /** Fills in the statistics. Before the first D20 there is nothing to tell, so they stay away (but not right after a reset, which can still be undone). */
  const showStats = () => {
    const { rolled, average, crits, fumbles } = d20Stats(readCounts(localStorage.getItem(COUNTS_KEY)));
    stats.hidden = !rolled && countsBefore === null;
    stats.querySelector('h2')!.textContent = `${rolled} D20${rolled === 1 ? '' : 's'} rolled`;
    stats.querySelector('dl')!.innerHTML = `<div><dt>Average</dt><dd>${rolled ? average.toFixed(1) : '\u2013'}</dd></div><div class="crit"><dt>Natural 20s</dt><dd>${crits}</dd></div><div class="fumble"><dt>Natural 1s</dt><dd>${fumbles}</dd></div>`;
    reset.textContent = countsBefore === null ? 'Reset' : 'Undo';
    reset.setAttribute('aria-label', countsBefore === null ? 'Reset the statistics' : 'Undo the reset of the statistics');
  };
  /** Fills the list with the saved rolls. (A name was typed by somebody, so it goes in as plain text and never as HTML.) */
  const show = () => {
    const rolls = past();
    list.innerHTML = rolls.map((r) => {
      const mark = r.natural ? (r.dice.find((d) => !d.out)!.number === 20 ? 'crit' : 'fumble') : '';
      return `<li class="${mark}"><b>${r.total}</b><div>${r.name ? '<strong></strong>' : ''}${r.dice.length > MOST_LISTED ? `<span>${setText(r.dice.map((d) => d.type))}${r.bonus ? ` ${signed(r.bonus)}` : ''}</span>` : eachDie(r)}</div></li>`;
    }).join('');
    const names = rolls.flatMap((r) => r.name || []);
    list.querySelectorAll('strong').forEach((x, i) => { x.textContent = names[i]!; });
    list.hidden = clear.hidden = !rolls.length;
    said.textContent = rolls.length ? '' : before ? 'Cleared.' : 'No rolls yet.';
    undo.hidden = !before;
    showStats();
  };
  /** Opens or closes the list. */
  const toggle = (on: boolean) => {
    panel.hidden = !on;
    open.setAttribute('aria-expanded', String(on));
    escapeCloses(escape, on);
    before = countsBefore = null;
    if (on) show();
  };
  /** Closes the list for the Escape key. That isn't remembered: next time a wide page starts with the list again. */
  const escape = () => {
    if (panel.contains(document.activeElement)) open.focus();
    toggle(false);
    if (wide()) moved();
  };
  /** The same when somebody asks for it: a wide page remembers it, and the dice may have to move. */
  const choose = (on: boolean) => {
    toggle(on);
    if (!wide()) return;
    if (on) localStorage.removeItem(CLOSED_KEY);
    else localStorage.setItem(CLOSED_KEY, 'yes');
    moved();
  };
  if (wide() && !localStorage.getItem(CLOSED_KEY)) toggle(true);

  box.onclick = (e) => {
    const button = (e.target as HTMLElement).closest('button');
    if (button === open) choose(panel.hidden !== false);
    else if (button === clear) {
      before = past();
      localStorage.removeItem(PAST_KEY);
      show();
      undo.focus();
    } else if (button === undo && before) {
      localStorage.setItem(PAST_KEY, JSON.stringify(before));
      before = null;
      show();
      clear.focus();
    }
    else if (button === reset) {
      // (The same button takes it back, so a press by mistake costs nothing.)
      const counts = localStorage.getItem(COUNTS_KEY);
      if (countsBefore === null) localStorage.removeItem(COUNTS_KEY);
      else localStorage.setItem(COUNTS_KEY, countsBefore);
      countsBefore = countsBefore === null ? counts : null;
      showStats();
    }
    if (e.detail) (document.activeElement as HTMLElement | null)?.blur?.(); // (a real click: so space and Enter roll again)
  };
  // On a small page the list covers the dice, so a press beside it closes it.
  document.addEventListener('pointerdown', (e) => {
    if (!wide() && !panel.hidden && !box.contains(e.target as Node)) toggle(false);
  });

  return {
    /** Saves the roll and the new counts, and shows them at once when the list is open. */
    add(result, fresh) {
      localStorage.setItem(PAST_KEY, JSON.stringify(withRoll(past(), result)));
      localStorage.setItem(COUNTS_KEY, withD20s(readCounts(localStorage.getItem(COUNTS_KEY)), fresh).join(','));
      before = countsBefore = null;
      if (!panel.hidden) show();
    },
    /** Measures the list as it is now. */
    edge: () => (wide() && !panel.hidden ? panel.getBoundingClientRect().right : 0),
  };
}
