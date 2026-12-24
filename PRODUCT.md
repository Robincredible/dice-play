# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who play tabletop games such as D&D. They roll on their phone at the table, or on a big screen lying on it.

## Product Purpose

A web page with 3D dice to roll, grab and throw, so a game can be played without real dice at hand. It succeeds when a roll feels like rolling real dice and nobody doubts the result.

## Positioning

The dice feel real. You can grab, throw and tilt them, they bump into each other and sound like real dice, and every roll is fair: a real physics simulation decides the number, also for a die thrown by hand.

## Operating Context

- Used in the middle of a game, on anything from a phone to a 4K screen lying on the table.
- Opened as a web page or from a phone's home screen, also without an internet connection after the first visit.

## Capabilities and Constraints

- Rolls are always fair. A die that is dropped, thrown or tilted is a new, fair roll.
- No accounts and no tracking. Nothing is sent anywhere, and the page loads only its own files.
- Works offline after the first visit.
- Plain TypeScript, without a framework and without packages that the page itself needs.
- At most six dice at once (D4, D6, D8, D10, D% (tens), D12 and D20), unless someone switches that limit off. Then a hundred, with a warning.
- Visitors don't get a question about the motion sensor when they arrive. It comes only when they switch on Shake, Gravity or Realistic.

## Brand Commitments

- The name is Polydice Goblin.
- All art is original. No copies of commercial dice, game logos or other people's pictures.
- Texts are in plain, friendly words.

## Evidence on Hand

- The tests check the fairness of every die (`test/dice.test.ts`).
- Dice pictures are in `site/dice`, backgrounds in `site/scenery`. Both are made by the scripts in `scripts/`.
- There are no reviews, testimonials or visitor numbers. Don't make them up.

## Product Principles

1. A fair roll comes before a pretty one.
2. The dice are the main thing; the controls stay out of their way.
3. It has to be easy to use on an iPhone, in the middle of a game.
4. What happens on the page stays on the visitor's device.

## Accessibility & Inclusion

The page already moves less for people whose device asks for less motion. Still open: no other needs or standard have been chosen yet, for example for people with poor eyesight.
