// The dice's physics: the shape of each die, which number is on which face, and the throw itself,
// in which several dice also bump into each other.
//
// A whole roll is worked out up front, before anything is drawn. The
// result is a "recording" (where each die is at every 1/120 s, and when it hits something), which
// table.ts then plays back. That keeps the picture and the sounds exactly in step, and a slow
// device drops pictures instead of changing the roll. (Only dice that follow a tilted phone can't be worked
// out up front: tumble.ts takes the same steps, one picture at a time.) No drawing or browser code in here, so the
// tests can run it too.
//
// Units: a D20's corners are 1 away from its middle. The table is the flat floor at y = 0,
// y points up and -z points away from the viewer.

/** A point or direction in space: x, y, z. */
export type Vec3 = [number, number, number];
/** A rotation as a quaternion: x, y, z, w (four numbers that turn things without the gaps angles have). */
export type Quat = [number, number, number, number];

/** a·b: how much two directions agree (1 = the same way, for unit lengths). */
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** a×b: a direction at a right angle to both. */
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a + b·s. */
export const addScaled = (a: Vec3, b: Vec3, s: number): Vec3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
/** The same direction, with length 1. */
export const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Two rotations in one: first b, then a. */
export const mulQuat = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** A quaternion brought back to length 1 (tiny rounding errors add up otherwise). */
export const unitQuat = (q: Quat): Quat => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
/** Turns a point by a rotation. */
export function rotate(q: Quat, v: Vec3): Vec3 {
  // (v + 2w·(u×v) + 2·u×(u×v), where u is the quaternion's x, y, z. Written out, because a roll does this very often.)
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const tx = y * v[2] - z * v[1];
  const ty = z * v[0] - x * v[2];
  const tz = x * v[1] - y * v[0];
  return [
    v[0] + tx * (2 * w) + (y * tz - z * ty) * 2,
    v[1] + ty * (2 * w) + (z * tx - x * tz) * 2,
    v[2] + tz * (2 * w) + (x * ty - y * tx) * 2,
  ];
}

// ---------------------------------------------------------------- the dice's shapes

/** The dice of a tabletop set by their number of sides; d100 is the ten-sided one with tens (00 to 90). */
export type DieType = 'd4' | 'd6' | 'd8' | 'd10' | 'd100' | 'd12' | 'd20';

/**
 * One result a die can have. `normal` is the direction (in the die's own space) that points straight
 * up when the die lies on this result: out of the face with the number, or for a D4, which lies with
 * a point up, to that point. `up` is where the number's top points.
 */
export interface Side { number: number; normal: Vec3; up: Vec3 }
/** One flat face, for drawing: its corners (counter-clockwise from outside), the way it faces, the number's top, and what is written on it (D4: three numbers, one at each corner). */
export interface Face { corners: Vec3[]; normal: Vec3; up: Vec3; numbers: { number: number; toward: Vec3 | null }[] }
/** The shape of one die. */
export interface Shape {
  type: DieType;
  corners: Vec3[];
  faces: Face[];
  sides: Side[];
  /** How far every face is from the middle, which is the die's height when it lies still. */
  rest: number;
  /** How far its corners are from the middle at most. */
  reach: number;
  /** Which ways its edges run (parallel ones once). */
  edges: Vec3[];
  /** How hard it is to spin. */
  inertia: number;
  /** Every way to turn it so that it looks the same, apart from its numbers. */
  turns: Quat[];
}

/** The numbers next to each number on a real D20 (opposite sides always add up to 21). */
export const NEIGHBOURS: Record<number, [number, number, number]> = {
  1: [7, 13, 19], 2: [12, 18, 20], 3: [16, 17, 19], 4: [11, 14, 18], 5: [13, 15, 18],
  6: [9, 14, 16], 7: [1, 15, 17], 8: [10, 16, 20], 9: [6, 11, 19], 10: [8, 12, 17],
  11: [4, 9, 13], 12: [2, 10, 15], 13: [1, 5, 11], 14: [4, 6, 20], 15: [5, 7, 12],
  16: [3, 6, 8], 17: [3, 7, 10], 18: [2, 4, 5], 19: [1, 3, 9], 20: [2, 8, 14],
};

const GOLDEN = (1 + Math.sqrt(5)) / 2;
/** Every mix of plus and minus for a point, in each of the given orders of its coordinates. */
function spread(p: Vec3, orders: [number, number, number][] = [[0, 1, 2]]): Vec3[] {
  const out: Vec3[] = [];
  for (const o of orders) for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
    const q: Vec3 = [p[0] * a, p[1] * b, p[2] * c];
    const v: Vec3 = [q[o[0]]!, q[o[1]]!, q[o[2]]!];
    if (!out.some((w) => Math.hypot(w[0] - v[0], w[1] - v[1], w[2] - v[2]) < 1e-9)) out.push(v);
  }
  return out;
}
/** The three ways to pass the coordinates around. */
const AROUND: [number, number, number][] = [[0, 1, 2], [2, 0, 1], [1, 2, 0]];

/** The corners of each die, about as big next to each other as in a real set (a D20's corners are 1 from its middle). */
function makeCorners(type: DieType): Vec3[] {
  /** Makes a list of points this far from the middle. */
  const sized = (points: Vec3[], size: number) => points.map((p) => unit(p)).map((p): Vec3 => [p[0] * size, p[1] * size, p[2] * size]);
  if (type === 'd4') return sized([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 1.12);
  if (type === 'd6') return sized(spread([1, 1, 1]), 1.08);
  if (type === 'd8') return sized(spread([1, 0, 0], AROUND), 1.08);
  if (type === 'd12') return sized([...spread([1, 1, 1]), ...spread([0, 1 / GOLDEN, GOLDEN], AROUND)], 0.93);
  if (type === 'd20') return sized([-1, 1].flatMap((a) => [-GOLDEN, GOLDEN].flatMap((b): Vec3[] => [[0, a, b], [a, b, 0], [b, 0, a]])), 1);
  // Ten kites: a point above, one below, and a zigzag of ten corners around (just high enough for the kites to be flat).
  const c = Math.cos(Math.PI / 5);
  const zig = (1 - c) / (1 + c);
  const ring = Array.from({ length: 10 }, (_, i): Vec3 => [Math.cos((i * Math.PI) / 5), i % 2 ? zig : -zig, Math.sin((i * Math.PI) / 5)]);
  return ([[0, 1, 0], [0, -1, 0], ...ring] as Vec3[]).map((p): Vec3 => [p[0], p[1], p[2]]);
}

/** Finds the flat faces between the corners: every three corners that have all others on one side of them are part of one. */
function findFaces(corners: Vec3[]): { corners: Vec3[]; normal: Vec3 }[] {
  const out: { corners: Vec3[]; normal: Vec3 }[] = [];
  const n = corners.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = j + 1; k < n; k++) {
    if (i === j || i === k) continue;
    const a = corners[i]!;
    const across = cross(addScaled(corners[j]!, a, -1), addScaled(corners[k]!, a, -1));
    if (Math.hypot(...across) < 1e-6) continue;
    let normal = unit(across);
    if (dot(normal, a) < 0) normal = [-normal[0], -normal[1], -normal[2]];
    const far = dot(normal, a);
    if (corners.some((c) => dot(normal, c) > far + 1e-6) || out.some((f) => dot(f.normal, normal) > 0.9999)) continue;
    const on = corners.filter((c) => dot(normal, c) > far - 1e-6);
    // In order around the face, counter-clockwise from outside, so the graphics chip knows the front.
    const x = unit(addScaled(on[0]!, normal, -far));
    const y = cross(normal, x);
    /** The corner's angle around the middle of the face (0 for the first one). */
    const angle = (c: Vec3) => (Math.atan2(dot(c, y), dot(c, x)) + 2 * Math.PI + 1e-9) % (2 * Math.PI);
    out.push({ normal, corners: on.sort((p, q) => angle(p) - angle(q)) });
  }
  return out;
}

