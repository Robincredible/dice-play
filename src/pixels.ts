// How big and how sharp things are drawn on this screen. A 4K screen can tell the page two things: that it is 3840 page pixels
// wide, or 1920 with two of its own pixels for each of them (display scaling at 200%). Both should look the same, so on a page
// with more room than usual the dice, buttons and card grow along. (For the buttons and card, styles.css does the same sum: --px.)

/** The page from which things start to grow, in page pixels: the shorter and the longer side of a usual computer screen. */
const USUAL = [1080, 1920] as const;
/** How many pixels moving dice get per page pixel at most, from the finest graphics to the lightest (smooth.ts picks one). */
const MOVING = [2, 1.5, 1] as const;
/** The same for dice that lie still. New phones have 3 pixels per page pixel. */
const STILL = 3;
/** They get all of the screen's pixels in a picture up to this size, which is a whole 4K screen. A bigger one gets as many as the finest moving one. */
const MOST_PIXELS = 3840 * 2160;

/** How many times bigger than usual things are on a page of this size: 1 up to a usual computer screen, 2 on one twice as wide and high. Upright or on its side makes no difference. */
export function growth(w: number, h: number): number {
  return Math.max(1, Math.min(Math.min(w, h) / USUAL[0], Math.max(w, h) / USUAL[1]));
}

/** How many pixels the picture gets per page pixel. `screen` is how many the screen has. Where things have grown, one page pixel shows less detail, so the limits are lower by as much. */
export function density(w: number, h: number, screen: number, still: boolean, level: number): number {
  if (still && w * h * Math.min(STILL, screen) ** 2 <= MOST_PIXELS) return Math.min(STILL, screen);
  return Math.min(MOVING[still ? 0 : level]! / growth(w, h), screen);
}
