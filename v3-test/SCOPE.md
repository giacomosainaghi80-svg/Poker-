# Poker Score V3 Test scope

## Version boundaries

- V2 remains unchanged at `/v2/`.
- V3 is a visually redesigned, modular implementation of the existing Poker Score experience. Its playable poker rules remain Texas Hold'em only.
- V4 will add mixed-game support, initially Crazy Pineapple and Italian 5-card poker. V4 may reuse or fork stable V3 modules, but V3 will not expose variant-selection controls.
- V3 must use separate local-storage keys, application-cache names, Firebase paths, and event/schema versions from V2.

## V3 modes

- Point tracker.
- Texas Hold'em with physical cards and digital chips.
- Texas Hold'em with cards and chips handled by the app.
- Watch-only spectator mode for every mode.
- Rail Mode for app-dealt Hold'em: one spectator may request access to one player's private cards, subject to that player's explicit approval. Access is visible to the table, revocable, and ends if the spectator takes a seat.

## Active-hand experience

- The complete active hand fits in one phone viewport without page scrolling.
- Primary target: iPhone 16 at approximately 393 x 852 CSS pixels.
- Compact target: 360 x 640 CSS pixels.
- The board, pot, active players, hero cards and stack, amount to call, and legal actions remain visible.
- The active-hand shell uses the dynamic visual viewport and safe-area insets.
- Secondary details open as bottom sheets; only sheets may scroll.
- Show only legal actions.
- Fold, Check, and Call are one tap. Raise sizing should normally require two deliberate taps. Consequential actions retain confirmation or an equivalent guarded interaction.
- Host controls do not occupy permanent player-screen space. They appear when relevant or in a host sheet.

## Visual direction

- Modern card room.
- Dark graphite surroundings with restrained green felt around the table.
- Strong visual hierarchy around board, pot, current decision, and hero cards.
- Gold indicates the current turn and betting emphasis. Red is reserved for Fold and destructive controls.
- Minimum 44 x 44 CSS-pixel touch targets.
- Motion never obscures or delays a required decision.
- Support reduced-motion preferences and device performance fallback.

## V3 feature scope

### Player and host flow

- Faster raise presets.
- Turn sound and optional haptic notification.
- Sit out next hand and return next hand.
- Existing pre-actions, with clear automatic execution and cancellation.
- Run it twice, allowed by default for new app-dealt tables and configurable under advanced Hold'em options.
- Optional UTG straddle, disabled by default and configured under advanced Hold'em options.
- Session pause and resume.
- Host succession, co-hosting, reconnect, seat recovery, and action rollback.
- Temporary, one-tap undo for appropriate host corrections.
- Improved settlement with the minimum practical number of payments and local paid markers.

### All-in Show

- One intensity model: Off, Mild, Spicy, and Acid Trip. Mild is the default.
- Christmas is an optional theme applied to any intensity, not a separate level.
- Mild requires an all-in pot worth at least the median total buy-in of players still involved; Spicy uses half that threshold; Acid Trip may trigger on any meaningful all-in.
- More rebuys increase the median buy-in and therefore the pot required to trigger Mild or Spicy.
- Premium-hand intros, river suspense, and showdown are one integrated timeline. Do not hold a river when only one player can still win.
- Importance combines pot significance, equity swing, hand rarity, player count, and recurring local session stories.
- The largest treatments are reserved for genuinely exceptional moments; a hidden rare-moment catalog preserves surprise.
- Local per-table facts may reference repeated river losses, all-ins lost while ahead, streaks, revenge, coolers, and large pots.
- Per-phone intensity and sound controls may lower or disable the table presentation.
- An explicit Skip control is always available; Mild also supports tap-to-fast-forward.
- Presentation is local and never controls game state. Shared event timestamps keep normal timelines within two seconds unless a phone skips or fast-forwards.
- Complete sequence caps are 10 seconds for Mild, 16 for Spicy, and 25 for Acid Trip.
- Required poker decisions clear obstructive effects immediately. Reduced-motion and performance fallback retain poker information.
- Main and side pots, odds, cards, and facts remain mathematically accurate.

### Statistics and review

- Session and player overview.
- Hands played, VPIP, PFR, three-bet percentage, aggression frequency, went-to-showdown percentage, won-at-showdown percentage, biggest pot won/lost, all-ins, net chips, net cash, session duration, and hourly result where meaningful.
- Plain-language labels accompany poker abbreviations.
- Position and street breakdowns when the sample contains enough hands.
- Street-by-street hand recap showing positions, starting stacks, actions, pot after each action, board, showdown, and payouts.
- Replay controls for previous/next action.
- Mark or bookmark notable hands without interrupting play.
- Filters for player, result, pot size, showdown, all-in, and bookmarked hands.
- Share/export a public hand summary.
- Shared history reveals only public actions and cards that were actually shown.
- A player's own private hole-card history may be retained locally on that player's phone, but is not added to shared history or exposed to the host.

### Reliability and PWA

- Modular source rather than a single large HTML file.
- Installable PWA with versioned application-shell caching.
- Clear Live, Reconnecting, Offline, Pending, Saved, and Rejected states.
- Optimistic actions visibly roll back if the backend refuses them.
- Automatic table expiry and cleanup.
- Separate V3 backend namespace and database rules.
- Anonymous authentication with action-level authorization.
- Rail-card records are readable only by the explicitly approved spectator UID and are deleted on revocation or table cleanup.

## Testing requirements

- Unit tests for legal actions, betting rounds, minimum raises, all-ins, side pots, split pots, odd chips, run it twice, straddles, settlement, and statistics.
- Event replay and backward-compatibility tests within each V3 schema version.
- Multiplayer tests for concurrent actions, rejected writes, reconnect, host succession, seat recovery, Rail Mode consent/revocation, and table cleanup.
- Responsive tests for iPhone 16 and 360 x 640, including two through nine players and every decision phase.
- Accessibility checks for touch targets, contrast, keyboard focus, reduced motion, and screen-reader labels.
- Anonymous-access verification for public app assets and authorization-denial tests for private game data.

# Poker Score V4 planned scope

V4 adds the mixed-game layer without adding variant controls to V3.

Initial variants:

- Texas Hold'em.
- Crazy Pineapple.
- Italian 5-card.

Table behavior:

- Default game plus a one-hand override.
- Optional host choice, dealer's choice, rotation, or random selection from host-approved games.
- Every hand records immutable `variantId`, `rulesVersion`, and options.

Italian 5-card initial profile and configurable options:

- Adaptive stripped deck (A2).
- Italian ranking with flush above full house (B1).
- Ace/straight behavior configurable (C3).
- Forced betting configurable; ante is the proposed default.
- Opening requirement configurable (E3); any hand may open by default.
- Maximum draw configurable through five cards (F3).
- Pot-limit by default, with betting structure configurable (G2).
- Show-or-muck by default, with everyone-shows available (H1/H2).
- Suits do not break ties; exact hands split (recorded as I1, interpreting the user's `L1` as confirmation of the earlier I1 option).
- One draw (J1).
