// The sound of the dice: every hit on the table or on another die is made on the spot with the browser's Web Audio
// (no sound files). A hit is three things at once: a very short burst of noise (the click), a few
// quickly fading high notes (the hard plastic ringing) and a low thump (the table). Two dice
// hitting each other sound higher, and without the thump.
// Browsers put sound to sleep when you go to another tab or app, and Safari doesn't always wake it up again by
// itself. So this file also does that: when you come back, and else at the next touch, click or key press.
import type { Impact } from './physics.js';

/** The hits of the next so many seconds are made ready, and that is looked at again every so many milliseconds. */
const AHEAD = 0.5;
const AGAIN = 150;
/** Sound that still isn't back so many milliseconds after it was asked for is given up on: the next press opens it anew. */
const GIVE_UP = 1000;

/** The sounds of the dice. */
export interface DiceSound {
  /** Gets sound ready; call it right in the click or key press (browsers only allow sound then). Says whether sound works, after at most `wait` milliseconds (a fifth of a second if you don't say). */
  unlock(wait?: number): Promise<boolean>;
  /** Plays the hits, the first of them `from` seconds into the roll. Volume 0 to 1. Gives a function that stops the ones still to come. */
  play(impacts: Impact[], from: number, volume: number): () => void;
}

/** Makes the dice sounds (nothing is opened until the first roll). */
export function makeDiceSound(): DiceSound {
  let ctx: AudioContext | null = null;
  let noise: AudioBuffer | null = null;
  let out: GainNode | null = null; // every sound goes through this one, so all of them can be cut off at once
  let asked = 0; // since when we are waiting for sound to come back (0: we aren't)
  let seen = { clock: -1, at: 0 }; // what the sound clock said, and when that was

  /** Opens the sound device. */
  function open() {
    const c = ctx = new AudioContext();
    noise = c.createBuffer(1, Math.round(c.sampleRate * 0.25), c.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    asked = 0;
    seen = { clock: -1, at: 0 };
    cutOff();
    c.onstatechange = () => { if (c === ctx && c.state === 'running') { asked = 0; look(); } };
  }

  /** Drops all sounds that were planned. (They would wait while the sound sleeps, and then come long after their roll.) */
  function cutOff() {
    out?.disconnect();
    out = ctx!.createGain();
    out.connect(ctx!.destination);
  }

  /** Looks at the sound clock. Gives false if it stands still: Safari sometimes says that sound is running when it isn't. */
  function look() {
    const now = performance.now();
    const clock = ctx!.currentTime;
    if (clock === seen.clock) return now - seen.at < 300; // (too soon to tell)
    seen = { clock, at: now };
    return true;
  }

  /** Wakes the sound up if it was opened before and isn't running now. `press`: this is a moment in which browsers allow sound. */
  function wake(press: boolean) {
    if (!ctx || document.hidden || (ctx.state === 'running' && look())) return;
    const now = performance.now();
    if (press && asked && now - asked > GIVE_UP) {
      ctx.close().catch(() => {});
      open();
    }
    asked ||= now;
    // (Safari only wakes sound that is really asleep, and not when it was "interrupted" or only seems to run.)
    if (ctx.state !== 'suspended') ctx.suspend().catch(() => {});
    ctx.resume().catch(() => {});
  }

  /** Going away: puts the sound to sleep ourselves, which it wakes up from better. Coming back: wakes it, and once more a bit later, because right away can be too soon for an iPhone. */
  function awayOrBack() {
    if (!ctx) return;
    if (!document.hidden) { wake(false); setTimeout(() => wake(false), 400); return; }
    cutOff();
    ctx.suspend().catch(() => {});
  }
  document.addEventListener('visibilitychange', awayOrBack);
  window.addEventListener('pageshow', () => wake(false));
  window.addEventListener('focus', () => wake(false));
  // Anywhere on the page, also on a die. (Which of these count as a press differs per browser. The start of a touch never does on an iPhone.)
  document.addEventListener('pointerdown', () => wake(false), true);
  for (const press of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(press, () => wake(true), true);

  /** One hit at a time on the sound clock: softer hits are quieter and duller. */
  function hit(c: AudioContext, out: AudioNode, at: number, h: Impact) {
    const loud = Math.pow(h.force, 1.3);
    // A little different every time, like a real die landing on another corner.
    const pitch = (0.9 + Math.random() * 0.25) * (h.dice ? 1.3 : 1);
    const pan = c.createStereoPanner();
    pan.pan.value = Math.max(-0.7, Math.min(0.7, h.x / 10));
    pan.connect(out);
    /** A volume that starts at `level` and dies away in about `seconds`. */
    const fading = (level: number, seconds: number) => {
      const g = c.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(level, at + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
      g.connect(pan);
      return g;
    };
    const click = c.createBufferSource();
    click.buffer = noise;
    const tone = c.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = (1800 + 2600 * h.force) * pitch;
    tone.Q.value = 0.8;
    click.connect(tone).connect(fading(0.9 * loud, 0.03 + 0.02 * h.force));
    click.start(at, Math.random() * 0.15, 0.08);
    for (const [freq, level, seconds] of [[2350, 0.16, 0.055], [3720, 0.1, 0.04], [5480, 0.05, 0.025], [165, 0.55, 0.09]] as const) {
      if (h.dice && freq < 200) continue;
      const note = c.createOscillator();
      note.frequency.setValueAtTime(freq * pitch, at);
      if (freq < 200) note.frequency.exponentialRampToValueAtTime(80, at + seconds);
      note.connect(fading(level * loud, seconds));
      note.start(at);
      note.stop(at + seconds + 0.01);
    }
  }

  return {
    /** Opens the sound device the first time, and wakes it if the browser put it to sleep. */
    async unlock(wait = 200) {
      try {
        if (!ctx) open();
        wake(true);
        // (Not allowed yet: then it waits for a press, which may never come. Sounds planned
        // meanwhile would all play late, so the roll is silent instead.)
        const until = performance.now() + wait;
        while (ctx!.state !== 'running' && performance.now() < until) await new Promise((done) => setTimeout(done, 10));
        return ctx!.state === 'running';
      } catch { return false; } // no Web Audio here: a silent roll
    },
    /**
     * Plans the hits on the sound clock, so they stay in step with the picture. Six dice make up to a hundred hits of a dozen
     * parts each. All at once, that would hold up the start of the roll, so only the next few are made, and the rest on the way.
     */
    play(impacts, from, volume) {
      if (!ctx || !out || ctx.state !== 'running' || volume <= 0) return () => {}; // (asleep: these hits are over by the time it wakes up)
      const c = ctx;
      const through = out;
      const master = ctx.createGain();
      master.gain.value = 0.9 * volume;
      master.connect(through);
      const start = ctx.currentTime + 0.01;
      const left = impacts.filter((h) => h.t >= from).sort((a, b) => a.t - b.t);
      let timer: ReturnType<typeof setTimeout> | undefined;
      /** Makes the hits that are up next. (Ones that are over already are left out: the page was held up, or in the background.) */
      const plan = () => {
        if (through !== out) return; // (cut off)
        while (left.length && start + left[0]!.t - from < c.currentTime + AHEAD) {
          const h = left.shift()!;
          const at = start + h.t - from;
          if (at > c.currentTime - 0.05) hit(c, master, Math.max(at, c.currentTime), h);
        }
        if (left.length) timer = setTimeout(plan, AGAIN);
      };
      plan();
      // (Quickly but not at once, which would click.)
      return () => { clearTimeout(timer); master.gain.setTargetAtTime(0, c.currentTime, 0.01); };
    },
  };
}
