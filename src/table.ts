// The table: throws the dice, shows what came up, and lets people grab, drop and throw them. When all
// dice lie still they come close with their number upright, and a card says what they add up to. The
// card also has the dice to roll next, a bonus, advantage or disadvantage, and the looks to pick from, for all dice or
// for each one its own; all of it is remembered in this browser.
// (The throw itself is in physics.ts, the dice to choose in diceset.ts, the picture and the looks in
// draw.ts, the sound in sound.ts, the recent rolls in history.ts, rolls saved under a name in saved.ts, hiding the controls in hide.ts, shaking a phone in shake.ts,
// dice that follow a tilted phone in tumble.ts and tilt.ts, lighter graphics for slower devices in smooth.ts, the limit on the number of dice in limit.ts.)
import { addScaled, blend, dot, mulQuat, rollDice, rollDie, rollFromHand, shapeOf, showSide, turnTo, unit, unitQuat, type DieType, type Motion, type Quat, type Impact, type Roll, type Vec3 } from './physics.js';
import { moveApart } from './apart.js';
import { backToLimit, canHaveAdvantage, DICE_TYPES, MOST_BONUS, MOST_DICE, MOST_EVER, MOST_LISTED, momentOf, moveLooks, readBonus, readEdge, readLooks, readSet, resultText, rollText, score, sideText, signed, thrownSet, type Choice, type Edge, type SavedRoll } from './diceset.js';
import { DESIGNS, designById, makeDieView, PICTURE_UP, TO_CAMERA, type DieDesign, type DieShot, type DieView, type Spot } from './draw.js';
import { makeHelp } from './help.js';
import { makeHide } from './hide.js';
import { eachDie, makeHistory } from './history.js';
import { growth } from './pixels.js';
import { makeLimit } from './limit.js';
import { makeSaved } from './saved.js';
import { makeShake, REST } from './shake.js';
import { makeSmooth } from './smooth.js';
import { knockOf, type SceneryId } from './scenery.js';
import { makeDiceSound } from './sound.js';
import { hasFire, hasWater, isFire, isWater } from './spots.js';
import { makeTilt, type Tilt } from './tilt.js';
import { makeTumble, OFF_GLASS, type Tumble, type TumblingDie } from './tumble.js';

/** A D20 seen from the front, for when a die's picture can't load. */
const OUTLINE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2.2l8.5 4.9v9.8L12 21.8l-8.5-4.9V7.1z"/><path d="M12 7l5 8.4H7z"/><path d="M12 2.2V7M3.5 7.1L12 7l8.5.1M3.5 7.1L7 15.4l-3.5 1.5M20.5 7.1L17 15.4l3.5 1.5M7 15.4l5 6.4 5-6.4"/></svg>';

/** The arrow on the button that shows and hides the looks on a phone. */
const ARROW = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg>';

/** The sign beside the warning about many dice. */
const WARNING = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5L22 20.5H2z"/><path d="M12 10v4.5M12 17.4v.1"/></svg>';

/** How high over the table a die is held, how far the pointer moves before it is picked up (pixels, more on a big screen), and which last bit of a swing counts as the throw (milliseconds). */
const HELD = 1.7;
const PICK_UP = 6;
const SWING = 90;
/** How long the zoom to the result takes (milliseconds), and how much of the page's height a die then fills at most. */
const ZOOM = 750;
const BACK = 400; // going back to the table is quicker: a thrown die may hit them there
const CLOSE = 0.74;
/** How long it takes to go over to the wide lens for dice on the glass (milliseconds; the blur in styles.css takes as long). */
const WIDENS = 900;
/** How near the glass a die that jumps up has to come for the blur (0 to 1), and how softly it starts to grow (1 would be with a jerk). */
const REACHED = 0.25;
const SOFT = 1.5;
/** How quickly dice that made room for each other near the glass glide back (the higher, the quicker). */
const GLIDE = 8;
/** What to do with Overhead, for so long after it's switched on (milliseconds). */
const OVERHEAD = 'Hold your phone above your face and look up';
const TIP = 6000;
/** After a press on Roll the dice don't follow the phone for so long (milliseconds): they are still flying in, or the phone was shaken to roll. */
const FLYING = 1200;
/** Somebody who goes on shaking with gravity on throws the dice up again after so long (milliseconds). */
const SHAKE_ON = 450;
/** Right after a roll, a tap on a die does nothing for so long (milliseconds): it may be meant for the die that still rolled, and would throw the result away. */
const TOO_SOON = 500;
/** Rolling dice can be hurried from so long after the start (milliseconds), so a double tap on Roll doesn't take the roll away. */
const HURRY = 500;
/** How fast the bonus goes on while its button is held: when it starts, and the time between steps (milliseconds). */
const HOLD = 450;
const STEP = 90;
/** How long the card explains why a press did nothing (milliseconds). */
const EXPLAIN = 3500;
const EXPLAIN_LONG = 12000; // (for more than a few words)
/** A die gets into the flames of a fire when it's lower than this over the table (also in the hand), and the same die is heard there again after so long (milliseconds). */
const LOW = 3;
const AGAIN = 400;
/** Dice that followed the phone have to lie still for so long before their numbers count (milliseconds), so somebody can tilt it back and forth without the card coming in between. */
const CALM = 600;
/** So long after the result came up (milliseconds) the phone can be moved without the dice following, to read it or show it to somebody. (The bar on the switch in styles.css takes just as long.) */
const SHOWN = 5000;
/** A D6 straight from the front is just a square: it leans back and aside a little, so it stays a die. */
const LEAN: Quat = unitQuat([0.13, 0.11 * PICTURE_UP[1], 0.11 * PICTURE_UP[2], 1]);

/** All dice on the table are seen by one camera that looks at the middle of the page. */
const MIDDLE: Spot = { x: 0, y: 0 };

/** What the page can do with the table. */
export interface Table {
  /** Throws the chosen dice, or hurries them if they're still rolling. */
  roll(): void;
  /** Opens the card to choose dice from, without rolling. */
  choose(): void;
  /** Lays the chosen dice in the middle without a roll, their highest number up, ready to tap or grab. */
  lay(): void;
  /** Says which scenery the dice roll on now: they sound like its ground, wet in its water, and stir up its fires. */
  scenery(id: SceneryId): void;
}

/** One die on the table: its roll, when it started, (once it lies still) what you grab it by, whether its number stays lit (it lay there already when another die hit it), whether it doesn't count (the lower D20 with advantage, the higher one with disadvantage), its look, its place among the chosen dice (-1: it isn't chosen any more, it only still lies there), whether its number was on a card already, and whether it glows (a D20 that just came up 20). */
interface Die { type: DieType; design: DieDesign; place: number; roll: Roll; from: number; start: number; grip: HTMLElement | null; lit?: boolean; close?: Pose; out?: boolean; told?: boolean; glows?: boolean; /** How far it's drawn from where it would be, and how near the glass it was then (see apart.ts). */ moved?: { by: Vec3; part: number } }
/** How a die is held up close to show its number. */
interface Pose { position: Vec3; rotation: Quat; spot: Spot }
/** The dice on the table: whether all of them have stopped, whether they were rolled (not when they were only laid there), their card, how close they are, the dice in the order the card names them, and (until the result is there) the name of the saved roll it is. */
interface Throw { name?: string; dice: Die[]; named?: Die[]; landed: boolean; rolled: boolean; card: HTMLElement | null; zoom?: Zoom }
/** Coming close (`to` 1) or going back to the table (0): how close it was at the start, and when that was. */
interface Zoom { from: number; to: 0 | 1; start: number }
/** The die in somebody's hand: where it is and how it turns, where the pointer is (-1 to 1), and where that was lately. */
interface Hand { type: DieType; design: DieDesign; place: number; position: Vec3; rotation: Quat; spin: Vec3; x: number; y: number; trail: { t: number; x: number; y: number }[]; last: number }

/** Dice that follow the tilted phone: the table they tumble on, which die is which there, when the last picture of it was made, and since when all lie still (0: they don't). */
interface Live { tumble: Tumble; dice: Map<Die, TumblingDie>; last: number; still: number }

/** Why there is no advantage or disadvantage to be had. */
const NO_EDGE = 'Needs exactly one D20, and room for a second';

