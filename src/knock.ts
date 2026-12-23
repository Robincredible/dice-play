// What one hit of a die sounds like, on every kind of table. It's made on the spot with the browser's Web Audio (no
// sound files), from two things at once: a very short burst of noise (the knock) and a few low, quickly fading notes (what
// was hit, ringing). Low notes that die away fast sound soft and woody, a "thock". High ones sound like a click.
import type { Impact } from './physics.js';

/** The recipe of a sound. */
interface Knock {
  /** The volume of all of it: some recipes are louder by nature, and this evens them out. */
  gain: number;
  /** How long a hit takes to get to its full volume (seconds). Slower sounds softer. */
  attack: number;
  /** The burst of noise. A filter lets through only a part of it: around `freq` ("bandpass") or below it ("lowpass"). The hardest hit is `more` higher and `longer` longer than the softest. */
  noise: { type: 'lowpass' | 'bandpass'; freq: number; more: number; q: number; level: number; seconds: number; longer: number };
  /** The notes: how high (Hz), how loud, how long (seconds) and how high at the end. The last one is the table, which isn't heard when two dice hit each other. */
  notes: [freq: number, level: number, seconds: number, to: number][];
  /** Two dice that hit each other sound so much higher and shorter. */
  dice: { pitch: number; short: number };
}

/** The sounds there are. src/scenery.ts says which scenery has which. */
export const KNOCKS = {
  /** A round, muted thock, like a die on a padded table. */
  soft: {
    gain: 1.05, attack: 0.002,
    noise: { type: 'lowpass', freq: 450, more: 650, q: 0.7, level: 0.9, seconds: 0.028, longer: 0.012 },
    notes: [[430, 0.5, 0.065, 390], [790, 0.24, 0.04, 760], [1240, 0.07, 0.022, 1240], [205, 0.7, 0.085, 150]],
    dice: { pitch: 1.45, short: 0.7 },
  },
  /** A knock on a wooden table. */
  wood: {
    gain: 0.68, attack: 0.0015,
    noise: { type: 'bandpass', freq: 750, more: 750, q: 0.9, level: 0.9, seconds: 0.02, longer: 0.012 },
    notes: [[620, 0.55, 0.075, 600], [1090, 0.3, 0.045, 1080], [1720, 0.1, 0.025, 1720], [330, 0.55, 0.085, 300]],
    dice: { pitch: 1.35, short: 0.75 },
  },
  /** A short, hard clack on stone. */
  stone: {
    gain: 0.8, attack: 0.0008,
    noise: { type: 'bandpass', freq: 1500, more: 1300, q: 1.1, level: 1, seconds: 0.016, longer: 0.01 },
    notes: [[1310, 0.34, 0.045, 1310], [2140, 0.2, 0.032, 2140], [3350, 0.07, 0.02, 3350], [540, 0.4, 0.04, 480]],
    dice: { pitch: 1.2, short: 0.8 },
  },
  /** A soft thud on grass and earth. */
  earth: {
    gain: 1.3, attack: 0.004,
    noise: { type: 'lowpass', freq: 380, more: 480, q: 0.5, level: 1.1, seconds: 0.05, longer: 0.02 },
    notes: [[330, 0.3, 0.05, 260], [560, 0.12, 0.03, 480], [175, 0.6, 0.07, 110]],
    dice: { pitch: 1.6, short: 0.7 },
  },
} satisfies Record<string, Knock>;
/** The name of a sound. */
export type KnockId = keyof typeof KNOCKS;

/** Plays one hit at a time on the sound clock: softer hits are quieter and duller. `burst` is a bit of noise to cut the knock from. */
export function playHit(c: AudioContext, out: AudioNode, burst: AudioBuffer, at: number, h: Impact, id: KnockId) {
  const k: Knock = KNOCKS[id];
  const loud = Math.pow(h.force, 1.3) * k.gain;
  // A little different every time, like a real die landing on another corner.
  const pitch = (0.9 + Math.random() * 0.25) * (h.dice ? k.dice.pitch : 1);
  const short = h.dice ? k.dice.short : 1;
  const pan = c.createStereoPanner();
  pan.pan.value = Math.max(-0.7, Math.min(0.7, h.x / 10));
  pan.connect(out);
  /** A volume that starts at `level` and dies away in about `seconds`. */
  const fading = (level: number, seconds: number) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + k.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    g.connect(pan);
    return g;
  };
  const knock = c.createBufferSource();
  knock.buffer = burst;
  const tone = c.createBiquadFilter();
  tone.type = k.noise.type;
  tone.frequency.value = (k.noise.freq + k.noise.more * h.force) * pitch;
  tone.Q.value = k.noise.q;
  knock.connect(tone).connect(fading(k.noise.level * loud, (k.noise.seconds + k.noise.longer * h.force) * short));
  knock.start(at, Math.random() * 0.15, 0.08);
  for (const [freq, level, seconds, to] of h.dice ? k.notes.slice(0, -1) : k.notes) {
    const note = c.createOscillator();
    note.frequency.setValueAtTime(freq * pitch, at);
    note.frequency.exponentialRampToValueAtTime(to * pitch, at + seconds * short);
    note.connect(fading(level * loud, seconds * short));
    note.start(at);
    note.stop(at + seconds * short + 0.01);
  }
}
