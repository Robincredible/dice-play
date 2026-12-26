// The dice themselves: that every die is right and fair, that dice thrown by hand behave, and that rolls add up. And the small choices the page makes, such as when to draw lighter.
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NEIGHBOURS, rollDice, rollDie, rollFromHand, rotate, shapeOf, showSide, topSide, turnTo, type DieType, type Motion, type Other, type Quat, type Roll, type Vec3 } from '../src/physics.ts';
import { backToLimit, momentOf, canHaveAdvantage, cleanName, d20Stats, DICE_TYPES, MOST_EVER, MOST_NAME, MOST_PAST, MOST_SAVED, moveLooks, readBonus, readCounts, readEdge, readLooks, readPast, readSaved, readSet, resultText, rollText, score, setText, sideText, signed, thrownSet, total, withD20s, withRoll, withSaved, type Edge, type SavedRoll } from '../src/diceset.ts';
import { bringSavedAlong } from '../src/moved.ts';
import { makeShakeSpotter } from '../src/shake.ts';
import { leanOf, makeFlickSpotter, makeJar, tipped } from '../src/tilt.ts';
import { makeTumble, type Glass } from '../src/tumble.ts';
import { moveApart, type Grown } from '../src/apart.ts';
import { fellBehind, lighter, LIGHTEST, readLevels } from '../src/smooth.ts';
import { density, growth } from '../src/pixels.ts';
import { KNOCKS, makeTake, type KnockId } from '../src/knock.ts';
import { FLARE, makeFlare } from '../src/flare.ts';
import { hasFire, hasWater, isFire, isWater } from '../src/spots.ts';
import { readVersion } from '../src/update.ts';
import { readScenery, SCENERIES, sceneryPicture } from '../src/scenery.ts';

/** Random numbers that are the same every run (mulberry32), so the test can't fail by bad luck. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How uneven the counts are (chi-squared; counts[0] isn't used). */
const uneven = (counts: number[]) => { const each = counts.reduce((n, c) => n + c, 0) / (counts.length - 1); return counts.slice(1).reduce((n, c) => n + (c - each) ** 2 / each, 0); };
/** A fair die with this many sides stays under this in 999 of 1000 tries. */
const LIMIT: Record<number, number> = { 4: 16.3, 6: 20.5, 8: 24.3, 10: 27.9, 12: 31.3, 20: 43.8 };
/** Every die, with how many sides it has. */
const ALL: [DieType, number][] = [['d4', 4], ['d6', 6], ['d8', 8], ['d10', 10], ['d100', 10], ['d12', 12], ['d20', 20]];

test('every die has all its numbers once, and opposite sides add up like on real ones', () => {
  /** How much two sides look the same way (1 = same, -1 = opposite). */
  const agree = (a: number[], b: number[]) => a.reduce((n, x, i) => n + x * b[i]!, 0);
  const corners: Record<DieType, number> = { d4: 3, d6: 4, d8: 3, d10: 4, d100: 4, d12: 5, d20: 3 };
  for (const [type, many] of ALL) {
    const { sides, faces } = shapeOf(type);
    assert.deepEqual(sides.map((f) => f.number).sort((a, b) => a - b), Array.from({ length: many }, (_, i) => i + 1), type);
    assert.ok(faces.length === many && faces.every((f) => f.corners.length === corners[type]), `${type}: the right faces`);
    if (type === 'd4') continue; // (nothing is opposite its points)
    for (const f of sides) {
      const opposite = sides.find((g) => agree(f.normal, g.normal) < -0.99)!;
      if (many === 10) assert.equal((f.number % 10) + (opposite.number % 10), 9, type);
      else assert.equal(f.number + opposite.number, many + 1, type);
      const beside = sides.filter((g) => g !== f && agree(f.normal, g.normal) > 0.7).map((g) => g.number).sort((a, b) => a - b);
      if (type === 'd20') assert.deepEqual(beside, NEIGHBOURS[f.number]);
    }
  }
});

test('rolls are fair with every die, always stop, end in the middle of the picture, and say what is on top', () => {
  const random = seeded(20);
  for (const [type, many] of ALL) {
    const counts = new Array<number>(many + 1).fill(0);
    for (let i = 0; i < many * 40; i++) {
      const r = rollDie(type, 16, random);
      counts[r.number]!++;
      assert.ok(r.seconds > 0.3 && r.seconds <= 5.1, `${type} took ${r.seconds} s`);
      assert.ok(r.impacts.length > 0, 'it hits the table');
      const end = r.at(r.seconds);
      assert.ok(Math.abs(end.position[0]!) < 1e-9 && Math.abs(end.position[2]!) < 1e-9);
      assert.equal(topSide(shapeOf(type), end.rotation).number, r.number);
    }
    assert.ok(uneven(counts) < LIMIT[many]!, `${type}: ${counts.slice(1).join(' ')}`);
  }
});

test('a roll that is decided beforehand ends with that number on top', () => {
  const random = seeded(7);
  for (const [type, many] of ALL) for (let n = 1; n <= many; n++) {
    const r = rollDie(type, 16, random, n);
    assert.equal(r.number, n);
    assert.equal(topSide(shapeOf(type), r.at(r.seconds).rotation).number, n, type);
  }
});

/** The edges of a table like a phone's screen. */
const PHONE = [{ nx: 1, nz: 0, far: 4.2 }, { nx: -1, nz: 0, far: 4.2 }, { nx: 0, nz: 1, far: 6 }, { nx: 0, nz: -1, far: 7 }];
/** Checks where a die ended: flat on the table (so not on another die) with the number it says on top, and in view. */
function endsWell(type: DieType, r: Roll) {
  const { position, rotation } = r.at(r.seconds);
  assert.equal(topSide(shapeOf(type), rotation).number, r.number, `${type}: the number on top is the one it says`);
  assert.ok(Math.abs(position[1] - shapeOf(type).rest) < 1e-6, `${type} lies on the table`);
  assert.ok(PHONE.every((w) => position[0] * w.nx + position[2] * w.nz < w.far + 0.05), `${type} stays in view`);
}

test('dice rolled together hit each other, stop flat on the table next to each other, and are fair', () => {
  const random = seeded(11);
  for (const [type, many] of ALL) {
    const counts = new Array<number>(many + 1).fill(0);
    let hits = 0;
    for (let i = 0; i < many * 10; i++) {
      const rolls = rollDice([type, type, type, type], 20, PHONE, random);
      for (const r of rolls) {
        counts[r.number]!++;
        hits += r.impacts.filter((h) => h.dice).length;
        endsWell(type, r);
      }
      const ends = rolls.map((r) => r.at(r.seconds).position);
      // (Closer than twice a die's height they would be in each other.)
      for (const [k, a] of ends.entries()) for (const b of ends.slice(k + 1)) assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > shapeOf(type).rest * 2 - 0.05, `${type}: not in each other`);
    }
    assert.ok(hits > many * 10, `${type}: they hit each other more than once a roll`);
    assert.ok(uneven(counts) < LIMIT[many]!, `${type}: ${counts.slice(1).join(' ')}`);
  }
});

test('a die thrown at others pushes a lying one aside without changing its number, and every die still counts right', () => {
  const random = seeded(12);
  let pushed = 0;
  for (const [type] of ALL) for (let i = 0; i < 25; i++) {
    const [lies, rolls] = [rollDie(type, 16, random), rollDice(['d6', 'd20'], 20, PHONE, random)];
    const when = 0.4 + random() * 0.8;
    const others: Other[] = [
      { type, motion: lies.motion(lies.seconds), lying: true, flying: false },
      ...rolls.map((r, k): Other => ({ type: k ? 'd20' : 'd6', motion: r.motion(when), lying: false, flying: when < r.touches })),
    ];
    // Half of them are thrown at the lying die, the others dropped right on it.
    const hand = i % 2 ? { position: [0, 1.7, 5] as Vec3, velocity: [0, 0, -22] as Vec3 } : { position: [0.1, 1.7, 0] as Vec3, velocity: [0, 0, 0] as Vec3 };
    const after = rollFromHand('d8', { ...hand, rotation: [0, 0, 0, 1] }, PHONE, random, others);
    (['d8', type, 'd6', 'd20'] as DieType[]).forEach((t, k) => endsWell(t, after[k]!));
    assert.equal(after[1]!.number, lies.number, 'the lying die keeps its number');
    if (after[1]!.moved) pushed++;
    others.forEach((o, k) => assert.ok(Math.hypot(...after[k + 1]!.at(0).position.map((x, n) => x - o.motion.position[n]!)) < 1e-9, 'they go on from where they were'));
  }
  assert.ok(pushed > 100, `${pushed} of 175 were pushed`);
});

