// Which dice are rolled: the seven of a tabletop set, how many of each, what they are called
// and what a whole roll adds up to. No drawing and no browser code besides the saved choice, so the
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
/** The most dice in one roll. */
export const MOST_DICE = 6;

/** One die of a finished roll. D10s go from 1 to 10, where 10 is the side with 0 (or 00). */
export interface Rolled { type: DieType; number: number }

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

/** The dice in words, the biggest first: "D20 + 2D6". */
export function setText(set: DieType[]): string {
  return [...DICE_TYPES].reverse().map(({ type, name }) => {
    const many = set.filter((t) => t === type).length;
    return many > 1 ? `${many}${name}` : many ? name : '';
  }).filter(Boolean).join(' + ');
}

/** Reads a saved choice ("d20,d6,d6"); a single D20 when there is none or it makes no sense. */
export function readSet(saved: string | null): DieType[] {
  const set = (saved || '').split(',').filter((t): t is DieType => DICE_TYPES.some((d) => d.type === t)).slice(0, MOST_DICE);
  return set.length ? set : ['d20'];
}
