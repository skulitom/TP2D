# Typer Space

**[Play Typer Space on GitHub Pages](https://skulitom.github.io/TP2D/)**

A pixel-art typing shooter that runs in the browser. Defend your fighter, detonate numbered mines and stop motherships from spawning reinforcements. Everything runs on the player's device, including the simulation, music and high scores.

![Typer Space title screen](docs/title.png)

## Run locally

Use Node.js 24 and npm in the repository root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Press **Enter** or choose **Start Game**.

## Play

| Control | Action |
| --- | --- |
| A–Z | Type an alien's label to fire. The first letter locks on and slows the target. Finish the word without pressing Enter. |
| 1–9 | Detonate a gold mine to destroy targets inside its ring. You can do this mid-word. |
| Backspace or DEL on the on-screen keyboard | Release a partial word. Three consecutive misses also release it. |
| Space or tap Nova | When the meter is full, clear every ordinary enemy. Motherships survive. |
| Esc or the pause button | Pause or resume. Leaving the tab also pauses the game. |
| Left and right arrows on the title screen | Select one to four players. |

Every four kills raises the score multiplier up to ×5. A typo or collision resets it. Finish words to charge Nova. You start with five hearts. Motherships appear every third wave and deal two hearts of damage.

![The ship locks on as the player types ION](docs/flight.png)

- **Solo** is endless. Select the gear for Easy, Normal or Hard. Click the trophy to view the five highest solo scores for each difficulty on this device.
- **Pass and play** gives two to four players the same opening formation. Take turns on one device for up to 60 seconds each. The highest score wins.
- **Challenge a friend** appears after a scoring solo run on a hosted copy. Share the link to set a score to beat with the same starting seed and difficulty. Play is asynchronous. The URL fragment contains the seed, difficulty and score. Challenges are for friendly competition and scores aren't verified by a server.

The on-screen keyboard appears automatically on touch devices. You can also force it on or off in Settings, adjust music and effects independently, and reduce motion. Scores and settings use browser storage when available. No account, database or tracking is required.

## Update the live game

The source lives on `master`. GitHub Pages serves the root of the [`gh-pages` branch](https://github.com/skulitom/TP2D/tree/gh-pages). Pushing to `master` alone leaves the live game unchanged.

To publish an update, run the [verification steps](#verify-changes) on the version you want to release. From the repository root, publish the resulting `dist/` directory to `origin` with the following command.

```sh
npx gh-pages@6.3.0 -d dist --dotfiles
```

This includes the `.nojekyll` file. Check the [Pages deployment](https://github.com/skulitom/TP2D/deployments/github-pages) for the latest release.

For automatic releases, switch **Settings → Pages → Build and deployment → Source** to **GitHub Actions**, then move the [optional workflow](docs/pages-workflow.yml) to `.github/workflows/pages.yml` and push it to `master`. It tests pull requests and publishes successful builds from `master`. Once enabled, the workflow replaces the manual publish command.

### Other build options

- `npm run build` type-checks and creates a static site in `dist/`. Upload its **contents** to any static host. Relative asset paths work at the domain root or under a repository name.
- `npm run preview` serves the last production build locally.
- `npm run build:standalone` produces `standalone/Typer-Space.html`. Open that single file in a modern browser to play offline. File-based games cannot create web challenge links. Browsers vary in how they persist preferences for local files.

## Verify changes

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser tests serve the production build at `/TP2D/`. Set `CHROMIUM_PATH` to an existing compatible Chromium binary to use it instead of the Playwright download.

## Project guide

- [Simulation](src/game/run.ts) uses a seeded random sequence and 60 updates per second. Animation timing and rendering never choose the words.
- [Word banks](src/game/words.ts) and [sprite art](src/art/) can be edited without a server or asset pipeline.
- [Arena](src/game/arena.ts) draws ships and effects on Canvas. [HTML labels](src/game/layout.ts) avoid one another and stay readable across different screen sizes.
- [Menus and controls](src/ui/) use native buttons, dialogs and keyboard events. [Sound](src/audio/sound.ts) plays the locally bundled soundtrack and effects.
- [Pages build settings](vite.config.mts) point Vite to `static/` for the favicon and font licenses. The old Electron client in `public/` and the Node services in `serverGame/` and `serverLobby/` are independent of this build. [Original prototype notes](docs/prototype.md) are preserved for reference.

The browser edition uses original pixel sprites and lettering, new background art and an original instrumental soundtrack and effects. Press Start 2P and Jersey 10 are bundled from Fontsource under the [SIL Open Font License](static/licenses/).
