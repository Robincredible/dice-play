// Where the water and the fires are in the sceneries, so that dice can sound wet in a stream and stir up the flames of a fire.
// The pictures are only pixels to the page, so these places are kept here. They are the same shapes that
// scripts/scenery-art.mjs draws: if something moves there, it has to move here too.
// (The sea on the Map is ink on paper, and that stays dry. The candles in the Tavern are too small to count.)
import type { SceneryId } from './scenery.js';

/** A corner of an outline, in the units of the drawing: from the left and from the top. */
type Corner = readonly [x: number, y: number];
/** The water in one picture, and what lies over it, such as a bridge. */
interface Water { wet: Corner[][]; dry?: Corner[][] }

/** How big the drawings are: wide ones for computers, tall ones for upright screens (see draw() in scripts/scenery-art.mjs). */
const WIDE = [2400, 1500] as const;
const TALL = [960, 1920] as const;

/** The sceneries with water in them. */
const WATER: Partial<Record<SceneryId, { wide: Water; tall: Water }>> = {
  forest: {
    wide: {
      wet: [
        // The stream: down along one bank, and up again along the other.
        [[648, -68], [711, 41], [717, 130], [689, 163], [572, 253], [511, 340], [506, 417], [553, 529], [559, 569], [533, 601], [450, 645], [370, 707], [302, 797], [254, 842], [223, 914], [209, 1053], [219, 1148], [267, 1204], [388, 1288], [393, 1303], [383, 1320], [413, 1408], [364, 1542], [329, 1602], [485, 1638], [505, 1512], [572, 1338], [571, 1270], [532, 1201], [368, 1059], [359, 1032], [418, 937], [429, 878], [457, 836], [577, 758], [676, 663], [696, 597], [697, 544], [680, 481], [648, 432], [637, 380], [832, 233], [872, 173], [873, 72], [845, 31], [789, -112]],
        // The pond.
        [[1764, 405], [1765, 436], [1767, 480], [1709, 509], [1632, 494], [1567, 492], [1523, 466], [1487, 439], [1478, 405], [1484, 371], [1524, 345], [1568, 319], [1632, 300], [1698, 316], [1731, 350], [1765, 374]],
      ],
      // The bridge.
      dry: [[[477, 533], [759, 567], [747, 667], [465, 633]]],
    },
    tall: {
      wet: [
        [[766, -105], [770, -54], [754, -21], [760, 14], [715, 125], [692, 145], [554, 209], [523, 245], [518, 321], [556, 431], [545, 446], [296, 551], [217, 595], [98, 706], [48, 854], [-104, 903], [-54, 1017], [66, 972], [171, 887], [224, 788], [228, 737], [260, 705], [617, 514], [654, 433], [625, 290], [764, 234], [821, 188], [856, 110], [851, 69], [867, 29], [883, -87]],
        [[342, 960], [337, 988], [319, 1016], [269, 1019], [230, 1019], [192, 1018], [155, 1007], [132, 986], [129, 960], [139, 936], [155, 912], [187, 894], [230, 890], [266, 906], [295, 919], [324, 936]],
      ],
      dry: [[[389, 458], [471, 656], [379, 694], [297, 496]]],
    },
  },
  // The well, with its rim: the water alone is much smaller than a die.
  town: {
    wide: { wet: [[[835, 840], [829, 862], [814, 877], [792, 883], [771, 877], [755, 862], [749, 840], [755, 819], [771, 803], [792, 797], [814, 803], [829, 819]]] },
    tall: { wet: [[[696, 1085], [690, 1106], [674, 1122], [653, 1128], [631, 1122], [616, 1106], [610, 1085], [616, 1063], [631, 1048], [653, 1042], [674, 1048], [690, 1063]]] },
  },
};

/** A fire: its middle, and how near the middle of a die has to come. That is a bit further than the flames, because a die is so big. */
type Fire = readonly [x: number, y: number, near: number];

/** The sceneries with fires in them. */
const FIRES: Partial<Record<SceneryId, { wide: Fire[]; tall: Fire[] }>> = {
  // The fire on the square.
  town: { wide: [[1200, 750, 80]], tall: [[480, 864, 65]] },
  // The six bowls.
  dungeon: {
    wide: [[480, 450, 80], [1920, 450, 80], [480, 1140, 80], [1920, 1140, 80], [960, 1395, 80], [1440, 1395, 80]],
    tall: [[115, 672, 65], [845, 672, 65], [115, 1066, 65], [845, 1066, 65], [288, 1536, 65], [672, 1536, 65]],
  },
  // The hearth.
  tavern: { wide: [[1200, 750, 120]], tall: [[480, 854, 90]] },
};

/** Whether a point is inside an outline: a line from it to the right then crosses the outline an odd number of times. */
function inside([x, y]: Corner, outline: Corner[]): boolean {
  let odd = false;
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length]!;
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
  });
  return odd;
}

/** Whether a scenery has water at all. */
export const hasWater = (id: SceneryId): boolean => id in WATER;
/** Whether a scenery has fires at all. */
export const hasFire = (id: SceneryId): boolean => id in FIRES;

/**
 * From a point of the page (pixels from the top left) to that point of the drawing, when the page is this big. The picture
 * fills the page and what doesn't fit is cut off evenly on both sides (`object-fit: cover` in site/styles.css). An
 * upright page has the tall picture (see show() in scenery.ts).
 */
function inDrawing(x: number, y: number, width: number, height: number): { kind: 'wide' | 'tall'; at: Corner } {
  const kind = height >= width ? 'tall' : 'wide';
  const [w, h] = kind === 'tall' ? TALL : WIDE;
  const scale = Math.max(width / w, height / h);
  return { kind, at: [(x - width / 2) / scale + w / 2, (y - height / 2) / scale + h / 2] };
}

/** Whether there is water at a point of the page. */
export function isWater(id: SceneryId, x: number, y: number, width: number, height: number): boolean {
  const { kind, at } = inDrawing(x, y, width, height);
  const water = WATER[id]?.[kind];
  if (!water) return false;
  return water.wet.some((o) => inside(at, o)) && !water.dry?.some((o) => inside(at, o));
}

/** Whether a die that is seen with its middle at this point of the page is in a fire. */
export function isFire(id: SceneryId, x: number, y: number, width: number, height: number): boolean {
  const { kind, at } = inDrawing(x, y, width, height);
  return FIRES[id]?.[kind].some(([fx, fy, near]) => Math.hypot(at[0] - fx, at[1] - fy) < near) ?? false;
}
