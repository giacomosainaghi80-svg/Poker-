# V3 All-in Show specification

## Mental model

All-in Show is one presentation system controlled only by intensity:

- Off
- Mild (default)
- Spicy
- Acid Trip

Christmas is an optional theme applied to the selected intensity. It is not an intensity level.

Presentation is local and never changes game state. Every phone derives its schedule from shared server-timestamped hand events. Under normal connectivity, phones should finish within two seconds of one another unless somebody skips or fast-forwards locally.

## Eligibility

All-in Show requires an all-in or a state where no further betting is possible.

Pot significance is:

```text
pot / median total buy-in of players still in the hand
```

This raises the trigger threshold naturally after rebuys.

- Mild: significance at least 1.0
- Spicy: significance at least 0.5
- Acid Trip: any meaningful all-in

## Mild

Mild is a polished card-room presentation for important all-ins.

- Only premium and special starting hands receive full introductions.
- Other hands turn up cleanly with a short stamp or no intro.
- River suspense runs only while more than one player can still win.
- River, showdown, and final result form one sequence.
- Average major moment: roughly 2–3 seconds.
- Complete sequence cap: 10 seconds.
- Visuals use textured felt, controlled light, depth, restrained particles, and accurate facts.

## Spicy

Spicy uses the same poker logic with more opportunities and stronger treatment.

- More named hands receive introductions.
- More color, movement, particles, jokes, and full-screen moments.
- Importance still controls the largest treatment.
- Complete sequence cap: 16 seconds.

## Acid Trip

Acid Trip is intentionally unserious and easy to trigger.

- Surreal transitions, chromatic separation, flips, zooms, kaleidoscope, and dense effects are allowed.
- Poker cards, suits, numbers, and required controls remain readable.
- Importance still reserves the rarest treatment.
- Complete sequence cap: 25 seconds.

## Importance and rare moments

Importance combines:

- Pot significance
- Equity swing
- Final-hand rarity
- Number of players
- Repeated personal/session stories

The largest effects are reserved for high importance. A small hidden catalog of rare moments may unlock for exceptional combinations. The catalog is intentionally not listed in user-facing settings.

## Personal statistics

Local per-table history may produce accurate player-specific callbacks, including:

- The same opponent rivering a player repeatedly
- Repeated all-in losses after leading on the turn
- Win streaks, revenge, coolers, and unusually large pots

These statistics remain local to the phone and are not added to shared Firebase history.

## River and showdown

- Do not hold the river when only one player can win.
- Do not create fake suspense for a drawing-dead hand.
- If hands are shown at the river, merge card presentation into the showdown.
- A winner change on the river may receive stronger treatment.
- Final facts use only calculated odds, outs, hand rarity, pot size, and session statistics.

## Controls and safety

- Skip is always visible during a presentation.
- Mild also supports tap-to-fast-forward away from interactive controls.
- Skip affects only that phone.
- A required poker decision clears visual obstruction immediately.
- Reduced-motion and low-performance fallbacks keep information while reducing effects.
- Turn sound defaults on; every phone may mute All-in Show sound independently.


## Rotating scenic direction

Each eligible All-in Show selects one custom-built visual family for the complete hand. The family remains stable from the initial all-in through hand reveals, board runout, river, final hand and payout:

- **Casino broadcast:** dark felt, tracked gold spotlights, polished CSS chip movement, restrained broadcast typography and casino-oriented river stages.
- **Comic poker:** illustrated panels, halftone ink, speed lines, kinetic lettering, framed cards and comic-oriented river stages.
- **Cinematic underground:** smoke, neon geometry, scan lines, a perspective light grid, chromatic typography and underground-oriented river stages.

Selection rotates deterministically from the shared table identity and completed all-in ordinal. It is presentation-only and does not add a Firebase event or field. Every family has three deterministic visual variants. The local V3 test table accepts `scene=casino`, `scene=comic`, or `scene=underground` in the query string to force a family for testing; stable V3 ignores this override.

Emoji remain optional accents for special poker moments. The scenic stage, custom vector mark, cards, typography, lighting and motion carry the presentation. Mild uses a clean version, Spicy adds the complete scene and more motion, and Acid Trip applies the strongest transformations. The selected family also curates the river-reveal pool.

Skip, decision-time clearing, sequence caps, reduced-motion behavior, performance fallback, verified poker facts and local mute behavior remain unchanged.
