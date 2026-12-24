// Draws the dice with WebGL (the browser's way to use the graphics chip), on a see-through canvas
// over the background. No 3D library: there are dice and their shadows, so two small shader programs
// do it. What's inside the resin (swirls, flakes, glitter, bubbles) is worked out per pixel, by
// following the light into the die. DESIGNS lists the looks to pick from.
import { cross, dot, rotate, shapeOf, turnTo, type DieType, type Quat, type Shape, type Vec3, type Wall } from './physics.js';
import { sideText } from './diceset.js';
import type { Glass } from './tumble.js';
import { density, growth } from './pixels.js';

/**
 * The recipe of a resin made of three colours (0: swirled, 6 and 7: a clear one with clouds of the others, 8: a pale
 * one with the others glowing deeper in; medium() in the shader has them all): the colours, how thickly each one
 * blocks the light (about 1 is see-through, 9 is milky), and how much of the die stays clear.
 */
export interface Blend {
  colors: [Vec3, Vec3, Vec3];
  thick: Vec3;
  /** 0: colour everywhere, 1: swirls with clear resin between them. (With clouds: more is fewer clouds, about 0.4 to 0.5.) */
  gaps: number;
  /** How small the swirls are, and how much they curl. */
  scale: number;
  curl: number;
  /** 0: the colours swirl, 1: they lie in layers, the first one on top. */
  layers: number;
  /** Another number gives other swirls. */
  seed: number;
  /** The glitter's colour, and how much there is (0 to 1). (Resin 6 has chips instead, some of them in this colour.) */
  glitter: Vec3;
  glittery: number;
}

/** One look of the die: its resin (a number the shader knows, see medium()), and its colours (red, green, blue, 0 to 1). */
export interface DieDesign {
  id: string;
  name: string;
  /** 0, 6, 7 and 8 are made after `blend`; the others have their own piece of the shader. */
  resin: number;
  blend?: Blend;
  /** The numbers' colour, whether they shine like metal, and whether they are cut in straight lines. */
  ink: Vec3;
  metal: boolean;
  angular?: boolean;
  /** What lights up around the number that came up. */
  accent: Vec3;
  /** The light it throws on the table. */
  glow: Vec3;
  /** The number in the result's card (a CSS colour). */
  text: string;
}

const WHITE: Vec3 = [1, 1, 1];
const BLACK: Vec3 = [0.015, 0.015, 0.03];
const GOLD: Vec3 = [1, 0.66, 0.16];

/**
 * The looks to pick from. (Which one everybody starts with: myDesign() in table.ts.) Each has small
 * pictures in site/dice, so run scripts/make-pictures.mjs after adding or changing one.
 */
export const DESIGNS: DieDesign[] = [
  { id: 'nebula', name: 'Nebula', resin: 0, ink: [0.86, 0.3, 0.13], metal: true, accent: [1, 0.55, 0.3], glow: [0.4, 0.3, 0.95], text: '#ff9d75',
    blend: { colors: [[0.3, 0.1, 0.75], [0.42, 0.24, 0.82], [0.04, 0.6, 0.62]], thick: [5, 3.5, 5], gaps: 0.97, scale: 1.6, curl: 2.2, layers: 0, seed: 3.3, glitter: [1, 0.8, 0.4], glittery: 0.25 } },
  { id: 'confetti', name: 'Confetti', resin: 1, ink: WHITE, metal: false, accent: [1, 0.85, 0.45], glow: [1, 0.45, 0.25], text: '#ffc061' },
  { id: 'tide', name: 'Tide', resin: 2, ink: [0.36, 0.2, 0.78], metal: false, accent: [0.62, 0.45, 1], glow: [0.15, 0.75, 1], text: '#6fdcf5' },
  { id: 'lagoon', name: 'Lagoon', resin: 3, ink: [1, 0.72, 0.22], metal: true, accent: [1, 0.8, 0.35], glow: [0.1, 0.8, 0.75], text: '#ffcf6b' },
  { id: 'ember', name: 'Ember', resin: 4, ink: WHITE, metal: false, accent: [1, 0.72, 0.3], glow: [1, 0.32, 0.08], text: '#ff9d4d' },
  { id: 'sherbet', name: 'Sherbet', resin: 0, ink: BLACK, metal: false, accent: [1, 0.9, 0.5], glow: [0.95, 0.6, 0.5], text: '#f0e05a',
    blend: { colors: [[0.86, 0.84, 0.1], [0.96, 0.56, 0.42], [0.68, 0.36, 0.76]], thick: [8, 8, 8], gaps: 0, scale: 1.2, curl: 1.2, layers: 0.35, seed: 0, glitter: WHITE, glittery: 0 } },
  { id: 'dragonfire', name: 'Dragonfire', resin: 0, ink: WHITE, metal: false, accent: [1, 0.6, 0.25], glow: [0.95, 0.22, 0.08], text: '#ff7a4d',
    blend: { colors: [[1, 0.42, 0.04], [0.86, 0.07, 0.03], [0.01, 0.12, 0.17]], thick: [1.6, 2.4, 8], gaps: 0.3, scale: 1.9, curl: 2.2, layers: 0, seed: 0, glitter: WHITE, glittery: 0 } },
  { id: 'porcelain', name: 'Porcelain', resin: 0, ink: GOLD, metal: true, accent: [1, 0.8, 0.35], glow: [0.35, 0.45, 1], text: '#a9b8ff',
    blend: { colors: [[0.78, 0.8, 1], [0.1, 0.24, 0.86], [0.44, 0.2, 0.78]], thick: [8, 7, 7], gaps: 0, scale: 1.3, curl: 1.8, layers: 0, seed: 2, glitter: WHITE, glittery: 0 } },
  { id: 'oasis', name: 'Oasis', resin: 0, ink: GOLD, metal: true, accent: [1, 0.8, 0.35], glow: [0.2, 0.7, 0.95], text: '#7fd6f2',
    blend: { colors: [[0.05, 0.5, 0.74], [0.16, 0.66, 0.84], [0.62, 0.46, 0.14]], thick: [5, 4, 5], gaps: 0.95, scale: 1.9, curl: 1.8, layers: 0, seed: 0, glitter: [1, 0.76, 0.3], glittery: 0.45 } },
  { id: 'sunset', name: 'Sunset', resin: 0, ink: BLACK, metal: false, accent: [1, 0.85, 0.4], glow: [1, 0.4, 0.15], text: '#ff8a5c',
    blend: { colors: [[1, 0.66, 0.06], [1, 0.36, 0.1], [0.98, 0.2, 0.15]], thick: [8, 8, 8], gaps: 0, scale: 1.1, curl: 1.2, layers: 0, seed: 0, glitter: WHITE, glittery: 0 } },
  { id: 'mermaid', name: 'Mermaid', resin: 0, ink: WHITE, metal: false, accent: [0.5, 0.95, 0.95], glow: [0.15, 0.55, 0.9], text: '#5fe0dc',
    blend: { colors: [[0, 0.68, 0.68], [0.03, 0.26, 0.6], [0.26, 0.07, 0.72]], thick: [1.3, 3, 8], gaps: 0, scale: 1.6, curl: 0.8, layers: 0.85, seed: 0, glitter: [0.5, 0.95, 1], glittery: 0.4 } },
  { id: 'sapphire', name: 'Sapphire', resin: 0, ink: [1, 0.78, 0.16], metal: true, accent: [1, 0.85, 0.4], glow: [0.1, 0.45, 1], text: '#6db4ff',
    blend: { colors: [[0.04, 0.42, 0.86], [0.03, 0.26, 0.74], [0.06, 0.52, 0.72]], thick: [1.7, 2.2, 1.5], gaps: 0, scale: 1.4, curl: 1, layers: 0, seed: 0, glitter: [0.75, 0.85, 1], glittery: 0.55 } },
  { id: 'twilight', name: 'Twilight', resin: 0, ink: BLACK, metal: false, accent: [0.75, 0.75, 1], glow: [0.4, 0.4, 1], text: '#b79cff',
    blend: { colors: [[0.06, 0.5, 0.82], [0.28, 0.3, 0.8], [0.66, 0.34, 0.8]], thick: [8, 8, 8], gaps: 0, scale: 1.1, curl: 1, layers: 0.3, seed: 0, glitter: WHITE, glittery: 0 } },
  { id: 'phoenix', name: 'Phoenix', resin: 0, ink: WHITE, metal: false, accent: [1, 0.8, 0.3], glow: [1, 0.5, 0.08], text: '#ffb03b',
    blend: { colors: [[1, 0.76, 0.06], [1, 0.54, 0.04], [0.74, 0.03, 0.03]], thick: [0.9, 0.9, 6], gaps: 0.2, scale: 1.7, curl: 2.4, layers: 0, seed: 0, glitter: WHITE, glittery: 0 } },
  { id: 'amethyst', name: 'Amethyst', resin: 5, ink: [0.1, 0.72, 0.95], metal: false, angular: true, accent: [0.4, 0.85, 1], glow: [0.6, 0.15, 1], text: '#cf8cff' },
  { id: 'potion', name: 'Potion', resin: 0, ink: GOLD, metal: true, accent: [1, 0.75, 0.4], glow: [1, 0.2, 0.55], text: '#ff8ac0',
    blend: { colors: [[0.95, 0.28, 0.58], [0.72, 0.24, 0.72], [0.2, 0.03, 0.2]], thick: [1.4, 1.5, 7], gaps: 0.15, scale: 2.3, curl: 2.8, layers: 0, seed: 1.3, glitter: [1, 0.1, 0.2], glittery: 0.12 } },
  { id: 'wildwood', name: 'Wildwood', resin: 0, ink: [0.88, 0.92, 0.95], metal: true, accent: [0.8, 1, 0.5], glow: [0.35, 0.85, 0.2], text: '#a5e05a',
    blend: { colors: [[0.62, 0.86, 0.04], [0.05, 0.42, 0.1], [0.02, 0.26, 0.52]], thick: [1.3, 3, 4.5], gaps: 0.35, scale: 1.8, curl: 2.4, layers: 0, seed: 4.2, glitter: WHITE, glittery: 0 } },
  { id: 'mystic', name: 'Mystic', resin: 0, ink: GOLD, metal: true, accent: [1, 0.8, 0.4], glow: [0.45, 0.3, 1], text: '#8cc4ff',
    blend: { colors: [[0.1, 0.52, 0.84], [0.22, 0.2, 0.7], [0.45, 0.05, 0.55]], thick: [9, 9, 9], gaps: 0, scale: 1.1, curl: 2.6, layers: 0.2, seed: 6, glitter: [0.75, 0.75, 1], glittery: 0.12 } },
  { id: 'reef', name: 'Reef', resin: 6, ink: WHITE, metal: false, accent: [0.5, 1, 0.9], glow: [0.05, 0.7, 0.75], text: '#4fdccb',
    blend: { colors: [[0.4, 0.94, 1], [0, 0.78, 0.7], [0.02, 0.45, 1]], thick: [0.5, 4.5, 3.6], gaps: 0.46, scale: 1.5, curl: 2, layers: 0, seed: 3.1, glitter: [0.95, 0.05, 0.04], glittery: 0.24 } },
  { id: 'pixie', name: 'Pixie', resin: 8, ink: GOLD, metal: true, accent: [1, 0.8, 0.4], glow: [0.5, 0.3, 1], text: '#c3a2ff',
    blend: { colors: [[0.86, 0.6, 0.95], [0.16, 0.14, 1], [0.4, 0.17, 0.95]], thick: [0.75, 4.5, 3], gaps: 0, scale: 1.8, curl: 0.9, layers: 0, seed: 2.4, glitter: [0.5, 0.66, 1.5], glittery: 1 } },
  { id: 'blossom', name: 'Blossom', resin: 7, ink: GOLD, metal: true, accent: [1, 0.8, 0.45], glow: [1, 0.35, 0.75], text: '#ff9bdc',
    blend: { colors: [[1, 0.66, 0.86], [0.98, 0.36, 0.7], [0.88, 0.06, 0.7]], thick: [0.35, 2.4, 5], gaps: 0.46, scale: 1.7, curl: 2.4, layers: 0, seed: 5.1, glitter: [1.3, 1.05, 1.2], glittery: 0.7 } },
  { id: 'stardust', name: 'Stardust', resin: 8, ink: GOLD, metal: true, accent: [1, 0.82, 0.4], glow: [0.1, 0.5, 1], text: '#66bdff',
    blend: { colors: [[0.16, 0.66, 0.92], [0.02, 0.2, 0.9], [0.02, 0.56, 0.56]], thick: [0.7, 3.2, 1.8], gaps: 0, scale: 1.7, curl: 0.9, layers: 0, seed: 7.2, glitter: [1.3, 1.12, 0.8], glittery: 0.8 } },
];
/** The design with this id (the first one when there is none). */
export const designById = (id: string | null | undefined): DieDesign => DESIGNS.find((d) => d.id === id) || DESIGNS[0]!;

