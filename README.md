# NINETY SECONDS — 5v5 Arcade Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A 5v5 arcade soccer match in ninety seconds, for the make.fun
**best-soccer-game-20261207-1600** bounty. Amber vs Teal, top-down, no
offside, no fouls — pass, shoot, tackle, and score more than them before
the clock dies. A draw goes to golden goal.

## How to play

- **WASD / arrows** — move (auto-switches to the Amber player nearest the ball)
- **SPACE** — pass to the most open teammate
- **Mouse click, hold = power** — shoot (a hard shot rises; aim inside the goal mouth)
- **E** — slide tackle (wins a loose ball, costs stamina)
- **SHIFT** — sprint (drains stamina, it regens when you ease off)
- **P** — pause · **R** — restart

## The loop

Kick-off, then ninety seconds: shape a move instead of chasing the ball.
The nearest player presses; the rest hold their zones, so the match keeps
its shape. A goal resets to kick-off with the conceding team restarting.
At 90:00 the full-time banner shows the result with shots, possession,
passes and tackles; level at full time means golden goal — next goal wins.

## Files

- `game/index.html` + `game/src/` — the game, plain static files, no libraries,
  no network requests, all art drawn in code, all sound synthesised (WebAudio).
  - `config.js` constants · `random.js` seeded RNG · `input.js` keyboard/mouse
  - `world.js` state + fixed-step simulation · `ai.js` zone AI (press + hold shape)
  - `render.js` canvas drawing + crowd + HUD · `audio.js` procedural sound
  - `shots.js` `?shot=` staging · `main.js` boot/loop
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes
  `dossier.json` with the vendored make.fun library.
- `serve.ts` — local static server (`node serve.ts`, then http://localhost:8080/).
- `screenshots/` — 4 real renders of the game's own code: midfield pass (cover),
  goal in the net, slide tackle, full time.
- `shots.json` — the 4 shot definitions.

## License

MIT — see `LICENSE`.
