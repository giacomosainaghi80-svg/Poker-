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


## Table-fixed scenic direction

The host chooses one visual style while creating a dealt-card table, or chooses **Surprise me**. Surprise me resolves to one concrete style at creation. The resolved style is stored in the immutable table configuration and stays fixed until the table closes. It never rotates between hands. Tables created by an older page receive a deterministic table-based fallback.

The selected style remains coherent from the initial all-in through hand reveals, board runout, river, final hand and payout:

- **Casino broadcast:** dark felt, tracked gold spotlights, polished CSS chip movement and casino river stages.
- **Comic poker:** illustrated panels, halftone ink, speed lines, kinetic lettering and framed cards.
- **Cinematic underground:** smoke, neon geometry, scan lines and a perspective light grid.
- **Wonderland:** an original public-domain-inspired rabbit hole, card soldiers, impossible geometry and a custom Cheshire Cat. J♥5♥ (The Creator) receives a dedicated Cat takeover. No Disney-specific art is used.
- **Midnight Arcana:** celestial tarot geometry, moons, constellations and luminous cards.
- **Clockwork Cardhouse:** brass mechanisms, gears, shutters and mechanical card reveals.
- **Elemental Grimoire:** a spellbook, suit runes, elemental color and rotating sigils.
- **Dystopian Signal:** surveillance, warning tape, brutalist skyline and controlled signal corruption. It is original and does not copy a television or game franchise.

Each style has three deterministic visual variants and its own curated river pool. Test mode accepts `scene=<style>` in the query string; stable V3 ignores this override. Style is presentation configuration only. It adds no new Firebase path or event type.

Emoji remain optional accents. Custom vector marks, cards, typography, lighting and motion carry the presentation. Mild uses a clean version, Spicy adds the complete scene and more motion, and Acid Trip applies the strongest transformations.

Skip, decision-time clearing, sequence caps, reduced-motion behavior, performance fallback, verified poker facts and local mute behavior remain unchanged.


## Continuous theme treatment

The selected style remains visible throughout the active all-in through the page background, felt edge, all-in panel, family-specific ambient objects and transitions. It is not limited to opening and payout title cards. Required decisions still clear the themed movement immediately.

Ordinary flop and turn arrivals do not display a full-screen round announcement. They receive only a silent, non-text themed background pulse. The dedicated river suspense/reveal animation remains enabled, including each family's curated river pool and interactive river stages.

## Immersive table skin

The fixed style applies during ordinary play as well as All-in Show. It changes the page background, felt/table surface, rails, seat panels, card backs, tabs, action surface, lighting and subtle non-blocking background motion. Face-card colors and suits are never filtered. Fold/All-in remain red, Check/Call remain light, and action geometry never changes between styles. Reduced motion disables table-skin animation.