/** Where on the screen a die stops: how far right and up of the middle (-1 to 1). */
export interface Spot { x: number; y: number }
/** One die to draw: which one, where it is, how it's turned, its look, the number that came up and how lit that is (0 to 1), how solid it is (1, or less while it fades away), and how far it is on its way to being held up close (0 to 1). */
export interface DieShot { type: DieType; position: Vec3; rotation: Quat; design: DieDesign; spot: Spot; won: number; light: number; solid: number; close: number; /** How far it jumped up to the glass (see lift). */ near?: number }

/** The drawing side of the dice. */
export interface DieView {
  /** Measures the table (call before drawing when its size may have changed), and stands back far enough for so many dice: a heap needs a bigger table. */
  resize(dice?: number): void;
  /** Gets everything ready to draw this die: its shape and the picture with its numbers. That takes a moment the first time, so do it before the die starts to move. True when there was something to do. */
  prepare(type: DieType, design: DieDesign): boolean;
  /** Draws all these dice (none = an empty canvas). `still`: nothing moves any more, so this one picture may take longer and is made as sharp as the screen can show. `level`: how light to draw moving dice (see STEPS). */
  draw(dice: DieShot[], still?: boolean, level?: number): void;
  /** How much the next pictures are seen through the wide lens for dice on the glass: 0 (not) to 1. */
  widen(amount: number): void;
  /** Whether any of a die would be in the picture at a place of its path. */
  inView(position: Vec3, spot: Spot): boolean;
  /** The place at this height over the table that is seen at a point of the screen (-1 to 1, right and up), for a die drawn with the spot in the middle (0, 0). */
  under(x: number, y: number, height: number): Vec3;
  /** The point so far behind the glass, at a point of the screen (-1 to 1). */
  inFront(x: number, y: number, behind: number): Vec3;
  /** Where to draw a die that jumped up so much of the way to the glass (0 to 1): there it's as big as one that lies on it, at about the same point of the screen. */
  lift(position: Vec3, part: number): Vec3;
  /** Brings a place where a die shall be drawn back behind the glass and between the sides of the picture, but never further than where it would have been drawn (`at`). */
  keep(place: Vec3, at: Vec3): Vec3;
  /** Where on the table a die is seen, and how big (pixels from the top left; `size` is its width). */
  onScreen(position: Vec3, spot: Spot): { x: number; y: number; size: number };
  /** Where a die is held up to the camera so that it's seen this big (pixels) at a point of the screen (-1 to 1; or leave it in the middle and move it with a spot, then it's seen straight from the front). */
  heldUp(size: number, x?: number, y?: number): Vec3;
  /** The edges of the picture as walls on the table, so dice stay in view. */
  walls(): Wall[];
  /** The glass of the screen, for dice that lie on it when the phone is held over the viewer (see tumble.ts). */
  glass(): Glass;
}

