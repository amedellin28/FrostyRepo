# The Long Night — Pixel Art Edition

An original, browser-based dark fantasy roleplaying game set beneath an eternal eclipse.

## Deploy on GitHub Pages

The repository includes a root `index.html` and `.nojekyll`. In **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/(root)**, then save. GitHub Pages serves the game entry at the repository's Pages URL instead of the README. No build step is required.

For another static host, publish either the repository root or the `dist/` directory.

## Run locally

From the repository root:

```sh
python -m http.server 8000
```

Open `http://localhost:8000` in your browser. Progress is stored locally in the browser. The game includes its original pixel artwork, soundtrack, character creation, encounters, companions, pets, summons and distinct action feedback.

## Developer tools

Open **Dev tools** from the main menu or game navigation. Start a fresh test hunter or copy your adventure into a temporary sandbox. Jump to scenes, start encounters, force one player roll, edit resources, and test quest states. Exiting the sandbox restores the original adventure; sandbox changes never overwrite normal saves.

## Development and testing

No dependencies or bundler are required. Use Node.js to run the regression suite:

```sh
node scripts/test-game.cjs
```

The suite exercises the game's state transitions and checks asset references. Use the developer sandbox for interactive playtesting as well: it can reproduce a scene, resource state, or specified d20 result without changing your normal save.

When contributing, keep the `dist/` game portable and retain the browser save format. Update both HTML entry points when changing script or stylesheet cache versions. Test both successful and failed paths before publishing.

## Project layout

- `index.html` — root entry for GitHub Pages and static hosts
- `dist/index.html` — standalone game entry
- `dist/game.js` — gameplay and UI logic
- `dist/feedback.js` — action feedback and developer sandbox
- `dist/style.css` — UI styling
- `dist/art/` — artwork and sprites
- `dist/music/` — soundtrack files
- `dist/sfx/` — original action sounds
- `dist/fonts/` — original pixel display font
- `scripts/build-pixel-font.py` — display font source
- `scripts/test-game.cjs` — automated regression checks

No external game server or account is required to play locally.
