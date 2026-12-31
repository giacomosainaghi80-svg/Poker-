# V3 immersive theme worlds

Status: design-lab candidate, 31 December 2026.

This document complements `ALL_IN_SHOW_SPEC.md`. The All-in Show eligibility, verified poker facts, local presentation model, shared timestamps, Skip behavior, decision-time clearing and intensity system remain authoritative there.

## Product rule

A theme is a coherent world, not a palette swap. It has:

1. A **quiet state** during ordinary play.
2. A **building state** from the all-in through cards and board runout.
3. A **climax** whose scale follows the hand and pot importance.

The host chooses one fixed theme when creating an app-dealt table. The theme remains fixed until the table closes. The ordinary table carries its identity when All-in Show is Mild, Spicy or Acid Trip. Table Off uses standard V3 visuals. A phone-level Off override keeps a static identity but disables presentations and movement.

Presentation never changes poker state. Cards, player names, pot values, hand names, verified odds and outs, required controls and Skip remain readable. A required decision removes obstructive effects immediately.

## Intensity and timing

Production timing targets are deliberately soft:

| Intensity | Design target | Safety ceiling |
|---|---:|---:|
| Mild | 10 seconds | about 12 seconds |
| Spicy | 16 seconds | about 19 seconds |
| Acid Trip | 25 seconds | about 28 seconds |

A sequence may run slightly beyond its target when an interaction or a coherent final beat needs it. It must not exceed the safety ceiling during automatic playback. Skip remains immediate and local.

Mild may still be atmospheric. Intensity changes movement, depth, particle density, lighting and the number of dramatic beats. It does not replace the chosen world with a different design.

## Art treatments

The Theme Lab exposes two candidate treatments before either becomes the production default:

- **Cinematic vector (B):** detailed original SVG art with controlled texture, depth, light and material cues. It remains resolution independent and inexpensive to animate.
- **Realistic raster (C):** original locally generated WebP art, rendered from reproducible SVG source with richer texture, reflected light, atmospheric depth and material detail. It aims for cinematic realism rather than photographic imitation.

No protected characters, brands, logos, film compositions or game artwork may be reproduced. External images may be used only when their public-domain or CC0 status is unambiguous and recorded beside the asset. If licensing is uncertain, use original procedural artwork instead. The current candidate uses original procedural artwork only.

## Theme Lab

`theme-lab.html` is a Firebase-free visual tuning surface. V3 Test links to it; the stable V3 menu does not.

The lab uses the same local assets and visual vocabulary as the application. It may expose experimental strength beyond production defaults, but it must not mutate production configuration.

Required controls:

- World and deterministic variant.
- Cinematic-vector, realistic-raster and split comparison.
- Quiet table, all-in, reveal, river, showdown and winner moments.
- Off, Mild, Spicy and Acid intensity.
- Art strength, darkness, glow, texture, particle density, motion and speed.
- Full, minimal or no theatrical copy. Poker information remains.
- Decorative emoji on/off. Card suits remain.
- Theme sound, volume and mute.
- Reduced-motion preview.
- FPS and active performance fallback.
- Save locally, reset and copy configuration as JSON.

Theme Lab storage is local to the browser. It does not connect to Firebase, create a table, read player data, or write game events.

## Wonderland: the beautiful wrongness

### Emotional line

Poetic → magical → wrong → frightening → funny → strangely safe.

### Quiet state

Midnight sky, bruised purple distance, a Queen-of-Hearts castle, two contradictory horizons and a checkerboard road whose perspective is almost correct. The Cat is suggested by landscape geometry rather than constantly displayed.

### Building state

Eyes arrive before a face. Cards fall upward. Architecture breathes. Clocks disagree. Perspective changes without moving required controls.

### Climax

The grin remains after the world disappears. J♥5♥, The Creator, receives the closest Cat encounter. The Queen, White Rabbit, tea party, painted roses and size changes are rare story beats rather than permanent decoration.

### Current design posture

Wonderland is the quality benchmark and is creatively close to complete. Further changes should improve depth, pacing, integration and material quality without replacing its identity.

## Private Casino: you made it; so did the sharks

### Emotional line

Arrival → validation → excess → suspicion → dominance or consumption.

### Materials

Smoked glass, black marble, tailored leather, oxblood velvet, lacquered wood, brushed brass, crystal and heavy card stock. The architecture is contemporary, with restrained Art Deco proportions. Avoid slot-machine kitsch and cheap bounce.

### Quiet state

An inaccessible penthouse card room above the city. Light is controlled and expensive. Empty chairs and reflections imply that the room is watching.

### Variant 1: The Arrival

The city and room establish status. Warm architectural light crosses glass and marble. Motion is slow and deliberate. The player has entered somewhere inaccessible.

### Variant 2: The Sharks

Predators are mainly metaphorical: fin-shaped reflections, chair backs, glass shadows and negative space. One unmistakable fin may appear only at a major climax.

### Variant 3: The High Roller

Broadcast-like framing is allowed without turning the room into a television set. Chips travel with weight. The winner is isolated in a perfect pool of gold as the rest of the room becomes dark enough to reveal its predators.

### Climax grammar

Suspicion → room darkens → weighted chips travel → winner spotlight → one restrained predator reveal.

### Sound grammar

Heavy chip impacts, muted room tone, crystal resonance, felt friction, low brass-like synthesis and a controlled sub-bass pulse. Silence immediately before the reveal is valuable. Sound is local, optional and begins only after a user interaction permits audio.

## Clockwork: the machine knows the odds

