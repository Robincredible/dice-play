// The sound of a die that goes through a fire: a soft whoosh of the flames, with the crackle of sparks in it. Like the hits of
// the dice (knock.ts) there are no sound files: a handful of "takes" are worked out once, and one of them is played each
// time. src/spots.ts says where the fires are, and table.ts when a die gets into one.

/** The recipe. Times are in milliseconds, pitches in Hz. */
export const FLARE = {
  gain: 0.376,
  /** How long the whoosh takes to swell up, and how fast it dies away after that. */
  swell: 45,
  ms: 75,
  /** Up to which pitch the air is heard: at first, and when it's at its loudest. */
  air: [250, 900],
  /** How much the flames flutter (0 to 1), and how many times a second. */
  flutter: [0.45, 24],
  /** The crackles: how many, how loud, and roughly up to which pitch. */
  crackles: [20, 1.6, 4500],
};

/** How many takes there are, how many samples a second they have, and how long they are (seconds). */
const TAKES = 5;
const RATE = 44100;
const LONG = 0.5;

/** Works out one take: the samples of one whoosh. */
export function makeFlare(random: () => number = Math.random): Float32Array<ArrayBuffer> {
  const { swell, ms, air: [low, high], flutter: [much, often], crackles: [count, loud, bright] } = FLARE;
  const samples = new Float32Array(Math.ceil(RATE * LONG));
  /** How loud it is at a moment, from 0 to 1 and back. */
  const loudness = (t: number) => (t < swell ? Math.sin((t / swell) * (Math.PI / 2)) ** 2 : Math.exp((swell - t) / ms));
  // The air is noise with only its lower part left, more of it when the flames are high. The very lowest part is taken out: a
  // phone can't play it, and it would only rumble.
  let [once, twice, rumble] = [0, 0, 0];
  let [wave, next] = [0, random()]; // (the flutter: from one loudness to the next, never the same)
  const step = Math.round(RATE / (often! * 2));
  for (let i = 0; i < samples.length; i++) {
    const t = (i * 1000) / RATE;
    const level = loudness(t);
    if (i % step === 0) [wave, next] = [next, random()];
    const follow = 1 - Math.exp((-2 * Math.PI * (low! + (high! - low!) * level)) / RATE);
    once += follow * (random() * 2 - 1 - once);
    twice += follow * (once - twice);
    rumble += 0.02 * (twice - rumble);
    const part = (1 - Math.cos((Math.PI * (i % step)) / step)) / 2;
    samples[i] = ((twice - rumble) / Math.sqrt(follow)) * level * (1 - much! * (wave + (next - wave) * part));
  }
  // Each crackle is a very short bit of noise, somewhere in the loud part.
  for (let n = 0; n < count!; n++) {
    const at = Math.round(((swell * 0.4 + random() * (swell + ms)) * RATE) / 1000);
    const follow = 1 - Math.exp((-2 * Math.PI * bright! * (0.5 + random())) / RATE);
    const fade = Math.exp(-1000 / ((0.4 + random()) * RATE));
    let smooth = 0;
    for (let i = 0, a = loud! * (0.2 + random() ** 2) * loudness((at * 1000) / RATE); a > 1e-4 && at + i < samples.length; i++, a *= fade) {
      smooth += follow * (random() * 2 - 1 - smooth);
      samples[at + i]! += a * smooth * Math.min(1, i / 10);
    }
  }
  // (It ends in silence, so it can't click.)
  for (let i = 0; i < 1000; i++) samples[samples.length - 1 - i]! *= i / 1000;
  return samples;
}

/** The takes that were worked out so far, and the one that was played last. */
const made: AudioBuffer[] = [];
let last: AudioBuffer | undefined;

/** Works out the next take that is still missing, so it can be done bit by bit before a roll. Gives false when all are there. */
export function prepareFlare(): boolean {
  if (typeof AudioBuffer === 'undefined' || made.length >= TAKES) return false; // (or no Web Audio here)
  const samples = makeFlare();
  const take = new AudioBuffer({ length: samples.length, sampleRate: RATE });
  take.copyToChannel(samples, 0);
  made.push(take);
  return true;
}

/** Plays one whoosh right now. `force` (0 to 1) is how fast the die goes: a slow one is quieter and duller. `x` is where on the table it is. */
export function playFlare(c: AudioContext, out: AudioNode, x: number, force: number) {
  if (!made.length) prepareFlare();
  const others = made.filter((t) => t !== last);
  last = others[Math.floor(Math.random() * others.length)] ?? made[0]!;
  const sound = c.createBufferSource();
  sound.buffer = last;
  sound.playbackRate.value = 0.8 + 0.25 * force + Math.random() * 0.15;
  const tone = c.createBiquadFilter();
  tone.type = 'lowpass';
  tone.Q.value = 0.5;
  tone.frequency.value = 1200 + 3300 * force;
  const volume = c.createGain();
  volume.gain.value = FLARE.gain * force;
  const pan = c.createStereoPanner();
  pan.pan.value = Math.max(-0.7, Math.min(0.7, x / 10));
  sound.connect(tone).connect(volume).connect(pan).connect(out);
  sound.start(c.currentTime);
}
