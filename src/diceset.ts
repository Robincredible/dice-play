// Which dice are rolled: the seven of a tabletop set, how many of each, what they are called, how each one looks
// and what a whole roll adds up to, with a bonus and with advantage or disadvantage. No drawing and no browser code besides the saved choice, so the
// tests can run it too.
import type { DieType } from './physics.js';

/** All dice, from small to big, with the names people see. */
export const DICE_TYPES: { type: DieType; name: string; title: string }[] = [
  { type: 'd4', name: 'D4', title: 'D4' },
  { type: 'd6', name: 'D6', title: 'D6' },
  { type: 'd8', name: 'D8', title: 'D8' },
  { type: 'd10', name: 'D10', title: 'D10' },
  { type: 'd100', name: 'D%', title: 'D10 with tens (00 to 90): roll it with a D10 for 1 to 100' },
  { type: 'd12', name: 'D12', title: 'D12' },
  { type: 'd20', name: 'D20', title: 'D20' },
];
/** The most dice in one roll, unless somebody switched that limit off. */
export const MOST_DICE = 6;
/** And without that limit. There has to be some end: every die makes the page work harder, and on a phone the numbers get too small to read. */
export const MOST_EVER = 100;
/** From more dice than this, they aren't listed one by one any more where that would take too much room. */
export const MOST_LISTED = 12;
/** The biggest bonus, and (below zero) the biggest penalty. */
export const MOST_BONUS = 20;

/** How many recent rolls are kept. */
export const MOST_PAST = 20;
/** How many rolls can be saved under a name, and how long such a name can be. */
export const MOST_SAVED = 20;
export const MOST_NAME = 30;

/** One die of a finished roll. D10s go from 1 to 10, where 10 is the side with 0 (or 00). */
export interface Rolled { type: DieType; number: number }
/** Two D20s of which one counts: the higher one with advantage, the lower one with disadvantage. Null: neither of them. */
export type Edge = 'advantage' | 'disadvantage' | null;
/** What is done with the numbers: a bonus is added, and with advantage or disadvantage only one D20 counts. */
export interface Extras { bonus: number; edge: Edge }
/** Everything that is chosen for a roll: the dice, and what is done with their numbers. */
export interface Choice extends Extras { dice: DieType[] }
/** A choice somebody saved under a name. */
export interface SavedRoll extends Choice { name: string }
/** A finished roll: what it adds up to, the bonus in that, whether a D20 that counts alone shows 20 or 1, every die (`out`: it doesn't count), and the name when it was a saved roll. */
export interface Result { name?: string; total: number; bonus: number; natural: boolean; dice: (Rolled & { out: boolean })[] }

/** What is written on a side: a D10 has 0 for its ten, and the one with tens has 10 to 90 and 00. */
export function sideText(type: DieType, number: number): string {
  if (type === 'd10') return String(number % 10);
  if (type === 'd100') return `${number % 10}0`;
  return String(number);
}

/**
 * What a roll adds up to. A die with tens belongs with a D10: together they are one number from 1 to
 * 100 (40 and 7 is 47, 00 and 0 is 100). On its own 00 counts as 100, and a D10's 0 as 10.
 */
export function total(dice: Rolled[]): number {
  const ones = dice.filter((d) => d.type === 'd10').map((d) => d.number);
  let sum = 0;
  for (const d of dice) {
    if (d.type !== 'd100') { if (d.type !== 'd10') sum += d.number; continue; }
    const one = ones.shift();
    sum += one === undefined ? d.number * 10 : ((d.number % 10) * 10 + (one % 10)) || 100;
  }
  return ones.reduce((n, one) => n + one, sum);
}

/**
 * The result of a roll with everything that belongs to it. With advantage the highest D20 counts,
 * with disadvantage the lowest, and the other D20s are out (with equal ones, the first counts). Other dice always count.
 */
export function score(rolled: Rolled[], { bonus, edge }: Extras): Result {
  const d20s = rolled.filter((d) => d.type === 'd20').map((d) => d.number);
  const wanted = edge === 'disadvantage' ? Math.min(...d20s) : Math.max(...d20s);
  const chosen = rolled.findIndex((d) => d.type === 'd20' && d.number === wanted);
  const dice = rolled.map((d, i) => ({ ...d, out: edge !== null && d.type === 'd20' && i !== chosen }));
  const counts = dice.filter((d) => !d.out);
  const alone = counts.length === 1 ? counts[0]! : null;
  return { total: total(counts) + bonus, bonus, natural: alone?.type === 'd20' && (alone.number === 20 || alone.number === 1), dice };
}

