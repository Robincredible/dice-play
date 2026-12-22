# Dice Play

A web page with 3D dice to roll, grab and throw. There is no server and no framework: it is plain TypeScript, compiled to a handful of files that any website host can serve.

- **All seven dice of a tabletop set:** D4, D6, D8, D10, D% (tens), D12 and D20, up to six at once.
- **18 looks**, from Confetti to Mystic, drawn by the graphics chip.
- **Fair rolls.** Every throw is a real physics simulation, and whatever lands on top is the result. The tests check this for every die.
- **Extras:** a bonus or penalty (D20 + 5), advantage (two D20s, the higher one counts), shake to roll on a phone, and a list of your last 20 rolls.
- **Works offline** after the first visit, and can be added to a phone's home screen.

## How to play

| To | Do this |
| --- | --- |
| Roll | Tap a die (or "Tap to roll" when the page opens), or press D, space or Enter |
| Throw one die yourself | Drag it, swing, and let go |
| Drop one die | Drag it, hold still, and let go |
| Choose other dice or another look | Use the card that shows the result, or press Shift + D to open it first |
| Add a bonus, or take a penalty | Use the minus and plus beside "Bonus" on the card |
| Roll with advantage | Press "Advantage" on the card. It needs exactly one D20 among your dice, and room for a second |
| Shake to roll (phone or tablet) | Press "Shake" on the card once, then shake. The browser may ask if the page can use the motion sensor |
| See your recent rolls | Press "Recent rolls" in the corner |

Your dice, look, extras and recent rolls are remembered in your browser. Nothing is sent anywhere.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.18 or newer.

```
npm install
npm start
```

Then open http://localhost:4321. After changing something in `src`, stop it with Ctrl + C and run `npm start` again.

`npm test` checks the types, the dice's fairness, and that every function has a comment.

## Put it online with GitHub Pages

The workflow in `.github/workflows/site.yml` does the publishing. It waits until these two things are done:

1. **Make the repository public** (Settings > General > Danger Zone > Change visibility). Free GitHub accounts only get Pages for public repositories. This makes all the code and its history visible to everyone.
2. **Turn on Pages** (Settings > Pages > Source: GitHub Actions).

Then start it once by hand (Actions > Site > Run workflow). After that, every change on `main` goes online by itself, at `https://<your GitHub name>.github.io/<repository name>/`.

## How the code works

A roll goes through the files in this order:

1. `src/main.ts` starts the page and hears the key press.
2. `src/table.ts` is the middle of it all. It asks for a roll of each chosen die, plays it back, shows the result card, and handles grabbing.
3. `src/physics.ts` works out the whole roll before anything is drawn: where the die is at every moment, when it hits the table, and which number ends on top. A slow device therefore skips pictures but never changes a result.
4. `src/draw.ts` draws the dice at one moment, with WebGL. The looks are in its `DESIGNS` list. If the device takes the graphics chip away from the page (phones can do that in the background), the dice are drawn again as soon as it's back.
5. `src/sound.ts` makes a click for every hit. There are no sound files.

| File | What it's for |
| --- | --- |
| `src/diceset.ts` | The kinds of dice, how a roll adds up (with a bonus and advantage), and reading what was saved |
| `src/history.ts` | The list of recent rolls |
| `src/shake.ts` | Tells when a phone is shaken, and asks for its motion sensor |
| `site/` | The website: the page, its styles, pictures and fonts. The compiled code goes in `site/dist`, which is not in git |
| `site/sw.js` | Keeps the page working offline |
| `scripts/serve.mjs` | The small web server behind `npm start` |
| `scripts/make-pictures.mjs` | Makes the little dice pictures and the icons from the real 3D dice |
| `scripts/check-comments.mjs` | Checks that every function has a comment |
| `test/dice.test.ts` | The tests |

To add a look, add an entry to `DESIGNS`, then run `scripts/make-pictures.mjs` (its first lines say how).

## Fonts

Lexend (the numbers on the dice) and Playfair Display (the result) are under the SIL Open Font License. The license texts are in `site/fonts`.
