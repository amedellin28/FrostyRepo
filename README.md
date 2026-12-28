# The Long Night — Pixel Art Edition

An original, browser-based dark fantasy roleplaying game set beneath an eternal eclipse.

## Run locally

The game is a static HTML, CSS and JavaScript application. Serve the `dist` directory with a local web server:

```sh
python -m http.server 8000 --directory dist
```

Open `http://localhost:8000` in your browser. Progress is stored locally in the browser. The game includes its original pixel artwork, soundtrack, character creation, encounters, companions, pets, and summons.

## Project layout

- `dist/index.html` — game entry point
- `dist/game.js` — gameplay and UI logic
- `dist/style.css` — UI styling
- `dist/art/` — artwork and sprites
- `dist/music/` — soundtrack files
- `dist/fonts/` — original pixel display font
- `scripts/build-pixel-font.py` — display font source

No external game server or account is required to play locally.