/** The ways a die's edges run; of parallel ones only one. */
function findEdges(faces: { corners: Vec3[] }[]): Vec3[] {
  const out: Vec3[] = [];
  for (const f of faces) f.corners.forEach((c, i) => {
    const way = unit(addScaled(f.corners[(i + 1) % f.corners.length]!, c, -1));
    if (!out.some((e) => Math.abs(dot(e, way)) > 0.9999)) out.push(way);
  });
  return out;
}

/** All turns after which the corners are where corners were before. */
function findTurns(corners: Vec3[]): Quat[] {
  /** The rotation that takes a to a2 and b to b2 (two directions fix a rotation). */
  const between = (a: Vec3, b: Vec3, a2: Vec3, b2: Vec3): Quat => {
    const [n, n2] = [unit(cross(a, b)), unit(cross(a2, b2))];
    const first = turnTo(unit(a), unit(a2), n);
    return mulQuat(turnTo(rotate(first, n), n2, unit(a2)), first);
  };
  const a = corners[corners.length - 1]!;
  const b = corners.find((c) => Math.hypot(...cross(a, c)) > 0.1)!;
  const out: Quat[] = [];
  for (const a2 of corners) for (const b2 of corners) {
    if (Math.abs(dot(a, b) - dot(a2, b2)) > 1e-6 || Math.abs(dot(a, a) - dot(a2, a2)) > 1e-6 || Math.abs(dot(b, b) - dot(b2, b2)) > 1e-6) continue;
    if (Math.hypot(...cross(a2, b2)) < 0.1) continue;
    const q = between(a, b, a2, b2);
    const fits = corners.every((c) => { const r = rotate(q, c); return corners.some((d) => Math.hypot(r[0] - d[0], r[1] - d[1], r[2] - d[2]) < 1e-6); });
    if (fits) out.push(q);
  }
  return out;
}

/**
 * Gives a D20's faces their numbers, like a puzzle: start with 20 anywhere, and give each touching
 * face a number that belongs next to it, going back a step when it doesn't fit.
 */
function numberD20(faces: { corners: Vec3[] }[]): number[] {
  /** Whether two faces share an edge (two corners in common). */
  const touching = (f: number, g: number) => f !== g && faces[f]!.corners.filter((c) => faces[g]!.corners.includes(c)).length === 2;
  const numbers: number[] = new Array<number>(20).fill(0);
  /** Numbers every face still without one; false when the numbers so far can't work. */
  const fill = (): boolean => {
    const next = numbers.findIndex((n, f) => !n && numbers.some((m, g) => m && touching(f, g)));
    if (next < 0) return true;
    const around = numbers.filter((m, g) => m && touching(next, g));
    for (const n of NEIGHBOURS[around[0]!]!) {
      if (numbers.includes(n) || !around.every((m) => NEIGHBOURS[n]!.includes(m))) continue;
      numbers[next] = n;
      if (fill()) return true;
      numbers[next] = 0;
    }
    return false;
  };
  numbers[0] = 20;
  fill();
  return numbers;
}

/** Numbers for all other dice: opposite faces add up to one more than the number of sides (on a D10 to 9, its 0 counting as 0). */
function numberOthers(type: DieType, faces: { normal: Vec3 }[]): number[] {
  const numbers: number[] = new Array<number>(faces.length).fill(0);
  const ten = type === 'd10' || type === 'd100';
  // (A D10 has its odd numbers around one point, like real ones.)
  const order = ten ? [1, 7, 5, 9, 3] : Array.from({ length: faces.length / 2 }, (_, i) => (i % 2 ? i + 1 : faces.length - i));
  const half = ten
    ? faces.map((_, i) => i).filter((i) => faces[i]!.normal[1] > 0).sort((a, b) => Math.atan2(faces[a]!.normal[2], faces[a]!.normal[0]) - Math.atan2(faces[b]!.normal[2], faces[b]!.normal[0]))
    : null;
  for (const n of order) {
    const f = half ? half.shift()! : numbers.indexOf(0);
    numbers[f] = n;
    const opposite = faces.findIndex((g) => dot(g.normal, faces[f]!.normal) < -0.9999);
    numbers[opposite] = ten ? (9 - n) || 10 : faces.length + 1 - n;
  }
  return numbers;
}