### Emotional line

Curiosity → complexity → awe → loss of control → perfect resolution.

### Materials

Near-black machined steel, selective warm brass, glass bearings, ivory enamel, pale cyan energy and cold reflected light. Avoid steampunk clutter. Every visible component needs an apparent purpose, even when that purpose is unknowable.

### Quiet state

The table sits inside a mechanism too large to understand. Nested rings move at exact ratios. Gauges disagree by tiny amounts. A human figure is present only as a scale reference.

### Variant 1: Calibration

Cards travel through measurement rings and glass-bearing stations. Motion is curious and precise. Awe dominates before danger becomes visible.

### Variant 2: Pressure

The card is clamped and inspected. Pressure rises, tolerances narrow and the surrounding mechanism accelerates toward overload. Mechanical horror dominates without making poker information unreadable.

### Variant 3: Verdict

A sealed chamber opens. Winning cards emerge. Components overshoot, correct themselves and lock into perfect alignment.

### Strength-driven climax

- Ordinary winner: a precise mechanical lock.
- Strong or rare hand: controlled overload followed by total alignment.
- Exceptional hand: chamber opening and full card transport.
- Hidden rare discovery: the tiny person inside the machine becomes visible.

### Sound grammar

Escapement ticks, ratchets, servo movement, tuned metal, flywheel acceleration, pressure release and a final mechanical lock. Rhythm should be mathematically precise.

## Accessibility and performance

- Minimum 44 × 44 CSS-pixel controls.
- The visual preview supports `prefers-reduced-motion` and an explicit reduced-motion control.
- Face cards and suits are never filtered or recolored by theme effects.
- Decorative layers never receive pointer events.
- The lab and production renderer use no external runtime media.
- Performance fallback reduces particles first, then nonessential motion, while preserving the world, cards and poker facts.
- Primary review size: approximately 393 × 852 CSS pixels. Compact review size: 360 × 640. Landscape remains supported.


## Context-driven chapter model

Variants are chapters selected from the game, not arbitrary palette changes. Selection is deterministic from shared hand/session facts plus seeded variation, so every phone can make the same choice without a new Firebase event.

Inputs include:

- Number of all-ins already seen.
- Pot significance relative to median buy-in.
- Shortest involved stack in big blinds.
- Whether a player risks elimination or has lost the initial buy-in.
- Rebuy count, when the game uses rebuys.
- Equity balance, multi-way pressure and final-hand rarity.
- River reversals, losses while ahead and repeated losses to the same opponent.
- Chapters seen recently on this phone.

Tone ladder:

1. **Cheerful:** balanced game, curiosity, luxury, wonder or clean precision.
2. **Mild:** meaningful all-in and visible pressure without menace.
3. **Dark:** a short stack, large risk, repeated rivalry, reversal or unusually large pot.
4. **Horror:** accumulated session history plus meaningful harm, or a long session that has earned the deepest chapter.

The first all-in remains cheerful or mild. Dark normally unlocks after three all-ins, a rebuy, elimination risk or the loss of an initial buy-in. Horror normally needs at least five all-ins plus strong risk, or eight all-ins regardless of rebuys. A deterministic five-percent wildcard after the first all-in may reveal a normally locked dark chapter; when tone continuity allows, it may reveal horror. This keeps rare chapters discoverable in games without rebuys.

Tone continuity is mandatory:

- Horror may move only to horror or dark.
- Dark may move to horror, dark or mild, never directly to cheerful.
- Cheerful never jumps directly to horror.
- Seeded novelty weighting keeps every unlocked tone discoverable and favors chapters seen less often.

The ordinary table remains stable. Flop and turn increase background pressure only. Full scene changes are reserved for all-in commitment, card reveal, river tension, final showdown and payout.

## Restrained organic horror

Clockwork horror is mainly industrial and psychological, but rare details may suggest that the machine is becoming alive:

- A gauge briefly behaves like an eye.
- A piston joint curls like a finger.
- Steam resembles breath for a moment.
- Red oil may resemble a small blood trace.
- A mechanism may pulse once before returning to exact rhythm.

These details remain brief, stylized and non-graphic. They never cover cards, names, equities, the board, Skip or required controls. They occur only in the horror chapter or its rare wildcard.


## Theme card backs

Face-down cards are part of the selected world. Card dimensions and face-up card design never change.

- **Private Casino:** traditional red and blue lattice backs alternate after every completed all-in. After an all-in, a deterministic two-percent roll may replace the next regular back with a green-and-gold Poker Score prestige back carrying the original spade-chip mark. It lasts until the next completed all-in.
- **Clockwork:** brass mechanism, cyan calculation orbit and ivory/steel instrument backs rotate in a three-back cycle.
- **Wonderland:** impossible checkerboard, Queen-of-Hearts and Cheshire eyes/grin backs rotate in a three-back cycle.

Selection uses only the immutable table identity and shared completed-all-in count. Every phone therefore shows the same back without a new event or Firebase field. A table’s initial offset is seeded from its identity, so different tables need not start with the same design. Reduced motion keeps the selected artwork but removes its light/hover animation.


## New-table polish gate

Until the remaining worlds receive the same art and story pass, new-table setup and **Surprise me** expose only Private Casino, Wonderland and Clockwork. The engine retains all eight historical identifiers so an existing table already fixed to Comic, Underground, Arcana, Grimoire or Dystopian Signal continues to render and replay correctly. Test tooling may still force a hidden legacy style by query parameter for compatibility checks; ordinary hosts cannot select one for a new table.
