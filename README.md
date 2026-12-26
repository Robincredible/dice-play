# Polydice Goblin

**[Roll the dice](https://robincredible.github.io/polydice-goblin/)**

A web page with 3D dice to roll, grab and throw. There is no server and no framework: it is plain TypeScript, compiled to a handful of files that any website host can serve.

- **All seven dice of a tabletop set:** D4, D6, D8, D10, D% (tens), D12 and D20, up to six at once, or up to a hundred with the limit off.
- **22 looks**, from Confetti to Stardust, drawn by the graphics chip. Every die can have its own.
- **Eight sceneries** behind the dice: firelight on a dark table, a map, a forest, a town, a dungeon, a temple, a wooden table and a tavern.
- **Fair rolls.** Every throw is a real physics simulation in which the dice also bump into each other, and whatever lands on top is the result. The tests check this for every die.
- **Fits every screen**, from a phone to a 4K screen lying on a game table, where the dice and buttons grow along.
- **Extras:** a bonus or penalty (D20 + 5), advantage or disadvantage (two D20s, the higher or the lower one counts), shake to roll and gravity on a phone (tilt, flick or swing it, and the dice roll that way), a list of your last 20 rolls, statistics of your D20s (the average, and how many natural 20s and 1s), and your own saved rolls, such as "Sword attack".
- **Natural 20s and 1s get their moment:** a D20 that lands on 20 glows, with a pop and a sparkle, one on 1 gets a sad little thud. (Not the D20 that is left out with advantage or disadvantage.)
- **Works offline** after the first visit (a scenery once you've chosen it), and can be added to a phone's home screen.

## How to play

| To | Do this |
| --- | --- |
| Roll | Tap a die (or "Tap to roll" when the page opens), or press D, space or Enter |
| Hurry dice that are rolling | Tap the table beside them, or press D, space or Enter again. They show the number they were going to show anyway |
| Throw one die yourself | Drag it, swing, and let go |
| Push other dice aside | Throw a die at them. The ones that lie still keep their number |
| Drop one die | Drag it, hold still, and let go |
| Choose other dice | On the card that shows the result ("Choose dice" or Shift + D opens it before the first roll), press a die to add one, and the minus over it to take one away |
| Roll more than six dice | Choose six, and press "No dice limit" over the dice (on a computer it's always there). Then hold a die to keep adding it, up to a hundred. Many dice can make your device slow and hot, or crash the page. Press it again to go back to the first six |
| Choose another look | Press it on the card. On a phone, press "Looks" first: the looks then stand in the place of the other choices, and another press brings those back |
| Give one die its own look | With two or more dice, press its little picture beside "All" on the card, then a look. "All" gives every die the same look again |
| Add a bonus, or take a penalty | Use the minus and plus beside "Bonus" on the card, and hold them to go faster |
| Roll with advantage or disadvantage | Press "Advantage" or "Disadvantage" on the card ("Adv" or "Dis" on a phone), and press it again to switch it off. It needs exactly one D20 among your dice, and room for a second. The D20 that doesn't count goes dark and says so |
| Shake to roll (phone or tablet) | Press "Shake" on the card once, then shake. The browser may ask if the page can use the motion sensor |
| Let gravity move the dice (phone or tablet) | Press "Gravity" on the card once. The dice drop to the table; from then on tilt the phone: a little, and they slide to the lower side; more, and they tumble there (a round D20 sooner than a D6). They act like dice in a jar: swing, flick or shake it, and they jump around and bounce off the sides. With Shake switched on too, a shake also throws them up high. When they lie still again, that is a new roll. Held as it is, or laid flat, nothing moves. After a roll the result stays for five seconds, however the phone is moved: a bar on the switch shows how long |
| Let the dice fall onto the glass (phone or tablet) | Press "Overhead" instead. It works like Gravity, but the glass of the screen is a real side too: lie on your back, hold the phone over your face, and the dice fall toward you and lie on the glass. The dice are up to three times as big there and bulge a little, as through a wide lens, the scenery is blurred, and they click on the glass. The number you see through it counts (a D4 still counts the one at its tip). With the screen up, bounce the phone like a racket with a ball on it: dice that jump high enough come up to the glass, with the same look and sound |
| Save a roll, and roll it with one press | Choose the dice, bonus and advantage or disadvantage on the card, press "Saved rolls" in the corner, type a name and press "Save". From then on, press its name in that list to roll it, or the cross to delete it. The same name again replaces it. The result and the list of recent rolls then show the name |
| Change the background | Press "Scenery" in the upper right corner and choose one |
| Hide the controls, so only the dice, the scenery, the result and the Roll button are left | Press the eye in the upper right corner (lower left on a phone on its side). "Show" or the Escape key brings everything back |
| See your recent rolls | They are listed in the corner. On a phone, press "Recent rolls" first; on a computer, that closes the list. "Clear" empties it, and "Undo" brings the rolls back |
| See how lucky your D20s are | Over your recent rolls: how many you rolled, their average without any bonus, and how many were a natural 20 or 1. Perfectly even luck would give an average of 10.5. The D20 that is left out with advantage or disadvantage isn't counted. "Clear" only empties the list; "Reset" starts the statistics again, and "Undo" brings them back |
| Read how to play, or switch the sound off | Press the question mark in the upper right corner (lower left on a phone on its side) |
| Get the newest version while the page is open | Press "Update ready" under the buttons in the upper right corner (lower left on a phone on its side). It appears by itself when there is one. Your dice and rolls stay |
| Close a list or the choice of scenery | Press its button again or the Escape key, which closes the one you opened last |

Your dice, their looks, scenery, extras, recent rolls, statistics, saved rolls and whether the controls are hidden and the sound is off are remembered in your browser. Nothing is sent anywhere (the page only asks its own website now and then whether there is a newer version), and the page may only load its own files: a rule at the top of `site/index.html` makes the browser refuse everything else.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.18 or newer.

```
npm install
npm start
```

Then open http://localhost:4321. After changing something in `src`, stop it with Ctrl + C and run `npm start` again.

`npm test` checks the types, the dice's fairness, and that every function has a comment.

`npm run test:browser` opens the page in a real browser, at the size of a phone and of a computer, and rolls, changes the look, changes the scenery, saves a roll, hides the controls and gets an update. The first time, get that browser with `npx playwright install chromium`. GitHub runs both kinds of tests on every change.

Want to change something, or make your own version? [CONTRIBUTING.md](CONTRIBUTING.md) says how.

## How the code works

A roll goes through the files in this order:

1. `src/main.ts` starts the page and hears the key press.
2. `src/table.ts` is the middle of it all. It asks for a roll of the chosen dice, plays it back, shows the result card, and handles grabbing.
3. `src/physics.ts` works out the whole roll before anything is drawn: where each die is at every moment, when it hits the table or another die, and which number ends on top. When you throw a die at others, the roll is worked out again from that moment on. A slow device therefore skips pictures but never changes a result.
   With gravity switched on, nobody knows up front how the phone will be tilted, so then `src/tumble.ts` takes the same steps while you watch, a few for each picture. Moving the phone works like moving a jar with dice in it: its sensor tells how quickly its speed changes, and the dice feel a push the other way, about as strong as real ones of 16 millimetres would. With "Overhead" the glass can be the floor and the table the lid: then all sums are done as seen from the glass, and turned back for the picture. Otherwise nothing but gravity, the table and the other dice moves them. It's fair because dice that were held up close first fall down turning at random, before any tilt can work on them.
4. `src/draw.ts` draws the dice at one moment, with WebGL. The looks are in its `DESIGNS` list. Each die's shadow has the outline of the die as the light sees it. While dice move it draws quickly; the last picture, when they lie still, takes a moment longer and is as sharp as the screen can show. A device that can't keep up gets lighter graphics for moving dice (`src/smooth.ts`): the page times its own pictures during a roll, and when too many come late, the next roll with that many dice is drawn with fewer details. A heap of dice is drawn smaller, so it's about as much work for the graphics chip as ten. The last picture stays as sharp as ever (`src/pixels.ts` decides how many pixels each picture gets), and after a week the finest graphics get another try. If the device takes the graphics chip away from the page (phones can do that in the background), the dice are drawn again as soon as it's back.
5. `src/sound.ts` plays a knock for every hit, and `src/knock.ts` works out what it sounds like: a soft pat through a thick, wet cloth, or wood, stone, soil or grass to fit the scenery. Where a scenery has water (`src/spots.ts` knows where), a hit sounds wet, and a die that goes through a fire makes the flames whoosh and crackle (`src/flare.ts`). Two dice that hit each other make a short, dry click, softer or more muffled on some grounds. A D20 that came up 20 or 1 has its own sound, from `src/moment.ts`. There are no sound files. The recipes were tuned by measuring recordings of real dice. `src/sound.ts` also wakes the sound up when you come back from another tab or app, because Safari doesn't always do that by itself.

| File | What it's for |
| --- | --- |
| `src/diceset.ts` | The kinds of dice, how a roll adds up (with a bonus, advantage and disadvantage), which look each die has, and reading what was saved |
| `src/moment.ts` | The pop for a natural 20 and the sad thud for a natural 1 |
| `src/history.ts` | The list of recent rolls, with the statistics of the D20s over it |
| `src/saved.ts` | The list of rolls saved under a name |
| `src/panels.ts` | Lets the Escape key close the list that was opened last |
| `src/help.ts` | The button with the question mark: how to play, and the switch for the sound |
| `src/hide.ts` | The button that hides all controls and brings them back |
| `src/update.ts` | Looks whether there is a newer version of the page, gets it, and offers it with a button |
| `src/version.ts` | Which version the page is. `scripts/stamp.mjs` fills it in |
| `src/limit.ts` | The limit on the number of dice, and bringing it back when many dice were too much for the page |
| `src/smooth.ts` | Notices when a device can't draw the dice smoothly, and picks lighter graphics for it |
| `src/pixels.ts` | How much bigger things are on a big screen, and how sharp the dice are drawn |
| `src/scenery.ts` | The choice of background, with the matching sound of the dice and colour of an iPhone's status bar |
| `src/knock.ts` | The recipes of what a hit sounds like: cloth, wood, stone, soil, grass and water, and the dry click of two dice |
| `src/flare.ts` | The whoosh of a die that goes through a fire |
| `src/spots.ts` | Where the water and the fires are in the sceneries |
| `src/moved.ts` | Brings along what a browser saved when this page was still called Dice Play |
| `src/apart.ts` | Makes room between dice that are drawn bigger near the glass |
| `src/tumble.ts` | Drops the dice and moves them when the phone is tilted, flicked, swung or shaken |
| `src/tilt.ts` | Tells which side of the phone is the lowest, and when it was really tilted, flicked or swung |
| `src/shake.ts` | Tells when a phone is shaken |
| `src/sensor.ts` | The switch for those two, which asks for the phone's motion sensor |
| `site/` | The website: the page, its styles, pictures and fonts. The compiled code goes in `site/dist`, which is not in git |
| `site/sw.js` | Keeps the page working offline |
| `scripts/serve.mjs` | The small web server behind `npm start` |
| `scripts/stamp.mjs` | Gives the website its version after compiling: a fingerprint of its files, so it changes by itself |
| `scripts/make-pictures.mjs` | Makes the little dice pictures, the icons and the picture that chats show with a link to the page, from the real 3D dice |
| `scripts/make-sceneries.mjs` | Makes the background pictures. They are drawn by code: `scenery-art.mjs` has the seven drawings, `scenery-kit.mjs` the tools for them (ink lines, stones, trees, light) |
| `scripts/check-comments.mjs` | Checks that every function has a comment |
| `test/sound.test.ts` | The tests of the sound coming back, with a pretend browser that behaves like Safari |
| `test/dice.test.ts` | The tests of the dice and of the small choices the page makes |
| `test/browser/page.spec.ts` | The browser check: whether the page works for a visitor. `playwright.config.ts` says how it runs |
| `test/link.test.ts` | The tests of the preview that chats show with a link to the page |
| `test/serve.test.ts` | The tests of that small web server |
| `PRODUCT.md` | Who the page is for and what a design change must not break, for people and for design tools |
| `.claude/`, `.impeccable/` | [Impeccable](https://impeccable.style), a design helper for the coding assistant Claude Code, with its settings. Not part of the page. Made by others, under the Apache License 2.0 |

To add a look, add an entry to `DESIGNS`, then run `scripts/make-pictures.mjs` (its first lines say how).

To add a scenery, write a function that draws it in `scripts/scenery-art.mjs`, add its name to `SCENES` there, to `ALL` in `scripts/make-sceneries.mjs` and to `SCENERIES` in `src/scenery.ts` (with `edge`, the average colour along its top, and `knock`, what dice sound like on it), add its water and fires, if it has any, to `src/spots.ts`, then run `scripts/make-sceneries.mjs`.

## License

The code and the pictures are under the [MIT License](LICENSE): use, change and share them as you like, as long as you keep the copyright notice. The fonts and the design helper in `.claude/` have their own licenses.

## Fonts

Lexend (the numbers on the dice) and Playfair Display (the result) are under the SIL Open Font License. The license texts are in `site/fonts`. The names on the map picture are written in IM Fell English SC, under the same license; that font is only needed to make the picture.
