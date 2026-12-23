// The sound of the dice: every hit on the table or on another die is made on the spot with the browser's Web Audio
// (no sound files). A hit is three things at once: a very short burst of noise (the click), a few
// quickly fading high notes (the hard plastic ringing) and a low thump (the table). Two dice
// hitting each other sound higher, and without the thump.
import { playMoment } from './moment.js';
import type { Impact } from './physics.js';

/** The hits of the next so many seconds are made ready, and that is looked at again every so many milliseconds. */
const AHEAD = 0.5;
const AGAIN = 150;

/** The sounds of the dice. */
export interface DiceSound {
  /** Gets sound ready; call it right in the click or key press (browsers only allow sound then). Says whether sound works, after at most a fifth of a second. */
  unlock(): Promise<boolean>;
  /** Plays the hits, the first of them `from` seconds into the roll. Volume 0 to 1. Gives a function that stops the ones still to come. */
  play(impacts: Impact[], from: number, volume: number): () => void;
  /** Plays the chime for a 20 or the thud for a 1 (moment.ts), if sound is allowed right now. Gives a function that stops it. */
  moment(which: 'crit' | 'fumble'): () => void;
}

/** Makes the dice sounds (nothing is opened until the first roll). */
export function makeDiceSound(): DiceSound {
  let ctx: AudioContext | null = null;
  let noise: AudioBuffer | null = null;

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
    async unlock() {
      try {
        if (!ctx) {
          ctx = new AudioContext();
          noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.25), ctx.sampleRate);
          const samples = noise.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === 'running') return true;
        // (Not allowed yet: resume() then waits for a press, which may never come. Sounds planned
        // meanwhile would all play late, so the roll is silent instead.)
        await Promise.race([ctx.resume(), new Promise((done) => setTimeout(done, 200))]);
        return (ctx.state as AudioContextState) === 'running';
      } catch { return false; } // no Web Audio here: a silent roll
    },
    /**
     * Plans the hits on the sound clock, so they stay in step with the picture. Six dice make up to a hundred hits of a dozen
     * parts each. All at once, that would hold up the start of the roll, so only the next few are made, and the rest on the way.
     */
    play(impacts, from, volume) {
      if (!ctx || volume <= 0) return () => {};
      const c = ctx;
      const master = ctx.createGain();
      master.gain.value = 0.9 * volume;
      master.connect(ctx.destination);
      const start = ctx.currentTime + 0.01;
      const left = impacts.filter((h) => h.t >= from).sort((a, b) => a.t - b.t);
      let timer: ReturnType<typeof setTimeout> | undefined;
      /** Makes the hits that are up next. (Ones that are over already are left out: the page was held up, or in the background.) */
      const plan = () => {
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
    /** (With the sound device asleep the notes would wait, and play at some later roll: then there are none.) */
    moment: (which) => (ctx?.state === 'running' ? playMoment(ctx, which) : () => {}),
  };
}