const LENS = Math.tan((28 / 2) * Math.PI / 180); // the camera sees 28 degrees, top to bottom
const ROOMY = 10; // so many dice have enough room on the table at their usual size
/** Dice on the glass look this many times as big as on the table, as long as together they don't fill more than this part of the screen. They're always at least a little bigger. */
const BIGGER = 3;
const FILLED = 0.6;
const LEAST = 1.15;
/** And they're seen through a lens this many times as wide. What is near looks extra big through it, and everything behind that quickly gets smaller. So dice on the glass bulge toward the viewer, a bit like through a fisheye. */
const WIDER = 2.2;
const TILT = (60 * Math.PI) / 180; // it looks down on the table by 60 degrees, so the top number is easy to read
/** From the table to the camera, and what is up in the picture. */
export const TO_CAMERA: Vec3 = [0, Math.sin(TILT), Math.cos(TILT)];
export const PICTURE_UP: Vec3 = [0, Math.cos(TILT), -Math.sin(TILT)];
const CELL = 816; // the numbers' picture: 20 squares of 816 pixels, 5 across and 4 down (as big as fits in 4096 pixels, the most that some phones can take)
// How many steps the light takes through the resin of moving dice, from the finest graphics to the lightest (smooth.ts picks
// one, and pixels.ts has the number of pixels that goes with it). Few steps are enough while dice move.
const STEPS = [26, 20, 16] as const;
// The same for dice that lie still, on every device. The steps have to be smaller than the thinnest flake, or its edge
// turns into loose dots.
const STEPS_STILL = 96;
// The light comes from the left and a bit from behind: how far a shadow moves to the right and to the viewer for each step up.
const SLANT = [0.55, 0.2] as const;
const MOST_EDGES = 20; // (more than the outline of any die has)

// Where a point of the table lands on the screen. The camera looks at the spot where the die stops;
// uCam = [distance, width / height, how far the picture moves right, and up].
const PROJECT = `
uniform vec4 uCam;
uniform vec2 uLens; // how far the glass is, and how much wider the lens is there (1: the usual one)
const float LENS = ${LENS.toFixed(6)};
const vec2 TILT = vec2(${Math.cos(TILT).toFixed(6)}, ${Math.sin(TILT).toFixed(6)});
vec3 eye() { return vec3(0., TILT.y, TILT.x) * (uCam.x - uLens.x * (1. - 1. / uLens.y)); } // (a wider lens has to be nearer to show the glass as big)
vec4 project(vec3 p) {
  float up = p.y * TILT.x - p.z * TILT.y;
  float depth = uCam.x - (p.y * TILT.y + p.z * TILT.x);
  depth = uLens.x + (depth - uLens.x) * uLens.y; // (the glass itself stays as big through any lens)
  return vec4(p.x / LENS / uCam.y + uCam.z * depth, up / LENS + uCam.w * depth, 0., depth);
}`;

const DIE_VERTEX = `#version 300 es
precision highp float;
in vec3 aPos; in vec3 aNormal; in float aEdge; in vec2 aUv; in float aNumber;
uniform mat3 uTurn; uniform vec3 uPos;
out vec3 vPos; out float vEdge; out vec2 vUv; flat out vec3 vNormal; flat out float vNumber;
${PROJECT}
void main() {
  vPos = aPos; vEdge = aEdge; vUv = aUv; vNormal = aNormal; vNumber = aNumber;
  gl_Position = project(uTurn * aPos + uPos);
}`;