test('dice thrown by hand start where they were held, stay between the walls and are fair even when just put down', () => {
  const random = seeded(3);
  const walls = [{ nx: 1, nz: 0, far: 6 }, { nx: -1, nz: 0, far: 6 }, { nx: 0, nz: 1, far: 4 }, { nx: 0, nz: -1, far: 5 }];
  const held: { position: Vec3; rotation: Quat } = { position: [1, 1.7, -1], rotation: [0, 0, 0, 1] }; // (always held the same way up)
  for (const [type, many] of ALL) for (const velocity of [[0, 0, 0], [60, 0, -40]] as Vec3[]) {
    const counts = new Array<number>(many + 1).fill(0);
    for (let i = 0; i < many * 25; i++) {
      const r = rollFromHand(type, { ...held, velocity }, walls, random)[0]!;
      counts[r.number]!++;
      const [start, end] = [r.at(0), r.at(r.seconds)];
      assert.deepEqual(start.position, held.position);
      assert.ok(Math.abs(start.rotation[3]!) > 0.999, 'it leaves the hand as it was held');
      assert.equal(topSide(shapeOf(type), end.rotation).number, r.number, 'the number on top is the one it says');
      assert.ok(walls.every((w) => end.position[0]! * w.nx + end.position[2]! * w.nz < w.far + 0.05), 'it stays in view');
      if (!velocity[0]) assert.ok(Math.hypot(end.position[0]! - 1, end.position[2]! + 1) < 4, 'a dropped die stays close');
    }
    assert.ok(uneven(counts) < LIMIT[many]!, `${type}: ${counts.slice(1).join(' ')}`);
  }
});

/** Rolls some dice, tilts the table (`lean` at so many seconds) until they lie still again, and gives what they do then. */
function tilt(types: DieType[], random: () => number, lean: (t: number) => { x: number; z: number }) {
  const rolls = types.length > 1 ? rollDice(types, 20, PHONE, random) : types.map((type) => rollDie(type, 16, random, 1));
  const table = makeTumble(types.map((type, i) => ({ type, motion: rolls[i]!.motion(rolls[i]!.seconds), rests: true })), PHONE, lean(0), random);
  let t = 0;
  while (t < 1 / 60 || !table.still()) {
    table.go(1 / 60, lean(t));
    t += 1 / 60;
    assert.ok(t < 30, 'they stop');
  }
  return { rolls, ends: table.dice.map((d) => ({ number: d.number(), ...d.motion() })), seconds: t };
}

test('tilting the table brings dice to the lower side, flat next to each other', () => {
  const random = seeded(31);
  for (const [x, z] of [[0.4, 0], [-0.4, 0], [0, 0.8], [0, -0.4]] as const) for (let i = 0; i < 12; i++) {
    const types = Array.from({ length: 1 + (i % 6) }, () => ALL[Math.floor(random() * ALL.length)]![0]);
    const { ends } = tilt(types, random, () => ({ x, z }));
    if (types.length === 1) assert.ok(ends[0]!.position[0] * Math.sign(x) + ends[0]!.position[2] * Math.sign(z) > (x ? 2.5 : 4), 'it went there');
    for (const [k, a] of ends.entries()) {
      assert.ok(Math.abs(a.position[1] - shapeOf(types[k]!).rest) < 1e-6 && rotate(a.rotation, topSide(shapeOf(types[k]!), a.rotation).normal)[1] > 0.9999, 'flat on the table');
      assert.ok(PHONE.every((w) => a.position[0] * w.nx + a.position[2] * w.nz < w.far + 0.1), 'in view');
      ends.slice(k + 1).forEach((b, n) => assert.ok(Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]) > shapeOf(types[k]!).rest + shapeOf(types[k + 1 + n]!).rest - 0.1, 'not in each other'));
    }
  }
});

test('a heap of dice comes to rest in time, in view, flat and next to each other, and stays fair', () => {
  const random = seeded(47);
  /** The table as the page makes it for so many dice. */
  const table = (many: number) => PHONE.map((w) => ({ ...w, far: w.far * Math.sqrt(many / 10) }));
  for (const many of [7, 20, 50, MOST_EVER]) for (const mixed of [true, false]) {
    const types = Array.from({ length: many }, (_, i) => (mixed ? ALL[i % ALL.length]![0] : 'd6' as const));
    const rolls = rollDice(types, 20, table(many), random);
    const ends = rolls.map((r) => r.at(r.seconds));
    ends.forEach((a, k) => {
      const shape = shapeOf(types[k]!);
      assert.ok(rolls[k]!.seconds <= 8 && Math.abs(a.position[1] - shape.rest) < 1e-6 && rotate(a.rotation, topSide(shape, a.rotation).normal)[1] > 0.9999, 'flat on the table');
      assert.equal(topSide(shape, a.rotation).number, rolls[k]!.number);
      assert.ok(table(many).every((w) => a.position[0] * w.nx + a.position[2] * w.nz < w.far + 0.1), 'in view');
      ends.slice(k + 1).forEach((b, n) => assert.ok(Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]) > shape.rest + shapeOf(types[k + 1 + n]!).rest - 0.1, 'not in each other'));
    });
  }
  // (Heaps of D4s and D20s are the most and the least likely to be laid down by calmDown.)
  for (const [type, sides] of [['d4', 4], ['d6', 6], ['d20', 20]] as const) {
    const counts = Array<number>(sides + 1).fill(0);
    for (let i = 0; i < 40; i++) for (const r of rollDice(Array(30).fill(type), 20, table(30), random)) counts[r.number]!++;
    assert.ok(uneven(counts) < LIMIT[sides]!, `${type}: ${counts.slice(1).join(' ')}`);
  }
});

test('dice on a flat table stay where they are, with their number', () => {
  const { rolls, ends } = tilt(['d20', 'd6', 'd4'], seeded(5), () => ({ x: 0.02, z: -0.03 }));
  rolls.forEach((r, i) => {
    assert.equal(ends[i]!.number, r.number);
    assert.deepEqual(ends[i]!.position, r.motion(r.seconds).position);
  });
});

test('a slight tilt only slides a die down on its side, further when it is steeper, and a strong one tips it over', () => {
  const random = seeded(34);
  for (const [type] of ALL) {
    const shape = shapeOf(type);
    /** Tilts the table to the right for so long: how far the die went, and how far it was from lying flat at most (1 is flat). */
    const slide = (x: number, seconds: number) => {
      const table = makeTumble([{ type, motion: { position: [-3.5, shape.rest, 0], velocity: [0, 0, 0], spin: [0, 0, 0], rotation: rollDie(type, 16, random).motion(9).rotation }, rests: true }], PHONE, { x, z: 0 }, random);
      const die = table.dice[0]!;
      const number = die.number();
      let flat = 1;
      for (let t = 0; t < seconds; t += 1 / 60) {
        table.go(1 / 60, { x, z: 0 });
        const { rotation, position } = die.motion();
        flat = Math.min(flat, rotate(rotation, topSide(shape, rotation).normal)[1]);
        if (x < 0.2) assert.ok(Math.abs(position[2]) < 0.1 && position[1] < shape.rest + 0.05, `${type} goes straight down the slope and doesn't jump`);
      }
      if (x < 0.2) assert.equal(die.number(), number, 'it keeps its number');
      return { far: die.motion().position[0] + 3.5, flat };
    };
    const [slight, more, strong] = [slide(0.08, 2), slide(0.16, 2), slide(0.85, 1.5)];
    assert.ok(slight.flat > 0.99 && more.flat > 0.99, `${type} stays on its side`);
    assert.ok(slight.far > 0.5 && more.far > slight.far * 1.5 && more.far < 4, `${type} slid ${slight.far} and ${more.far}`);
    assert.ok(strong.flat < 0.95, `${type} tips over`);
  }
});

