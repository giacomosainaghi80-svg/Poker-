# Theme Lab story pass — 31 December 2026

## Owner direction implemented

- Realistic treatment is now the default.
- Art strength defaults high.
- The visible table is smaller while cards and controls retain their size.
- Every focus world has a themed table image; Clockwork is a clock face.
- All-in commitment, cards, river tension, final showdown and winner are explicit scenario stages.
- Flop and turn do not receive a full takeover; background pressure rises silently.
- Clockwork adds pistons, levers, steam, pressure, a mechanical eye, finger-like piston motion and a small red-oil/blood suggestion in rare horror chapters.
- Casino adds a luxury table, crystal light, weighted chip stacks and context-driven predator visibility.
- Wonderland adds distinct realistic Tea Table, Queen’s Verdict and Cheshire Abyss chapters, with upward cards, eyes and grin as separate layers.

## Story engine

`v3/src/theme-story.js` is pure and deterministic. Tone is chosen from cheerful, mild, dark and horror using all-in count, pot significance, stack risk, rebuys, elimination risk, equity balance, river changes, losses while ahead and repeated rivalry.

- First all-in: cheerful or mild.
- Dark normally unlocks after sufficient all-in history or meaningful harm.
- Horror normally requires accumulated history and risk.
- Five-percent deterministic wildcard after the first all-in may expose a normally locked darker chapter, including games without rebuys.
- Horror/dark cannot jump directly to cheerful.
- Novelty weighting keeps every unlocked tone discoverable.

## Lab scenarios

Balanced coin flip, short-stack survival, aces against kings, repeated rival with J♥5♥, three-way pressure and player elimination. The production odds evaluator calculates displayed equities, outs, final winners and hand names.

## Validation

- Story model and Theme Lab focused tests: 13/13.
- Theme generators and realistic WebP freshness passed.
- V3 and V3 Test build parity passed.
- Chromium DOM smoke: clean.
- Interaction matrix: 36 combinations across Casino/Clockwork/Wonderland, three scenarios and four requested moments; all rendered players, board, result and chapter art with zero browser exceptions.
- Forced Clockwork horror showed organic detail, red oil and clock-table artwork.
- No screenshots, soak, live Firebase or long suite were run before owner playtesting.

## Production boundary

This remains a V3 Test candidate. It does not alter live All-in Show behavior until the owner approves the playtest and asks for promotion.
