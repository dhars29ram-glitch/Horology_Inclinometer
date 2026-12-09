# Horology Inclinometer

A mobile-friendly 2D mechanical horror puzzle game with 20 progressively harder chambers.

## Requirements

- Node.js 18 or newer
- npm

## Run locally

1. Open a terminal in the `horology-inclinometer` folder.
2. Run `npm install`.
3. Run `npm start`.
4. Open `http://localhost:3000`.

## Controls

- PC: Arrow keys or WASD to move.
- Q / E: rotate the inclinometer.
- R: restart the current level.
- Touchscreen: use the on-screen arrow and tilt buttons.

## Project structure

- `server.js` — Express backend and progress API.
- `public/index.html` — game interface.
- `public/style.css` — responsive design.
- `public/game.js` — Canvas game loop, mechanics and 20 level definitions.
- `data/progress.json` — created automatically to store progress.

## Git

```bash
git init
git add .
git commit -m "Initial Horology Inclinometer game"
```

Create an empty GitHub repository, then connect it:

```bash
git remote add origin https://github.com/YOUR-USERNAME/horology-inclinometer.git
git branch -M main
git push -u origin main
```

Replace the example URL with your own repository URL.

## API

- `GET /api/health` — server health check.
- `GET /api/progress` — stored player progress.
- `POST /api/progress` — save completed level and score.

## Notes

The game is playable on mobile browsers and desktop browsers. Backend progress saving requires the Node server. The game itself remains playable if the progress API is temporarily unavailable. For public deployment, add authentication and a database rather than relying on a local JSON file.
