// Which version of the page this is. `npm run build` and `npm start` put the real one in the compiled file (scripts/stamp.mjs),
// so nobody has to think of it. src/update.ts compares it with the one on the website.

/** A code that changes with anything on the website: twelve letters and digits. */
export const VERSION: string = 'none';