/** A finished roll in one sentence or two, for a screen reader: "You rolled 14. D20 11, D6 3." A saved roll starts with its name. A die that doesn't count says so. */
export function resultText({ name, total, bonus, natural, dice }: Result, edge: Edge): string {
  const out = dice.some((d) => d.out);
  const first = (name ? `${name}: ` : '') + (natural ? `Natural ${dice.find((d) => !d.out)!.number}${bonus ? `, ${total} in total` : ''}` : `${out ? `With ${edge} you` : 'You'} rolled ${total}`);
  if (dice.length > MOST_LISTED) return `${first} with ${setText(dice.map((d) => d.type))}${bonus ? ` ${signed(bonus)}` : ''}.`;
  const parts = dice.map((d) => `${DICE_TYPES.find((x) => x.type === d.type)!.name} ${sideText(d.type, d.number)}${d.out ? " doesn't count" : ''}`);
  if (bonus) parts.push(`bonus ${signed(bonus)}`);
  return parts.length > 1 ? `${first}. ${parts.join(', ')}.` : `${first}.`;
}

/** The moment a die of a finished roll gets: 'crit' for a D20 on 20, 'fumble' for one on 1, and none for the rest. One that doesn't count (`out`) never gets one, and what else was rolled makes no difference. */
export const momentOf = (d: Result['dice'][number]): 'crit' | 'fumble' | null => (d.out || d.type !== 'd20' ? null : d.number === 20 ? 'crit' : d.number === 1 ? 'fumble' : null);

/** Whether these dice can be rolled with advantage or disadvantage: there is exactly one D20, and room for a second one when there can be `most` dice. */
export const canHaveAdvantage = (set: DieType[], most = MOST_DICE) => set.filter((t) => t === 'd20').length === 1 && set.length < most;

/** The dice that are really thrown: with advantage or disadvantage a second D20 joins the first. */
export const thrownSet = (set: DieType[], edge: Edge, most = MOST_DICE): DieType[] => (edge && canHaveAdvantage(set, most) ? [...set, 'd20'] : set);

/** Reads a saved choice of advantage or disadvantage. ("on" is advantage, from when there was no disadvantage yet.) */
export const readEdge = (saved: string | null): Edge => (saved === 'on' || saved === 'advantage' ? 'advantage' : saved === 'disadvantage' ? saved : null);

/** Reads a saved bonus: a whole number from -20 to 20, or 0 when it makes no sense. */
export function readBonus(saved: string | null): number {
  const bonus = Number(saved);
  return Number.isInteger(bonus) && Math.abs(bonus) <= MOST_BONUS ? bonus : 0;
}

/** A bonus the way people write it: "+5", "\u22122" (with a real minus sign) or "0". */
export const signed = (bonus: number) => (bonus > 0 ? `+${bonus}` : bonus < 0 ? `\u2212${-bonus}` : '0');

/** The dice in words, the biggest first: "D20 + 2D6". */
export function setText(set: DieType[]): string {
  return [...DICE_TYPES].reverse().map(({ type, name }) => {
    const many = set.filter((t) => t === type).length;
    return many > 1 ? `${many}${name}` : many ? name : '';
  }).filter(Boolean).join(' + ');
}

/** A whole choice in words: "D20 + 2D6 + 5 with advantage". */
export const rollText = ({ dice, bonus, edge }: Choice) => `${setText(dice)}${bonus ? ` ${bonus > 0 ? '+' : '\u2212'} ${Math.abs(bonus)}` : ''}${edge ? ` with ${edge}` : ''}`;

/** Reads a saved choice ("d20,d6,d6") of `most` dice at the most; a single D20 when there is none or it makes no sense. */
export function readSet(saved: string | null, most = MOST_DICE): DieType[] {
  const set = (saved || '').split(',').filter((t): t is DieType => DICE_TYPES.some((d) => d.type === t)).slice(0, most);
  return set.length ? set : ['d20'];
}

/**
 * Reads the saved looks ("confetti,tide"), one for each of these dice in the same order. `known` are the looks there are.
 * A die without a (known) look gets the one of an earlier die of its kind, or else the usual look.
 */
export function readLooks(saved: string | null, dice: DieType[], known: string[], usual: string): string[] {
  const names = (saved || '').split(',');
  const looks: string[] = [];
  dice.forEach((type, i) => looks.push(known.includes(names[i]!) ? names[i]! : looks[dice.indexOf(type)] || usual));
  return looks;
}

/**
 * Reads the saved recent rolls. Somebody (or an older version of this page) may have saved something else
 * there, so everything is checked, and a roll that makes no sense is left out.
 */