test('dice that were only laid down do not count as rolled when they slide, but after a flick they do', () => {
  const lies = rollDie('d20', 16, seeded(6), 20);
  const table = makeTumble([{ type: 'd20', motion: lies.motion(9), rests: true, fair: false }], PHONE, { x: 0.2, z: 0 }, seeded(6));
  for (let i = 0; i < 60; i++) table.go(1 / 60, { x: 0.2, z: 0 });
  assert.ok(!table.fair());
  table.flick({ x: -0.5, z: 0 });
  assert.ok(table.fair());
});

test('dice held up close fall straight down first, then go where the phone is flicked or tilted, and are fair', () => {
  const random = seeded(33);
  for (const [type, many] of ALL) {
    const counts = new Array<number>(many + 1).fill(0);
    let went = 0;
    for (let i = 0; i < many * 45; i++) {
      const lean = { x: 0, z: i % 3 ? 0 : 0.5 };
      const from: Motion = { position: [0, 11, 4], velocity: [0, 0, 0], spin: [0, 0, 0], rotation: [0, 0, 0, 1] };
      const table = makeTumble([{ type, motion: from, rests: true, onto: [0, shapeOf(type).rest, 0] }], PHONE, lean, random);
      const die = table.dice[0]!;
      if (i % 3 === 1) table.flick({ x: 0.6, z: 0 });
      let t = 0;
      while (!table.still()) {
        const high = die.motion().position[1] > 3;
        table.go(1 / 60, lean);
        t += 1 / 60;
        if (high) assert.ok(Math.abs(die.motion().position[0]) < 1e-9, 'straight down');
        assert.ok(t > 0.3 || !die.rests(), 'it takes a moment');
        assert.ok(t < 30, 'it stops');
      }
      counts[die.number()]!++;
      if (i % 3 === 1) went += die.motion().position[0];
      endsWell(type, { number: die.number(), seconds: 0, at: () => die.motion() } as unknown as Roll);
    }
    assert.ok(went / (many * 15) > 1, `${type} goes the way of the flick`);
    assert.ok(uneven(counts) < LIMIT[many]!, `${type}: ${counts.slice(1).join(' ')}`);
  }
});

test('a flick makes laid dice fair', () => {
  const random = seeded(35);
  for (const [type, many] of ALL) {
    const lies = rollDie(type, 16, random, 1).motion(9);
    const counts = new Array<number>(many + 1).fill(0);
    for (let i = 0; i < many * 40; i++) {
      const table = makeTumble([{ type, motion: lies, rests: true, fair: false }], PHONE, { x: 0, z: 0 }, random);
      table.flick({ x: 0.4, z: 0.2 });
      while (!table.still()) table.go(1 / 60, { x: 0, z: 0 });
      counts[table.dice[0]!.number()]!++;
    }
    assert.ok(uneven(counts) < LIMIT[many]!, `${type}: ${counts.slice(1).join(' ')}`);
  }
});

/** What dice feel at each of 60 moments a second when the phone is pushed like this along x (metres per second, per second). */
const jolts = (seconds: number, push: (t: number) => number) => {
  const jar = makeJar();
  return Array.from({ length: Math.round(seconds * 60) }, (_, i) => jar.moved({ x: push(i / 60), z: 0 }, (i * 1000) / 60));
};

test('dice act like in a jar: they stay behind when it starts to move, and fly on when it stops', () => {
  /** A swing of the arm to the right: how far a D20 gets to the left and to the right of where it lay. */
  const swing = (far: number, seconds: number) => {
    const wide = PHONE.map((w) => ({ ...w, far: 40 }));
    const table = makeTumble([{ type: 'd20', motion: rollDie('d20', 16, seeded(6), 20).motion(9), rests: true }], wide, { x: 0, z: 0 }, seeded(6));
    /** Where it is. */
    const at = () => table.dice[0]!.motion().position[0];
    const from = at();
    let [left, right] = [0, 0];
    for (const jolt of jolts(seconds, (t) => ((2 * Math.PI * far) / seconds ** 2) * Math.sin((2 * Math.PI * t) / seconds))) {
      if (jolt) table.jolt(jolt);
      table.go(1 / 60, { x: 0, z: 0 });
      [left, right] = [Math.min(left, at() - from), Math.max(right, at() - from)];
    }
    for (let i = 0; i < 900 && !table.still(); i++) table.go(1 / 60, { x: 0, z: 0 });
    assert.ok(table.still());
    return Math.max(-left, right);
  };
  const early = jolts(0.7, (t) => 5 * Math.sin((t * 2 * Math.PI) / 0.7)).map((j) => Math.sign(Math.round((j?.x ?? 0) * 1000)));
  assert.deepEqual([early[10], early[32]], [-1, 1], 'against the start, and along with it when it stops');
  const [small, usual, hard] = [swing(0.05, 0.6), swing(0.3, 0.7), swing(0.5, 0.5)];
  assert.ok(small < 0.1 && usual > 1 && hard > usual * 1.5, `${small}, ${usual}, ${hard}`);
});

test('only a real movement gets dice going whose numbers are shown', () => {
  /** Whether it does. */
  const goes = (seconds: number, push: (t: number) => number) => jolts(seconds, push).some((j) => j?.fast);
  assert.ok(goes(0.7, (t) => 5 * Math.sin((t * 2 * Math.PI) / 0.7)), 'a swing of the arm');
  assert.ok(goes(0.2, (t) => (t < 0.08 ? 12 : -12)), 'a jerk');
  assert.ok(!goes(0.6, (t) => 2.6 * Math.sin((t * 2 * Math.PI) / 0.6)), 'a small move');
  assert.ok(!goes(10, (t) => 5 * Math.min(1, t) * Math.sin(t * 4 * Math.PI)), 'walking (it starts gently, as people do)');
  assert.ok(jolts(2, (t) => 0.8 * Math.sin(t * 40)).every((j) => !j), 'a trembling hand does nothing at all');
});

test('quick jerks make dice at the low edge jump each time, harder ones further, and they stay under the glass', () => {
  const lean = { x: -0.8, z: 0 };
  /** How far a D6 gets away from the low edge with each of four jerks of the wrist this hard. */
  const jumps = (hard: number) => {
    const table = makeTumble([{ type: 'd6', motion: rollDie('d6', 20, seeded(8), 6).motion(9), rests: true }], PHONE, lean, seeded(8));
    for (let i = 0; i < 90; i++) table.go(1 / 60, lean);
    const from = table.dice[0]!.motion().position[0];
    const far = [0, 0, 0, 0];
    jolts(1.8, (t) => (t % 0.45 < 0.07 ? hard : t % 0.45 < 0.14 ? -hard : 0)).forEach((jolt, i) => {
      if (jolt) table.jolt(jolt);
      table.go(1 / 60, lean);
      const [x, y] = table.dice[0]!.motion().position;
      far[Math.floor(i / 27)] = Math.max(far[Math.floor(i / 27)]!, x - from);
      assert.ok(y < 5, 'under the glass');
    });
    return far;
  };
  const [soft, hard] = [jumps(7), jumps(20)];
  assert.ok(soft.every((far) => far > 0.5) && hard.every((far, i) => far > soft[i]!), `${soft} and ${hard}`);
});

