# Stage 4: Hand review and analytics

## Action replay

- Expanded hands support Previous, Next, Start, and End controls.
- Replay reconstructs stacks, pot, current bet, street, board, and last action after every event.
- Run-it-twice boards and payouts replay independently.
- Straddle posting appears before the first voluntary preflop action.
- Replay is read-only and never changes live game state.

## Filters

- Filter by player, bookmarked, all-in, showdown, result, and minimum pot.
- Filters combine and show a clear active-filter summary.
- Reset all filters is one tap.
- Filters are local UI preferences only.

## Single-hand sharing

- Share a public text summary for one hand.
- Include public actions, shown cards, boards, pots, payouts, and straddle.
- Never include mucked cards or locally retained private cards.
- Use Web Share when available and clipboard fallback otherwise.

## Local private-card history

- Each player phone stores only that player's verified private cards.
- Data is scoped by table and hand and never sent to shared Firebase history.
- Rail spectators do not persist another player's cards.
- Keep at most 200 private hands per phone and allow clearing all local card history.
- Display private cards only to the same anonymous browser identity that received them.

## Analytics UI

- Show position results for BTN, SB, BB, and Other.
- Show preflop, flop, turn, and river action totals.
- Display VPIP, PFR, three-bet, aggression, WTSD, W$SD, BB/100, and decision time with plain-language labels.
- Avoid conclusions or awards below the existing minimum sample thresholds.

## Tests

- Replay every action and verify pot/stack conservation.
- Replay straddled and Run-it-twice hands.
- Combined filters and reset.
- Public share excludes private/mucked cards.
- Local private history isolation, cap, clear, and no Firebase writes.
- Position/street calculations and UI rendering.