export function readPast(saved: string | null): Result[] {
  let list: unknown;
  try { list = JSON.parse(saved || '[]'); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return (list as (Partial<Result> | null)[]).flatMap((r) => {
    const right = r && Number.isInteger(r.total) && Array.isArray(r.dice) && r.dice.length > 0
      && r.dice.every((d) => d && DICE_TYPES.some((x) => x.type === d.type) && Number.isInteger(d.number));
    const name = typeof r?.name === 'string' ? cleanName(r.name) : '';
    return right ? [{ ...(name ? { name } : {}), total: r.total!, bonus: readBonus(String(r.bonus)), natural: r.natural === true, dice: r.dice!.map((d) => ({ type: d.type, number: d.number, out: d.out === true })) }] : [];
  }).slice(0, MOST_PAST);
}

/** The recent rolls with one more roll in front; the oldest goes when it gets too long. */
export const withRoll = (past: Result[], result: Result): Result[] => [result, ...past].slice(0, MOST_PAST);

/** How often each side of a D20 came up: the first number is for 1, the last for 20. */
export type D20Counts = number[];

/** Reads the saved counts ("3,0,5,…"): twenty whole numbers, or all zero when they make no sense. */
export function readCounts(saved: string | null): D20Counts {
  const counts = (saved || '').split(',').map(Number);
  return counts.length === 20 && counts.every((n) => Number.isSafeInteger(n) && n >= 0) ? counts : Array<number>(20).fill(0);
}

/** The counts with these dice added. Only D20s, and not one that is out with advantage or disadvantage: that isn't what somebody rolled. */
export const withD20s = (counts: D20Counts, dice: Result['dice']): D20Counts => counts.map((n, i) => n + dice.filter((d) => d.type === 'd20' && !d.out && d.number === i + 1).length);

/** What the counts tell: how many D20s were rolled, their average (without any bonus; 0 when there are none), and how many were a 20 or a 1. */
export function d20Stats(counts: D20Counts): { rolled: number; average: number; crits: number; fumbles: number } {
  const rolled = counts.reduce((sum, n) => sum + n, 0);
  const all = counts.reduce((sum, n, i) => sum + n * (i + 1), 0);
  return { rolled, average: rolled && all / rolled, crits: counts[19]!, fumbles: counts[0]! };
}

/** A typed name without spaces around it, line breaks or other signs that can't be seen, and not too long. */
export const cleanName = (typed: string) => [...typed.replace(/[\s\p{Cc}]+/gu, ' ').trim()].slice(0, MOST_NAME).join('').trim();

/**
 * Reads the rolls saved under a name. Everything is checked, just like the recent rolls, and one that makes no sense is
 * left out. Something new to choose for a roll (a field in Extras) has to be read here too; TypeScript says so.
 */
export function readSaved(saved: string | null): SavedRoll[] {
  let list: unknown;
  try { list = JSON.parse(saved || '[]'); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return (list as (Partial<SavedRoll> & { advantage?: unknown } | null)[]).flatMap((r): SavedRoll[] => {
    const name = typeof r?.name === 'string' ? cleanName(r.name) : '';
    const dice = r?.dice;
    if (!name || !Array.isArray(dice) || !dice.length || dice.length > MOST_EVER || !dice.every((t) => DICE_TYPES.some((d) => d.type === t))) return [];
    // (The first saved rolls had `advantage: true` or false, from when there was no disadvantage yet.)
    const edge = readEdge(r!.advantage === true ? 'advantage' : String(r!.edge));
    return [{ name, dice, bonus: readBonus(String(r!.bonus)), edge: canHaveAdvantage(dice, MOST_EVER) ? edge : null }];
  }).slice(0, MOST_SAVED);
}

/** The saved rolls with this one added at the end, or in the place of the one with the same name. When there is no room for one more, nothing changes. */
export function withSaved(rolls: SavedRoll[], roll: SavedRoll): SavedRoll[] {
  if (rolls.some((r) => r.name === roll.name)) return rolls.map((r) => (r.name === roll.name ? roll : r));
  return rolls.length < MOST_SAVED ? [...rolls, roll] : rolls;
}

/** The dice that are left when the limit comes back: the first ones, with room for the second D20 if there is one now. */
export const backToLimit = (set: DieType[], edge: Edge): DieType[] => {
  const few = set.slice(0, MOST_DICE - 1);
  return edge && canHaveAdvantage(few) ? few : set.slice(0, MOST_DICE);
};

/** The looks for other dice (`next`): each one takes that of a die of its kind among the ones before, the second D6 that of the second D6. A kind that wasn't there gets the usual look. */
export function moveLooks(before: DieType[], looks: string[], next: DieType[], usual: string): string[] {
  const seen: DieType[] = [];
  return next.map((type) => {
    const same = looks.filter((_, i) => before[i] === type);
    seen.push(type);
    return same[seen.filter((t) => t === type).length - 1] || same[0] || usual;
  });
}