test('when the wrist turns, only dice on the side that came up skip', () => {
  const lying = [-3, 3].map((x) => ({ type: 'd6' as const, motion: { ...rollDie('d6', 20, seeded(8), 6).motion(9), position: [x, shapeOf('d6').rest, 0] as Vec3 }, rests: true }));
  const table = makeTumble(lying, PHONE, { x: 0, z: 0 }, seeded(8));
  table.jolt({ x: 0, z: 0, turn: { x: -0.4, z: 0 } });
  for (let i = 0; i < 6; i++) table.go(1 / 60, { x: 0, z: 0 });
  assert.ok(table.dice[0]!.motion().position[1] > 1 && table.dice[1]!.rests());
});

test('with the phone over the face, dice fall onto the glass, lie flat on it, show the number seen through it, and are fair', () => {
  const random = seeded(61);
  // The glass straight in front of a camera that looks down by 60 degrees, as draw.ts makes it.
  const toCamera: Vec3 = [0, Math.sin(Math.PI / 3), 0.5];
  const near = 13;
  const glass: Glass = {
    at: [0, near * toCamera[1], near * toCamera[2]],
    turn: turnTo([0, 1, 0], [0, -toCamera[1], -toCamera[2]], [1, 0, 0]),
    walls: [[1, 0, 2.6], [-1, 0, 2.6], [0, 1, 6], [0, -1, 6]].map(([nx, nz, far]) => ({ nx: nx!, nz: nz!, far: far!, slope: 0.12 })),
  };
  /** How much a direction points to the viewer. */
  const toViewer = (v: Vec3) => v[0] * toCamera[0] + v[1] * toCamera[1] + v[2] * toCamera[2];
  for (const [type, many] of ALL) for (const upClose of [true, false]) {
    if (!upClose && type !== 'd6') continue;
    const shape = shapeOf(type);
    const counts = new Array<number>(many + 1).fill(0);
    for (let i = 0; i < many * 40; i++) {
      const motion: Motion = upClose ? { position: [0, 26, 15], velocity: [0, 0, 0], spin: [0, 0, 0], rotation: [0, 0, 0, 1] } : rollDie(type, 16, random).motion(9);
      const table = makeTumble([{ type, motion, rests: true, ...(upClose ? { onto: [0, 8, 4] as Vec3 } : {}) }], PHONE, { x: 0, z: 0 }, random, glass, upClose);
      const die = table.dice[0]!;
      table.go(1 / 60, { x: 0, z: 0 }, true);
      for (let t = 0; t < 1200 && !table.still(); t++) table.go(1 / 60, { x: 0.1, z: 0 }, true);
      const { position, rotation } = die.motion();
      assert.ok(table.still() && Math.abs(near - toViewer(position) - shape.rest) < 0.01, `${type} lies on the glass`);
      const side = shape.sides.find((f) => f.number === die.number())!;
      assert.ok(toViewer(rotate(rotation, side.normal)) * (type === 'd4' ? -1 : 1) > 0.999, `${type} shows its number`);
      counts[die.number()]!++;
    }
    assert.ok(uneven(counts) < LIMIT[many]!, `${type}: ${counts.slice(1).join(' ')}`);
  }
});

test('turning the phone back lets dice fall from the glass onto the table again', () => {
  const at: Vec3 = [0, 11, 6.5];
  const glass: Glass = { at, turn: turnTo([0, 1, 0], [0, -Math.sin(Math.PI / 3), -0.5], [1, 0, 0]), walls: PHONE };
  const table = makeTumble([{ type: 'd8', motion: rollDie('d8', 16, seeded(5)).motion(9), rests: true }], PHONE, { x: 0, z: 0 }, seeded(5), glass);
  for (let i = 0; i < 240; i++) table.go(1 / 60, { x: 0, z: 0 }, true);
  const before = table.dice[0]!.motion().position;
  table.go(1 / 240, { x: 0, z: 0 }, false);
  assert.ok(before[1] > 5 && Math.hypot(...before.map((v, i) => v - table.dice[0]!.motion().position[i]!)) < 0.05, 'without a jump');
  for (let i = 0; i < 900 && !table.still(); i++) table.go(1 / 60, { x: 0, z: 0 }, false);
  assert.ok(table.still() && Math.abs(table.dice[0]!.motion().position[1] - shapeOf('d8').rest) < 0.01);
});

test('with a glass, bouncing the phone like a racket brings dice up to it again and again, and is fair; a gentle bounce stays low', () => {
  const glass: Glass = { at: [0, 20, 12], turn: [1, 0, 0, 0], walls: PHONE };
  /** The phone goes up, stops and comes back down once in 1.2 seconds, at most this fast. Gives how high the die got each time, and what came up when it lay still. */
  const juggle = (type: DieType, fast: number, times: number, random: () => number) => {
    const table = makeTumble([{ type, motion: { position: [0, shapeOf(type).rest, 0], velocity: [0, 0, 0], spin: [0, 0, 0], rotation: showSide(shapeOf(type), 1, [0, 1, 0], [0, 0, -1]) }, rests: true }], PHONE, { x: 0, z: 0 }, random, glass);
    const jar = makeJar();
    const tops = new Array<number>(times).fill(0);
    let hits = 0;
    for (let i = 0; i < times * 72; i++) {
      const t = (i % 72) / 60;
      const jolt = jar.moved({ x: 0, z: 0, up: t < 0.12 ? fast / 0.12 : t < 0.2 ? -fast * 20 : t < 0.38 ? fast * 3.3 : 0 }, (i * 1000) / 60);
      if (jolt) table.jolt(jolt);
      hits += table.go(1 / 60, { x: 0, z: 0 }).filter((h) => h.glass).length;
      const n = Math.floor(i / 72);
      tops[n] = Math.max(tops[n]!, table.dice[0]!.near());
    }
    for (let i = 0; i < 1200 && !table.still(); i++) table.go(1 / 60, { x: 0, z: 0 });
    assert.ok(table.still());
    return { tops, hits, number: table.dice[0]!.number() };
  };
  const high = juggle('d20', 1, 6, seeded(3));
  assert.ok(high.tops.filter((x) => x === 1).length >= 5 && high.hits >= 5, `${high.tops} ${high.hits}`);
  assert.ok(Math.max(...juggle('d20', 0.4, 4, seeded(3)).tops) < 0.2);
  const random = seeded(17);
  for (const [type, many] of ALL.filter(([t]) => t === 'd6' || t === 'd20')) {
    const counts = new Array<number>(many + 1).fill(0);
    for (let i = 0; i < many * 40; i++) counts[juggle(type, 0.9, 1, random).number]!++;
    assert.ok(uneven(counts) < LIMIT[many]!, `${type}: ${counts.slice(1).join(' ')}`);
  }
});

test('dice that are drawn bigger near the glass make room for each other, and ones on the table stay', () => {
  /** Leaves every place as it is. */
  const keep = (at: Vec3) => at;
  /** How far two places are from each other. */
  const between = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // Six dice in two rows, really just beside each other, and drawn with only a third of that between them.
  const dice: Grown[] = Array.from({ length: 6 }, (_, i) => {
    const from: Vec3 = [(i % 2) * 2.1, 5, Math.floor(i / 2) * 2.1];
    return { from, at: [from[0] / 3, 20, from[2] / 3], reach: 1, part: 1 };
  });
  const places = moveApart(dice, keep);
  for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) assert.ok(between(places[i]!, places[j]!) > 1.9, `${i} and ${j}`);
  // Right on top of each other they still get apart.
  const [a, b] = moveApart([{ ...dice[0]!, at: [0, 20, 0] }, { ...dice[1]!, at: [0, 20, 0] }], keep);
  assert.ok(between(a!, b!) > 1.9);
  // One that lies on the table doesn't make room, and nothing moves when none has jumped.
  assert.deepEqual(moveApart([{ ...dice[0]!, part: 0 }, dice[1]!], keep)[0], dice[0]!.at);
  const flat = dice.map((d) => ({ ...d, part: 0 }));
  assert.deepEqual(moveApart(flat, keep), flat.map((d) => d.at));
});

