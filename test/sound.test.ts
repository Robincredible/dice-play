// The sound coming back after you were in another tab or app. Node has no sound and no page, so this pretends to be a
// browser: one that treats sound the way Safari on an iPhone does. It can't prove that a real iPhone does the same.
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDiceSound } from '../src/sound.ts';
import type { Impact } from '../src/physics.ts';

/** One hit on the table, right away. */
const HIT: Impact[] = [{ t: 0, force: 1, x: 0, dice: false }];

/** Lets some time go by. */
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** All sound devices that were opened, and how the browser behaves. */
let opened: PretendSound[] = [];
let allowed = true; // whether sound may start now (Safari: only in a press)
let broken = false; // whether the sound device that is open never comes back
let started = 0; // how many sounds were started
let volumes: { value: number }[] = []; // every volume that was made

/** Does nothing. */
const nothing = () => {};
/** A part of a sound, such as a volume or a note: takes everything, does nothing. */
const part = (): unknown => {
  const value = { value: 0, setValueAtTime: nothing, linearRampToValueAtTime: nothing, exponentialRampToValueAtTime: nothing, setTargetAtTime: nothing };
  return { gain: value, pan: value, frequency: value, Q: value, playbackRate: value, connect: (to: unknown) => to, disconnect: nothing, start: () => { started++; }, stop: nothing };
};

/** The sound device. Its clock only goes when it runs. */
class PretendSound {
  state = 'suspended';
  ran = 0; // how long it ran, up to `since`
  since = 0;
  destination = {};
  onstatechange: (() => void) | null = null;
  dead = false;
  /** Makes a volume. The first one is what all sound goes through. */
  createGain = () => { const made = part() as { gain: { value: number } }; volumes.push(made.gain); return made; };
  createStereoPanner = part;
  createBufferSource = part;
  createBiquadFilter = part;
  /** Opens it. */
  constructor() { opened.push(this); }
  /** How long it has been running. */
  get currentTime() {
    const now = performance.now();
    if (this.state === 'running' && !this.dead) this.ran += (now - this.since) / 1000;
    this.since = now;
    return this.ran;
  }
  /** Goes to another state, and tells. */
  become(state: string) { void this.currentTime; this.state = state; this.onstatechange?.(); }
  /** Wakes up, if that's allowed. After an interruption nothing happens, as in Safari. */
  async resume() {
    if (this.state !== 'suspended' || !allowed || this.dead) return;
    this.become('running');
  }
  /** Goes to sleep, which takes a moment. */
  async suspend() { await wait(20); if (this.state !== 'closed') this.become('suspended'); }
  /** Is gone for good. */
  async close() { this.become('closed'); }
}

/** A piece of sound that was worked out: nothing keeps it here. */
class PretendBuffer { copyToChannel = nothing; }

/** The page: hears events, and can be hidden. */
class Page extends EventTarget { hidden = false; }
let page: Page;

/** Goes to another app: Safari interrupts the sound. With `broken` it doesn't survive that. */
function leave() {
  page.hidden = true;
  const last = opened.at(-1)!;
  last.dead = broken;
  page.dispatchEvent(new Event('visibilitychange'));
  last.become('interrupted');
}
/** Comes back to the page. */
function comeBack() {
  page.hidden = false;
  page.dispatchEvent(new Event('visibilitychange'));
}
/** Touches the page, or lets go of it. */
const touch = (what: string) => page.dispatchEvent(new Event(what));

beforeEach(() => {
  [opened, allowed, broken, started, volumes] = [[], true, false, 0, []];
  page = new Page();
  Object.assign(globalThis, { document: page, window: new EventTarget(), AudioContext: PretendSound, AudioBuffer: PretendBuffer });
});
afterEach(() => { for (const x of ['document', 'window', 'AudioContext', 'AudioBuffer']) delete (globalThis as Record<string, unknown>)[x]; });

/** Opens the sound with a first roll, and gives it with a check: does a hit make a sound now? */
async function firstRoll() {
  const sound = makeDiceSound();
  assert.equal(await sound.unlock(), true);
  /** Plays one hit, and tells whether anything was started. */
  const heard = () => { const before = started; sound.play(HIT, 0, 1); return started > before; };
  assert.ok(heard(), 'the first roll is heard');
  return { sound, heard };
}

test('sound comes back by itself when you return, so tilting is heard without a touch', async () => {
  const { heard } = await firstRoll();
  leave();
  assert.ok(!heard(), 'no hits are planned while it sleeps');
  await wait(50);
  comeBack();
  await wait(500);
  assert.ok(heard());
  assert.equal(opened.length, 1, 'the same sound device');
});

test('when Safari wants a press first, any touch of the page brings sound back, not only the Roll button', async () => {
  const { heard } = await firstRoll();
  leave();
  await wait(50);
  allowed = false;
  comeBack();
  await wait(500);
  assert.ok(!heard());
  touch('pointerdown');
  assert.ok(!heard());
  allowed = true;
  touch('touchend');
  await wait(50);
  assert.ok(heard());
});

test('sound that never wakes up, or only seems to run, is opened anew by a press', async () => {
  const { heard } = await firstRoll();
  broken = true;
  leave();
  await wait(50);
  comeBack();
  await wait(1100);
  touch('pointerup');
  await wait(50);
  assert.ok(heard());
  assert.equal(opened.length, 2);
  // Now it says "running", but its clock stands still. The first press can't see that yet, the second tries to wake it.
  opened[1]!.dead = true;
  touch('click');
  await wait(350);
  touch('click');
  await wait(1100);
  touch('click');
  await wait(50);
  assert.ok(heard());
  assert.equal(opened.length, 3);
});

test('hits of a roll from before you left are not heard late', async () => {
  const { sound } = await firstRoll();
  sound.play([{ ...HIT[0]!, t: 0.8 }], 0, 1);
  leave();
  await wait(50);
  comeBack();
  await wait(500);
  const before = started;
  await wait(1000);
  assert.equal(started, before);
});

test('switched off, nothing is heard, also right after the page opens, until it is switched on again', async () => {
  const sound = makeDiceSound();
  sound.mute(true); // (remembered from the last visit: before any sound was opened)
  assert.equal(await sound.unlock(), true);
  assert.equal(volumes[0]!.value, 0);
  sound.mute(false);
  assert.equal(volumes[0]!.value, 1);
  sound.mute(true);
  assert.equal(volumes[0]!.value, 0);
});
