// Dice that jump up to the glass are drawn up to three times as big there, but their physics goes on at the size they have
// on the table (see lift in draw.ts). Two that fly side by side would so be drawn inside each other. This moves them apart
// for the picture, as if they pushed each other aside while they grow. How they really fly, and what they roll, stays the
// same. No browser code in here, so the tests can run it.
import { addScaled, type Vec3 } from './physics.ts';

/** A die that is drawn somewhere else than where it is: its real place, where it would be drawn, how far its corners reach, how much of the way to the glass it is (0 to 1), and how far it was moved in the last picture. */
export interface Grown { from: Vec3; at: Vec3; reach: number; part: number; moved?: Vec3 }

/** So often all pairs are looked at: moving two apart can bring one of them too close to a third. */
const ROUNDS = 16;
/** From this much of the way on, two dice get all the room they need however they're turned. Closer to the table it's as much as they really have, or they'd move without having jumped. */
const ROOMY = 0.3;

/** Gives the places to draw the dice at. `keep` brings a place back in the picture and behind the glass, but never further back than where the die would be drawn (`at`). It starts from how they were moved in the last picture, so they glide instead of jumping to and fro. A die that lies on the table stays where it is. */
export function moveApart(dice: Grown[], keep: (place: Vec3, at: Vec3) => Vec3): Vec3[] {
  const places = dice.map((d) => (d.part && d.moved ? addScaled(d.at, d.moved, 1) : d.at));
  if (!dice.some((d) => d.part)) return places;
  const pairs = dice.flatMap((a, i) => dice.slice(i + 1).flatMap((b, k) => {
    if (!a.part && !b.part) return [];
    const really = addScaled(b.from, a.from, -1);
    const [far, most] = [Math.hypot(...really), a.reach + b.reach];
    const room = far >= most ? most : far + (most - far) * Math.min(1, Math.max(a.part, b.part) / ROOMY);
    return [{ i, j: i + 1 + k, really, room, share: a.part / (a.part + b.part) }];
  }));
  for (let round = 0; round < ROUNDS; round++) {
    let done = true;
    for (const { i, j, really, room, share } of pairs) {
      const now = addScaled(places[j]!, places[i]!, -1);
      const far = Math.hypot(...now);
      if (far > room - 0.01) continue;
      done = false;
      // (Mostly the way they are apart now, and a bit the way they really are: that helps when they're right on top of each other.)
      const way = addScaled(now, really, 0.1);
      const push = (room - far) / (Math.hypot(...way) || 1);
      places[i] = keep(addScaled(places[i]!, way, -push * share), dice[i]!.at);
      places[j] = keep(addScaled(places[j]!, way, push * (1 - share)), dice[j]!.at);
    }
    if (done) break;
  }
  return places;
}