test('a shake throws lying dice up, and is fair, also when they only lay there', () => {
  const random = seeded(51);
  for (const [type, many] of ALL) {
    const lies = rollDie(type, 16, random, 1).motion(9);
    const counts = new Array<number>(many + 1).fill(0);
    let high = 0;
    for (let i = 0; i < many * 60; i++) {
      const table = makeTumble([{ type, motion: { ...lies, position: [0, lies.position[1], 0] }, rests: true, fair: false }], PHONE, { x: 0, z: 0 }, random);
      const die = table.dice[0]!;
      table.shake(0.4);
      for (let t = 0; t < 1200 && !table.still(); t++) {
        table.go(1 / 60, { x: 0, z: 0 });
        high = Math.max(high, die.motion().position[1]);
      }
      assert.ok(table.still() && table.fair());
      counts[die.number()]!++;
    }
    assert.ok(high > 1.5, `${type} gets ${high} high`);
    assert.ok(uneven(counts) < LIMIT[many]!, `${type}: ${counts.slice(1).join(' ')}`);
  }
});

test('a flick is a quick turn of the wrist, and its way back is not another one', () => {
  /** The flicks in one second, when the phone leans along x like this. */
  const flicks = (lean: (t: number) => number) => {
    const spot = makeFlickSpotter();
    const out: number[] = [];
    for (let i = 0; i < 60; i++) { const way = spot({ x: lean(i / 60), z: 0 }, (i * 1000) / 60); if (way) out.push(Math.sign(way.x)); }
    return out;
  };
  /** A wrist that turns to the right and back in a quarter of a second. */
  const wrist = (t: number) => (t > 0.2 && t < 0.45 ? 0.45 * Math.sin(((t - 0.2) / 0.25) * Math.PI) : 0);
  assert.deepEqual(flicks(wrist), [1]);
  assert.deepEqual(flicks((t) => -wrist(t)), [-1]);
  assert.deepEqual(flicks((t) => Math.min(0.5, t)), [], 'a calm tilt');
  assert.deepEqual(flicks((t) => Math.max(0, 0.7 - t * 4)), [], 'quickly back to level');
});

test('the lean follows the phone, also when the page is turned on it, and only a real tilt counts', () => {
  /** Rounds a lean, so it can be compared. (Adding 0 makes a zero of minus zero.) */
  const lean = (beta: number, gamma: number, turned: number) => { const { x, z } = leanOf(beta, gamma, turned); return [Math.round(x * 100) / 100 + 0, Math.round(z * 100) / 100 + 0]; };
  assert.deepEqual(lean(0, 0, 0), [0, 0], 'flat');
  assert.deepEqual(lean(90, 0, 0), [0, 1], 'held upright: down is the bottom of the page');
  assert.deepEqual(lean(0, 30, 0), [0.5, 0], 'its right side down');
  assert.deepEqual(lean(0, -30, 90), [0, 0.5], 'on its left side: that is the bottom of the page now');
  assert.deepEqual(lean(0, 30, 270), [0, 0.5], 'on its right side');
  const [flat, held] = [{ x: 0, z: 0 }, { x: 0, z: 0.6 }];
  assert.ok(!tipped(flat, { x: 0.1, z: 0.1 }) && !tipped(held, { x: 0.05, z: 0.65 }), 'a trembling hand');
  assert.ok(tipped(flat, held) && tipped(held, { x: 0.3, z: 0.6 }) && tipped(held, { x: 0, z: 0.9 }));
  assert.ok(!tipped(held, flat) && !tipped(held, { x: 0, z: 0.3 }), 'laid down on a table');
});

test('dice add up: a die with tens and a D10 make 1 to 100', () => {
  /** The total of some dice, written as type and side. */
  const sum = (...dice: [DieType, number][]) => total(dice.map(([type, number]) => ({ type, number })));
  assert.equal(sum(['d20', 14], ['d6', 3], ['d6', 5]), 22);
  assert.equal(sum(['d10', 10]), 10, 'a 0 alone is ten');
  assert.equal(sum(['d100', 4], ['d10', 7]), 47);
  assert.equal(sum(['d100', 4], ['d10', 10]), 40);
  assert.equal(sum(['d10', 3], ['d100', 10]), 3, '00 and 3 is 3');
  assert.equal(sum(['d100', 10], ['d10', 10]), 100, '00 and 0 is 100');
  assert.equal(sum(['d100', 2], ['d10', 5], ['d10', 6]), 31, 'only one D10 goes with it');
  const all = new Set<number>();
  for (let t = 1; t <= 10; t++) for (let o = 1; o <= 10; o++) all.add(sum(['d100', t], ['d10', o]));
  assert.ok(all.size === 100 && Math.min(...all) === 1 && Math.max(...all) === 100, 'every number from 1 to 100 once');
  assert.deepEqual([sideText('d10', 10), sideText('d100', 10), sideText('d100', 3), sideText('d20', 10)], ['0', '00', '30', '10']);
  assert.equal(setText(['d6', 'd20', 'd6']), 'D20 + 2D6');
  assert.deepEqual(readSet('d6,d6,nope'), ['d6', 'd6']);
  assert.deepEqual([readSet(null), readSet('x')], [['d20'], ['d20']]);
});

test('a screen reader gets the result in a sentence', () => {
  const plain = { bonus: 0, edge: null };
  /** The sentence for these dice. */
  const say = (dice: [DieType, number][], extras: Parameters<typeof score>[1] = plain) => resultText(score(dice.map(([type, number]) => ({ type, number })), extras), extras.edge);
  assert.equal(say([['d20', 14]]), 'You rolled 14.');
  assert.equal(say([['d10', 10]]), 'You rolled 10.', 'a 0 alone is ten');
  assert.equal(say([['d20', 20]]), 'Natural 20.');
  assert.equal(resultText({ ...score([{ type: 'd20', number: 14 }], plain), name: 'Longbow' }, null), 'Longbow: You rolled 14.');
  assert.equal(say([['d20', 1]], { bonus: 5, edge: null }), 'Natural 1, 6 in total. D20 1, bonus +5.');
  assert.equal(say([['d20', 9], ['d20', 4], ['d6', 3]], { bonus: -2, edge: 'advantage' }), "With advantage you rolled 10. D20 9, D20 4 doesn't count, D6 3, bonus \u22122.");
});

test('a bonus is added, and only the higher D20 counts with advantage, the lower with disadvantage', () => {
  const plain = { bonus: 0, edge: null };
  const [low, high, six] = [{ type: 'd20', number: 4 }, { type: 'd20', number: 17 }, { type: 'd6', number: 3 }] as const;
  assert.equal(score([low], { ...plain, bonus: 5 }).total, 9);
  assert.equal(score([low], { ...plain, bonus: -6 }).total, -2);
  assert.equal(score([low, high], plain).total, 21, 'without advantage both count');
  for (const dice of [[low, high, six], [high, low, six]]) {
    for (const [edge, sum, out] of [['advantage', 22, 4], ['disadvantage', 9, 17]] as const) {
      const r = score(dice, { bonus: 2, edge });
      assert.equal(r.total, sum);
      assert.deepEqual(r.dice.filter((d) => d.out).map((d) => d.number), [out]);
    }
  }
  for (const edge of ['advantage', 'disadvantage'] as const) {
    assert.equal(score([high, high], { ...plain, edge }).dice.filter((d) => d.out).length, 1, 'of two equal ones, one counts');
    assert.equal(score([low], { ...plain, edge }).total, 4, 'one alone always counts');
  }
  /** Whether these D20s make a natural 20 or 1. */
  const natural = (edge: Edge, bonus: number, ...numbers: number[]) => score(numbers.map((number) => ({ type: 'd20', number })), { bonus, edge }).natural;
  assert.deepEqual([natural(null, 5, 20), natural('advantage', 0, 20, 3), natural('advantage', 0, 1, 1), natural('disadvantage', 0, 1, 20)], [true, true, true, true]);
  assert.deepEqual([natural(null, 1, 19), natural('advantage', 0, 1, 3), natural('disadvantage', 0, 20, 3), natural(null, 0, 20, 20)], [false, false, false, false]);
  // The chime and the thud also come with other dice on the table, but never for a D20 that doesn't count.
  /** The moments of these dice. */
  const moments = (edge: Edge, ...dice: [DieType, number][]) => score(dice.map(([type, number]) => ({ type, number })), { bonus: 3, edge }).dice.map(momentOf);
  assert.deepEqual(moments(null, ['d20', 20], ['d20', 1], ['d20', 19], ['d12', 1]), ['crit', 'fumble', null, null]);
  assert.deepEqual(moments('advantage', ['d20', 1], ['d20', 20]), [null, 'crit']);
  assert.deepEqual(moments('advantage', ['d20', 1], ['d20', 1]), ['fumble', null]);
  assert.deepEqual(moments('disadvantage', ['d20', 1], ['d20', 20]), ['fumble', null]);
});