/** Builds one die. */
function makeShape(type: DieType): Shape {
  const corners = makeCorners(type);
  const flat = findFaces(corners);
  const rest = dot(flat[0]!.normal, flat[0]!.corners[0]!);
  const turns = findTurns(corners);
  const edges = findEdges(flat);
  const reach = Math.max(...corners.map((c) => Math.hypot(...c)));
  // (Solid dice of weight 1. The two D10s are not the same around every axis: about the middle of it.)
  const inertia = { d4: 0.167, d6: 0.259, d8: 0.233, d10: 0.25, d100: 0.25, d12: 0.268, d20: 0.2894 }[type];
  if (type === 'd4') {
    // The number at each corner is what counts when that corner points up. Every face shows the numbers of its three corners.
    const faces = flat.map((f): Face => ({ ...f, up: unit(addScaled(f.corners[0]!, f.normal, -rest)), numbers: f.corners.map((c) => ({ number: corners.indexOf(c) + 1, toward: unit(addScaled(c, f.normal, -rest)) })) }));
    // (`up` is away from the face in front, so that one face looks straight at the viewer.)
    const sides = corners.map((c, i): Side => {
      const normal = unit(c);
      const front = flat.find((f) => f.corners.includes(c))!.normal;
      const side = unit(addScaled(front, normal, -dot(front, normal)));
      return { number: i + 1, normal, up: [-side[0], -side[1], -side[2]] };
    });
    return { type, corners, faces, sides, rest, reach, edges, inertia, turns };
  }
  const numbers = type === 'd20' ? numberD20(flat) : numberOthers(type, flat);
  const faces = flat.map((f, i): Face => {
    // The number's top points to a corner, on a D6 to an edge, and on a D10 to the point of the kite.
    let top = f.corners[0]!;
    if (type === 'd6') top = addScaled(f.corners[0]!, f.corners[1]!, 1);
    if (type === 'd10' || type === 'd100') top = f.corners.find((c) => Math.abs(c[1]) > 0.9)!;
    const up = unit(addScaled(top, f.normal, -dot(top, f.normal)));
    return { ...f, up, numbers: [{ number: numbers[i]!, toward: null }] };
  });
  return { type, corners, faces, sides: faces.map((f) => ({ number: f.numbers[0]!.number, normal: f.normal, up: f.up })), rest, reach, edges, inertia, turns };
}

const made = new Map<DieType, Shape>();
/** The shape of a die (worked out the first time it's needed). */
export function shapeOf(type: DieType): Shape {
  let shape = made.get(type);
  if (!shape) made.set(type, shape = makeShape(type));
  return shape;
}

/**
 * The turn that shows a result to somebody looking at the die: its face straight at them (`toward` points
 * from the die to them), and the number upright (`up`: what is up for them). A D4's number is at a corner, so it
 * shows a face with that corner up.
 */
export function showSide(shape: Shape, number: number, toward: Vec3, up: Vec3): Quat {
  let { normal, up: top } = shape.sides.find((s) => s.number === number)!;
  if (shape.type === 'd4') {
    const face = shape.faces.find((f) => f.numbers.some((n) => n.number === number))!;
    normal = face.normal;
    top = face.numbers.find((n) => n.number === number)!.toward!;
  }
  const facing = turnTo(normal, toward, top);
  return mulQuat(turnTo(rotate(facing, top), up, toward), facing);
}

/** The result on top when the die is turned by q. */
export function topSide(shape: Shape, q: Quat): Side {
  return shape.sides.reduce((best, f) => (rotate(q, f.normal)[1] > rotate(q, best.normal)[1] ? f : best));
}

// ---------------------------------------------------------------- the throw

/** One hit: when (seconds), how hard (0 to 1), where, and whether it was against another die instead of the table. `z` is only there when the die really came down on the table, and not for a hit against another die or the edge of the picture. */
export interface Impact { t: number; force: number; x: number; z?: number; dice: boolean; /** Against the glass of the screen, from inside. */ glass?: boolean }
/** How a die moves at one moment: where it is, how fast it moves and spins, and how it's turned. */
export interface Motion { position: Vec3; velocity: Vec3; spin: Vec3; rotation: Quat }
/** A finished roll: what came up, how long it took, where the die was all along, and its hits. */
export interface Roll {
  number: number;
  seconds: number;
  /** Where the die is at t seconds (rolled alone it ends lying still at 0, 0; otherwise wherever it rolled). */
  at(t: number): { position: Vec3; rotation: Quat };
  /** The same with its speed and spin, so that the roll can go on from there with another die on the table. */
  motion(t: number): Motion;
  impacts: Impact[];
  /** When it first touches the table or another die. */
  touches: number;
  /** Whether it moved at all (one that lay there may never be hit). */
  moved: boolean;
}

export const STEP = 1 / 240; // seconds per physics step
const KEEP = 2; // every 2nd step is kept in the recording (120 a second)
const RATE = 1 / (STEP * KEEP);
export const GRAVITY = 42;
const BOUNCE = 0.42; // how much speed a hit on the table gives back
const GRIP = 0.38; // friction with the table
const DICE_BOUNCE = 0.55; // the same between two dice: hard plastic bounces better than a die on a table,
const DICE_GRIP = 0.12; // and is smoother
const SOFT = 0.25; // the edges of the table are this soft
const MAX_SECONDS = 5;
const MAX_SECONDS_GROUP = 8; // (several dice keep each other going a bit longer)
const TIRED = 2.2; // from this many seconds on, dice thrown together slow down sooner
const QUIET = 24; // a die that hardly moves for this many steps has stopped
const HANDFUL = 6; // more dice than this are a heap (see calmDown and rollDice)
const LOOK = 8; // in a heap, which dice are near each other is looked up again after so many steps
const NEAR = 5; // and this near counts: no two dice get from further apart to touching in that time

/** An edge of the table, seen from above: the die's middle stays where x·nx + z·nz is at most `far`. */
export interface Wall { nx: number; nz: number; far: number; /** How much further out it stands for each step up (only for dice in tumble.ts). */ slope?: number }

/** A random rotation where every way up is equally likely, which is what makes the die fair. */
export function randomRotation(random: () => number): Quat {
  const [a, b, c] = [random(), random() * 2 * Math.PI, random() * 2 * Math.PI];
  return [Math.sqrt(1 - a) * Math.sin(b), Math.sqrt(1 - a) * Math.cos(b), Math.sqrt(a) * Math.sin(c), Math.sqrt(a) * Math.cos(c)];
}

/** A throw by the app itself (a press on the button): the die comes flying in from behind the viewer. `heading`: how far to the right it goes, as an angle. */
function launchFromBehind(random: () => number, speed: number, heading = (random() - 0.5) * 1.2): Motion {
  const go = speed * (0.92 + random() * 0.16);
  return {
    position: [0, 3.2 + random(), 0],
    velocity: [Math.sin(heading) * go, 1 + random() * 2, -Math.cos(heading) * go],
    rotation: randomRotation(random),
    // It tumbles forward the way it flies, with some random spin.
    spin: [-Math.cos(heading) * go * 0.7 + (random() - 0.5) * 8, (random() - 0.5) * 8, -Math.sin(heading) * go * 0.7 + (random() - 0.5) * 8],
  };
}

/** One die that takes part in a throw. A die that is `lying` starts still and stays on its side: a hit pushes it over the table, but its number doesn't change. */
interface Player { shape: Shape; start: Motion; lying?: boolean }