const DIE_FRAGMENT = `#version 300 es
precision highp float;
const vec3 LAYERS = vec3(${shapeOf('d20').sides.find((f) => f.number === 20)!.up.map((n) => n.toFixed(6)).join(', ')}); // (layers lie with a D20's 20 upright)
in vec3 vPos; in float vEdge; in vec2 vUv; flat in vec3 vNormal; flat in float vNumber;
uniform mat3 uTurn; uniform vec3 uPos; uniform sampler2D uNumbers; uniform vec2 uWon; // (the number that came up, how lit it is)
uniform int uResin; uniform vec3 uBlend[3]; uniform vec4 uThick, uFlow, uGlitter; // (see Blend: thickness and gaps; scale, curl, layers, seed; colour and amount)
uniform vec4 uInk; uniform vec3 uAccent; uniform float uSolid; // (uInk.w: 1 = metal)
uniform int uSteps; // (see STEPS)
uniform vec4 uTip; // (a D4: the point that is up counts, not a face)
uniform vec3 uFaces[20]; uniform vec3 uUps[20]; // every face: the way it faces, and the number's top
uniform vec3 uShape; // how many faces, how far they are from the middle, and how big a face is in the numbers' picture
out vec4 color;
${PROJECT}
// Smooth random values in space, for clouds and swirls.
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// The room the die reflects: a big soft lamp above, a cool one behind and a violet one to the side.
vec3 room(vec3 d) {
  vec3 c = mix(vec3(.015, .02, .04), vec3(.10, .13, .19), smoothstep(-.3, 1., d.y));
  c += vec3(1.5, 1.42, 1.3) * smoothstep(.80, .95, dot(d, normalize(vec3(-.45, .8, .35))));
  c += vec3(.25, .75, .85) * smoothstep(.70, .98, dot(d, normalize(vec3(.75, .35, -.6))));
  c += vec3(.40, .22, .75) * smoothstep(.72, .98, dot(d, normalize(vec3(-.8, .15, -.5))));
  return c;
}
// Little things floating in the resin: at most one in every small cube of space, somewhere in it.
// Gives how much of one is here (long and flat for flakes, round for glitter) and its own random number.
vec2 bits(vec3 p, float many, float share, vec3 shape) {
  vec3 q = p * many, cell = floor(q);
  float r = hash(cell + 3.7);
  // Small steps find every speck of glitter, big ones step over about half: fewer of them then, so a die doesn't fill with glitter when it stops.
  bool speck = shape.x < .3;
  if (r > share * (speck && uSteps > 50 ? .5 : 1.)) return vec2(0.);
  float own = r / share;
  vec3 d = fract(q) - .5 - (vec3(hash(cell + 11.), hash(cell + 23.), hash(cell + 37.)) - .5) * (speck ? 1. - 2. * shape.x : .4); // (as far from the middle as still fits, or they stand in rows)
  float a = own * 40., b = own * 97.; // each one lies its own way
  d.xy = mat2(cos(a), -sin(a), sin(a), cos(a)) * d.xy;
  d.yz = mat2(cos(b), -sin(b), sin(b), cos(b)) * d.yz;
  return vec2(smoothstep(1., .8, length(d / shape)), own);
}
// What is at a point inside the die: its colour, and (w) how much it blocks the light.
vec4 medium(vec3 p) {
  if (uResin == 1) { // Confetti: clear yellow to pink, with red, pink and silver flakes
    float h = p.y * .75 + p.x * .35 + (noise(p * 2.) - .5) * .5;
    vec3 c = mix(mix(vec3(1., .22, .50), vec3(1., .50, .14), smoothstep(-.6, -.05, h)), vec3(1., .80, .10), smoothstep(.0, .6, h));
    vec2 f = bits(p, 4.2, .60, vec3(.46, .24, .12));
    vec3 flake = f.y < .5 ? vec3(.86, .06, .16) : f.y < .72 ? vec3(1., .25, .62) : f.y < .88 ? vec3(1., .93, .80) : vec3(1., .62, .05);
    return vec4(mix(c, flake, f.x), 1.25 + f.x * 22.);
  }
  if (uResin == 2) { // Tide: a milky blue cloud in clear resin
    float top = .14 + (noise(p * 1.7 + 2.) - .5) * 2.;
    float milk = smoothstep(.10, -.10, p.y - top);
    vec3 c = mix(vec3(.02, .58, .86), vec3(.10, .84, 1.), smoothstep(-.9, .3, p.y + noise(p * 3.) * .3));
    return vec4(mix(vec3(.45, .92, 1.), c, milk), .22 + milk * 7.);
  }
  if (uResin == 3) { // Lagoon: clear teal full of gold dust
    vec2 a = bits(p, 13., .13, vec3(.17)), b = bits(p + 5., 23., .16, vec3(.22));
    float dust = max(a.x, b.x);
    vec3 c = mix(vec3(.0, .46, .62), vec3(.03, .70, .66), noise(p * 2.2));
    vec3 gold = mix(vec3(1., .78, .30), vec3(.75, 1., .70), step(.8, max(a.y, b.y))) * 1.5;
    return vec4(mix(c, gold, dust), 1.15 + dust * 30.);
  }
  if (uResin == 5) { // Amethyst: violet crystal with a ball of bubbles in the middle
    float core = smoothstep(.56, .46, length(p) * .795 / uShape.y + (noise(p * 5.) - .5) * .22);
    vec3 q = p * 7.5, cell = floor(q);
    float r = length(fract(q) - .5 - (vec3(hash(cell), hash(cell + 13.), hash(cell + 29.)) - .5) * .35);
    float bubble = smoothstep(.16, .36, r) * smoothstep(.50, .38, r);
    float streak = noise(vec3(p.x * 1.6 + p.y, p.y * 6., p.z * 1.6 - p.y * 2.));
    vec3 c = mix(vec3(.20, .02, .72), vec3(.66, .03, .86), smoothstep(.38, .62, streak));
    return vec4(mix(c, mix(vec3(.50, .14, .78), vec3(1.3, .95, 1.35), bubble), core), mix(.95, 5., core));
  }
  if (uResin == 6 || uResin == 7) { // Clouds of two colours drifting in clear resin (the blend's first colour is the clear part's)
    vec3 o = p + uFlow.w;
    vec3 w = o + (vec3(noise(o * 1.7), noise(o * 1.7 + 7.), noise(o * 1.7 + 15.)) - .5) * uFlow.y;
    float k = noise(w * uFlow.x) * .68 + noise(w * uFlow.x * 2.3 + 4.) * .32;
    float cloud = smoothstep(uThick.w, uThick.w + .24, k), other = smoothstep(.36, .62, noise(w * uFlow.x * .7 + 20.));
    vec4 m = vec4(mix(uBlend[0], mix(uBlend[1], uBlend[2], other), cloud), mix(uThick.x, mix(uThick.y, uThick.z, other), cloud));
    if (uResin == 6) { // (with little chips in it: dark ones, and some in the glitter's colour)
      vec2 f = bits(p, 3.6, uGlitter.w, vec3(.31, .17, .10)), g = bits(p + 3., 7.5, uGlitter.w * .6, vec3(.34, .22, .16));
      if (g.x > f.x) f = g;
      m = mix(m, vec4(f.y < .52 ? vec3(.02, .05, .15) : uGlitter.rgb, 30.), f.x);
    }
    return m;
  }
  if (uResin == 8) { // Shimmer: pale at the outside, with a glow of the second and third colour deeper in
    float deep = length(p) / uShape.y + (noise(p * uFlow.x + uFlow.w) - .5) * uFlow.y;
    float core = smoothstep(1.04, .45, deep), other = smoothstep(.46, .68, noise(p * uFlow.x * 1.3 + uFlow.w + 9.));
    return vec4(mix(uBlend[0], mix(uBlend[1], uBlend[2], other), core), mix(uThick.x, mix(uThick.y, uThick.z, other), core));
  }
  if (uResin == 0) { // Three colours swirled together (or in layers), after the design's own recipe
    vec3 o = p + uFlow.w;
    vec3 w = o + (vec3(noise(o * 1.9), noise(o * 1.9 + 7.), noise(o * 1.9 + 15.)) - .5) * uFlow.y;
    float s = mix(noise(w * uFlow.x), .5 - dot(p, LAYERS) * .42 + (noise(w * 1.4) - .5) * .35, uFlow.z), k = noise(w * uFlow.x * .8 + 20.);
    float second = smoothstep(.32, .50, s), third = smoothstep(.50, .68, s);
    vec3 c = mix(mix(uBlend[0], uBlend[1], second), uBlend[2], third);
    float thick = mix(mix(uThick.x, uThick.y, second), uThick.z, third) * mix(1., smoothstep(.40, .62, k), uThick.w);
    float speck = uGlitter.w > 0. ? bits(p, 24., uGlitter.w * .3, vec3(.17)).x : 0.;
    return vec4(mix(c, uGlitter.rgb * 1.4, speck), .10 + thick + speck * 24.);
  }
  // Ember: red, orange and yellow ink swirling in clear resin
  vec3 w = p + (vec3(noise(p * 1.9), noise(p * 1.9 + 7.), noise(p * 1.9 + 15.)) - .5) * 1.5;
  float s = noise(w * 2.1), k = noise(w * 1.5 + 20.);
  vec3 c = mix(vec3(1., .66, .04), vec3(.97, .27, .03), smoothstep(.32, .52, s));
  c = mix(c, vec3(.62, .02, .03), smoothstep(.52, .72, s));
  return vec4(c, mix(.45, 3.6, smoothstep(.34, .64, k)) + 4.5 * smoothstep(.55, .75, s));
}
// Very fine glitter in four thin layers under a face, each deeper than the last. Every speck is a tiny mirror that lies
// its own way, so it flashes when the die turns. (medium() can't do this: its steps are bigger than these specks.)
// A speck smaller than a pixel would flicker, so it's drawn as big as one but paler. (pixel: how much of the die that is.)
float sparkle(vec3 ray, float end, float pixel) {
  vec3 side = normalize(cross(vNormal, abs(vNormal.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), along = cross(vNormal, side);
  float sum = 0.;
  for (int i = 0; i < 4; i++) {
    float layer = float(i), t = (.03 + .11 * layer) / max(.2, -dot(ray, vNormal));
    if (t > end) break;
    vec3 p = vPos + ray * t;
    float many = 28. + layer * 6., a = .5 + layer * 1.1; // (each layer is turned, or the specks stand in rows)
    vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * vec2(dot(p, side), dot(p, along)) * many;
    vec3 own = vec3(floor(q), layer * 9. + floor(dot(vNormal, vec3(31., 57., 83.))));
    float r = hash(own + 5.3);
    if (r > .62) continue;
    float size = .05 + .20 * pow(r / .62, 3.), seen = max(size, min(.24, pixel * many * .8));
    vec2 d = fract(q) - .5 - (vec2(hash(own + 13.1), hash(own + 27.7)) - .5) * (1. - 2. * seen);
    float flash = pow(.5 + .5 * sin(hash(own + 41.9) * 40. + dot(uTurn * ray, vec3(23., 17., 29.)) * (1. + r)), 5.);
    sum += smoothstep(seen, seen * .4, length(d)) * (size * size) / (seen * seen) * (.3 + 2.2 * flash) * (1. - .16 * layer);
  }
  return sum;
}
void main() {
  // Round the edges off: near an edge the surface bends toward the next face, so edges catch light.
  float bend = 1. - smoothstep(0., .041, vEdge);
  vec3 n = normalize(mix(vNormal, normalize(vPos), bend));
  vec3 look = normalize(vPos - (eye() - uPos) * uTurn); // (v * matrix turns the other way: into the die's own space)
  float facing = max(0., -dot(look, n));
  float won = uWon.y * (uTip.w > .5 ? smoothstep(.0, .12, dot(vPos, uTip.xyz)) : 1. - step(.5, abs(vNumber - uWon.x)));
  float ink = texture(uNumbers, vUv).a;
  float rim = texture(uNumbers, vUv + vec2(.0011, -.0016)).a - texture(uNumbers, vUv - vec2(.0011, -.0016)).a;
  float around = smoothstep(0., .6, texture(uNumbers, vUv, 4.2).a);

  vec3 ray = refract(look, n, 1. / 1.45); // the light bends as it goes into the resin
  vec3 c = vec3(0.);
  float clear = 1.; // how much of what is behind still comes through
  // First: which face does the ray leave through, and how close to an edge?
  float out1 = 9., out2 = 9.;
  int back = 0;
  for (int i = 0; i < 20; i++) {
    if (float(i) >= uShape.x) break;
    float d = dot(uFaces[i], ray);
    if (d < .001) continue;
    float t = (uShape.y - dot(uFaces[i], vPos)) / d;
    if (t < out1) { out2 = out1; out1 = t; back = i; } else if (t < out2) out2 = t;
  }
  // Then walk through the resin to there. Each bit of it adds its colour and hides what is behind.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float stride = out1 / float(uSteps);
  // (Each pixel starts a little deeper or less deep, or the steps show as rings on the flakes. Big steps: not as much, or that shows as grain.)
  float spread = uSteps > 50 ? 1. : .5;
  // (It stops when nothing deeper can be seen: milky dice are done early.)
  for (int i = 0; i < uSteps && clear > .004; i++) {
    vec3 p = vPos + ray * stride * (float(i) + mix(.5, grain, spread));
    vec4 m = medium(p);
    float blocks = 1. - exp(-m.w * stride);
    c += clear * blocks * m.rgb * (.80 + .32 * (uTurn * p).y);
    clear *= 1. - blocks;
  }
  // The far side, seen through the resin: its number (from behind), its edges and its shine.
  vec3 q = vPos + ray * out1, f = uFaces[back], up = uUps[back];
  vec2 at = vec2(dot(q, cross(up, f)), -dot(q, up)) * uShape.z + .5;
  float n0 = float(back);
  float far = texture(uNumbers, (vec2(mod(n0, 5.), floor(n0 / 5.)) + at) / vec2(5., 4.), 1.).a;
  vec3 behind = room(uTurn * reflect(ray, -f)) * .30 + vec3(.40) * smoothstep(.04, .0, out2 - out1);
  // (Clear resin would show the white lamp as a gray patch: there the shine at the back gets a colour, Tide's is blue with icy edges, the others' is that of their clear part.)
  // (An edge thinner than a pixel is drawn wider and fainter, or it turns into dots.)
  float gap = out2 - out1, thin = fwidth(gap), edge = smoothstep(.05 + thin, .0, gap) * .05 / (.05 + thin);
  if (uResin == 2) behind = room(uTurn * reflect(ray, -f)) * vec3(.06, .19, .29) + vec3(.50, .85, .95) * edge;
  if (uResin > 5) behind = uBlend[0] * (dot(room(uTurn * reflect(ray, -f)), vec3(.11)) + .5 * edge);
  c += clear * mix(behind, uInk.rgb * .7, far * .8);
  clear *= 1. - far * .7 - .10;
  if (uResin > 6) {
    vec3 wide = fwidth(vPos);
    float s = sparkle(ray, out1, max(wide.x, max(wide.y, wide.z))) * uGlitter.w;
    c = mix(c, uGlitter.rgb, min(1., s));
    clear *= 1. - min(1., s);
  }
  c *= 1. - .16 * won * (1. - around);

  // The number, pressed into the face (its rim is lit on one side and dark on the other).
  vec3 mirror = uTurn * reflect(look, n);
  float lamp = .80 + .60 * room(uTurn * reflect(look, normalize(n + vNormal * .3 + vec3(rim) * .25))).g;
  vec3 paint = uInk.rgb * (uInk.w > .5 ? lamp : .98 + .16 * (uTurn * vNormal).y);
  c = mix(c * (1. - .28 * around), paint * (1. + rim * .35), ink);
  c += won * uAccent * (ink * (uInk.w > .5 ? .5 : .12 * uInk.g) + around * .28 * (1. - ink)); // (black numbers stay black)

  // The shine on top, stronger at a slant; edges get a thin bright line (in the accent colour around the winner).
  float shine = .05 + .95 * pow(1. - facing, 5.);
  vec3 gloss = room(mirror) * shine * (1. - ink * .6);
  float line = bend * (.35 + .65 * max(0., (uTurn * n).y));
  gloss += line * mix(vec3(.20), uAccent, won) * (.8 + won);
  c += gloss;
  c = c / (1. + max(c - .75, 0.) * .55); // very bright spots roll off softly
  c = pow(c, vec3(.88));
  float cover = clamp(max(1. - clear, ink) + dot(gloss, vec3(.33)) + won * around * .3, 0., 1.);
  // (A colour can't be brighter than it is solid: the browser cuts off what is over, and a light pink on clear resin turns gray.)
  if (uResin > 5) cover = clamp(max(cover, max(c.r, max(c.g, c.b))), 0., 1.);
  color = vec4(c, cover) * uSolid;
}`;