test('advantage and disadvantage throw a second D20 when there is one, and never more than six dice', () => {
  assert.deepEqual(thrownSet(['d20', 'd6'], 'advantage'), ['d20', 'd6', 'd20']);
  assert.deepEqual(thrownSet(['d20', 'd6'], 'disadvantage'), ['d20', 'd6', 'd20']);
  assert.deepEqual(thrownSet(['d20', 'd6'], null), ['d20', 'd6']);
  assert.deepEqual(thrownSet(['d6'], 'disadvantage'), ['d6']);
  assert.ok(!canHaveAdvantage(['d20', 'd20']) && !canHaveAdvantage(['d20', 'd6', 'd6', 'd6', 'd6', 'd6']));
  assert.equal(thrownSet(['d20', 'd6', 'd6', 'd6', 'd6'], 'advantage').length, 6);
});

test('without the limit there can be a hundred dice, and with it the first ones are left', () => {
  const heap = Array<DieType>(150).fill('d6');
  assert.equal(readSet(heap.join(',')).length, 6);
  assert.equal(readSet(heap.join(','), MOST_EVER).length, 100);
  const set: DieType[] = ['d20', ...heap.slice(0, 30)];
  assert.ok(!canHaveAdvantage(set) && canHaveAdvantage(set, MOST_EVER));
  assert.equal(thrownSet(set, 'advantage', MOST_EVER).length, 32);
  assert.equal(thrownSet(backToLimit(set, 'advantage'), 'advantage').length, 6, 'room for the second D20');
  assert.equal(backToLimit(set, null).length, 6);
  assert.deepEqual(readSaved(JSON.stringify([{ name: 'Fireball', dice: set, bonus: 0, edge: 'advantage' }])).map((r) => [r.dice.length, r.edge]), [[31, 'advantage']]);
  assert.equal(readSaved(JSON.stringify([{ name: 'Too many', dice: heap, bonus: 0, edge: null }])).length, 0);
  const many = score(heap.slice(0, 20).map((type) => ({ type, number: 3 })), { bonus: 2, edge: null });
  assert.equal(resultText(many, null), 'You rolled 62 with 20D6 +2.', 'not every die one by one');
});

test('a saved bonus, advantage and rolls are read back, and nonsense is left out', () => {
  assert.deepEqual(['5', '-20', '21', '1.5', 'x', null].map(readBonus), [5, -20, 0, 0, 0, 0]);
  assert.deepEqual(['on', 'advantage', 'disadvantage', 'off', 'x', null].map(readEdge), ['advantage', 'advantage', 'disadvantage', null, null, null]);
  assert.deepEqual([signed(5), signed(-2), signed(0)], ['+5', '\u22122', '0']);
  const roll = score([{ type: 'd20', number: 4 }, { type: 'd20', number: 20 }], { bonus: 3, edge: 'advantage' });
  assert.deepEqual(readPast(JSON.stringify([roll])), [roll]);
  const [named, nonsense] = [{ ...roll, name: '<b>Axe</b>' }, { ...roll, name: 7 }];
  assert.deepEqual(readPast(JSON.stringify([named, nonsense])), [named, roll], 'a saved roll keeps its name');
  assert.deepEqual([readPast(null), readPast('{'), readPast('{}')], [[], [], []]);
  assert.deepEqual(readPast(JSON.stringify([null, 3, { total: 3 }, { total: 3, dice: [{ type: '<b>', number: 3 }] }, { total: '3', dice: [] }, roll])), [roll]);
  let past = [roll];
  for (let i = 0; i < 30; i++) past = withRoll(past, { ...roll, total: i });
  assert.ok(past.length === MOST_PAST && past[0]!.total === 29, 'the newest first, the oldest gone');
});

test('the statistics count the D20s that count, and nonsense starts them again', () => {
  const none = readCounts(null);
  assert.deepEqual(d20Stats(none), { rolled: 0, average: 0, crits: 0, fumbles: 0 });
  const edge = score([{ type: 'd20', number: 1 }, { type: 'd20', number: 20 }, { type: 'd6', number: 1 }], { bonus: 5, edge: 'advantage' });
  const three = score([20, 1, 4].map((number) => ({ type: 'd20', number })), { bonus: 0, edge: null });
  const counts = withD20s(withD20s(none, edge.dice), three.dice);
  assert.deepEqual(d20Stats(counts), { rolled: 4, average: 45 / 4, crits: 2, fumbles: 1 }, 'not the 1 that was out, the D6 or the bonus');
  assert.deepEqual(readCounts(counts.join(',')), counts);
  for (const bad of ['', '1,2', `${counts.join(',')},0`, counts.join(',').replace('2', '-2'), counts.join(',').replace('2', '1.5'), counts.join(',').replace('2', '<b>')]) assert.deepEqual(readCounts(bad), none, bad);
});

test('a roll saved under a name is read back, and nonsense is left out', () => {
  const sword: SavedRoll = { name: 'Sword attack', dice: ['d20'], bonus: 5, edge: 'advantage' };
  const fire: SavedRoll = { name: '<b>Fire</b> & "ice"', dice: ['d6', 'd6'], bonus: -1, edge: null };
  assert.deepEqual(readSaved(JSON.stringify([sword, fire])), [sword, fire]);
  assert.deepEqual([readSaved(null), readSaved('{'), readSaved('{}')], [[], [], []]);
  assert.deepEqual(readSaved(JSON.stringify([null, 3, { name: 'x' }, { ...sword, name: ' ' }, { ...sword, name: 7 }, { ...sword, dice: [] }, { ...sword, dice: ['d7'] }, { ...sword, dice: Array(MOST_EVER + 1).fill('d6') }, fire])), [fire]);
  assert.deepEqual(readSaved(JSON.stringify([{ ...fire, bonus: 99, edge: 'disadvantage' }])), [{ ...fire, bonus: 0 }], 'no advantage without a D20');
  assert.deepEqual(readSaved(JSON.stringify([{ ...sword, edge: 'disadvantage' }]))[0]!.edge, 'disadvantage');
  const old = [{ name: 'Sword attack', dice: ['d20'], bonus: 5, advantage: true }, { name: 'Plain', dice: ['d20'], bonus: 0, advantage: false }];
  assert.deepEqual(readSaved(JSON.stringify(old)).map((r) => r.edge), ['advantage', null], 'saved before there was disadvantage');
  assert.deepEqual([rollText(sword), rollText(fire)], ['D20 + 5 with advantage', '2D6 \u2212 1']);
});

