# Stage 2: Run it twice

## Rules

- Available only in app-dealt Texas Hold'em when every remaining player is all-in before the river.
- Allowed by default for newly created V3 app-dealt tables; hosts may disable it in advanced table settings.
- Run once is always the default outcome.
- A short Run-it-twice option appears before dealing resumes; if nobody selects it, the hand runs once automatically.
- The first player who selects Run it twice starts the vote and records their yes vote.
- Every other eligible player must then vote yes; any no vote or vote timeout means run once.
- The decision is immutable once dealing resumes.
- The remaining board is dealt twice from one committed shuffled deck without reusing cards.
- Every main and side pot is split into board-one and board-two halves before evaluating winners.
- An odd chip in a pot goes to board one. Existing left-of-button odd-chip rules apply within each board share.
- A player may win, chop, quarter, or scoop independently for every pot.
- Physical-card mode remains run once in the app; players may manage multiple physical runouts and chip assignments manually.
- App-dealt mode verifies both boards against start-of-hand commitments and pays automatically.
- History, replay, statistics, summaries, All-in Show, and chip conservation include both boards.

## Compatibility

- Bump the engine/event version; existing V3 tables continue with run-it-twice disabled.
- New event types and fields require merged Firebase rules before release.
- V2 paths and rules remain unchanged.

## Required tests

- Unanimous yes, one no, timeout, and duplicate/stale votes.
- Preflop, flop, and turn all-ins.
- Heads-up and multiway main/side pots.
- Scoops, chops, quarters, and odd chips.
- Ten-card commitment verification, duplicate-card rejection, and dealer reconnect behavior.
- Chip conservation and deterministic replay on every phone.
- App-dealt automatic board-by-board payout.
