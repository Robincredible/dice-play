// The sound of the dice: every hit on the table or on another die is made on the spot with the browser's Web Audio
// (no sound files). A hit is three things at once: a very short burst of noise (the click), a few
// quickly fading high notes (the hard plastic ringing) and a low thump (the table). Two dice
// hitting each other sound higher, and without the thump.
import type { Impact } from './physics.js';

/** The sounds of the dice. */
export interface DiceSound {
  /** Gets sound ready; call it right in the click or key press (browsers only allow sound then). Says whether sound works, after at most a fifth of a second. */
  unlock(): Promise<boolean>;
  /** Plays the hits, the first of them `from` seconds into the roll. Volume 0 to 1. Gives a function that stops the ones still to come. */
  play(impacts: Impact[], from: number, volume: number): () => void;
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
    /** Plans every hit on the sound clock at once, so they stay in step with the picture. */
    play(impacts, from, volume) {
      if (!ctx || volume <= 0) return () => {};
      const c = ctx;
      const master = ctx.createGain();
      master.gain.value = 0.9 * volume;
      master.connect(ctx.destination);
      const start = ctx.currentTime + 0.01;
      for (const h of impacts) if (h.t >= from) hit(ctx, master, start + h.t - from, h);
      // (Quickly but not at once, which would click.)
      return () => master.gain.setTargetAtTime(0, c.currentTime, 0.01);
    },
  };
}