/** A die during the throw: how it moves now, and what is written down about it. */
export interface Body {
  shape: Shape;
  lying: boolean;
  pos: Vec3; vel: Vec3; rot: Quat; spin: Vec3;
  /** Its corners as it's turned now, seen from its middle. */
  corners: Vec3[];
  /** For how many steps it has hardly moved; once it has stopped it `rests` until something hits it. */
  still: number;
  rests: boolean;
  /** Still on its way in from outside the table's edges. */
  coming: boolean;
  /** For how many steps it has been leaning on another die. */
  leaning: number;
  /** The recording, and the moment in it when the die stopped. */
  path: Motion[];
  end: number;
  impacts: Impact[];
  touches: number;
  moved: boolean;
  /** Which way gravity pulls it, and how hard (straight down, unless the table is tilted: see tumble.ts). */
  pull: Vec3;
  /** How strong the table's friction is, and how fast a die that lies on it may slide along all the same (0 for a level table). */
  grip: number;
  creep: { x: number; z: number };
}

/** Where two dice touch: the direction from a to b, how deep they are in each other, and the place. */
interface Contact { normal: Vec3; depth: number; place: Vec3 }

/** The direction in which two dice had a gap between them the last time: out of a face of one of them, or at a right angle to an edge of each. Null: there was none. */
type Gap = { one: Body; other: Body; sign: 1 | -1; face: Vec3 } | { edge: Vec3; edge2: Vec3 } | null;
/** Two dice of a throw, and the last gap between them. */
export interface Pair { a: Body; b: Body; gap: Gap }

/** How far the furthest of these corners reaches in a direction. (A plain loop: this runs many thousands of times in a roll.) */
export function reachOf(corners: Vec3[], x: number, y: number, z: number): number {
  let most = -Infinity;
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i]!;
    const d = c[0] * x + c[1] * y + c[2] * z;
    if (d > most) most = d;
  }
  return most;
}
/** How deep two dice are in each other along a direction from a to b (0 or less: there's a gap). */
const deepAlong = (a: Body, b: Body, apart: Vec3, n: Vec3) => reachOf(a.corners, n[0], n[1], n[2]) + reachOf(b.corners, -n[0], -n[1], -n[2]) - dot(apart, n);

/** The direction at a right angle to an edge of each die, from a to b. Null when the edges are as good as parallel (the faces have looked there). */
function acrossEdges(e: Vec3, o: Vec3, apart: Vec3): Vec3 | null {
  const n = cross(e, o);
  const long = Math.hypot(n[0], n[1], n[2]);
  if (long < 0.05) return null;
  const s = (dot(n, apart) < 0 ? -1 : 1) / long;
  return [n[0] * s, n[1] * s, n[2] * s];
}

/** Whether the gap between two dice from the last time is still there. Dice move very little in a step, so it nearly always is, and then there is no need to look in every other direction. */
function stillApart(pair: Pair, apart: Vec3): boolean {
  const { a, b, gap } = pair;
  if (!gap) return false;
  if ('face' in gap) {
    const n = rotate(gap.one.rot, gap.face);
    const middle = dot(apart, n) * gap.sign;
    return middle >= 0 && gap.one.shape.rest - middle + reachOf(gap.other.corners, -n[0], -n[1], -n[2]) <= 0;
  }
  const n = acrossEdges(rotate(a.rot, gap.edge), rotate(b.rot, gap.edge2), apart);
  return Boolean(n) && deepAlong(a, b, apart, n!) <= 0;
}

/** The corners (from the middle of the page) of a die that reach furthest in a direction: one, or all of an edge or face. */
function furthest(b: Body, way: Vec3, room: number): Vec3[] {
  const most = Math.max(...b.corners.map((c) => dot(c, way)));
  return b.corners.filter((c) => dot(c, way) > most - room).map((c) => addScaled(b.pos, c, 1));
}
/** The point in the middle of some points. */
const middleOf = (points: Vec3[]): Vec3 => points.reduce((sum, p) => addScaled(sum, p, 1 / points.length), [0, 0, 0] as Vec3);

/**
 * Whether two dice touch, and where. If any direction exists in which there is a gap between them,
 * they don't. For shapes like these it's enough to look along the way each face looks, and at a right
 * angle to an edge of each. If there is a gap nowhere, the direction in which they are the least
 * deep in each other is the one they push each other away in.
 */
function touch(pair: Pair): Contact | null {
  const { a, b } = pair;
  const apart = addScaled(b.pos, a.pos, -1);
  const reach = a.shape.reach + b.shape.reach;
  if (dot(apart, apart) > reach * reach || stillApart(pair, apart)) return null;
  pair.gap = null;
  let depth = Infinity;
  let normal: Vec3 = [0, 1, 0];
  let face: Body | null = null;
  // Straight out of every face of one die: how far does the other one's nearest corner come in?
  for (const [one, other, sign] of [[a, b, 1], [b, a, -1]] as const) for (const f of one.shape.faces) {
    const n = rotate(one.rot, f.normal);
    const middle = dot(apart, n) * sign;
    if (middle < 0) continue; // (a face on the far side)
    const deep = one.shape.rest - middle + reachOf(other.corners, -n[0], -n[1], -n[2]);
    if (deep <= 0) { pair.gap = { one, other, sign, face: f.normal }; return null; }
    if (deep < depth) { depth = deep; normal = [n[0] * sign, n[1] * sign, n[2] * sign]; face = one; }
  }
  // Edge against edge. (A face wins when it's close, because its direction is steadier.)
  const others = b.shape.edges.map((e) => rotate(b.rot, e));
  for (const edge of a.shape.edges) {
    const e = rotate(a.rot, edge);
    for (let k = 0; k < others.length; k++) {
      const n = acrossEdges(e, others[k]!, apart);
      if (!n) continue;
      const deep = deepAlong(a, b, apart, n);
      if (deep <= 0) { pair.gap = { edge, edge2: b.shape.edges[k]! }; return null; }
      if (deep < depth * 0.95 - 0.002) { depth = deep; normal = n; face = null; }
    }
  }
  const back: Vec3 = [-normal[0], -normal[1], -normal[2]];
  if (face) return { normal, depth, place: middleOf(face === a ? furthest(b, back, 0.03) : furthest(a, normal, 0.03)) };
  // Two edges touch where they come closest to each other.
  const [p, q] = [furthest(a, normal, 1e-4), furthest(b, back, 1e-4)];
  if (p.length !== 2 || q.length !== 2) return { normal, depth, place: middleOf([middleOf(p), middleOf(q)]) };
  const [u, v, w] = [addScaled(p[1]!, p[0]!, -1), addScaled(q[1]!, q[0]!, -1), addScaled(p[0]!, q[0]!, -1)];
  const [uu, uv, vv, uw, vw] = [dot(u, u), dot(u, v), dot(v, v), dot(u, w), dot(v, w)];
  const along = Math.max(0, Math.min(1, (uv * vw - vv * uw) / (uu * vv - uv * uv || 1)));
  return { normal, depth, place: addScaled(p[0]!, u, along) };
}

