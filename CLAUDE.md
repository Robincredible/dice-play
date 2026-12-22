# Dice Play

A standalone web page with 3D dice. It started as the dice page of a private home video app and was copied out at version 1.49.0 of that app. The two are separate now: changes here don't go back there. README.md explains the files and how a roll works.

## Rules from the owner

- Show every change first, including the actual code diff and not only a summary. Merge to `main` only after the owner's OK. For visual changes, also show pictures or a short video.
- Plain TypeScript (strict), no framework and no runtime packages.
- Every function gets a comment that says how it works, and every file starts with a comment that says what it's for. `npm test` checks this. Keep the README up to date.
- The owner knows HTML, CSS and JavaScript at an intermediate level, is newer to TypeScript and backend work, and wants to learn: explain plainly how things are done.
- This repository may become public. Keep names, home network addresses and other private details out of the code, the texts and the commit messages.

## Choices already made

- Rolls are always fair. A die that is dropped or thrown by hand is also a new, fair roll.
- After a roll the dice come close with their number upright. One die can be grabbed while others still roll.
- Confetti is the look everybody starts with, and one D20 is the starting set. At most six dice.
- Dice pass through each other while rolling but don't stop on top of each other.
- The background is a dark game table with firelight. All art is original: don't copy commercial dice or game logos.
- Lying dice stay until the next roll. Before the first roll they show their highest number.

## Not tested yet

Safari and a real iPhone.
