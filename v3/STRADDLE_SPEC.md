# Stage 3: UTG straddles

## Rules

- Available in physical-card and app-dealt Texas Hold'em.
- Disabled by default at table level.
- Host may allow straddles; the eligible player chooses 2x, 3x, or 4x the big blind for that hand, with 2x preselected.
- Heads-up tables cannot straddle.
- Between hands, only the player who will be UTG may opt into the next hand; the host may act for them.
- The player may cancel before the hand starts.
- The player must have enough chips to post the complete straddle.
- The straddle posts after the small and big blinds.
- Preflop action starts left of the straddler.
- The straddler receives the final preflop option if action is otherwise unopened.
- The straddle is a live blind. The minimum full raise is based on the straddle amount.
- The choice is consumed when the hand starts and never carries to another hand automatically.
- A straddle does not count as VPIP or PFR by itself.
- Hand history records the straddler, amount, and resulting preflop order.

## Compatibility

- Bump the engine version.
- Existing tables keep straddles disabled.
- V2 remains unchanged.
- Add a seat-owned `straddleNext` event to V3 Firebase rules.

## Tests

- Three through nine players.
- Heads-up rejection.
- Only predicted UTG may select.
- Host acts for UTG.
- Select and cancel.
- Insufficient stack rejection.
- 2x, 3x, and 4x amounts.
- Correct SB, BB, straddle posting and chip conservation.
- Correct first actor and final straddler option.
- Minimum raise after straddle.
- Button rotation and one-hand consumption.
- Replay, reconnect, history, statistics, and Firebase authorization.
