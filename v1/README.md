# v1: the original point tracker (still live)

Published at the repo root: https://giacomosainaghi80-svg.github.io/Poker-/ (file `index.html` in the GitHub repo).
In this project folder it lives at `v1/index.html`. To update the live v1 app, paste `v1/index.html` into the repo's root `index.html`
(not into a v1 folder on GitHub). Check with `sh tools/verify-live.sh`.

- `index.html`: the app (Game, Stats, Odds, Nights tabs; snapshot links; live sharing via Firebase `games/<id>`).
- `firebase-rules.v1.json`: the database rules used before v2. **Historical only**: the published rules are now `v2/firebase-rules.v2.json`,
  which still contain these `games/` rules unchanged. Do not publish this file, it would break the v2 multi-phone game.
- `tests/logic-test.js`: 22 logic tests (run by `sh tools/check.sh`).

v2 (`v2/`) is the new version: menu, point tracker without the leaderboard, cash game (one phone or multi-phone).