/** How easily a push at `r` (from the die's middle) in direction `n` moves a die. A lying one only slides and turns on the table, and one that rests doesn't move. */
export function ease(b: Body, r: Vec3, n: Vec3): number {
  if (b.rests) return 0;
  const lever = cross(r, n);
  return b.lying ? n[0] * n[0] + n[2] * n[2] + (lever[1] * lever[1]) / b.shape.inertia : 1 + dot(lever, lever) / b.shape.inertia;
}
/** Pushes a die at `r` in direction `n`: that changes how it moves and how it spins. */
export function shove(b: Body, r: Vec3, n: Vec3, push: number) {
  if (b.rests) return;
  const lever = cross(r, n);
  b.vel = b.lying ? [b.vel[0] + n[0] * push, 0, b.vel[2] + n[2] * push] : addScaled(b.vel, n, push);
  b.spin = b.lying ? [0, b.spin[1] + (lever[1] * push) / b.shape.inertia, 0] : addScaled(b.spin, lever, push / b.shape.inertia);
}
/** How fast the point at `r` of a die moves. */
export const speedAt = (b: Body, r: Vec3): Vec3 => (b.rests ? [0, 0, 0] : addScaled(b.vel, cross(b.spin, r), 1));

/** Slows the sliding of a die's corner over the table, by at most `most`. (On a tilted table until it only creeps down.) */
function rubTable(b: Body, r: Vec3, most: number) {
  const [sx, , sz] = speedAt(b, r);
  const s: Vec3 = [sx - b.creep.x, 0, sz - b.creep.z];
  const slide = Math.hypot(s[0], s[2]);
  if (slide < 1e-6) return;
  const back: Vec3 = [-s[0] / slide, 0, -s[2] / slide];
  shove(b, r, back, Math.min(slide / ease(b, r, back), most));
}

/** A die at the start of a throw. */
export const makeBody = ({ shape, start, lying = false }: Player): Body => ({
  shape, lying, rests: lying, pos: start.position, vel: start.velocity, rot: start.rotation, spin: start.spin,
  corners: shape.corners.map((c) => rotate(start.rotation, c)),
  still: 0, coming: true, leaning: 0, path: [], end: 0, impacts: [], touches: 0, moved: !lying, pull: [0, -GRAVITY, 0], grip: GRIP, creep: { x: 0, z: 0 },
});
/** Every two of these dice. */
export const pairUp = (bodies: Body[]): Pair[] => bodies.flatMap((a, k) => bodies.slice(k + 1).map((b) => ({ a, b, gap: null })));

/** Only the pairs of dice that could touch each other soon. */
export const nearby = (all: Pair[]): Pair[] => all.filter(({ a, b }) => (a.pos[0] - b.pos[0]) ** 2 + (a.pos[1] - b.pos[1]) ** 2 + (a.pos[2] - b.pos[2]) ** 2 < NEAR * NEAR);

/**
 * Helps a die in a heap to come to rest. So many dice keep bumping and leaning on each other for a long time, so the
 * longer it takes the harder it gets to roll on, and one that hardly moves is laid down on the side it's nearest to. That's
 * just as fair: it depends on how the die is turned, and never on what is written on it.
 */
function calmDown(b: Body, late: number) {
  const slow = Math.max(0.94, 1 - late * 0.012);
  b.spin = [b.spin[0] * slow, b.spin[1], b.spin[2] * slow];
  if (b.lying || Math.hypot(...b.vel) > 1.5 || Math.hypot(...b.spin) > 2) return;
  b.rot = blend(b.rot, flatEnd(b), Math.min(0.05, late * 0.02));
  b.corners = b.shape.corners.map((c) => rotate(b.rot, c));
}

/**
 * Works out one throw of one or more dice: they fly, bounce, tumble, hit each other and come to rest.
 * With `walls` they also bounce off the edges of the table. Null when not all of them have stopped in time.
 */
function throwAll(players: Player[], walls: Wall[] = []): Body[] | null {
  const bodies = players.map(makeBody);
  const all = pairUp(bodies);
  let near = all; // (in a heap most dice are far apart, and looking at every two of them in every step would take too long)
  for (let i = 0; bodies.some((b) => !b.rests); i++) {
    const now = i * STEP;
    if (now > (bodies.length > 1 ? MAX_SECONDS_GROUP : MAX_SECONDS)) return null;
    if (i % KEEP === 0) for (const b of bodies) b.path.push({ position: b.pos, velocity: b.vel, rotation: b.rot, spin: b.spin });
    if (bodies.length > HANDFUL && i % LOOK === 0) near = nearby(all);
    stepAll(bodies, near, walls, now);
  }
  return bodies;
}

/**
 * One step of the physics, `now` seconds into the throw. It moves every die a little, then every corner
 * that is in the table pushes back: up, so it bounces, and against its sliding, so it starts to roll. Two
 * dice that touch push each other away in the same manner.
 */