// A shadow lies on a flat piece of space: the table, or (for a die held up close) a piece just behind the die. Its
// middle is uFrom, and uAcross and uAlong are its two directions.
const SHADOW_VERTEX = `#version 300 es
precision highp float;
in vec2 aAt; uniform vec3 uFrom, uAcross, uAlong; uniform vec2 uMiddle; uniform float uReach; out vec2 vAt; out vec2 vCorner;
${PROJECT}
void main() {
  vCorner = aAt;
  vAt = uMiddle + aAt * uReach;
  gl_Position = project(uFrom + uAcross * vAt.x + uAlong * vAt.y);
}`;

// The shadow has the die's own outline (see shadowOf): sharp where the die touches the table, softer further away. Around
// the foot of the die it is darker still, and a little of the light that falls through the resin colours it.
const SHADOW_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt; in vec2 vCorner;
uniform vec3 uEdges[${MOST_EDGES}]; uniform int uCount; // the outline: each side's direction (pointing out), and how far it is from the middle
uniform vec2 uSoft; // how wide the soft border is close to the die, and at the far end
uniform vec2 uDark; // how dark the outline is, and the foot of the die
uniform vec3 uAccent; uniform float uSolid; out vec4 color;
void main() {
  // (The corners of the square are empty: it all fades out in a circle.)
  if (dot(vCorner, vCorner) >= 1.) { color = vec4(0.); return; }
  // How far outside the outline this point is (inside: less than 0). Two sides that are about as near are blended, so corners are round.
  float most = -9.;
  for (int i = 0; i < uCount; i++) most = max(most, dot(uEdges[i].xy, vAt) - uEdges[i].z);
  float soft = mix(uSoft.x, uSoft.y, smoothstep(.2, 2., length(vAt)));
  float outside = most;
  if (abs(most) < 2. * soft) { // (further in or out it makes no difference)
    float sum = 0.;
    for (int i = 0; i < uCount; i++) sum += exp((dot(uEdges[i].xy, vAt) - uEdges[i].z - most) * 3. / soft);
    outside += log(sum) * soft / 3.;
  }
  float end = 1. - smoothstep(.7, 1., length(vCorner));
  float d = length(vAt);
  float shape = smoothstep(soft, -soft, outside) * end;
  float foot = exp(-d * d * .9) * end;
  float dark = 1. - (1. - uDark.x * shape) * (1. - uDark.y * foot);
  float glow = .2 * exp(-d * d * .55) * end * uDark.y;
  // (A pinch of noise, or the soft fade shows as rings on a plain picture.)
  float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 128. * step(.004, dark);
  color = vec4(max(vec3(0.), uAccent * glow + grain), clamp(dark + grain, 0., 1.)) * uSolid;
}`;

/** A shadow's outline and place, as the shader above wants them. */
interface Shadow { from: Vec3; along: Vec3; middle: [number, number]; reach: number; edges: number[]; soft: [number, number]; dark: [number, number] }

/**
 * The outline around points on a flat piece, as its sides: [direction out (2 numbers), how far from 0, 0] for each. It
 * walks along the points from left to right and back, and drops every point that would make a dent.
 */
function outlineOf(points: [number, number][]): number[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  /** One half of the outline, without its last point (the other half starts there). */
  const half = (list: [number, number][]) => {
    const out: [number, number][] = [];
    for (const p of list) {
      for (;;) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if (!a || !b || (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-6) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const around = [...half(sorted), ...half(sorted.reverse())];
  return around.flatMap((a, i) => {
    const b = around[(i + 1) % around.length]!;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [x, y] = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
    return [x, y, x * a[0] + y * a[1]];
  });
}

/**
 * The shadows of a die. On the table: every corner is moved down along the light until it touches the table, and the
 * outline around those points is the shadow. The higher the die, the further away, the softer and the paler it is. Held
 * up close: the outline seen from the front, a bit lower and to the right, as if there was a wall behind the die.
 */
function shadowsOf(d: DieShot): Shadow[] {
  const corners = shapeOf(d.type).corners.map((c) => rotate(d.rotation, c));
  const [x, y, z] = d.position;
  const out: Shadow[] = [];
  const up = Math.max(0, y - 0.8);
  const near = (1 - d.close) / (1 + up * 0.45);
  if (near > 0.02) {
    out.push({
      from: [x, 0, z], along: [0, 0, 1], middle: [y * SLANT[0], y * SLANT[1]], reach: 2.8 + Math.min(up * 0.4, 1.6),
      edges: outlineOf(corners.map((c) => [c[0] + (c[1] + y) * SLANT[0], c[2] + (c[1] + y) * SLANT[1]])),
      soft: [0.07 + up * 0.2, 0.32 + up * 0.25], dark: [0.62 * near, (0.75 * (1 - d.close)) / (1 + up * 0.9)],
    });
  }
  if (d.close > 0) {
    const back = 0.6;
    const [right, down] = [0.3, 0.42];
    out.push({
      from: [x, y - TO_CAMERA[1] * back, z - TO_CAMERA[2] * back], along: [-PICTURE_UP[0], -PICTURE_UP[1], -PICTURE_UP[2]], middle: [right, down], reach: 2.8,
      edges: outlineOf(corners.map((c) => [c[0] + right, down - dot(c, PICTURE_UP)])),
      soft: [0.36, 0.36], dark: [0.72 * d.close, 0],
    });
  }
  return out;
}

/** The digits cut in straight lines, as if with a chisel: the points of each line, in a box 6 wide and 10 high. */
const CUT: Record<string, number[][]> = {
  0: [[1.5, 0, 5, 0, 6, 1.2, 6, 8.8, 4.5, 10, 1, 10, 0, 8.8, 0, 1.2, 1.5, 0, 2.5, 0]],
  1: [[1, 2, 3.4, 0, 3.4, 10], [1.2, 10, 5.4, 10]],
  2: [[0, 2.6, 0, 1.2, 1.4, 0, 4.8, 0, 6, 1.2, 6, 3.6, 0.4, 10, 6, 10, 6, 8.4]],
  3: [[0, 1.6, 0, 0, 6, 0, 3, 4, 4.8, 4, 6, 5.2, 6, 8.8, 4.8, 10, 1.2, 10, 0, 8.8, 0, 7.8]],
  4: [[4.4, 10, 4.4, 0, 0, 6.8, 6.4, 6.8]],
  5: [[5.8, 0, 0.4, 0, 0.4, 4.2, 4.8, 4.2, 6, 5.4, 6, 8.8, 4.8, 10, 1.2, 10, 0, 8.8, 0, 7.8]],
  6: [[5.6, 1.4, 4.6, 0, 1.2, 0, 0, 1.2, 0, 8.8, 1.2, 10, 4.8, 10, 6, 8.8, 6, 5.6, 4.8, 4.4, 0.6, 4.4]],
  7: [[0, 1.8, 0, 0, 6, 0, 2, 10]],
  8: [[1.2, 0, 4.8, 0, 6, 1.2, 6, 3.6, 4.8, 4.8, 6, 6, 6, 8.8, 4.8, 10, 1.2, 10, 0, 8.8, 0, 6, 1.2, 4.8, 0, 3.6, 0, 1.2, 1.2, 0, 2, 0], [1.2, 4.8, 4.8, 4.8]],
  9: [[0.4, 8.6, 1.4, 10, 4.8, 10, 6, 8.8, 6, 1.2, 4.8, 0, 1.2, 0, 0, 1.2, 0, 4.4, 1.2, 5.6, 5.4, 5.6]],
};

/** How each die's numbers are written: how high they are (a D20's corners are 1 from its middle), and how far from the middle of the face toward its number's top. (On a D4: from the middle toward each corner.) */
const WRITING: Record<DieType, { size: number; one: number; off: number }> = {
  d4: { size: 0.42, one: 0.42, off: 0.5 },
  d6: { size: 0.92, one: 0.92, off: 0 },
  d8: { size: 0.66, one: 0.66, off: 0 },
  d10: { size: 0.56, one: 0.56, off: -0.02 },
  d100: { size: 0.44, one: 0.44, off: -0.06 },
  d12: { size: 0.5, one: 0.56, off: 0 },
  d20: { size: 0.44, one: 0.52, off: 0 },
};
/** How much of a die's face fits in one square of its numbers' picture (in squares per unit). */
const faceScale = (shape: Shape) => 0.47 / Math.max(...shape.faces[0]!.corners.map((c) => Math.sqrt(Math.max(0, dot(c, c) - shape.rest * shape.rest))));

/** Draws the numbers of all faces in one picture (white on see-through), each face in its own square: in a plain font, or cut in straight lines. 6 and 9 get a line under them on dice that have both. */
function drawNumbers(shape: Shape, angular: boolean): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = CELL * 5;
  sheet.height = CELL * 4;
  const pen = sheet.getContext('2d')!;
  pen.fillStyle = pen.strokeStyle = '#fff';
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  const unit = CELL * faceScale(shape);
  const { size, one, off } = WRITING[shape.type];
  /** Writes a number with its middle at the pen's 0, 0. `high` is the font's size in pixels. */
  const write = (text: string, high: number) => {
    let bottom: number;
    if (angular) {
      const u = high * 0.075;
      pen.lineWidth = u * 1.95;
      text.split('').forEach((digit, i) => {
        const left = (i - (text.length - 1) / 2) * u * 8.6 - u * 3;
        for (const line of CUT[digit]!) {
          pen.beginPath();
          for (let p = 0; p < line.length; p += 2) pen.lineTo(left + line[p]! * u, (line[p + 1]! - 5) * u);
          pen.stroke();
        }
      });
      bottom = u * 6;
    } else {
      pen.font = `500 ${high}px Lexend, "Helvetica Neue", Arial, sans-serif`;
      // (Measuring each number puts all of them in the middle.)
      const m = pen.measureText(text);
      const base = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      pen.fillText(text, 0, base);
      bottom = base + m.actualBoundingBoxDescent;
    }
    if ((text === '6' || text === '9') && shape.sides.length > 8) pen.fillRect(-high * 0.19, bottom + high * 0.077, high * 0.38, high * 0.067);
  };
  shape.faces.forEach((f, i) => {
    const right = cross(f.up, f.normal);
    for (const { number, toward } of f.numbers) {
      const way = toward || f.up;
      const text = sideText(shape.type, number);
      pen.save();
      pen.translate(((i % 5) + 0.5) * CELL, (Math.floor(i / 5) + 0.5) * CELL);
      pen.rotate(Math.atan2(dot(way, right), dot(way, f.up)));
      pen.translate(0, -off * unit);
      write(text, (text.length > 1 ? size : one) * unit);
      pen.restore();
    }
  });
  return sheet;
}

/** The die's triangles as numbers for the graphics chip: per corner its place, direction, how far it is from the face's edge, spot in the numbers' picture, and number. */
function dieTriangles(shape: Shape): Float32Array {
  const out: number[] = [];
  const scale = faceScale(shape);
  shape.faces.forEach((f, i) => {
    const right = cross(f.up, f.normal);
    // The point that is as far from every edge: the middle, except on a D10's kites, where it's found
    // by stepping away from the nearest edge until all are as far.
    const n = f.corners.length;
    /** How far a point of the face is from the edge that starts at corner k. */
    const inside = (p: Vec3, k: number) => {
      const [a, b] = [f.corners[k]!, f.corners[(k + 1) % n]!];
      const along: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const into = cross(f.normal, along);
      return ((p[0] - a[0]) * into[0] + (p[1] - a[1]) * into[1] + (p[2] - a[2]) * into[2]) / Math.hypot(...into);
    };
    let middle: Vec3 = [f.normal[0] * shape.rest, f.normal[1] * shape.rest, f.normal[2] * shape.rest];
    /** The distance to the nearest edge. */
    const room = (p: Vec3) => Math.min(...f.corners.map((_, k) => inside(p, k)));
    for (let step = 0.2; step > 1e-4; step /= 2) for (const way of [1, -1]) {
      for (;;) {
        const next: Vec3 = [middle[0] + f.up[0] * step * way, middle[1] + f.up[1] * step * way, middle[2] + f.up[2] * step * way];
        if (room(next) <= room(middle) + 1e-9) break;
        middle = next;
      }
    }
    f.corners.forEach((a, k) => {
      for (const p of [middle, a, f.corners[(k + 1) % n]!]) {
        const u = ((i % 5) + 0.5 + dot(p, right) * scale) / 5;
        const v = (Math.floor(i / 5) + 0.5 - dot(p, f.up) * scale) / 4;
        out.push(...p, ...f.normal, p === middle ? room(p) : 0, u, v, f.numbers[0]!.number);
      }
    });
  });
  return new Float32Array(out);
}

/** Compiles a shader program (throws the graphics driver's own message when it can't). */
function makeProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram()!;
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`Dice shader: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Dice program: ${gl.getProgramInfoLog(program)}`);
  return program;
}

/** Hands the graphics chip a list of numbers and says which shader input gets how many of them. */
function makeMesh(gl: WebGL2RenderingContext, program: WebGLProgram, data: Float32Array, inputs: [string, number][]): WebGLVertexArrayObject {
  const mesh = gl.createVertexArray()!;
  gl.bindVertexArray(mesh);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const stride = inputs.reduce((n, [, size]) => n + size, 0) * 4;
  let offset = 0;
  for (const [name, size] of inputs) {
    const at = gl.getAttribLocation(program, name);
    if (at >= 0) { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset); }
    offset += size * 4;
  }
  return mesh;
}

/**
 * Puts the dice's canvas on the table. Null when this browser has no WebGL 2 (the roll then only shows its number).
 *
 * A device can take the graphics chip away from a page, for example a phone while the page is in the
 * background. Everything on the chip is gone then. When the page gets the chip back, all of it is made
 * again and `redraw` is called, because the canvas is still empty at that moment.
 */
export async function makeDieView(table: HTMLElement, redraw: () => void = () => {}): Promise<DieView | null> {
  const canvas = document.createElement('canvas');
  canvas.className = 'dice-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!gl) return null;
  // The numbers' font has to be there before they are drawn. (Not longer than this: without a connection it may never come.)
  try { await Promise.race([document.fonts.load('500 80px Lexend', '0123456789'), new Promise((r) => setTimeout(r, 3000))]); } catch {}
  /** A shader program, and where each of its inputs is (asked once, because every picture needs all of them for every die). */
  interface Program { program: WebGLProgram; places: Map<string, WebGLUniformLocation | null> }
  let die: Program, shadow: Program, shadowMesh: WebGLVertexArrayObject;
  let sharper: EXT_texture_filter_anisotropic | null = null;
  /** The numbers' picture on the graphics chip, with smaller copies so far-away numbers stay smooth. */
  const makeNumbers = (shape: Shape, angular: boolean) => {
    const picture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, picture);
    // (Only how solid each pixel is gets kept, not its colour: a quarter of the memory.)
    const sheet = drawNumbers(shape, angular);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, gl.ALPHA, gl.UNSIGNED_BYTE, sheet);
    sheet.width = sheet.height = 0; // (gives its memory back right away; Safari can be slow with that)
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (sharper) gl.texParameteri(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(sharper.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return picture;
  };
  /** What the graphics chip needs for one kind of die, made the first time it's needed. `ways` and `ups` are the directions of its faces and their numbers. */
  interface Kind { shape: Shape; ways: number[]; ups: number[]; scale: number; mesh: WebGLVertexArrayObject; count: number; plain?: WebGLTexture; angular?: WebGLTexture }
  const kinds = new Map<DieType, Kind>();
  /** Gets (or makes) a kind of die. */
  const kindOf = (type: DieType): Kind => {
    let kind = kinds.get(type);
    if (!kind) {
      const shape = shapeOf(type);
      const data = dieTriangles(shape);
      const [ways, ups] = [shape.faces.flatMap((f) => f.normal), shape.faces.flatMap((f) => f.up)];
      kind = { shape, ways, ups, scale: faceScale(shape), count: data.length / 10, mesh: makeMesh(gl, die.program, data, [['aPos', 3], ['aNormal', 3], ['aEdge', 1], ['aUv', 2], ['aNumber', 1]]) };
      kinds.set(type, kind);
    }
    return kind;
  };
  /** The picture with the numbers of a kind of die, in the font of this look. */
  const numbersOf = (kind: Kind, design: DieDesign) => (kind[design.angular ? 'angular' : 'plain'] ||= makeNumbers(kind.shape, Boolean(design.angular)));
  /** Puts everything on the graphics chip that is needed before the first picture: at the start, and again each time the chip was taken away. (The kinds of dice follow when they are drawn.) */
  const setUp = () => {
    if (gl.isContextLost()) return; // (taken away already: this runs again when it's back)
    kinds.clear();
    die = { program: makeProgram(gl, DIE_VERTEX, DIE_FRAGMENT), places: new Map() };
    shadow = { program: makeProgram(gl, SHADOW_VERTEX, SHADOW_FRAGMENT), places: new Map() };
    shadowMesh = makeMesh(gl, shadow.program, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), [['aAt', 2]]);
    sharper = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.enable(gl.CULL_FACE); // (only the faces turned to us; a die hides its own back)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };
  try { setUp(); } catch (err) { console.warn(err); return null; }
  // (A browser only gives the chip back to a page that says, with preventDefault, that it can handle that.)
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    try { setUp(); redraw(); } catch (err) { console.warn(err); }
  });
  table.append(canvas);

  /** How big the table is now, as width / height, and how far away the camera stands. */
  let wide = 1;
  let far = 30;
  let deep = 20; // how far the glass is
  let wider = 0; // (see widen)
  /** The camera for a die that stops at this spot (see uCam in PROJECT). */
  const camera = (spot: Spot): [number, number, number, number] => [far, wide, spot.x, spot.y];
  const [C, S] = [Math.cos(TILT), Math.sin(TILT)];
  /** How wide the lens is for a die this far away: widest at the glass, and the usual one at the table (where the dice have to fit the scenery) and for a die held up close. */
  const lensAt = (depth: number, amount = wider) => {
    const off = depth > deep ? (depth - deep) / (far - deep) : ((deep - depth) / deep) * 4;
    return 1 + (WIDER - 1) * amount * Math.max(0, 1 - off);
  };
  /** The place this far from the camera that is seen at a point of the screen (-1 to 1): from the camera back along where it looks, then sideways and up over the picture. */
  const seenFrom = (x: number, y: number, depth: number): Vec3 => {
    const [near, right, up] = [far - depth, x * LENS * wide * depth, y * LENS * depth];
    return [right, near * S + up * C, near * C - up * S];
  };
  /** The other way round: how far a place is to the right and up in the picture, and from the camera. */
  const seenAt = ([x, y, z]: Vec3): Vec3 => [x, y * C - z * S, far - (y * S + z * C)];
  /** project() in the shaders the other way round: from a point of the screen to the place at a height. */
  const under = (x: number, y: number, height: number): Vec3 => {
    const z = (y * LENS * (far - height * S) - height * C) / (y * LENS * C - S);
    return [x * LENS * wide * (far - height * S - z * C), height, z];
  };

  /** Gives the canvas as many pixels as the picture needs. (Another size empties it, so this is only done right before drawing.) */
  const fitCanvas = (still: boolean, level: number) => {
    const [w, h] = [table.clientWidth || 1, table.clientHeight || 1];
    const dense = density(w, h, window.devicePixelRatio || 1, still, level);
    const [cw, ch] = [Math.round(w * dense), Math.round(h * dense)];
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  };

  return {
    /** A die is about a fifth of the table's shorter side, within limits. (The upper one grows with a big screen.) From ROOMY dice on they get smaller, so that together they take the same room. */
    resize(dice = 1) {
      const w = table.clientWidth || 1;
      const h = table.clientHeight || 1;
      wide = w / h;
      far = h / Math.max(88, Math.min(220 * growth(w, h), Math.min(w, h) * 0.21)) / Math.min(1, Math.sqrt(ROOMY / dice)) / LENS;
      const size = h / LENS / far;
      deep = far / Math.max(LEAST, Math.min(BIGGER, Math.sqrt((FILLED * w * h) / dice) / size));
    },
    /** Makes what isn't there yet. (Drawing would do the same, but then it's late for the picture.) */
    prepare(type, design) {
      if (gl.isContextLost()) return false;
      const had = kinds.get(type)?.[design.angular ? 'angular' : 'plain'];
      if (!had) numbersOf(kindOf(type), design);
      return !had;
    },
    /** Only keeps it, for lensAt. */
    widen(amount) { wider = amount; },
    /** One picture: every die's shadow on the table first, then the dice over them. */
    draw(dice, still = false, level = 0) {
      if (gl.isContextLost()) return; // (the roll itself just goes on)
      fitCanvas(still, level);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const { program, places } of [shadow, die]) {
        gl.useProgram(program);
        /** Where a shader input is in this program. */
        const at = (name: string) => {
          let place = places.get(name);
          if (place === undefined) places.set(name, place = gl.getUniformLocation(program, name));
          return place;
        };
        for (const d of dice) {
          gl.uniform4fv(at('uCam'), camera(d.spot));
          gl.uniform2f(at('uLens'), deep, program === shadow.program ? 1 : lensAt(far - dot(d.position, TO_CAMERA), Math.max(wider, d.near ?? 0)));
          gl.uniform1f(at('uSolid'), d.solid);
          if (program === shadow.program) {
            // (The light that falls through the die onto the table has the resin's colour.)
            gl.uniform3fv(at('uAccent'), d.design.glow);
            gl.disable(gl.CULL_FACE);
            gl.bindVertexArray(shadowMesh);
            gl.uniform3f(at('uAcross'), 1, 0, 0);
            for (const s of shadowsOf(d)) {
              gl.uniform3fv(at('uFrom'), s.from);
              gl.uniform3fv(at('uAlong'), s.along);
              gl.uniform2f(at('uMiddle'), ...s.middle);
              gl.uniform1f(at('uReach'), s.reach);
              gl.uniform3fv(at('uEdges'), s.edges);
              gl.uniform1i(at('uCount'), s.edges.length / 3);
              gl.uniform2f(at('uSoft'), ...s.soft);
              gl.uniform2f(at('uDark'), ...s.dark);
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            }
            continue;
          }
          gl.uniform3fv(at('uPos'), d.position);
          gl.enable(gl.CULL_FACE);
          const kind = kindOf(d.type);
          const { shape } = kind;
          gl.bindTexture(gl.TEXTURE_2D, numbersOf(kind, d.design));
          gl.bindVertexArray(kind.mesh);
          gl.uniform3fv(at('uFaces'), kind.ways);
          gl.uniform3fv(at('uUps'), kind.ups);
          gl.uniform3f(at('uShape'), shape.faces.length, shape.rest, kind.scale);
          const tip = d.type === 'd4' ? shape.sides.find((f) => f.number === d.won) : null;
          gl.uniform4f(at('uTip'), ...(tip?.normal || [0, 0, 0]), tip ? 1 : 0);
          gl.uniform1i(at('uSteps'), still ? STEPS_STILL : STEPS[level]!);
          gl.uniform1i(at('uResin'), d.design.resin);
          const b = d.design.blend;
          if (b) {
            gl.uniform3fv(at('uBlend'), b.colors.flat());
            gl.uniform4f(at('uThick'), ...b.thick, b.gaps);
            gl.uniform4f(at('uFlow'), b.scale, b.curl, b.layers, b.seed);
            gl.uniform4f(at('uGlitter'), ...b.glitter, b.glittery);
          }
          gl.uniform4f(at('uInk'), ...d.design.ink, d.design.metal ? 1 : 0);
          gl.uniform3fv(at('uAccent'), d.design.accent);
          gl.uniform2f(at('uWon'), d.won, d.light);
          // The rotation as a matrix: where the three axes point after turning.
          gl.uniformMatrix3fv(at('uTurn'), false, [...rotate(d.rotation, [1, 0, 0]), ...rotate(d.rotation, [0, 1, 0]), ...rotate(d.rotation, [0, 0, 1])]);
          gl.drawArrays(gl.TRIANGLES, 0, kind.count);
        }
      }
    },
    /** The same sums as project() in the shaders, with room for the die's own size. */
    inView([x, y, z], spot) {
      const depth = far - (y * Math.sin(TILT) + z * Math.cos(TILT));
      if (depth < 2) return false;
      const room = 1 / LENS / depth;
      const sx = x * room / wide + spot.x;
      const sy = (y * Math.cos(TILT) - z * Math.sin(TILT)) * room + spot.y;
      return Math.abs(sx) < 1 + room / wide && Math.abs(sy) < 1 + room;
    },
    under,
    inFront: (x, y, behind) => seenFrom(x, y, deep + behind),
    /** A jump is only a few dice high, but the glass is much further from the table. So the higher a die is, the more it's brought nearer. It grows evenly then, and moves in from the edge as far as its size needs. */
    lift(position, part) {
      if (!part) return position;
      const [right, up, depth] = seenAt(position);
      const near = 1 / (1 / depth + (1 / (deep + 0.8) - 1 / depth) * part);
      /** How far out a die's middle can be at this distance, compared to where it was. */
      const room = (tall: number) => Math.min(1, Math.max(0, 1 - 0.7 / tall / near) / Math.max(0.1, 1 - 0.7 / tall / depth));
      return seenFrom((right / LENS / wide / depth) * room(LENS * wide), (up / LENS / depth) * room(LENS), near);
    },
    /** (0.7 and 0.8 as in lift.) */
    keep(place, at) {
      const [[right, up, there], [outX, outY, was]] = [seenAt(place), seenAt(at)];
      const depth = Math.max(there, Math.min(deep + 0.8, was));
      /** A distance from the middle of the picture as a part of its half, within the edge. `tall`: how much of that is seen for each step away. */
      const within = (to: number, out: number, tall: number) => {
        const most = Math.max(0, 1 - 0.7 / tall / depth, Math.abs(out) / tall / was);
        return Math.max(-most, Math.min(most, to / tall / depth));
      };
      return seenFrom(within(right, outX, LENS * wide), within(up, outY, LENS), depth);
    },
    /** The same sums as project() in the shaders, in pixels. */
    onScreen([x, y, z], spot) {
      let depth = far - (y * S + z * C);
      depth = deep + (depth - deep) * lensAt(depth);
      const [w, h] = [table.clientWidth, table.clientHeight];
      return {
        x: ((x / LENS / wide / depth + spot.x + 1) / 2) * w,
        y: ((1 - (y * C - z * S) / LENS / depth - spot.y) / 2) * h,
        size: h / LENS / depth,
      };
    },
    heldUp: (size, x = 0, y = 0) => seenFrom(x, y, (table.clientHeight || 1) / LENS / size),
    /** The picture's four corners laid on the table (half a die inside the edges), with a wall between every two. */
    walls() {
      const my = 1.05 / LENS / far;
      const mx = my / wide;
      const at = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([x, y]) => under(x * (1 - mx), y * (1 - my), 0.7));
      return at.map((a, i) => {
        const b = at[(i + 1) % 4]!;
        // At a right angle to the edge, pointing out (the corners go clockwise seen from above).
        const long = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
        const [nx, nz] = [(b[2] - a[2]) / long, -(b[0] - a[0]) / long];
        return { nx, nz, far: a[0] * nx + a[2] * nz };
      });
    },
    /** A plane straight in front of the camera, as big as the picture is there. Seen from the glass, the picture gets wider toward the table, and so do its walls. */
    glass() {
      const near = far - deep;
      const [across, tall] = [LENS * wide, LENS];
      return {
        at: [0, near * S, near * C],
        turn: turnTo([0, 1, 0], [0, -S, -C], [1, 0, 0]),
        walls: [[1, 0, across], [-1, 0, across], [0, 1, tall], [0, -1, tall]].map(([nx, nz, slope]) => ({ nx: nx!, nz: nz!, far: slope! * deep - 0.7, slope: slope! })),
      };
    },
  };
}
