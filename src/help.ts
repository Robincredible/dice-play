// The button with the question mark: how to play in a few lines, and the switch for the sound. (README.md tells more.)
import { escapeCloses } from './panels.ts';

/** What can be done, and how. */
const LINES: [string, string][] = [
  ['Roll', 'Tap a die or the red button. On a keyboard, press space, Enter or D. In a hurry? Tap the table, or press again, while they roll.'],
  ['Throw', 'Grab a die, swing and let go. Hold it still first, and it just drops.'],
  ['Fair', 'The dice really tumble, and the side that ends on top counts. That goes for a die you throw yourself too.'],
  ['Choose dice', 'On the card, tap a die to add one, and the minus over it to take one away. Six is the most, unless you press No dice limit. Then it is a hundred, but many dice can make your device slow and hot, or crash the page.'],
  ['D%', 'A D10 with tens. Roll it together with a D10 for a number from 1 to 100.'],
  ['Advantage and disadvantage', 'Rolls two D20s, and only the higher or the lower one counts. On a phone they are called Adv and Dis.'],
  ['Shake, Gravity and Overhead', 'Only on a phone or tablet. With Shake on, shake it to roll. With Gravity on, the dice slide and tumble when you tilt it, and bounce around like in a jar when you swing or shake it. Overhead does the same, but when you hold your phone above your face and look up, the dice fall onto the glass. With the screen up, bounce the phone and they jump up to the glass. A result you just rolled stays for five seconds, however you move.'],
  ['Saved rolls', 'Give your dice and bonus a name, such as Sword attack, and roll them with one tap.'],
];

/** The switch for the sound, as the help shows it. */
export interface SoundSwitch {
  /** Whether the dice can be heard. */
  on(): boolean;
  /** Switches the sound on or off, and remembers it. */
  turn(on: boolean): void;
}

/** Puts the button and what it opens in `el`, which fills the page. */
export function makeHelp(el: HTMLElement, sound: SoundSwitch) {
  const box = document.createElement('div');
  box.className = 'help';
  box.innerHTML = `
    <button type="button" class="help-open" title="Help and sound" aria-label="Help and sound" aria-expanded="false" aria-controls="help-text">?</button>
    <div id="help-text" role="group" aria-label="Help and sound" tabindex="-1" hidden>
      <button type="button" class="help-sound" role="switch"><span>Sound</span><b></b></button>
      <h2>How to play</h2>
      <dl>${LINES.map(([what, how]) => `<dt>${what}</dt><dd>${how}</dd>`).join('')}</dl>
    </div>`;
  el.append(box);
  const open = box.querySelector<HTMLButtonElement>('.help-open')!;
  const panel = box.querySelector<HTMLElement>('#help-text')!;
  const button = box.querySelector<HTMLButtonElement>('.help-sound')!;

  /** Shows on the switch whether the sound is on. */
  const mark = () => {
    button.setAttribute('aria-checked', String(sound.on()));
    button.querySelector('b')!.textContent = sound.on() ? 'On' : 'Off';
  };
  /** Opens or closes the help. */
  const toggle = (on: boolean) => {
    panel.hidden = !on;
    open.setAttribute('aria-expanded', String(on));
    escapeCloses(escape, on);
  };
  /** Closes it for the Escape key. */
  const escape = () => {
    if (panel.contains(document.activeElement)) open.focus();
    toggle(false);
  };

  box.onclick = (e) => {
    const pressed = (e.target as HTMLElement).closest('button');
    if (pressed === open) toggle(panel.hidden !== false);
    else if (pressed === button) { sound.turn(!sound.on()); mark(); }
    if (e.detail) (document.activeElement as HTMLElement | null)?.blur?.(); // (a real click: so space and Enter roll again)
  };
  // It covers the dice, so a press beside it closes it.
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !box.contains(e.target as Node)) toggle(false); });
  mark();
}