export function stepAll(bodies: Body[], all: Pair[], walls: Wall[], now: number) {
  for (const b of bodies) if (!b.rests && !b.lying) b.vel = addScaled(b.vel, b.pull, STEP);

  // The dice touching each other, and how fast each two should part (their bounce).
  const pairs: { a: Body; b: Body; n: Vec3; ra: Vec3; rb: Vec3; depth: number; part: number; push: number }[] = [];
  for (const pair of all) {
    const { a, b } = pair;
    if (a.rests && b.rests) continue;
    const found = touch(pair);
    if (!found) continue;
    const { normal: n, depth, place } = found;
    const [ra, rb] = [addScaled(place, a.pos, -1), addScaled(place, b.pos, -1)];
    const closing = dot(speedAt(a, ra), n) - dot(speedAt(b, rb), n);
    // Something that rests only gets going from a real hit, or when it's in the way of a die that has to come in from the edge.
    if (closing > 0.15 || depth > 0.03) for (const d of [a, b]) if (d.rests) { d.rests = false; d.still = 0; d.moved = true; }
    for (const d of [a, b]) d.touches ||= now || STEP;
    pairs.push({ a, b, n, ra, rb, depth, part: closing > 1 ? closing * DICE_BOUNCE : 0, push: 0 });
  }

  // The corners touching the table, and how fast each should leave it.
  const touching = bodies.flatMap((b) => (b.rests || b.lying || b.pos[1] > b.shape.reach + 0.004 ? [] : b.corners.filter((r) => b.pos[1] + r[1] < 0.004).map((r) => {
    const down = speedAt(b, r)[1];
    return { b, r, leave: down < -1.2 ? -down * BOUNCE : 0, push: 0 };
  })));
  const hits = new Map<Body, number>();
  for (const c of touching) c.b.touches ||= now;
  for (let round = 0; round < 6; round++) {
    for (const c of touching) {
      // Up: enough push that the corner stops going down (or bounces), never pulling it down.
      const push = Math.max(0, c.push + (c.leave - speedAt(c.b, c.r)[1]) / ease(c.b, c.r, UP));
      shove(c.b, c.r, UP, push - c.push);
      hits.set(c.b, (hits.get(c.b) || 0) + push - c.push);
      c.push = push;
      // Sideways: friction slows the corner's sliding, by at most its grip times the push up.
      rubTable(c.b, c.r, (c.b.grip * c.push) / 2);
    }
    for (const p of pairs) {
      const { a, b, n, ra, rb } = p;
      /** How fast b moves away from a at the place they touch. */
      const leaving = () => addScaled(speedAt(b, rb), speedAt(a, ra), -1);
      const both = ease(a, ra, n) + ease(b, rb, n);
      if (both < 0.01) continue; // (right on top of a lying die, which can't go down)
      const push = Math.max(0, p.push + (p.part - dot(leaving(), n)) / both);
      shove(a, ra, n, p.push - push);
      shove(b, rb, n, push - p.push);
      p.push = push;
      // And a little friction, across the direction they push in.
      const s = leaving();
      const across = addScaled(s, n, -dot(s, n));
      const slide = Math.hypot(...across);
      if (slide < 1e-6) continue;
      const back = unit(across);
      const rub = Math.min(slide / (ease(a, ra, back) + ease(b, rb, back)), (DICE_GRIP * push) / 2);
      shove(a, ra, back, rub);
      shove(b, rb, back, -rub);
    }
  }
  for (const [b, hit] of hits) if (hit > 1.1) b.impacts.push({ t: now, force: Math.min(1, hit / 16), x: b.pos[0], z: b.pos[2], dice: false });
  for (const { a, push, part, b } of pairs) if (part && push > 0.4) (a.moved ? a : b).impacts.push({ t: now, force: Math.min(1, push / 9), x: a.pos[0], dice: true });

  // Dice don't stop leaning or lying on each other: they get slippery then, and slide apart, harder the longer it takes.
  for (const { a, b, ra, rb } of pairs) {
    const [dx, dz] = [b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]];
    const long = Math.hypot(dx, dz);
    const away: Vec3 = long > 0.01 ? [dx / long, 0, dz / long] : [1, 0, 0];
    for (const [d, r, sign] of [[a, ra, -1], [b, rb, 1]] as const) {
      if (d.rests || d.lying || Math.hypot(...d.vel) > 2 || liesFlat(d)) continue;
      d.leaning++;
      shove(d, [r[0] * 0.3, r[1] * 0.3, r[2] * 0.3], away, sign * Math.min(0.6, 0.03 + d.leaning * 0.004));
    }
  }

  for (const b of bodies) {
    if (b.rests) continue;
    // At an edge of the table it bounces back like off a wall, and after a real hit its spin turns along. (A die let
    // go beyond the edge glides back in. One that is thrown from behind the viewer first has to come in.)
    let outside = false;
    for (const w of walls) {
      const over = b.pos[0] * w.nx + b.pos[2] * w.nz - (w.far - SOFT);
      const out = b.vel[0] * w.nx + b.vel[2] * w.nz;
      // (One that just tips over there gets the room for that, or it would be stuck halfway. It glides back once it's flat.)
      const slow = out < 0.8 && over < 1.2;
      if (over <= 0 || (slow && (over < SOFT + 0.01 || !liesFlat(b)))) continue;
      outside = true;
      if (b.coming && out < -4) continue;
      if (out > 0) {
        b.vel = [b.vel[0] - 1.55 * out * w.nx, b.vel[1], b.vel[2] - 1.55 * out * w.nz];
        if (!b.lying && out > 0.8) b.spin = [b.vel[2] * 0.7, b.spin[1] * 0.6, -b.vel[0] * 0.7];
        if (out > 1.5) b.impacts.push({ t: now, force: Math.min(1, out / 20), x: b.pos[0], dice: false });
      }
      const back = Math.min(over - (slow ? SOFT : 0), (slow ? 4 : 14) * STEP);
      b.pos = [b.pos[0] - back * w.nx, b.pos[1], b.pos[2] - back * w.nz];
    }
    if (!outside) b.coming = false;
    else b.still = -1; // (it can't stop there)

    // A lying die that was hit slides and turns until the table has slowed it down.
    if (b.lying) {
      const fast = Math.hypot(b.vel[0], b.vel[2]);
      const k = Math.max(0, 1 - (GRIP * GRAVITY * STEP) / (fast || 1));
      b.vel = [b.vel[0] * k, 0, b.vel[2] * k];
      b.spin = [0, b.spin[1] * Math.max(0, 1 - (GRIP * GRAVITY * 1.5 * STEP) / (Math.abs(b.spin[1]) || 1)), 0];
    }
    // Move and turn by this step's speed, then lift the die out of the table if it sank in.
    b.pos = addScaled(b.pos, b.vel, STEP);
    const [sx, sy, sz] = b.spin;
    const d = mulQuat([sx, sy, sz, 0], b.rot);
    b.rot = unitQuat([b.rot[0] + d[0] * STEP / 2, b.rot[1] + d[1] * STEP / 2, b.rot[2] + d[2] * STEP / 2, b.rot[3] + d[3] * STEP / 2]);
    b.corners = b.shape.corners.map((c) => rotate(b.rot, c));
    // (Several dice keep bumping each other along, so after a while they roll on a bit less easily.)
    const slow = bodies.length > 1 && now > TIRED ? 0.993 : 0.9992;
    b.spin = [sx * slow, sy * 0.997, sz * slow];
    if (bodies.length > HANDFUL && now > TIRED) calmDown(b, now - TIRED);
  }
  // Dice that sank into each other move apart a bit (one that rests stays where it is).
  for (const { a, b, n, depth } of pairs) {
    const share = (depth - 0.01) * (a.rests || b.rests ? 0.4 : 0.2);
    if (share <= 0) continue;
    for (const [d, sign] of [[a, -1], [b, 1]] as const) {
      if (!d.rests) d.pos = [d.pos[0] + n[0] * share * sign, d.pos[1] + (d.lying ? 0 : n[1] * share * sign), d.pos[2] + n[2] * share * sign];
    }
  }
  for (const b of bodies) {
    if (b.rests) continue;
    const lowest = b.pos[1] - reachOf(b.corners, 0, -1, 0);
    if (lowest < 0) b.pos = [b.pos[0], b.pos[1] - lowest, b.pos[2]];
    const quiet = Math.hypot(...b.vel) < 0.25 && Math.hypot(...b.spin) < 0.3 && liesFlat(b) && b.still >= 0;
    b.still = quiet ? b.still + 1 : 0;
    if (b.still < QUIET) continue;
    b.rests = true;
    b.leaning = 0;
    b.vel = b.spin = [0, 0, 0];
    b.end = b.path.length;
  }
}
/** Straight up. */
const UP: Vec3 = [0, 1, 0];
/** Whether a die lies on the table with one side on top (as good as) level. */
export const liesFlat = (b: Body) => b.pos[1] < b.shape.rest + 0.08 && rotate(b.rot, topSide(b.shape, b.rot).normal)[1] > 0.999;