/** Where the look picked last, each die's own look and the chosen dice are kept in this browser. */
const DESIGN_KEY = 'polydice-goblin.look';
const LOOKS_KEY = 'polydice-goblin.looks';
const SET_KEY = 'polydice-goblin.dice';
const BONUS_KEY = 'polydice-goblin.bonus';
const EDGE_KEY = 'polydice-goblin.advantage';
/** Where it's kept that somebody switched the sound off. */
const SOUND_KEY = 'polydice-goblin.sound';
/** The look picked last, which a new kind of die gets. Before the first choice: Confetti. */
const myDesign = () => designById(localStorage.getItem(DESIGN_KEY) || 'confetti');
/** The chosen bonus. Before the first choice: none. */
const myBonus = () => readBonus(localStorage.getItem(BONUS_KEY));
/** What people call a die. */
const nameOf = (type: DieType) => DICE_TYPES.find((x) => x.type === type)!.name;
/** The file with the little picture of a die in a look (made by scripts/make-pictures.mjs). */
export const diePicture = (design: string, type: DieType) => `dice/${design}-${type}.webp`;
/** An outlined die in a look's colour, in place of a picture that can't load. */
const outline = (design: DieDesign) => `data:image/svg+xml,${encodeURIComponent(OUTLINE.replace('currentColor', design.text))}`;
/** Whether this person asked their device for less motion: then dice don't roll, they just lie there with their result. */
const lessMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Makes the table in an element that fills the page. */
export function makeTable(el: HTMLElement): Table {
  const limit = makeLimit();
  /** The chosen dice. Before the first choice: one D20. */
  const myDice = () => readSet(localStorage.getItem(SET_KEY), limit.most());
  /** Whether the chosen dice are rolled with advantage, with disadvantage or (null) with neither. */
  const myEdge = (): Edge => (canHaveAdvantage(myDice(), limit.most()) ? readEdge(localStorage.getItem(EDGE_KEY)) : null);
  /** The dice that will be thrown: the chosen ones, and with advantage or disadvantage the second D20 at the end. */
  const myThrow = () => thrownSet(myDice(), myEdge(), limit.most());
  /** Everything that is chosen for the next roll. */
  const myChoice = (): Choice => ({ dice: myDice(), bonus: myBonus(), edge: myEdge() });
  /** The look of each die that will be thrown, in the same order. */
  const myLooks = () => readLooks(localStorage.getItem(LOOKS_KEY), myThrow(), DESIGNS.map((d) => d.id), myDesign().id);
  const sound = makeDiceSound();
  const shake = makeShake((hard) => { if (!tilt.on()) roll(); else if (!justCame() && !shakeUp(hard)) roll(); }, () => (live ? SHAKE_ON : REST));
  /** One of the two switches that let dice follow the phone. */
  const makeMover = (kind: 'gravity' | 'overhead') => {
    const mover: Tilt = makeTilt(kind, () => { if (mover.tipped()) loosen(); }, loosen, (jolt) => { if (jolt.fast || (kind === 'overhead' && jolt.bounces)) loosen(); live?.tumble.jolt(jolt); });
    return mover;
  };
  const gravity = makeMover('gravity');
  const overhead = makeMover('overhead');
  /** The one that's on. (Only one can be; with none it's gravity.) */
  const mover = () => (overhead.on() ? overhead : gravity);
  const tilt = { possible: gravity.possible, on: () => mover().on(), lean: () => mover().lean(), over: () => mover().over(), settle: () => mover().settle() };
  // The upper left corner: the recent rolls and the saved ones.
  const corner = document.createElement('div');
  corner.className = 'dice-corner';
  el.append(corner);
  const past = makeHistory(corner, () => refit());
  const saved = makeSaved(corner, { chosen: myChoice, roll: (choice) => roll(choice), moved: () => refit() });
  sound.mute(localStorage.getItem(SOUND_KEY) === 'off');
  makeHelp(el, {
    on: () => localStorage.getItem(SOUND_KEY) !== 'off',
    /** (On is how it starts, so only off is kept.) */
    turn(on) {
      if (on) localStorage.removeItem(SOUND_KEY);
      else localStorage.setItem(SOUND_KEY, 'off');
      sound.mute(!on);
    },
  });
  const hide = makeHide(el, () => refit());
  // (One more than the usual limit: that stands for any bigger number, so a heap that was slow doesn't make six dice look worse.)
  const smooth = makeSmooth(MOST_DICE + 1, (dice) => {
    if (dice > MOST_DICE && thrown?.landed) warn(`${dice} dice are a lot for this device: they didn\u2019t roll smoothly. It goes better with fewer.`, EXPLAIN_LONG);
  });
  const cards = document.createElement('div');
  cards.className = 'dice-cards';
  // What a screen reader says after a roll: one sentence, and not everything there is to choose from on the card.
  const spoken = document.createElement('p');
  spoken.className = 'dice-spoken';
  spoken.setAttribute('role', 'status');
  el.append(spoken, cards);

  let view: Promise<DieView | null> | null = null; // made for the first dice; null inside = no WebGL here
  let ready: DieView | null = null;
  let thrown: Throw | null = null;
  let hand: Hand | null = null;
  let live: Live | null = null; // only while dice follow the phone
  let hint: HTMLElement | null = null; // what to do, until the first roll
  let busy = false; // dice are being held, thrown or rolling (one that lies still can be grabbed all the same)
  let atKeys = false; // the button for this roll was pressed with a key, so the next one gets the focus
  let landedAt = -TOO_SOON; // when the last roll was finished
  let picked = -1; // which of the chosen dice the next look is for (-1: all of them)
  let frame = 0;
  let reached = false; // whether a die that jumped up is near the glass
  const lens = { is: 0, last: 0 }; // how far it is on its way to the wide lens (0 to 1), and since when
  /** Says something on the card for a while (set by the card that is there). */
  let warn: (text: string, time: number) => void = () => {};
  let ground: SceneryId = 'default';
  /** Where each moving die was in the last picture and when, whether that was in a fire, and when that was last heard. */
  const trails = new WeakMap<Die | Hand, { at: Vec3; time: number; hot: boolean; heard: number }>();
  let later: ReturnType<typeof setTimeout> | undefined; // the timer of getReady()
  /** Stops the sounds that are still planned (set when there are any). */
  let hush = () => {};

  /** How many dice there are now, with the one in the hand. */
  const howMany = () => (thrown?.dice.length || 0) + (hand ? 1 : 0);

  /** The drawing side, made the first time it's needed. */
  const getView = async () => (ready = await (view ||= makeDieView(el, () => animate())));

  /**
   * Gets the chosen dice ready to be drawn, and then their sound, bit by bit and in between other things. Else it would all
   * have to happen in the first picture of the next roll, and the dice would stand still and then jump ahead.
   */
  function getReady() {
    clearTimeout(later);
    later = setTimeout(() => {
      if (busy || !ready) return; // (throwDice does what is left)
      const looks = myLooks();
      if (myThrow().some((type, i) => ready!.prepare(type, designById(looks[i]))) || sound.prepare(overhead.on() ? 'glass' : undefined)) getReady();
    }, 60);
  }

  // ---- Where the dice are

  /** Where a die that has stopped (or will) is seen, in pixels. */
  const seenAt = (d: Die) => ready!.onScreen(d.roll.at(d.roll.seconds).position, MIDDLE);

  /** How close to the viewer the dice are: 0 on the table, 1 held up to show the result. */
  function closeness(t: Throw, now: number): number {
    if (!t.zoom) return 0;
    const k = Math.max(0, Math.min(1, (now - t.zoom.start) / (t.zoom.to ? ZOOM : BACK)));
    return t.zoom.from + (t.zoom.to - t.zoom.from) * (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2); // (starts and ends softly)
  }

  /** Where a die is and how it's turned at `at` seconds of its roll, `m` of the way to being held up close. */
  function poseOf(d: Die, at: number, m: number): Pose {
    const { position: p, rotation } = d.roll.at(at);
    if (!m || !d.close) return { position: p, rotation, spot: MIDDLE };
    const c = d.close;
    /** Part of the way from a to b. */
    const mix = (a: number, b: number) => a + (b - a) * m;
    return {
      position: [mix(p[0], c.position[0]), mix(p[1], c.position[1]), mix(p[2], c.position[2])],
      rotation: blend(rotation, c.rotation, m),
      spot: { x: mix(MIDDLE.x, c.spot.x), y: mix(MIDDLE.y, c.spot.y) },
    };
  }

  /** How far down the buttons along the top of the page reach between two places from left to right, in pixels. 0 when there are none. */
  function roof(from: number, to: number): number {
    const box = el.getBoundingClientRect();
    return Math.max(0, ...[...el.querySelectorAll('.dice-past-open, .dice-saved > button, .scenery-open, .help-open, .dice-hide')].map((b) => {
      const { left, right, top, bottom, height } = b.getBoundingClientRect();
      return height && top - box.top < el.clientHeight / 4 && left - box.left < to && right - box.left > from ? bottom - box.top : 0;
    }));
  }

  /**
   * Finds each die of a finished throw its place up close: as big as fits beside (or above) the card and
   * clear of the buttons along the top and the open lists of recent and saved rolls, in rows when there are several, every number upright and straight in front of the viewer.
   */
  function holdUp(t: Throw) {
    if (!ready || !t.card) return;
    const [w, h] = [el.clientWidth || 1, el.clientHeight || 1];
    const [box, card] = [el.getBoundingClientRect(), t.card.getBoundingClientRect()];
    const [left, top] = [card.left - box.left - 12, card.top - box.top - 12];
    const n = t.dice.length;
    /** The number of dice in a row that makes them the biggest in this much room, and how big that is. */
    const fit = (wide: number, high: number) => Array.from({ length: n }, (_, i) => i + 1)
      .map((cols) => ({ cols, cell: Math.min(wide / cols, high / Math.ceil(n / cols), (h * CLOSE) / 0.88) }))
      .reduce((a, b) => (b.cell > a.cell + 0.5 ? b : a));
    const beside = left > top; // (more room next to the card than above it)
    // (On a phone on its side the eye is in the lower left corner, with the question mark over it.)
    const eye = el.querySelector('.dice-hide')!.getBoundingClientRect();
    const from = Math.max(past.edge(), saved.edge(), beside && eye.top - box.top > h / 2 ? eye.right - box.left - 4 : 0) + 12;
    /** The dice in all the room below `lid`: where their middle is, how many there are in a row and how big they get. */
    const place = (lid: number) => {
      const high = (beside ? h : top) - lid;
      // In the middle of the page, unless they'd be a lot smaller than in all the room left of the card.
      const best = fit(beside ? Math.min(2 * left - w, w - 2 * from) : w - 16, high);
      const all = beside ? fit(left - from, high) : best;
      return { lid, high, ...(all.cell > best.cell * 1.25 ? { middle: (left + from) / 2, ...all } : { middle: w / 2, ...best }) };
    };
    let best = place(12);
    const wide = (best.cols * best.cell) / 2;
    const lid = roof(best.middle - wide, best.middle + wide) + 8;
    if (lid > 12) best = place(lid); // (they'd be under those buttons)
    const { middle, high } = best;
    const rows = Math.ceil(n / best.cols);
    const size = best.cell * 0.88; // (dice with sharp corners are a little bigger than their size)
    const centre = best.lid + high / 2;
    // The same order as on the table: from left to right.
    [...t.dice].sort((a, b) => seenAt(a).x - seenAt(b).x).forEach((d, i) => {
      const row = Math.floor(i / best.cols);
      const inRow = Math.min(best.cols, n - row * best.cols);
      const x = middle + ((i % best.cols) - (inRow - 1) / 2) * best.cell;
      const y = centre + (row - (rows - 1) / 2) * best.cell;
      const front = showSide(shapeOf(d.type), d.roll.number, TO_CAMERA, PICTURE_UP);
      d.close = { position: ready!.heldUp(size), rotation: d.type === 'd6' ? mulQuat(LEAN, front) : front, spot: { x: (x / w) * 2 - 1, y: 1 - (y / h) * 2 } };
    });
  }

  /** Brings the dice close, or back to the table. */
  function zoomTo(t: Throw, to: 0 | 1) {
    const now = performance.now();
    t.zoom = { from: closeness(t, now), to, start: lessMotion() ? now - ZOOM : now };
  }

  /** A free place on the screen for a die to lie, as near to the middle as can be. `taken`: the places of the other dice. `many`: how many there are in all. */
  function pickSpot(taken: Spot[], many: number): Spot {
    const [w, h] = [el.clientWidth || 1, el.clientHeight || 1];
    const size = ready ? ready.onScreen([0, 0.8, 0], MIDDLE).size : 100;
    const [sx, sy] = [(size / w) * 2, (size / h) * 2]; // one die, in screen units (-1 to 1)
    const low = Math.max(-1 + sy * 0.6, many > MOST_DICE ? -0.5 : -1); // (under a heap there has to be room for the hint)
    const free: { spot: Spot; far: number }[] = [];
    const [rows, cols] = [Math.max(3, Math.ceil(1 / sy)), Math.max(6, Math.ceil(1 / sx))]; // (a heap is smaller, so there are more places)
    for (let row = -rows; row <= rows; row++) for (let col = -cols; col <= cols; col++) {
      // Rows like bricks, with a little randomness so it's not always the same place.
      const spot = { x: (col + (row % 2 ? 0.5 : 0)) * sx * 1.12 + (Math.random() - 0.5) * sx * 0.16, y: row * sy * 1.02 + (Math.random() - 0.5) * sy * 0.12 };
      if (Math.abs(spot.x) > 1 - sx * 0.55 || spot.y < low || spot.y > 0.45) continue;
      const near = Math.min(9, ...taken.map((u) => Math.hypot((u.x - spot.x) / sx, (u.y - spot.y) / sy)));
      free.push({ spot, far: Math.hypot(spot.x / sx, spot.y / sy) + (near < 0.95 ? 50 * (1 - near) + 20 : 0) });
    }
    return free.sort((a, b) => a.far - b.far)[0]?.spot || { x: 0, y: 0 };
  }

  /** The same roll, but ending at this point of the screen. */
  function endAt(roll: Roll, spot: Spot): Roll {
    const end = roll.at(roll.seconds).position;
    const place = ready!.under(spot.x, spot.y, end[1]);
    /** Moves a place of the roll along. */
    const moved = (p: Vec3): Vec3 => [p[0] + place[0] - end[0], p[1], p[2] + place[2] - end[2]];
    return { ...roll, at: (t) => { const p = roll.at(t); return { ...p, position: moved(p.position) }; }, motion: (t) => { const m = roll.motion(t); return { ...m, position: moved(m.position) }; } };
  }

  /** Whether a die has stopped, and for how many seconds (below zero: it still rolls). */
  const over = (d: Die, now: number) => d.from + (now - d.start) / 1000 - d.roll.seconds;

  /** Puts dice that lie outside the page (it got smaller, or the phone was turned) back in it. */
  function bringBack(t: Throw) {
    if (!ready || hand || t.dice.some((d) => over(d, performance.now()) < 0)) return;
    const walls = ready.walls();
    /** Whether a die lies between the edges of the page. */
    const inside = (d: Die) => { const [x, , z] = d.roll.at(d.roll.seconds).position; return walls.every((w) => x * w.nx + z * w.nz < w.far + 0.1); };
    /** Where a die is seen, from -1 to 1. */
    const spotOf = (d: Die): Spot => { const { x, y } = seenAt(d); return { x: (x / el.clientWidth) * 2 - 1, y: 1 - (y / el.clientHeight) * 2 }; };
    const taken = t.dice.filter(inside).map(spotOf);
    for (const d of t.dice) {
      if (inside(d)) continue;
      const spot = pickSpot(taken, t.dice.length);
      taken.push(spot);
      d.roll = endAt(d.roll, spot);
    }
  }

  // ---- Water and fire

  /** Whether a hit is in the water of the scenery. */
  function wet(h: Impact): boolean {
    if (h.z === undefined || !ready) return false;
    const { x, y } = ready.onScreen([h.x, 0, h.z], MIDDLE);
    return isWater(ground, x, y, el.clientWidth, el.clientHeight);
  }

  /** Looks where a moving die is, picture by picture, and lets the flames be heard when it gets into a fire. The faster it goes, the louder. */
  function singe(die: Die | Hand, at: Vec3, now: number) {
    if (!ready || !hasFire(ground)) return;
    const seen = trails.get(die);
    const was = seen && now - seen.time < 1000 ? seen : null; // (longer ago: it lay still in between)
    /** Whether it's in a fire at some place. */
    const burns = (p: Vec3) => {
      const { x, y } = ready!.onScreen(p, MIDDLE);
      return p[1] < LOW && isFire(ground, x, y, el.clientWidth, el.clientHeight);
    };
    const hot = burns(at);
    let heard = seen?.heard ?? -AGAIN;
    if (was) {
      const way: Vec3 = [at[0] - was.at[0], at[1] - was.at[1], at[2] - was.at[2]];
      // (Also in between, because a fast die can jump over a small fire from one picture to the next.)
      const through = hot || [0.25, 0.5, 0.75].some((m) => burns([was.at[0] + way[0] * m, was.at[1] + way[1] * m, was.at[2] + way[2] * m]));
      if (through && !was.hot && now - heard >= AGAIN) {
        heard = now;
        const speed = (Math.hypot(...way) * 1000) / Math.max(1, now - was.time);
        sound.flare(at[0], Math.min(1, 0.4 + speed / 25) / Math.sqrt(thrown?.dice.length || 1));
      }
    }
    trails.set(die, { at, time: now, hot, heard });
  }

  // ---- Drawing

  /** Moves the die in the hand along: it follows the pointer a tiny bit late, and tumbles the way the hand moves. Gives what to draw. */
  function carry(h: Hand, now: number): DieShot {
    const dt = Math.min(0.05, (now - h.last) / 1000);
    h.last = now;
    const to = ready!.under(h.x, h.y, HELD);
    const was = h.position;
    const m = 1 - Math.exp(-dt * 24);
    const p: Vec3 = [was[0] + (to[0] - was[0]) * m, was[1] + (to[1] - was[1]) * m, was[2] + (to[2] - was[2]) * m];
    h.position = p;
    const pull = dt ? 0.4 / dt : 0;
    const follow = 1 - Math.exp(-dt * 9);
    const roll: Vec3 = [(p[2] - was[2]) * pull, 0.5, (was[0] - p[0]) * pull];
    h.spin = [h.spin[0] + (roll[0] - h.spin[0]) * follow, h.spin[1] + (roll[1] - h.spin[1]) * follow, h.spin[2] + (roll[2] - h.spin[2]) * follow];
    const q = mulQuat([...h.spin, 0], h.rotation);
    h.rotation = unitQuat([h.rotation[0] + q[0] * dt / 2, h.rotation[1] + q[1] * dt / 2, h.rotation[2] + q[2] * dt / 2, h.rotation[3] + q[3] * dt / 2]);
    return { type: h.type, position: p, rotation: h.rotation, design: h.design, spot: MIDDLE, won: 0, light: 0, solid: 1, close: 0 };
  }

  /** Goes over to the wide lens for dice on the glass, or back, as slowly as the scenery gets blurred. True while it's on its way. */
  function widen(to: boolean, now: number): boolean {
    const goal = to && !lessMotion() ? 1 : 0;
    const step = Math.min(50, now - lens.last) / WIDENS; // (after a pause the last picture is old)
    lens.last = now;
    lens.is = goal > lens.is ? Math.min(goal, lens.is + step) : Math.max(goal, lens.is - step);
    ready?.widen(lens.is ** 2 * (3 - 2 * lens.is));
    return lens.is !== goal;
  }

  /** Moves dice that jump up to the glass apart in the picture, because they're drawn bigger than they are (see apart.ts). `from`: where they really are; `seconds`: since the last picture. */
  function giveRoom(jumps: { die: Die; shot: DieShot; from: Vec3; part: number }[], seconds: number) {
    if (!ready || !jumps.some((j) => j.part)) {
      for (const { die } of jumps) delete die.moved;
      return;
    }
    const fade = Math.exp(-seconds * GLIDE);
    const places = moveApart(jumps.map(({ die: { type, moved }, shot, from, part }) => ({
      from, at: shot.position, reach: shapeOf(type).reach, part,
      // (Less and less of the last time, so they come back to where they really are, and on the table they're there.)
      ...(moved?.part ? { moved: addScaled([0, 0, 0], moved.by, Math.min(fade, part / moved.part)) } : {}),
    })), ready.keep);
    jumps.forEach((j, i) => {
      j.die.moved = { by: addScaled(places[i]!, j.shot.position, -1), part: j.part };
      j.shot.position = places[i]!;
    });
  }

  /** Draws all dice as they are at this moment; true while something still moves. */
  function drawNow(): boolean {
    const now = performance.now();
    const passed = live ? (now - live.last) / 1000 : 0;
    if (live) follow(live, now);
    let moving = Boolean(live);
    const lying = moving && tilt.over();
    const highest = live ? Math.max(0, ...[...live.dice.values()].map((die) => die.near())) : 0;
    reached = highest > (reached ? REACHED / 2 : REACHED);
    // (styles.css shows with these that dice are on the glass: they lie there, or only touch it for a moment, and then it has to be quicker.)
    document.body.classList.toggle('on-glass', lying || reached);
    if (lying || reached) document.body.classList.toggle('jumps', !lying);
    if (widen(lying, now)) moving = true;
    const shots: DieShot[] = [];
    const jumps: Parameters<typeof giveRoom>[0] = [];
    const t = thrown;
    if (t) {
      if (!t.landed && !hand && (!live || (live.still && now - live.still > CALM)) && t.dice.every((d) => over(d, now) >= 0)) land(t);
      // Dice can be grabbed as soon as they lie still, also while others still roll.
      if (!hand) for (const d of t.dice) if (!d.grip && over(d, now) >= 0) addGrip(t, d);
      const m = closeness(t, now);
      if (t.zoom && now - t.zoom.start < (t.zoom.to ? ZOOM : BACK)) moving = true;
      for (const d of t.dice) {
        const ago = over(d, now);
        const { position, rotation, spot } = poseOf(d, ago + d.roll.seconds, m);
        if (!m && (ago < 0 || live)) singe(d, position, now);
        // Lying still: its number lights up over a quarter of a second.
        const light = d.lit ? 1 : Math.max(0, Math.min(1, ago * 4));
        if (light < 1 || ago < 0) moving = true;
        if (ago < 0 && !ready?.inView(position, spot)) continue; // (still behind the viewer)
        // One that doesn't count goes dark and pale while it comes close.
        const gone = d.out ? m : 0;
        const near = (live?.dice.get(d)?.near() ?? 0) ** SOFT;
        const shot: DieShot = { type: d.type, position: near && ready ? ready.lift(position, near) : position, rotation, design: d.design, spot, won: d.roll.number, near: lessMotion() ? 0 : near, light: Math.max(light, live ? m : 0) * (1 - gone), solid: 1 - 0.65 * gone, close: m };
        shots.push(shot);
        if (live) jumps.push({ die: d, shot, from: position, part: near });
      }
    }
    giveRoom(jumps, passed);
    if (hand && ready) { shots.push(carry(hand, now)); singe(hand, hand.position, now); moving = true; }
    // (Dice further from the camera first, so a nearer one covers them.)
    shots.sort((a, b) => dot(a.position, TO_CAMERA) - dot(b.position, TO_CAMERA));
    const many = howMany();
    if (moving) smooth.picture(now, many);
    else smooth.still();
    ready?.draw(shots, !moving, smooth.level(many)); // (the last picture, when all lie still, is the sharpest)
    return moving;
  }

  /** Draws before every screen refresh for as long as something moves. `now`: the first picture right away, instead of at the next refresh. */
  function animate(now = false) {
    cancelAnimationFrame(frame);
    /** One refresh. */
    const tick = () => { if (drawNow()) frame = requestAnimationFrame(tick); };
    if (now) tick();
    else frame = requestAnimationFrame(tick);
  }

  // ---- The hint

  /** Says above the dice what to do with Overhead (`on`), until the phone is held that way or it was there long enough. Else takes it away. */
  function tip(on: boolean) {
    el.querySelector('.dice-tip')?.remove();
    if (!on) return;
    const p = document.createElement('p');
    p.className = 'dice-tip';
    p.setAttribute('role', 'status');
    el.append(p);
    p.textContent = OVERHEAD; // (only now, or a screen reader wouldn't hear it change)
    const start = performance.now();
    const check = setInterval(() => {
      if (p.isConnected && !tilt.over() && performance.now() - start < TIP) return;
      clearInterval(check);
      p.remove();
    }, 200);
  }

  /** Shows under the dice that lie ready what to do with them, and a button to choose others first. The first line is a real button too, so it can also be tapped itself, and reached with the Tab key or a screen reader. */
  function showHint() {
    hint?.remove();
    hint = document.createElement('div');
    hint.className = 'dice-hint';
    hint.innerHTML = `${limit.failed ? '<p>The page stopped with many dice the last time, so the limit is back.</p>' : ''}<button type="button">Tap to roll, or grab and throw</button><button type="button" class="dice-first">Choose dice</button>`;
    const [go, others] = hint.querySelectorAll('button');
    go!.onclick = () => roll();
    others!.onclick = () => {
      const keys = others!.matches(':focus-visible');
      choose();
      if (keys) thrown?.card?.querySelector<HTMLElement>('[data-add]')?.focus();
    };
    el.append(hint);
    fitHint();
  }

  /** Puts the hint just under the lowest die, but never off the page. */
  function fitHint() {
    if (!hint || !ready || !thrown) return;
    const low = Math.max(...thrown.dice.map((d) => { const { y, size } = seenAt(d); return y + size / 2; }));
    hint.style.top = `${Math.min(low + 12, el.clientHeight - hint.offsetHeight - 12)}px`;
  }

  /** Takes the hint away: somebody rolled, grabbed a die or opened the card. */
  function dropHint() {
    hint?.remove();
    hint = null;
  }

  // ---- The card

  /** All dice have stopped: show what came up in the card, and bring the dice close. */
  function land(t: Throw) {
    t.landed = true;
    limit.still();
    landedAt = performance.now();
    busy = false;
    const chance = !live || live.tumble.fair();
    live = null;
    tilt.settle(); // (from here on it has to be tilted again)
    if (!t.rolled && !chance) { showHint(); return; } // (they lay there with their highest number up and only slid along: that's no roll)
    t.rolled = true;
    const order = DICE_TYPES.map((x) => x.type);
    const dice = [...t.dice].sort((a, b) => order.indexOf(b.type) - order.indexOf(a.type));
    const edge = myEdge();
    const result = score(dice.map((d) => ({ type: d.type, number: d.roll.number })), { bonus: myBonus(), edge });
    // A D20 on 20 glows with a pop, one on 1 gets a sad thud. (Not again when only another die was thrown. With both, the pop wins.)
    const moments = dice.map((d, i) => (d.told ? null : momentOf(result.dice[i]!)));
    // (The statistics count every throw once too.)
    const fresh = result.dice.filter((_, i) => !dice[i]!.told);
    dice.forEach((d, i) => Object.assign(d, { out: result.dice[i]!.out, told: true, glows: moments[i] === 'crit' }));
    const moment = moments.includes('crit') ? 'crit' : moments.includes('fumble') ? 'fumble' : null;
    if (moment) hush = sound.moment(moment);
    t.named = dice;
    // (Only this one result gets the name of a saved roll. A next one with the same dice can be for something else.)
    if (t.name) result.name = t.name;
    delete t.name;
    past.add(result, fresh);
    const { natural, bonus } = result;
    const top = result.dice.find((d) => !d.out)!.number; // (of a natural 20 or 1: which of the two)
    const alone = dice.length === 1 && !bonus;
    // (A D10 on its own has a 0 for ten, and the one with tens 00 for a hundred. The card says so, or it would seem to be wrong.)
    const side = sideText(dice[0]!.type, dice[0]!.roll.number);
    // Several dice or a bonus: what each one shows, under the total. (Of a heap only how many there are: the dice themselves show the rest.)
    const each = alone ? (side === String(result.total) ? '' : `<p class="dice-each">The ${side} counts as ${result.total}</p>`) : dice.length > MOST_LISTED ? `<p class="dice-each"><span>${dice.length} dice${bonus ? `, bonus ${signed(bonus)}` : ''}</span></p>` : `<p class="dice-each">${eachDie(result)}</p>`;
    // (A natural 20 with a bonus says both: "Natural 20", and the total.)
    // (When a D20 is out, the card says why.)
    const why = !result.dice.some((d) => d.out) ? 'You rolled' : edge === 'advantage' ? 'Advantage' : 'Disadvantage';
    const said = natural ? (bonus ? `Natural ${top}` : 'Natural') : why;
    const card = makeCard(`<div class="dice-said"><span>${said}</span><b>${result.total}</b></div>${each}`, t);
    if (result.name) {
      const name = document.createElement('p');
      name.className = 'dice-name';
      name.textContent = result.name; // (somebody typed it, so it goes in as plain text)
      card.prepend(name);
    }
    spoken.textContent = resultText(result, edge);
    if (atKeys && document.activeElement === document.body) card.querySelector<HTMLElement>('[data-roll]')!.focus();
    atKeys = false;
    if (natural) card.classList.add(top === 20 ? 'crit' : 'fumble');
    holdUp(t);
    zoomTo(t, 1);
    for (const d of t.dice) if (d.grip) fitGrip(t, d);
  }

  /** Puts the card on the page with everything to choose from, and slides it in. */
  function makeCard(html: string, t: Throw): HTMLElement {
    dropHint();
    const card = document.createElement('div');
    card.className = 'dice-card';
    card.innerHTML = html;
    card.append(chooser(t, card));
    t.card?.remove();
    t.card = card;
    cards.append(card);
    void card.offsetWidth; // (so it slides in instead of just being there)
    card.classList.add('on');
    return card;
  }

  /**
   * What the card has to choose from: how many of each die to roll next (tap one to add it, or the
   * minus over it to take one away) and whether there is a limit to that, a bonus, advantage or disadvantage, shaking and gravity, and the look of the dice. With several dice
   * there is a row to say which one the look is for: all of them, or a single one. The dice lying there
   * get it at once. All of it is kept for next time. On a phone the looks take the room the dice need, so there
   * they are behind a button with an arrow and stand in the place of the rest, and every new card starts without them (styles.css says what a phone is).
   */
  function chooser(t: Throw, card: HTMLElement): HTMLElement {
    const box = document.createElement('div');
    box.className = 'dice-choose';
    box.innerHTML = `
      <div class="dice-limit"><button type="button" class="dice-switch" data-limit aria-describedby="dice-warning">No dice limit</button><p id="dice-warning">${WARNING}<span>Many dice can make your device slow and hot, or crash the page.</span></p></div>
      <div class="dice-set" role="group" aria-label="Dice to roll">${DICE_TYPES.map((x) => `<div>
        <button type="button" class="dice-less" data-less="${x.type}" title="One ${x.name} less"></button>
        <button type="button" data-add="${x.type}" title="Add a ${x.title}" aria-label="Add a ${x.title}"><img alt="" draggable="false" width="32" height="32"><span>${x.name}</span></button></div>`).join('')}</div>
      <p class="dice-why" role="status"></p>
      <div class="dice-extra">
        <div role="group" aria-label="Bonus"><button type="button" data-bonus="-1" title="Bonus 1 lower" aria-label="Bonus 1 lower">\u2212</button><span aria-live="polite">Bonus <b></b></span><button type="button" data-bonus="1" title="Bonus 1 higher" aria-label="Bonus 1 higher">+</button></div>
        <div class="dice-edge" role="group" aria-label="Two D20s, one counts">${(['Advantage', 'Disadvantage'] as const).map((x) => `<button type="button" class="dice-switch" data-edge="${x.toLowerCase()}" aria-label="${x}">${x.slice(0, 3)}<span>${x.slice(3)}</span></button>`).join('')}</div>
        ${shake.possible || tilt.possible ? '<div class="dice-move">' : ''}
        ${shake.possible ? '<button type="button" class="dice-switch" data-shake title="Shake your device to roll">Shake</button>' : ''}
        ${tilt.possible ? '<button type="button" class="dice-switch" data-gravity title="Tilt your device to move the dice">Gravity</button><button type="button" class="dice-switch" data-overhead title="Like Gravity, but the dice also fall onto the glass when you hold your device over your face, or jump up to it when you bounce them">Overhead</button>' : ''}
        ${shake.possible || tilt.possible ? '</div>' : ''}
      </div>
      <div class="dice-do"><button type="button" class="dice-go" data-roll></button><button type="button" class="dice-switch dice-more" data-looks aria-expanded="false" aria-controls="dice-looks">Looks${ARROW}</button></div>
      <div class="dice-looks" id="dice-looks">
      <div class="dice-which" role="group" aria-label="Which dice get the look"><span>The look of your die</span><button type="button" data-die="-1" title="Give all dice the same look">All</button>${Array.from({ length: Math.max(MOST_DICE, limit.most()) }, (_, i) => `<button type="button" data-die="${i}"><img alt="" draggable="false" width="28" height="28"></button>`).join('')}</div>
      <div class="dice-pick" role="group" aria-label="Choose the look of your dice">${DESIGNS.map((x) => `<button type="button" data-id="${x.id}" title="${x.name}" aria-label="${x.name}"><img data-look="${x.id}" src="${diePicture(x.id, 'd20')}" alt="" draggable="false" width="30" height="30"></button>`).join('')}<span></span></div>
      </div>`;
    const name = box.querySelector<HTMLElement>('.dice-pick > span')!;
    /** Puts a die's little picture in an image. */
    const picture = (img: HTMLImageElement, look: string, type: DieType) => { img.dataset.look = look; img.src = diePicture(look, type); };
    /** The look that is chosen now, for all dice or the picked one. Undefined when all are picked and they don't look the same. */
    const look = () => { const looks = myLooks(); return picked >= 0 ? looks[picked] : looks.find((x) => looks.every((y) => x === y)); };
    /** Writes under the looks which one it is, or the one that is pointed at, and with several dice also whose it is. */
    const say = (id = look()) => {
      const dice = myThrow();
      const whose = dice.length < 2 ? '' : picked < 0 ? 'All dice: ' : `${nameOf(dice[picked]!)}: `;
      name.textContent = id ? whose + designById(id).name : 'Mixed looks';
    };
    /** Gives the numbers in the card the colours of the dice they belong to. A total of dice that look different stays gold. */
    const colour = () => {
      const counts = (t.named || t.dice).filter((d) => !d.out);
      if (counts.length && counts.every((d) => d.design === counts[0]!.design)) card.style.setProperty('--ink', counts[0]!.design.text);
      else card.style.removeProperty('--ink');
      card.querySelectorAll<HTMLElement>('.dice-each b').forEach((b, i) => { b.style.color = t.named?.[i]?.design.text || ''; }); // (after the dice comes the bonus)
    };
    const why = box.querySelector<HTMLElement>('.dice-why')!;
    let whyTimer: ReturnType<typeof setTimeout> | undefined;
    /** Says for a moment on the card why a press did nothing. */
    const explain = (text = '', time = EXPLAIN) => {
      clearTimeout(whyTimer);
      why.textContent = text;
      if (text) whyTimer = setTimeout(explain, time);
    };
    /** Makes the bonus one higher or lower, and says whether that could be. */
    const step = (by: number) => {
      const bonus = myBonus() + by;
      if (Math.abs(bonus) > MOST_BONUS) return false;
      localStorage.setItem(BONUS_KEY, String(bonus));
      return true;
    };
    warn = (text, time) => { if (card.isConnected) explain(text, time); };
    let holding: ReturnType<typeof setTimeout> | undefined; // the bonus goes on while its button is held, and so do the dice when there is no limit
    let high = 0; // how high the card was after the last press
    let held = false; // it did, so the click at the end doesn't count as one more
    /** Adds a die, and says whether there was room for it. */
    const more = (type: DieType) => {
      const [set, looks] = [myDice(), myLooks()];
      if (myThrow().length >= limit.most()) return false;
      // (Before the second D20 of advantage or disadvantage, which always comes last.)
      const same = looks[myThrow().indexOf(type)] || myDesign().id;
      keepDice(t, [...set, type], looks.toSpliced(set.length, 0, same), (i) => (i < set.length ? i : i + 1));
      return true;
    };
    /** Takes a die away, and says whether that could be. The picked die goes, if it is one of these; otherwise the one that was added last. */
    const fewer = (type: DieType) => {
      const [set, looks] = [myDice(), myLooks()];
      const gone = set[picked] === type ? picked : set.lastIndexOf(type);
      if (gone < 0 || set.length < 2) return false;
      keepDice(t, set.toSpliced(gone, 1), looks.toSpliced(gone, 1), (i) => (i === gone ? -1 : i > gone ? i - 1 : i));
      return true;
    };
    /** Switches the limit on the number of dice off, or on again. Then the first dice stay, as many as there can be. */
    const turnLimit = (on: boolean) => {
      const next = { ...myChoice(), dice: on ? backToLimit(myDice(), myEdge()) : myDice() };
      const many = myDice().length;
      if (next.dice.length < many) chooseAll(next);
      limit.turn(on);
      if (next.dice.length < many) for (const d of t.dice) if (d.place >= next.dice.length) d.place = -1;
      const row = box.querySelector('.dice-which')!;
      // (The card was made with as many little pictures as there could be dice.)
      for (let i = row.querySelectorAll('[data-die]').length - 1; i < limit.most(); i++) {
        const one = row.lastElementChild!.cloneNode(true) as HTMLElement;
        one.dataset.die = String(i);
        row.append(one);
      }
    };
    /** Shows the choice as it is now. */
    const show = () => {
      const [set, dice, looks] = [myDice(), myThrow(), myLooks()];
      if (dice.length < 2 || picked >= dice.length) picked = -1;
      colour();
      say();
      const switched = box.querySelector<HTMLElement>('[data-limit]')!;
      switched.setAttribute('aria-pressed', String(!limit.on()));
      // (On a phone it's only there when it matters: with as many dice as there can be, or when it's off. See styles.css.)
      box.classList.toggle('full', !limit.on() || dice.length >= MOST_DICE);
      box.querySelector<HTMLElement>('.dice-which > span')!.hidden = dice.length > 1;
      for (const b of box.querySelectorAll<HTMLElement>('[data-die]')) {
        const i = Number(b.dataset.die);
        b.setAttribute('aria-pressed', String(i === picked));
        b.hidden = dice.length < 2 || i >= dice.length;
        if (i < 0) continue;
        if (b.hidden) continue;
        picture(b.querySelector('img')!, looks[i]!, dice[i]!);
        b.title = `Only this ${nameOf(dice[i]!)}`;
        b.setAttribute('aria-label', `Die ${i + 1}, ${nameOf(dice[i]!)}, ${designById(looks[i]).name}`);
      }
      const [bonus, edge] = [myBonus(), myEdge()];
      const go = box.querySelector<HTMLElement>('[data-roll]')!;
      const text = `Roll ${rollText(myChoice())}`;
      // (While the controls are hidden it only says "Roll", to stay small with many dice.)
      go.innerHTML = `Roll<span class="dice-what">${text.slice(4)}</span>`;
      go.setAttribute('aria-label', text);
      saved.show();
      box.querySelector('.dice-extra b')!.textContent = signed(bonus);
      for (const b of box.querySelectorAll<HTMLButtonElement>('[data-bonus]')) b.disabled = Math.abs(bonus + Number(b.dataset.bonus)) > MOST_BONUS;
      for (const b of box.querySelectorAll<HTMLButtonElement>('[data-edge]')) {
        b.setAttribute('aria-pressed', String(b.dataset.edge === edge));
        // (Not really switched off, or a press couldn't tell why it does nothing.)
        b.setAttribute('aria-disabled', String(!canHaveAdvantage(set, limit.most())));
        b.title = !canHaveAdvantage(set, limit.most()) ? NO_EDGE : `Rolls two D20s, and the ${b.dataset.edge === 'advantage' ? 'higher' : 'lower'} one counts`;
      }
      box.querySelector('[data-shake]')?.setAttribute('aria-pressed', String(shake.on()));
      for (const [name, mover] of [['gravity', gravity], ['overhead', overhead]] as const) {
        const b = box.querySelector(`[data-${name}]`);
        b?.setAttribute('aria-pressed', String(mover.on()));
        b?.classList.toggle('waits', mover.on() && justCame());
      }
      for (const b of box.querySelectorAll<HTMLElement>('[data-id]')) b.setAttribute('aria-pressed', String(b.dataset.id === look()));
      for (const b of box.querySelectorAll<HTMLButtonElement>('[data-add]')) {
        const type = b.dataset.add as DieType;
        const many = set.filter((x) => x === type).length;
        picture(b.querySelector('img')!, looks[dice.indexOf(type)] || myDesign().id, type); // (the look that one more gets)
        b.classList.toggle('on', many > 0);
        b.setAttribute('aria-disabled', String(dice.length >= limit.most()));
        // The minus also tells how many there are. A die that's alone can't go, so it has none.
        const less = b.previousElementSibling as HTMLButtonElement;
        const none = !many || set.length < 2;
        if (none && document.activeElement === less) b.focus(); // (with the keys you stay with this die)
        less.classList.toggle('none', none);
        less.innerHTML = `\u2212<b>${many}</b>`;
        less.setAttribute('aria-label', `One ${nameOf(type)} less, now ${many}`);
      }
    };
    // (An error of a picture is only heard on the way down, hence the true.)
    box.addEventListener('error', (e) => {
      const img = e.target as HTMLImageElement;
      if (!img.src.startsWith('data:')) img.src = outline(designById(img.dataset.look));
    }, true);
    box.onpointermove = (e) => say((e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id);
    box.onpointerleave = () => { say(); clearTimeout(holding); };
    box.onpointerdown = (e) => {
      tilt.settle(); // (a phone moves a bit when it's tapped)
      clearTimeout(holding);
      held = false;
      high ||= card.offsetHeight;
      const { bonus: by, add, less } = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset || {};
      if (e.button || !(by || (!limit.on() && (add || less)))) return;
      /** One step further, and the next one soon after. */
      const go = () => {
        if (!card.isConnected || !(by ? step(Number(by)) : add ? more(add as DieType) : fewer(less as DieType))) return;
        held = true;
        show();
        holding = setTimeout(go, STEP);
      };
      holding = setTimeout(go, HOLD);
    };
    box.onpointerup = box.onpointercancel = () => clearTimeout(holding);
    box.onclick = (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!button) return;
      high ||= card.offsetHeight;
      const { id, add, less, bonus, die, edge } = button.dataset;
      if ('roll' in button.dataset) { roll(); return; }
      explain(button.getAttribute('aria-disabled') !== 'true' ? '' : edge ? NO_EDGE : `${limit.most()} dice is the most${myEdge() ? `, with the second D20 of ${myEdge()}` : ''}${limit.on() ? '. Press \u201cNo dice limit\u201d for more' : ''}`);
      const [set, looks] = [myDice(), myLooks()];
      const sensor = 'shake' in button.dataset ? shake : 'gravity' in button.dataset ? gravity : 'overhead' in button.dataset ? overhead : null;
      if (sensor) {
        const [label, want] = [sensor === shake ? 'Shake' : sensor === gravity ? 'Gravity' : 'Overhead', !sensor.on()];
        if (want && sensor !== shake) void (sensor === gravity ? overhead : gravity).turn(false); // (only one of these two can be on)
        if (want) void sound.unlock(); // (tilting is no tap, so the sound has to be allowed now)
        // (Asked right in this tap, as an iPhone wants it. The answer may take a while.)
        void sensor.turn(want).then((on) => { show(); if (want && !on) explain(`${label} needs the motion sensor, and the browser didn\u2019t allow it. Close this page completely, open it again, and allow it when it asks.`, EXPLAIN_LONG); if (want && on && sensor !== shake) loosen(null, true); tip(want && on && sensor === overhead); }); // (the dice drop right away, to show that it's on)
      } else if ('looks' in button.dataset) {
        button.setAttribute('aria-expanded', String(box.classList.toggle('looks-open')));
      } else if ('limit' in button.dataset) {
        turnLimit(!limit.on());
      } else if (edge && canHaveAdvantage(set, limit.most())) {
        localStorage.setItem(EDGE_KEY, myEdge() === edge ? 'off' : edge); // (only one of the two can be on)
      } else if (bonus) {
        if (!held) step(Number(bonus));
        held = false;
      } else if (id) {
        localStorage.setItem(DESIGN_KEY, id);
        localStorage.setItem(LOOKS_KEY, looks.map((x, i) => (picked < 0 || i === picked ? id : x)).join(','));
        for (const d of t.dice) if (picked < 0 || d.place === picked) d.design = designById(id);
      } else if (die) {
        picked = Number(die);
      } else if (add || less) {
        if (!held) (add ? more : fewer)((add || less) as DieType);
        held = false;
      }
      show();
      if (e.detail) (document.activeElement as HTMLElement | null)?.blur?.(); // (a real click: so space and Enter roll again. With the keys you stay where you are.)
      getReady();
      if (card.offsetHeight !== high) refit(); // (the looks, the row to pick a die or the one with the limit came or went: the dice up close get the room that is left)
      high = card.offsetHeight;
      animate();
    };
    show();
    return box;
  }

  /** Keeps another choice of dice with their looks. `moved` says at which place each die is now (-1: gone), so the ones lying there still know which they are. */
  function keepDice(t: Throw, set: DieType[], looks: string[], moved: (place: number) => number) {
    localStorage.setItem(SET_KEY, set.join(','));
    localStorage.setItem(LOOKS_KEY, looks.join(','));
    for (const d of t.dice) d.place = moved(d.place);
    picked = moved(picked);
  }

  /** Chooses all of this for the next roll, in the looks that dice of the same kind have now. */
  function chooseAll(next: Choice) {
    const all = thrownSet(next.dice, next.edge, MOST_EVER);
    const looks = moveLooks(myThrow(), myLooks(), all, myDesign().id);
    if (all.length > MOST_DICE) limit.turn(false); // (a roll saved without the limit)
    localStorage.setItem(SET_KEY, next.dice.join(','));
    localStorage.setItem(LOOKS_KEY, looks.join(','));
    localStorage.setItem(BONUS_KEY, String(next.bonus));
    localStorage.setItem(EDGE_KEY, next.edge || 'off');
    picked = -1;
    saved.show();
  }

  // ---- Throwing

  /** Takes the dice off the table, with their card and what they are grabbed by. */
  function clear() {
    const here = document.activeElement;
    atKeys = Boolean(here && (hint?.contains(here) || thrown?.card?.contains(here)) && here.matches(':focus-visible'));
    dropHint();
    spoken.textContent = '';
    thrown?.card?.remove();
    for (const d of thrown?.dice || []) d.grip?.remove();
    thrown = null;
    live = null;
  }

  /** Throws the chosen dice in their looks, unless dice are still rolling. (Ones that only follow the tilted phone don't have to stop first.) `next` is a saved roll to choose first, which gives the result its name. Says whether it could. */
  function roll(next?: SavedRoll): boolean {
    if (busy && (!live || hand)) return false;
    busy = true;
    live = null;
    throwDice(next).catch((err) => { busy = false; console.warn(err); });
    return true;
  }

  /** Somebody can't wait: the dice that still roll lie still at once, with the number they were going to show anyway. Says whether there was something to hurry. */
  function hurry(): boolean {
    const [t, now] = [thrown, performance.now()];
    if (!busy || !t || t.landed || live || hand) return false;
    const rolling = t.dice.filter((d) => over(d, now) < 0);
    if (!rolling.length || rolling.some((d) => now - d.start < HURRY)) return true; // (only just thrown: nothing happens)
    hush();
    for (const d of rolling) d.start += over(d, now) * 1000;
    animate();
    return true;
  }

  /** Works the whole roll out, then plays it back: the picture by the clock, and the sounds planned ahead. */
  async function throwDice(next?: SavedRoll) {
    const [v, loud] = await Promise.all([getView(), sound.unlock()]);
    if (hand) return; // (a die was grabbed in that short moment: letting go of it is the roll)
    clear();
    if (next) chooseAll(next); // (only now: until here the old dice could still get their result, with the old bonus)
    const calm = !v || lessMotion();
    const [types, looks] = [myThrow(), myLooks()];
    v?.resize(types.length);
    limit.busy(types.length);
    const speed = el.clientHeight > el.clientWidth ? 20 : 16;
    // Several dice are thrown together and hit each other. (Without WebGL there are no edges to keep them in.)
    const rolls = types.length > 1 ? rollDice(types, speed, v?.walls() || []) : [rollDie(types[0]!, speed)];
    // (Usually this is done already, see getReady. It has to be before the clock starts.)
    types.forEach((type, i) => v?.prepare(type, designById(looks[i])));
    // They are thrown from behind the viewer: start just before the first one comes into the picture.
    let from = 0;
    while (v && !calm && from < 2 && !rolls.some((r) => v.inView(r.at(from).position, MIDDLE))) from += 1 / 60;
    from = Math.max(0, from - 0.05);
    const start = performance.now();
    // (Without motion they start at the end: the dice lying there.)
    const dice = rolls.map((roll, i): Die => ({ type: types[i]!, design: designById(looks[i]), place: i, roll, from: calm ? roll.seconds : from, start, grip: null }));
    thrown = { dice, landed: false, rolled: true, card: null, name: next?.name };
    if (loud && !calm) playSounds(rolls, from);
    animate();
  }

  // ---- Tilting the phone

  /**
   * The phone was tilted, or flicked in some direction: the dice get loose, and from now on follow() moves them, picture by
   * picture. Dice that are held up close fall down to the table first. Their card goes away, and once all of them lie
   * still again that counts as a new roll.
   */
  function loosen(flick?: { x: number; z: number } | null, anyway = false) {
    const t = thrown;
    const now = performance.now();
    if (justCame() && !anyway) return;
    if (!t?.dice.length || !ready || hand || live || (busy && t.landed)) return; // (busy but landed: a roll is about to start)
    const ages = t.dice.map((d) => over(d, now));
    if (t.dice.some((d, i) => ages[i]! < 0 && (now - d.start < FLYING || ages[i]! + d.roll.seconds < d.roll.touches))) return;
    ready.resize(howMany());
    const m = closeness(t, now);
    if (m && m < 0.5) return; // (they are only just coming up, or still going down)
    const down = tilt.over(); // (the screen faces down)
    const tumble = makeTumble(t.dice.map((d, i) => ({ type: d.type, motion: d.roll.motion(ages[i]! + d.roll.seconds), rests: ages[i]! >= 0, fair: t.rolled, ...(m ? floating(d, m, down) : {}) })), ready.walls(), tilt.lean(), Math.random, overhead.on() ? ready.glass() : null, down);
    if (flick) tumble.flick(flick);
    if (tumble.still()) return; // (all of them lie at that edge already)
    busy = true;
    hush();
    dropHint();
    if (t.zoom?.to) zoomTo(t, 0); // (only their light and shadow still go by that)
    t.card?.remove();
    t.card = null;
    t.landed = false;
    live = { tumble, dice: new Map(), last: now, still: 0 };
    t.dice.forEach((d, i) => {
      const die = tumble.dice[i]!;
      const rests = die.rests();
      d.grip?.remove();
      Object.assign(d, { grip: null, close: undefined, roll: liveRoll(die, rests), from: 0, start: now, lit: rests, told: false });
      live!.dice.set(d, die);
    });
    animate();
  }

  /** Whether a result came up only just now, and nobody should lose it by moving the phone. */
  const justCame = () => Boolean(thrown?.landed && thrown.rolled) && performance.now() - landedAt < SHOWN;

  /** The phone was shaken with gravity on: throws the dice that are there up from the table, on top of how the movement already pushes them, instead of new ones from outside. Says whether there were any to throw. */
  function shakeUp(hard: number): boolean {
    loosen();
    if (!live || hand) return Boolean(live);
    live.tumble.shake(hard);
    return true;
  }

  /**
   * A die held up close (`m` of the way) as one that really is that high over the table, and the place under it to fall to. Up
   * close every die is drawn as if it were in the middle of the picture. So here it's turned a little, to look just the same.
   */
  function floating(d: Die, m: number, over: boolean): { motion: Motion; onto: Vec3 } {
    const { position, rotation, spot } = poseOf(d, d.roll.seconds, m);
    const seen = ready!.onScreen(position, spot);
    const [x, y] = [(seen.x / el.clientWidth) * 2 - 1, 1 - (seen.y / el.clientHeight) * 2];
    const high = ready!.heldUp(seen.size, x, y);
    const eye = ready!.heldUp(Infinity);
    const turn = turnTo(TO_CAMERA, unit([eye[0] - high[0], eye[1] - high[1], eye[2] - high[2]]), PICTURE_UP);
    return { motion: { position: high, rotation: mulQuat(turn, rotation), velocity: [0, 0, 0], spin: [0, 0, 0] }, onto: over ? ready!.inFront(x, y, OFF_GLASS) : ready!.under(x, y, shapeOf(d.type).rest) };
  }

  /** A roll that is still being made: it tells where the die is right now, whatever moment is asked for, and has no end until the die lies still. */
  const liveRoll = (die: TumblingDie, rests: boolean): Roll => ({
    /** What is on top now. */
    get number() { return die.number(); },
    seconds: rests ? 0 : Infinity,
    at: () => die.motion(),
    motion: () => die.motion(),
    impacts: [],
    touches: 0,
    moved: true,
  });

  /** Moves the loose dice on to this moment, with their sounds. One that stops can be grabbed, until it gets going again. */
  function follow(l: Live, now: number) {
    const hits = l.tumble.go((now - l.last) / 1000, tilt.lean(), tilt.over());
    l.last = now;
    l.still = l.tumble.still() ? l.still || now : 0;
    // (Dice that jump up hit the glass too, while others hit the table.)
    for (const glass of [true, false]) {
      const heard = hits.filter((h) => (tilt.over() || Boolean(h.glass)) === glass);
      if (heard.length) sound.play(heard.sort((a, b) => b.force - a.force).slice(0, MOST_DICE), 0, 1 / Math.sqrt(l.dice.size), glass ? 'glass' : undefined);
    }
    for (const [d, die] of l.dice) {
      const rested = d.roll.seconds < Infinity;
      if (die.rests() === rested) continue;
      d.roll.seconds = rested ? Infinity : (now - d.start) / 1000;
      if (!rested) continue;
      d.lit = false;
      d.grip?.remove();
      d.grip = null;
    }
  }

  /** Plans the sounds of these rolls, which are `from` seconds under way, instead of any that were still planned. */
  function playSounds(rolls: Roll[], from: number) {
    hush();
    hush = sound.play(rolls.flatMap((r) => r.impacts), from, 1 / Math.sqrt(rolls.length));
  }

  /** The start: the dice already lie in the middle, highest number up. Without WebGL there is only the card to roll from. */
  async function layDice() {
    const v = await getView();
    if (busy || thrown) return;
    if (!v) { choose(); return; }
    const [types, looks] = [myThrow(), myLooks()];
    v.resize(types.length);
    limit.busy(types.length);
    limit.still();
    const spots: Spot[] = [];
    for (const _ of types) spots.push(pickSpot(spots, types.length));
    // Moved together so that their middle is the middle of the page.
    /** The average of some numbers. */
    const average = (list: number[]) => list.reduce((n, x) => n + x, 0) / list.length;
    const [mx, my] = [average(spots.map((p) => p.x)), average(spots.map((p) => p.y))];
    const dice = types.map((type, i): Die => {
      const roll = endAt(rollDie(type, 16, Math.random, type === 'd100' ? 9 : Number(type.slice(1))), { x: spots[i]!.x - mx, y: spots[i]!.y - my });
      return { type, design: designById(looks[i]), place: i, roll, from: roll.seconds, start: performance.now(), grip: null };
    });
    thrown = { dice, landed: true, rolled: false, card: null };
    showHint();
    animate();
  }

  /** The card without a roll: dice lying there stay as they are. Hidden controls come back, because this card is nothing else. */
  function choose() {
    if (busy) return;
    hide.show();
    thrown ||= { dice: [], landed: true, rolled: false, card: null };
    if (!thrown.card) makeCard('<div class="dice-said"><span>Your dice</span></div>', thrown);
    animate();
  }

  // ---- Grabbing

  /** Puts the grip where the die is seen, or will be once it's close. Up close, one that doesn't count also says so (in styles.css). The glow of a 20 is part of the grip too, so that goes wherever the grip goes. */
  function fitGrip(t: Throw, d: Die) {
    if (!d.grip || !ready) return;
    const close = d.close && t.zoom?.to ? d.close : null;
    const { x, y, size } = close ? ready.onScreen(close.position, close.spot) : seenAt(d);
    d.grip.classList.toggle('dice-out', Boolean(close && d.out));
    d.grip.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
    d.grip.classList.toggle('crit', Boolean(t.landed && d.glows));
  }

  /**
   * Something round over a die where it lies, to grab it by with a mouse, pen or finger (the canvas
   * itself lets every press through). A press that hardly moves is a tap, which rolls all dice.
   */
  function addGrip(t: Throw, d: Die) {
    if (!ready) return;
    const grip = document.createElement('div');
    grip.className = 'dice-grip';
    d.grip = grip;
    fitGrip(t, d);
    el.append(grip);
    let down: { id: number; x: number; y: number } | null = null;
    let holding = false;
    /** The pointer's place on the table, -1 to 1. */
    const place = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      return { x: Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width) * 2 - 1)), y: Math.max(-1, Math.min(1, 1 - ((e.clientY - box.top) / box.height) * 2)) };
    };
    grip.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button || hand) return;
      down = { id: e.pointerId, x: e.clientX, y: e.clientY };
      grip.setPointerCapture(e.pointerId);
    });
    grip.addEventListener('pointermove', (e) => {
      if (e.pointerId !== down?.id) return;
      const now = performance.now();
      const at = place(e);
      if (!holding) {
        if (hand || Math.hypot(e.clientX - down.x, e.clientY - down.y) < PICK_UP * growth(el.clientWidth, el.clientHeight)) return;
        holding = busy = true;
        hand = { ...take(t, d), ...at, trail: [], last: now };
        el.classList.add('dice-holding');
        animate();
      }
      Object.assign(hand!, at);
      hand!.trail.push({ t: now, ...at });
      while (hand!.trail.length > 2 && now - hand!.trail[0]!.t > SWING) hand!.trail.shift();
    });
    /** The pointer is up (or gone): the die leaves the hand, or it was a tap. */
    const up = (e: PointerEvent) => {
      if (e.pointerId !== down?.id) return;
      down = null;
      if (!holding) { if (e.type === 'pointerup' && performance.now() - landedAt > TOO_SOON) roll(); return; }
      letGo(hand!);
      grip.remove(); // (its die is another one now, with its own grip)
    };
    grip.addEventListener('pointerup', up);
    grip.addEventListener('lostpointercapture', up);
  }

  /** Takes a die off the table and into the hand, as it lay there. The others go back to the table and wait for it. */
  function take(t: Throw, d: Die): Pick<Hand, 'type' | 'design' | 'place' | 'position' | 'rotation' | 'spin'> {
    ready!.resize(howMany());
    dropHint();
    const m = closeness(t, performance.now());
    const { position, rotation, spot } = poseOf(d, d.roll.seconds, m);
    const seen = ready!.onScreen(position, spot);
    t.dice = t.dice.filter((x) => x !== d);
    if (live?.dice.has(d)) { live.tumble.drop(live.dice.get(d)!); live.dice.delete(d); }
    for (const x of t.dice) { x.grip?.remove(); x.grip = null; }
    if (m) zoomTo(t, 0);
    t.card?.remove();
    t.card = null;
    t.landed = false;
    const [x, y] = [(seen.x / el.clientWidth) * 2 - 1, 1 - (seen.y / el.clientHeight) * 2];
    return { type: d.type, design: d.design, place: d.place, position: m ? ready!.heldUp(seen.size, x, y) : ready!.under(x, y, position[1]), rotation, spin: [0, 0, 0] };
  }

  /**
   * The hand opens: the die drops, or flies the way the hand was moving. It's always a new, fair roll.
   * Dice in its way are pushed aside or, when they still roll, hit: from this moment on, all of them get a new recording.
   */
  function letGo(h: Hand) {
    hand = null;
    el.classList.remove('dice-holding');
    const v = ready!;
    const t = thrown!;
    const start = performance.now();
    // The swing: how far the pointer went over the table in its last moments. A hand that held still first just drops the die.
    const swing = h.trail.filter((p) => start - p.t <= SWING);
    let velocity: Vec3 = [0, 0, 0];
    if (swing.length > 1) {
      const [a, b] = [swing[0]!, swing[swing.length - 1]!];
      const [from, to] = [v.under(a.x, a.y, HELD), v.under(b.x, b.y, HELD)];
      const seconds = Math.max(0.016, (start - a.t) / 1000);
      velocity = [(to[0] - from[0]) / seconds, 0, (to[2] - from[2]) / seconds];
    }
    const others = t.dice.map((d) => {
      const at = d.from + (start - d.start) / 1000;
      return { type: d.type, motion: d.roll.motion(at), lying: at >= d.roll.seconds, flying: at < d.roll.touches };
    });
    live = null; // (from here on it's an ordinary throw)
    const [roll, ...rest] = rollFromHand(h.type, { position: h.position, velocity, rotation: h.rotation }, v.walls(), Math.random, others);
    const calm = lessMotion();
    t.dice.forEach((d, i) => {
      if (!rest[i]!.moved) return; // (nothing hits this one: it just lies there)
      Object.assign(d, { roll: rest[i]!, from: calm ? rest[i]!.seconds : 0, start, lit: others[i]!.lying });
    });
    const flying: Die = { type: h.type, design: h.design, place: h.place, roll: roll!, from: calm ? roll!.seconds : 0, start, grip: null };
    if (trails.has(h)) trails.set(flying, trails.get(h)!); // (let go right over a fire: that was heard already)
    t.dice.push(flying);
    limit.busy(t.dice.length);
    hush();
    // (The sound may take a moment longer here than in throwDice, because the dice don't wait for it: it joins in where they are.)
    if (!calm) void sound.unlock(1000).then((loud) => { if (loud && thrown === t && !hand && !live) playSounds([roll!, ...rest.filter((r) => r.moved)], (performance.now() - start) / 1000); });
    animate();
  }

  /** Finds the dice lying there their place again, and draws them (`now`: right away). */
  function refit(now = false) {
    if (thrown) {
      if (live && ready) live.tumble.fit(ready.walls(), ready.glass());
      bringBack(thrown);
      if (thrown.zoom?.to) holdUp(thrown);
      for (const d of thrown.dice) fitGrip(thrown, d);
      fitHint();
    }
    animate(now);
  }
  // Another size (full screen, a turned phone): everything has to fit again. The window's own resize event isn't enough for
  // that: while a phone turns, the page can have a size halfway when it comes, and no second one tells about the real size.
  // The dice were then drawn for the wrong shape and stretched. This looks at the table itself, so it hears of every size it
  // gets. It's told just before the browser shows the page, so drawing right away means the old picture is never seen stretched.
  new ResizeObserver(() => { ready?.resize(howMany()); refit(true); }).observe(el);

  /** Lays the dice down, and only notes it when that fails. */
  const lay = () => { layDice().catch((err) => console.warn(err)); };
  /** Another scenery shows: another ground, and maybe water and fires. */
  const scenery = (id: SceneryId) => {
    ground = id;
    sound.use(knockOf(id), hasWater(id) ? wet : null, hasFire(id));
    getReady();
  };
  // A tap on the table itself hurries the dice. (Not one on a die that lies still already: that may be the start of a throw.)
  el.addEventListener('click', (e) => { if (e.target === el) hurry(); });
  // (Before the dice are laid down: so many were too much the last time.)
  if (limit.failed) {
    const next = { ...myChoice(), dice: backToLimit(myDice(), myEdge()) };
    chooseAll(next);
    limit.turn(true);
  }
  return { roll: () => { if (!hurry()) roll(); }, choose, lay, scenery };
}