test('saving under the same name replaces that roll, and a full list stays as it is', () => {
  const roll: SavedRoll = { name: 'A', dice: ['d20'], bonus: 0, edge: null };
  const two = withSaved(withSaved([], roll), { ...roll, name: 'B' });
  assert.deepEqual(withSaved(two, { ...roll, bonus: 3 }).map((r) => `${r.name}${r.bonus}`), ['A3', 'B0']);
  const full = Array.from({ length: MOST_SAVED }, (_, i) => ({ ...roll, name: String(i) }));
  assert.equal(withSaved(full, roll), full);
  assert.equal(withSaved(full, { ...roll, name: '4', bonus: 2 })[4]!.bonus, 2);
  assert.equal(cleanName('  Sword \n\t attack '), 'Sword attack');
  assert.equal([...cleanName('\u{1F5E1}'.repeat(50))].length, MOST_NAME, 'an emoji is not cut in half');
});

test('dice of a saved roll take the looks of the ones of their kind', () => {
  assert.deepEqual(moveLooks(['d20', 'd6', 'd6'], ['tide', 'ember', 'reef'], ['d6', 'd6', 'd6', 'd20', 'd4'], 'confetti'), ['ember', 'reef', 'ember', 'tide', 'confetti']);
});

test('every die keeps its own look, and one without a look takes that of its kind or the usual one', () => {
  /** The looks that are read for these dice, when Tide, Ember and Oasis exist and Ember is the usual one. */
  const looks = (saved: string | null, ...dice: DieType[]) => readLooks(saved, dice, ['tide', 'ember', 'oasis'], 'ember');
  assert.deepEqual(looks('tide,oasis,tide', 'd20', 'd6', 'd6'), ['tide', 'oasis', 'tide']);
  assert.deepEqual(looks(null, 'd20', 'd6'), ['ember', 'ember'], 'nothing saved yet');
  assert.deepEqual(looks('tide,oasis', 'd20', 'd6', 'd20'), ['tide', 'oasis', 'tide'], 'the second D20 of advantage');
  assert.deepEqual(looks('<b>,oasis,tide', 'd8', 'd6'), ['ember', 'oasis'], 'an unknown look, and one too many');
});

test('a shake is a few hard swings back and forth, not a bump or a walk', () => {
  /** How many shakes are heard in some seconds of movement along x, at 60 movements a second. */
  const shakes = (seconds: number, move: (t: number) => number) => {
    const spot = makeShakeSpotter();
    let n = 0;
    for (let i = 0; i < seconds * 60; i++) if (spot(move(i / 60), 1, 0, (i * 1000) / 60)) n++;
    return n;
  };
  /** Swinging back and forth: how hard, and how often a second. */
  const swing = (hard: number, often: number) => (t: number) => hard * Math.sin(2 * Math.PI * often * t);
  assert.equal(shakes(1, swing(22, 4)), 1);
  assert.equal(shakes(1, swing(10, 4)), 1, 'a light one');
  assert.equal(shakes(10, swing(6, 2)), 0, 'walking');
  assert.equal(shakes(3, (t) => (t < 0.1 ? 40 : 0)), 0, 'one bump');
  assert.equal(shakes(3, (t) => (t < 0.1 ? 30 : t < 0.2 ? -30 : 0)), 0, 'picked up and stopped');
  assert.equal(shakes(5, swing(22, 0.5)), 0, 'slow swings');
});

test('graphics get lighter after a slow roll, but not for a hiccup or on a screen that shows 30 pictures a second', () => {
  /** So many pictures with this much time between them. */
  const run = (n: number, gap: number) => Array<number>(n).fill(gap);
  assert.ok(!fellBehind(run(200, 16.7), 16.7), 'smooth');
  assert.ok(!fellBehind([...run(200, 16.7), 240, 130, 90], 16.7), 'a hiccup');
  assert.ok(fellBehind([...run(100, 16.7), ...run(40, 33.4)], 16.7), 'often late');
  assert.ok(fellBehind(run(60, 50), 33.4) && !fellBehind(run(60, 33.4), 33.4), 'Low Power Mode: only slower than 30 a second is slow');
  assert.ok(!fellBehind(run(200, 16.7), 8.3), '60 a second is smooth enough on a faster screen');
  assert.ok(!fellBehind(run(10, 50), 16.7), 'too short to say');
  assert.deepEqual(lighter([0, 0, 0, 0, 0, 0], 5), [0, 0, 0, 0, 1, 1]);
  assert.deepEqual(lighter([0, 0, 0, 0, 1, 1], 6), [0, 0, 0, 0, 1, 2]);
  assert.deepEqual(lighter([0, 0, 0, 0, 1, 2], 2), [0, 1, 1, 1, 1, 2]);
  assert.deepEqual(lighter(run(6, LIGHTEST), 1), run(6, LIGHTEST));
  const day = 24 * 3600 * 1000;
  assert.deepEqual(readLevels('1000:0,0,0,0,1,2', 6, 1000 + day), [0, 0, 0, 0, 1, 2]);
  for (const bad of ['1000:0,0,0,0,1,3', '1000:0,0', 'x:0,0,0,0,1,1', '', null]) assert.deepEqual(readLevels(bad, 6, 1000), run(6, 0));
  assert.deepEqual(readLevels('1000:0,0,0,0,1,2', 6, 1000 + 8 * day), run(6, 0), 'the finest gets another chance after a week');
});

test('things grow on a big screen, and only there', () => {
  for (const [w, h] of [[414, 896], [896, 414], [1440, 900], [1920, 1080], [2400, 1000]] as const) assert.equal(growth(w, h), 1, `${w} by ${h}`);
  assert.equal(growth(3840, 2160), 2);
  assert.equal(growth(2160, 3840), 2, 'also when it stands upright');
});

test('a 4K screen gets all its pixels, however it counts them, and dice that lie still keep them after slow rolls', () => {
  for (const [w, h, screen] of [[3840, 2160, 1], [2560, 1440, 1.5], [1920, 1080, 2], [1280, 720, 3]] as const) {
    /** How many pixels wide the picture is. */
    const wide = (still: boolean, level: number) => Math.round(w * density(w, h, screen, still, level));
    for (let level = 0; level <= LIGHTEST; level++) assert.equal(wide(true, level), 3840, `lying still, ${screen} pixels per page pixel, level ${level}`);
    if (screen < 3) assert.deepEqual([0, 1, 2].map((level) => wide(false, level)), [3840, 2880, 1920], 'moving dice get lighter');
  }
  // A phone: as before.
  assert.deepEqual([density(414, 896, 3, true, 2), density(414, 896, 3, false, 0), density(414, 896, 3, false, 2)], [3, 2, 1]);
});

test('a saved scenery that does not exist becomes the default, and every scenery has its pictures', () => {
  assert.deepEqual([readScenery('town'), readScenery('moon'), readScenery(null)], ['town', 'default', 'default']);
  for (const { id } of SCENERIES) {
    for (const kind of id === 'default' ? (['small'] as const) : (['small', 'wide', 'huge', 'tall'] as const)) {
      assert.ok(existsSync(new URL(`../site/${sceneryPicture(id, kind)}`, import.meta.url)), `${id}, ${kind}`);
    }
  }
});

test('every sound of a hit starts at once, never gets too loud, and has died away at the end', () => {
  const random = seeded(12);
  for (const id of Object.keys(KNOCKS) as KnockId[]) for (const pair of [false, true]) for (let i = 0; i < 8; i++) {
    const samples = makeTake(id, pair, random);
    /** The loudest sample of a part of it, as loud as the hardest hit plays it. */
    const loudest = (from: number, to?: number) => samples.subarray(from, to).reduce((most, x) => Math.max(most, Math.abs(x)), 0) * KNOCKS[id].gain;
    const most = loudest(0);
    assert.ok(most > 0.05 && most < 1, `${id}: ${most}`);
    assert.ok(loudest(0, 900) > most / 3, `${id} starts late`);
    assert.ok(loudest(-400) < most / 100, `${id} is cut off`);
  }
});