/**
 * Makes the finished roll of a die out of its recording, moved so that what was at `middle` is at 0, 0.
 * `swap` puts its numbers on other sides (see swapSides): from the start, or with `tumble` bit by bit until that moment.
 */
function finish(b: Body, middle: Vec3 = [0, 0, 0], swap: Quat = [0, 0, 0, 1], tumble = 0): Roll {
  // Lie perfectly flat at the end: the last tiny tilt is turned away over the last moments.
  const flat = flatEnd(b);
  const last = b.end;
  const path = b.path.slice(0, last);
  path.push({ position: b.moved ? [b.pos[0], b.shape.rest, b.pos[2]] : b.pos, rotation: flat, velocity: [0, 0, 0], spin: [0, 0, 0] });
  const EASE = 14;
  for (let k = Math.max(0, last - EASE); k < last; k++) path[k] = { ...path[k]!, rotation: blend(path[k]!.rotation, flat, 1 - (last - k) / EASE) };
  /** The rotation at t seconds, with the numbers swapped around. (A tumble starts and ends softly.) */
  const swapped = (q: Quat, t: number) => {
    const m = tumble ? Math.max(0, Math.min(1, t / tumble)) : 1;
    return mulQuat(q, m < 1 ? blend([0, 0, 0, 1], swap, m * m * (3 - 2 * m)) : swap);
  };
  /** Where a place of the recording is after moving. */
  const moved = (p: Vec3): Vec3 => [p[0] - middle[0], p[1], p[2] - middle[2]];
  return {
    number: topSide(b.shape, mulQuat(flat, swap)).number,
    seconds: last / RATE,
    touches: b.touches,
    moved: b.moved,
    impacts: b.impacts.map((h) => ({ ...h, x: h.x - middle[0], ...(h.z === undefined ? {} : { z: h.z - middle[2] }) })),
    /** Reads the recording, blending between the two nearest moments. */
    at(t) {
      const f = Math.max(0, Math.min(last, t * RATE));
      const [a, z] = [path[Math.floor(f)]!, path[Math.ceil(f)]!];
      const m = f - Math.floor(f);
      return { position: moved(addScaled(a.position, addScaled(z.position, a.position, -1), m)), rotation: swapped(blend(a.rotation, z.rotation, m), t) };
    },
    /** The nearest moment of the recording. */
    motion(t) {
      const m = path[Math.max(0, Math.min(last, Math.round(t * RATE)))]!;
      return { ...m, position: moved(m.position), rotation: swapped(m.rotation, t) };
    },
  };
}

/** How a die that has stopped is turned once its last tiny tilt is gone. */
export function flatEnd(b: Body): Quat {
  const n = rotate(b.rot, topSide(b.shape, b.rot).normal);
  return mulQuat(unitQuat([-n[2], 0, n[0], 1 + n[1]]), b.rot);
}

/** A rotation part of the way from a (m = 0) to b (m = 1). */
export function blend(a: Quat, b: Quat, m: number): Quat {
  // (q and -q are the same rotation: take the one on a's side, or it would go the long way round.)
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -m : m;
  return unitQuat([a[0] * (1 - m) + b[0] * s, a[1] * (1 - m) + b[1] * s, a[2] * (1 - m) + b[2] * s, a[3] * (1 - m) + b[3] * s]);
}

/** The shortest turn from direction a to direction b (`axis`: what to turn around when they are opposite). */
export function turnTo(a: Vec3, b: Vec3, axis: Vec3): Quat {
  const c = cross(a, b);
  return dot(a, b) < -0.9999 ? [...axis, 0] : unitQuat([c[0], c[1], c[2], 1 + dot(a, b)]);
}

/**
 * The turn after which the die looks the same but has side `a` where side `b` was. Where there are
 * several, the one that has the number's top pointing away from the viewer the most, for a die that
 * lies turned by `end`.
 */
function swapSides(shape: Shape, a: Side, b: Side, end: Quat): Quat {
  let best: Quat = [0, 0, 0, 1];
  let away = 2;
  for (const q of shape.turns) {
    if (dot(rotate(q, a.normal), b.normal) < 0.999) continue;
    const z = rotate(end, rotate(q, a.up))[2];
    if (z < away) { away = z; best = q; }
  }
  return best;
}

/** How crooked a die lies when it's turned by q: -1 when the top of the number on `side` points away from the viewer, as it should, and 1 when it's upside down. */
const crookedness = (q: Quat, side: Side) => rotate(q, side.up)[2];

/** How many throws are tried for a number that isn't crooked (a D10 can't be helped by swapping, so it takes the best of these). */
const TRIES = 16;

/**
 * Rolls one die. `speed` is how fast it comes in (faster = from further away).
 *
 * Whatever lands on top is the result. Only with `wanted` is that decided beforehand (for the dice that
 * lie ready when the page opens): the numbers are then swapped around on the die so that the wanted
 * one ends up on top, which works because every side has the same shape.
 *
 * The same trick turns the number that came up so it isn't upside down for the viewer. Throws
 * where it would still be too crooked are thrown again. That stays fair: which way a number
 * points has nothing to do with which number it is.
 */
export function rollDie(type: DieType, speed = 15, random: () => number = Math.random, wanted?: number): Roll {
  const shape = shapeOf(type);
  let best: Roll | null = null;
  let crooked = 2;
  for (let i = 0; i < TRIES * 3; i++) {
    if (best && i >= TRIES) break;
    const body = throwAll([{ shape, start: launchFromBehind(random, speed) }])?.[0];
    if (!body) continue;
    const end = flatEnd(body);
    const top = topSide(shape, end);
    const side = shape.sides.find((f) => f.number === wanted) || top;
    const swap = swapSides(shape, side, top, end);
    const z = crookedness(mulQuat(end, swap), side);
    if (z > crooked) continue;
    crooked = z;
    best = finish(body, body.pos, swap); // (moved so that it ends in the middle: that's how the die always stops in view)
    if (z < -0.8) break;
  }
  if (!best) throw new Error('The die never stopped rolling');
  return best;
}

