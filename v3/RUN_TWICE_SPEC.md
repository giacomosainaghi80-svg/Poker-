# Stage 2: Run it twice

## Rules

- Available in Texas Hold'em when every remaining player is all-in before the river.
- Allowed by default for newly created V3 tables; hosts may disable it in advanced table settings.
- Existing V3 tables remain run-once unless their stored configuration explicitly enables it.
- Offered only when the table setting enables it.
- Every live player must vote yes; any no vote or turn-clock expiry means run once.
- The decision is immutable once dealing resumes.
- The remaining board is dealt twice from one committed shuffled deck without reusing cards.
- Every main and side pot is split into board-one and board-two halves before evaluating winners.
- An odd chip in a pot goes to board one. Existing left-of-button odd-chip rules apply within each board share.
- A player may win, chop, quarter, or scoop independently for every pot.
- Physical-card mode presents two board-winner pickers to the host.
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
- Physical-card host payout selection and app-dealt automatic payout.