test('a wet cloth muffles a hit: it starts more slowly than on the bare table, and its sound is lower', () => {
  const random = seeded(13);
  /** How much of a sound's first 5 milliseconds is in its first half millisecond, and how fast it goes up and down, both over 8 takes. */
  const measure = (id: KnockId) => {
    let [early, all, steps] = [0, 0, 0];
    for (let n = 0; n < 8; n++) makeTake(id, false, random).subarray(0, 220).forEach((x, i, them) => {
      if (i < 22) early += x * x;
      all += x * x;
      steps += (x - (them[i - 1] ?? 0)) ** 2;
    });
    return { early: early / all, pitch: steps / all };
  };
  const [cloth, dry] = [measure('cloth'), measure('dry')];
  assert.ok(cloth.early < dry.early / 3, `starts: ${cloth.early} and ${dry.early}`);
  assert.ok(cloth.pitch < dry.pitch / 3, `pitch: ${cloth.pitch} and ${dry.pitch}`);
});

test('a hit on soil or grass starts softly and only gets softer after that, so nothing in it sounds like an echo', () => {
  const random = seeded(14);
  /** How much of the first 5 milliseconds is in the first one. */
  const early = (id: KnockId) => {
    let [first, all] = [0, 0];
    for (let n = 0; n < 40; n++) makeTake(id, false, random).subarray(0, 220).forEach((x, i) => { all += x * x; if (i < 44) first += x * x; });
    return first / all;
  };
  for (const id of ['soil', 'grass'] as const) {
    /** How loud each 5 milliseconds of the sound are, over 40 takes. */
    const parts = Array<number>(16).fill(0);
    for (let n = 0; n < 40; n++) makeTake(id, false, random).subarray(0, 16 * 220).forEach((x, i) => { parts[Math.floor(i / 220)]! += x * x; });
    const loudest = parts.indexOf(Math.max(...parts));
    assert.ok(loudest <= 2, `${id}: the loudest part is number ${loudest}`);
    for (let i = loudest + 2; i < parts.length; i++) assert.ok(parts[i]! < parts[i - 1]!, `${id}: part ${i} is louder than the one before`);
    assert.ok(early(id) < early('stone') / 3, `${id} starts with a knock`);
  }
});

test('there is water in the stream, the pond and the well, and fire in the hearth, also when part of the picture is cut off', () => {
  // The places are parts of the drawing, seen on a page of its own shape, on a wider one and on a phone.
  const wide: [w: number, h: number] = [1600, 1000];
  assert.ok(isWater('forest', 0.265 * 1600, 0.25 * 1000, ...wide), 'the stream');
  assert.ok(isWater('forest', 0.68 * 1600, 0.27 * 1000, ...wide), 'the pond');
  assert.ok(!isWater('forest', 0.255 * 1600, 0.4 * 1000, ...wide), 'the bridge is dry');
  assert.ok(!isWater('forest', 800, 500, ...wide), 'so is the grass');
  assert.ok(isWater('town', 0.33 * 1600, 0.56 * 1000, ...wide), 'the well');
  assert.ok(isWater('forest', 0.68 * 1600, 0.27 * 1000 - 200, 1600, 600), 'the pond, with 200 pixels cut off at the top');
  assert.ok(isWater('forest', 0.24 * 400, 0.5 * 800, 400, 800), 'the pond on a phone');
  assert.ok(!isWater('forest', 0.68 * 400, 0.27 * 800, 400, 800), 'which is somewhere else than on a computer');
  assert.ok(isFire('tavern', 800, 500, ...wide) && isFire('dungeon', 0.2 * 1600, 0.3 * 1000, ...wide) && isFire('town', 200, 0.45 * 800, 400, 800));
  assert.ok(!isFire('tavern', 1000, 500, ...wide) && !isFire('forest', 800, 500, ...wide));
  assert.deepEqual(SCENERIES.filter((s) => hasWater(s.id)).map((s) => s.id), ['forest', 'town']);
  assert.deepEqual(SCENERIES.filter((s) => hasFire(s.id)).map((s) => s.id), ['town', 'dungeon', 'tavern']);
});

test('only a hit on the table says where it is, and that is where the die was', () => {
  const rolls = rollDice(['d20', 'd20', 'd20'], 20, PHONE, seeded(15));
  const hits = rolls.flatMap((r) => r.impacts.map((h) => ({ ...h, at: r.at(h.t).position })));
  assert.ok(hits.some((h) => h.z !== undefined));
  for (const h of hits) {
    if (h.dice) assert.equal(h.z, undefined);
    if (h.z !== undefined) assert.ok(Math.hypot(h.x - h.at[0], h.z - h.at[2]) < 0.5, `${h.x}, ${h.z} instead of ${h.at[0]}, ${h.at[2]}`);
  }
});

test('water and fire start softly, end in silence and never get too loud', () => {
  const random = seeded(16);
  for (const [name, make, gain] of [['water', () => makeTake('water', false, random), KNOCKS.water.gain], ['fire', () => makeFlare(random), FLARE.gain]] as const) {
    for (let n = 0; n < 20; n++) {
      const samples = make();
      const loudest = samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
      assert.ok(loudest * gain < 0.9, `${name} is too loud: ${loudest * gain}`);
      assert.ok(Math.abs(samples[0]!) < loudest / 20, `${name} starts with a click`);
      assert.ok(samples.subarray(-100).every((x) => Math.abs(x) < loudest / 20), `${name} is cut off`);
    }
  }
});

test('the dice to choose from are the ones there are', () => {
  assert.deepEqual(DICE_TYPES.map((d) => d.type), ALL.map(([type]) => type));
});

// Held up close, every number of every die faces the viewer and stands upright.
test('showSide turns each number to the viewer', () => {
  const [toward, up]: Vec3[] = [[0, 0.8, 0.6], [0, 0.6, -0.8]];
  /** Whether two directions are the same. */
  const same = (a: number[], b: number[]) => a.every((n, i) => Math.abs(n - b[i]!) < 1e-6);
  for (const [type] of ALL) {
    const shape = shapeOf(type);
    for (const { number } of shape.sides) {
      const q = showSide(shape, number, toward, up);
      const shown = shape.faces.find((f) => same(rotate(q, f.normal), toward));
      const written = shown?.numbers.find((n) => n.number === number);
      assert.ok(written, `${type}: ${number} is in front`);
      assert.ok(same(rotate(q, written.toward || shown!.up), up), `${type}: ${number} is upright`);
    }
  }
});

// The page had another name once: what a browser saved back then must not get lost.
test('what was saved under the old name moves to the new one', () => {
  const saved = new Map([['dice-play.dice', 'd6,d6'], ['dice-play.bonus', '3'], ['dice-play.look', 'ember'], ['polydice-goblin.bonus', '5'], ['other', 'x']]);
  /** Just enough of a browser's storage for this. */
  const storage = {
    /** How many things are saved. */
    get length() { return saved.size; },
    key: (i: number) => [...saved.keys()][i] ?? null,
    getItem: (name: string) => saved.get(name) ?? null,
    setItem: (name: string, value: string) => { saved.set(name, value); },
    removeItem: (name: string) => { saved.delete(name); },
  } as Storage;
  const now = { 'polydice-goblin.dice': 'd6,d6', 'polydice-goblin.bonus': '5', 'polydice-goblin.look': 'ember', other: 'x' };
  bringSavedAlong(storage);
  assert.deepEqual(Object.fromEntries(saved), now);
  bringSavedAlong(storage); // (a second time changes nothing)
  assert.deepEqual(Object.fromEntries(saved), now);
});

test('the version is read from its file, and from nothing else', () => {
  assert.equal(readVersion("// Written by scripts/stamp.mjs.\nexport const VERSION = '477f5f28f32b';\n"), '477f5f28f32b');
  for (const other of ['', "export const VERSION = 'none';", '<html>Sign in to the wifi</html>']) assert.equal(readVersion(other), null);
});