/** How far each die usually gets in a throw of several at a speed of 16: round ones roll on for longest. (A bit less far than alone, because hitting each other slows them down.) They start that far away, so they stop around the middle. */
const TRAVEL: Record<DieType, number> = { d4: 8.5, d6: 12.6, d8: 11.3, d10: 16.2, d100: 16.2, d12: 19.4, d20: 16.8 };
/** How many throws of several dice are tried until all of them have stopped in time. */
const GROUP_TRIES = 30;

/**
 * Rolls several dice in one throw, so they hit each other on the way. They leave the hand close
 * together and one after the other, and stay between the edges of the table.
 *
 * It's as fair as a single die: each one starts turned at random, and a hit doesn't know what is
 * written on a side. The numbers that come up are turned the right way round for the viewer as in rollDie.
 */
export function rollDice(types: DieType[], speed: number, walls: Wall[], random: () => number = Math.random): Roll[] {
  // (Twice as fast gets a die three times as far.)
  const far = ((speed / 16) ** 1.6 * types.reduce((n, type) => n + TRAVEL[type], 0)) / types.length;
  // A handful leaves the hand two by two. A heap is about as wide as it's long, or the last dice would start very far away, but not wider than the table.
  const heap = types.length > HANDFUL;
  const room = 2 * Math.min(...walls.filter((w) => Math.abs(w.nx) > 0.7).map((w) => w.far));
  const across = heap ? Math.max(2, Math.min(Math.floor((room - 1) / 2.3), Math.round(Math.sqrt(types.length * 0.8)))) : 2;
  for (let i = 0; i < GROUP_TRIES; i++) {
    const heading = (random() - 0.5) * 0.7;
    // Places in the hand: two (or in a heap more) next to each other, and the next ones behind them. Who goes where is drawn.
    const places = types.map((_, k) => ({ k, draw: random() })).sort((a, b) => a.draw - b.draw).map((p) => p.k);
    const players = types.map((type, k): Player => {
      const place = places[k]!;
      // (They aim a little at each other, or they'd fly side by side.)
      const side = places.length === 1 ? 0 : (place % across) * 2 - across + 1;
      const start = launchFromBehind(random, speed, heading - side * (heap ? 0.01 : 0.06) + (random() - 0.5) * 0.2);
      const back = far + (Math.floor(place / across) - Math.floor((types.length - 1) / across) / 2) * 2.3;
      return { shape: shapeOf(type), start: { ...start, position: [side * 1.15 - Math.sin(heading) * back, start.position[1], Math.cos(heading) * back] } };
    });
    const bodies = throwAll(players, walls);
    if (bodies) return bodies.map((b) => { const top = topSide(b.shape, b.rot); return finish(b, undefined, swapSides(b.shape, top, top, flatEnd(b))); });
  }
  throw new Error('The dice never stopped rolling');
}

/** The fastest a hand can throw. */
const MAX_HAND = 30;

/** A die that is on the table already when another one is thrown by hand: how it moves at that moment, whether it lies still, and whether it hasn't touched anything yet. */
export interface Other { type: DieType; motion: Motion; lying: boolean; flying: boolean }

/**
 * Rolls a die that was in somebody's hand: from where they let go, the way they swung it (hardly
 * moving = it just drops), between the edges of the table. The other dice on the table are in its
 * way: one that lies there is pushed aside but keeps its number, and one that still rolls goes
 * on rolling. Gives the roll of the thrown die, followed by those of the others.
 *
 * Every number is as likely as any other, however the die was held or put down: the number is drawn
 * first. The hand's throw is worked out, and then, before the die first touches anything, it tumbles
 * a little extra so that the drawn number is where the top will be. (That extra tumble ends with every
 * side exactly where another side was, so the rest of the throw stays right.) The same goes for the
 * number not being too crooked, as in rollDie. A die that is still in the air from an earlier throw
 * gets its number drawn again, because this throw may change its way.
 */
export function rollFromHand(type: DieType, hand: { position: Vec3; velocity: Vec3; rotation: Quat }, walls: Wall[], random: () => number = Math.random, others: Other[] = []): Roll[] {
  const shape = shapeOf(type);
  const fast = Math.hypot(hand.velocity[0], hand.velocity[2]);
  const k = fast > MAX_HAND ? MAX_HAND / fast : 1;
  const [vx, vz] = [hand.velocity[0] * k, hand.velocity[2] * k];
  /** Draws one of a die's sides. */
  const draw = (s: Shape) => s.sides[Math.min(s.sides.length - 1, Math.floor(random() * s.sides.length))]!;
  const drawn = [draw(shape), ...others.map((o) => (o.flying ? draw(shapeOf(o.type)) : null))];
  // (A drop spins little, so the die stays close to where it was let go.)
  const wild = Math.min(24, 7 + fast * 1.4);
  /** The random part of the spin: any way round. */
  const twist = () => (random() - 0.5) * wild;
  // (Working out several rolling dice takes longer, so then the first throw is taken.)
  const tries = others.some((o) => !o.lying) ? 1 : TRIES;
  /** How another die moves at the start of a try. If the ones that roll got stuck somewhere, they get a tiny push for the next try, or the same would happen again. */
  const going = (o: Other, i: number): Motion => {
    const { velocity: [x, y, z] } = o.motion;
    return o.lying || best || !i ? o.motion : { ...o.motion, velocity: [x + random() - 0.5, y, z + random() - 0.5] };
  };
  let best: Roll[] | null = null;
  let crooked = 2;
  for (let i = 0; i < TRIES * 3; i++) {
    if (best && i >= tries) break;
    const bodies = throwAll([{
      shape,
      start: { position: hand.position, velocity: [vx, 3 + random() * 1.5, vz], spin: [vz * 0.7 + twist(), twist(), -vx * 0.7 + twist()], rotation: hand.rotation },
    }, ...others.map((o): Player => ({ shape: shapeOf(o.type), start: going(o, i), lying: o.lying }))], walls);
    if (!bodies) continue;
    const swaps = bodies.map((b, n) => { const end = flatEnd(b); return drawn[n] ? swapSides(b.shape, drawn[n], topSide(b.shape, end), end) : undefined; });
    const z = crookedness(mulQuat(flatEnd(bodies[0]!), swaps[0]!), drawn[0]!);
    if (z > crooked) continue;
    crooked = z;
    best = bodies.map((b, n) => finish(b, undefined, swaps[n], drawn[n] ? Math.max(0.1, b.touches) : 0));
    if (z < -0.8) break;
  }
  if (!best) throw new Error('The dice never stopped rolling');
  return best;
}
