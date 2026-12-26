# Changing Polydice Goblin

You're welcome to copy this page, change it, and suggest your change. You can't break anything here: you work in your own copy, and only the owner decides what goes into this one.

## Suggest a change

1. Press **Fork** at the top of [the repository](https://github.com/Robincredible/polydice-goblin). That makes your own copy.
2. Download your copy, and run it as the [README](README.md#run-it-on-your-computer) says. It also explains [how the code works](README.md#how-the-code-works).
3. Make your change on a new branch.
4. Run `npm test`, and `npm run test:browser` if you changed the page itself. GitHub runs both on your pull request.
5. Open a pull request that says what changes for somebody who rolls the dice. For something you can see, add a picture.

Your change will be under the same [MIT License](LICENSE) as the rest.

For a big change, open an [issue](https://github.com/Robincredible/polydice-goblin/issues) first, so you don't do work that doesn't fit. Issues are also the place for mistakes you find and ideas. For a security problem, see [SECURITY.md](SECURITY.md).

## What a change should keep to

- **Rolls stay fair.** That goes for thrown, dropped and tilted dice too. The tests check it.
- **Plain TypeScript.** No framework, and no packages that the page itself needs.
- **Nothing from other websites.** The page loads only its own files and sends nothing anywhere.
- **Comments.** Every file starts with what it's for, and every function has a comment that says how it works. `npm test` checks this.
- **A test for new rules,** such as how a roll adds up. The tests are in `test/`.
- **Your own art.** Don't copy commercial dice, game logos or other people's pictures.
- **An up-to-date README,** when your change makes something in it untrue.

## Put your own version online

In your copy on GitHub, open Settings, then Pages, and set Source to **GitHub Actions**. Then open the Actions tab, switch the workflows on if it asks, and run **Site**. From then on every change on `main` goes online by itself.

Change the two addresses that start with `https://robincredible.github.io` in `site/index.html` to your own. Chats use them for the preview they show with a link.
